import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAsync } from "../../api/useAsync.js";
import { useCart } from "../../components/CartProvider.jsx";
import { EmptyState, ErrorBox, Loading } from "../../components/Feedback.jsx";
import Toast from "../../components/Toast.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";
import {
  PAYMENT_METHODS, checkoutReferenceFor, cleanPhoneInput, clearCheckoutReference, validateCheckout,
} from "../../utils/checkout.js";
import { saveLastOrder } from "../../utils/lastOrder.js";
import { formatPHP } from "../../utils/money.js";

const EMPTY_FORM = {
  customer_name: "", email: "", contact_number: "", delivery_address: "", payment_method: "", notes: "",
};

/** Turn one server "problem" into a sentence the customer can read. */
function problemText(problem, nameOf) {
  const name = problem.name || nameOf(problem.product_id);
  switch (problem.kind) {
    case "price_changed":
      return `${name}: the price changed from ${formatPHP(problem.old_price_cents)} to ${formatPHP(problem.new_price_cents)}.`;
    case "unavailable":
      return `${name} is no longer available.`;
    case "out_of_stock":
      return `${name} is now out of stock.`;
    case "exceeds_stock":
      return `${name}: only ${problem.stock} left in stock.`;
    default:
      return `${name} changed.`;
  }
}

function TextField({ id, label, error, multiline = false, ...props }) {
  const Control = multiline ? "textarea" : "input";
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <Control id={id} aria-invalid={error ? "true" : "false"} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

export default function Checkout() {
  useDocumentTitle("Checkout");
  const { items, clearCart } = useCart();
  const navigate = useNavigate();
  const itemsKey = JSON.stringify(items);

  // The order summary always comes from the server (real prices and stock).
  const check = useAsync(() => (items.length ? api.validateCart(items) : Promise.resolve(null)), [itemsKey]);
  const [reviewCart, setReviewCart] = useState(null); // fresh cart returned when the server says "something changed"
  const [problems, setProblems] = useState([]);
  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  // Stable and persisted: a reload after a lost response reuses the same key.
  const [checkoutReference] = useState(() => checkoutReferenceFor(itemsKey));
  const submitting = useRef(false); // blocks a second submit even before React re-renders

  if (items.length === 0) {
    return (
      <EmptyState title="Your cart is empty">
        <p>Add something to your cart before checking out.</p>
        <Link to="/products" className="btn btn-primary">Browse products</Link>
      </EmptyState>
    );
  }
  if (check.loading && !check.data) return <Loading label="Preparing your order..." />;
  if (check.error) return <ErrorBox error={check.error} onRetry={check.reload} />;

  const cart = reviewCart ?? check.data;
  if (!cart) return null;
  const nameOf = (id) => cart.lines.find((l) => l.product_id === id)?.name ?? "An item";

  function setField(name, value) {
    setValues((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current || !cart.can_checkout) return;

    const clientErrors = validateCheckout(values);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setFormError("Please fix the highlighted fields.");
      const first = Object.keys(clientErrors)[0];
      document.getElementById(first === "payment_method" ? "pay-0" : first)?.focus();
      return;
    }

    submitting.current = true;
    setSaving(true);
    setFormError("");
    setProblems([]);
    try {
      const order = await api.placeOrder({
        client_reference: checkoutReference,
        customer_name: values.customer_name.trim(),
        email: values.email.trim(),
        contact_number: values.contact_number.trim(),
        delivery_address: values.delivery_address.trim(),
        payment_method: values.payment_method,
        notes: values.notes.trim(),
        // unit_price_cents is the price the customer SAW; the server only uses it to spot changes.
        items: cart.lines.map((l) => ({
          product_id: l.product_id, quantity: l.quantity, unit_price_cents: l.unit_price_cents,
        })),
      });
      // Only reached when the order was really saved.
      saveLastOrder(order);
      clearCheckoutReference(); // the next cart must become a new order
      navigate("/order-confirmation", { replace: true, state: { order } });
      clearCart();
    } catch (error) {
      if (error.status === 409 && error.data?.code === "cart_changed") {
        setProblems(error.data.problems.map((p) => problemText(p, nameOf)));
        setReviewCart(error.data.cart); // show the updated order; the customer must submit again
        setFormError("");
      } else if (error.status === 429) {
        setFormError("Too many checkout attempts. Please wait a moment and try again.");
      } else if (error.status === 400 && error.data && typeof error.data === "object") {
        const fieldErrors = {};
        for (const [key, value] of Object.entries(error.data)) {
          fieldErrors[key] = Array.isArray(value) ? value[0] : String(value);
        }
        setErrors(fieldErrors);
        setFormError(fieldErrors.items || "Please fix the highlighted fields.");
      } else {
        // Cart is untouched, so the customer can simply try again.
        setFormError(`We could not save your order. Your cart has not changed. ${error.message}`);
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  const label = saving ? "Placing order..." : reviewCart ? "Place order at updated prices" : "Place order";

  return (
    <section aria-labelledby="checkout-title">
      <h1 id="checkout-title">Checkout</h1>
      <p className="breadcrumb"><Link to="/cart">&larr; Back to cart</Link></p>

      <Toast open={problems.length > 0} title="Price or availability changed"
        onClose={() => setProblems([])}>
        <ul>{problems.map((text, i) => <li key={i}>{text}</li>)}</ul>
        <p>Your total was updated below. Review it, then place the order again.</p>
      </Toast>

      <div className="checkout-grid">
        <section className="panel summary" aria-labelledby="summary-title">
          <h2 id="summary-title">Order summary</h2>
          <ul className="summary-lines">
            {cart.lines.map((line) => (
              <li key={line.product_id} className="summary-line">
                <div>
                  <p className="summary-name">{line.name}</p>
                  {line.issue ? (
                    <p className="field-error">Cannot be ordered right now.</p>
                  ) : (
                    <p className="summary-detail">
                      {line.quantity} &times; {formatPHP(line.unit_price_cents)}
                    </p>
                  )}
                </div>
                {!line.issue && <p className="summary-total">{formatPHP(line.line_total_cents)}</p>}
              </li>
            ))}
          </ul>
          <dl className="totals totals-flat">
            <div className="totals-grand"><dt>Total</dt><dd>{formatPHP(cart.total_cents)}</dd></div>
          </dl>
          {!cart.can_checkout && (
            <p className="field-error">
              Some items cannot be ordered. <Link to="/cart">Go back to your cart</Link> to fix them.
            </p>
          )}
        </section>

        <form className="panel" onSubmit={handleSubmit} noValidate aria-labelledby="details-title">
          <h2 id="details-title">Your details</h2>
          <TextField id="customer_name" label="Full name" type="text" autoComplete="name" value={values.customer_name}
            onChange={(e) => setField("customer_name", e.target.value)} error={errors.customer_name} />
          <TextField id="email" label="Email address" type="email" autoComplete="email" inputMode="email"
            placeholder="you@gmail.com" value={values.email}
            onChange={(e) => setField("email", e.target.value)} error={errors.email} />
          <TextField id="contact_number" label="Contact number" type="tel" autoComplete="tel"
            inputMode="tel" placeholder="0917 123 4567" maxLength={20}
            value={values.contact_number}
            onChange={(e) => setField("contact_number", cleanPhoneInput(e.target.value))}
            error={errors.contact_number} />
          <TextField id="delivery_address" label="Delivery address" type="text" autoComplete="street-address" value={values.delivery_address}
            onChange={(e) => setField("delivery_address", e.target.value)} error={errors.delivery_address} />

          <fieldset className="field radios">
            <legend className="label">Payment method</legend>
            {PAYMENT_METHODS.map((method, i) => (
              <label key={method} className="radio">
                <input type="radio" id={`pay-${i}`} name="payment_method" value={method}
                  checked={values.payment_method === method} onChange={() => setField("payment_method", method)} />
                {method}
              </label>
            ))}
            <p className="hint">Selection only. No payment is collected on this demo site.</p>
            {errors.payment_method && <p className="field-error" role="alert">{errors.payment_method}</p>}
          </fieldset>

          <TextField id="notes" label="Order notes (optional)" multiline rows={3} value={values.notes}
            onChange={(e) => setField("notes", e.target.value)} error={errors.notes} />

          {formError && <p className="banner banner-error" role="alert">{formError}</p>}

          <button type="submit" className="btn btn-primary btn-large btn-block" disabled={saving || !cart.can_checkout}>
            {label}
          </button>
        </form>
      </div>
    </section>
  );
}
