/** The entity's own device, or for a group the first one among its members. */
function deviceOf(hass, entity) {
  const device = hass.entities?.[entity]?.device_id;
  if (device) return device;
  const members = hass.states[entity]?.attributes.entity_id;
  if (!Array.isArray(members)) return undefined;
  return members.map((member) => hass.entities?.[member]?.device_id).find(Boolean);
}

/** Cards with `action: fire-dom-event` and `open_device: <entity>` open that entity's device page. */
export function openDevice(name) {
  window.addEventListener("ll-custom", (event) => {
    const entity = event.detail?.[name];
    const app = document.querySelector("home-assistant");
    if (!entity || !app?.hass) return;

    const device = deviceOf(app.hass, entity);
    const tap_action = device
      ? { action: "navigate", navigation_path: `/config/devices/device/${device}` }
      : { action: "more-info" };
    // Home Assistant runs the action, so going back works as with any other link
    app.dispatchEvent(
      new CustomEvent("hass-action", { detail: { config: { entity, tap_action }, action: "tap" } })
    );
  });
}
