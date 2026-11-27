import { Link } from "react-router-dom";
import { STORE } from "../../components/CustomerLayout.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";

const VALUES = [
  {
    title: "Small batches, always",
    text: "We roast and bake in small batches so nothing sits around. Freshness is the whole point.",
  },
  {
    title: "Local first",
    text: "Beans, dairy and produce come from growers and suppliers close to home whenever we can.",
  },
  {
    title: "Made by hand",
    text: "Every order is packed by hand and checked before it leaves the counter.",
  },
];

export default function About() {
  useDocumentTitle("Our story");

  return (
    <div className="page">
      <header className="page-hero">
        <p className="eyebrow">Our story</p>
        <h1>Coffee, bread and a little corner of home</h1>
        <p className="page-lead">
          Kubo Corner is a small-batch coffee and bakery store. We started with one table,
          a borrowed grinder and a simple idea: good coffee and fresh bread should be easy
          to find in the neighborhood.
        </p>
      </header>

      <div className="story">
        <div className="story-media">
          <img src="/images/storefront.svg" alt="Illustration of the Kubo Corner storefront" width="800" height="600" />
        </div>
        <div>
          <p className="eyebrow">Since 2019</p>
          <h2>A kubo, a counter and a morning routine</h2>
          <p>
            The name comes from the small hut where we first set up shop. Mornings were
            busy, afternoons were quiet, and the regulars slowly became friends.
          </p>
          <p>
            Today the menu has grown — cold brew, milk tea, pastries and pantry extras —
            but the routine is the same. We roast, we bake, and we deliver it fresh.
          </p>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat"><strong>2019</strong><span>Year we started</span></div>
        <div className="stat"><strong>Local</strong><span>Same-day delivery</span></div>
        <div className="stat"><strong>100%</strong><span>Small-batch</span></div>
        <div className="stat"><strong>7 days</strong><span>Freshly baked</span></div>
      </div>

      <section aria-labelledby="values-title">
        <div className="section-head">
          <h2 id="values-title">What we care about</h2>
        </div>
        <div className="info-grid">
          {VALUES.map((value) => (
            <article className="info-card" key={value.title}>
              <h3>{value.title}</h3>
              <p>{value.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="visit-title">
        <div className="section-head">
          <h2 id="visit-title">Come by</h2>
        </div>
        <div className="info-grid">
          <div className="info-card">
            <h3>Find us</h3>
            <p>{STORE.address}</p>
            <p>Open 7 days — <Link to="/contact">see full hours</Link>.</p>
          </div>
          <div className="info-card">
            <h3>Say hello</h3>
            <p><a href={`mailto:${STORE.email}`}>{STORE.email}</a></p>
            <p><a href={`tel:${STORE.phone.replace(/\s/g, "")}`}>{STORE.phone}</a></p>
          </div>
        </div>
        <div className="hero-actions">
          <Link to="/products" className="btn btn-primary">Shop the menu</Link>
          <Link to="/contact" className="btn btn-secondary">Contact us</Link>
        </div>
      </section>
    </div>
  );
}
