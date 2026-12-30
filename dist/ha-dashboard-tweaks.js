// package.json
var version = "1.7.1";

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

// src/tweaks/colors.js
var storageKey = "dashboard-tweaks-colors";
var isHex = (value) => /^#[0-9a-f]{6}$/i.test(value);
var channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
function colorVariables(colors2) {
  return Object.entries(colors2).filter(([, value]) => isHex(value)).flatMap(([name, value]) => [
    [`--dash-${name}`, value],
    [`--rgb-dash-${name}`, channels(value).join(", ")]
  ]);
}
function builtInVariables({ active, idle, cool }) {
  const variables = [];
  if (isHex(active)) {
    const rgb = channels(active);
    const isLight = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 150;
    const accent = [
      "--primary-color",
      "--accent-color",
      "--state-active-color",
      "--mdc-theme-primary",
      "--mdc-theme-secondary",
      "--switch-checked-button-color",
      "--switch-checked-track-color",
      "--state-light-active-color",
      "--state-light-on-color",
      "--ha-color-primary-40",
      "--ha-color-primary-50",
      "--ha-color-on-primary-normal",
      "--ha-color-on-primary-quiet",
      "--ha-color-fill-primary-loud-resting",
      "--ha-color-fill-primary-loud-hover",
      "--wa-color-brand-on-normal",
      "--wa-color-brand-on-quiet",
      "--wa-color-brand-fill-loud"
    ];
    const onAccent = [
      "--text-primary-color",
      "--mdc-theme-on-primary",
      "--ha-color-on-primary-loud",
      "--wa-color-brand-on-loud"
    ];
    const tints = {
      "--ha-color-fill-primary-normal-resting": 15,
      "--wa-color-brand-fill-normal": 15,
      "--ha-color-fill-primary-normal-hover": 25,
      "--ha-color-fill-primary-normal-active": 25,
      "--ha-color-fill-primary-quiet-resting": 8,
      "--wa-color-brand-fill-quiet": 8,
      "--ha-color-fill-primary-quiet-hover": 15,
      "--ha-color-fill-primary-quiet-active": 15
    };
    variables.push(
      ...accent.map((name) => [name, active]),
      ...onAccent.map((name) => [name, isLight ? "#1c1d21" : "#ffffff"]),
      ...Object.entries(tints).map(([name, percent]) => [
        name,
        `rgba(${rgb.join(", ")}, ${percent / 100})`
      ]),
      ["--rgb-primary-color", rgb.join(", ")],
      ["--rgb-accent-color", rgb.join(", ")]
    );
  }
  if (isHex(idle)) variables.push(["--state-inactive-color", idle]);
  if (isHex(cool)) variables.push(["--state-climate-cool-color", cool]);
  return variables;
}
function colors(name) {
  const root = document.documentElement;
  const builtIn = new CSSStyleSheet();
  let applied;
  let styled = "";
  const apply = (settings) => {
    const next = JSON.stringify(settings);
    if (next === applied) return false;
    for (const [variable] of colorVariables(JSON.parse(applied ?? "{}"))) {
      root.style.removeProperty(variable);
    }
    for (const [variable, value] of colorVariables(settings)) {
      root.style.setProperty(variable, value);
    }
    applied = next;
    return true;
  };
  try {
    apply(JSON.parse(localStorage.getItem(storageKey)) ?? {});
  } catch {
  }
  setInterval(() => {
    const dashboard = openDashboard();
    const settings = dashboard && settingsOf(dashboard.config, name);
    const variables = settings ? builtInVariables(settings) : [];
    const style = `:host { ${variables.map(([key, value]) => `${key}: ${value};`).join(" ")} }`;
    if (style !== styled) {
      const app = document.querySelector("home-assistant")?.shadowRoot;
      if (!app) return;
      if (!app.adoptedStyleSheets.includes(builtIn)) app.adoptedStyleSheets.push(builtIn);
      builtIn.replaceSync(style);
      styled = style;
    }
    if (settings && apply(settings)) {
      try {
        localStorage.setItem(storageKey, applied);
      } catch {
      }
    }
  }, 250);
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

// src/media-details.js
var plain = (name) => (name ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
var same = (a, b) => plain(a) === plain(b);
async function getJson(url, params = {}) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`);
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}
var loads = (src) => new Promise((resolve) => {
  const image = new Image();
  image.onload = () => resolve(true);
  image.onerror = () => resolve(false);
  image.src = src;
});
var CINEMETA = "https://v3-cinemeta.strem.io";
async function poster({ title, subtitle }) {
  for (const type of subtitle ? ["series", "movie"] : ["movie", "series"]) {
    const search = encodeURIComponent(title);
    const { metas = [] } = await getJson(`${CINEMETA}/catalog/${type}/top/search=${search}.json`);
    const match = metas.find((meta) => meta.poster && same(meta.name, title));
    if (!match) continue;
    const number = type === "series" && await episodeNumber(match.id, subtitle);
    return { picture: match.poster, subtitle: number ? `${number} \xB7 ${subtitle}` : subtitle };
  }
  return null;
}
async function episodeNumber(series, name) {
  if (!name || /^S\d+/i.test(name)) return null;
  try {
    const { meta } = await getJson(`${CINEMETA}/meta/series/${series}.json`);
    const matches = (meta?.videos ?? []).filter((video) => same(video.name ?? video.title, name));
    const episode = matches.find((video) => video.season > 0) ?? matches[0];
    return episode ? `S${episode.season}E${episode.episode ?? episode.number}` : null;
  } catch (error) {
    console.warn(`dashboard-tweaks: no episode number for "${name}"`, error);
    return null;
  }
}
async function cover({ title, subtitle }) {
  const artist = subtitle.split(/, | & /)[0];
  if (!artist) return null;
  const quote = (text) => `"${text.replace(/["\\]/g, " ")}"`;
  const { recordings = [] } = await getJson("https://musicbrainz.org/ws/2/recording/", {
    query: `recording:${quote(title)} AND artist:${quote(artist)}`,
    fmt: "json",
    limit: 10
  });
  const releases = recordings.filter((recording) => same(recording.title, title)).flatMap((recording) => recording.releases ?? []);
  releases.sort((a, b) => subtitle.endsWith(b.title) - subtitle.endsWith(a.title));
  const albums = new Set(releases.map((release) => release["release-group"]?.id).filter(Boolean));
  for (const album of [...albums].slice(0, 4)) {
    const picture = `https://coverartarchive.org/release-group/${album}/front-500`;
    if (await loads(picture)) return { picture };
  }
  return null;
}
async function thumbnail({ title, subtitle }, { youtube_key: key }) {
  if (!key) return null;
  const { items = [] } = await getJson("https://www.googleapis.com/youtube/v3/search", {
    part: "snippet",
    type: "video",
    maxResults: 5,
    q: `${title} ${subtitle.split(" \u2022 ")[0]}`.trim(),
    key
  });
  const text = (html) => new DOMParser().parseFromString(html, "text/html").body.textContent;
  const match = items.find((item) => same(text(item.snippet.title), title));
  return match ? { picture: match.snippet.thumbnails.medium.url } : null;
}
var APPS = {
  stremio: poster,
  nuvio: poster,
  netflix: poster,
  "prime video": poster,
  jellyfin: poster,
  spotify: cover,
  "youtube music": cover,
  youtube: thumbnail,
  smarttube: thumbnail
};
var RETRY_AFTER = 5 * 60 * 1e3;
var known = /* @__PURE__ */ new Map();
function detailsOf(media, settings, onFound) {
  const lookup = APPS[media.app.toLowerCase()];
  if (!lookup || !media.title) return null;
  const key = JSON.stringify([media.app, media.title, media.subtitle]);
  let entry = known.get(key);
  if (!entry) {
    entry = { found: null, waiting: /* @__PURE__ */ new Set() };
    known.set(key, entry);
    lookup(media, settings).catch((error) => {
      console.warn(`dashboard-tweaks: nothing found for "${media.title}"`, error);
      setTimeout(() => known.delete(key), RETRY_AFTER);
      return null;
    }).then((found) => {
      const { waiting } = entry;
      Object.assign(entry, { found, waiting: null });
      if (found) waiting.forEach((tell) => tell());
    });
  }
  entry.waiting?.add(onFound);
  return entry.found;
}

