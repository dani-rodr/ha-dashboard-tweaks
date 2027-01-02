import { settingsOf } from "../dashboard.js";
import { onSwipe } from "../swipe.js";

/** Presses Home Assistant's own shortcut for search: Ctrl+K, or Cmd+K on Apple devices. */
function openSearch() {
  const isApple = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "k",
      [isApple ? "metaKey" : "ctrlKey"]: true,
      bubbles: true,
      cancelable: true,
    }),
  );
}

/** Swiping down at the top of a view opens Home Assistant's search. */
export function swipeSearch(name) {
  onSwipe(({ config, root }) => {
    const settings = settingsOf(config, name);
    if (!settings || root.lovelace.editMode) return null;
    return { amount: settings.swipe_amount ?? 12, down: openSearch };
  });
}
