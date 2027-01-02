import { dashboardOf } from "./dashboard.js";

// Things that use a sideways drag themselves
const DRAGGED = [
  "input[type=range]",
  "[role=slider]",
  "ha-slider",
  "ha-control-slider",
  "ha-control-circular-slider",
  "mushroom-slider",
  "ha-map",
  "apexcharts-card",
  "ha-chart-base",
  "webrtc-camera",
  ".navbar-popup",
  ".navbar-popup-backdrop",
].join(",");

function usesSidewaysDrag(event) {
  for (const node of event.composedPath()) {
    if (node.localName === "hui-view") return false;
    if (!(node instanceof Element)) continue;
    if (node.matches(DRAGGED)) return true;
    // A rounding difference of a pixel is not something to scroll
    if (
      node.scrollWidth > node.clientWidth + 1 &&
      /auto|scroll/.test(getComputedStyle(node).overflowX)
    ) {
      return true;
    }
  }
  return false;
}

// Pixels a finger moves before its direction is clear
const START = 8;
// Pixels per millisecond that make a swipe a flick
const FLICK = 0.4;

const active = new Set();

/**
 * Calls `listen` when a finger lands on a dashboard. It returns what to do with a swipe, as
 * `{ amount, left, right }`, or null to leave this one alone.
 */
export function onSwipe(listen) {
  active.add(listen);
  if (active.size > 1) return;

  let stop = null;

  const onStart = (start) => {
    stop?.();
    if (start.touches.length !== 1) return;
    const dashboard = dashboardOf(start);
    if (!dashboard) return;
    const swipes = [...active].map((each) => each(dashboard)).filter(Boolean);
    if (!swipes.length || usesSidewaysDrag(start)) return;

    const { clientX, clientY } = start.touches[0];
    const listeners = new AbortController();
    stop = () => listeners.abort();
    let sideways = false;

    const onMove = (event) => {
      if (event.touches.length !== 1) return stop();
      const x = event.touches[0].clientX - clientX;
      const y = event.touches[0].clientY - clientY;
      if (!sideways) {
        if (Math.hypot(x, y) < START) return;
        // Thumbs move in an arc, so a swipe may start a little steep
        if (Math.abs(x) < Math.abs(y) * 0.8) return stop();
        sideways = true;
      }
      // Without this the browser takes the swipe for itself
      if (event.cancelable) event.preventDefault();
    };

    const onEnd = (event) => {
      stop();
      if (!sideways) return;
      const x = event.changedTouches[0].clientX - clientX;
      const isFlick = Math.abs(x) / (event.timeStamp - start.timeStamp) > FLICK;
      for (const { amount, left, right } of swipes) {
        const distance = (window.innerWidth * Number(amount)) / 100;
        if (Math.abs(x) >= (isFlick ? distance / 2 : distance)) (x < 0 ? left : right)?.();
      }
    };

    // On the element itself: when a card redraws during a swipe, its old element still gets these
    const target = start.composedPath()[0];
    const options = { signal: listeners.signal, capture: true };
    target.addEventListener("touchmove", onMove, { ...options, passive: false });
    target.addEventListener("touchend", onEnd, options);
    target.addEventListener("touchcancel", stop, options);
  };

  window.addEventListener("touchstart", onStart, { capture: true, passive: true });
  // The browser only waits for preventDefault() if it knew before the touch that it may come
  window.addEventListener("touchmove", () => {}, { capture: true, passive: false });
}
