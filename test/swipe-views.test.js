import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { startPhone } from "./phone.js";

const config = {
  views: [
    { path: "home" },
    { path: "private", visible: [{ user: "someone-else" }] },
    { path: "bedroom", visible: [{ user: "me" }] },
    { path: "camera", subview: true },
    {},
  ],
  dashboard_tweaks: { swipe_views: {}, swipe_sidebar: { view: "home" } },
};

const phone = await startPhone();
const { tab } = phone;
after(() => phone.browser.close());

const open = async (path, settings = config) => {
  await phone.open(path, settings);
  await tab.evaluate(() => {
    root.hass.user = { id: "me" };
    window.moves = 0;
    window.addEventListener("location-changed", () => moves++);
  });
};
const path = () => tab.evaluate(() => location.pathname);
const LEFT = [[300, 400], [260, 400], [220, 400], [180, 400]];
const RIGHT = [...LEFT].reverse();

beforeEach(() => open("/lovelace/bedroom"));

test("swiping left opens the next view and skips subviews", async () => {
  await phone.swipe(LEFT);
  assert.equal(await path(), "/lovelace/4");
  assert.equal(await tab.evaluate(() => moves), 1);
});
test("swiping right opens the previous view and skips views of other people", async () => {
  await phone.swipe(RIGHT);
  assert.equal(await path(), "/lovelace/home");
});
test("it stops at the last view", async () => {
  await open("/lovelace/4");
  await phone.swipe(LEFT);
  assert.equal(await path(), "/lovelace/4");
});
test("on the first view, swiping right opens only the sidebar", async () => {
  await open("/lovelace/home");
  await phone.swipe(RIGHT);
  assert.equal(await path(), "/lovelace/home");
  assert.equal(await tab.evaluate(() => opened), 1);
});
test("several swipes in a row all count", async () => {
  await open("/lovelace/home");
  await phone.swipe(LEFT, { pause: 10 });
  await phone.swipe(LEFT, { pause: 10 });
  await phone.swipe(RIGHT, { pause: 10 });
  assert.equal(await path(), "/lovelace/bedroom");
});
test("a swipe that starts a little steep and ends in an arc counts", async () => {
  await phone.swipe([[300, 400], [284, 418], [240, 450], [190, 520], [170, 560]]);
  assert.equal(await path(), "/lovelace/4");
});
test("a short flick counts, a slow short drag doesn't", async () => {
  await phone.swipe([[300, 400], [280, 400], [255, 400]], { pause: 150 });
  assert.equal(await path(), "/lovelace/bedroom");
  await phone.swipe([[300, 400], [280, 400], [255, 400]], { pause: 5 });
  assert.equal(await path(), "/lovelace/4");
});
test("a swipe counts when its card redraws halfway", async () => {
  await phone.swipe([[300, 200], [260, 200], [220, 200], [180, 200]], {
    during: () => tab.evaluate(() => root.inner.querySelector("#redraws")?.remove()),
  });
  assert.equal(await path(), "/lovelace/4");
});
test("scrolling still works and opens nothing", async () => {
  await phone.swipe([[200, 600], [190, 560], [170, 500], [140, 400], [100, 300]]);
  assert.equal(await path(), "/lovelace/bedroom");
  assert.ok(await tab.evaluate(() => scrollY) > 100);
});
test("dragging a slider opens nothing", async () => {
  await phone.swipe([[300, 30], [200, 30], [100, 30]]);
  assert.equal(await path(), "/lovelace/bedroom");
});
test("it does nothing while editing", async () => {
  await tab.evaluate(() => (root.lovelace.editMode = true));
  await phone.swipe(LEFT);
  assert.equal(await path(), "/lovelace/bedroom");
});
test("it does nothing on dashboards that don't list it", async () => {
  await open("/lovelace/bedroom", { views: config.views });
  await phone.swipe(LEFT);
  assert.equal(await path(), "/lovelace/bedroom");
});
