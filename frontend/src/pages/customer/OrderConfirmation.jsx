import { Link, useLocation } from "react-router-dom";
import { EmptyState } from "../../components/Feedback.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";
import { loadLastOrder } from "../../utils/lastOrder.js";
import { formatPHP } from "../../utils/money.js";

export default function OrderConfirmation() {
  useDocumentTitle("Order confirmation");
  const location = useLocation();
  const order = location.state?.order ?? loadLastOrder();

  if (!order) {
    return (
      <EmptyState title="No recent order to show">
        <p>Orders appear here right after you place them.</p>
        <Link to="/products" className="btn btn-primary">Browse products</Link>
      </EmptyState>
    );
  }

  const placedAt = new Date(order.created_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });

  return (
    <section aria-labelledby="confirm-title">
      <div className="banner banner-success">
        <h1 id="confirm-title">Thank you! Your order has been placed.</h1>
        <p>Save your order number: <strong className="order-number">{order.order_number}</strong></p>
        <p>Status: <span className="badge badge-pending">{order.status}</span></p>
      </div>

      <div className="checkout-grid">
        <section className="panel" aria-labelledby="details-title">
          <h2 id="details-title">Order details</h2>
          <dl className="details-list">
            <div><dt>Placed</dt><dd>{placedAt}</dd></div>
            <div><dt>Name</dt><dd>{order.customer_name}</dd></div>
            <div><dt>Email</dt><dd>{order.email}</dd></div>
            <div><dt>Contact number</dt><dd>{order.contact_number}</dd></div>
            <div><dt>Delivery address</dt><dd>{order.delivery_address}</dd></div>
            <div><dt>Payment method</dt><dd>{order.payment_method}</dd></div>
            {order.notes && <div><dt>Notes</dt><dd>{order.notes}</dd></div>}
          </dl>
        </section>

        <section className="panel summary" aria-labelledby="items-title">
          <h2 id="items-title">Items</h2>
          <ul className="summary-lines">
            {order.items.map((item, i) => (
              <li key={i} className="summary-line">
                <div>
                  <p className="summary-name">{item.product_name}</p>
                  <p className="summary-detail">{item.quantity} &times; {formatPHP(item.unit_price_cents)}</p>
                </div>
                <p className="summary-total">{formatPHP(item.line_total_cents)}</p>
              </li>
            ))}
          </ul>
          <dl className="totals totals-flat">
            <div className="totals-grand"><dt>Total</dt><dd>{formatPHP(order.total_cents)}</dd></div>
          </dl>
        </section>
      </div>

      <p><Link to="/products" className="btn btn-primary">Continue shopping</Link></p>
    </section>
  );
}
