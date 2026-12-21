import React from "react";

const LINKS = [
  { href: "#mixes", label: "Mixes" },
  { href: "#productions", label: "Productions" },
  { href: "#gallery", label: "Gallery" },
];

export const Navigationnew = () => {
  return (
    <nav className="navbar djnav">
      <div className="container">
        <div className="navbar-header">
          <button
            type="button"
            className="navbar-toggle collapsed"
            data-toggle="collapse"
            data-target="#bs-example-navbar-collapse-1"
          >
            <span className="sr-only">Toggle navigation</span>
            <span className="icon-bar"></span>
            <span className="icon-bar"></span>
            <span className="icon-bar"></span>
          </button>
          <a href="#header" className="page-scroll nav-brand">
            <span className="nav-brand-word">
              DJ&nbsp;<b>AVALANCHE</b>
            </span>
            <span className="nav-tricolor" aria-hidden="true"></span>
          </a>
        </div>

        <div
          className="collapse navbar-collapse"
          id="bs-example-navbar-collapse-1"
        >
          <ul className="nav navbar-nav navbar-right nav-links">
            <li className="hidden-sm hidden-xs hidden-md">
              <a href="#about" className="page-scroll">
                Bio
              </a>
            </li>
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="page-scroll">
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <a href="#highlights" className="page-scroll">
                Highlights
              </a>
            </li>
            <li>
              <a href="#/portal/staff" className="no-smooth nav-admin">
                Admin
              </a>
            </li>
            <li className="nav-cta">
              <a href="#/portal" className="btn-nav-cta no-smooth">
                <i className="fa fa-calendar-check-o"></i> Book a Date
              </a>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  );
};
