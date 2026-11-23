/**
 * Checkout form rules. These mirror the server (store/serializers.py) so the
 * customer gets instant feedback, but the SERVER is the real gatekeeper.
 */
export const PAYMENT_METHODS = ["Cash on Delivery", "E-Wallet", "Bank Transfer"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHARS = /^[0-9+()\-.\s]+$/;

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
