import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPhoneInput, newCheckoutReference, validateCheckout } from "./checkout.js";

const valid = {
  customer_name: "Ana Reyes", email: "ana@gmail.com", contact_number: "0917 123 4567",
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

test("email accepts any normal address, rejects malformed ones", () => {
  for (const good of ["ana@yahoo.com", "ana@outlook.com.ph", "ana.reyes+shop@example.org", "  ANA@GMAIL.COM "])
    assert.equal(validateCheckout({ ...valid, email: good }).email, undefined, good);
  for (const bad of ["abc", "a@b", "a b@c.com", "@x.com", "ana@.com", "ana@@gmail.com", "ana@gmail"])
    assert.ok(validateCheckout({ ...valid, email: bad }).email, bad);
});

test("phone: common formats with 7-15 digits are accepted, junk fails", () => {
  for (const good of ["0917 123 4567", "0917-123-4567", "09171234567", "+63 917 123 4567",
                      "+639171234567", "(032) 123-4567", "+1 415 555 0100"])
    assert.equal(validateCheckout({ ...valid, contact_number: good }).contact_number, undefined, good);
  for (const bad of ["abc", "12345", "0917-ABC-1234", "12", "123456", "+", "++63 917 123 4567"])
    assert.ok(validateCheckout({ ...valid, contact_number: bad }).contact_number, bad);
});

test("phone input keeps common formatting and caps length", () => {
  assert.equal(cleanPhoneInput("abc0917 123 4567"), "0917 123 4567");
  assert.equal(cleanPhoneInput("+63 917 123 4567"), "+63 917 123 4567");
  assert.equal(cleanPhoneInput("09+17"), "0917");
  assert.equal(cleanPhoneInput("abc"), "");
  assert.equal(cleanPhoneInput("1".repeat(30)).length, 20);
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
