import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../api/client.js";
import { useAsync } from "../api/useAsync.js";
import { useCart } from "./CartProvider.jsx";
import ErrorBoundary from "./ErrorBoundary.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

export const STORE = {
  name: "Kubo Corner",
  tagline: "Small-batch coffee & bakery",
  email: "hello@kubocorner.example",
  phone: "+63 917 555 0142",
  address: "12 Mabini Street, Cebu City, Philippines",
  hours: [
    ["Monday – Friday", "7:00 am – 7:00 pm"],
    ["Saturday", "8:00 am – 6:00 pm"],
    ["Sunday", "8:00 am – 4:00 pm"],
  ],
};

// The header is pinned on every page so the brand, nav and Cart stay
// consistent and reachable while the page scrolls (and so the fly-to-cart
// animation always has a visible target).
export default function CustomerLayout() {
  const { unitCount } = useCart();
  const { pathname } = useLocation();
  const mainRef = useRef(null);
  const firstRender = useRef(true);
  // Category links use live IDs, so a reseeded database cannot break them.
  const categories = useAsync(() => api.categories(), []);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    // Move keyboard/screen-reader focus to the new page content.
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="site">
      <a className="skip-link" href="#main">Skip to content</a>

      <header className="site-header is-sticky">
        <div className="container header-inner">
          <Link to="/" className="brand">
            <img src="/logo.svg" alt="" width="36" height="36" />
            <span>{STORE.name}</span>
          </Link>
          <nav className="main-nav" aria-label="Main">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/products">Shop</NavLink>
            <NavLink to="/about">About</NavLink>
            <NavLink to="/contact">Contact</NavLink>
            <NavLink to="/cart" data-fly-cart-target>
              Cart
              {unitCount > 0 && <span className="cart-count" aria-label={`${unitCount} items in cart`}>{unitCount}</span>}
            </NavLink>
          </nav>
          <ThemeToggle />
        </div>
      </header>

      <main className="container main" id="main" ref={mainRef} tabIndex={-1}>
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <section>
            <h2 className="footer-title">{STORE.name}</h2>
            <p>{STORE.tagline}</p>
            <p className="footer-note">
              Small-batch coffee, fresh pastries and pantry extras, made for your everyday.
            </p>
          </section>

          <section>
            <h2 className="footer-title">Shop</h2>
            <ul className="footer-links">
              <li><Link to="/products">All products</Link></li>
              {categories.data?.map((category) => (
                <li key={category.id}>
                  <Link to={`/products?category=${category.id}`}>{category.name}</Link>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="footer-title">Help</h2>
            <ul className="footer-links">
              <li><Link to="/about">About us</Link></li>
              <li><Link to="/contact">Contact</Link></li>
              <li><Link to="/help#shipping">Shipping &amp; returns</Link></li>
              <li><Link to="/help#faq">FAQ</Link></li>
            </ul>
          </section>

          <section>
            <h2 className="footer-title">Visit</h2>
            <p>{STORE.address}</p>
            <p><a href={`mailto:${STORE.email}`}>{STORE.email}</a></p>
            <p><a href={`tel:${STORE.phone.replace(/\s/g, "")}`}>{STORE.phone}</a></p>
            <p>Open 7 days · <Link to="/contact">see hours</Link></p>
          </section>
        </div>

        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} {STORE.name}</span>
          <span>Sample store built for a software assessment — all content is fictional.</span>
          <span className="social">
            <a href="https://www.facebook.com/" target="_blank" rel="noopener noreferrer">Facebook</a>
            {" · "}
            <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Instagram</a>
            {" · "}
            <a href="https://www.tiktok.com/" target="_blank" rel="noopener noreferrer">TikTok</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
