import { isOpenView, openDashboard, settingsOf } from "../dashboard.js";

const ROW_HEIGHT = "--ha-section-grid-row-height";
const DEFAULT_ROW_HEIGHT = 56;
// Taller than this, cards look stretched, so a much shorter section keeps a gap below it
const LIMIT = 1.5;

const heightOf = (section) => section.getBoundingClientRect().height;

/** The sections that are next to each other, per row. */
function rowsOf(sections) {
  const rows = new Map();
  for (const section of sections) {
    const { top, height } = section.getBoundingClientRect();
    if (height > 0) rows.set(Math.round(top), [...(rows.get(Math.round(top)) ?? []), section]);
  }
  return [...rows.values()];
}

/** Makes the grid rows of the shorter sections taller, until they end where the longest one does. */
function align(sections) {
  for (const section of sections) section.style.removeProperty(ROW_HEIGHT);
  for (const row of rowsOf(sections)) {
    const target = Math.max(...row.map(heightOf));
    for (const section of row) {
      const missing = target - heightOf(section);
      if (missing < 1) continue;
      const base =
        parseFloat(getComputedStyle(section).getPropertyValue(ROW_HEIGHT)) || DEFAULT_ROW_HEIGHT;
      // Titles and chips have a height of their own, so see what one pixel per row adds
      const before = heightOf(section);
      section.style.setProperty(ROW_HEIGHT, `${base + 1}px`);
      const gain = heightOf(section) - before;
      if (gain > 0) {
        const height = Math.min(base + missing / gain, base * LIMIT);
        section.style.setProperty(ROW_HEIGHT, `${height}px`);
      } else {
        section.style.removeProperty(ROW_HEIGHT);
      }
    }
  }
}

/** Sections next to each other end at the same height. */
export function alignSections(name) {
  let last = "";
  const layoutOf = (sections) =>
    JSON.stringify(
      sections.map((section) => {
        const { left, top, width, height } = section.getBoundingClientRect();
        return [left, top + window.scrollY, width, height].map(Math.round);
      }),
    );

  // A section can change when a card appears, the screen turns or another view opens
  setInterval(() => {
    const dashboard = openDashboard();
    const settings = dashboard && settingsOf(dashboard.config, name);
    if (!settings || dashboard.editMode) return;
    if (settings.views && !settings.views.some((view) => isOpenView(dashboard.config, view))) return;

    const view = dashboard.root.shadowRoot.querySelector("hui-view hui-sections-view");
    const sections = [...(view?.shadowRoot?.querySelectorAll(".section") ?? [])];
    if (!sections.length || layoutOf(sections) === last) return;
    align(sections);
    last = layoutOf(sections);
  }, 500);
}
