/**
 * Portal API routes, mounted at /portal/api/*.
 *
 * Public:
 *   GET  portal/api/home            landing data (packages, pricing, availability summary)
 *   GET  portal/api/availability    search 24-month availability
 *   GET  portal/api/packages
 *
 * Auth:
 *   POST portal/api/register
 *   POST portal/api/login
 *   GET  portal/api/me
 *
 * Client (authenticated, active subscription required):
 *   POST portal/api/client/subscription/checkout      -> $10 yearly subscription URL
 *   POST portal/api/client/bookings                   -> create booking (conflict-checked)
 *   GET  portal/api/client/bookings
 *   GET  portal/api/client/bookings/:id
 *   POST portal/api/client/bookings/:id/messages
 *   GET  portal/api/client/bookings/:id/messages
 *   GET  portal/api/client/bookings/:id/payments
 *   POST portal/api/client/bookings/:id/checkout/final
 *
 * Staff (authenticated, role=staff):
 *   GET  portal/api/admin/stats
 *   GET  portal/api/admin/schedule            ?from&to&status&q
 *   POST portal/api/admin/schedule            add/edit a day (manual override)
 *   POST portal/api/admin/schedule/sync       re-sync from the staff calendar source
 *   GET  portal/api/admin/bookings
 *   PATCH portal/api/admin/bookings/:id       status/venue/venue_details/staff/equipment/notes/manager/package
 *   POST portal/api/admin/bookings/:id/messages
 *   GET  portal/api/admin/messages            unread/new messages across bookings
 *   POST portal/api/admin/bookings/:id/remind  {days:14|7|1} or {kind:'final_alert'}
 *
 * Mock payments (dev/test mode only):
 *   GET  portal/api/mock-confirm?session=<ref>
 */
const express = require("express");
const { db } = require("./db");
const { hashPassword, verifyPassword, signToken, verifyToken, extractBearer } = require("./auth");
const { PACKAGES, SUBSCRIPTION, managerFor, packageBySlug, fmtUSD } = require("./packages");
const schedule = require("./schedule");
const payments = require("./payments");
const notify = require("./notify");

const router = express.Router();

// ---------------------------------------------------------------- helpers
function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}
function getAuthUser(req) {
  const token = extractBearer(req);
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  return db.prepare(`SELECT * FROM subscribers WHERE id=?`).get(payload.sub) || null;
}
function requireClient(req, res, next) {
  const u = getAuthUser(req);
  if (!u) return res.status(401).json({ ok: false, error: "Not signed in." });
  const active = u.subscription_status === "active" || (u.subscription_expires_at && u.subscription_expires_at > new Date().toISOString().slice(0, 19));
  if (!active && u.role !== "staff") {
    return res.status(402).json({ ok: false, error: "inactive_subscription", subscribe: subscribeInfo() });
  }
  req.user = u;
  next();
}
function requireStaff(req, res, next) {
  const u = getAuthUser(req);
  if (!u) return res.status(401).json({ ok: false, error: "Not signed in." });
  if (u.role !== "staff") return res.status(403).json({ ok: false, error: "Staff only." });
  req.user = u;
  next();
}
function subscribeInfo() {
  return {
    name: SUBSCRIPTION.label,
    price_usd: (SUBSCRIPTION.price_cents / 100).toFixed(2),
    term_days: SUBSCRIPTION.term_days,
    refundable: false,
  };
}
function bookingView(b) {
  return {
    ...b,
    staff: b.staff ? safeJson(b.staff) : [],
    equipment: b.equipment ? safeJson(b.equipment) : [],
    due_cents: Math.max(0, (b.deposit_cents - (b.deposit_paid ? b.deposit_cents : 0)) + (b.final_cents - (b.final_paid ? b.final_cents : 0))),
  };
}
function safeJson(s) { try { return JSON.parse(s); } catch (e) { return []; } }

// ---------------------------------------------------------------- public
router.get("/health", (req, res) => res.json({ ok: true, service: "djavalanche-portal" }));

