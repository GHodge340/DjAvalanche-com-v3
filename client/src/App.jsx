import React, { useState, useEffect } from "react";
import { Navigationnew } from "./components/navigationnew";
import { Header } from "./components/header";
import { About } from "./components/about";
import { Mixes } from "./components/mixes";
import { Productions } from "./components/productions";
import { Gallery } from "./components/gallery";
import { Contact } from "./components/contact";
import JsonData from "./data/data.json";
import SmoothScroll from "smooth-scroll";
import "./App.css";

new SmoothScroll("a[href*='#']", { speed: 500, offset: 70 });

const App = () => {
  const [Data, setData] = useState(null);
  const [Loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (Loaded) return;
    setData(
      {
        Header: JsonData.Header,
        About: JsonData.About,
        Gallery: JsonData.Gallery,
        Music: JsonData.Music,
        Contact: JsonData.Contact,
        Features: JsonData.Features,
        latestVideo: JsonData.latestVideo,
      }
    );
    setLoaded(true);
  }, [Loaded]);

  return (
    <div>
      <Navigationnew />
      <Header />
      <About data={Data ? Data.About : null} />
      <Mixes />
      <Productions
        music={Data ? Data.Music : null}
        latestVideo={Data ? Data.latestVideo : ""}
      />
      <Gallery data={Data ? Data.Gallery : null} />
      <Contact data={Data ? Data.Contact : null} />
      <footer id="footer">
        <div className="container">
          <div className="footer-row">
            <span className="footer-brand">DJ AVALANCHE</span>
            <span className="footer-tricolor"></span>
            <span className="footer-copy">
              St. Thomas, USVI &bull; {new Date().getFullYear()} &bull;{" "}
              <a
                href="https://www.instagram.com/thedjavalanche"
                target="_blank"
                rel="noreferrer"
              >
                @thedjavalanche
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
export default App;
