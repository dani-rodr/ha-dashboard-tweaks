import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { startPhone } from "./phone.js";

const phone = await startPhone();
const { tab } = phone;
after(() => phone.browser.close());

const config = (settings) => ({
  views: [{ path: "home" }, { path: "bedroom" }],
  dashboard_tweaks: { align_sections: settings },
});

/** Sections with a 40px title and then grid rows, next to each other on a screen of 768px or more. */
const open = async (rows, { width = 1000, settings = {}, path = "/lovelace/home" } = {}) => {
  await tab.setViewportSize({ width, height: 700 });
  await phone.open(path, config(settings));
  await tab.evaluate((rows) => {
    const view = document.createElement("hui-sections-view");
    root.inner.querySelector("hui-view").prepend(view);
    view.attachShadow({ mode: "open" }).innerHTML =
      `<style>
        .container { display: grid; align-items: start; }
        @media (min-width: 768px) { .container { grid-template-columns: 1fr 1fr; } }
        .card { height: calc(var(--rows) * (var(--ha-section-grid-row-height, 56px) + 8px) - 8px); }
      </style><div class="container">${rows
        .map((n) => `<div class="section"><p style="height:40px;margin:0"></p><div class="card" style="--rows:${n}"></div></div>`)
        .join("")}</div>`;
    window.sections = [...view.shadowRoot.querySelectorAll(".section")];
  }, rows);
  await tab.waitForTimeout(700);
};
const heights = () => tab.evaluate(() => sections.map((s) => Math.round(s.getBoundingClientRect().height)));
const natural = (rows) => 40 + rows * 64 - 8;

beforeEach(() => tab.setViewportSize({ width: 1000, height: 700 }));

test("the shorter section gets as tall as the one next to it", async () => {
  await open([10, 12]);
  assert.deepEqual(await heights(), [natural(12), natural(12)]);
});
test("sections below each other keep their own height", async () => {
  await open([10, 12], { width: 400 });
  assert.deepEqual(await heights(), [natural(10), natural(12)]);
});
test("turning the screen undoes it", async () => {
  await open([10, 12]);
  await tab.setViewportSize({ width: 400, height: 800 });
  await tab.waitForTimeout(700);
  assert.deepEqual(await heights(), [natural(10), natural(12)]);
});
test("it follows a card that changes size", async () => {
  await open([10, 12]);
  await tab.evaluate(() => sections[1].querySelector(".card").style.setProperty("--rows", 9));
  await tab.waitForTimeout(700);
  assert.deepEqual(await heights(), [natural(10), natural(10)]);
});
test("a much shorter section is only stretched a little", async () => {
  await open([2, 12]);
  assert.deepEqual(await heights(), [40 + 2 * (84 + 8) - 8, natural(12)]);
});
test("it leaves other views alone", async () => {
  await open([10, 12], { settings: { views: ["home"] }, path: "/lovelace/bedroom" });
  assert.deepEqual(await heights(), [natural(10), natural(12)]);
});
