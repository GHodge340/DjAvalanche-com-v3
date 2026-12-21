/**
 * Portal API client.
 * Talks to /portal/api/* (same origin when served by the Express backend,
 * or override with window.PORTAL_API / PUBLIC_PORTAL_API build env).
 * Keeps the session token in localStorage.
 */
const API_BASE =
  (typeof window !== "undefined" && window.PORTAL_API) ||
  (process.env.PUBLIC_PORTAL_API || "").replace(/\/$/, "") +
  "/portal/api";

const TOKEN_KEY = "dja_portal_token";

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || null; } catch { return null; }
}
export function setToken(t) {
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* noop */ }
}

async function request(method, path, body, opts = {}) {
  const headers = { };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const tok = getToken();
  if (tok && !opts.noAuth) headers["Authorization"] = `Bearer ${tok}`;
  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON (e.g. mock redirect passthrough) */ }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (p) => request("GET", p),
  post: (p, b, o) => request("POST", p, b, o),
  put: (p, b) => request("PUT", p, b),
  patch: (p, b) => request("PATCH", p, b),

  // --- public
  health: () => request("GET", "/health"),
  home: () => request("GET", "/home"),
  packages: () => request("GET", "/packages"),
  availability: (q) => {
    const s = new URLSearchParams(q || {}).toString();
    return request("GET", `/availability${s ? "?" + s : ""}`);
  },

  // --- auth
  register: (b) => request("POST", "/register", b),
  login: (b) => request("POST", "/login", b),
  me: () => request("GET", "/me"),

  // --- client
  subCheckout: (b) => request("POST", "/client/subscription/checkout", b),
  createBooking: (b) => request("POST", "/client/bookings", b),
  myBookings: () => request("GET", "/client/bookings"),
  booking: (id) => request("GET", `/client/bookings/${id}`),
  payFinal: (id) => request("POST", `/client/bookings/${id}/checkout/final`, {}),
  payments: (id) => request("GET", `/client/bookings/${id}/payments`),
  thread: (id) => request("GET", `/client/bookings/${id}/messages`),
  sendMessage: (id, body) => request("POST", `/client/bookings/${id}/messages`, { body }),
  inbox: () => request("GET", "/client/inbox"),

  // --- staff
  adminStats: () => request("GET", "/admin/stats"),
  adminSchedule: (q) => {
    const s = new URLSearchParams(q || {}).toString();
    return request("GET", `/admin/schedule${s ? "?" + s : ""}`);
  },
  adminSaveSchedule: (row) => request("POST", "/admin/schedule", row),
  adminUpdateSchedule: (id, row) => request("PUT", `/admin/schedule/${id}`, row),
  adminSync: () => request("POST", "/admin/schedule/sync", {}),
  adminBookings: () => request("GET", "/admin/bookings"),
  adminPatchBooking: (id, b) => request("PATCH", `/admin/bookings/${id}`, b),
  adminReply: (id, body) => request("POST", `/admin/bookings/${id}/messages`, { body }),
  adminMessages: (since) => request("GET", `/admin/messages${since ? "?since=" + since : ""}`),
  adminRemind: (id, kind) => request("POST", `/admin/bookings/${id}/remind`, { type: kind }),  // kind: 't14' | 't7' | 't1' | 'final'
};

export function money(cents) {
  return Number(cents || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function fmtDate(d) {
  if (!d) return "";
  const dt = new Date(String(d).slice(0, 10) + "T12:00:00");
  if (isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

export const isStaffRole = (u) => u && u.role !== "client";
