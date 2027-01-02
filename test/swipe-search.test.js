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
    window.taps = 0;
    ha._showQuickBar = (e) => e.composedPath()[0] === document.body && searches++;
    root.inner.querySelector("navbar-card").addEventListener("click", () => taps++);
  });
};
const up = (x = 200, y = 500, length = 160) =>
  [0, 0.25, 0.5, 0.75, 1].map((step) => [x + 10 * step, y - length * step]);
const searches = () => tab.evaluate(() => searches);
/** Scrolls to the end of the page and rests there. */
const toEnd = () =>
  tab.evaluate(async () => {
    scrollTo(0, 99999);
    await new Promise((resolve) => setTimeout(resolve, 700));
  });

beforeEach(() => open());

test("swiping up at the end of the page opens search, and nothing else", async () => {
  await toEnd();
  await phone.swipe(up());
  assert.equal(await searches(), 1);
  assert.equal(await tab.evaluate(() => opened), 0);
  assert.equal(await tab.evaluate(() => location.pathname), "/lovelace/home");
});
test("it works anywhere on a page that fits the screen", async () => {
  await tab.evaluate(() => (root.inner.querySelector("hui-view").style.height = "700px"));
  await phone.swipe(up(200, 400));
  assert.equal(await searches(), 1);
});
test("from the dock it works without scrolling first, and taps nothing", async () => {
  await phone.swipe(up(200, 770));
  assert.equal(await searches(), 1);
  assert.equal(await tab.evaluate(() => taps), 0);
  assert.equal(await tab.evaluate(() => scrollY), 0);
});
test("further up the page it scrolls", async () => {
  await phone.swipe(up(200, 600, 300));
  assert.equal(await searches(), 0);
  assert.ok(await tab.evaluate(() => scrollY) > 100);
});
test("right after scrolling to the end it does nothing", async () => {
  await tab.evaluate(async () => {
    scrollTo(0, 99999);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await phone.swipe(up());
  assert.equal(await searches(), 0);
});
test("a short swipe does nothing", async () => {
  await toEnd();
  await phone.swipe(up(200, 500, 60), { pause: 5 });
  assert.equal(await searches(), 0);
});
test("swiping down scrolls", async () => {
  await toEnd();
  const end = await tab.evaluate(() => scrollY);
  await phone.swipe(up(200, 300, -300));
  assert.equal(await searches(), 0);
  assert.ok(await tab.evaluate(() => scrollY) < end);
});
test("swiping sideways still changes the view", async () => {
  await phone.swipe([[300, 400], [240, 410], [180, 420]]);
  assert.equal(await searches(), 0);
  assert.equal(await tab.evaluate(() => location.pathname), "/lovelace/bedroom");
});
test("it does nothing on dashboards that don't list it", async () => {
  await open({ views: config.views });
  await toEnd();
  await phone.swipe(up());
  assert.equal(await searches(), 0);
});
