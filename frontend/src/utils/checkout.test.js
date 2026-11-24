import { test } from "node:test";
import assert from "node:assert/strict";
import { newCheckoutReference, validateCheckout } from "./checkout.js";

const valid = {
  customer_name: "Ana Reyes", email: "ana@example.com", contact_number: "0917 123 4567",
  delivery_address: "12 Mabini St", payment_method: "E-Wallet", notes: "",
};

test("a complete form has no errors (notes are optional)", () => {
  assert.deepEqual(validateCheckout(valid), {});
});

test("blank and whitespace-only values are rejected", () => {
  for (const field of ["customer_name", "email", "contact_number", "delivery_address"]) {
    assert.ok(validateCheckout({ ...valid, [field]: "" })[field], `${field} empty`);
    assert.ok(validateCheckout({ ...valid, [field]: "   " })[field], `${field} spaces`);
  }
});

test("email format", () => {
  for (const bad of ["abc", "a@b", "a b@c.com", "@x.com"]) assert.ok(validateCheckout({ ...valid, email: bad }).email, bad);
  assert.equal(validateCheckout({ ...valid, email: "  ana@example.com " }).email, undefined);
});

test("phone: common formats pass, junk fails", () => {
  for (const good of ["0917 123 4567", "+63 917 123 4567", "(032) 123-4567", "09171234567"])
    assert.equal(validateCheckout({ ...valid, contact_number: good }).contact_number, undefined, good);
  for (const bad of ["abc", "12345", "0917-ABC-1234"])
    assert.ok(validateCheckout({ ...valid, contact_number: bad }).contact_number, bad);
});

test("payment method must be one of the three", () => {
  assert.ok(validateCheckout({ ...valid, payment_method: "" }).payment_method);
  assert.ok(validateCheckout({ ...valid, payment_method: "Bitcoin" }).payment_method);
});

test("checkout reference is a unique RFC 4122 UUID", () => {
  const first = newCheckoutReference();
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.notEqual(first, newCheckoutReference());
});
