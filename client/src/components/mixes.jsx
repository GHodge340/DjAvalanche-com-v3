import React, { useState } from "react";
import MixesData from "../data/mixes.json";

export const Mixes = () => {
  const [filter, setFilter] = useState("All");
  const { featured, mixes, links } = MixesData;

  const years = Array.from(new Set(mixes.map((m) => String(m.year)))).sort(
    (a, b) => Number(b) - Number(a)
  );
  const visible =
    filter === "All" ? mixes : mixes.filter((m) => String(m.year) === filter);

  return (
    <div id="mixes">
      <div className="container">
        <div className="section-title">
          <span className="kicker">Mixes</span>
          <h2>Mixes &amp; Live Sets</h2>
          <p>
            Full sets, monthly mixes and party classics — streamed from the
            island to the world. New mixes land here first.
          </p>
        </div>

        <div className="featured-mix">
          <div className="featured-info">
            <span className="chip chip-yellow">Latest Mix — {featured.year}</span>
            <h3>{featured.title}</h3>
            <p className="featured-tag">{featured.tag}</p>
            <p className="featured-note">{featured.note}</p>
            <div className="featured-ctas">
              <a
                className="btn-pill btn-pill-yellow"
                href={featured.download}
                target="_blank"
                rel="noreferrer"
              >
                <i className="fa fa-download"></i> Download Free
              </a>
              <a
                className="btn-pill btn-pill-ghost"
                href={featured.listen}
                target="_blank"
                rel="noreferrer"
              >
                <i className="fa fa-play-circle"></i> More on YouTube
              </a>
            </div>
          </div>
          <div className="featured-player">
            <iframe
              src={featured.embed}
              title={featured.title}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            ></iframe>
          </div>
        </div>

        <div className="mix-tools">
          <div className="mix-chips">
            {["All", ...years].map((y) => (
              <button
                key={y}
                type="button"
                className={"chip" + (filter === y ? " chip-active" : "")}
                onClick={() => setFilter(y)}
              >
                {y}
              </button>
            ))}
          </div>
          <div className="mix-links">
            <a href={links.soundcloudLibrary} target="_blank" rel="noreferrer">
              <i className="fa fa-soundcloud"></i> Full Library
            </a>
            <a href={links.youtubeChannel} target="_blank" rel="noreferrer">
              <i className="fa fa-youtube-play"></i> Video Mixes
            </a>
          </div>
        </div>

        <div className="mix-grid">
          {visible.map((m, i) => (
            <div className="mix-card" key={`${m.title}-${i}`}>
              <div className="mix-card-top">
                {m.image ? (
                  <img
                    className="mix-thumb"
                    src={m.image}
                    alt=""
                    loading="lazy"
                  />
                ) : null}
                <span className="mix-year">{m.year}</span>
                <span className={"badge-" + m.source + " mix-badge-right"}>
                  {m.source === "soundcloud" ? "SoundCloud" : "YouTube"}
                </span>
              </div>
              <h4>{m.title}</h4>
              <p className="mix-tag">{m.tag}</p>
              <div className="mix-actions">
                <a
                  className="mix-listen"
                  href={m.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <i className="fa fa-play-circle-o"></i> Listen
                </a>
                {m.download ? (
                  <a
                    className="mix-download"
                    href={m.download}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <i className="fa fa-download"></i> Download
                  </a>
                ) : (
                  <span className="mix-soon">
                    <i className="fa fa-headphones"></i> Stream
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
