import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startPhone } from "./phone.js";

const { browser, tab, open } = await startPhone();
after(() => browser.close());

const found = {
  "series/Supernatural": [
    { name: "Supernatural Academy", poster: "https://img.test/academy" },
    { name: "Supernatural", poster: "https://img.test/series" },
  ],
  "movie/Supernatural": [{ name: "Supernatural", poster: "https://img.test/movie" }],
  "movie/Law & Order": [],
  "series/Law & Order": [{ name: "Law and Order", poster: "https://img.test/wrong" }],
};
let searches = [];
await tab.context().route("https://v3-cinemeta.strem.io/**", (route) => {
  const [, type, title] = decodeURIComponent(route.request().url()).match(/catalog\/(\w+)\/top\/search=(.*)\.json$/);
  searches.push(`${type}/${title}`);
  if (title === "Broken") return route.fulfill({ status: 500 });
  return route.fulfill({
    json: { metas: found[`${type}/${title}`] ?? [] },
    headers: { "access-control-allow-origin": "*" },
  });
});

const listed = {
  views: [{ path: "home" }],
  dashboard_tweaks: { poster: { title: "sensor.title", episode: "sensor.episode" } },
};

const start = async (config) => {
  searches = [];
  await open("/lovelace/home", config);
  await tab.evaluate(() => {
    customElements.define("navbar-card", class extends HTMLElement {
      constructor() {
        super();
        this.attachShadow({ mode: "open" }).innerHTML =
          '<div class="media-player"><div class="media-player-bg"></div><i class="media-player-icon-fallback"></i></div>';
      }
      updated() { this.updates = (this.updates ?? 0) + 1; }
    });
    window.card = root.inner.querySelector("hui-view").appendChild(document.createElement("navbar-card"));
  });
  await tab.waitForTimeout(50);
};

const play = async (title, episode = "") => {
  await tab.evaluate(([title, episode]) => {
    card._hass = { states: { "sensor.title": { state: title }, "sensor.episode": { state: episode } } };
    card.updated();
  }, [title, episode]);
  await tab.waitForTimeout(150);
  return tab.evaluate(() =>
    getComputedStyle(card.shadowRoot.querySelector("i")).backgroundImage.match(/img\.test\/(\w+)/)?.[1] ?? null
  );
};

test("shows the series' poster, asks once and clears it when playback ends", async () => {
  await start(listed);
  assert.equal(await play("Supernatural", "Rock and a Hard Place"), "series");
  assert.equal(await play("Supernatural", "Holy Terror"), "series");
  assert.equal(await play(""), null);
  assert.equal(await play("unavailable"), null);
  assert.equal(await play("Supernatural", "Holy Terror"), "series");
  assert.deepEqual(searches, ["series/Supernatural"]);
  assert.equal(await tab.evaluate(() => card.updates), 5);
});

test("without an episode it looks for a movie first", async () => {
  await start(listed);
  assert.equal(await play("Supernatural"), "movie");
});

test("a different name or a failed search shows no poster", async () => {
  await start(listed);
  assert.equal(await play("Law & Order"), null);
  assert.deepEqual(searches, ["movie/Law & Order", "series/Law & Order"]);
  assert.equal(await play("Broken"), null);
});

test("dashboards that don't list it look nothing up", async () => {
  await start({ views: listed.views });
  assert.equal(await play("Supernatural"), null);
  assert.deepEqual(searches, []);
});
