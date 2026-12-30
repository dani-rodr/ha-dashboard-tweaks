import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startPhone } from "./phone.js";

const { browser, tab, open } = await startPhone();
after(() => browser.close());

const series = [
  { name: "Supernatural Academy", poster: "https://img.test/academy" },
  { id: "tt1", name: "Supernatural", poster: "https://img.test/series" },
];
const episodes = [
  { name: "Holy Terror", season: 0, episode: 4 },
  { name: "Holy Terror", season: 9, episode: 9 },
];
const recordings = [
  { title: "Carry On (live)", releases: [{ title: "Live", "release-group": { id: "live" } }] },
  {
    title: "Carry On",
    releases: [
      { title: "Hits", "release-group": { id: "hits" } },
      { title: "Leftoverture", "release-group": { id: "album" } },
    ],
  },
];
const videos = [
  { snippet: { title: "Other", thumbnails: { medium: { url: "https://img.test/other" } } } },
  { snippet: { title: "Rock &amp; Roll", thumbnails: { medium: { url: "https://img.test/video" } } } },
];
let searches = [];
const answer = (route, json) => {
  searches.push(decodeURIComponent(route.request().url().replaceAll("+", " ")));
  return route.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
};
const context = tab.context();
await context.route("https://v3-cinemeta.strem.io/**", (route) => {
  const url = route.request().url();
  if (url.includes("Broken")) {
    searches.push(url);
    return route.fulfill({ status: 500 });
  }
  if (url.includes("/meta/")) return answer(route, { meta: { videos: url.includes("tt1") ? episodes : [] } });
  const poster = "https://img.test/movie";
  return answer(route, { metas: url.includes("/series/") ? series : [{ name: "Supernatural", poster }] });
});
await context.route("https://musicbrainz.org/**", (route) => answer(route, { recordings }));
await context.route("https://www.googleapis.com/**", (route) => answer(route, { items: videos }));
await context.route("https://coverartarchive.org/**", (route) =>
  route.request().url().includes("/hits/")
    ? route.fulfill({ status: 404 })
    : route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' })
);

const now_playing = { entity: "media_player.tv", title: "sensor.title", subtitle: "sensor.subtitle" };
const listed = { views: [{ path: "home" }], dashboard_tweaks: { now_playing } };
const withKey = { ...listed, dashboard_tweaks: { now_playing: { ...now_playing, youtube_key: "k" } } };

const start = async (config) => {
  searches = [];
  await open("/lovelace/home", config);
  await tab.evaluate(() => {
    class Lit extends HTMLElement {
      requestUpdate() { this.updates = (this.updates ?? 0) + 1; this.willUpdate(); }
      willUpdate() { this.own = (this.own ?? 0) + 1; }
    }
    customElements.define("navbar-card", class extends Lit {});
    customElements.define("more-info-media_player", class extends Lit {
      constructor() { super(); this.attachShadow({ mode: "open" }); }
    });
    const view = root.inner.querySelector("hui-view");
    window.card = view.appendChild(document.createElement("navbar-card"));
    window.popup = view.appendChild(document.createElement("more-info-media_player"));
  });
  await tab.waitForTimeout(50);
};

const play = async (source, title, subtitle = "", { state = "playing", entity_id = "media_player.tv" } = {}) => {
  await tab.evaluate(([source, title, subtitle, state, entity_id]) => {
    const states = {
      "media_player.tv": { entity_id: "media_player.tv", state, attributes: { source } },
      "sensor.title": { state: title },
      "sensor.subtitle": { state: subtitle },
      ...(window.cast && { "media_player.cast": cast }),
    };
    root.hass = { ...root.hass, states };
    card._hass = root.hass;
    card.requestUpdate();
    popup.stateObj = { entity_id, state, attributes: { source, volume_level: 0.2 } };
    popup.requestUpdate();
  }, [source, title, subtitle, state, entity_id]);
  await tab.waitForTimeout(250);
  return tab.evaluate(() => {
    const shown = card._hass.states["media_player.tv"].attributes;
    return { bar: shown.entity_picture ?? null, text: shown.media_artist, popup: popup.stateObj.attributes };
  });
};

test("a series gets its poster, title and episode number, and is looked up once", async () => {
  await start(listed);
  for (let i = 0; i < 2; i++) {
    const { bar, text, popup } = await play("Stremio", "Supernatural", "Holy Terror");
    assert.equal(bar, "https://img.test/series");
    assert.equal(popup.entity_picture, "https://img.test/series");
    assert.equal(popup.media_title, "Supernatural");
    assert.equal(popup.media_artist, "S9E9 · Holy Terror");
    assert.equal(text, "S9E9 · Holy Terror");
    assert.equal(popup.volume_level, 0.2);
  }
  assert.equal(searches.length, 2);
  assert.ok(await tab.evaluate(() => card.own > 0 && popup.own > 0));
});

test("without an episode it looks for a movie first", async () => {
  await start(listed);
  assert.equal((await play("Stremio", "Supernatural")).bar, "https://img.test/movie");
});

test("a song gets the cover of its album, and never a poster", async () => {
  await start(listed);
  const { bar, popup } = await play("Spotify", "Carry On", "Kansas, Leftoverture");
  assert.equal(bar, "https://coverartarchive.org/release-group/album/front-500");
  assert.equal(popup.entity_picture, bar);
  assert.match(searches[0], /recording:"Carry On" AND artist:"Kansas"/);
  assert.equal((await play("Spotify", "Supernatural", "Kansas")).bar, null);
  assert.ok(searches.every((url) => url.startsWith("https://musicbrainz.org/")));
});

