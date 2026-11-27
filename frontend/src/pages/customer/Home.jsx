import { Link } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAsync } from "../../api/useAsync.js";
import { ErrorBox } from "../../components/Feedback.jsx";
import ProductCard from "../../components/ProductCard.jsx";
import { ProductGridSkeleton } from "../../components/Skeletons.jsx";
import { STORE } from "../../components/CustomerLayout.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";

function IconBean() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <ellipse cx="12" cy="12" rx="6.5" ry="9" transform="rotate(35 12 12)" />
      <path d="M8.2 8.4c2.6 1.4 4.2 4.6 4.6 8.2" />
    </svg>
  );
}
function IconBread() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11a8 8 0 0 1 16 0v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
      <path d="M9 9v9M15 9v9" />
    </svg>
  );
}
function IconTruck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7h11v10H3zM14 10h4l3 3v4h-7" />
      <circle cx="7" cy="18.5" r="1.7" />
      <circle cx="17" cy="18.5" r="1.7" />
    </svg>
  );
}
function IconLeaf() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 19c0-8 5-13 14-14 0 9-5 14-14 14z" />
      <path d="M5 19c3-4 6-6 10-8" />
    </svg>
  );
}

const VALUE_PROPS = [
  { Icon: IconBean, title: "Roasted in small batches", text: "Freshly roasted beans, never sitting on a shelf." },
  { Icon: IconBread, title: "Baked fresh daily", text: "Pastries and breads made each morning." },
  { Icon: IconTruck, title: "Same-day local delivery", text: "Order before 2 pm for same-day delivery." },
  { Icon: IconLeaf, title: "Locally sourced", text: "Partnering with nearby growers and bakers." },
];

export default function Home() {
  useDocumentTitle("Freshly brewed. Freshly baked.");
  const categories = useAsync(() => api.categories(), []);
  const featured = useAsync(() => api.products({ featured: "true" }), []);

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content">
          <p className="eyebrow">Coffee &amp; bakery · Cebu City</p>
          <h1 id="hero-title">Freshly brewed. Freshly baked.</h1>
          <p>
            Coffee, pastries and little extras for your kitchen — roasted and baked in
            small batches, delivered to your door.
          </p>
          <div className="hero-actions">
            <Link to="/products" className="btn btn-primary btn-large">Shop all products</Link>
            <Link to="/about" className="btn btn-ghost-light btn-large">Our story</Link>
          </div>
        </div>
        <div className="hero-media">
          <img src="/images/hero.svg" alt="" width="600" height="480" />
        </div>
      </section>

      <div className="value-props">
        {VALUE_PROPS.map(({ Icon, title, text }) => (
          <div className="value-prop" key={title}>
            <span className="icon"><Icon /></span>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>

      <section className="section" aria-labelledby="cat-title">
        <div className="section-head">
          <h2 id="cat-title">Shop by category</h2>
          <Link to="/products" className="section-link">View all products</Link>
        </div>
        {categories.loading && !categories.data && (
          <div className="category-links" aria-busy="true" aria-label="Loading categories">
            {Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton category-skeleton" />)}
          </div>
        )}
        {categories.error && <ErrorBox error={categories.error} onRetry={categories.reload} />}
        {categories.data && (
          <ul className="category-links">
            {categories.data.map((category) => (
              <li key={category.id}>
                <Link to={`/products?category=${category.id}`} className="category-link">
                  <span>{category.name}</span>
                  <span className="category-count">
                    {category.product_count} {category.product_count === 1 ? "item" : "items"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section" aria-labelledby="featured-title">
        <div className="section-head">
          <h2 id="featured-title">Featured products</h2>
          <Link to="/products" className="section-link">Shop all</Link>
        </div>
        {featured.loading && !featured.data && <ProductGridSkeleton count={4} />}
        {featured.error && <ErrorBox error={featured.error} onRetry={featured.reload} />}
        {featured.data && featured.data.length === 0 && <p className="muted">No featured products right now.</p>}
        {featured.data && featured.data.length > 0 && (
          <div className="product-grid">
            {featured.data.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        )}
      </section>

      <section className="section story" aria-labelledby="story-title">
        <div className="story-media">
          <img src="/images/storefront.svg" alt="Illustration of the Kubo Corner storefront" width="800" height="600" loading="lazy" />
        </div>
        <div>
          <p className="eyebrow">Our story</p>
          <h2 id="story-title">From our kubo to your kitchen</h2>
          <p>
            Kubo Corner began as a weekend table at a neighborhood market, serving barako
            coffee and warm pandesal to early risers. Today we still roast and bake in small
            batches, the same way we did on day one.
          </p>
          <p>
            Every order is packed by hand and delivered locally — so what reaches your table
            is as fresh as what leaves ours.
          </p>
          <Link to="/about" className="btn btn-secondary">Read our story</Link>
        </div>
      </section>

      <section className="section visit" aria-labelledby="visit-title">
        <div>
          <p className="eyebrow">Visit us</p>
          <h2 id="visit-title">Come say hello</h2>
          <p>{STORE.address}</p>
          <p>
            <a href={`mailto:${STORE.email}`}>{STORE.email}</a>
            {" · "}
            <a href={`tel:${STORE.phone.replace(/\s/g, "")}`}>{STORE.phone}</a>
          </p>
          <div className="hero-actions">
            <Link to="/contact" className="btn btn-ghost-light">Get in touch</Link>
          </div>
        </div>
        <dl className="hours">
          {STORE.hours.map(([day, time]) => (
            <div key={day}>
              <dt>{day}</dt>
              <dd>{time}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
