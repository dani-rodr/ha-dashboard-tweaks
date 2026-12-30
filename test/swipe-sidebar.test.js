import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { chromium } from "playwright-core";

const bundle = await readFile(new URL("../dist/ha-dashboard-tweaks.js", import.meta.url), "utf8");

// The same nesting of shadow roots as Home Assistant
const page = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><script>
  const nest = (parent, tag) => {
    const el = document.createElement(tag);
    parent.append(el);
    return Object.assign(el, { inner: el.attachShadow?.({ mode: "open" }) });
  };
  const ha = nest(document.body, "home-assistant");
  window.main = nest(ha.inner, "home-assistant-main");
  window.root = nest(main.inner, "hui-root");
  const view = document.createElement("hui-view");
  view.style = "display:block;height:800px;touch-action:pan-y";
  view.innerHTML = '<input id="slider" type="range" style="display:block;width:100%;height:60px;margin:0">'
    + '<div id="scroller" style="height:60px;overflow-x:auto"><div style="width:2000px;height:50px"></div></div>';
  root.inner.append(view);
  window.opened = 0;
  main.addEventListener("hass-toggle-menu", (e) => { if (e.detail?.open) opened++; });
</script></body>`;

const config = {
  views: [{ path: "home" }, { path: "bedroom" }],
  dashboard_tweaks: { swipe_sidebar: { view: "home", swipe_amount: 15 } },
};

let browser, tab, touch;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true,
  });
  await context.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: page }));
  tab = await context.newPage();
  touch = await context.newCDPSession(tab);
});
after(() => browser.close());

const open = async (path = "/lovelace/home", settings = config, shell = { narrow: true }) => {
  await tab.goto(`http://ha.test${path}`);
  await tab.evaluate(([config, shell]) => {
    root.lovelace = { config };
    Object.assign(main, shell);
  }, [settings, shell]);
  await tab.addScriptTag({ content: bundle, type: "module" });
};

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