router.get("/home", (req, res) => {
  const stats = {
    ...schedule.countByStatus(),
    next_open_date: schedule.nextOpenDate(),
    horizon_months: schedule.HORIZON_MONTHS,
  };
  res.json({
    ok: true,
    packages: PACKAGES,
    subscription: subscribeInfo(),
    availability: stats,
    managers: [
      { name: "Jelani", region: "Non-Caribbean & US territories", focus: "US East Coast, Europe, worldwide" },
      { name: "Marcus", region: "Caribbean", focus: "USVI, BVI, Jamaica, Trinidad, Eastern Caribbean" },
    ],
  });
});

router.get("/packages", (req, res) => res.json({ ok: true, packages: PACKAGES, subscription: subscribeInfo() }));

router.get("/availability", (req, res) => {
  try {
    const rows = schedule.getAvailability({ from: req.query.from, to: req.query.to, q: req.query.q });
    res.json({ ok: true, count: rows.length, horizon: schedule.horizonRange(), rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ---------------------------------------------------------------- auth
router.post("/register", (req, res) => {
  const { name, email, password, igname } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ ok: false, error: "Name is required." });
  if (!email || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return res.status(400).json({ ok: false, error: "A valid email is required." });
  if (!password || String(password).length < 8) return res.status(400).json({ ok: false, error: "Password must be at least 8 characters." });
  const exists = db.prepare(`SELECT id FROM subscribers WHERE lower(email)=lower(?)`).get(email);
  if (exists) return res.status(409).json({ ok: false, error: "That email is already registered — sign in instead." });
  const r = db.prepare(`INSERT INTO subscribers (email, password_hash, name, igname, role, subscription_status) VALUES (?,?,?,?, 'client','none')`).run(email, hashPassword(password), name.trim(), igname || null);
  const user = db.prepare(`SELECT * FROM subscribers WHERE id=?`).get(r.lastInsertRowid);
  const token = signToken(user);
  res.json({ ok: true, token, user: publicUser(user), subscribe: subscribeInfo() });
});

router.post("/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = email ? db.prepare(`SELECT * FROM subscribers WHERE lower(email)=lower(?)`).get(email) : null;
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ ok: false, error: "Invalid email or password." });
  }
  const active = user.role === "staff" || (user.subscription_status === "active" && (!user.subscription_expires_at || user.subscription_expires_at > new Date().toISOString().slice(0, 19)));
  res.json({ ok: true, token: signToken(user), user: publicUser(user), active, subscribe: active ? null : subscribeInfo() });
});

router.get("/me", (req, res) => {
  const u = getAuthUser(req);
  if (!u) return res.status(401).json({ ok: false });
  const active = u.role === "staff" || (u.subscription_status === "active" && (!u.subscription_expires_at || u.subscription_expires_at > new Date().toISOString().slice(0, 19)));
  res.json({ ok: true, user: publicUser(u), active, subscribe: active ? null : subscribeInfo() });
});

// ---------------------------------------------------------------- client
// The subscription purchase route is exempt from the active-subscription gate
// (you need to be able to BUY the subscription). Mounted before the gate.
router.post("/client/subscription/checkout", (req, res) => {
  const u = getAuthUser(req);
  if (!u) return res.status(401).json({ ok: false, error: "Not signed in." });
  const { success_url, cancel_url } = req.body || {};
  payments.createCheckoutSession({
    amount_cents: SUBSCRIPTION.price_cents,
    kind: "subscription",
    subscriber_id: u.id,
    email: u.email,
    name: u.name,
    descriptor: `DJ Avalanche — ${SUBSCRIPTION.label} (1 year)`,
    success_url: success_url || `${req.headers.origin || ""}/#/portal?sub=success`,
    cancel_url: cancel_url || `${req.headers.origin || ""}/#/portal`,
  }).then((r) => res.json({ ok: true, ...r }))
    .catch((e) => res.status(500).json({ ok: false, error: e.message }));
});

