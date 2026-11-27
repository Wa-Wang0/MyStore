import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { flyToCart } from "../utils/flyToCart.js";
import { formatPHP } from "../utils/money.js";
import { useCart } from "./CartProvider.jsx";
import ProductImage from "./ProductImage.jsx";

export default function ProductCard({ product }) {
  const { addItem } = useCart();
  const [message, setMessage] = useState(null);
  const timer = useRef(null);
  const imageRef = useRef(null);
  const outOfStock = product.is_out_of_stock;

  useEffect(() => () => clearTimeout(timer.current), []);

  function handleAdd(event) {
    const error = addItem(product.id, 1, product.stock);
    if (error) {
      setMessage({ type: "error", text: error });
    } else {
      setMessage({ type: "ok", text: "Added to cart." });
      // Start the flight from where the image is right now. The queue in
      // utils/flyToCart.js plays flights one at a time, in add order.
      const source = imageRef.current
        ?? event.currentTarget.closest(".card")?.querySelector(".card-image");
      flyToCart({
        source,
        point: { x: event.clientX, y: event.clientY },
        imageSrc: product.image_url,
      });
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3500);
  }

  return (
    <article className={`card${outOfStock ? " is-sold-out" : ""}`}>
      <div className="card-media">
        <div className="card-image" ref={imageRef}>
          <ProductImage src={product.image_url} alt="" />
        </div>
        <div className="card-badges">
          {product.is_featured && <span className="badge badge-featured">Featured</span>}
          {outOfStock && <span className="badge badge-out">Out of Stock</span>}
        </div>
      </div>

      <div className="card-body">
        <p className="card-category">{product.category.name}</p>
        <h3 className="card-title">
          {/* The whole card is tappable: this link stretches over the card. */}
          <Link to={`/products/${product.id}`} className="card-tap-link">{product.name}</Link>
        </h3>
        <div className="card-meta">
          <p className="card-price">{formatPHP(product.price_cents)}</p>
          <p className={`card-stock${!outOfStock && product.stock <= 5 ? " is-low" : ""}`}>
            {outOfStock ? "Out of Stock" : product.stock <= 5 ? `Only ${product.stock} left` : "Available"}
          </p>
        </div>
        <div className="card-actions">
          <Link to={`/products/${product.id}`} className="btn btn-secondary">View details</Link>
          <button type="button" className="btn btn-primary" onClick={handleAdd} disabled={outOfStock}>
            Add to cart
          </button>
        </div>
        {message && (
          <p className={`card-message ${message.type === "error" ? "is-error" : "is-ok"}`}
            role="status" aria-live="polite">
            {message.text}
          </p>
        )}
      </div>
    </article>
  );
}
