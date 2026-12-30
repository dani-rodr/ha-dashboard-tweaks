import { openDashboard, settingsOf } from "../dashboard.js";

const storageKey = "dashboard-tweaks-colors";
const isHex = (value) => /^#[0-9a-f]{6}$/i.test(value);
const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** `--dash-<name>` for styles, and `--rgb-dash-<name>` for cards that want "r, g, b". */
export function colorVariables(colors) {
  return Object.entries(colors)
    .filter(([, value]) => isHex(value))
    .flatMap(([name, value]) => [
      [`--dash-${name}`, value],
      [`--rgb-dash-${name}`, channels(value).join(", ")],
    ]);
}

/** Home Assistant's own colors, so its cards, sliders, toggles and buttons match. */
export function builtInVariables({ active, idle, cool }) {
  const variables = [];
  if (isHex(active)) {
    const rgb = channels(active);
    const isLight = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 150;
    const accent = [
      "--primary-color", "--accent-color", "--state-active-color",
      "--mdc-theme-primary", "--mdc-theme-secondary",
      "--switch-checked-button-color", "--switch-checked-track-color",
      "--state-light-active-color", "--state-light-on-color",
      "--ha-color-primary-40", "--ha-color-primary-50",
      "--ha-color-on-primary-normal", "--ha-color-on-primary-quiet",
      "--ha-color-fill-primary-loud-resting", "--ha-color-fill-primary-loud-hover",
      "--wa-color-brand-on-normal", "--wa-color-brand-on-quiet", "--wa-color-brand-fill-loud",
    ];
    const onAccent = [
      "--text-primary-color", "--mdc-theme-on-primary",
      "--ha-color-on-primary-loud", "--wa-color-brand-on-loud",
    ];
    const tints = {
      "--ha-color-fill-primary-normal-resting": 15, "--wa-color-brand-fill-normal": 15,
      "--ha-color-fill-primary-normal-hover": 25, "--ha-color-fill-primary-normal-active": 25,
      "--ha-color-fill-primary-quiet-resting": 8, "--wa-color-brand-fill-quiet": 8,
      "--ha-color-fill-primary-quiet-hover": 15, "--ha-color-fill-primary-quiet-active": 15,
    };
    variables.push(
      ...accent.map((name) => [name, active]),
      ...onAccent.map((name) => [name, isLight ? "#1c1d21" : "#ffffff"]),
      ...Object.entries(tints).map(([name, percent]) => [
        name, `rgba(${rgb.join(", ")}, ${percent / 100})`,
      ]),
      ["--rgb-primary-color", rgb.join(", ")],
      ["--rgb-accent-color", rgb.join(", ")],
    );
  }
  if (isHex(idle)) variables.push(["--state-inactive-color", idle]);
  if (isHex(cool)) variables.push(["--state-climate-cool-color", cool]);
  return variables;
}

/** Names the dashboard's colors once, as CSS variables that every card can use. */
export function colors(name) {
  const root = document.documentElement;
  const builtIn = new CSSStyleSheet();
  let applied;
  let styled = "";

  const apply = (settings) => {
    const next = JSON.stringify(settings);
    if (next === applied) return false;
    for (const [variable] of colorVariables(JSON.parse(applied ?? "{}"))) {
      root.style.removeProperty(variable);
    }
    for (const [variable, value] of colorVariables(settings)) {
      root.style.setProperty(variable, value);
    }
    applied = next;
    return true;
  };

  // The last colors, so cards don't flash without them while the dashboard loads
  try {
    apply(JSON.parse(localStorage.getItem(storageKey)) ?? {});
  } catch {
    // Nothing usable saved
  }

  setInterval(() => {
    const dashboard = openDashboard();
    const settings = dashboard && settingsOf(dashboard.config, name);

    // On the app itself, because popups open next to the dashboard and not inside it
    const variables = settings ? builtInVariables(settings) : [];
    const style = `:host { ${variables.map(([key, value]) => `${key}: ${value};`).join(" ")} }`;
    if (style !== styled) {
      const app = document.querySelector("home-assistant")?.shadowRoot;
      if (!app) return;
      if (!app.adoptedStyleSheets.includes(builtIn)) app.adoptedStyleSheets.push(builtIn);
      builtIn.replaceSync(style);
      styled = style;
    }

    if (settings && apply(settings)) {
      try {
        localStorage.setItem(storageKey, applied);
      } catch {
        // Private mode
      }
    }
  }, 250);
}
