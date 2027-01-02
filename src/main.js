import { version } from "../package.json";
import { alignSections } from "./tweaks/align-sections.js";
import { colors } from "./tweaks/colors.js";
import { editHeader } from "./tweaks/edit-header.js";
import { nowPlaying } from "./tweaks/now-playing.js";
import { openDevice } from "./tweaks/open-device.js";
import { sliderCard } from "./tweaks/slider-card.js";
import { swipeSidebar } from "./tweaks/swipe-sidebar.js";
import { swipeViews } from "./tweaks/swipe-views.js";

// Every tweak listens all the time, but does nothing until a dashboard lists it
// under `dashboard_tweaks` or a card uses it.
const tweaks = {
  align_sections: alignSections,
  colors,
  edit_header: editHeader,
  now_playing: nowPlaying,
  open_device: openDevice,
  slider_card: sliderCard,
  swipe_sidebar: swipeSidebar,
  swipe_views: swipeViews,
};

for (const [name, start] of Object.entries(tweaks)) {
  try {
    start(name);
  } catch (error) {
    console.error(`dashboard-tweaks: ${name} failed to start`, error);
  }
}

console.info(`dashboard-tweaks ${version}`);
