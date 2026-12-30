import { dashboardOf, isOpenView, settingsOf } from "../dashboard.js";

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
    if (
      node.scrollWidth > node.clientWidth &&
      /auto|scroll/.test(getComputedStyle(node).overflowX)
    ) {
      return true;
    }
  }
  return false;
}

/** The sidebar is already on screen, so there is nothing to open. */
const isSidebarShown = ({ narrow, hass }) =>
  !narrow && hass?.dockedSidebar !== "always_hidden" && !hass?.kioskMode;

/** Swiping right on one view opens Home Assistant's sidebar. */
export function swipeSidebar(name) {
  let swipe = null;

  const onStart = (event) => {
    swipe = null;
    if (event.touches.length !== 1) return;

    const dashboard = dashboardOf(event);
    const settings = dashboard && settingsOf(dashboard.config, name);
    if (!settings || !isOpenView(dashboard.config, settings.view ?? 0)) return;
    if (isSidebarShown(dashboard.main) || usesSidewaysDrag(event)) return;

    const { clientX, clientY } = event.touches[0];
    const share = Number(settings.swipe_amount ?? 15) / 100;
    swipe = { main: dashboard.main, clientX, clientY, distance: window.innerWidth * share };
  };

  const onEnd = (event) => {
    if (!swipe) return;
    const { main, clientX, clientY, distance } = swipe;
    swipe = null;

    const touch = event.changedTouches[0];
    const right = touch.clientX - clientX;
    if (right < distance || right <= Math.abs(touch.clientY - clientY)) return;

    main.dispatchEvent(new CustomEvent("hass-toggle-menu", { detail: { open: true } }));
  };

  const options = { capture: true, passive: true };
  window.addEventListener("touchstart", onStart, options);
  window.addEventListener("touchend", onEnd, options);
  window.addEventListener("touchcancel", () => (swipe = null), options);
}
