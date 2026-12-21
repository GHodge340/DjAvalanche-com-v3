/**
 * Seeds the staff calendar snapshot (a realistic 24-month horizon of shows)
 * and demo accounts. Run with:  node server/portal/seed.js --yes
 *
 * - Writes server/data/schedule.snapshot.json if it does not exist
 *   (override with SCHEDULE_SNAPSHOT_PATH).
 * - Creates staff logins (role: staff, always have portal access):
 *     staff@djavalanche.com   / demo1234   (Jelani & Marcus operations)
 * - Creates a demo client with an ACTIVE subscription:
 *     client@demo.com         / demo1234
 * - Creates one confirmed booking (deposit + final paid) and one
 *   deposit-paid booking with a message thread, so dashboards have content.
 * Idempotent: existing users keep their data.
 */
const path = require("path");
const fs = require("fs");
const { db } = require("./db");
const { hashPassword } = require("./auth");
const { SNAPSHOT_PATH, upsertSchedule } = require("./schedule");
const { managerFor, PACKAGES } = require("./packages");

const iso = (d) => d.toISOString().slice(0, 10);
function addDays(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }

function generateSnapshot() {
  const rows = [];
  const now = new Date(); now.setUTCHours(12, 0, 0, 0);
  const months = parseInt(process.env.AVAILABILITY_MONTHS || "24", 10);
  const end = addDays(now, months * 30);

  const venues = [
    { loc: "St. Thomas, USVI", ev: "Roadmarch" },
    { loc: "St. Croix, USVI", ev: "Soccer Ball / Party" },
    { loc: "Miami, FL", ev: "Block Party" },
    { loc: "New York, NY", ev: "Soca Brainwash" },
    { loc: "Amsterdam, NL", ev: "Melkweg" },
    { loc: "Kingston, Jamaica", ev: "Full Riddim" },
    { loc: "Toronto, Canada", ev: "Caribbean Fest" },
    { loc: "Atlanta, GA", ev: "Private Event" },
    { loc: "Tortola, BVI", ev: "Beach Party" },
    { loc: "Seattle, WA", ev: "House Party" },
  ];

  // Pattern: one featured show roughly every 10-14 days, alternating venues.
  let i = 7; // first event ~7 days out
  let vi = 0;
  for (let d = now; d <= end; d = addDays(d, 9 + ((vi * 3) % 5))) {
    const v = venues[vi % venues.length];
    const m = managerFor(v.loc);
    // deterministic-ish mix of statuses:
    const roll = (7 + vi * 8) % 10; // 7,5,3,1,9 repeating
    let status = "open";
    if (roll === 3) status = "booked";
    else if (roll === 4 || roll === 9) status = "tentative";
    rows.push({
      date: iso(d),
      location: v.loc,
      event: v.ev,
      status,
      manager: m.manager,
    });
    vi++; i++;
  }
  return rows;
}

function upsertUser({ email, name, password, role, sub }) {
  const existing = db.prepare(`SELECT * FROM subscribers WHERE lower(email)=lower(?)`).get(email);
  if (existing) {
    db.prepare(`UPDATE subscribers SET role=?, name=? WHERE id=?`).run(role, name, existing.id);
    if (sub) {
      db.prepare(`UPDATE subscribers SET subscription_status='active', subscription_expires_at=datetime('now','+365 days') WHERE id=?`).run(existing.id);
    }
    return existing.id;
  }
  const r = db.prepare(`
    INSERT INTO subscribers (email, password_hash, name, role, subscription_status, subscription_expires_at)
    VALUES (?,?,?,?, ?, ?)
  `).run(
    email, hashPassword(password), name, role,
    sub ? "active" : "none",
    sub ? new Date(Date.now() + 365 * 86400000).toISOString() : null
  );
  return r.lastInsertRowid;
}

