import { Link } from "react-router-dom";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";

const FAQS = [
  {
    q: "How do I pay?",
    a: "Checkout offers Cash on Delivery, E-Wallet and Bank Transfer. No card details are collected on this site.",
  },
  {
    q: "Can I change or cancel an order?",
    a: "Contact us as soon as possible with your order number. We can change or cancel an order while it is still Pending or Confirmed.",
  },
  {
    q: "Do you offer pickup?",
    a: "Yes. Choose pickup when you contact us and collect your order at the counter during opening hours.",
  },
  {
    q: "How do I know my order was received?",
    a: "The confirmation page shows your order number. Save it — it is the fastest way for us to find your order.",
  },
  {
    q: "Do you list allergens?",
    a: "Our bakery handles wheat, dairy, eggs and nuts. If you have an allergy, please contact us before ordering.",
  },
];

export default function Help() {
  useDocumentTitle("Help & policies");

  return (
    <div className="page">
      <header className="page-hero">
        <p className="eyebrow">Help &amp; policies</p>
        <h1>Everything you need to know</h1>
        <p className="page-lead">
          Delivery, returns and the answers we get asked most often. Still stuck?{" "}
          <Link to="/contact">Contact&nbsp;us</Link>.
        </p>
      </header>

      <section id="shipping" aria-labelledby="shipping-title">
        <div className="section-head">
          <h2 id="shipping-title">Shipping &amp; delivery</h2>
        </div>
        <div className="prose">
          <ul>
            <li><strong>Local delivery is free</strong> within our service area.</li>
            <li>Order before <strong>2:00 pm</strong> for same-day delivery.</li>
            <li>Orders placed later are delivered the next business day.</li>
            <li>We deliver daily during opening hours; you will receive a confirmation after checkout.</li>
            <li>If nobody is available, we will contact you to arrange another time.</li>
          </ul>
        </div>
      </section>

      <section id="returns" aria-labelledby="returns-title">
        <div className="section-head">
          <h2 id="returns-title">Returns &amp; freshness</h2>
        </div>
        <div className="prose">
          <ul>
            <li>Fresh food and drinks are made to order and are not returnable once delivered.</li>
            <li>If something arrives damaged, incorrect or below our standard, contact us within 24 hours.</li>
            <li>We will replace the item or refund it — whichever works best for you.</li>
            <li>Please keep the packaging and your order number so we can help quickly.</li>
          </ul>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title">
        <div className="section-head">
          <h2 id="faq-title">Frequently asked questions</h2>
        </div>
        <div className="faq">
          {FAQS.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="hero-actions">
        <Link to="/products" className="btn btn-primary">Start shopping</Link>
        <Link to="/contact" className="btn btn-secondary">Contact us</Link>
      </div>
    </div>
  );
}
