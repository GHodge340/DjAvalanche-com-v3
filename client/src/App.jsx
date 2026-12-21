import React, { useState, useEffect } from "react";
import { Navigationnew } from "./components/navigationnew";
import { Header } from "./components/header";
import { About } from "./components/about";
import { Mixes } from "./components/mixes";
import { Productions } from "./components/productions";
import { Gallery } from "./components/gallery";
import { VideoHighlights } from "./components/videohighlights";
import { Contact } from "./components/contact";
import Portal from "./portal/Portal";
import JsonData from "./data/data.json";
import SmoothScroll from "smooth-scroll";
import "./App.css";

// Only section-anchor links use smooth scroll — hash-route links like
// "#/portal" must navigate, not scroll.
new SmoothScroll(
  'a[href="#about"], a[href="#contact"], a[href="#features"], a[href="#header"], ' +
    'a[href="#mixes"], a[href="#page-top"], a[href="#portfolio"], a[href="#services"], ' +
    'a[href="#team"], a[href="#testimonials"], a[href="#gallery"], a[href="#productions"]',
  { speed: 500, offset: 70 }
);

const isPortalHash = (h) => !!(h && h.indexOf("#/portal") === 0);

const App = () => {
  const [Data, setData] = useState(null);
  const [Loaded, setLoaded] = useState(false);
  const [portal, setPortal] = useState(isPortalHash(window.location.hash));

  useEffect(() => {
    const fn = () => setPortal(isPortalHash(window.location.hash));
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);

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
      }
    );
    setLoaded(true);
  }, [Loaded]);

  if (portal) {
    // Standalone booking portal surface (keeps its own top bar + theme).
    return (
      <div>
        <Portal />
        <footer id="footer" className="portal-footer">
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
  }

  return (
    <div>
      <Navigationnew />
      <Header />
      <About data={Data ? Data.About : null} />
      <Mixes />
      <Productions music={Data ? Data.Music : null} />
      <Gallery data={Data ? Data.Gallery : null} />
      <VideoHighlights />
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
