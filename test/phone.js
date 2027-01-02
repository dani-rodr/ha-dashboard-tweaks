import { readFile } from "node:fs/promises";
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
  window.panel = nest(main.inner, "ha-panel-lovelace");
  window.root = nest(panel.inner, "hui-root");
  const view = document.createElement("hui-view");
  view.style = "display:block;height:1600px";
  view.innerHTML = '<input id="slider" type="range" style="display:block;width:100%;height:60px;margin:0">'
    + '<div id="scroller" style="height:60px;overflow-x:auto"><div style="width:2000px;height:50px"></div></div>';
  root.inner.append(view);
  view.insertAdjacentHTML("beforeend", '<div id="redraws" style="height:200px"></div>');
  view.insertAdjacentHTML("beforeend", '<navbar-card style="position:fixed;bottom:0;left:0;right:0;height:60px"></navbar-card>');
  window.opened = 0;
  main.addEventListener("hass-toggle-menu", (e) => { if (e.detail?.open) opened++; });
</script></body>`;

/** A phone-sized page that opens a stand-in dashboard and loads the build. */
export async function startPhone() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
  const context = await browser.newContext({
    viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true,
  });
  await context.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: page }));
  const tab = await context.newPage();

  const open = async (path, config, shell = { narrow: true }) => {
    await tab.goto(`http://ha.test${path}`);
    await tab.evaluate(([config, shell]) => {
      window.calls = [];
      root.hass = { callService: (...call) => calls.push(call) };
      root.lovelace = { config, editMode: false };
      Object.assign(main, shell);
    }, [config, shell]);
    await tab.addScriptTag({ content: bundle, type: "module" });
  };

  const touch = await context.newCDPSession(tab);
  const send = (type, points) =>
    touch.send("Input.dispatchTouchEvent", {
      type, touchPoints: points.map(([x, y]) => ({ x, y })),
    });
  /** Drags a finger through the points. `pause` is the time in ms between two of them. */
  const swipe = async (points, { pause = 60, during } = {}) => {
    await send("touchStart", [points[0]]);
    for (const point of points.slice(1)) {
      await new Promise((resolve) => setTimeout(resolve, pause));
      await send("touchMove", [point]);
      await during?.();
    }
    await send("touchEnd", []);
  };
  return { browser, tab, open, swipe };
}
