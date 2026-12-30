import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startPhone } from "./phone.js";

const { browser, tab, open } = await startPhone();
after(() => browser.close());

const yellow = { active: "#FDD835", idle: "#E4E4E7", cool: "#5AA9E6" };
const listed = (colors) => ({ views: [{ path: "home" }], dashboard_tweaks: { colors } });
const read = (where, name) =>
  tab.evaluate(([where, name]) => {
    const app = document.querySelector("home-assistant");
    const element = { page: document.documentElement, dashboard: panel, popup: app.shadowRoot.querySelector("#popup") ?? app }[where];
    return getComputedStyle(element).getPropertyValue(name);
  }, [where, name]);

test("every color becomes a variable for the whole page, popups included", async () => {
  await open("/lovelace/home", listed(yellow));
  await tab.waitForTimeout(500);
  assert.equal(await read("page", "--dash-active"), "#FDD835");
  assert.equal(await read("page", "--rgb-dash-active"), "253, 216, 53");
});

test("Home Assistant's own colors change on the dashboard and its popups", async () => {
  await tab.evaluate(() => {
    const popup = document.createElement("div");
    popup.id = "popup";
    document.querySelector("home-assistant").shadowRoot.append(popup);
  });
  assert.equal(await read("popup", "--primary-color"), "#FDD835");
  assert.equal(await read("dashboard", "--primary-color"), "#FDD835");
  assert.equal(await read("dashboard", "--text-primary-color"), "#1c1d21");
  assert.equal(await read("dashboard", "--state-inactive-color"), "#E4E4E7");
  assert.equal(await read("dashboard", "--state-climate-cool-color"), "#5AA9E6");
  assert.equal(await read("page", "--primary-color"), "");
});

test("other pages keep Home Assistant's own colors", async () => {
  await tab.evaluate(() => panel.remove());
  await tab.waitForTimeout(500);
  assert.equal(await read("popup", "--primary-color"), "");
});

test("the last colors are there before the dashboard is", async () => {
  await open("/lovelace/home", { views: [] });
  assert.equal(await read("page", "--dash-active"), "#FDD835");
});

test("an edited color takes over and a removed one disappears", async () => {
  await tab.evaluate((config) => (root.lovelace = { ...root.lovelace, config }), listed({ active: "#112233" }));
  await tab.waitForTimeout(500);
  assert.equal(await read("page", "--dash-active"), "#112233");
  assert.equal(await read("page", "--dash-idle"), "");
  assert.equal(await read("dashboard", "--text-primary-color"), "#ffffff");
  assert.equal(await read("dashboard", "--state-inactive-color"), "");
});

test("a value that isn't a color is skipped", async () => {
  await open("/lovelace/home", listed({ active: "yellowish", good: "#5DBB6A" }));
  await tab.waitForTimeout(500);
  assert.equal(await read("page", "--dash-active"), "");
  assert.equal(await read("page", "--dash-good"), "#5DBB6A");
  assert.equal(await read("dashboard", "--primary-color"), "");
});
