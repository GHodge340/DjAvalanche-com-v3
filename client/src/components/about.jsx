import React from "react";

export const About = (props) => {
  const d = props && props.data ? props.data : null;
  return (
    <div id="about">
      <div className="container">
        <div className="about-grid">
          <div className="about-photo">
            <img
              src="../img/pic1.jpg"
              className="img-responsive"
              alt="DJ Avalanche behind the decks"
            />
            <div className="about-badge">
              <span className="about-badge-kicker">Based In</span>
              <span className="about-badge-big">St. Thomas, USVI</span>
            </div>
          </div>

          <div className="about-text">
            <span className="kicker">The Man Behind The Decks</span>
            <h2>
              Island Bred.
              <br />
              World Ready.
            </h2>
            <p>{d ? d.paragraph : "loading..."}</p>

            <div className="about-awards-head">
              <h3>Recognition &amp; Runs</h3>
              <span className="tricolor-bar"></span>
            </div>

            <div className="about-lists">
              <ul>
                {d
                  ? d.Why.map((item, i) => (
                      <li key={`${item}-${i}`}>{item}</li>
                    ))
                  : null}
              </ul>
              {d && d.Why2 ? (
                <ul>
                  {d.Why2.map((item, i) => (
                    <li key={`2-${item}-${i}`}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
