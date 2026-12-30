import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { startPhone } from "./phone.js";

const config = {
  views: [{ path: "home" }, { path: "bedroom" }],
  dashboard_tweaks: { swipe_sidebar: { view: "home", swipe_amount: 15 } },
};

const phone = await startPhone();
const { tab, touch } = phone;
after(() => phone.browser.close());

const open = (path = "/lovelace/home", settings = config, shell) => phone.open(path, settings, shell);

const swipe = async (from, to) => {
  const send = (type, points) =>
    touch.send("Input.dispatchTouchEvent", {
      type, touchPoints: points.map(([x, y]) => ({ x, y })),
    });
  await send("touchStart", [from]);
  for (const step of [0.25, 0.5, 0.75, 1]) {
    await send("touchMove", [[from[0] + (to[0] - from[0]) * step, from[1] + (to[1] - from[1]) * step]]);
  }
  await send("touchEnd", []);
  return tab.evaluate(() => opened);
};

beforeEach(() => open());

test("swiping right opens the sidebar", async () => {
  assert.equal(await swipe([150, 400], [300, 410]), 1);
});
test("swiping left does nothing", async () => {
  assert.equal(await swipe([300, 400], [150, 400]), 0);
});
test("a short swipe does nothing", async () => {
  assert.equal(await swipe([150, 400], [200, 400]), 0);
});
test("scrolling does nothing", async () => {
  assert.equal(await swipe([150, 400], [230, 600]), 0);
});
test("dragging a slider does nothing", async () => {
  assert.equal(await swipe([150, 30], [300, 30]), 0);
});
test("dragging something that scrolls sideways does nothing", async () => {
  assert.equal(await swipe([150, 80], [300, 80]), 0);
});
test("other views do nothing", async () => {
  await open("/lovelace/bedroom");
  assert.equal(await swipe([150, 400], [300, 400]), 0);
});
test("the first view works without its path in the address", async () => {
  await open("/lovelace");
  assert.equal(await swipe([150, 400], [300, 400]), 1);
});
test("dashboards that don't list it do nothing", async () => {
  await open("/lovelace/home", { views: config.views });
  assert.equal(await swipe([150, 400], [300, 400]), 0);
});
test("a wide screen that already shows the sidebar does nothing", async () => {
  await open("/lovelace/home", config, { narrow: false, hass: { dockedSidebar: "docked" } });
  assert.equal(await swipe([150, 400], [300, 400]), 0);
});
