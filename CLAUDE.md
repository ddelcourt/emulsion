# Émulsion — Claude Code context

## Project shape

Émulsion is a dependency-free, static progressive web app for editing photographs entirely in the browser. It is deployable as ordinary files with no build step, package manager, backend, account system, telemetry, or remote photo processing.

HTML, CSS, and JS are fully separated into their own files:

- `index.html` — 153-line structural shell only; no inline styles, no inline scripts (one intentional FOUC-prevention one-liner excepted)
- `css/` — six stylesheets loaded in order: `base.css`, `layout.css`, `controls.css`, `curves.css`, `dialogs.css`, `mobile.css` (≤900px layout: full-bleed stage, bottom tabs, sheets; must load last so it overrides the others)
- `js/` — eleven ES6 modules with a clear dependency graph (see below)
- `i18n.js` — English and French interface strings (non-module global, loaded before the ES6 entry point)
- `vendor/` — vendored libraries and fonts; do not modify without a specific reason; preserve their license files
- `content/` — localized Help and About Markdown (`<page>.<lang>.md`)
- `sw.js` — service worker; cache version string and explicit asset list
- `manifest.webmanifest` — PWA identity, scope, colors, icons

## JS module graph

```
state.js       — exports st, G, t, pct, APP_VERSION  (no imports)
presets.js     — exports PRESETS, MODES, CURVE_OPS, filterOp, stopsOf  (no imports)
webgl.js       — exports initWebGL, texParams, upload, setUniforms, draw, makeFbo
                 imports: state, presets
curves.js      — exports curveFn, clamp01, isLinear, isAllLinear, bestChannel,
                          pathOf, buildLUT, histSoon, computeHist, histPath,
                          drawCurves, curvesChanged, presetSeedCurves, CH, LINEAR, CPRE
                 imports: state, presets, webgl, renderer
exif.js        — exports asc, findExif, tiff, exifSummary, cleanExif, attachExif,
                          metaUI, saveMeta, HEIF_BRANDS, isHeif, findExifHeif, CRC, crc32, chunk
                 imports: state
renderer.js    — exports render, renderThumbs
                 imports: state, presets, webgl, curves, export
decode.js      — exports load, yieldUI
                 imports: state, webgl, exif, renderer, ui
export.js      — exports encodeStream, exportImage, clearShare, progress
                 imports: state, presets, webgl, exif, renderer, decode
zoom.js        — exports initZoom, resetZoom (mobile pinch/pan zoom on the photo; no imports)
ui.js          — exports initUI, applyLang, note, caption, setPreset
                 imports: state, presets, curves, decode, export, renderer, exif
app.js         — entry point; registers service worker, sets up window.__emulsion debug API
                 imports: webgl, state, curves, renderer, ui, export, decode, presets
```

`renderer.js` cannot import from `ui.js` (would be circular). Callers of `render()` call `caption()` explicitly afterwards.

## Core invariants

- User photographs stay on the device. Never add uploads, analytics, tracking, or calls to image-processing services.
- Preserve local/offline operation; avoid CDN dependencies.
- Keep English and French support. Every UI key goes in both objects in `i18n.js`; use English as the fallback.
- Keep Help and About content in matching `content/<page>.<lang>.md` files.
- Keep privacy-sensitive EXIF behavior intact: reset orientation, update dimensions, remove previews, strip location unless the user enables "Keep location".
- Keep large-photo export bounded. iPhone Safari cannot safely allocate very large full-size canvases; retain tiled/banded rendering and streaming encoders for images above the canvas threshold.
- Respect browser capability differences for HEIC, PNG compression, file sharing, PWA installation, downloads. Show localized, actionable errors.
- Preserve keyboard operation, visible focus, accessible labels, and English/French ARIA strings.
- The FOUC-prevention script in `<head>` must remain inline and synchronous (reads `localStorage` before CSS loads to set `data-mode` on `<html>`).

## Service worker and releases

- Every deployed change must bump `VERSION` in `sw.js`. Format: `emulsion-YYYY-MM-DD-N`.
- When adding, removing, or renaming a runtime file: update `sw.js` `ASSETS` list and any relative references.
- Keep `APP_VERSION` in `js/state.js` synchronized for visible releases; it appears in the About dialog.
- Do not cache unbounded arbitrary network responses.
- Test updates in a fresh browser profile or by clearing site data.

## CSS design tokens

Defined in `css/base.css` using `[data-mode="night"]` / `[data-mode="day"]` selectors:

| Token | Purpose |
|-------|---------|
| `--acc` | accent (highlight, active state) |
| `--bg` | page background |
| `--panel` | panel/card background |
| `--ink` | primary text |
| `--ink2` | secondary text |
| `--brd` | border |
| `--shad` | shadow |

Font paths in `css/base.css` use `../vendor/` (correct relative to the `css/` folder).

## Development

Serve over local HTTP (service workers require a real server):

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

No automated test suite. Validate at the narrowest practical level:

1. Check JS syntax for changed modules.
2. Exercise the changed flow in a browser at desktop and mobile viewports.
3. Confirm English/French strings, light/dark mode, keyboard controls, relevant responsive layout.
4. For image changes: test JPEG, PNG, and any affected metadata, HEIC, or large-image path.
5. For PWA changes: manifest loading, installability, first-load caching, offline reopening, update behavior.

`window.__emulsion` exposes selected state and functions for interactive development. It is a debug surface, not an external API.

## Public repository hygiene

- Keep `.DS_Store` and similar OS metadata out of version control (`.gitignore` covers them).
- Preserve third-party license files in `vendor/`.
- Do not commit personal photos, exports, credentials, or environment-specific files.
- Update `README.md` when behavior, supported formats, deployment, offline assets, or privacy guarantees change.
