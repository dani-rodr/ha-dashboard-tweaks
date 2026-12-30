import { openDashboard, settingsOf } from "../dashboard.js";

/** Shows a hidden header while the dashboard is being edited, and hides it again afterwards. */
export function editHeader(name) {
  let editing = false;

  // Home Assistant sends no event when edit mode starts or ends
  setInterval(() => {
    const dashboard = openDashboard();
    const settings = dashboard && settingsOf(dashboard.config, name);
    if (!settings?.entity || dashboard.editMode === editing) return;

    editing = dashboard.editMode;
    dashboard.hass.callService("input_boolean", editing ? "turn_off" : "turn_on", {
      entity_id: settings.entity,
    });
  }, 500);
}
