import React, { useState, useEffect, useCallback } from "react";
import { api, getToken, setToken, money, isStaffRole } from "./api";
import { BookingFlow, MyBookings } from "./ClientViews";
import { StaffDash } from "./StaffDash";
import "./Portal.css";

const useHashRoute = () => {
  const [hash, setHash] = useState(window.location.hash || "#/portal");
  useEffect(() => {
    const fn = () => setHash(window.location.hash || "#/portal");
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);
  return (hash.replace(/^#/, "") || "/portal");
};

const go = (path) => { window.location.hash = path; };

/* ================================================================ auth views */

function AuthView({ mode, onAuthed, busy, setBusy }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ig, setIg] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const body = { email, password };
      if (mode === "register") { body.name = name; body.igname = ig; }
      const r = mode === "register" ? await api.register(body) : await api.login(body);
      setToken(r.token);
      onAuthed(r.user);
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  return (
    <section className="p-panel p-auth" aria-labelledby="auth-h">
      <h2 id="auth-h">{mode === "register" ? "Create your artist account" : "Sign in"}</h2>
      <p className="p-muted">
        {mode === "register"
          ? "New here? Sign up, then activate the $10/yr Priority Booking pass to lock a date."
          : "Welcome back — sign in to book, pay balances, and message your manager."}
      </p>
      {err && <div className="p-err" role="alert">{err}</div>}
      <form onSubmit={submit} className="p-form">
        {mode === "register" && (
          <label className="p-field">
            <span>Name *</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} />
          </label>
        )}
        <label className="p-field">
          <span>Email *</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="p-field">
          <span>Password {mode === "register" ? "*" : ""}</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                required minLength={mode === "register" ? 8 : undefined} />
        </label>
        {mode === "register" && (
          <label className="p-field">
            <span>Instagram handle (optional — printed on your booking sheet)</span>
            <input value={ig} onChange={(e) => setIg(e.target.value)} placeholder="@yourhandle" />
          </label>
        )}
        <button className="p-btn p-btn-primary" type="submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}
        </button>
        <p className="p-switch">
          {mode === "register"
            ? <>Already have an account? <a href="#/portal/login">Sign in</a></>
            : <>New? <a href="#/portal/register">Create an account</a></>}
        </p>
      </form>
    </section>
  );
}

/* ============================================================== landing view */

function LandingView({ data, user, active }) {
  const { packages, sub } = data;
  return (
    <div className="p-stack">
      <section className="p-panel" aria-labelledby="land-h">
        <h2 id="land-h">Book a date — 24 months out</h2>
        <p className="p-muted p-lead">
          Check live availability straight from our tour calendar, pick your package,
          and hold your date with the deposit. Your manager (Jémani or Marcus) is
          auto-assigned by destination and owns the thread from here on out.
        </p>
        <div className="p-actions">
          <a className="p-btn p-btn-primary" href="#/portal/book">Search open dates</a>
          {user
            ? <a className="p-btn" href="#/portal/bookings">My bookings</a>
            : <a className="p-btn" href="#/portal/register">Create account</a>}
          {isStaffRole(user) && <a className="p-btn p-btn-ghost" href="#/portal/staff">Staff dashboard</a>}
        </div>
      </section>

      <section aria-labelledby="pkg-h">
        <h2 id="pkg-h" className="p-h2">Packages</h2>
        <div className="p-grid p-grid-3">
          {packages.map((p) => (
            <article key={p.slug} className="p-card" aria-label={p.name}>
              <h3>{p.name}</h3>
              <p className="p-price">
                {money(p.price_cents)}
                <span className="p-per"> / {p.hours} hour{p.hours > 1 ? "s" : ""}</span>
              </p>
              <ul className="p-list">
                {(p.included || []).map((it) => <li key={it}>{it}</li>)}
                <li className="p-dim">{money(p.deposit_cents)} deposit · final {money(p.price_cents - p.deposit_cents)} due before the show</li>
              </ul>
              <a className="p-btn p-btn-primary p-btn-block"
                 href={active ? "#/portal/book?pkg=" + p.slug : "#/portal/register"}>
                {active ? `Book ${p.name}` : "Sign up to book " + p.name}
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="p-panel" aria-labelledby="sub-h">
        <h2 id="sub-h" className="p-h2 inline">Member price: {sub ? money(sub.price_cents) : "$10"} a year, all bookings</h2>
        <p className="p-muted">
          {sub ? sub.label : "Annual Priority Booking"} — a non-refundable pass that unlocks booking access
          and the priority line. {active ? "You're covered for the next 12 months." : ""}
        </p>
        {active && <p className="p-notice p-notice-ok" role="status">Active member — you can book any open date.</p>}
      </section>

      <section className="p-panel" aria-labelledby="proc-h">
        <h2 id="proc-h" className="p-h2 inline">How it works</h2>
        <ol className="p-list p-ordered">
          <li>Sign up and activate the annual Pass.</li>
          <li>Pick an open date and your package — the date is held for you immediately.</li>
          <li>Pay the deposit to confirm the booking.</li>
          <li>Your manager is assigned by destination (Caribbean &rarr; Marcus, everywhere else &rarr; Jémani) and opens the thread.</li>
          <li>We send T-14 / T-7 / T-1 reminders, and the final balance is due before the show.</li>
        </ol>
      </section>
    </div>
  );
}

/* ================================================================= portal app */

export default function Portal() {
  const path = useHashRoute();
  const [user, setUser] = useState(null);
  const [active, setActive] = useState(false);
  const [data, setData] = useState({ packages: [], sub: null });
  const [ready, setReady] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [toast, setToast] = useState("");

  const loadSession = useCallback(async () => {
    const tok = getToken();
    if (!tok) { setUser(null); setActive(false); return; }
    try {
      const r = await api.me();
      setUser(r.user); setActive(!!r.active);
    } catch { setToken(null); setUser(null); setActive(false); }
  }, []);

  const onAuthed = useCallback(async (u) => {
    setUser(u);
    try { const r = await api.me(); setUser(r.user); setActive(!!r.active); } catch { /* keep initial user */ }
    setToast("Signed in.");
    if (u) go(u.role !== "client" ? "/portal/staff" : "/portal");
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [pkg, home] = await Promise.all([api.packages(), api.home()]);
        if (!alive) return;
        setData({ packages: pkg.packages, sub: pkg.subscription, avail: home.availability });
      } catch {
        if (!alive) return;
        setData({ packages: [], sub: null, avail: null });
      }
      setReady(true);
    })();
    loadSession();
    return () => { alive = false; };
  }, [loadSession]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const viewProps = {
    path, user, active, data,
    onAuthed, sessionBusy, setSessionBusy, onRefresh: loadSession,
  };

  let body = null;
  if (path === "/portal" || path === "/portal/") body = <LandingView data={data} user={user} active={active} />;
  else if (path === "/portal/login") body = <AuthView mode="login" onAuthed={onAuthed} busy={sessionBusy} setBusy={setSessionBusy} />;
  else if (path === "/portal/register") body = <AuthView mode="register" onAuthed={onAuthed} busy={sessionBusy} setBusy={setSessionBusy} />;
  else if (path.startsWith("/portal/book")) body = <BookingFlow {...viewProps} />;
  else if (path.startsWith("/portal/bookings")) body = <MyBookings {...viewProps} />;
  else if (path.startsWith("/portal/staff")) body = <StaffDash {...viewProps} />;

  return (
    <div className="portal-root" id="portal">
      <header className="p-topbar">
        <a className="p-brand" href="#/" aria-label="DJ Avalanche home">DJ AVALANCHE</a>
        <span className="p-tricolor" aria-hidden="true"></span>
        <span className="p-topright">
          {user ? (
            <>
              {user.role !== "client"
                ? <a href="#/portal/staff">Dashboard</a>
                : <a href={active ? "#/portal/bookings" : "#/portal"}>{active ? "My bookings" : "Home"}</a>}
              <a href="#/" className="p-dim">Site</a>
              <button className="p-btn p-btn-ghost"
                      onClick={async () => { setToken(null); setUser(null); setActive(false); go("/portal"); }}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <a href="#/portal/login">Sign in</a>
              <a href="#/portal/register">Join</a>
              <a href="#/" className="p-dim">Site</a>
            </>
          )}
        </span>
      </header>
      {toast && <div className="p-toast" role="status">{toast}</div>}
      {!ready ? (
        <div className="p-panel" role="status">Loading portal…</div>
      ) : body}
    </div>
  );
}
