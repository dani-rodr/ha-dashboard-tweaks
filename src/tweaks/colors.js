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
export function builtInVariables({ active, quiet, cool }) {
  const variables = [];
  if (isHex(active)) {
    const rgb = channels(active);
    const isLight = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 150;
    const accent = [
      "--primary-color", "--accent-color", "--state-active-color",
      "--mdc-theme-primary", "--mdc-theme-secondary",
      "--switch-checked-button-color", "--switch-checked-track-color",
      "--ha-color-primary-40", "--ha-color-primary-50",
    ];
    const onAccent = ["--text-primary-color", "--mdc-theme-on-primary"];
    variables.push(
      ...accent.map((name) => [name, active]),
      ...onAccent.map((name) => [name, isLight ? "#1c1d21" : "#ffffff"]),
      ["--rgb-primary-color", rgb.join(", ")],
      ["--rgb-accent-color", rgb.join(", ")],
    );
  }
  if (isHex(quiet)) variables.push(["--state-inactive-color", quiet]);
  if (isHex(cool)) variables.push(["--state-climate-cool-color", cool]);
  return variables;
}

const assign = (element, variables) => {
  for (const [name, value] of variables) element.style.setProperty(name, value);
};

/** Names the dashboard's colors once, as CSS variables that every card can use. */
export function colors(name) {
  const root = document.documentElement;
  let applied;
  let painted;
  let builtIn = [];

  const apply = (settings) => {
    const saved = JSON.stringify(settings);
    if (saved === applied) return;
    for (const [variable] of colorVariables(JSON.parse(applied ?? "{}"))) {
      root.style.removeProperty(variable);
    }
    assign(root, colorVariables(settings));
    applied = saved;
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
    if (!settings) return;

    const changed = JSON.stringify(settings) !== applied;
    if (changed) {
      apply(settings);
      try {
        localStorage.setItem(storageKey, applied);
      } catch {
        // Private mode
      }
    }
    if (changed || painted !== dashboard.panel) {
      for (const [variable] of builtIn) dashboard.panel.style.removeProperty(variable);
      builtIn = builtInVariables(settings);
      assign(dashboard.panel, builtIn);
      painted = dashboard.panel;
    }
  }, 250);
}
