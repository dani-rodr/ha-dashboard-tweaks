import { openViewIndex, settingsOf } from "../dashboard.js";
import { onSwipe } from "../swipe.js";

const canOpen = (view, user) =>
  !view.subview &&
  (Array.isArray(view.visible)
    ? view.visible.some((each) => each.user === user?.id)
    : view.visible !== false);

/** The path of the next view this user can open, or null at the end. */
function nextView({ views }, from, step, user) {
  for (let index = from + step; views[index]; index += step) {
    if (canOpen(views[index], user)) return views[index].path || String(index);
  }
  return null;
}

/** The parts of a view that slide in. A navbar-card stays in place. */
function partsOf(view) {
  const sections = view?.querySelector("hui-sections-view")?.shadowRoot;
  return [...(sections?.querySelectorAll(".section, hui-view-header") ?? [])].filter(
    (part) =>
      !part
        .querySelector("hui-section")
        ?.config?.cards?.some((card) => card.type === "custom:navbar-card"),
  );
}

function slideIn(root, before, step) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let frames = 0;
  const look = () => {
    const view = root.shadowRoot.querySelector("hui-view");
    const parts = view === before ? [] : partsOf(view);
    if (!parts.length && ++frames < 15) return requestAnimationFrame(look);
    for (const part of parts) {
      part.animate(
        [{ opacity: 0, transform: `translateX(${step * 24}px)` }, { opacity: 1, transform: "none" }],
        { duration: 180, easing: "ease-out" },
      );
    }
  };
  look();
}

/** Swiping left or right opens the next or previous view. */
export function swipeViews(name) {
  onSwipe(({ config, root }) => {
    const settings = settingsOf(config, name);
    const from = openViewIndex(config);
    if (!settings || root.lovelace.editMode || !config.views?.[from] || config.views[from].subview) {
      return null;
    }
    const open = (step) => () => {
      const path = nextView(config, from, step, root.hass?.user);
      if (path === null) return;
      const before = root.shadowRoot.querySelector("hui-view");
      const dashboard = window.location.pathname.split("/")[1];
      window.history.pushState(null, "", `/${dashboard}/${path}`);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      slideIn(root, before, step);
    };
    return { amount: settings.swipe_amount ?? 15, left: open(1), right: open(-1) };
  });
}
