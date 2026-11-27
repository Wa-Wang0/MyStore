/** Placeholder blocks shown while data loads, so screens keep their shape. */
export function CardSkeleton() {
  return (
    <div className="card skeleton-card" aria-hidden="true">
      <div className="skeleton skeleton-media" />
      <div className="card-body">
        <div className="skeleton skeleton-line w-30" />
        <div className="skeleton skeleton-line w-80" />
        <div className="skeleton skeleton-line w-50" />
        <div className="skeleton skeleton-button" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }) {
  return (
    <div className="product-grid" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => <CardSkeleton key={i} />)}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="detail-skeleton" aria-busy="true" aria-label="Loading product">
      <div className="skeleton skeleton-detail-media" />
      <div>
        <div className="skeleton skeleton-line w-30" />
        <div className="skeleton skeleton-line w-80" />
        <div className="skeleton skeleton-line w-50" />
        <div className="skeleton skeleton-line w-80" />
        <div className="skeleton skeleton-line w-50" />
        <div className="skeleton skeleton-button" />
      </div>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div className="cart-lines" aria-busy="true" aria-label="Loading cart">
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="cart-line">
          <div className="skeleton cart-image" />
          <div>
            <div className="skeleton skeleton-line w-50" />
            <div className="skeleton skeleton-line w-30" />
          </div>
        </div>
      ))}
    </div>
  );
}
