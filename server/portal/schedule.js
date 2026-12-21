/**
 * Schedule / availability layer.
 *
 * The staff calendar (a private Google Sheet) is the single source of truth.
 * Because that Sheet is login-gated, we support three source types, in order
 * of preference:
 *
 *   1. GOOGLE_SERVICE_ACCOUNT_PATH (+ GOOGLE_SHEET_ID, optional GOOGLE_SHEET_RANGE)
 *      Service-account JSON; the Sheet must be shared with that account.
 *   2. GOOGLE_SHEET_CSV_URL        A public CSV export URL of the worksheet.
 *   3. Local snapshot              server/data/schedule.snapshot.json —
 *      a copy of the staff calendar. Refresh it with "Sync now"
 *      (POST /portal/api/admin/schedule/sync) or by dropping a fresh CSV.
 *
 * Regardless of source, rows are normalized and upserted into the local
 * `schedule` table, which is what the availability search reads. This keeps
 * the site fast and available even if Google is briefly unreachable.
 *
 * Row shape (object keys are case-insensitive, or a 5-col CSV array):
 *   [date, location, event?, status?, manager?]
 */
const fs = require("fs");
const path = require("path");
const { db } = require("./db");
const { managerFor } = require("./packages");

const SNAPSHOT_PATH = process.env.SCHEDULE_SNAPSHOT_PATH ||
  path.join(__dirname, "..", "data", "schedule.snapshot.json");

const HORIZON_MONTHS = parseInt(process.env.AVAILABILITY_MONTHS || "24", 10);

const isoDay = (d) => d.toISOString().slice(0, 10);

function horizonRange() {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime());
  to.setMonth(to.getMonth() + HORIZON_MONTHS);
  return { from: isoDay(from), to: isoDay(to) };
}

const STATUS_MAP = {
  open: "open", available: "open", free: "open", avail: "open",
  tentative: "tentative", hold: "tentative", "on hold": "tentative", pending: "tentative",
  booked: "booked", locked: "booked", confirmed: "booked", closed: "booked",
};

function normalizeRow(row) {
  if (row == null) return null;
  let r;
  if (Array.isArray(row)) {
    r = { date: row[0], location: row[1], event: row[2], status: row[3], manager: row[4] };
  } else {
    const lower = {};
    for (const [k, v] of Object.entries(row)) lower[String(k).toLowerCase().trim()] = v;
    r = {
      date: lower.date || lower["event date"] || lower.day,
      location: lower.location || lower.city || lower.venue || lower.place,
      event: lower.event || lower.event_name || lower.title || lower.show || null,
      status: lower.status || lower.state || null,
      manager: lower.manager || null,
    };
  }
  if (!r.date) return null;
  let d = String(r.date).split(" ")[0].trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const parsed = new Date(r.date);
    if (isNaN(parsed.getTime())) return null;
    d = isoDay(parsed);
  }
  const location = (r.location || "TBD").toString().trim() || "TBD";
  const { manager, isCaribbean } = managerFor(location);
  let status = String(r.status || "open").toLowerCase().trim();
  status = STATUS_MAP[status] || "open";
  const managerOverride = r.manager === "Marcus" || r.manager === "Jelani" ? r.manager : manager;
  return {
    event_date: d,
    location,
    is_caribbean: isCaribbean ? 1 : 0,
    event_name: r.event ? String(r.event) : null,
    manager: managerOverride,
    status,
    raw: JSON.stringify(row),
  };
}

/**
 * Upsert normalized rows into the `schedule` table. We never REOPEN a row
 * that is booked via a live portal booking, so a stray snapshot can't cancel
 * a real booking. Returns count of rows processed.
 */
function upsertSchedule(rows, source) {
  const selectOne = db.prepare(`SELECT id, status FROM schedule WHERE event_date=? AND location=?`);
  const ins = db.prepare(`
    INSERT INTO schedule (event_date, location, is_caribbean, event_name, manager, status, sync_source, raw, synced_at)
    VALUES (@event_date, @location, @is_caribbean, @event_name, @manager, @status, @source, @raw, datetime('now'))
  `);
  const upd = db.prepare(`
    UPDATE schedule SET
      is_caribbean=@is_caribbean, event_name=@event_name,
      manager=COALESCE(@manager, manager), status=@target_status,
      sync_source=@source, raw=@raw, synced_at=datetime('now')
    WHERE id=@id
  `);
  let n = 0;
  const tx = db.transaction((list) => {
    for (const rawRow of list) {
      const rec = normalizeRow(rawRow);
      if (!rec) continue;
      const loc = rec.location.toLowerCase();
      const existing = selectOne.get(rec.event_date, rec.location) ||
                       db.prepare(`SELECT id, status FROM schedule WHERE event_date=? AND lower(location)=?`).get(rec.event_date, loc);
      if (!existing) {
        ins.run({
          event_date: rec.event_date, location: rec.location, is_caribbean: rec.is_caribbean,
          event_name: rec.event_name, manager: rec.manager, status: rec.status,
          raw: rec.raw, source,
        });
      } else {
        const isLiveBooked = existing.status === "booked";
        const target = isLiveBooked ? "booked" : (rec.status === "booked" ? rec.status : (existing.status === "booked" ? "open" : rec.status));
        // note: node:sqlite requires the bind object to match named params exactly
        upd.run({
          is_caribbean: rec.is_caribbean, event_name: rec.event_name, manager: rec.manager,
          raw: rec.raw, target_status: target, id: existing.id, source,
        });
      }
      n++;
    }
  });
  tx(rows);
  return n;
}

function loadSnapshot() {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.rows)) return parsed.rows;
    return null;
  } catch (e) {
    return null;
  }
}

