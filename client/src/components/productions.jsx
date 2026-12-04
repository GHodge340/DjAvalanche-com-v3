import React from "react";

export const Productions = (props) => {
  const music = props && props.music ? props.music : [];

  // The three headline singles get featured streaming slots.
  const topSingle = music.find((m) => /hard fete/i.test(m.name));
  const aList = music.find((m) => /a[ -]list/i.test(m.name));
  const oz = music.find((m) => /16[ .]?oz/i.test(m.name));

  const featured = [topSingle, aList, oz].filter(Boolean);

  return (
    <div id="productions" className="text-left">
      <div className="container">
        <div className="section-title">
          <span className="kicker">Productions</span>
          <h2>Hit Productions</h2>
          <p>
            Original productions and the riddims behind the season — the sound
            you hear on soca, dancehall and bouyon tracks worldwide.
          </p>
        </div>

        <div className="prod-featured">
          {featured.map((m) => (
            <a
              key={m.name}
              className="prod-featured-card"
              href={m.link}
              target="_blank"
              rel="noreferrer"
            >
              {topSingle && m === topSingle ? (
                <span className="prod-flag">Number One</span>
              ) : null}
              <img src={m.image} alt={m.name} loading="lazy" />
              <span className="prod-featured-name">{m.name}</span>
              <span className="prod-featured-cta">
                <i className="fa fa-music"></i> Stream
              </span>
            </a>
          ))}
        </div>

        <div className="prod-toolbar">
          <span className="prod-count">{music.length} Productions</span>
          <span className="prod-note">
            Tap any track to stream on Apple Music &rarr;
          </span>
        </div>

        <div className="prod-grid">
          {music.map((m, i) => (
            <a
              key={m.name + "-" + i}
              className="prod-card"
              href={m.link}
              target="_blank"
              rel="noreferrer"
              title={m.name}
            >
              <img src={m.image} alt={m.name} loading="lazy" />
              <span className="prod-name">{m.name}</span>
              <span className="prod-go">
                <i className="fa fa-arrow-circle-right"></i>
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};
