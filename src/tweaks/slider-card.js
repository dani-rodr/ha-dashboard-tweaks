const cardType = "dashboard-slider-card";

/** What a slider reads and sends for each kind of entity. */
const kinds = {
  light: {
    icons: ["mdi:lightbulb", "mdi:lightbulb-off"],
    percent: ({ state, attributes }) =>
      state === "on" ? Math.max(1, Math.round((attributes.brightness ?? 0) / 2.55)) : undefined,
    isOn: ({ state }) => state === "on",
    canSlide: ({ state }) => state !== "unavailable",
    canToggle: ({ state }) => state !== "unavailable",
    offText: () => "Off",
    slide: (percent) =>
      percent > 0 ? ["light", "turn_on", { brightness_pct: percent }] : ["light", "turn_off", {}],
    toggle: () => ["light", "toggle", {}],
  },
  media_player: {
    icons: ["mdi:volume-high", "mdi:volume-off"],
    percent: ({ attributes }) =>
      attributes.volume_level === undefined ? undefined : Math.round(attributes.volume_level * 100),
    isOn: ({ attributes }) => attributes.volume_level !== undefined && !attributes.is_volume_muted,
    canSlide: ({ attributes }) => attributes.volume_level !== undefined,
    canToggle: ({ attributes }) => attributes.is_volume_muted !== undefined,
    offText: ({ attributes }) => (attributes.is_volume_muted ? "Muted" : "Off"),
    slide: (percent) => ["media_player", "volume_set", { volume_level: percent / 100 }],
    toggle: ({ attributes }) => [
      "media_player", "volume_mute", { is_volume_muted: !attributes.is_volume_muted },
    ],
  },
};

const styles = `
  :host { display: block; }
  .sliders { display: flex; justify-content: space-evenly; gap: 16px; padding: 8px 0 16px; }
  .slider { display: flex; flex-direction: column; align-items: center; }
  .value { font-size: 32px; line-height: 1.2; }
  .name { font-size: 14px; font-weight: 500; margin: 2px 0 20px; color: var(--secondary-text-color); }
  ha-control-slider {
    height: 45vh; min-height: 200px; max-height: 320px;
    --control-slider-thickness: 130px;
    --control-slider-border-radius: 36px;
    --control-slider-color: var(--state-active-color, var(--primary-color));
    --control-slider-background: var(--state-active-color, var(--primary-color));
    --control-slider-background-opacity: 0.2;
  }
  .off ha-control-slider {
    --control-slider-color: color-mix(in srgb, var(--state-inactive-color) 40%, transparent);
    --control-slider-background: var(--state-inactive-color);
  }
  button {
    width: 48px; height: 48px; margin-top: 20px; padding: 0; border: none; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; cursor: pointer;
    color: var(--state-active-color, var(--primary-color));
    background: color-mix(in srgb, currentColor 20%, transparent);
  }
  .off button {
    color: var(--primary-text-color);
    background: color-mix(in srgb, currentColor 10%, transparent);
  }
  button:disabled { opacity: 0.4; cursor: default; }
`;

/** Home Assistant loads its slider together with the cards that have one. */
async function loadSlider() {
  if (customElements.get("ha-control-slider")) return;
  const helpers = await window.loadCardHelpers?.();
  helpers?.createCardElement({
    type: "tile",
    entity: "light.none",
    features: [{ type: "light-brightness" }],
  });
}

class SliderCard extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config.sliders) || !config.sliders.length) {
      throw new Error("List at least one entity under sliders");
    }
    for (const { entity } of config.sliders) {
      if (!kinds[entity?.split(".")[0]]) throw new Error(`${entity} is not a light or media player`);
    }
    this._config = config;
    this._build();
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    for (const column of this._columns ?? []) this._update(column);
  }

  getCardSize() {
    return 8;
  }

  _build() {
    loadSlider();
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${styles}</style><div class="sliders"></div>`;
    this._columns = this._config.sliders.map((options) => {
      const element = document.createElement("div");
      element.className = "slider";
      element.innerHTML = `<div class="value"></div><div class="name"></div>
        <ha-control-slider vertical show-handle min="0" max="100"></ha-control-slider>
        <button><ha-icon></ha-icon></button>`;
      root.querySelector(".sliders").append(element);

      const [value, name, slider, button] = element.children;
      const column = { options, element, value, name, slider, button, icon: button.firstChild };
      column.kind = kinds[options.entity.split(".")[0]];

      slider.addEventListener("slider-moved", ({ detail }) => {
        if (detail.value !== undefined) value.textContent = `${Math.round(detail.value)}%`;
      });
      slider.addEventListener("value-changed", ({ detail }) => {
        const percent = Math.round(detail.value);
        if (Number.isNaN(percent)) return;
        // Stay where it was let go until the device answers
        column.sent = { percent, state: this._hass.states[options.entity] };
        setTimeout(() => {
          column.sent = undefined;
          this._update(column);
        }, 3000);
        this._call(options.entity, column.kind.slide(percent));
        this._update(column);
      });
      button.addEventListener("click", () => {
        const state = this._hass.states[options.entity];
        this._call(options.entity, column.kind.toggle(state));
      });
      return column;
    });
  }

  _call(entity_id, [domain, service, data]) {
    this._hass.callService(domain, service, { entity_id, ...data });
  }

  _update(column) {
    const { options, kind, element, value, name, slider, button, icon } = column;
    const state = this._hass?.states[options.entity] ?? { state: "unavailable", attributes: {} };
    if (column.sent && column.sent.state !== state) column.sent = undefined;

    const percent = column.sent?.percent ?? kind.percent(state);
    const isOn = kind.isOn(state);
    const [on, off] = kind.icons;

    element.classList.toggle("off", !isOn);
    value.textContent = isOn ? `${percent}%` : kind.offText(state);
    name.textContent = options.name ?? state.attributes.friendly_name ?? options.entity;
    slider.value = percent;
    slider.disabled = !kind.canSlide(state);
    slider.label = name.textContent;
    button.disabled = !kind.canToggle(state);
    button.ariaLabel = `${name.textContent} ${isOn ? "on" : "off"}`;
    icon.setAttribute("icon", (isOn ? options.icon : options.icon_off) ?? (isOn ? on : off));
    icon.icon = icon.getAttribute("icon");
  }
}

/** A card with upright sliders side by side, like the brightness of a light in more-info. */
export function sliderCard() {
  if (customElements.get(cardType)) return;
  customElements.define(cardType, SliderCard);
  (window.customCards ??= []).push({
    type: cardType,
    name: "Slider Card",
    description: "Upright sliders for brightness and volume, each with a button below it",
  });
}
