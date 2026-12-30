import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startPhone } from "./phone.js";

const { browser, tab, open } = await startPhone();
after(() => browser.close());

const entity = "input_boolean.hide_header";
const listed = { views: [{ path: "home" }], dashboard_tweaks: { edit_header: { entity } } };

const setEditMode = async (editMode) => {
  await tab.evaluate((editMode) => (root.lovelace = { ...root.lovelace, editMode }), editMode);
  await tab.waitForTimeout(1200);
  return tab.evaluate(() => calls);
};

const show = ["input_boolean", "turn_off", { entity_id: entity }];
const hide = ["input_boolean", "turn_on", { entity_id: entity }];

test("shows the header while editing and hides it afterwards, once each", async () => {
  await open("/lovelace/home", listed);
  assert.deepEqual(await setEditMode(false), []);
  assert.deepEqual(await setEditMode(true), [show]);
  assert.deepEqual(await setEditMode(false), [show, hide]);
});

test("leaving the dashboard while editing doesn't hide it", async () => {
  await open("/lovelace/home", listed);
  await setEditMode(true);
  await tab.evaluate(() => panel.remove());
  await tab.waitForTimeout(1200);
  assert.deepEqual(await tab.evaluate(() => calls), [show]);
});

test("dashboards that don't list it do nothing", async () => {
  await open("/lovelace/home", { views: listed.views });
  assert.deepEqual(await setEditMode(true), []);
});
