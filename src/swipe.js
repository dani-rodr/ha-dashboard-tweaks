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

// Things that use an upward drag themselves
const LIFTED = [
  "[role=slider]",
  "ha-control-slider",
  "ha-control-circular-slider",
  "ha-map",
  "webrtc-camera",
  ".navbar-popup",
  ".navbar-popup-backdrop",
].join(",");

const inView = (event) => {
  const path = event.composedPath();
  return path
    .slice(0, path.findIndex((node) => node.localName === "hui-view"))
    .filter((node) => node instanceof Element);
};

// A rounding difference of a pixel is not something to scroll
const scrollsSideways = (node) =>
  node.scrollWidth > node.clientWidth + 1 &&
  /auto|scroll/.test(getComputedStyle(node).overflowX);

const usesSidewaysDrag = (event) =>
  inView(event).some((node) => node.matches(DRAGGED) || scrollsSideways(node));

const scrollsFurther = (node) =>
  node.scrollTop + node.clientHeight < node.scrollHeight - 1 &&
  /auto|scroll/.test(getComputedStyle(node).overflowY);

const usesUpwardDrag = (event) =>
  inView(event).some((node) => node.matches(LIFTED) || scrollsFurther(node));

const isOnDock = (event) => inView(event).some((node) => node.localName === "navbar-card");

const isPageAtEnd = () =>
  window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;

// Pixels a finger moves before its direction is clear
const START = 8;
// Pixels per millisecond that make a swipe a flick
const FLICK = 0.4;
// Milliseconds the page has to rest at its end, so scrolling down to it isn't a swipe up
const REST = 500;

const active = new Set();

/**
 * Calls `listen` when a finger lands on a dashboard. It returns what to do with a swipe, as
 * `{ amount, left, right, up }`, or null to leave this one alone. `amount` is in percent of the
 * screen's width, or of its height for `up`, which only works at the end of the page and on a navbar-card.
 */
export function onSwipe(listen) {
  active.add(listen);
  if (active.size > 1) return;

  let stop = null;
  let lastScroll = -REST;

  const onStart = (start) => {
    stop?.();
    if (start.touches.length !== 1) return;
    const dashboard = dashboardOf(start);
    if (!dashboard) return;
    const swipes = [...active].map((each) => each(dashboard)).filter(Boolean);
    const canSlide = swipes.some(({ left, right }) => left || right) && !usesSidewaysDrag(start);
    const canLift =
      swipes.some(({ up }) => up) &&
      (isOnDock(start) || (isPageAtEnd() && start.timeStamp - lastScroll > REST)) &&
      !usesUpwardDrag(start);
    if (!canSlide && !canLift) return;

    const { clientX, clientY } = start.touches[0];
    const listeners = new AbortController();
    stop = () => listeners.abort();
    let direction = null;

    const onMove = (event) => {
      if (event.touches.length !== 1) return stop();
      const x = event.touches[0].clientX - clientX;
      const y = event.touches[0].clientY - clientY;
      if (!direction) {
        if (Math.hypot(x, y) < START) return;
        // Thumbs move in an arc, so a swipe may start a little steep
        direction = Math.abs(x) >= Math.abs(y) * 0.8 ? "sideways" : "up";
        if (direction === "sideways" ? !canSlide : !canLift || y > 0) return stop();
      }
      // Without this the browser takes the swipe for itself
      if (event.cancelable) event.preventDefault();
    };

    const onEnd = (event) => {
      stop();
      if (!direction) return;
      const x = event.changedTouches[0].clientX - clientX;
      const y = event.changedTouches[0].clientY - clientY;
      const isFlick = Math.abs(x) / (event.timeStamp - start.timeStamp) > FLICK;
      for (const { amount, left, right, up } of swipes) {
        const share = Number(amount) / 100;
        if (direction === "up") {
          if (-y >= window.innerHeight * share) up?.();
        } else if (Math.abs(x) >= (window.innerWidth * share) / (isFlick ? 2 : 1)) {
          (x < 0 ? left : right)?.();
        }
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
  window.addEventListener("scroll", (event) => (lastScroll = event.timeStamp), { passive: true });
  // The browser only waits for preventDefault() if it knew before the touch that it may come
  window.addEventListener("touchmove", () => {}, { capture: true, passive: false });
}
