import React from "react";

const ytThumb = (url) => {
  const m = /v=([\w-]{6,})/.exec(url || "");
  return m ? "https://i.ytimg.com/vi/" + m[1] + "/hqdefault.jpg" : "";
};

export const Productions = (props) => {
  const music = props && props.music ? props.music : [];
  const latestVideo = props && props.latestVideo ? props.latestVideo : "";

  // His biggest song floats to the featured slot.
  const topSingle = music
    .filter((m) => /hard fete/i.test(m.name))[0];

  const videos = [
    {
      name: "Pumpa — A List (Official Music Video)",
      link: "https://www.youtube.com/watch?v=5Ls0ETjMXfc",
      flag: "Video",
    },
  ];
  if (latestVideo) {
    videos.push({
      name: "16 Oz — Official Music Video",
      link: latestVideo,
      flag: "Latest Video",
    });
  }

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
          {topSingle && (
            <a
              key={topSingle.name}
              className="prod-featured-card"
              href={topSingle.link}
              target="_blank"
              rel="noreferrer"
            >
              <span className="prod-flag">Number One</span>
              <img src={topSingle.image} alt={topSingle.name} loading="lazy" />
              <span className="prod-featured-name">{topSingle.name}</span>
              <span className="prod-featured-cta">
                <i className="fa fa-music"></i> Stream
              </span>
            </a>
          )}

          {videos.map((v) => (
            <a
              key={v.link}
              className="prod-featured-card prod-video-card"
              href={v.link}
              target="_blank"
              rel="noreferrer"
            >
              <span className="prod-flag">{v.flag}</span>
              <span
                className="prod-video-thumb"
                style={{ backgroundImage: "url(" + ytThumb(v.link) + ")" }}
              ></span>
              <span className="prod-video-scrim"></span>
              <span className="prod-video-play">
                <i className="fa fa-play"></i>
              </span>
              <span className="prod-featured-name">{v.name}</span>
              <span className="prod-featured-cta">
                <i className="fa fa-youtube-play"></i> Watch
              </span>
            </a>
          ))}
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
