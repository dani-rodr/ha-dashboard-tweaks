import { isOpenView, settingsOf } from "../dashboard.js";
import { onSwipe } from "../swipe.js";

/** The sidebar is already on screen, so there is nothing to open. */
const isSidebarShown = ({ narrow, hass }) =>
  !narrow && hass?.dockedSidebar !== "always_hidden" && !hass?.kioskMode;

/** Swiping right on one view opens Home Assistant's sidebar. */
export function swipeSidebar(name) {
  onSwipe(({ config, main }) => {
    const settings = settingsOf(config, name);
    if (!settings || !isOpenView(config, settings.view ?? 0) || isSidebarShown(main)) return null;
    return {
      amount: settings.swipe_amount ?? 15,
      right: () =>
        main.dispatchEvent(new CustomEvent("hass-toggle-menu", { detail: { open: true } })),
    };
  });
}
