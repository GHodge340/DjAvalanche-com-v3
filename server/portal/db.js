/**
 * Portal database — uses Node 22+ built-in `node:sqlite` (no native build step).
 *
 * The SQLite file lives in server/data/ (gitignored). It holds:
 *   subscribers, schedule (mirrors the staff calendar), bookings, payments,
 *   messages, notifications.
 */
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");

const DATA_DIR = path.join(__dirname, "..", "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.PORTAL_DB_PATH || path.join(DATA_DIR, "portal.db");
const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);

/**
 * Provide the better-sqlite `.transaction(fn)` sugar on top of node:sqlite.
 */
db.transaction = function (fn) {
  return function (arg) {
    db.exec("BEGIN");
    try {
      const r = fn(arg);
      db.exec("COMMIT");
      return r;
    } catch (e) {
      try { db.exec("ROLLBACK"); } catch (_) { /* ignore */ }
      throw e;
    }
  };
};

db.exec(`
CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  igname TEXT,
  role TEXT NOT NULL DEFAULT 'client',
  subscription_status TEXT NOT NULL DEFAULT 'none',
  subscription_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS schedule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_date TEXT NOT NULL,
  location TEXT NOT NULL,
  is_caribbean INTEGER NOT NULL DEFAULT 0,
  event_name TEXT,
  manager TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  booked_by_booking_id INTEGER,
  sync_source TEXT NOT NULL DEFAULT 'snapshot',
  raw TEXT,
  synced_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_schedule_date ON schedule(event_date);
CREATE INDEX IF NOT EXISTS idx_schedule_status ON schedule(status);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subscriber_id INTEGER NOT NULL REFERENCES subscribers(id),
  schedule_id INTEGER REFERENCES schedule(id),
  event_date TEXT NOT NULL,
  location TEXT NOT NULL,
  venue TEXT,
  venue_details TEXT,
  manager TEXT NOT NULL,
  package TEXT NOT NULL,
  notes TEXT,
  staff TEXT,
  equipment TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  total_cents INTEGER NOT NULL DEFAULT 0,
  deposit_cents INTEGER NOT NULL DEFAULT 0,
  deposit_paid INTEGER NOT NULL DEFAULT 0,
  deposit_paid_at TEXT,
  final_cents INTEGER NOT NULL DEFAULT 0,
  final_paid INTEGER NOT NULL DEFAULT 0,
  final_paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bookings_subscriber ON bookings(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(event_date);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER REFERENCES bookings(id),
  subscriber_id INTEGER REFERENCES subscribers(id),
  kind TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT NOT NULL DEFAULT 'stripe',
  external_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id),
  sender_id INTEGER REFERENCES subscribers(id),
  sender_role TEXT NOT NULL,
  sender_name TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_booking ON messages(booking_id);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER REFERENCES bookings(id),
  kind TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// --- migration: ensure venue_details exists (added after initial launches)
try {
  const cols = db.prepare(`PRAGMA table_info(bookings)`).all().map((c) => c.name);
  if (!cols.includes("venue_details")) {
    db.exec(`ALTER TABLE bookings ADD COLUMN venue_details TEXT`);
  }
} catch (e) {
  console.warn("venue_details migration:", e.message);
}

module.exports = { db, DB_PATH, DATA_DIR };
