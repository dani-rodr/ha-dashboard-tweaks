# Dashboard Tweaks

Small changes to how a Home Assistant dashboard behaves, in one HACS download: gestures, shortcuts and fixes to other cards. A tweak does nothing until a dashboard lists it.

## Install

1. HACS → ⋮ → Custom repositories → add this repository with the type **Dashboard**.
2. Download **Dashboard Tweaks** and reload the page.
3. In the dashboard's raw configuration editor, list the tweaks you want at the top level:

```yaml
dashboard_tweaks:
  swipe_sidebar:
    view: home
views:
  # ...
```

## Tweaks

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

To release, raise `version` in `package.json`, run `npm test`, commit `dist/` too, and publish a GitHub release tagged `v<version>`. HACS installs from the release.