async function run({ printOnly = false } = {}) {
  // 1) snapshot
  if (!fs.existsSync(SNAPSHOT_PATH)) {
    const rows = generateSnapshot();
    fs.mkdirSync(path.dirname(SNAPSHOT_PATH), { recursive: true });
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify({ meta: { generated: new Date().toISOString(), source: "seed" }, rows }, null, 2));
    console.log(`[seed] wrote snapshot with ${rows.length} events -> ${SNAPSHOT_PATH}`);
  } else {
    console.log(`[seed] snapshot exists -> ${SNAPSHOT_PATH}`);
  }

  // 2) load snapshot into the schedule table
  const snap = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
  const rows = snap.rows || snap;
  const written = upsertSchedule(rows, "snapshot");
  console.log(`[seed] upserted ${written} schedule rows`);

  // 3) users
  const staffId = upsertUser({ email: "staff@djavalanche.com", name: "Operations", password: "demo1234", role: "staff" });
  const jelaniId = upsertUser({ email: "jelani@djavalanche.com", name: "Jelani", password: "demo1234", role: "staff" });
  const marcusId = upsertUser({ email: "marcus@djavalanche.com", name: "Marcus", password: "demo1234", role: "staff" });
  const clientId = upsertUser({ email: "client@demo.com", name: "Demo Client", password: "demo1234", role: "client", sub: true });
  console.log(`[seed] users ok (staff=${staffId} jelani=${jelaniId} marcus=${marcusId} client=${clientId})`);

  // 4) demo bookings
  if (process.env.SEED_DEMO_BOOKINGS === "0") {
    console.log("[seed] demo bookings skipped (SEED_DEMO_BOOKINGS=0)");
    return;
  }
  const soon = db.prepare(`
    SELECT * FROM schedule WHERE status='open' AND event_date > date('now') ORDER BY event_date ASC LIMIT 6
  `).all();
  const carib = soon.find((r) => managerFor(r.location).isCaribbean) || soon[0];
  const nonCarib = soon.find((r) => !managerFor(r.location).isCaribbean) || soon[1] || soon[0];

  const hasAny = db.prepare(`SELECT COUNT(*) c FROM bookings WHERE subscriber_id=?`).get(clientId).c;
  if (hasAny === 0 && carib && nonCarib) {
    const p1 = PACKAGES[1]; // The Block
    const p2 = PACKAGES[0]; // The Mixer

    const insBooking = db.prepare(`
      INSERT INTO bookings (
        subscriber_id, schedule_id, event_date, location, venue, manager, package, status,
        total_cents, deposit_cents, deposit_paid, deposit_paid_at, final_cents, final_paid, final_paid_at,
        staff, equipment
      ) VALUES (
        @subscriber_id, @schedule_id, @event_date, @location, @venue, @manager, @package, 'confirmed',
        @total_cents, @deposit_cents, 1, datetime('now','-3 days'), @final_cents, 1, datetime('now','-1 day'),
        '[\"Jelani\",\"Sound tech\"]', '[\"Pro mixer\",\"DJ rig\",\"Backup deck\"]'
      )`);
    const b1 = insBooking.run({
      subscriber_id: clientId, schedule_id: carib.id, event_date: carib.event_date,
      location: carib.location, venue: carib.event_name,
      manager: managerFor(carib.location).manager, package: p1.slug,
      total_cents: p1.price_cents, deposit_cents: p1.deposit_cents, final_cents: p1.price_cents - p1.deposit_cents,
    });
    const insMsg = db.prepare(`
      INSERT INTO messages (booking_id, sender_id, sender_role, sender_name, body, created_at)
      VALUES (?,?,?,?,?, datetime('now','-? hours'))`);
    // (kept simple: 3 staff messages from Jelani)
    const msg1 = "Hey! Saw your booking came through — super stoked. Do you have your must-play list ready?";
    const msg2 = "Perfect. Marcus and I will lock in the load-in window once the venue confirms power.";
    const msg3 = "One thing — confirm which MC you're using so we can hand the mic properly.";
    const insMsg3 = db.prepare(`INSERT INTO messages (booking_id, sender_id, sender_role, sender_name, body, created_at) VALUES (?,?,?,?,?,?)`);
    insMsg3.run(b1.lastInsertRowid, jelaniId, "staff", "Jelani", msg1, "2026-01-01 10:00:00");
    insMsg3.run(b1.lastInsertRowid, jelaniId, "staff", "Jelani", msg2, "2026-01-02 10:00:00");
    insMsg3.run(b1.lastInsertRowid, jelaniId, "staff", "Jelani", msg3, "2026-01-03 10:00:00");

    const insBooking2 = db.prepare(`
      INSERT INTO bookings (
        subscriber_id, schedule_id, event_date, location, venue, manager, package, status,
        total_cents, deposit_cents, deposit_paid, deposit_paid_at, final_cents
      ) VALUES (
        @subscriber_id, @schedule_id, @event_date, @location, @venue, @manager, @package, 'deposit_paid',
        @total_cents, @deposit_cents, 1, datetime('now','-7 days'), @final_cents
      )`);
    const b2 = insBooking2.run({
      subscriber_id: clientId, schedule_id: nonCarib.id, event_date: nonCarib.event_date,
      location: nonCarib.location, venue: nonCarib.event_name,
      manager: managerFor(nonCarib.location).manager, package: p2.slug,
      total_cents: p2.price_cents, deposit_cents: p2.deposit_cents, final_cents: p2.price_cents - p2.deposit_cents,
    });

    const pay = db.prepare(`INSERT INTO payments (booking_id, subscriber_id, kind, amount_cents, currency, status, provider, external_id, paid_at) VALUES (?,?,?,?,?,?,?,?,?)`);
    pay.run(b1.lastInsertRowid, clientId, "deposit", p1.deposit_cents, "usd", "succeeded", "mock", "seed_dep_1", "2026-01-01 00:00:00");
    pay.run(b1.lastInsertRowid, clientId, "final", p1.final_cents, "usd", "succeeded", "mock", "seed_fin_1", "2026-01-01 00:00:00");
    pay.run(b2.lastInsertRowid, clientId, "deposit", p2.deposit_cents, "usd", "succeeded", "mock", "seed_dep_2", "2026-01-01 00:00:00");
    // Hold the schedule rows for the demo bookings (same as the live flow).
    db.prepare(`UPDATE schedule SET status='booked', booked_by_booking_id=@bid WHERE id=@sid`).run({ bid: b1.lastInsertRowid, sid: carib.id });
    db.prepare(`UPDATE schedule SET status='booked', booked_by_booking_id=@bid WHERE id=@sid`).run({ bid: b2.lastInsertRowid, sid: nonCarib.id });
    console.log(`[seed] demo bookings created: confirmed=#${b1.lastInsertRowid} (${carib.location})  deposit=#${b2.lastInsertRowid} (${nonCarib.location})`);
  }

  const stats = db.prepare(`SELECT (SELECT COUNT(*) FROM subscribers) subs, (SELECT COUNT(*) FROM schedule) events, (SELECT COUNT(*) FROM bookings) bookings, (SELECT COUNT(*) FROM messages) msgs`).get();
  console.log(`[seed] state:`, stats);
}

if (require.main === module) {
  run().then(() => console.log("[seed] done")).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = { run, generateSnapshot };