function parseCsv(text) {
  const rows = [];
  let cur = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((x) => x !== "")) rows.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x !== "")) rows.push(cur);
  if (rows.length && /date|location|event/i.test(rows[0].join(" "))) rows.shift();
  return rows;
}

async function fetchRowsFromCsv(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (djavalanche-portal)" } });
  if (!res.ok) throw new Error("CSV fetch failed: HTTP " + res.status);
  return parseCsv(await res.text());
}

async function fetchRowsFromSheetsApi() {
  let google;
  try { google = require("googleapis"); }
  catch (e) { throw new Error("googleapis not installed — use GOOGLE_SHEET_CSV_URL or the local snapshot instead"); }
  const creds = JSON.parse(fs.readFileSync(process.env.GOOGLE_SERVICE_ACCOUNT_PATH, "utf8"));
  const sheetId = process.env.GOOGLE_SHEET_ID;
  const range = process.env.GOOGLE_SHEET_RANGE || "A1:E900";
  const auth = new google.auth.JWT({
    email: creds.client_email,
    private_key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  const sheets = google.sheets({ version: "v4", auth });
  const r = await sheets.spreadsheets.values.get({ spreadsheetId: sheetId, range });
  const values = (r.data && r.data.values) || [];
  if (values.length && /date|location|event/i.test(values[0].join(" "))) values.shift();
  return values;
}

/**
 * Load the staff calendar from the best available source and upsert it.
 * @returns {Promise<{rows:number, source:string}>}
 */
async function syncSchedule() {
  let rows = null;
  let source = "snapshot";
  let lastError = null;

  if (process.env.GOOGLE_SERVICE_ACCOUNT_PATH && process.env.GOOGLE_SHEET_ID) {
    try { rows = await fetchRowsFromSheetsApi(); source = "sheet"; }
    catch (e) { lastError = e.message; rows = null; }
  }
  if (!rows && process.env.GOOGLE_SHEET_CSV_URL) {
    try { rows = await fetchRowsFromCsv(process.env.GOOGLE_SHEET_CSV_URL); source = "sheet"; }
    catch (e) { lastError = e.message; rows = null; }
  }
  if (!rows) {
    source = "snapshot";
    rows = loadSnapshot();
  }
  if (!rows || !rows.length) {
    throw new Error("No schedule data found (" + (lastError || "snapshot missing or empty") + ")");
  }
  const processed = upsertSchedule(rows, source);
  return { rows: processed, source };
}

// ---------- read / query helpers ----------

function getAvailability({ from, to, q } = {}) {
  const { from: hf, to: ht } = horizonRange();
  from = from || hf;
  to = to || ht;
  let sql = `SELECT * FROM schedule WHERE event_date >= ? AND event_date <= ?`;
  const params = [from, to];
  if (q) { sql += ` AND (lower(location) LIKE ? OR lower(coalesce(event_name,'')) LIKE ?)`; params.push(`%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`); }
  sql += ` ORDER BY event_date ASC, location ASC`;
  return db.prepare(sql).all(...params);
}

function getDates({ from, to, status, manager } = {}) {
  const { from: hf, to: ht } = horizonRange();
  from = from || hf;
  to = to || ht;
  let sql = `SELECT * FROM schedule WHERE event_date >= ? AND event_date <= ?`;
  const p = [from, to];
  if (status) { sql += ` AND status=?`; p.push(status); }
  if (manager) { sql += ` AND manager=?`; p.push(manager); }
  sql += ` ORDER BY event_date ASC, location ASC`;
  return db.prepare(sql).all(...p);
}

function getRow(event_date, location) {
  if (!location) return db.prepare(`SELECT * FROM schedule WHERE event_date=? LIMIT 1`).get(event_date);
  return db.prepare(`SELECT * FROM schedule WHERE event_date=? AND (location=? OR lower(location)=lower(?)) LIMIT 1`).get(event_date, location, location);
}

function countByStatus() {
  const { from, to } = horizonRange();
  const rows = db.prepare(`SELECT status, COUNT(*) c FROM schedule WHERE event_date BETWEEN ? AND ? GROUP BY status`).all(from, to);
  const out = { open: 0, tentative: 0, booked: 0 };
  for (const r of rows) if (out[r.status] != null) out[r.status] = r.c;
  return out;
}

function nextOpenDate() {
  const { from, to } = horizonRange();
  const row = db.prepare(`SELECT event_date FROM schedule WHERE status='open' AND event_date>=? AND event_date<=? ORDER BY event_date ASC LIMIT 1`).get(from, to);
  return row ? row.event_date : null;
}

function markBooked(event_date, location) {
  location ? db.prepare(`UPDATE schedule SET status='booked' WHERE event_date=? AND location=?`).run(event_date, location)
           : db.prepare(`UPDATE schedule SET status='booked' WHERE event_date=?`).run(event_date);
}
function reopen(event_date, location) {
  location ? db.prepare(`UPDATE schedule SET status='open' WHERE event_date=? AND location=? AND status!='booked'`).run(event_date, location)
           : db.prepare(`UPDATE schedule SET status='open' WHERE event_date=? AND status!='booked'`).run(event_date);
}
function setTentative(event_date, location) {
  location ? db.prepare(`UPDATE schedule SET status='tentative' WHERE event_date=? AND location=?`).run(event_date, location)
           : db.prepare(`UPDATE schedule SET status='tentative' WHERE event_date=?`).run(event_date);
}

module.exports = {
  syncSchedule, upsertSchedule, loadSnapshot, normalizeRow, parseCsv,
  getAvailability, getDates, getRow, countByStatus, nextOpenDate,
  markBooked, reopen, setTentative, horizonRange, HORIZON_MONTHS, SNAPSHOT_PATH,
};
