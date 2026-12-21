/**
 * Local dev / alternative hosting backend.
 *
 *   1. The original booking-inquiry endpoint (POST /booking)
 *   2. The Portal API (mounted at /portal/api/*) — members, Stripe
 *      deposits/finals, availability from the staff calendar, messages,
 *      and the staff operations dashboard.
 *   3. Static files for local development of the React build (client/build)
 *
 * Run:
 *   set -a; source .env; set +a
 *   node server/portal/seed.js          # one-time: calendar + demo users
 *   node server/index.js
 * Then visit http://localhost:3001
 */
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const express = require("express");
const nodemailer = require("nodemailer");
const { buildBookingMessage, sendTelegram } = require("../shared/notify");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: "25mb" }));

// ---------------------------------------------------------------- portal
const { db } = require("./portal/db");
const { syncSchedule } = require("./portal/schedule");
const portalRoutes = require("./portal/routes");
const worker = require("./portal/worker");
const { run: seed } = require("./portal/seed");

// Keep the local schedule table in sync with the staff calendar source
// at startup (snapshot file, public CSV, or Sheets API — see schedule.js).
(async () => {
  try {
    const r = await syncSchedule();
    console.log(`[portal] schedule synced from ${r.source} (${r.rows} rows)`);
  } catch (e) {
    console.warn(`[portal] schedule sync failed: ${e.message}`);
  }
})();

app.use("/portal/api", portalRoutes);

// ---------------------------------------------------------------- static site (dev)
const BUILD_DIR = path.join(__dirname, "..", "client", "build");
if (fs.existsSync(BUILD_DIR)) {
  app.use(express.static(BUILD_DIR, { extensions: ["html"] }));
  app.get(/^(?!\/(portal|booking)).*/, (req, res) => {
    res.sendFile(path.join(BUILD_DIR, "index.html"));
  });
}

// ---------------------------------------------------------------- original inquiry endpoint
const REQUIRED_FIELDS = ["name", "email", "igname", "message"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z0-9]{2,}$/i;
const DEFAULT_RECIPIENTS = ["GHodge.vi@gmail.com", "thedjavalanche@gmail.com", "pepper.dbgassistant@gmail"];

function validate(body) {
  const data = body || {};
  const errors = {};
  for (const field of REQUIRED_FIELDS) {
    if (typeof data[field] !== "string" || data[field].trim() === "") errors[field] = "This field is required.";
  }
  if (typeof data.email === "string" && data.email.trim() !== "" && !EMAIL_RE.test(data.email.trim())) errors.email = "Please enter a valid email address.";
  return { errors, ok: Object.keys(errors).length === 0 };
}
function smtpAvailable() { return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS); }

app.get("/", (req, res) => {
  res.json({ ok: true, message: "DJ Avalanche backend. POST /booking for inquiries; /portal/api/* for the members portal." });
});

app.post("/booking", async (req, res) => {
  const { errors, ok } = validate(req.body);
  if (!ok) return res.status(400).json({ ok: false, errors });
  const telegram = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
  if (!telegram && !smtpAvailable()) {
    return res.status(503).json({ ok: false, error: "No delivery channel configured. Set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, or SMTP_USER + SMTP_PASS." });
  }
  const { name, email, igname, message } = req.body;
  const receivedAt = new Date().toUTCString();
  const results = [];
  if (telegram) results.push(await sendTelegram(buildBookingMessage(name, email, igname, message, receivedAt)));
  if (smtpAvailable()) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.zoho.com",
      port: parseInt(process.env.SMTP_PORT || "465", 10),
      secure: String(process.env.SMTP_SECURE || "true").toLowerCase() !== "false",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    const to = (process.env.BOOKING_MAIL_TO || DEFAULT_RECIPIENTS.join(", ")).trim();
    try {
      await transport.sendMail({
        from: `"${process.env.BOOKING_FROM_NAME || "DJ Avalanche Website"}" <${process.env.SMTP_USER}>`,
        to, replyTo: email.trim(),
        subject: `New Booking Inquiry from ${name.trim()}`,
        text: buildBookingMessage(name, email, igname, message, receivedAt),
      });
      results.push({ ok: true });
    } catch (err) {
      results.push({ ok: false, error: err.message });
    }
  }
  if (!results.some((r) => r.ok)) {
    return res.status(502).json({ ok: false, error: "We could not deliver your booking request just now.", details: results.map((r) => r.error).filter(Boolean) });
  }
  res.json({ ok: true });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`DJ Avalanche backend on :${PORT}  (portal: http://localhost:${PORT}/#/portal)`);
    worker.start();
  });
}

module.exports = app;
