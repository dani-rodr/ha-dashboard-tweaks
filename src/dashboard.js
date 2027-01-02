const inPath = (event, tag) =>
  event.composedPath().find((node) => node.localName === tag);

/** The dashboard, its element and the app shell an event happened in, or null outside a dashboard view. */
export function dashboardOf(event) {
  if (!inPath(event, "hui-view")) return null;
  const root = inPath(event, "hui-root");
  const main = inPath(event, "home-assistant-main");
  const config = root?.lovelace?.config;
  return config && main ? { config, main, root } : null;
}

/** The dashboard on screen, or null on any other page. */
export function openDashboard() {
  const root = document
    .querySelector("home-assistant")
    ?.shadowRoot?.querySelector("home-assistant-main")
    ?.shadowRoot?.querySelector("ha-panel-lovelace")
    ?.shadowRoot?.querySelector("hui-root");
  const { config, editMode } = root?.lovelace ?? {};
  return config && root.hass
    ? { config, editMode: Boolean(editMode), hass: root.hass, root }
    : null;
}

/** A tweak's settings, or null when the dashboard doesn't list it. */
export function settingsOf(config, name) {
  const tweaks = config.dashboard_tweaks;
  if (!tweaks || !(name in tweaks) || tweaks[name] === false) return null;
  return tweaks[name] ?? {};
}

const viewIndex = ({ views = [] }, key) => {
  const byPath = views.findIndex((view) => view.path === String(key));
  return byPath >= 0 ? byPath : Number(key);
};

/** The number of the open view, counted from 0. */
export const openViewIndex = (config, pathname = window.location.pathname) =>
  viewIndex(config, decodeURIComponent(pathname.split("/")[2] ?? "") || "0");

/** Whether the open view is `view`: its path, or its number counted from 0. */
export const isOpenView = (config, view) => openViewIndex(config) === viewIndex(config, view);
