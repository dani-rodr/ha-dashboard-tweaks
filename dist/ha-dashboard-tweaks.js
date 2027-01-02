// package.json
var version = "1.11.0";

// src/dashboard.js
var inPath = (event, tag) => event.composedPath().find((node) => node.localName === tag);
function dashboardOf(event) {
  if (!inPath(event, "hui-view")) return null;
  const root = inPath(event, "hui-root");
  const main = inPath(event, "home-assistant-main");
  const config = root?.lovelace?.config;
  return config && main ? { config, main, root } : null;
}
function openDashboard() {
  const root = document.querySelector("home-assistant")?.shadowRoot?.querySelector("home-assistant-main")?.shadowRoot?.querySelector("ha-panel-lovelace")?.shadowRoot?.querySelector("hui-root");
  const { config, editMode } = root?.lovelace ?? {};
  return config && root.hass ? { config, editMode: Boolean(editMode), hass: root.hass, root } : null;
}
function settingsOf(config, name) {
  const tweaks2 = config.dashboard_tweaks;
  if (!tweaks2 || !(name in tweaks2) || tweaks2[name] === false) return null;
  return tweaks2[name] ?? {};
}
var viewIndex = ({ views = [] }, key) => {
  const byPath = views.findIndex((view) => view.path === String(key));
  return byPath >= 0 ? byPath : Number(key);
};
var openViewIndex = (config, pathname = window.location.pathname) => viewIndex(config, decodeURIComponent(pathname.split("/")[2] ?? "") || "0");
var isOpenView = (config, view) => openViewIndex(config) === viewIndex(config, view);

