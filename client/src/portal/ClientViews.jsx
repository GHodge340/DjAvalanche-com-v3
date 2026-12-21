import React, { useState, useEffect, useMemo } from "react";
import { api, money, fmtDate } from "./api";

export function BookingFlow({ user, active, data, onAuthed, sessionBusy, setSessionBusy, onRefresh, path }) {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState(null);
  const pkgQuery = (path.split("?")[1] || "").match(/pkg=(\w+)/);
  const [pkg, setPkg] = useState(pkgQuery ? pkgQuery[1] : "mixer");
  const [venue, setVenue] = useState("");
  const [venueDetails, setVenueDetails] = useState("");
  const [ig, setIg] = useState(user ? user.igname || "" : "");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const pkgs = data.packages || [];
  const pkgSel = pkgs.find((p) => p.slug === pkg) || pkgs[0] || null;

  const loadRows = async (query) => {
    setRows(null);
    try {
      const r = await api.availability({ q: query });
      setRows(r.rows);
    } catch (ex) { setErr(ex.message); setRows([]); }
  };

  // initial load only — subsequent searches are triggered by the button/Enter
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadRows(q.slice(0, 60)); }, []);

  // group rows by month (yyyy-mm) preserving order
  const months = useMemo(() => {
    const map = new Map();
    (rows || []).forEach((r) => {
      if (r.status !== "open") return;
      const m = r.event_date.slice(0, 7);
      if (!map.has(m)) map.set(m, []);
      map.get(m).push(r);
    });
    return Array.from(map.entries());
  }, [rows]);

  const monthLabel = (ym) => {
    const d = new Date(ym + "-15T12:00:00");
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  };

  if (user && !active) {
    return (
      <section className="p-panel" aria-labelledby="gated-h">
        <h2 id="gated-h">Activation required</h2>
        <p className="p-muted">
          Booking access needs the annual {data.sub ? data.sub.label : "Priority Booking"} pass
          ({data.sub ? money(data.sub.price_cents) : "$10"}/yr, non-refundable).
        </p>
        <button className="p-btn p-btn-primary" disabled={sessionBusy}
                onClick={async () => {
                  setBusy(true); setErr("");
                  try {
                    const r = await api.subCheckout({ email: user.email, name: user.name });
                    if (r.url) window.location.href = r.url;
                    else window.location.href = r.url || "#/portal";
                  } catch (ex) { setErr(ex.message); } finally { setBusy(false); setSessionBusy(false); }
                }}>
          {busy ? "Setting up…" : `Pay ${data.sub ? money(data.sub.price_cents) : "$10"} & activate`}
        </button>{" "}
        {err && <div className="p-err" role="alert">{err}</div>}
      </section>
    );
  }

  if (!user) {
    return (
      <section className="p-panel" aria-labelledby="auth-h">
        <h2 id="auth-h">Sign in to book</h2>
        <p className="p-muted">You're one step away — sign in or create an account, then search open dates.</p>
        <div className="p-actions">
          <a className="p-btn p-btn-primary" href="#/portal/login">Sign in</a>
          <a className="p-btn" href="#/portal/register">Create account</a>
        </div>
      </section>
    );
  }

  const doBook = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const r = await api.createBooking({
        event_date: selected.event_date,
        location: selected.location,
        package: pkgSel.slug,
        venue: venue.trim() || "TBD",
        venue_details: venueDetails.trim() || null,
        igname: ig.trim() || null,
        notes: notes.trim() || null,
      });
      if (r.url) { window.location.href = r.url; return; }
      window.location.href = "#/portal/bookings" + (r.booking ? `?id=${r.booking.id}` : "");
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  const nextOpen = (rows || []).find((r) => r.status === "open" && r.event_date >= new Date().toISOString().slice(0, 10));

  return (
    <div className="p-stack">
      <section className="p-panel" aria-labelledby="search-h">
        <h2 id="search-h" className="p-h2 inline">1 — Find an open date</h2>
        <form className="p-search" onSubmit={(e) => { e.preventDefault(); loadRows(q.slice(0,60)); }}>
          <label className="p-field p-field-grow">
            <span>Search by city or country (optional)</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="St. Thomas, Kingston, Seattle…" />
          </label>
          <button className="p-btn" type="submit">Search</button>
        </form>
        {nextOpen && !q && (
          <p className="p-notice" role="status">
            Next open date: <strong>{fmtDate(nextOpen.event_date)}</strong> — {nextOpen.location}
          </p>
        )}
      </section>

      <section aria-labelledby="cal-h">
        <h2 id="cal-h" className="p-h2 inline">
          {rows === null ? "Loading calendar…" : `Open dates${q ? " matching “" + q + "”" : ""}`}
        </h2>
        {months.length === 0 && rows !== null && (
          <p className="p-notice" role="status">No open dates in the next 24 months{q ? " for that search" : ""}.
            <br />Want a custom date or off-calendar ask? <a href="#contact">Send us a note</a> and we'll make it happen.</p>
        )}
        <div className="p-months">
          {months.map(([ym, list]) => (
            <section key={ym} className="p-month" aria-label={monthLabel(ym)}>
              <h3>{monthLabel(ym)}</h3>
              <div className="p-daygrid">
                {list.map((r) => (
                  <button key={r.id} type="button"
                          className={"p-day" + (selected && selected.id === r.id ? " p-day-sel" : "")}
                          aria-pressed={selected && selected.id === r.id}
                          onClick={() => setSelected(r)}>
                    <span className="p-day-d">{fmtDate(r.event_date)}</span>
                    <span className="p-day-l">{r.location}</span>
                    <span className="p-day-m">Mgr: {r.manager}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      {selected && pkgSel && (
        <section className="p-panel p-bookform" aria-labelledby="book-h">
          <h2 id="book-h" className="p-h2 inline">2 — Your booking: {pkgSel.name}</h2>
          <p className="p-notice">
            <strong>{fmtDate(selected.event_date)}</strong> — {selected.location}
            {" "}· booked by <strong>{selected.manager}</strong>
            {selected.event_name ? ` — ${selected.event_name}` : ""}
            <div><button type="button" className="p-clear" onClick={() => setSelected(null)}>Choose a different date</button></div>
          </p>

          <div className="p-form p-form-2col">
            <label className="p-field">
              <span>Package *</span>
              <select value={pkgSel.slug} onChange={(e) => setPkg(e.target.value)}>
                {pkgs.map((p) => <option key={p.slug} value={p.slug}>{p.name} — {money(p.price_cents)}</option>)}
              </select>
            </label>
            <label className="p-field">
              <span>Venue name {selected.venue ? "(default: " + selected.venue + ")" : "*"}{selected.venue ? "" : " — where are we playing?"}</span>
              <input value={venue} onChange={(e) => setVenue(e.target.value)}
                     required={!selected.venue} placeholder="e.g. Harborview Pavilion" />
            </label>
            <label className="p-field">
              <span>Venue details (address, parking, radio booth, etc.)</span>
              <input value={venueDetails} onChange={(e) => setVenueDetails(e.target.value)} />
            </label>
            <label className="p-field">
              <span>Instagram / promo handle on file</span>
              <input value={ig} onChange={(e) => setIg(e.target.value)} disabled={!!user.igname && user.igname !== "" && !ig} placeholder={user.igname || "@yourhandle"} />
            </label>
            <label className="p-field p-field-wide">
              <span>Anything specific? (MC, open/close, theme, first song…)</span>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>
          <div className="p-pricebox" role="group" aria-label="Booking summary">
            <div>Total <strong>{money(pkgSel.price_cents)}</strong></div>
            <div>Due today (deposit) <strong>{money(pkgSel.deposit_cents)}</strong></div>
            <div className="p-dim">Final {money(pkgSel.price_cents - pkgSel.deposit_cents)} before the show</div>
          </div>
          {err && <div className="p-err" role="alert">{err}</div>}
          <button className="p-btn p-btn-primary p-btn-lg" disabled={busy} onClick={doBook}>
            {busy ? "Creating your booking…" : `Hold this date & pay deposit ${money(pkgSel.deposit_cents)}`}
          </button>
        </section>
      )}
    </div>
  );
}

/* ================================================================== my bookings */

const BOOKING_BADGE = {
  pending: "Deposit due",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function MyBookings({ user, active, onAuthed, onRefresh }) {
  const [list, setList] = useState(null);
  const [sel, setSel] = useState(null);
  const [thread, setThread] = useState([]);
  const [msg, setMsg] = useState("");
  const [pay, setPay] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await api.myBookings();
      setList(r.bookings);
      const qid = (window.location.hash.split("?")[1] || "").match(/id=(\d+)/);
      const target = qid ? r.bookings.find((b) => String(b.id) === qid[1]) : (r.bookings[0] || null);
      if (target) setSel(target);
    } catch (ex) { setErr(ex.message); setList([]); }
  };

  useEffect(() => { if (user && active) load(); /* eslint-disable-next-line */ }, [user, active]);

  const openThread = async (b) => {
    setSel(b); setErr("");
    try {
      const [t, p] = await Promise.all([api.thread(b.id), api.payments(b.id)]);
      setThread(t.messages);
      setPay(p);
    } catch (ex) { setErr(ex.message); }
  };

  if (!user) return <section className="p-panel"><h2>Sign in</h2><p className="p-muted">Sign in or <a href="#/portal/register">create an account</a> to see your bookings.</p><a className="p-btn p-btn-primary" href="#/portal/login">Sign in</a></section>;
  if (!active) return <section className="p-panel"><h2>Activate your pass</h2><p className="p-muted">Your bookings and messages live behind the annual pass.</p><a className="p-btn p-btn-primary" href="#/portal">Activate</a></section>;

  const sendMsg = async (e) => {
    e.preventDefault();
    if (!msg.trim()) return;
    setBusy(true);
    try {
      const r = await api.sendMessage(sel.id, msg.trim());
      setThread((t) => [...t, r.message]);
      setMsg("");
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  const doFinal = async () => {
    if (!sel) return;
    setErr(""); setBusy(true);
    try {
      const r = await api.payFinal(sel.id);
      if (r.url) { window.location.href = r.url; return; }
      await openThread(sel);
      await load();
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <div className="p-bookhome">
      <aside className="p-panel p-sidel" aria-label="Your bookings">
        <h2 className="p-h2 inline">My bookings</h2>
        {list === null ? <p className="p-muted">Loading…</p> : list.length === 0 ? (
          <p className="p-muted">No bookings yet — <a href="#/portal/book">find an open date</a>.</p>
        ) : (
          <ul className="p-blist">
            {list.map((b) => (
              <li key={b.id}>
                <button className={"p-bitem" + (sel && sel.id === b.id ? " p-bitem-sel" : "")}
                        onClick={() => openThread(b)}>
                  <span className="p-bitem-d">{fmtDate(b.event_date)}</span>
                  <span className="p-bitem-l">{b.location}{b.venue ? " — " + b.venue : ""}</span>
                  <span className={"p-badge p-badge-" + b.status}>{BOOKING_BADGE[b.status] || b.status}</span>
                  {b.due_cents > 0 && <span className="p-badge p-badge-due">Due {money(b.due_cents)}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="p-panel p-main" aria-labelledby="dtl-h">
        {!sel ? (
          <p className="p-muted" role="status">Select a booking to see details, payment, and your thread with the team.</p>
        ) : (
          <>
            <h2 id="dtl-h" className="p-h2 inline">{sel.venue || "Booking"} — {fmtDate(sel.event_date)}</h2>
            <dl className="p-dl">
              <dt>Location</dt><dd>{sel.location}{sel.venue_details ? <span className="p-dim"> · {sel.venue_details}</span> : null}</dd>
              <dt>Package</dt><dd className="p-cap">{sel.package}</dd>
              <dt>Manager</dt><dd>{sel.manager}</dd>
              <dt>Status</dt><dd><span className={"p-badge p-badge-" + sel.status}>{BOOKING_BADGE[sel.status] || sel.status}</span></dd>
              <dt>Total</dt><dd>{money(sel.total_cents)}</dd>
              <dt>Payments</dt>
              <dd>
                {pay && pay.payments.length ? pay.payments.map((p) => (
                  <span key={p.id} className={"p-badge p-pay-" + p.status}>{p.kind}: {money(p.amount_cents)} — {p.status}</span>
                )) : <span className="p-dim">No payments yet</span>}
                {pay && pay.due_cents > 0 && <span> · Due {money(pay.due_cents)}</span>}
              </dd>
              {sel.staff.length > 0 && <><dt>Staff</dt><dd>{sel.staff.map((s) => s.name).join(", ")}</dd></>}
              {sel.equipment.length > 0 && <><dt>Equipment</dt><dd>{sel.equipment.map((e) => e.name).join(", ")}</dd></>}
            </dl>

            {sel.status !== "cancelled" && sel.status !== "completed" && pay && pay.due_cents > 0 && (
              <div className="p-paybox">
                {sel.deposit_paid && !sel.final_paid ? (
                  <button className="p-btn p-btn-primary" disabled={busy} onClick={doFinal}>
                    {busy ? "Setting up payment…" : `Pay final ${money(sel.final_cents)}`}
                  </button>
                ) : (
                  <p className="p-notice">Deposit of {money(sel.deposit_cents)} is still to be confirmed.
                    Your date is held — we'll email a secure payment link, or reach out to the team.</p>
                )}
              </div>
            )}

            <h3 className="p-h3">Messages with {sel.manager}</h3>
            <div className="p-thread" role="log" aria-live="polite" aria-label="Conversation thread">
              {thread.length === 0 && <p className="p-muted">No messages yet — say the first word, {sel.manager} will pick it up.</p>}
              {thread.map((m) => (
                <div key={m.id} className={"p-msg p-msg-" + m.sender_role}>
                  <div className="p-msg-h">
                    <span className="p-msg-n">{m.sender_name}</span>
                    <time dateTime={m.created_at}>{new Date(String(m.created_at).replace(" ", "T") + "Z").toLocaleString()}</time>
                  </div>
                  <p className="p-msg-b">{m.body}</p>
                </div>
              ))}
            </div>
            {sel.status !== "cancelled" && (
              <form className="p-reply" onSubmit={sendMsg}>
                <label className="p-field p-field-grow">
                  <span>Message {sel.manager} / the team</span>
                  <textarea rows={2} value={msg} onChange={(e) => setMsg(e.target.value)} />
                </label>
                <button className="p-btn p-btn-primary" disabled={busy || !msg.trim()}>Send</button>
              </form>
            )}
          </>
        )}
        {err && <div className="p-err" role="alert">{err}</div>}
      </section>
    </div>
  );
}
