# Dashboard Tweaks

Small changes to how a Home Assistant dashboard behaves, in one HACS download: gestures, shortcuts and fixes to other cards. A tweak does nothing until a dashboard or card uses it.

## Install

1. HACS → ⋮ → Custom repositories → add this repository with the type **Dashboard**.
2. Download **Dashboard Tweaks** and reload the page.
3. In the dashboard's raw configuration editor, list the tweaks you want at the top level:

```yaml
dashboard_tweaks:
  swipe_sidebar:
    view: home
  edit_header:
    entity: input_boolean.hide_header
views:
  # ...
```

## Tweaks

### `edit_header`

For dashboards that hide their header with an `input_boolean`, for example through [kiosk-mode](https://github.com/NemesisRE/kiosk-mode). It turns the `input_boolean` off when you start editing, so the Done button is on screen, and back on when you finish. If the page is closed while editing, the header stays visible.

| Setting | Default | |
|---|---|---|
| `entity` | required | The `input_boolean` that hides the header when it is on |

### `open_device`

A card action that opens the device page of an entity. The device is looked up when you press, so it stays right after you swap the device behind the entity or a group. A group opens its first member's device, and an entity without a device opens more-info.

This one needs nothing under `dashboard_tweaks`. Use it in any card:

```yaml
hold_action:
  action: fire-dom-event
  open_device: light.bed_lights
```

### `poster`

Shows the poster of what's playing in the media player of [navbar-card](https://github.com/joseluis9595/lovelace-navbar-card), for a player that knows the title but has no artwork. Give that player an `icon`: it stays when no poster is found, and the poster covers it otherwise.

```yaml
dashboard_tweaks:
  poster:
    title: sensor.tv_title
    episode: sensor.tv_episode
```

| Setting | Default | |
|---|---|---|
| `title` | required | A sensor with the name of the movie or series |
| `episode` | none | A sensor that has a value while a series plays, to pick the series when a movie has the same name |

The browser sends the title to Cinemeta, Stremio's public catalog, once per title until the page is reloaded. Only an exact name counts, and the first match wins, so a remake can show the wrong poster. It assumes one player in the navbar.

### `swipe_sidebar`

Swiping right on one view opens the Home Assistant sidebar. Sliders, maps, charts, cameras and anything that scrolls sideways keep their own drag. It does nothing where the sidebar is already on screen.

| Setting | Default | |
|---|---|---|
| `view` | the first view | The view's path, or its number counted from 0 |
| `swipe_amount` | `15` | How far to swipe, in percent of the screen width |

With [hass-swipe-navigation](https://github.com/zanna-37/hass-swipe-navigation), also set `wrap: false` under `swipe_nav`. Otherwise the same swipe jumps to the last view.

## Adding a tweak

1. Add `src/tweaks/<name>.js`, exporting a function that receives the tweak's name.
2. List it in `src/main.js` and describe it above.
3. Run `npm install` once, then `npm test`. It builds `dist/` and tests it in Chrome (set `CHROME` if it isn't at `/usr/bin/google-chrome`).

HACS installs from `main`, so a push is an update. Raise `version` in `package.json`, run `npm test` and commit `dist/` along with the source.
