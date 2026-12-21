import React, { useState, useEffect } from "react";

const SOCIALS = [
  { icon: "fa-soundcloud", label: "SoundCloud", href: "https://soundcloud.com/dj-avalanche" },
  { icon: "fa-youtube-play", label: "YouTube", href: "https://www.youtube.com/@DjAvalanche" },
  { icon: "fa-instagram", label: "Instagram", href: "https://www.instagram.com/thedjavalanche" },
];

const GENRES = [
  "Soca",
  "Dancehall",
  "Bouyon",
  "Afrobeats",
  "Reggae",
  "Hip Hop",
  "Open Format",
  "Party Classics",
];

export const Header = () => {
  const [isMobile, setIsMobile] = useState(false);
  // Hero background alternates between the live video and the still photo,
  // crossfaded every few seconds (respects reduced-motion).
  const [showImg, setShowImg] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const id = setInterval(() => setShowImg((v) => !v), 8000);
    return () => clearInterval(id);
  }, []);

  return (
    <header id="header">
      <video
        className="hero-video"
        src={isMobile ? "../img/cellvid3.mp4" : "../img/homevid4.mp4"}
        type="video/mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster="../img/pic1.jpg"
      ></video>

      <div
        className={"hero-alt" + (showImg ? " hero-alt-on" : "")}
        aria-hidden="true"
      >
        <img src="../img/bg2.jpeg" alt="" loading="lazy" />
      </div>

      <div className="hero-scrim"></div>

      <div className="hero-content">
        <img
          className="hero-logo"
          src="../img/logowht.png"
          alt="DJ Avalanche logo"
        />
        <p className="hero-kicker">Virgin Islands &bull; Caribbean &bull; Worldwide</p>
        <div className="hero-ctas">
          <a className="btn-pill btn-pill-yellow no-smooth" href="#/portal">
            <i className="fa fa-calendar-check-o"></i> Book a Show
          </a>
          <a className="btn-pill btn-pill-ghost" href="#mixes">
            <i className="fa fa-play-circle"></i> Play Latest Mix
          </a>
        </div>

        <div className="hero-socials">
          {SOCIALS.map((s) => (
            <a
              key={s.label}
              href={s.href}
              target="_blank"
              rel="noreferrer"
              aria-label={s.label}
              title={s.label}
            >
              <i className={"fa " + s.icon}></i>
            </a>
          ))}
        </div>
      </div>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[...GENRES, ...GENRES].map((g, i) => (
            <span key={g + "-" + i}>
              {g} <i className="fa fa-star"></i>
            </span>
          ))}
        </div>
      </div>

      <a href="#about" className="hero-scroll" aria-label="Scroll down">
        <i className="fa fa-chevron-down"></i>
      </a>
    </header>
  );
};
