/**
 * Local dev / alternative hosting backend for the booking form.
 * Mirrors client/api/booking.js (the Vercel serverless function),
 * so the exact same curl tests work against both.
 *
 * Run locally:
 *   SMTP_USER=you@zohomail.com SMTP_PASS=your-smtp-pass node index.js
 *
 * NOTE: All credentials come from environment variables. Never commit them.
 */
const cors = require("cors");
const express = require("express");
const nodemailer = require("nodemailer");
const { buildBookingMessage, sendTelegram } = require("../shared/notify");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: "25mb" }));

const REQUIRED_FIELDS = ["name", "email", "igname", "message"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z0-9]{2,}$/i;

// Default recipients when BOOKING_MAIL_TO is not set.
const DEFAULT_RECIPIENTS = ["GHodge.vi@gmail.com", "thedjavalanche@gmail.com", "pepper.dbgassistant@gmail"];

function validate(body) {
  const data = body || {};
  const errors = {};
  for (const field of REQUIRED_FIELDS) {
    if (typeof data[field] !== "string" || data[field].trim() === "") {
      errors[field] = "This field is required.";
    }
  }
  if (typeof data.email === "string" && data.email.trim() !== "" && !EMAIL_RE.test(data.email.trim())) {
    errors.email = "Please enter a valid email address.";
  }
  return { errors, ok: Object.keys(errors).length === 0 };
}

function smtpAvailable() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

app.get("/", (req, res) => {
  const telegram = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
  res.json({ ok: true, message: "Server is running. POST /booking to submit an inquiry.", channels: { telegram, smtp: smtpAvailable() } });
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

  if (telegram) {
    results.push(await sendTelegram(buildBookingMessage(name, email, igname, message, receivedAt)));
  }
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
        to,
        replyTo: email.trim(),
        subject: `New Booking Inquiry from ${name.trim()}`,
        text: buildBookingMessage(name, email, igname, message, receivedAt).replace(/🎧/g, "").replace(/─/g, "-"),
      });
      results.push({ ok: true });
    } catch (err) {
      console.error("Booking email failed:", err && err.message ? err.message : err);
      results.push({ ok: false, error: err.message });
    }
  }

  if (!results.some((r) => r.ok)) {
    return res.status(502).json({ ok: false, error: "We could not deliver your booking request just now. Please try again later or reach us on Instagram @djavalanche.", details: results.map((r) => r.error).filter(Boolean) });
  }
  return res.status(200).json({ ok: true });
});

// Export for usage as a serverless function / testing; listen only when run directly.
if (require.main === module) {
  app.listen(PORT, () => console.log(`Booking server listening on :${PORT}`));
}

module.exports = app;
