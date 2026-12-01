# Environment Variables (Booking Portal)

The booking form posts to the Vercel serverless function `client/api/booking.js`.
**All credentials must be provided via environment variables — never hardcode them.**

## Delivery channels (at least one required)

Messages are delivered to **every** configured channel; the request succeeds if
**at least one** delivers. Recommended setup:

### ✅ Channel 1 — Telegram (free, unlimited, primary)

Already configured locally in `~/webdev/notifications/telegram.env`.
Paste the same two values into Vercel:

| Variable | Source |
|---|---|
| `TELEGRAM_BOT_TOKEN` | `TELEGRAM_BOT_TOKEN` in `~/webdev/notifications/telegram.env` |
| `TELEGRAM_CHAT_ID` | `TELEGRAM_CHAT_ID` in `~/webdev/notifications/telegram.env` |

### Channel 2 — Email via SMTP (optional; e.g. Zoho `moneywatcher@zohomail.com`)

| Variable | Required | Description |
|---|---|---|
| `SMTP_USER` | ✅ (for this channel) | Mailbox used for SMTP auth + FROM |
| `SMTP_PASS` | ✅ (for this channel) | SMTP / app-specific password (rotate the old one — it was committed to public git) |
| `BOOKING_MAIL_TO` | optional | Default: `GHodge.vi@gmail.com, thedjavalanche@gmail.com, pepper.dbgassistant@gmail.com` |

Optional SMTP vars: `SMTP_HOST` (smtp.zoho.com), `SMTP_PORT` (465), `SMTP_SECURE` (true), `BOOKING_FROM_NAME`.

> Note: Zoho currently blocks `moneywatcher@zohomail.com` with 550 5.4.6 (unusual
> activity). Unblock via mail.zoho.com → UnblockMe before relying on email.
Telegram works regardless.

## Vercel project settings

1. **Root directory:** set it in the Vercel dashboard → Project → **Settings → Git → Root Directory** = `client`
   (this is a project setting, NOT a property of `vercel.json` — Vercel rejects `rootDirectory` in the JSON schema).
2. **Build/Node.js version:** set to **Node 24** (or env var `VERCEL_NODE_VERSION=node@24`).
3. Add the env vars above in **Production, Preview and Development**.

## ⚠️ Security rotation (do this before deploying)

The previous code committed real SMTP credentials and EmailJS keys to this git
history:

1. **Rotate the Zoho mailbox password** — the old SMTP password for `moneywatcher@zohomail.com`
   was committed to public git history: treat it as compromised and set a new app-specific password.
2. If you keep Zoho, generate an **app-specific / SMTP-only password** as `SMTP_PASS`.
3. If you keep EmailJS anywhere, **regenerate its public key** (old key shipped in JS).
4. The Telegram bot token now lives only in `~/webdev/notifications/telegram.env`
   and Vercel env vars — it is already in a private dir with 700 perms, but
   **do not commit it** and regenerate it via @BotFather if you suspect leakage.

## Local test

```bash
cd server && npm install
set -a; . ~/webdev/notifications/telegram.env; set +a
node index.js
```

Then in another shell (uses the Telegram channel — no mailbox needed):

```bash
kill $(lsof -t -i tcp:3111) 2>/dev/null  # if already running, restart first
curl -sS -X POST http://localhost:3111/booking \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test","email":"test@example.com","igname":"@testig","message":"Local booking test — please ignore"}'
```

Expect `{"ok":true}` **and** a message in your Telegram chat.

To also test the email channel, export `SMTP_USER` / `SMTP_PASS` (and optionally
`BOOKING_MAIL_TO`) in the server's environment before starting it.
