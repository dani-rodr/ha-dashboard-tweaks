const plain = (name) => (name ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const same = (a, b) => plain(a) === plain(b);

async function getJson(url, params = {}) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`);
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  return response.json();
}

/** Resolves when the browser can show the picture. */
const loads = (src) =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = src;
  });

const CINEMETA = "https://v3-cinemeta.strem.io";

/** Movies and series, from Stremio's public catalog. */
async function poster({ title, subtitle }) {
  // A title with an episode is a series, but a movie and a series can share a name
  for (const type of subtitle ? ["series", "movie"] : ["movie", "series"]) {
    const search = encodeURIComponent(title);
    const { metas = [] } = await getJson(`${CINEMETA}/catalog/${type}/top/search=${search}.json`);
    const match = metas.find((meta) => meta.poster && same(meta.name, title));
    if (!match) continue;
    const number = type === "series" && (await episodeNumber(match.id, subtitle));
    return { picture: match.poster, subtitle: number ? `${number} · ${subtitle}` : subtitle };
  }
  return null;
}

/** The number of the series' episode with this name, like S1E2, or null. */
async function episodeNumber(series, name) {
  if (!name || /^S\d+/i.test(name)) return null;
  try {
    const { meta } = await getJson(`${CINEMETA}/meta/series/${series}.json`);
    const matches = (meta?.videos ?? []).filter((video) => same(video.name ?? video.title, name));
    // Season 0 holds the specials
    const episode = matches.find((video) => video.season > 0) ?? matches[0];
    return episode ? `S${episode.season}E${episode.episode ?? episode.number}` : null;
  } catch (error) {
    console.warn(`dashboard-tweaks: no episode number for "${name}"`, error);
    return null;
  }
}

/** Songs, from MusicBrainz and its Cover Art Archive. The subtitle starts with the artist. */
async function cover({ title, subtitle }) {
  const artist = subtitle.split(/, | & /)[0];
  if (!artist) return null;
  const quote = (text) => `"${text.replace(/["\\]/g, " ")}"`;
  const { recordings = [] } = await getJson("https://musicbrainz.org/ws/2/recording/", {
    query: `recording:${quote(title)} AND artist:${quote(artist)}`,
    fmt: "json",
    limit: 10,
  });
  const releases = recordings
    .filter((recording) => same(recording.title, title))
    .flatMap((recording) => recording.releases ?? []);
  // The album on screen first, when the app tells it
  releases.sort((a, b) => subtitle.endsWith(b.title) - subtitle.endsWith(a.title));
  const albums = new Set(releases.map((release) => release["release-group"]?.id).filter(Boolean));
  for (const album of [...albums].slice(0, 4)) {
    const picture = `https://coverartarchive.org/release-group/${album}/front-500`;
    if (await loads(picture)) return { picture };
  }
  return null;
}

/** YouTube videos. Its search needs the user's own key. */
async function thumbnail({ title, subtitle }, { youtube_key: key }) {
  if (!key) return null;
  const { items = [] } = await getJson("https://www.googleapis.com/youtube/v3/search", {
    part: "snippet",
    type: "video",
    maxResults: 5,
    q: `${title} ${subtitle.split(" • ")[0]}`.trim(),
    key,
  });
  const text = (html) => new DOMParser().parseFromString(html, "text/html").body.textContent;
  const match = items.find((item) => same(text(item.snippet.title), title));
  return match ? { picture: match.snippet.thumbnails.medium.url } : null;
}

const APPS = {
  stremio: poster,
  nuvio: poster,
  netflix: poster,
  "prime video": poster,
  jellyfin: poster,
  spotify: cover,
  "youtube music": cover,
  youtube: thumbnail,
  smarttube: thumbnail,
};

const RETRY_AFTER = 5 * 60 * 1000;
const known = new Map();

/**
 * What the app's catalog adds: a `picture`, and a `subtitle` with the episode number. Null when it
 * has nothing or while it is being looked up. `onFound` runs once something is found.
 */
export function detailsOf(media, settings, onFound) {
  const lookup = APPS[media.app.toLowerCase()];
  if (!lookup || !media.title) return null;

  const key = JSON.stringify([media.app, media.title, media.subtitle]);
  let entry = known.get(key);
  if (!entry) {
    entry = { found: null, waiting: new Set() };
    known.set(key, entry);
    lookup(media, settings)
      .catch((error) => {
        console.warn(`dashboard-tweaks: nothing found for "${media.title}"`, error);
        setTimeout(() => known.delete(key), RETRY_AFTER);
        return null;
      })
      .then((found) => {
        const { waiting } = entry;
        Object.assign(entry, { found, waiting: null });
        if (found) waiting.forEach((tell) => tell());
      });
  }
  entry.waiting?.add(onFound);
  return entry.found;
}
