/** Remember the last confirmed order so the confirmation page survives a refresh. */
const KEY = "cubestore_last_order_v1";

export function saveLastOrder(order) {
  try {
    globalThis.sessionStorage?.setItem(KEY, JSON.stringify(order));
  } catch {
    /* storage unavailable: the confirmation still shows from router state */
  }
}

export function loadLastOrder() {
  try {
    return JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
