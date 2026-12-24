import React, { useEffect, useRef, useState } from "react";

/*
  Video Highlights — self-hosted recap reel (public/videos/*).
  Thumbnail grid; clicking opens an accessible lightbox with the video.
  Poster + 90s web-optimized MP4s (see /tmp/compress_videos.sh).
*/
const CLIPS = [
  { slug: "melkweg", title: "Amsterdam, Netherlands" },
  { slug: "caribmask", title: "Raleigh, NC" },
  { slug: "culture-fest", title: "Washington, DC" },
  { slug: "soka-2026", title: "Virgin Islands" },
  { slug: "karukera", title: "Paris, France" },
  { slug: "dom-for-va", title: "Dominica" },
  { slug: "orlando-stcx", title: "Orlando, FL" },
  { slug: "saint-kitts", title: "St. Kitts" },
  { slug: "white-party", title: "Anguilla" },
  { slug: "seattle", title: "Seattle, WA" },
  { slug: "ubersoca", title: "Cancun, Mexico" },
  { slug: "hcf-camo", title: "Houston, TX" },
];

export const VideoHighlights = () => {
  const [open, setOpen] = useState(null);
  const boxRef = useRef(null);
  const btnRef = useRef(null);

  // Esc to close + focus management for the lightbox
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    if (btnRef.current) btnRef.current.focus();
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = () => setOpen(null);

  return (
    <section id="highlights" className="vh-root">
      <div className="container">
        <div className="section-head">
          <span className="section-kicker">Highlights</span>
          <h2>From the Caribbean to the world</h2>
          <p className="section-sub">
            Here are some clips of DJ Avalanche rocking crowds all over the globe!
            Tap any clip to play!
          </p>
        </div>

        <div className="vh-grid" role="list" aria-label="Video highlights">
          {CLIPS.map((c) => (
            <button
              key={c.slug}
              className="vh-card"
              role="listitem"
              type="button"
              aria-label={`Play: ${c.title}`}
              data-vh={c.slug}
              onClick={(e) => {
                setOpen(c);
                e.currentTarget.blur();
              }}
              ref={(el) => { if (c.slug === open?.slug) btnRef.current = el; }}
            >
              <img
                className="vh-thumb"
                src={"videos/" + c.slug + ".jpg"}
                alt=""
                loading="lazy"
              />
              <span className="vh-play" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
              <span className="vh-title">{c.title}</span>
            </button>
          ))}
        </div>
      </div>

      {open && (
        <div
          className="vh-modal"
          ref={boxRef}
          role="dialog"
          aria-modal="true"
          aria-label={open.title + " video player"}
          onClick={(e) => { if (e.target === boxRef.current) close(); }}
        >
          <div className="vh-modal-inner">
            <div className="vh-modal-head">
              <span className="vh-modal-title">{open.title}</span>
              <button className="vh-close" type="button" aria-label="Close video" onClick={close}>
                ✕
              </button>
            </div>
            <video
              className="vh-video"
              src={"videos/" + open.slug + ".mp4"}
              controls
              autoPlay
              playsInline
              onEnded={close}
            ></video>
          </div>
        </div>
      )}
    </section>
  );
};
