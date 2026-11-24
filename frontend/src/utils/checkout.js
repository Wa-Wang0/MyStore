/**
 * Checkout form rules. These mirror the server (store/serializers.py) so the
 * customer gets instant feedback, but the SERVER is the real gatekeeper.
 */
export const PAYMENT_METHODS = ["Cash on Delivery", "E-Wallet", "Bank Transfer"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS = /^[0-9+()\-.\s]+$/;

/**
 * One idempotency key per checkout attempt. If the response is lost and the
 * customer submits again, Django returns the order that already exists instead
 * of creating a duplicate and deducting stock twice.
 */
export function newCheckoutReference() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    /* fall through to the manual UUID below */
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

export function validateCheckout(values) {
  const errors = {};
  const phone = values.contact_number.trim();
  const digits = (phone.match(/\d/g) ?? []).length;

  if (!values.customer_name.trim()) errors.customer_name = "Please enter your name.";

  if (!values.email.trim()) errors.email = "Please enter your email address.";
  else if (!EMAIL.test(values.email.trim())) errors.email = "Enter a valid email address.";

  if (!phone) errors.contact_number = "Please enter your contact number.";
  else if (!PHONE_CHARS.test(phone) || digits < 7 || digits > 15)
    errors.contact_number = "Enter a valid contact number, e.g. 0917 123 4567 or +63 917 123 4567.";

  if (!values.delivery_address.trim()) errors.delivery_address = "Please enter your delivery address.";

  if (!PAYMENT_METHODS.includes(values.payment_method)) errors.payment_method = "Choose a payment method.";

  return errors;
}