// src/tweaks/now-playing.js
var UNKNOWN = ["unknown", "unavailable"];
function beforeUpdate(tag, step) {
  const change = ({ prototype }) => {
    const { willUpdate } = prototype;
    prototype.willUpdate = function(...args) {
      willUpdate?.apply(this, args);
      step(this);
    };
  };
  const loaded = customElements.get(tag);
  if (loaded) return change(loaded);
  const { define } = customElements;
  customElements.define = function(name, element, ...rest) {
    if (name === tag) change(element);
    return define.call(this, name, element, ...rest);
  };
}
var originals = /* @__PURE__ */ new WeakMap();
var originalOf = (object) => originals.get(object) ?? object;
var SEEK = 2;
function castDetails(chromecast) {
  if (!["playing", "paused", "buffering"].includes(chromecast?.state)) return {};
  const { attributes } = chromecast;
  return {
    picture: attributes.entity_picture_local ?? attributes.entity_picture,
    canSeek: Boolean(attributes.supported_features & SEEK),
    progress: attributes.media_duration > 0 && {
      media_duration: attributes.media_duration,
      media_position: attributes.media_position,
      media_position_updated_at: attributes.media_position_updated_at
    }
  };
}
function complete(player, states, settings, update) {
  if (!player || ["off", ...UNKNOWN].includes(player.state)) return player;
  const read = (entity) => {
    const state = states[entity]?.state;
    return !state || UNKNOWN.includes(state) ? "" : state;
  };
  const app = player.attributes.source ?? "";
  const media = { app, title: read(settings.title), subtitle: read(settings.subtitle) };
  if (!media.title) return player;
  const details = detailsOf(media, settings, update);
  const cast = castDetails(states[settings.chromecast]);
  const picture = cast.picture ?? details?.picture;
  const completed = {
    ...player,
    attributes: {
      ...player.attributes,
      media_title: media.title,
      // Home Assistant only shows an artist for music
      media_content_type: "music",
      media_artist: details?.subtitle ?? media.subtitle,
      ...picture && { entity_picture: picture },
      ...cast.progress,
      supported_features: (player.attributes.supported_features ?? 0) | (cast.canSeek ? SEEK : 0)
    }
  };
  originals.set(completed, player);
  return completed;
}
var seekable = /* @__PURE__ */ new WeakSet();
function seekOnCast(popup, name) {
  if (seekable.has(popup) || !popup.shadowRoot) return;
  seekable.add(popup);
  popup.shadowRoot.addEventListener(
    "change",
    (event) => {
      const dashboard = openDashboard();
      const chromecast = dashboard && settingsOf(dashboard.config, name)?.chromecast;
      const canSeek = originalOf(popup.stateObj)?.attributes.supported_features & SEEK;
      if (event.target.id !== "position-slider" || !chromecast || canSeek) return;
      event.stopImmediatePropagation();
      const position = Number(event.target.value);
      popup._progressController?.seek(position);
      dashboard.hass.callService("media_player", "media_seek", {
        entity_id: chromecast,
        seek_position: position
      });
    },
    { capture: true }
  );
}
function fillPopup(popup, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  const player = originalOf(popup.stateObj);
  if (!settings?.entity || player?.entity_id !== settings.entity) return;
  seekOnCast(popup, name);
  popup.stateObj = complete(player, dashboard.hass.states ?? {}, settings, () => popup.requestUpdate());
}
function sharePicture(picture) {
  const { style } = document.documentElement;
  if (picture) style.setProperty("--now-playing-image", `url(${JSON.stringify(picture)})`);
  else style.removeProperty("--now-playing-image");
}
function fillNavbar(card, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  const hass = originalOf(card._hass);
  const player = hass?.states?.[settings?.entity];
  if (!player) return;
  const completed = complete(player, hass.states, settings, () => card.requestUpdate());
  sharePicture(completed === player ? null : completed.attributes.entity_picture);
  if (completed === player) {
    card._hass = hass;
    return;
  }
  const states = { ...hass.states, [settings.entity]: completed };
  card._hass = Object.assign(Object.create(Object.getPrototypeOf(hass)), hass, { states });
  originals.set(card._hass, hass);
}
function nowPlaying(name) {
  beforeUpdate("navbar-card", (card) => fillNavbar(card, name));
  beforeUpdate("more-info-media_player", (popup) => fillPopup(popup, name));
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
  colors,
  edit_header: editHeader,
  now_playing: nowPlaying,
  open_device: openDevice,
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
