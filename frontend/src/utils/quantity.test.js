import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanQuantityText, quantityProblem } from "./quantity.js";

test("letters, dots and symbols are stripped", () => {
  assert.deepEqual(cleanQuantityText("12"), { text: "12", rejected: false });
  assert.deepEqual(cleanQuantityText("1.5"), { text: "15", rejected: true });
  assert.deepEqual(cleanQuantityText("abc"), { text: "", rejected: true });
  assert.deepEqual(cleanQuantityText("[]p[;]ash"), { text: "", rejected: true });
  assert.deepEqual(cleanQuantityText("-3"), { text: "3", rejected: true });
  assert.deepEqual(cleanQuantityText("1e3"), { text: "13", rejected: true });
  assert.deepEqual(cleanQuantityText("+2"), { text: "2", rejected: true });
});

test("very long input is cut off", () => {
  assert.equal(cleanQuantityText("123456789").text, "123456");
});

test("quantityProblem enforces whole numbers from 1 to max", () => {
  assert.equal(quantityProblem("3", 5), "");
  assert.equal(quantityProblem("5", 5), "");
  assert.match(quantityProblem("6", 5), /Only 5/);
  assert.match(quantityProblem("0", 5), /at least 1/);
  assert.match(quantityProblem("", 5), /whole number/);
  assert.match(quantityProblem("1.5", 5), /whole number/);
});
