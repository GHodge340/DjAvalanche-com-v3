/**
 * Vercel Serverless Function: POST /api/booking
 *
 * Delivers a booking inquiry from the contact form via:
 *   1. Telegram Bot (primary, free, unlimited)  — if TELEGRAM_* env set
 *   2. SMTP email (Nodemailer, e.g. Zoho)        — if SMTP_* env set
 * At least one channel must be configured. A success response (200) is
 * returned when AT LEAST ONE channel delivers; otherwise 502.
 *
 * NEVER hardcode credentials — everything comes from environment variables
 * (see ENVIRONMENT.md). Telegram token/chat id are already stored locally
 * in ~/webdev/notifications/telegram.env and can be pasted into the Vercel
 * dashboard as TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID.
 */
const nodemailer = require("nodemailer");
const { buildBookingMessage, sendTelegram } = require("../../shared/notify");

const REQUIRED_FIELDS = ["name", "email", "igname", "message"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z0-9]{2,}$/i;

// Default recipients when BOOKING_MAIL_TO is not set.
const DEFAULT_RECIPIENTS = ["GHodge.vi@gmail.com", "thedjavalanche@gmail.com", "pepper.dbgassistant@gmail.com"];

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
  if (typeof data.message === "string" && data.message.trim().length > 2000) {
    errors.message = "Message is too long (max 2000 characters).";
  }
  return { errors, ok: Object.keys(errors).length === 0 };
}

function smtpConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function deliverBySmtp(name, email, igname, message) {
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.zoho.com",
    port: parseInt(process.env.SMTP_PORT || "465", 10),
    secure: String(process.env.SMTP_SECURE || "true").toLowerCase() !== "false",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  const to = (process.env.BOOKING_MAIL_TO || DEFAULT_RECIPIENTS.join(", ")).trim();
  await transport.sendMail({
    from: `"${process.env.BOOKING_FROM_NAME || "DJ Avalanche Website"}" <${process.env.SMTP_USER}>`,
    to,
    replyTo: email.trim(),
    subject: `New Booking Inquiry from ${name.trim()}`,
    text: buildBookingMessage(name, email, igname, message, new Date().toUTCString())
      .replace(/🎧/g, "").replace(/─/g, "-"), // plain-text email
  });
}

async function deliverByTelegram(name, email, igname, message) {
  const text = buildBookingMessage(name, email, igname, message, new Date().toUTCString());
  return sendTelegram(text);
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  const { errors, ok } = validate(req.body);
  if (!ok) return res.status(400).json({ ok: false, errors });

  const telegramConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
  if (!telegramConfigured && !smtpConfigured()) {
    return res.status(503).json({
      ok: false,
      error: "No delivery channel configured. Set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID, or SMTP_USER + SMTP_PASS.",
    });
  }

  const { name, email, igname, message } = req.body;
  const results = [];

  if (telegramConfigured) {
    results.push(await deliverByTelegram(name, email, igname, message));
  }
  if (smtpConfigured) {
    try {
      await deliverBySmtp(name, email, igname, message);
      results.push({ ok: true });
    } catch (err) {
      console.error("Booking email failed:", err && err.message ? err.message : err);
      results.push({ ok: false, error: err.message });
    }
  }

  const delivered = results.some((r) => r.ok);
  if (!delivered) {
    return res.status(502).json({
      ok: false,
      error: "We could not deliver your booking request just now. Please try again later or reach us on Instagram @djavalanche.",
      details: results.map((r) => r.error).filter(Boolean),
    });
  }

  return res.status(200).json({ ok: true, deliveredVia: results.filter((r) => r.ok).length });
};