// src/tweaks/align-sections.js
var ROW_HEIGHT = "--ha-section-grid-row-height";
var DEFAULT_ROW_HEIGHT = 56;
var LIMIT = 1.5;
var heightOf = (section) => section.getBoundingClientRect().height;
function rowsOf(sections) {
  const rows = /* @__PURE__ */ new Map();
  for (const section of sections) {
    const { top, height } = section.getBoundingClientRect();
    if (height > 0) rows.set(Math.round(top), [...rows.get(Math.round(top)) ?? [], section]);
  }
  return [...rows.values()];
}
function align(sections) {
  for (const section of sections) section.style.removeProperty(ROW_HEIGHT);
  for (const row of rowsOf(sections)) {
    const target = Math.max(...row.map(heightOf));
    for (const section of row) {
      const missing = target - heightOf(section);
      if (missing < 1) continue;
      const base = parseFloat(getComputedStyle(section).getPropertyValue(ROW_HEIGHT)) || DEFAULT_ROW_HEIGHT;
      const before = heightOf(section);
      section.style.setProperty(ROW_HEIGHT, `${base + 1}px`);
      const gain = heightOf(section) - before;
      if (gain > 0) {
        const height = Math.min(base + missing / gain, base * LIMIT);
        section.style.setProperty(ROW_HEIGHT, `${height}px`);
      } else {
        section.style.removeProperty(ROW_HEIGHT);
      }
    }
  }
}
function alignSections(name) {
  let last = "";
  const layoutOf = (sections) => JSON.stringify(
    sections.map((section) => {
      const { left, top, width, height } = section.getBoundingClientRect();
      return [left, top + window.scrollY, width, height].map(Math.round);
    })
  );
  setInterval(() => {
    const dashboard = openDashboard();
    const settings = dashboard && settingsOf(dashboard.config, name);
    if (!settings || dashboard.editMode) return;
    if (settings.views && !settings.views.some((view2) => isOpenView(dashboard.config, view2))) return;
    const view = dashboard.root.shadowRoot.querySelector("hui-view hui-sections-view");
    const sections = [...view?.shadowRoot?.querySelectorAll(".section") ?? []];
    if (!sections.length || layoutOf(sections) === last) return;
    align(sections);
    last = layoutOf(sections);
  }, 500);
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
function builtInVariables({ active: active2, idle, cool }) {
  const variables = [];
  if (isHex(active2)) {
    const rgb = channels(active2);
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
      ...accent.map((name) => [name, active2]),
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

// src/tweaks/slider-card.js
var cardType = "dashboard-slider-card";
var kinds = {
  light: {
    icons: ["mdi:lightbulb", "mdi:lightbulb-off"],
    percent: ({ state, attributes }) => state === "on" ? Math.max(1, Math.round((attributes.brightness ?? 0) / 2.55)) : void 0,
    isOn: ({ state }) => state === "on",
    canSlide: ({ state }) => state !== "unavailable",
    canToggle: ({ state }) => state !== "unavailable",
    offText: () => "Off",
    slide: (percent) => percent > 0 ? ["light", "turn_on", { brightness_pct: percent }] : ["light", "turn_off", {}],
    toggle: () => ["light", "toggle", {}]
  },
  media_player: {
    icons: ["mdi:volume-high", "mdi:volume-off"],
    percent: ({ attributes }) => attributes.volume_level === void 0 ? void 0 : Math.round(attributes.volume_level * 100),
    isOn: ({ attributes }) => attributes.volume_level !== void 0 && !attributes.is_volume_muted,
    canSlide: ({ attributes }) => attributes.volume_level !== void 0,
    canToggle: ({ attributes }) => attributes.is_volume_muted !== void 0,
    offText: ({ attributes }) => attributes.is_volume_muted ? "Muted" : "Off",
    slide: (percent) => ["media_player", "volume_set", { volume_level: percent / 100 }],
    toggle: ({ attributes }) => [
      "media_player",
      "volume_mute",
      { is_volume_muted: !attributes.is_volume_muted }
    ]
  }
};
var styles = `
  :host { display: block; }
  .sliders { display: flex; justify-content: space-evenly; gap: 16px; padding: 8px 0 16px; }
  .slider { display: flex; flex-direction: column; align-items: center; }
  .value { font-size: 32px; line-height: 1.2; }
  .name { font-size: 14px; font-weight: 500; margin: 2px 0 20px; color: var(--secondary-text-color); }
  ha-control-slider {
    height: 45vh; min-height: 200px; max-height: 320px;
    --control-slider-thickness: 130px;
    --control-slider-border-radius: 36px;
    --control-slider-color: var(--state-active-color, var(--primary-color));
    --control-slider-background: var(--state-active-color, var(--primary-color));
    --control-slider-background-opacity: 0.2;
  }
  .off ha-control-slider {
    --control-slider-color: color-mix(in srgb, var(--state-inactive-color) 40%, transparent);
    --control-slider-background: var(--state-inactive-color);
  }
  button {
    width: 48px; height: 48px; margin-top: 20px; padding: 0; border: none; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; cursor: pointer;
    color: var(--state-active-color, var(--primary-color));
    background: color-mix(in srgb, currentColor 20%, transparent);
  }
  .off button {
    color: var(--primary-text-color);
    background: color-mix(in srgb, currentColor 10%, transparent);
  }
  button:disabled { opacity: 0.4; cursor: default; }
`;
async function loadSlider() {
  if (customElements.get("ha-control-slider")) return;
  const helpers = await window.loadCardHelpers?.();
  helpers?.createCardElement({
    type: "tile",
    entity: "light.none",
    features: [{ type: "light-brightness" }]
  });
}
var SliderCard = class extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config.sliders) || !config.sliders.length) {
      throw new Error("List at least one entity under sliders");
    }
    for (const { entity } of config.sliders) {
      if (!kinds[entity?.split(".")[0]]) throw new Error(`${entity} is not a light or media player`);
    }
    this._config = config;
    this._build();
    if (this._hass) this.hass = this._hass;
  }
  set hass(hass) {
    this._hass = hass;
    for (const column of this._columns ?? []) this._update(column);
  }
  getCardSize() {
    return 8;
  }
  _build() {
    loadSlider();
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${styles}</style><div class="sliders"></div>`;
    this._columns = this._config.sliders.map((options) => {
      const element = document.createElement("div");
      element.className = "slider";
      element.innerHTML = `<div class="value"></div><div class="name"></div>
        <ha-control-slider vertical show-handle min="0" max="100"></ha-control-slider>
        <button><ha-icon></ha-icon></button>`;
      root.querySelector(".sliders").append(element);
      const [value, name, slider, button] = element.children;
      const column = { options, element, value, name, slider, button, icon: button.firstChild };
      column.kind = kinds[options.entity.split(".")[0]];
      slider.addEventListener("slider-moved", ({ detail }) => {
        if (detail.value !== void 0) value.textContent = `${Math.round(detail.value)}%`;
      });
      slider.addEventListener("value-changed", ({ detail }) => {
        const percent = Math.round(detail.value);
        if (Number.isNaN(percent)) return;
        column.sent = { percent, state: this._hass.states[options.entity] };
        setTimeout(() => {
          column.sent = void 0;
          this._update(column);
        }, 3e3);
        this._call(options.entity, column.kind.slide(percent));
        this._update(column);
      });
      button.addEventListener("click", () => {
        const state = this._hass.states[options.entity];
        this._call(options.entity, column.kind.toggle(state));
      });
      return column;
    });
  }
  _call(entity_id, [domain, service, data]) {
    this._hass.callService(domain, service, { entity_id, ...data });
  }
  _update(column) {
    const { options, kind, element, value, name, slider, button, icon } = column;
    const state = this._hass?.states[options.entity] ?? { state: "unavailable", attributes: {} };
    if (column.sent && column.sent.state !== state) column.sent = void 0;
    const percent = column.sent?.percent ?? kind.percent(state);
    const isOn = kind.isOn(state);
    const [on, off] = kind.icons;
    element.classList.toggle("off", !isOn);
    value.textContent = isOn ? `${percent}%` : kind.offText(state);
    name.textContent = options.name ?? state.attributes.friendly_name ?? options.entity;
    slider.value = percent;
    slider.disabled = !kind.canSlide(state);
    slider.label = name.textContent;
    button.disabled = !kind.canToggle(state);
    button.ariaLabel = `${name.textContent} ${isOn ? "on" : "off"}`;
    icon.setAttribute("icon", (isOn ? options.icon : options.icon_off) ?? (isOn ? on : off));
    icon.icon = icon.getAttribute("icon");
  }
};
function sliderCard() {
  if (customElements.get(cardType)) return;
  customElements.define(cardType, SliderCard);
  (window.customCards ??= []).push({
    type: cardType,
    name: "Slider Card",
    description: "Upright sliders for brightness and volume, each with a button below it"
  });
}

// src/swipe.js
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
    if (node.scrollWidth > node.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(node).overflowX)) {
      return true;
    }
  }
  return false;
}
var START = 8;
var FLICK = 0.4;
var active = /* @__PURE__ */ new Set();
function onSwipe(listen) {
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
        if (Math.abs(x) < Math.abs(y) * 0.8) return stop();
        sideways = true;
      }
      if (event.cancelable) event.preventDefault();
    };
    const onEnd = (event) => {
      stop();
      if (!sideways) return;
      const x = event.changedTouches[0].clientX - clientX;
      const isFlick = Math.abs(x) / (event.timeStamp - start.timeStamp) > FLICK;
      for (const { amount, left, right } of swipes) {
        const distance = window.innerWidth * Number(amount) / 100;
        if (Math.abs(x) >= (isFlick ? distance / 2 : distance)) (x < 0 ? left : right)?.();
      }
    };
    const target = start.composedPath()[0];
    const options = { signal: listeners.signal, capture: true };
    target.addEventListener("touchmove", onMove, { ...options, passive: false });
    target.addEventListener("touchend", onEnd, options);
    target.addEventListener("touchcancel", stop, options);
  };
  window.addEventListener("touchstart", onStart, { capture: true, passive: true });
  window.addEventListener("touchmove", () => {
  }, { capture: true, passive: false });
}

// src/tweaks/swipe-sidebar.js
var isSidebarShown = ({ narrow, hass }) => !narrow && hass?.dockedSidebar !== "always_hidden" && !hass?.kioskMode;
function swipeSidebar(name) {
  onSwipe(({ config, main }) => {
    const settings = settingsOf(config, name);
    if (!settings || !isOpenView(config, settings.view ?? 0) || isSidebarShown(main)) return null;
    return {
      amount: settings.swipe_amount ?? 15,
      right: () => main.dispatchEvent(new CustomEvent("hass-toggle-menu", { detail: { open: true } }))
    };
  });
}

// src/tweaks/swipe-views.js
var canOpen = (view, user) => !view.subview && (Array.isArray(view.visible) ? view.visible.some((each) => each.user === user?.id) : view.visible !== false);
function nextView({ views }, from, step, user) {
  for (let index = from + step; views[index]; index += step) {
    if (canOpen(views[index], user)) return views[index].path || String(index);
  }
  return null;
}
function partsOf(view) {
  const sections = view?.querySelector("hui-sections-view")?.shadowRoot;
  return [...sections?.querySelectorAll(".section, hui-view-header") ?? []].filter(
    (part) => !part.querySelector("hui-section")?.config?.cards?.some((card) => card.type === "custom:navbar-card")
  );
}
function slideIn(root, before, step) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let frames = 0;
  const look = () => {
    const view = root.shadowRoot.querySelector("hui-view");
    const parts = view === before ? [] : partsOf(view);
    if (!parts.length && ++frames < 15) return requestAnimationFrame(look);
    for (const part of parts) {
      part.animate(
        [{ opacity: 0, transform: `translateX(${step * 24}px)` }, { opacity: 1, transform: "none" }],
        { duration: 180, easing: "ease-out" }
      );
    }
  };
  look();
}
function swipeViews(name) {
  onSwipe(({ config, root }) => {
    const settings = settingsOf(config, name);
    const from = openViewIndex(config);
    if (!settings || root.lovelace.editMode || !config.views?.[from] || config.views[from].subview) {
      return null;
    }
    const open = (step) => () => {
      const path = nextView(config, from, step, root.hass?.user);
      if (path === null) return;
      const before = root.shadowRoot.querySelector("hui-view");
      const dashboard = window.location.pathname.split("/")[1];
      window.history.pushState(null, "", `/${dashboard}/${path}`);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      slideIn(root, before, step);
    };
    return { amount: settings.swipe_amount ?? 15, left: open(1), right: open(-1) };
  });
}

// src/main.js
var tweaks = {
  align_sections: alignSections,
  colors,
  edit_header: editHeader,
  now_playing: nowPlaying,
  open_device: openDevice,
  slider_card: sliderCard,
  swipe_sidebar: swipeSidebar,
  swipe_views: swipeViews
};
for (const [name, start] of Object.entries(tweaks)) {
  try {
    start(name);
  } catch (error) {
    console.error(`dashboard-tweaks: ${name} failed to start`, error);
  }
}
console.info(`dashboard-tweaks ${version}`);
