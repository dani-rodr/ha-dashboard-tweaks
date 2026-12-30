import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { startPhone } from "./phone.js";

const { browser, tab, open } = await startPhone();
after(() => browser.close());

const hold = (detail) =>
  tab.evaluate((detail) => {
    const app = document.querySelector("home-assistant");
    app.hass = {
      entities: { "light.bulb": { device_id: "bulb" }, "light.group": {}, "light.alone": {}, "light.odd": {} },
      states: {
        "light.group": { attributes: { entity_id: ["light.odd", "light.bulb"] } },
        "light.alone": { attributes: {} },
      },
    };
    let ran = null;
    app.addEventListener("hass-action", (e) => (ran = e.detail.config[`${e.detail.action}_action`]));
    root.dispatchEvent(new CustomEvent("ll-custom", { detail, bubbles: true, composed: true }));
    return ran;
  }, detail);

const bulbPage = { action: "navigate", navigation_path: "/config/devices/device/bulb" };

beforeEach(() => open("/lovelace/home", { views: [{ path: "home" }] }));

test("opens the entity's device", async () => {
  assert.deepEqual(await hold({ open_device: "light.bulb" }), bulbPage);
});
test("opens the first device in a group", async () => {
  assert.deepEqual(await hold({ open_device: "light.group" }), bulbPage);
});
test("shows more-info when there is no device", async () => {
  assert.deepEqual(await hold({ open_device: "light.alone" }), { action: "more-info" });
});
test("leaves other custom actions alone", async () => {
  assert.equal(await hold({ browser_mod: {} }), null);
});
