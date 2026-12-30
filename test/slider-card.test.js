import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startPhone } from "./phone.js";

const { browser, tab, open } = await startPhone();
after(() => browser.close());

const light = (state, brightness) => ({ state, attributes: { brightness } });
const tv = (volume_level, is_volume_muted) => ({ state: "on", attributes: { volume_level, is_volume_muted } });

const show = async (states) => {
  await open("/lovelace/home", { views: [] });
  await tab.evaluate(() => customElements.whenDefined("dashboard-slider-card"));
  await tab.evaluate((states) => {
    window.card = document.createElement("dashboard-slider-card");
    card.setConfig({
      sliders: [
        { entity: "light.screen", name: "Brightness" },
        { entity: "media_player.tv", name: "Volume" },
      ],
    });
    window.setStates = (states) => (card.hass = { states, callService: (...call) => calls.push(call) });
    setStates(states);
    document.body.append(card);
  }, states);
};
const texts = () =>
  tab.evaluate(() => [...card.shadowRoot.querySelectorAll(".value")].map((e) => e.textContent));
const drag = (index, value) =>
  tab.evaluate(([index, value]) => {
    const slider = card.shadowRoot.querySelectorAll("ha-control-slider")[index];
    slider.dispatchEvent(new CustomEvent("value-changed", { detail: { value } }));
  }, [index, value]);
const press = (index) =>
  tab.evaluate((index) => card.shadowRoot.querySelectorAll("button")[index].click(), index);
const calls = () => tab.evaluate(() => window.calls);

test("shows brightness and volume in percent", async () => {
  await show({ "light.screen": light("on", 128), "media_player.tv": tv(0.35, false) });
  assert.deepEqual(await texts(), ["50%", "35%"]);
});

test("sends what the slider was set to", async () => {
  await drag(0, 80);
  await drag(1, 20);
  assert.deepEqual(await calls(), [
    ["light", "turn_on", { entity_id: "light.screen", brightness_pct: 80 }],
    ["media_player", "volume_set", { entity_id: "media_player.tv", volume_level: 0.2 }],
  ]);
  assert.deepEqual(await texts(), ["80%", "20%"]);
});

test("an answer from the device replaces what was sent", async () => {
  const states = { "light.screen": light("on", 191), "media_player.tv": tv(0.25, false) };
  await tab.evaluate((states) => setStates(states), states);
  assert.deepEqual(await texts(), ["75%", "25%"]);
});

test("the buttons toggle the light and the mute", async () => {
  await show({ "light.screen": light("on", 128), "media_player.tv": tv(0.35, true) });
  assert.deepEqual(await texts(), ["50%", "Muted"]);
  await press(0);
  await press(1);
  assert.deepEqual(await calls(), [
    ["light", "toggle", { entity_id: "light.screen" }],
    ["media_player", "volume_mute", { entity_id: "media_player.tv", is_volume_muted: false }],
  ]);
});

test("a media player that is off can't be changed", async () => {
  await show({ "light.screen": light("off"), "media_player.tv": { state: "off", attributes: {} } });
  const disabled = await tab.evaluate(() =>
    [...card.shadowRoot.querySelectorAll("button")].map((button) => button.disabled));
  assert.deepEqual(disabled, [false, true]);
  assert.deepEqual(await texts(), ["Off", "Off"]);
});
