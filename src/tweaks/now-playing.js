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

const SEEK = 2; // MediaPlayerEntityFeature.SEEK

/** What the TV's Chromecast adds while it plays: its artwork, the progress and whether it can seek. */
function castDetails(chromecast) {
  if (!["playing", "paused", "buffering"].includes(chromecast?.state)) return {};
  const { attributes } = chromecast;
  return {
    picture: attributes.entity_picture_local ?? attributes.entity_picture,
    canSeek: Boolean(attributes.supported_features & SEEK),
    progress: attributes.media_duration > 0 && {
      media_duration: attributes.media_duration,
      media_position: attributes.media_position,
      media_position_updated_at: attributes.media_position_updated_at,
    },
  };
}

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
      ...(picture && { entity_picture: picture }),
      ...cast.progress,
      supported_features: (player.attributes.supported_features ?? 0) | (cast.canSeek ? SEEK : 0),
    },
  };
  originals.set(completed, player);
  return completed;
}

const seekable = new WeakSet();

/** Sends the popup's seek bar to the Chromecast, for a player that can't seek by itself. */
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
      popup._progressController?.seek(position); // keeps the bar there until the next update
      dashboard.hass.callService("media_player", "media_seek", {
        entity_id: chromecast,
        seek_position: position,
      });
    },
    { capture: true }
  );
}

/** Home Assistant's own popup of the player. */
function fillPopup(popup, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  const player = originalOf(popup.stateObj);
  if (!settings?.entity || player?.entity_id !== settings.entity) return;

  seekOnCast(popup, name);
  popup.stateObj = complete(player, dashboard.hass.states ?? {}, settings, () => popup.requestUpdate());
}

/** Lets any card use the picture in its styles, as `--now-playing-image`. */
function sharePicture(picture) {
  const { style } = document.documentElement;
  if (picture) style.setProperty("--now-playing-image", `url(${JSON.stringify(picture)})`);
  else style.removeProperty("--now-playing-image");
}

/** The media player of navbar-card, which reads everything from the states it is given. */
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

/** Gives a player that can't hold a title or artwork both, in navbar-card and in its popup. */
export function nowPlaying(name) {
  beforeUpdate("navbar-card", (card) => fillNavbar(card, name));
  beforeUpdate("more-info-media_player", (popup) => fillPopup(popup, name));
}
