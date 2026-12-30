// package.json
var version = "1.3.0";

// src/dashboard.js
var inPath = (event, tag) => event.composedPath().find((node) => node.localName === tag);
function dashboardOf(event) {
  if (!inPath(event, "hui-view")) return null;
  const root = inPath(event, "hui-root");
  const main = inPath(event, "home-assistant-main");
  const config = root?.lovelace?.config;
  return config && main ? { config, main } : null;
}
function openDashboard() {
  const root = document.querySelector("home-assistant")?.shadowRoot?.querySelector("home-assistant-main")?.shadowRoot?.querySelector("ha-panel-lovelace")?.shadowRoot?.querySelector("hui-root");
  const { config, editMode } = root?.lovelace ?? {};
  return config && root.hass ? { config, editMode: Boolean(editMode), hass: root.hass } : null;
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

// src/tweaks/edit-header.js
function editHeader(name) {
  let editing = false;
  setInterval(() => {
    const dashboard = openDashboard();
    const settings = dashboard && settingsOf(dashboard.config, name);
    if (!settings?.entity || dashboard.editMode === editing) return;
    editing = dashboard.editMode;
    dashboard.hass.callService("input_boolean", editing ? "turn_off" : "turn_on", {
      entity_id: settings.entity
    });
  }, 500);
}

// src/tweaks/open-device.js
function deviceOf(hass, entity) {
  const device = hass.entities?.[entity]?.device_id;
  if (device) return device;
  const members = hass.states[entity]?.attributes.entity_id;
  if (!Array.isArray(members)) return void 0;
  return members.map((member) => hass.entities?.[member]?.device_id).find(Boolean);
}
function openDevice(name) {
  window.addEventListener("ll-custom", (event) => {
    const entity = event.detail?.[name];
    const app = document.querySelector("home-assistant");
    if (!entity || !app?.hass) return;
    const device = deviceOf(app.hass, entity);
    const tap_action = device ? { action: "navigate", navigation_path: `/config/devices/device/${device}` } : { action: "more-info" };
    app.dispatchEvent(
      new CustomEvent("hass-action", { detail: { config: { entity, tap_action }, action: "tap" } })
    );
  });
}

// src/tweaks/poster.js
var CATALOG = "https://v3-cinemeta.strem.io/catalog";
var posters = /* @__PURE__ */ new Map();
var sheets = /* @__PURE__ */ new WeakMap();
var plain = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
async function findPoster(title, types) {
  for (const type of types) {
    const response = await fetch(`${CATALOG}/${type}/top/search=${encodeURIComponent(title)}.json`);
    if (!response.ok) throw new Error(`${type} search answered ${response.status}`);
    const { metas = [] } = await response.json();
    const match = metas.find(({ name, poster: poster2 }) => poster2 && plain(name ?? "") === plain(title));
    if (match) return match.poster;
  }
  return null;
}
function draw(card, poster2) {
  let sheet = sheets.get(card);
  if (!sheet) {
    if (!poster2) return;
    sheet = new CSSStyleSheet();
    sheets.set(card, sheet);
    card.shadowRoot.adoptedStyleSheets = [...card.shadowRoot.adoptedStyleSheets, sheet];
  }
  const image = poster2 && `url(${JSON.stringify(poster2)})`;
  sheet.replaceSync(
    poster2 ? `.media-player .media-player-icon-fallback { background: ${image} center / cover; color: transparent; }
         .media-player .media-player-bg { background-image: ${image} !important; }` : ""
  );
}
function update(card, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  if (!settings?.title || !card.shadowRoot) return;
  const read = (entity) => {
    const state = card._hass?.states[entity]?.state;
    return ["unknown", "unavailable"].includes(state) ? "" : state ?? "";
  };
  const title = read(settings.title);
  const types = read(settings.episode) ? ["series", "movie"] : ["movie", "series"];
  const key = `${types[0]} ${title}`;
  if (card.posterKey === key) return;
  card.posterKey = key;
  draw(card, null);
  if (!title) return;
  if (!posters.has(key)) {
    const lookup = findPoster(title, types).catch((error) => {
      console.warn(`dashboard-tweaks: no poster for "${title}"`, error);
      posters.delete(key);
      return null;
    });
    posters.set(key, lookup);
  }
  posters.get(key).then((poster2) => card.posterKey === key && draw(card, poster2));
}
function poster(name) {
  customElements.whenDefined("navbar-card").then(({ prototype }) => {
    const { updated } = prototype;
    prototype.updated = function(...args) {
      updated?.apply(this, args);
      update(this, name);
    };
  });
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
var tweaks = {
  edit_header: editHeader,
  open_device: openDevice,
  poster,
  swipe_sidebar: swipeSidebar
};
for (const [name, start] of Object.entries(tweaks)) {
  try {
    start(name);
  } catch (error) {
    console.error(`dashboard-tweaks: ${name} failed to start`, error);
  }
}
console.info(`dashboard-tweaks ${version}`);
