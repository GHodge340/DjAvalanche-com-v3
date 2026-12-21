/**
 * Payments: Stripe Checkout for the $10 yearly subscription and for
 * booking deposits / final balances. Works in two modes:
 *
 *   - LIVE:   STRIPE_SECRET_KEY + STRIPE_PUBLISHABLE_KEY + STRIPE_WEBHOOK_SECRET.
 *   - MOCK:   no keys (or PORTAL_MOCK_PAYMENTS=1) -> returns a local checkout
 *             endpoint that immediately marks the charge successful. This keeps
 *             the whole portal testable without a Stripe account.
 *
 * Stripe is imported lazily so the app runs even when `stripe` isn't installed.
 */
const crypto = require("crypto");
const { db } = require("./db");
const { SUBSCRIPTION } = require("./packages");

function stripeCtor() {
  try { return require("stripe"); }
  catch (e) { return null; }
}

const liveEnabled = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY);
const mockEnabled = () =>
  process.env.PORTAL_MOCK_PAYMENTS === "1" ||
  (process.env.NODE_ENV !== "production" && !process.env.STRIPE_SECRET_KEY);

function getClientSecretForUI() {
  return process.env.STRIPE_PUBLISHABLE_KEY ||
    "pk_test_00000000000000000000_mock";
}

async function createCheckoutSession({
  amount_cents, currency = "usd", success_url, cancel_url,
  kind, booking_id, subscriber_id, email, name, descriptor,
}) {
  const payment = insertPayment({ kind, booking_id, subscriber_id, amount_cents, currency, status: "pending", provider: "stripe", external_id: null });

  if (mockEnabled()) {
    // Local "test card" checkout that immediately succeeds.
    const sessionRef = "mock_sess_" + crypto.randomBytes(12).toString("hex");
    db.prepare('UPDATE payments SET external_id=? WHERE id=?').run(sessionRef, payment.id);
    const apiBase = (process.env.PORTAL_API_BASE || "").replace(/\/$/, "");
    return {
      mode: "mock",
      url: `${apiBase}/portal/api/mock-confirm?session=${sessionRef}&kind=${encodeURIComponent(kind)}&amount=${amount_cents}`,
      sessionRef,
    };
  }

  const Stripe = stripeCtor();
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!Stripe || !stripeKey) throw new Error("Stripe not configured and mock mode disabled");
  const stripe = new Stripe(stripeKey);
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{
      quantity: 1,
      price_data: {
        currency,
        unit_amount: amount_cents,
        product_data: { name: descriptor || "DJ Avalanche Portal" },
      },
    }],
    success_url,
    cancel_url,
    customer_email: email || undefined,
    metadata: {
      kind,
      booking_id: booking_id != null ? String(booking_id) : "",
      subscriber_id: subscriber_id != null ? String(subscriber_id) : "",
    },
    // For the subscription we'd use mode:'subscription' + a recurring price.
    // In mock/one-off mode, treat the yearly fee as a one-time capture and let
    // the server roll the expiry forward (365d) on confirmation.
  });
  payment.external_id = session.id;
  return { mode: "live", url: session.url, sessionRef: session.id };
}

function insertPayment({ kind, booking_id, subscriber_id, amount_cents, currency, status, provider, external_id }) {
  const info = db.prepare(`
    INSERT INTO payments (booking_id, subscriber_id, kind, amount_cents, currency, status, provider, external_id, created_at)
    VALUES (?,?,?,?,?,?,?,?,datetime('now'))
  `);
  const r = info.run(booking_id || null, subscriber_id || null, kind, amount_cents, currency || "usd", status, provider, external_id);
  return { id: r.lastInsertRowid };
}

/**
 * Mark a payment (by external session id or mock ref) as successful and
 * apply its effects (subscription activation / deposit / final).
 * Idempotent: safe to call more than once.
 */
function completePayment({ sessionRef, email, name, amount_cents }) {
  const p = db.prepare(`SELECT * FROM payments WHERE external_id=? AND status='pending' ORDER BY id DESC LIMIT 1`).get(sessionRef);
  if (!p) {
    // may already be completed; resolve by session id regardless of status
    const done = db.prepare(`SELECT * FROM payments WHERE external_id=? ORDER BY id DESC LIMIT 1`).get(sessionRef);
    return { already:true, payment: done || null };
  }
  db.prepare(`UPDATE payments SET status='succeeded', paid_at=datetime('now') WHERE id=?`).run(p.id);

  if (p.kind === "subscription") {
    const until = new Date(Date.now() + (SUBSCRIPTION && SUBSCRIPTION.term_days ? SUBSCRIPTION.term_days : 365) * 86400000);
    if (p.subscriber_id) {
      db.prepare(`
        UPDATE subscribers
        SET subscription_status='active',
            subscription_expires_at=datetime('now', '+365 days'),
            name=COALESCE(?, name),
            updated_at=datetime('now')
        WHERE id=?
      `).run(name || null, p.subscriber_id);
    } else if (email) {
      // activation for an email coming back from Stripe (no local sub row)
      upsertSubscriberFromPayment(email, name);
    }
  } else if (p.kind === "deposit" && p.booking_id) {
    setBookingDepositPaid(p.booking_id);
  } else if (p.kind === "final" && p.booking_id) {
    setBookingFinalPaid(p.booking_id);
  }
  return { already:false, payment: p, amount_cents };
}

function upsertSubscriberFromPayment(email, name) {
  const row = db.prepare(`SELECT * FROM subscribers WHERE lower(email)=lower(?)`).get(email);
  if (row) {
    if (row.subscription_status !== "active") {
      db.prepare(`UPDATE subscribers SET subscription_status='active', subscription_expires_at=datetime('now','+365 days'), updated_at=datetime('now') WHERE id=?`).run(row.id);
    }
    return row.id;
  }
  const crypto = require("bcryptjs");
  const hash = crypto.hashSync("portal-" + email + "-" + Date.now(), 10);
  const r = db.prepare(`
    INSERT INTO subscribers (email, password_hash, name, role, subscription_status, subscription_expires_at)
    VALUES (?,?,?, 'client', 'active', datetime('now','+365 days'))
  `).run(email, hash, name || email.split("@")[0]);
  return r.lastInsertRowid;
}

function setBookingDepositPaid(booking_id) {
  db.prepare(`
    UPDATE bookings SET deposit_paid=1, deposit_paid_at=datetime('now'),
      status=CASE WHEN status='pending' THEN 'deposit_paid' ELSE status END,
      updated_at=datetime('now') WHERE id=?
  `).run(booking_id);
}
function setBookingFinalPaid(booking_id) {
  db.prepare(`
    UPDATE bookings SET final_paid=1, final_paid_at=datetime('now'),
      status=CASE WHEN status='deposit_paid' THEN 'confirmed' ELSE status END,
      updated_at=datetime('now') WHERE id=?
  `).run(booking_id);
}

module.exports = {
  createCheckoutSession, completePayment, getClientSecretForUI,
  liveEnabled, mockEnabled, insertPayment,
  setBookingDepositPaid, setBookingFinalPaid, upsertSubscriberFromPayment,
};
