/** Pure helpers for the quantity field (easy to test). */
export const QUANTITY_MAX_LENGTH = 6;

/**
 * Keep digits only. `text` is the digits found; `rejected` is true when the raw
 * input contained anything else (letters, dots, minus/plus, "e", symbols) or was
 * too long. The quantity field ignores the whole change when `rejected` is true.
 */
export function cleanQuantityText(raw) {
  const input = String(raw);
  const text = input.replace(/\D/g, "").slice(0, QUANTITY_MAX_LENGTH);
  return { text, rejected: text.length !== input.length };
}

/** Returns an error message, or "" when the text is a whole number in 1..max. */
export function quantityProblem(text, max) {
  if (!/^\d+$/.test(text)) return "Enter a whole number.";
  const n = Number(text);
  if (n < 1) return "Quantity must be at least 1.";
  if (n > max) return `Only ${max} available.`;
  return "";
}
