import React, { useState, useEffect, useCallback, useRef } from "react";
import { api, money, fmtDate, isStaffRole } from "./api";

const BOOKING_STATUS = ["pending", "confirmed", "completed", "cancelled"];

export function StaffDash({ user }) {
  if (!user) {
    return (
      <section className="p-panel" aria-labelledby="slogin-h">
        <h2 id="slogin-h">Staff sign in</h2>
        <p className="p-muted">The operations dashboard needs a staff account.</p>
        <a className="p-btn p-btn-primary" href="#/portal/login">Sign in</a>
      </section>
    );
  }
  if (!isStaffRole(user)) {
    return (
      <section className="p-panel" aria-labelledby="s403-h">
        <h2 id="s403-h">Staff only</h2>
        <p className="p-muted">You're signed in as a client account. Ask the team for staff access if you need it.</p>
        <a className="p-btn" href="#/portal/bookings">Back to my bookings</a>
      </section>
    );
  }
  return <Dash />;
}

function Dash() {
  const [tab, setTab] = useState("queue");
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState(null);       // admin bookings list
  const [sched, setSched] = useState(null);     // schedule rows
  const [messages, setMessages] = useState([]);
  const [selBook, setSelBook] = useState(null); // booking being edited
  const [form, setForm] = useState(null);       // editable copy of selBook
  const [thread, setThread] = useState([]);
  const [reply, setReply] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [newDay, setNewDay] = useState({ date: "", location: "", event: "" });
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const autoSelected = useRef(false);

  const notify = (msg) => { setNote(msg); setErr(""); setTimeout(() => setNote(""), 5000); };
  const fail = (ex) => setErr(ex.message);

  const load = useCallback(async () => {
    try {
      const [st, bk] = await Promise.all([api.adminStats(), api.adminBookings()]);
      setStats(st); setRows(bk.bookings);
      if (!autoSelected.current && bk.bookings.length) {
        autoSelected.current = true;
        setSelBook(bk.bookings[0]);
      }
    } catch (ex) { setErr(ex.message); }
  }, []);

  const loadSched = useCallback(async () => {
    try { setSched((await api.adminSchedule({})).rows); }
    catch (ex) { setErr(ex.message); }
  }, []);

  const loadThread = useCallback(async (b) => {
    setThread([]);
    try { setThread((await api.thread(b.id)).messages); } catch { /* thread is client-scoped; staff replies still work via adminReply */ }
  }, []);

  const loadMessages = useCallback(async () => {
    try { setMessages((await api.adminMessages()).messages || []); } catch { /* non-fatal */ }
  }, []);

  useEffect(() => {
    load();
    loadSched();
    loadMessages();
  }, [load, loadSched, loadMessages]);

  const selectBook = (b) => {
    setSelBook(b);
    setForm({ status: b.status, manager: b.manager, venue: b.venue || "", venue_details: b.venue_details || "" });
    loadThread(b);
  };

  const saveForm = async () => {
    if (!selBook || !form) return;
    setBusy(true); setErr("");
    try {
      await api.adminPatchBooking(selBook.id, {
        status: form.status, manager: form.manager,
        venue: form.venue.trim() || null, venue_details: form.venue_details.trim() || null,
      });
      notify("Booking saved.");
      await load();
      const updated = (await api.adminBookings()).bookings.find((x) => x.id === selBook.id);
      if (updated) { setSelBook(updated); setForm({ status: updated.status, manager: updated.manager, venue: updated.venue || "", venue_details: updated.venue_details || "" }); }
    } catch (ex) { fail(ex); } finally { setBusy(false); }
  };

  const doSync = async () => {
    setSyncing(true); setErr("");
    try {
      const r = await api.adminSync();
      notify(`Synced ${r.rows} date${r.rows === 1 ? "" : "s"} from ${r.source}.`);
      await Promise.all([loadSched(), load()]);
    } catch (ex) { fail(ex); } finally { setSyncing(false); }
  };

  const addManualDay = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      await api.adminSaveSchedule(newDay);
      setNewDay({ date: "", location: "", event: "" });
      notify("Manual day added/updated.");
      await Promise.all([loadSched(), load()]);
    } catch (ex) { fail(ex); }
  };

  const setStatusRow = async (r, status) => {
    setErr("");
    try {
      await api.adminUpdateSchedule(r.id, { status });
      notify(`Schedule updated (${r.location} → ${status}).`);
      await Promise.all([loadSched(), load()]);
    } catch (ex) { fail(ex); }
  };

  const sendReply = async (e) => {
    e.preventDefault();
    if (!selBook || !reply.trim()) return;
    setBusy(true); setErr("");
    try {
      const r = await api.adminReply(selBook.id, reply.trim());
      setThread((t) => [...t, r.message]);
      setReply("");
      loadMessages();
      notify("Reply sent.");
    } catch (ex) { fail(ex); } finally { setBusy(false); }
  };

  const remind = async (bookingId, kind) => {
    setErr("");
    const labels = { final: "final-payment alert", t14: "T-14", t7: "T-7", t1: "T-1" };
    try {
      await api.adminRemind(bookingId, kind);
      notify(`Queued ${labels[kind] || kind} reminder.`);
    } catch (ex) { fail(ex); }
  };

  if (!stats) return <section className="p-panel" role="status">Loading dashboard…</section>;

  const s = stats;
  return (
    <div className="p-stack">
      <section className="p-panel" aria-labelledby="dash-h">
        <h2 id="dash-h">Operations dashboard</h2>
        <div className="p-stats" role="list">
          {[
            ["Bookings", s.bookings || 0],
            ["Awaiting deposit", s.awaitingDeposit || 0],
            ["Unanswered client msgs", s.unanswered || 0],
            ["Confirmed upcoming", s.confirmedUpcoming || 0],
            ["Revenue (collected)", s.revenue ? money(s.revenue) : "—"],
            ["Outstanding balance", s.outstanding ? money(s.outstanding) : "—"],
          ].map(([k, v]) => (
            <div className="p-stat" role="listitem" key={k}>
              <span className="p-stat-v">{v}</span>
              <span className="p-stat-k">{k}</span>
            </div>
          ))}
        </div>
        <div className="p-actions" role="tablist" aria-label="Dashboard sections">
          {[
            ["queue", "Booking queue"],
            ["messages", `Messages${s.unanswered ? ` (${s.unanswered})` : ""}`],
            ["schedule", "Schedule"],
          ].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id}
                    className={"p-btn" + (tab === id ? " p-tab-sel" : "")}
                    onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {note && <p className="p-notice p-notice-ok" role="status">{note}</p>}
        {err && <div className="p-err" role="alert">{err}</div>}
      </section>

      {tab === "queue" && (
        <>
          {(stats.staffQueue || []).length > 0 && (
            <section className="p-panel" aria-labelledby="staffq-h">
              <h2 id="staffq-h" className="p-h2 inline">Needs action (deposit unpaid)</h2>
              <ul className="p-qlist">
                {(stats.staffQueue || []).map((b) => (
                  <li key={b.id}>
                    <button className="p-qitem" onClick={() => selectBook(b)}>
                      <span>{fmtDate(b.event_date)}</span>
                      <span>{b.location}</span>
                      <span>{b.client_name || "client"}</span>
                      <span className="p-badge p-badge-due">{money(b.due_cents)}</span>
                      <span className="p-dim">Open →</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="p-panel" aria-labelledby="qlist-h">
            <h2 id="qlist-h" className="p-h2 inline">All bookings</h2>
            {(rows || []).length === 0 && <p className="p-muted">No bookings yet.</p>}
            <ul className="p-qlist">
              {(rows || []).map((b) => (
                <li key={b.id}>
                  <button className={"p-qitem" + (selBook && selBook.id === b.id ? " p-qitem-sel" : "")}
                          aria-pressed={selBook && selBook.id === b.id}
                          onClick={() => selectBook(b)}>
                    <span>{fmtDate(b.event_date)}</span>
                    <span>{b.location}</span>
                    <span>{b.client_name || "client"}</span>
                    <span className={"p-badge p-badge-" + b.status}>{b.status}</span>
                    {b.due_cents > 0 && <span className="p-badge p-badge-due">{money(b.due_cents)}</span>}
                    {(b.unread || 0) > 0 && <span className="p-badge p-badge-unread">{b.unread} new</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {selBook && form && (
            <section className="p-panel" aria-labelledby="bassign-h">
              <h2 id="bassign-h" className="p-h2 inline">
                {selBook.venue || selBook.location} — {fmtDate(selBook.event_date)}
              </h2>
              <p className="p-muted">{selBook.package.toUpperCase()} · {selBook.client_name || "—"} · due {money(selBook.due_cents || 0)}</p>

              <div className="p-form p-form-2col">
                <label className="p-field">
                  <span>Status</span>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    {BOOKING_STATUS.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </label>
                <label className="p-field">
                  <span>Manager (assignment)</span>
                  <select value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })}>
                    <option>Jelani</option><option>Marcus</option>
                  </select>
                </label>
                <label className="p-field">
                  <span>Venue</span>
                  <input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
                </label>
                <label className="p-field">
                  <span>Venue details</span>
                  <input value={form.venue_details} onChange={(e) => setForm({ ...form, venue_details: e.target.value })} />
                </label>
              </div>
              <div className="p-actions">
                <button className="p-btn p-btn-primary" disabled={busy} onClick={saveForm}>
                  {busy ? "Saving…" : "Save changes"}
                </button>
                <span className="p-sep" aria-hidden="true">/</span>
                <button className="p-btn" disabled={selBook.status === "cancelled" || selBook.status === "completed"}
                        onClick={() => remind(selBook.id, "final")}>Send final-payment alert</button>
                <button className="p-btn" onClick={() => remind(selBook.id, "t14")}>T-14</button>
                <button className="p-btn" onClick={() => remind(selBook.id, "t7")}>T-7</button>
                <button className="p-btn" onClick={() => remind(selBook.id, "t1")}>T-1</button>
              </div>

              <h3 className="p-h3">Thread with {selBook.client_name || "client"}</h3>
              <div className="p-thread" role="log" aria-live="polite">
                {thread.length === 0 && <p className="p-muted">No messages yet.</p>}
                {thread.map((m) => (
                  <div key={m.id} className={"p-msg p-msg-" + m.sender_role}>
                    <div className="p-msg-h">
                      <span className="p-msg-n">{m.sender_name} <em className="p-dim">({m.sender_role})</em></span>
                      <time dateTime={m.created_at}>{new Date(String(m.created_at).replace(" ", "T") + "Z").toLocaleString()}</time>
                    </div>
                    <p className="p-msg-b">{m.body}</p>
                  </div>
                ))}
              </div>
              <form className="p-reply" onSubmit={sendReply}>
                <label className="p-field p-field-grow">
                  <span>Reply as {selBook.manager}</span>
                  <textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} />
                </label>
                <button className="p-btn p-btn-primary" disabled={busy || !reply.trim()}>Send</button>
              </form>
              <button className="p-btn p-btn-ghost p-btn-sm" onClick={() => { setSelBook(null); setForm(null); }}>Close detail</button>
            </section>
          )}
        </>
      )}

      {tab === "messages" && (
        <section className="p-panel" aria-labelledby="mbox-h">
          <h2 id="mbox-h" className="p-h2 inline">All client messages</h2>
          {messages.length === 0 && <p className="p-muted">Inbox zero. 🎧</p>}
          <ul className="p-mlist">
            {messages.map((m) => (
              <li key={m.id} className={"p-mrow" + (m.sender_role === "client" ? " p-mrow-client" : " p-mrow-staff")}>
                <div className="p-mhead">
                  <span className="p-mfrom">{m.sender_name}</span>
                  <span className="p-muted">{m.sender_role}</span>
                  <span>{m.location ? `· ${m.location}` : ""} · {fmtDate(m.when) || "—"}</span>
                </div>
                <p className="p-mbody">{m.body}</p>
                <button className="p-btn p-btn-sm p-btn-ghost" onClick={() => {
                  const b = (rows || []).find((x) => String(x.id) === String(m.booking_id));
                  if (b) { selectBook(b); setTab("queue"); }
                }}>Open booking →</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "schedule" && (
        <section className="p-panel" aria-labelledby="sched-h">
          <h2 id="sched-h" className="p-h2 inline">Tour schedule (24-month horizon)</h2>
          <p className="p-muted">Three-tier source: Google Sheet → public CSV → local snapshot. Marking a date <em>booked</em> locks it in the portal.</p>
          <div className="p-actions">
            <button className="p-btn p-btn-primary" onClick={doSync} disabled={syncing}>
              {syncing ? "Syncing…" : "Sync from source now"}
            </button>
          </div>
          <form className="p-form p-form-2col p-inline" onSubmit={addManualDay}>
            <label className="p-field">
              <span>Date</span>
              <input type="date" required value={newDay.date} onChange={(e) => setNewDay({ ...newDay, date: e.target.value })} />
            </label>
            <label className="p-field">
              <span>Location</span>
              <input required value={newDay.location} onChange={(e) => setNewDay({ ...newDay, location: e.target.value })} placeholder="Harbor City, Country" />
            </label>
            <label className="p-field">
              <span>Event name (optional)</span>
              <input value={newDay.event} onChange={(e) => setNewDay({ ...newDay, event: e.target.value })} />
            </label>
            <button className="p-btn p-btn-primary" type="submit">Add / overwrite</button>
          </form>

          <div className="p-scroll">
            <table className="p-table">
              <caption className="p-sr">Tour dates with status, manager, and lock controls</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th><th scope="col">Location</th><th scope="col">Event</th>
                  <th scope="col">Manager</th><th scope="col">Status</th><th scope="col" className="p-narr">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(sched || []).map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.event_date)}</td>
                    <td>{r.location}</td>
                    <td>{r.event_name || "—"}</td>
                    <td>{r.manager}</td>
                    <td><span className={"p-badge p-sched-" + r.status}>{r.status}</span></td>
                    <td className="p-narr">
                      {r.status !== "booked" && <button className="p-btn p-btn-sm" onClick={() => setStatusRow(r, "booked")}>Lock</button>}
                      {r.status === "booked" && <button className="p-btn p-btn-sm" onClick={() => setStatusRow(r, "open")}>Reopen</button>}
                      {r.status === "tentative"
                        ? <button className="p-btn p-btn-sm p-btn-ghost" onClick={() => setStatusRow(r, "open")}>Open</button>
                        : <button className="p-btn p-btn-sm p-btn-ghost" onClick={() => setStatusRow(r, "tentative")}>Tent.</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
