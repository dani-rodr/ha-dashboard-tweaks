// package.json
var version = "1.0.0";

// src/dashboard.js
var inPath = (event, tag) => event.composedPath().find((node) => node.localName === tag);
function dashboardOf(event) {
  if (!inPath(event, "hui-view")) return null;
  const root = inPath(event, "hui-root");
  const main = inPath(event, "home-assistant-main");
  const config = root?.lovelace?.config;
  return config && main ? { config, main } : null;
}
function settingsOf(config, name) {
  const tweaks2 = config.dashboard_tweaks;
  if (!tweaks2 || !(name in tweaks2) || tweaks2[name] === false) return null;
  return tweaks2[name] ?? {};
}
function isOpenView(config, view, pathname = window.location.pathname) {
  const open = decodeURIComponent(pathname.split("/")[2] ?? "") || "0";
  const views = config.views ?? [];
  const indexOf = (key) => {
    const byPath = views.findIndex((v) => v.path === String(key));
    return byPath >= 0 ? byPath : Number(key);
  };
  return indexOf(open) === indexOf(view);
}

// src/tweaks/swipe-sidebar.js
var DRAGGED = [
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
  ".navbar-popup-backdrop"
].join(",");
function usesSidewaysDrag(event) {
  for (const node of event.composedPath()) {
    if (node.localName === "hui-view") return false;
    if (!(node instanceof Element)) continue;
    if (node.matches(DRAGGED)) return true;
    if (node.scrollWidth > node.clientWidth && /auto|scroll/.test(getComputedStyle(node).overflowX)) {
      return true;
    }
  }
  return false;
}
var isSidebarShown = ({ narrow, hass }) => !narrow && hass?.dockedSidebar !== "always_hidden" && !hass?.kioskMode;
function swipeSidebar(name) {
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
  window.addEventListener("touchcancel", () => swipe = null, options);
}

// src/main.js
var tweaks = { swipe_sidebar: swipeSidebar };
for (const [name, start] of Object.entries(tweaks)) {
  try {
    start(name);
  } catch (error) {
    console.error(`dashboard-tweaks: ${name} failed to start`, error);
  }
}
console.info(`dashboard-tweaks ${version}`);
