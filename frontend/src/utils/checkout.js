/**
 * Checkout form rules. These mirror the server (store/serializers.py) so the
 * customer gets instant feedback, but the SERVER is the real gatekeeper.
 */
export const PAYMENT_METHODS = ["Cash on Delivery", "E-Wallet", "Bank Transfer"];

// Any normal email address is accepted (name@domain.tld).
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

// Common phone formatting: optional leading + and 7-15 digits after spaces,
// dashes, dots and parentheses are ignored. The server applies the same rule.
export const PHONE_MAX_LENGTH = 20;
const PHONE = /^\+?\d{7,15}$/;

export function normalizePhone(value) {
  return value.replace(/[\s\-().]/g, "");
}

/** Keeps digits and common formatting characters for the live input. */
export function cleanPhoneInput(value) {
  return value
    .replace(/[^\d+().\-\s]/g, "")
    .replace(/(?!^)\+/g, "")
    .slice(0, PHONE_MAX_LENGTH);
}

export function isValidPhone(value) {
  return PHONE.test(normalizePhone(value.trim()));
}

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

  if (!values.customer_name.trim()) errors.customer_name = "Please enter your name.";

  if (!values.email.trim()) errors.email = "Please enter your email address.";
  else if (!EMAIL.test(values.email.trim())) errors.email = "Enter a valid email address, e.g. name@gmail.com.";

  if (!phone) errors.contact_number = "Please enter your contact number.";
  else if (!isValidPhone(phone))
    errors.contact_number = "Enter a valid contact number (7–15 digits; formatting is allowed).";

  if (!values.delivery_address.trim()) errors.delivery_address = "Please enter your delivery address.";

  if (!PAYMENT_METHODS.includes(values.payment_method)) errors.payment_method = "Choose a payment method.";

  return errors;
}
