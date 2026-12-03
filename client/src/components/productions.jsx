import React from "react";

export const Productions = (props) => {
  const music = props && props.music ? props.music : [];
  const latestVideo = props && props.latestVideo ? props.latestVideo : "";

  // His own named singles float to the featured row; riddims/feats follow.
  const own = music.filter((m) => /dj avalanche|16 ?oz|do what you want/i.test(m.name));
  const featured = own.slice(0, 2);

  const videoCard = latestVideo
    ? { name: "16 Oz — Official Music Video", link: latestVideo, video: true }
    : null;

  return (
    <div id="productions" className="text-left">
      <div className="container">
        <div className="section-title">
          <span className="kicker">Productions</span>
          <h2>Productions &amp; Riddims</h2>
          <p>
            Original productions and the riddims behind the season — the sound
            you hear on soca, dancehall and bouyon tracks worldwide.
          </p>
        </div>

        <div className="prod-featured">
          {featured.map((m, i) => (
            <a
              key={`${m.name}-f-${i}`}
              className="prod-featured-card"
              href={m.link}
              target="_blank"
              rel="noreferrer"
            >
              <span className="prod-flag">{i === 0 ? "Latest" : "Hit"}</span>
              <img src={m.image} alt={m.name} loading="lazy" />
              <span className="prod-featured-name">{m.name}</span>
              <span className="prod-featured-cta">
                <i className="fa fa-music"></i> Stream
              </span>
            </a>
          ))}

          {videoCard && (
            <a
              className="prod-featured-card prod-video-card"
              href={videoCard.link}
              target="_blank"
              rel="noreferrer"
            >
              <span className="prod-flag">Video</span>
              <span className="prod-video-play">
                <i className="fa fa-play"></i>
              </span>
              <span className="prod-featured-name">{videoCard.name}</span>
              <span className="prod-featured-cta">
                <i className="fa fa-youtube-play"></i> Watch
              </span>
            </a>
          )}
        </div>

        <div className="prod-toolbar">
          <span className="prod-count">{music.length} Productions</span>
          <span className="prod-note">Tap any track to stream on Apple Music &rarr;</span>
        </div>

        <div className="prod-grid">
          {music.map((m, i) => (
            <a
              key={`${m.name}-${i}`}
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
