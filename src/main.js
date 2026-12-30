import { version } from "../package.json";
import { editHeader } from "./tweaks/edit-header.js";
import { openDevice } from "./tweaks/open-device.js";
import { poster } from "./tweaks/poster.js";
import { swipeSidebar } from "./tweaks/swipe-sidebar.js";

// Every tweak listens all the time, but does nothing until a dashboard lists it
// under `dashboard_tweaks` or a card names it in an action.
const tweaks = {
  edit_header: editHeader,
  open_device: openDevice,
  poster,
  swipe_sidebar: swipeSidebar,
};

for (const [name, start] of Object.entries(tweaks)) {
  try {
    start(name);
  } catch (error) {
    console.error(`dashboard-tweaks: ${name} failed to start`, error);
  }
}

console.info(`dashboard-tweaks ${version}`);
