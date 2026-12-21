/**
 * Reminder worker: runs on an interval and sends
 *   - T-14 / T-7 / T-1 reminders (to clients)
 *   - Final-payment alerts (to clients + staff) when the event is close
 *     and the balance is unpaid, but only once.
 * Idempotent via the notifications table (guards on kind+booking+window).
 *
 * Set PORTAL_WORKER_INTERVAL_MS to tune (default 15 min). Set
 * PORTAL_DISABLE_WORKER=1 to turn off (e.g. in tests).
 */
const { db } = require("./db");
const notify = require("./notify");

const INTERVAL_MS = process.env.PORTAL_WORKER_INTERVAL_MS
  ? parseInt(process.env.PORTAL_WORKER_INTERVAL_MS, 10)
  : 15 * 60 * 1000;

function todayUTC() {
  const d = new Date();
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return (n) => new Date(start + n * 86400000).toISOString().slice(0, 10);
}

function hasNotified(booking_id, kind) {
  return Boolean(db.prepare(`SELECT id FROM notifications WHERE booking_id=? AND kind=?`).get(booking_id, kind));
}

/**
 * Scan upcoming bookings and fire due reminders. Returns what was sent.
 */
async function runCycle() {
  const addDays = todayUTC();
  const today = addDays(0);
  const sent = [];
  const due = db.prepare(`
    SELECT * FROM bookings
    WHERE (status = 'deposit_paid' AND final_paid = 0) OR status = 'confirmed'
    ORDER BY event_date ASC LIMIT 200
  `).all().filter((b) => b.event_date >= today);

  for (const b of due) {
    const eventDay = Date.parse(b.event_date + "T00:00:00Z");
    const todayMs = Date.parse(today + "T00:00:00Z");
    const days = Math.round((eventDay - todayMs) / 86400000);
    for (const t of [14, 7, 1]) {
      if (days === t && !hasNotified(b.id, `t${t}`)) {
        try { await notify.notifyReminder(b, t); sent.push({ booking: b.id, kind: `t${t}` }); } catch (e) { /* ignore */ }
      }
    }
    if (!b.final_paid && days <= 14 && days >= 1 && !hasNotified(b.id, "final_alert")) {
      try { await notify.notifyFinalAlert(b); sent.push({ booking: b.id, kind: "final_alert" }); } catch (e) { /* ignore */ }
    }
  }
  return sent;
}

let timer = null;
function start() {
  if (process.env.PORTAL_DISABLE_WORKER === "1" || timer) return timer;
  const tick = () => { runCycle().then((s) => { if (s.length) console.log(`[portal-worker]`, JSON.stringify(s)); }).catch((e) => console.error("[portal-worker] error:", e.message)); };
  timer = setInterval(tick, INTERVAL_MS);
  if (timer.unref) timer.unref();
  const boot = setTimeout(tick, 5000);
  if (boot.unref) boot.unref();
  return timer;
}
function stop() { if (timer) { clearInterval(timer); timer = null; } }

module.exports = { start, stop, runCycle };
