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

### `colors`

Names the colors of a dashboard once, so every card can share them and one edit changes them all.

```yaml
dashboard_tweaks:
  colors:
    active: "#FDD835"
    idle: "#E4E4E7"
    quiet: "#8A8C99"
    good: "#5DBB6A"
    warn: "#FF9F43"
    bad: "#F4605A"
    cool: "#5AA9E6"
```

Pick any names. Each becomes `var(--dash-<name>)` for styles, and `var(--rgb-dash-<name>)` for the `icon_color` of Mushroom chips. Popups can use them too. A color has to be written as `#RRGGBB`.

Three names also change Home Assistant's own colors, on this dashboard and in its popups:

| Name | Also used for |
|---|---|
| `active` | Sliders, toggles, buttons and other accents |
| `idle` | Entities that are off |
| `cool` | Cooling on thermostats |

### `edit_header`

For dashboards that hide their header with an `input_boolean`, for example through [kiosk-mode](https://github.com/NemesisRE/kiosk-mode). It turns the `input_boolean` off when you start editing, so the Done button is on screen, and back on when you finish. If the page is closed while editing, the header stays visible.

| Setting | Default | |
|---|---|---|
| `entity` | required | The `input_boolean` that hides the header when it is on |

### `now_playing`

For a media player that can't hold a title or artwork, such as a template media player made in the UI. It adds both to the player's own popup and to the media player of [navbar-card](https://github.com/joseluis9595/lovelace-navbar-card).

```yaml
dashboard_tweaks:
  now_playing:
    entity: media_player.tv
    title: sensor.tv_title
    subtitle: sensor.tv_subtitle
```

| Setting | Default | |
|---|---|---|
| `entity` | required | The media player. Its `source` has to be the name of the app |
| `title` | required | A sensor with the name of the movie, series, song or video |
| `subtitle` | none | A sensor with the episode, the artist or the channel |
| `chromecast` | none | The Chromecast media player of the same TV. While it plays, its artwork comes first, and the popup and navbar show the progress. The popup can seek too |
| `youtube_key` | none | Your own YouTube Data API key, for the thumbnails of YouTube videos |

| Source | What it adds |
|---|---|
| Stremio, Nuvio, Netflix, Prime Video, Jellyfin | Poster and episode number, like "S1E2 · Name", from Stremio's catalog |
| Spotify, YouTube Music | Album cover, from MusicBrainz |
| YouTube, SmartTube | Thumbnail, from YouTube. Needs `youtube_key`, or a `chromecast` that has it |

The browser sends the title and subtitle to that service, once until the page is reloaded. Only an exact name counts and the first match wins, so a remake can get the wrong poster.

Google allows 100 YouTube searches a day for free. Anyone who can open the dashboard can read the key, so limit it to the YouTube Data API in Google Cloud.

navbar-card shows its `icon` instead of the picture, so for an icon only when there is no picture, use a template:

```yaml
icon: >-
  [[[ return states['media_player.tv'].attributes.entity_picture ? '' : 'mdi:television-play'; ]]]
```

While something plays, its picture is also in the CSS variable `--now-playing-image`, for the styles of any card on a dashboard with navbar-card:

```css
background: var(--now-playing-image, none) center / cover;
```

### `open_device`

A card action that opens the device page of an entity. The device is looked up when you press, so it stays right after you swap the device behind the entity or a group. A group opens its first member's device, and an entity without a device opens more-info.

This one needs nothing under `dashboard_tweaks`. Use it in any card:

```yaml
hold_action:
  action: fire-dom-event
  open_device: light.bed_lights
```

### `slider_card`

A card with upright sliders side by side, like the brightness of a light in its more-info. Each has a button below it: a light's turns it on or off, a media player's mutes it.

This one needs nothing under `dashboard_tweaks`. Add it like any other card:

```yaml
type: custom:dashboard-slider-card
sliders:
  - entity: light.display
    name: Brightness
    icon: mdi:monitor
    icon_off: mdi:monitor-off
  - entity: media_player.tv
    name: Volume
```

| Setting | Default | |
|---|---|---|
| `entity` | required | A light for its brightness, or a media player for its volume |
| `name` | the entity's name | |
| `icon`, `icon_off` | a light bulb or speaker | The icons of the button |

The value is sent when you let go of the slider.

### `swipe_search`

Swiping up opens Home Assistant's search. It works from a [navbar-card](https://github.com/joseluis9595/lovelace-navbar-card) at any time, and from anywhere on a view that is scrolled to its end or fits the screen. Higher up, the same swipe scrolls down as usual. Maps, cameras and upright sliders keep their own drag.

```yaml
dashboard_tweaks:
  swipe_search: {}
```

| Setting | Default | |
|---|---|---|
| `swipe_amount` | `12` | How far to swipe, in percent of the screen height |

Keyboard shortcuts have to be on in your Home Assistant profile. They are by default.

### `swipe_sidebar`

Swiping right on one view opens the Home Assistant sidebar. It does nothing where the sidebar is already on screen.

| Setting | Default | |
|---|---|---|
| `view` | the first view | The view's path, or its number counted from 0 |
| `swipe_amount` | `15` | How far to swipe, in percent of the screen width. Half is enough for a quick flick |

With `swipe_views`, use it on the first view only. On other views, the same swipe also opens the previous view.

### `swipe_views`

Swiping left or right opens the next or previous view. It skips subviews and views the user can't see, and stops at the first and last view. On a sections view, the cards slide in and a [navbar-card](https://github.com/joseluis9595/lovelace-navbar-card) in its own section stays in place.

```yaml
dashboard_tweaks:
  swipe_views: {}
```

| Setting | Default | |
|---|---|---|
| `swipe_amount` | `15` | The same as for `swipe_sidebar` |

It replaces [hass-swipe-navigation](https://github.com/zanna-37/hass-swipe-navigation), so uninstall that one. Both would react to the same swipe.

For both sideways swipes, sliders, maps, charts, cameras and anything that scrolls sideways keep their own drag.

## Adding a tweak

1. Add `src/tweaks/<name>.js`, exporting a function that receives the tweak's name.
2. List it in `src/main.js` and describe it above.
3. Run `npm install` once, then `npm test`. It builds `dist/` and tests it in Chrome (set `CHROME` if it isn't at `/usr/bin/google-chrome`).

HACS installs from `main`, so a push is an update. Raise `version` in `package.json`, run `npm test` and commit `dist/` along with the source.
