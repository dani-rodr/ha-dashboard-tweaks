import { openDashboard, settingsOf } from "../dashboard.js";
import { detailsOf } from "../media-details.js";

const UNKNOWN = ["unknown", "unavailable"];

/** Runs `step` before each update of every element of this kind, also when it loads later. */
function beforeUpdate(tag, step) {
  const change = ({ prototype }) => {
    const { willUpdate } = prototype;
    prototype.willUpdate = function (...args) {
      willUpdate?.apply(this, args);
      step(this);
    };
  };
  const loaded = customElements.get(tag);
  if (loaded) return change(loaded);

  // An element already on the page updates as soon as it's defined, so whenDefined is too late
  const { define } = customElements;
  customElements.define = function (name, element, ...rest) {
    if (name === tag) change(element);
    return define.call(this, name, element, ...rest);
  };
}

const originals = new WeakMap();
const originalOf = (object) => originals.get(object) ?? object;

/** The player with its title, subtitle and picture, or the same player when there is nothing to add. */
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
  const completed = {
    ...player,
    attributes: {
      ...player.attributes,
      media_title: media.title,
      // Home Assistant only shows an artist for music
      media_content_type: "music",
      media_artist: details?.subtitle ?? media.subtitle,
      ...(details?.picture && { entity_picture: details.picture }),
    },
  };
  originals.set(completed, player);
  return completed;
}

/** Home Assistant's own popup of the player. */
function fillPopup(popup, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  const player = originalOf(popup.stateObj);
  if (!settings?.entity || player?.entity_id !== settings.entity) return;

  popup.stateObj = complete(player, dashboard.hass.states ?? {}, settings, () => popup.requestUpdate());
}

/** The media player of navbar-card, which reads everything from the states it is given. */
function fillNavbar(card, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  const hass = originalOf(card._hass);
  const player = hass?.states?.[settings?.entity];
  if (!player) return;

  const completed = complete(player, hass.states, settings, () => card.requestUpdate());
  if (completed === player) {
    card._hass = hass;
    return;
  }
  const states = { ...hass.states, [settings.entity]: completed };
  card._hass = Object.assign(Object.create(Object.getPrototypeOf(hass)), hass, { states });
  originals.set(card._hass, hass);
}

/** Gives a player that can't hold a title or artwork both, in navbar-card and in its popup. */
export function nowPlaying(name) {
  beforeUpdate("navbar-card", (card) => fillNavbar(card, name));
  beforeUpdate("more-info-media_player", (popup) => fillPopup(popup, name));
}