test("the next cover is used when an album has none", async () => {
  await start(listed);
  assert.match((await play("Spotify", "Carry On", "Kansas")).bar, /album/);
});

test("a video gets its thumbnail only with a key", async () => {
  await start(listed);
  const { bar, popup } = await play("YouTube", "Rock & Roll", "Channel");
  assert.equal(bar, null);
  assert.equal(popup.media_title, "Rock & Roll");
  assert.deepEqual(searches, []);

  await start(withKey);
  assert.equal((await play("SmartTube", "Rock & Roll", "Channel • 1M views")).bar, "https://img.test/video");
  assert.match(searches[0], /q=Rock & Roll Channel&key=k/);
});

test("the picture goes away with the title, for unknown names and after a failed search", async () => {
  await start(listed);
  await play("Stremio", "Supernatural", "Holy Terror");
  assert.equal((await play("Home", "")).bar, null);
  await play("Stremio", "Supernatural", "Holy Terror");
  assert.equal((await play("Stremio", "Something else")).bar, null);
  searches = [];
  assert.equal((await play("Stremio", "Broken")).bar, null);
  await play("Stremio", "Broken");
  assert.equal(searches.length, 1);
});

test("an episode that has its number already or isn't listed keeps its text", async () => {
  await start(listed);
  const numbered = await play("Nuvio", "Supernatural", "S4:E21 – When the Levee Breaks");
  assert.equal(numbered.text, "S4:E21 – When the Levee Breaks");
  assert.equal(numbered.bar, "https://img.test/series");
  assert.equal((await play("Stremio", "Supernatural", "Unlisted")).text, "Unlisted");
});

test("the Chromecast's picture and progress are used, but only while it plays", async () => {
  await start({ ...listed, dashboard_tweaks: { now_playing: { ...now_playing, chromecast: "media_player.cast" } } });
  const withCast = async (state, ...media) => {
    await tab.evaluate((state) => {
      const attributes = {
        entity_picture: "https://img.test/cast", media_duration: 600, media_position: 60,
        media_position_updated_at: "2026-01-01T00:00:00Z", supported_features: 3,
      };
      window.cast = { state, attributes };
    }, state);
    return play(...media);
  };
  const video = await withCast("playing", "YouTube", "A video", "Channel");
  assert.equal(video.bar, "https://img.test/cast");
  assert.equal(video.popup.entity_picture, "https://img.test/cast");
  assert.deepEqual([video.popup.media_position, video.popup.media_duration], [60, 600]);
  assert.equal(video.popup.supported_features & 2, 2);

  const calls = await tab.evaluate(() => {
    const slider = popup.shadowRoot.appendChild(Object.assign(document.createElement("input"), { id: "position-slider" }));
    slider.value = "300";
    slider.dispatchEvent(new Event("change"));
    return window.calls;
  });
  assert.deepEqual(calls, [["media_player", "media_seek", { entity_id: "media_player.cast", seek_position: 300 }]]);

  const idle = await withCast("idle", "YouTube", "A video", "Channel");
  assert.equal(idle.bar, null);
  assert.equal(idle.popup.media_duration, undefined);
  assert.equal(idle.popup.supported_features & 2, 0);
  const series = await withCast("playing", "Stremio", "Supernatural", "Holy Terror");
  assert.deepEqual([series.bar, series.text], ["https://img.test/cast", "S9E9 · Holy Terror"]);
  assert.equal((await withCast("off", "Stremio", "Supernatural", "Holy Terror")).bar, "https://img.test/series");
});

test("cards can use the picture in their styles while it plays", async () => {
  await start(listed);
  const shared = () => tab.evaluate(() => document.documentElement.style.getPropertyValue("--now-playing-image"));
  await play("Stremio", "Supernatural", "Holy Terror");
  assert.equal(await shared(), 'url("https://img.test/series")');
  await play("Stremio", "Something else");
  assert.equal(await shared(), "");
  await play("Stremio", "Supernatural", "Holy Terror");
  await play("Stremio", "Supernatural", "Holy Terror", { state: "off" });
  assert.equal(await shared(), "");
});

test("other players, a player that is off and other dashboards stay as they are", async () => {
  await start(listed);
  const other = await play("Stremio", "Supernatural", "x", { entity_id: "media_player.other" });
  assert.equal(other.popup.media_title, undefined);
  assert.equal((await play("Stremio", "Supernatural", "x", { state: "off" })).popup.media_title, undefined);

  await start({ views: listed.views });
  const { bar, popup } = await play("Stremio", "Supernatural", "x");
  assert.equal(bar, null);
  assert.equal(popup.media_title, undefined);
  assert.deepEqual(searches, []);
});

test("a popup that was waiting for its code is filled at its first update", async () => {
  await open("/lovelace/home", listed);
  const title = await tab.evaluate(() => {
    root.hass.states = { "sensor.title": { state: "Supernatural" } };
    const popup = root.inner.querySelector("hui-view").appendChild(document.createElement("more-info-media_player"));
    popup.stateObj = { entity_id: "media_player.tv", state: "playing", attributes: { source: "Home" } };
    customElements.define("more-info-media_player", class extends HTMLElement {
      connectedCallback() { this.willUpdate(); }
    });
    return popup.stateObj.attributes.media_title;
  });
  assert.equal(title, "Supernatural");
});
