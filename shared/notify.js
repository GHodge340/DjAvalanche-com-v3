/**
 * Shared notification helpers for the booking portal.
 * Used by both the Vercel serverless function (client/api/booking.js)
 * and the local Express server (server/index.js).
 *
 * Telegram is a fully free, unlimited delivery channel and is the
 * recommended primary route. Requires env vars:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
 * The token/chat id are already stored locally in ~/webdev/notifications/telegram.env.
 */
const crypto = require("crypto");

function buildBookingMessage(name, email, igname, message, receivedAt) {
  return (
    `🎧 NEW BOOKING INQUIRY — djavalanche.com\n` +
    `───────────────────────────\n` +
    `Name:      ${name}\n` +
    `Email:     ${email}\n` +
    `Instagram: ${igname}\n` +
    `\nMessage:\n${message}\n` +
    `───────────────────────────\n` +
    `Received: ${receivedAt}`
  );
}

/**
 * Send a text message to a Telegram chat via the Bot API.
 * Uses only env-configured credentials; never hardcoded.
 * @returns {Promise<{ok: boolean, error?: string}>}
 */
async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return { ok: false, error: "Telegram not configured (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing)." };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: text.slice(0, 4000), // Telegram message length cap is 4096; leave headroom
        disable_web_page_preview: true,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) return { ok: true };
    return { ok: false, error: `Telegram API ${res.status}: ${data.description || "unknown error"}` };
  } catch (err) {
    return { ok: false, error: `Telegram transport error: ${err.message}` };
  }
}

module.exports = { buildBookingMessage, sendTelegram };
