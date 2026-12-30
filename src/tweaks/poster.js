import { openDashboard, settingsOf } from "../dashboard.js";

const CATALOG = "https://v3-cinemeta.strem.io/catalog";
const posters = new Map();
const sheets = new WeakMap();

const plain = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The poster of the movie or series with exactly this name, or null. */
async function findPoster(title, types) {
  for (const type of types) {
    const response = await fetch(`${CATALOG}/${type}/top/search=${encodeURIComponent(title)}.json`);
    if (!response.ok) throw new Error(`${type} search answered ${response.status}`);
    const { metas = [] } = await response.json();
    const match = metas.find(({ name, poster }) => poster && plain(name ?? "") === plain(title));
    if (match) return match.poster;
  }
  return null;
}

function draw(card, poster) {
  let sheet = sheets.get(card);
  if (!sheet) {
    if (!poster) return;
    sheet = new CSSStyleSheet();
    sheets.set(card, sheet);
    card.shadowRoot.adoptedStyleSheets = [...card.shadowRoot.adoptedStyleSheets, sheet];
  }
  const image = poster && `url(${JSON.stringify(poster)})`;
  sheet.replaceSync(
    poster
      ? `.media-player .media-player-icon-fallback { background: ${image} center / cover; color: transparent; }
         .media-player .media-player-bg { background-image: ${image} !important; }`
      : ""
  );
}

function update(card, name) {
  const dashboard = openDashboard();
  const settings = dashboard && settingsOf(dashboard.config, name);
  if (!settings?.title || !card.shadowRoot) return;

  const read = (entity) => {
    const state = card._hass?.states[entity]?.state;
    return ["unknown", "unavailable"].includes(state) ? "" : (state ?? "");
  };
  const title = read(settings.title);
  // A title with an episode is a series, but a movie and a series can share a name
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
  posters.get(key).then((poster) => card.posterKey === key && draw(card, poster));
}

/** Shows the poster of what's playing in navbar-card's media player, instead of its icon. */
export function poster(name) {
  customElements.whenDefined("navbar-card").then(({ prototype }) => {
    const { updated } = prototype;
    prototype.updated = function (...args) {
      updated?.apply(this, args);
      update(this, name);
    };
  });
}
