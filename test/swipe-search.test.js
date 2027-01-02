import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { startPhone } from "./phone.js";

const config = {
  views: [{ path: "home" }, { path: "bedroom" }],
  dashboard_tweaks: { swipe_search: {}, swipe_views: {}, swipe_sidebar: {} },
};

const phone = await startPhone();
const { tab } = phone;
after(() => phone.browser.close());

const open = async (settings = config) => {
  await phone.open("/lovelace/home", settings);
  await tab.evaluate(() => {
    window.searches = 0;
    // The way Home Assistant listens for it
    window.addEventListener("keydown", (e) => {
      if (e.key === "k" && (e.getModifierState("Control") || e.getModifierState("Meta"))) searches++;
    });
  });
};
const down = (x = 200, y = 300, length = 160) =>
  [0, 0.25, 0.5, 0.75, 1].map((step) => [x + 10 * step, y + length * step]);
const searches = () => tab.evaluate(() => searches);

beforeEach(() => open());

test("swiping down opens search, and nothing else", async () => {
  await phone.swipe(down());
  assert.equal(await searches(), 1);
  assert.equal(await tab.evaluate(() => opened), 0);
  assert.equal(await tab.evaluate(() => location.pathname), "/lovelace/home");
});
test("it works on something that scrolls sideways", async () => {
  await phone.swipe(down(200, 80));
  assert.equal(await searches(), 1);
});
test("a short pull does nothing", async () => {
  await phone.swipe(down(200, 300, 60), { pause: 5 });
  assert.equal(await searches(), 0);
});
test("swiping up scrolls", async () => {
  await phone.swipe(down(200, 600, -300));
  assert.equal(await searches(), 0);
  assert.ok(await tab.evaluate(() => scrollY) > 100);
});
test("halfway down the page it scrolls up", async () => {
  await tab.evaluate(() => scrollTo(0, 400));
  await phone.swipe(down());
  assert.equal(await searches(), 0);
  assert.ok(await tab.evaluate(() => scrollY) < 400);
});
test("right after scrolling to the top it does nothing", async () => {
  await tab.evaluate(async () => {
    scrollTo(0, 400);
    await new Promise(requestAnimationFrame);
    scrollTo(0, 0);
    await new Promise(requestAnimationFrame);
  });
  await phone.swipe(down());
  assert.equal(await searches(), 0);
});
test("swiping sideways still changes the view", async () => {
  await phone.swipe([[300, 400], [240, 410], [180, 420]]);
  assert.equal(await searches(), 0);
  assert.equal(await tab.evaluate(() => location.pathname), "/lovelace/bedroom");
});
test("it does nothing on dashboards that don't list it", async () => {
  await open({ views: config.views });
  await phone.swipe(down());
  assert.equal(await searches(), 0);
});
