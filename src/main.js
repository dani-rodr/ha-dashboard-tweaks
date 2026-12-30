import { version } from "../package.json";
import { editHeader } from "./tweaks/edit-header.js";
import { swipeSidebar } from "./tweaks/swipe-sidebar.js";

// Every tweak listens all the time, but does nothing on a dashboard that
// doesn't list it under `dashboard_tweaks`.
const tweaks = { edit_header: editHeader, swipe_sidebar: swipeSidebar };

for (const [name, start] of Object.entries(tweaks)) {
  try {
    start(name);
  } catch (error) {
    console.error(`dashboard-tweaks: ${name} failed to start`, error);
  }
}

console.info(`dashboard-tweaks ${version}`);
