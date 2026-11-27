/**
 * Fly-to-cart animation.
 *
 * A copy of the product image lifts off from where the product sits on screen
 * and arcs into the Cart link in the header. The cart itself updates instantly
 * (the animation is pure decoration); only the flight is queued.
 *
 * Every animation goes through one module-wide queue and plays one at a time,
 * in the order products were added, so rapid clicks can never overlap. Queue
 * order also mirrors cart order, because the cart appends new products in click
 * order too.
 */

const BASE_DURATION = 1100;
const MIN_DURATION = 650;
const TARGET_SELECTOR = "[data-fly-cart-target]";

const queue = [];
let draining = false;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Find the Cart link. The data attribute is preferred; the href is a fallback. */
function findCartTarget() {
  return document.querySelector(TARGET_SELECTOR) || document.querySelector('a[href="/cart"]');
}

/** Flash the cart link so the arrival is easy to notice. */
function pulse(target) {
  if (!target) return;
  target.classList.remove("is-bumping");
  void target.offsetWidth; // restart the animation on back-to-back adds
  target.classList.add("is-bumping");
  window.setTimeout(() => target.classList.remove("is-bumping"), 460);
}

function play({ rect, imageSrc, reduced }) {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve();
      return;
    }
    const target = findCartTarget();
    if (!target) {
      resolve();
      return;
    }

    const dst = target.getBoundingClientRect();
    // The header is sticky everywhere, but the target can still be scrolled
    // off screen in rare cases. Aim at the nearest visible point instead of
    // flying somewhere the customer cannot see.
    const endX = clamp(dst.left + dst.width / 2, 24, window.innerWidth - 24);
    const endY = clamp(dst.top + dst.height / 2, 24, window.innerHeight - 24);
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    const dx = endX - startX;
    const dy = endY - startY;

    // A div with a background image is more reliable than an <img> copy: it
    // is always visible while the image loads and cannot show a broken icon.
    const ghost = document.createElement("div");
    ghost.className = "fly-ghost";
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.backgroundImage = `url("${imageSrc || "/images/placeholder.svg"}")`;

    // Without WAAPI (very old browsers) there is no flight, but the badge
    // still pulses so the add is acknowledged.
    if (typeof ghost.animate !== "function") {
      pulse(target);
      resolve();
      return;
    }

    document.body.appendChild(ghost);

    // Bend the flight into an arc above the straight line, scaled to distance.
    // With reduced motion the flight is a short, straight fade instead.
    const lift = reduced ? 0 : Math.min(140, Math.abs(dx) * 0.15 + 70);
    const midX = dx * 0.55;
    const midY = reduced ? dy * 0.5 : dy * 0.45 - lift;
    // Flights speed up a little when a queue has built up, so a burst of
    // clicks never feels stuck behind a long line of animations.
    const duration = reduced ? 220 : clamp(BASE_DURATION - queue.length * 60, MIN_DURATION, BASE_DURATION);
    const spin = reduced ? 0 : 10;

    const animation = ghost.animate(
      [
        { transform: "translate3d(0, 0, 0) scale(1) rotate(0deg)", opacity: 1, offset: 0 },
        { transform: `translate3d(${midX}px, ${midY}px, 0) scale(0.62) rotate(${spin / 2}deg)`, opacity: 0.95, offset: 0.55 },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.14) rotate(${spin}deg)`, opacity: 0.2, offset: 1 },
      ],
      { duration, easing: "cubic-bezier(0.22, 0.68, 0.32, 1)", fill: "forwards" }
    );

    const finish = () => {
      ghost.remove();
      resolve();
    };
    animation.onfinish = () => {
      pulse(target);
      finish();
    };
    animation.oncancel = finish;
  });
}

async function drain() {
  if (draining) return;
  draining = true;
  while (queue.length > 0) {
    const job = queue.shift();
    try {
      await play(job);
    } catch {
      // never let one bad flight stall everything behind it
    }
  }
  draining = false;
}

/** A small square around the click/tap point, used when there is no image box. */
function rectFromPoint(point) {
  if (!point) return null;
  const size = 56;
  return {
    left: point.x - size / 2,
    top: point.y - size / 2,
    width: size,
    height: size,
  };
}

/**
 * Queue one flight for a product that was just added to the cart.
 *
 * The flight always plays, even when the OS "reduce motion" setting is on
 * (it becomes a short straight fade). If the image box is unavailable for
 * any reason, the click point is used instead, so the animation is never
 * silently skipped.
 *
 * @param {{ source?: Element, rect?: DOMRect, point?: {x: number, y: number}, imageSrc?: string }} options
 *   `source` is the product image element; its bounding box is captured
 *   synchronously here (at click time), so the flight starts where the
 *   customer actually clicked even if the page scrolls while earlier
 *   animations are still playing.
 */
export function flyToCart({ source, rect, point, imageSrc } = {}) {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const measured = rect ?? source?.getBoundingClientRect?.();
  const box = measured && measured.width >= 4 && measured.height >= 4
    ? measured
    : rectFromPoint(point);
  if (!box) return;

  queue.push({ rect: box, imageSrc, reduced: prefersReducedMotion() });
  drain();
}
