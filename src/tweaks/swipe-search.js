import { settingsOf } from "../dashboard.js";
import { onSwipe } from "../swipe.js";

/** Opens Home Assistant's search the way its own shortcut does. navbar-card does the same. */
function openSearch() {
  const shortcut = {
    composedPath: () => [document.body],
    defaultPrevented: false,
    preventDefault() {},
  };
  document.querySelector("home-assistant")._showQuickBar(shortcut);
}

/** Swiping up at the end of a view, or from the navbar-card, opens Home Assistant's search. */
export function swipeSearch(name) {
  onSwipe(({ config, root }) => {
    const settings = settingsOf(config, name);
    if (!settings || root.lovelace.editMode) return null;
    return { amount: settings.swipe_amount ?? 12, up: openSearch };
  });
}
