import { Link } from "react-router-dom";
import { STORE } from "../../components/CustomerLayout.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";

export default function Contact() {
  useDocumentTitle("Contact");

  return (
    <div className="page">
      <header className="page-hero">
        <p className="eyebrow">Contact</p>
        <h1>We would love to hear from you</h1>
        <p className="page-lead">
          Questions about an order, a product or a bulk request? Reach out and we will get
          back to you as soon as we can.
        </p>
      </header>

      <div className="info-grid">
        <section className="info-card" aria-labelledby="visit-title">
          <h2 id="visit-title">Visit the store</h2>
          <p>{STORE.address}</p>
          <p className="muted">Pickup is available during opening hours.</p>
        </section>

        <section className="info-card" aria-labelledby="talk-title">
          <h2 id="talk-title">Talk to us</h2>
          <p>Email: <a href={`mailto:${STORE.email}`}>{STORE.email}</a></p>
          <p>Phone: <a href={`tel:${STORE.phone.replace(/\s/g, "")}`}>{STORE.phone}</a></p>
          <p className="muted">We usually reply within one business day.</p>
        </section>

        <section className="info-card" aria-labelledby="hours-title">
          <h2 id="hours-title">Opening hours</h2>
          <dl className="hours">
            {STORE.hours.map(([day, time]) => (
              <div key={day}>
                <dt>{day}</dt>
                <dd>{time}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="info-card" aria-labelledby="orders-title">
          <h2 id="orders-title">Order questions</h2>
          <p>
            For delivery, returns or an order that needs a change, see our{" "}
            <Link to="/help">help &amp; policies</Link> page.
          </p>
          <p className="muted">Please have your order number ready so we can help faster.</p>
        </section>
      </div>

      <div className="hero-actions">
        <a href={`mailto:${STORE.email}`} className="btn btn-primary">Email us</a>
        <a href={`tel:${STORE.phone.replace(/\s/g, "")}`} className="btn btn-secondary">Call the store</a>
        <Link to="/products" className="btn btn-secondary">Browse products</Link>
      </div>
    </div>
  );
}