function clientBooking(req) {
  const u = req.user;
  const { event_date, location, package: pkg, venue, venue_details, notes } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(event_date || "")) throw new Error("Pick an event date from the availability list.");
  const pkgObj = packageBySlug(pkg || "");
  if (!pkgObj) throw new Error("Pick a package.");
  const loc = (location || "TBD").trim();
  const row = schedule.getRow(event_date, loc);
  if (!row) throw new Error("That date isn't in the schedule — try another date.");
  if (row.status === "booked") throw new Error("Conflict: that date is already booked. Please choose an open date.");
  if (row.status === "tentative") throw new Error("That date is on hold. If it opens, it will appear as available.");
  return { row, pkgObj, loc, venue: (venue || "").trim() || null, venue_details: (venue_details || "").trim() || null };
}

// All other /client routes require an active subscription (staff bypass).
router.use("/client", (req, res, next) => requireClient(req, res, next));

router.post("/client/bookings", async (req, res) => {
  try {
    const u = req.user;
    const { row, pkgObj, loc, venue: vIn, venue_details: vdIn } = clientBooking(req);
    const { manager } = managerFor(loc);
    const b = db.prepare(`
      INSERT INTO bookings (subscriber_id, schedule_id, event_date, location, venue, venue_details, manager, package, notes, status, total_cents, deposit_cents, final_cents)
      VALUES (?,?,?,?,?,?,?,?,?,'pending', ?, ?, ?)
    `).run(
      u.id, row.id, row.event_date, loc, vIn, vdIn,      manager, pkgObj.slug, (req.body.notes || "").trim() || null,
      pkgObj.price_cents, pkgObj.deposit_cents, pkgObj.price_cents - pkgObj.deposit_cents
    );
    const booking = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(b.lastInsertRowid);
    // Hold the date to prevent double-booking before the deposit lands.
    db.prepare(`UPDATE schedule SET status='booked', booked_by_booking_id=? WHERE id=?`).run(booking.id, row.id);
    notify.notifyNewBooking(booking).catch(() => {});
    const checkout = await payments.createCheckoutSession({
      amount_cents: pkgObj.deposit_cents,
      kind: "deposit",
      booking_id: booking.id,
      subscriber_id: u.id,
      email: u.email,
      name: u.name,
      descriptor: `Deposit — ${pkgObj.name}, ${booking.location}`,
      success_url: `${req.headers.origin || ""}/#/portal/bookings`,
      cancel_url: `${req.headers.origin || ""}/#/portal/bookings`,
    });
    res.json({ ok: true, booking: bookingView(booking), manager, ...checkout });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

router.get("/client/bookings", (req, res) => {
  const rows = db.prepare(`SELECT * FROM bookings WHERE subscriber_id=? ORDER BY event_date DESC`).all(req.user.id);
  res.json({ ok: true, bookings: rows.map(bookingView) });
});

function clientBookingOr404(req, res) {
  const b = db.prepare(`SELECT * FROM bookings WHERE id=? AND subscriber_id=?`).get(req.params.id, req.user.id);
  if (!b) { res.status(404).json({ ok: false, error: "Booking not found." }); return null; }
  return b;
}

router.get("/client/bookings/:id", (req, res) => {
  const b = clientBookingOr404(req, res); if (!b) return;
  const msgs = db.prepare(`SELECT * FROM messages WHERE booking_id=? ORDER BY created_at ASC`).all(b.id);
  res.json({ ok: true, booking: bookingView(b), messages: msgs });
});

router.get("/client/bookings/:id/messages", (req, res) => {
  const b = clientBookingOr404(req, res); if (!b) return;
  const rows = db.prepare(`SELECT * FROM messages WHERE booking_id=? ORDER BY created_at ASC, id ASC`).all(b.id);
  res.json({ ok: true, booking_id: b.id, messages: rows });
});

// Inbox: all bookings with their thread + last activity, newest activity first.
router.get("/client/inbox", (req, res) => {
  const b = req.user;
  const bookings = db.prepare(`SELECT * FROM bookings WHERE subscriber_id=? ORDER BY event_date ASC`).all(req.user.id);
  const convos = bookings.map((bk) => {
    const msgs = db.prepare(`SELECT * FROM messages WHERE booking_id=? ORDER BY created_at ASC, id ASC`).all(bk.id);
    const last = msgs[msgs.length - 1] || null;
    const lastStaff = [...msgs].reverse().find((m) => m.sender_role === "staff") || null;
    const lastClient = [...msgs].reverse().find((m) => m.sender_role === "client") || null;
    const pending = !!(last && last.sender_role === "client" && (!lastStaff || lastStaff.created_at < last.created_at));
    return { booking: bookingView(bk), pending, last_message_at: last ? last.created_at : null, message_count: msgs.length };
  });
  convos.sort((a, c) => (c.last_message_at || "").localeCompare(a.last_message_at || ""));
  res.json({ ok: true, conversations: convos });
});

router.post("/client/bookings/:id/messages", (req, res) => {
  const b = clientBookingOr404(req, res); if (!b) return;
  const body = (req.body && req.body.body || "").trim();
  if (!body) return res.status(400).json({ ok: false, error: "Message can't be empty." });
  const r = db.prepare(`INSERT INTO messages (booking_id, sender_id, sender_role, sender_name, body) VALUES (?,?, 'client',?,?)`).run(b.id, req.user.id, req.user.name, body);
  const msg = db.prepare(`SELECT * FROM messages WHERE id=?`).get(r.lastInsertRowid);
  notify.notifyNewMessage(b, msg).catch(() => {});
  res.json({ ok: true, message: msg });
});

router.get("/client/bookings/:id/payments", (req, res) => {
  const b = clientBookingOr404(req, res); if (!b) return;
  const rows = db.prepare(`SELECT * FROM payments WHERE booking_id=? ORDER BY created_at ASC`).all(b.id);
  res.json({ ok: true, payments: rows, due_cents: Math.max(0, b.deposit_cents - (b.deposit_paid ? b.deposit_cents : 0) + b.final_cents - (b.final_paid ? b.final_cents : 0)) });
});

router.post("/client/bookings/:id/checkout/final", (req, res) => {
  const b = clientBookingOr404(req, res); if (!b) return;
  if (b.final_paid) return res.status(400).json({ ok: false, error: "Final payment is already settled." });
  const due = b.deposit_paid ? b.final_cents : (b.deposit_cents + b.final_cents);
  payments.createCheckoutSession({
    amount_cents: due,
    kind: b.deposit_paid ? "final" : "deposit",
    booking_id: b.id, subscriber_id: req.user.id, email: req.user.email, name: req.user.name,
    descriptor: `Balance — ${b.package}, ${b.location}`,
    success_url: `${req.headers.origin || ""}/#/portal/bookings`,
    cancel_url: `${req.headers.origin || ""}/#/portal/bookings`,
  }).then((r) => res.json({ ok: true, ...r }))
    .catch((e) => res.status(500).json({ ok: false, error: e.message }));
});

// ---------------------------------------------------------------- staff
router.get("/admin/stats", requireStaff, (req, res) => {
  const h = schedule.horizonRange();
  const now = new Date().toISOString().slice(0, 10);
  const one = (q, p) => db.prepare(q).get(...(p || [])).c;
  const total = one(`SELECT COUNT(*) c FROM bookings`);
  const pending = one(`SELECT COUNT(*) c FROM bookings WHERE status='pending'`);
  const confirmed = one(`SELECT COUNT(*) c FROM bookings WHERE status='confirmed'`);
  const confirmedUpcoming = one(`SELECT COUNT(*) c FROM bookings WHERE status='confirmed' AND event_date >= ?`, [now]);
  const awaitingDeposit = one(`SELECT COUNT(*) c FROM bookings WHERE deposit_paid=0 AND status NOT IN ('cancelled','completed')`);
  const outstanding = one(`SELECT COALESCE(SUM((deposit_cents - CASE WHEN deposit_paid THEN deposit_cents ELSE 0 END) + (final_cents - CASE WHEN final_paid THEN final_cents ELSE 0 END)),0) c FROM bookings WHERE status NOT IN ('cancelled','completed') AND event_date >= ?`, [now]);
  const revenue = one(`SELECT COALESCE(SUM(CASE WHEN deposit_paid THEN deposit_cents ELSE 0 END + CASE WHEN final_paid THEN final_cents ELSE 0 END),0) c FROM bookings WHERE status <> 'cancelled'`);
  const unanswered = one(`
    SELECT COUNT(*) c FROM bookings b
    WHERE b.status IN ('pending','confirmed')
      AND b.id IN (
        SELECT t.bid FROM (
          SELECT booking_id AS bid, MAX(id) AS mid FROM messages GROUP BY booking_id
        ) t JOIN messages m ON m.id = t.mid
        WHERE m.sender_role = 'client'
      )`);
  const staffQueue = db.prepare(`
    SELECT b.*, su.name AS client_name, su.email AS client_email, su.igname AS client_ig
    FROM bookings b JOIN subscribers su ON su.id=b.subscriber_id
    WHERE b.deposit_paid=0 AND b.status NOT IN ('cancelled','completed')
    ORDER BY b.created_at ASC LIMIT 10
  `).all().map(bookingView);
  const next7 = db.prepare(`
    SELECT b.*, s.event_name, s.status AS schedule_status FROM bookings b LEFT JOIN schedule s ON s.id=b.schedule_id
    WHERE b.event_date >= ? AND b.event_date < date(?, '+7 days') ORDER BY b.event_date LIMIT 14
  `).all(now, now).map(bookingView);
  const stats = {
    total, pending, confirmed, confirmedUpcoming, awaitingDeposit, outstanding, revenue, unanswered,
    schedule: { total: one(`SELECT COUNT(*) c FROM schedule WHERE event_date BETWEEN ? AND ?`, [h.from, h.to]), ...schedule.countByStatus() },
    bookings: { total, pending, confirmed, outstanding_cents: outstanding },
    subscribers: {
      total: one(`SELECT COUNT(*) c FROM subscribers WHERE role='client'`),
      active: one(`SELECT COUNT(*) c FROM subscribers WHERE role='client' AND subscription_status='active'`),
    },
    staffQueue,
    next7,
  };
  res.json({ ok: true, stats });
});

router.get("/admin/schedule", requireStaff, (req, res) => {
  const rows = schedule.getAvailability({ from: req.query.from, to: req.query.to, q: req.query.q });
  res.json({ ok: true, count: rows.length, horizon: schedule.horizonRange(), rows });
});

router.post("/admin/schedule", requireStaff, (req, res) => {
  const { date, location, event, status, manager } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return res.status(400).json({ ok: false, error: "date (yyyy-mm-dd) required" });
  if (!location) return res.status(400).json({ ok: false, error: "location required" });
  const m = managerFor(location);
  const allowed = ["open", "tentative", "booked"];
  const st = allowed.includes(status) ? status : "open";
  const row = schedule.getRow(date, location) || null;
  const rec = { event_date: date, location, is_caribbean: m.isCaribbean ? 1 : 0, event_name: event || null, manager: (manager === "Jelani" || manager === "Marcus") ? manager : m.manager, status: st, raw: JSON.stringify(req.body) };
  if (row) {
    db.prepare(`UPDATE schedule SET is_caribbean=@is_caribbean, event_name=@event_name, manager=@manager, status=@status, sync_source='manual' WHERE id=@id`)
      .run({ ...rec, id: row.id });
    return res.json({ ok: true, updated: row.id });
  }
  schedule.upsertSchedule([{ date, location, event, status: st, manager: (rec.manager) }], "manual");
  res.json({ ok: true, created: true });
});

// Edit a specific schedule row by id (date/location/status/event/manager).
router.put("/admin/schedule/:id", requireStaff, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM schedule WHERE id=?`).get(id);
  if (!row) return res.status(404).json({ ok: false, error: "Schedule row not found." });
  const b = req.body || {};
  const date = (b.date || row.event_date);
  const location = (b.location != null && b.location.trim()) ? b.location.trim() : row.location;
  const { manager: mgr, isCaribbean } = managerFor(location);
  const manager = (b.manager === "Jelani" || b.manager === "Marcus") ? b.manager : mgr;
  const event_name = (b.event_name != null ? String(b.event_name).trim() : row.event_name) || null;
  const allowed = ["open", "tentative", "booked"];
  const status = allowed.includes(b.status) ? b.status : row.status;
  const bookedBy = status !== "booked" ? null : row.booked_by_booking_id;
  db.prepare(`
    UPDATE schedule
    SET event_date=@date, location=@location, is_caribbean=@is_caribbean,
        event_name=@event_name, manager=@manager, status=@status,
        booked_by_booking_id=@bookedBy, sync_source='manual', synced_at=datetime('now')
    WHERE id=@id
  `).run({ date, location, is_caribbean: isCaribbean ? 1 : 0, event_name, manager, status, bookedBy, id });
  res.json({ ok: true, updated: row.id, row: db.prepare(`SELECT * FROM schedule WHERE id=?`).get(id) });
});

router.post("/admin/schedule/sync", requireStaff, (req, res) => {
  schedule.syncSchedule().then((r) => res.json({ ok: true, ...r }))
    .catch((e) => res.status(502).json({ ok: false, error: e.message }));
});

router.get("/admin/bookings", requireStaff, (req, res) => {
  const rows = db.prepare(`
    SELECT b.*, s.event_name, s.status AS schedule_status, su.name AS client_name, su.email AS client_email, su.igname AS client_ig
    FROM bookings b LEFT JOIN schedule s ON s.id=b.schedule_id LEFT JOIN subscribers su ON su.id=b.subscriber_id
    ORDER BY b.event_date DESC LIMIT 500
  `).all();
  res.json({ ok: true, bookings: rows.map(bookingView) });
});

router.patch("/admin/bookings/:id", requireStaff, (req, res) => {
  const b = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(req.params.id);
  if (!b) return res.status(404).json({ ok: false, error: "Not found." });
  const { status, manager, staff, equipment, notes, package: pkg, location, venue, venue_details, final_paid, deposit_paid, event_date } = req.body || {};
  const sets = [], args = [];
  if (status) { sets.push("status=?"); args.push(status); }
  if (manager) { sets.push("manager=?"); args.push(manager); }
  if (pkg) { sets.push("package=?"); args.push(pkg); }
  if (location) { sets.push("location=?"); args.push(location); }
  if (venue) { sets.push("venue=?"); args.push(venue); }
  if (venue_details !== undefined) { sets.push("venue_details=?"); args.push(venue_details); }
  if (event_date) { sets.push("event_date=?"); args.push(event_date); }
  if (notes !== undefined) { sets.push("notes=?"); args.push(notes); }
  if (staff !== undefined) { sets.push("staff=?"); args.push(JSON.stringify(Array.isArray(staff) ? staff : [])); }
  if (equipment !== undefined) { sets.push("equipment=?"); args.push(JSON.stringify(Array.isArray(equipment) ? equipment : [])); }
  if (deposit_paid !== undefined) { sets.push("deposit_paid=?"); args.push(deposit_paid ? 1 : 0); if (deposit_paid && !b.deposit_paid) { sets.push("deposit_paid_at=datetime('now')"); payments.setBookingDepositPaid(b.id); } }
  if (final_paid !== undefined) { sets.push("final_paid=?"); args.push(final_paid ? 1 : 0); if (final_paid && !b.final_paid) { sets.push("final_paid_at=datetime('now')"); payments.setBookingFinalPaid(b.id); } }
  if (!sets.length) return res.status(400).json({ ok: false, error: "Nothing to update." });
  args.push(b.id);
  db.prepare(`UPDATE bookings SET updated_at=datetime('now'), ${sets.join(", ")} WHERE id=?`).run(...args);
  const updated = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(b.id);
  res.json({ ok: true, booking: bookingView(updated) });
});

router.get("/admin/bookings/:id/messages", requireStaff, (req, res) => {
  const id = Number(req.params.id);
  const b = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(id);
  if (!b) return res.status(404).json({ ok: false, error: "Booking not found." });
  const rows = db.prepare(`SELECT * FROM messages WHERE booking_id=? ORDER BY created_at ASC, id ASC`).all(id);
  res.json({ ok: true, booking_id: b.id, messages: rows });
});

router.post("/admin/bookings/:id/messages", requireStaff, (req, res) => {
  const b = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(req.params.id);
  if (!b) return res.status(404).json({ ok: false, error: "Not found." });
  const body = (req.body && req.body.body || "").trim();
  if (!body) return res.status(400).json({ ok: false, error: "Message can't be empty." });
  const r = db.prepare(`INSERT INTO messages (booking_id, sender_id, sender_role, sender_name, body) VALUES (?,?, 'staff',?,?)`).run(b.id, req.user.id, req.user.name, body);
  const msg = db.prepare(`SELECT * FROM messages WHERE id=?`).get(r.lastInsertRowid);
  // Client gets an email copy of the staff reply.
  const sub = db.prepare(`SELECT email FROM subscribers WHERE id=?`).get(b.subscriber_id);
  if (sub && sub.email) notify.mail({ to: [sub.email], subject: `Re: ${b.location} — ${b.manager}`, text: `${req.user.name}: ${body}\n\n— DJ Avalanche Portal` }).catch(() => {});
  res.json({ ok: true, message: msg });
});

router.get("/admin/messages", requireStaff, (req, res) => {
  const since = req.query.since || "2000-01-01";
  const rows = db.prepare(`
    SELECT m.*, b.location, b.event_date, b.manager, b.status AS booking_status,
      su.name AS client_name, su.email AS client_email
    FROM messages m
    JOIN bookings b ON b.id=m.booking_id
    LEFT JOIN subscribers su ON su.id=b.subscriber_id
    WHERE m.created_at >= ? ORDER BY m.created_at DESC LIMIT 300
  `).all(since);
  res.json({ ok: true, messages: rows });
});

router.post("/admin/bookings/:id/remind", requireStaff, async (req, res) => {
  const b = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(req.params.id);
  if (!b) return res.status(404).json({ ok: false, error: "Not found." });
  const b0 = req.body || {};
  const kind = b0.type || b0.kind;
  const daysMap = { t14: 14, t7: 7, t1: 1, "14": 14, "7": 7, "1": 1 };
  try {
    if (kind === "final" || kind === "final_alert") { await notify.notifyFinalAlert(b); return res.json({ ok: true, sent: true, kind }); }
    if (b0.days === 14 || b0.days === 7 || b0.days === 1) { await notify.notifyReminder(b, b0.days); return res.json({ ok: true, sent: true, kind: "t" + b0.days }); }
    const days = daysMap[kind];
    if (days) { await notify.notifyReminder(b, days); return res.json({ ok: true, sent: true, kind }); }
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
  res.status(400).json({ ok: false, error: "Pass {type:'t14'|'t7'|'t1'|'final'} " });
});

// ---------------------------------------------------------------- mock payments
router.get("/mock-confirm", (req, res) => {
  if (!payments.mockEnabled()) return res.status(403).json({ ok: false, error: "Mock payments disabled." });
  const session = req.query.session;
  if (!session) return res.status(400).json({ ok: false, error: "Missing session." });
  try {
    const result = payments.completePayment({ sessionRef: String(session) });
    // fire the right notifications
    const p = db.prepare(`SELECT * FROM payments WHERE external_id=? ORDER BY id DESC LIMIT 1`).get(session);
    if (p && p.booking_id) {
      const b = db.prepare(`SELECT * FROM bookings WHERE id=?`).get(p.booking_id);
      if (b) {
        if (p.kind === "deposit") notify.notifyDepositConfirmed(b).catch(() => {});
      }
    }
    const returnTo = req.query.return_to || `${req.headers.referer || "#/portal/bookings"}`;
    res.json({ ok: true, result, return_to: returnTo });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
