/**
 * Notifications for the portal.
 *   - Deposit confirmation         -> client (email) + staff (telegram/email)
 *   - New booking (pending)        -> staff (telegram/email)
 *   - T-14 / T-7 / T-1 reminders   -> client (email)
 *   - Final-payment alert          -> client (email) + staff (telegram/email)
 *   - New client message           -> staff (telegram/email)
 *
 * Channels: Telegram (shared/notify.js) + SMTP/Zoho (already in project .env).
 * Everything is best-effort; a delivery failure never blocks the booking flow.
 */
const { db } = require("./db");
const { sendTelegram } = require("../../shared/notify");
const { fmtUSD } = require("./packages");

const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const SMTP_HOST = process.env.SMTP_HOST || "smtp.zoho.com";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "465", 10);
const SMTP_SECURE = String(process.env.SMTP_SECURE || "true").toLowerCase() !== "false";
const FROM = `"${process.env.BOOKING_FROM_NAME || "DJ Avalanche"}" <${SMTP_USER || "noreply@djavalanche.com"}>`;
const STAFF_MAIL = (process.env.BOOKING_MAIL_TO || "").split(",").map((s) => s.trim()).filter(Boolean);

let transporter = null;
function smtpReady() {
  if (SMTP_USER && SMTP_PASS) {
    if (!transporter) {
      const nodemailer = require("nodemailer");
      transporter = nodemailer.createTransport({ host: SMTP_HOST, port: SMTP_PORT, secure: SMTP_SECURE, auth: { user: SMTP_USER, pass: SMTP_PASS } });
    }
    return true;
  }
  return false;
}

async function mail({ to, subject, text, replyTo }) {
  if (smtpReady() && to && to.length) {
    try { await transporter.sendMail({ from: FROM, to: to.join(", "), replyTo, subject, text }); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  }
  return { ok: false, error: "SMTP not configured" };
}

async function telegram(text) {
  try { return await sendTelegram(text); } catch (e) { return { ok: false, error: e.message }; }
}

function clientOf(booking) {
  return db.prepare(`SELECT name, email, igname FROM subscribers WHERE id=?`).get(booking.subscriber_id) || {};
}

function bookingBlock(b) {
  const d = new Date(b.event_date + "T12:00:00Z");
  const pretty = isNaN(d.getTime()) ? b.event_date : d.toUTCString().slice(0, 16);
  return (
    `Event:     ${b.package}\n` +
    `Date:      ${pretty}\n` +
    `Location:  ${b.location}\n` +
    `Manager:   ${b.manager}\n`
  );
}

function record(booking_id, kind) {
  try { db.prepare(`INSERT INTO notifications (booking_id, kind) VALUES (?,?)`).run(booking_id, kind); } catch (e) { /* ignore */ }
}

/**
 * Send one notification to both client (if clientText) and staff (if staffText).
 */
async function send({ booking, kind, clientText = null, staffText = null, subject }) {
  const c = clientOf(booking);
  const results = { client: [], staff: [] };
  if (clientText && c.email) {
    results.client.push(await mail({ to: [c.email], subject: subject || kind, text: clientText, replyTo: SMTP_USER || undefined }));
  }
  if (staffText) {
    const t = await telegram(staffText);
    results.staff.push({ channel: "telegram", ok: Boolean(t.ok), error: t.error });
    if (STAFF_MAIL.length) results.staff.push(await mail({ to: STAFF_MAIL, subject: subject || kind, text: staffText, replyTo: c.email }));
  }
  record(booking.id, kind);
  return results;
}

// ---------------- specific events ----------------

async function notifyDepositConfirmed(booking) {
  const c = clientOf(booking);
  await send({
    booking, kind: "deposit_confirmed",
    subject: "Deposit received — " + booking.location,
    clientText:
      `DJ Avalanche — deposit received 🎧\n\n` + bookingBlock(booking) +
      `${booking.manager} is your dedicated manager and will reach out shortly.\n` +
      `Balance of ${fmtUSD(booking.final_cents)} is due before the event.\n\n— The DJ Avalanche Team`,
    staffText: `💰 DEPOSIT PAID\n${bookingBlock(booking)}Client: ${c.name} <${c.email}>${c.igname ? "  IG @" + c.igname : ""}`,
  });
}

async function notifyNewBooking(booking) {
  const c = clientOf(booking);
  await send({
    booking, kind: "new_booking",
    subject: "New booking (pending) — " + booking.location,
    staffText: `🆕 NEW BOOKING (PENDING)\n${bookingBlock(booking)}Client: ${c.name} <${c.email}>${c.igname ? "  IG @" + c.igname : ""}`,
  });
}

async function notifyFinalAlert(booking) {
  const c = clientOf(booking);
  await send({
    booking, kind: "final_alert",
    subject: "Final payment reminder — " + booking.location,
    clientText:
      `DJ Avalanche — final payment reminder\n\n${bookingBlock(booking)}Final balance of ${fmtUSD(booking.final_cents)} is due before the event. Pay it in your portal (Bookings → Pay balance).\n\n— The DJ Avalanche Team`,
    staffText: `🔔 FINAL PAYMENT ALERT\n${bookingBlock(booking)}Balance ${fmtUSD(booking.final_cents)} — paid: ${booking.final_paid ? "yes" : "NO"}`,
  });
}

async function notifyReminder(booking, days) {
  await send({
    booking, kind: `t${days}`,
    subject: `${days} day${days === 1 ? "" : "s"} until ${booking.location}`,
    clientText:
      `DJ Avalanche — ${days} day${days === 1 ? "" : "s"} out! 🎉\n\n${bookingBlock(booking)}Confirm logistics with ${booking.manager} (load-in, power, must-plays).\n` +
      (booking.final_paid ? "" : `Note: final payment of ${fmtUSD(booking.final_cents)} is still due.\n`) +
      `See you there!\n\n— The DJ Avalanche Team`,
  });
}

async function notifyNewMessage(booking, message) {
  const c = clientOf(booking);
  await send({
    booking, kind: "new_message",
    subject: "New client message — " + booking.location,
    staffText: `💬 NEW MESSAGE from ${message.sender_name}\nBooking #${booking.id} · ${booking.location}\n"${String(message.body).slice(0, 500)}"`,
  });
}

module.exports = {
  smtpReady, mail, telegram, record,
  notifyDepositConfirmed, notifyNewBooking, notifyFinalAlert, notifyReminder, notifyNewMessage,
};
