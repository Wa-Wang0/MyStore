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

export const CHECKOUT_REFERENCE_KEY = "cubestore_checkout_reference_v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage blocked (private mode, etc.)
  }
}

/**
 * The idempotency key for this cart, kept in localStorage so a lost response
 * followed by a page reload still replays the SAME key instead of creating a
 * second order. The key is scoped to the cart contents: editing the cart (or a
 * completed order clearing the key) starts a fresh checkout.
 */
export function checkoutReferenceFor(cartKey, storage = getStorage()) {
  try {
    const saved = JSON.parse(storage?.getItem(CHECKOUT_REFERENCE_KEY) ?? "null");
    if (saved?.cartKey === cartKey && UUID.test(saved.reference)) return saved.reference;
  } catch {
    /* unreadable value: fall through and start a fresh checkout */
  }
  const reference = newCheckoutReference();
  try {
    storage?.setItem(CHECKOUT_REFERENCE_KEY, JSON.stringify({ cartKey, reference }));
  } catch {
    /* ignore: the key still works for this page load */
  }
  return reference;
}

/** Forget the key once an order is saved, so the next cart starts a new order. */
export function clearCheckoutReference(storage = getStorage()) {
  try {
    storage?.removeItem(CHECKOUT_REFERENCE_KEY);
  } catch {
    /* ignore */
  }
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
