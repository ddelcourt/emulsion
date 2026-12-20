# Émulsion project instructions

## Project shape

Émulsion is a dependency-free, static progressive web app for editing photographs entirely in the browser. Keep it deployable as ordinary files; do not introduce a required build step, package manager, backend, account system, telemetry, or remote photo processing unless the task explicitly asks for one.

The main application intentionally lives in `index.html`:

- HTML and responsive styles are near the top.
- Preset recipes, WebGL shaders, and preview rendering begin in the script around the `PRESETS` and WebGL sections.
- Image loading, HEIC fallback decoding, and EXIF handling follow the preview renderer.
- Full-resolution JPEG/PNG export and metadata handling are below the image decoder.
- UI controls, localization, dialogs, PWA installation, and service-worker registration are at the end.

Prefer focused changes within the existing sections and helpers over splitting the app into modules. There is no module bundler, and all runtime paths are relative so the app can be hosted from a subdirectory.

## Core invariants

- User photographs must remain on the device. Never add uploads, analytics, tracking, or calls to image-processing services.
- Preserve local/offline operation and avoid CDN dependencies.
- Preserve English and French support. Add every UI key to both objects in `i18n.js`; keep keys identical and use English as the fallback.
- Keep Help and About content in matching `content/<page>.<lang>.md` files. Their Markdown is trusted local content and is rendered as HTML.
- Keep privacy-sensitive EXIF behavior intact: reset orientation, update dimensions, remove previews, and remove location unless the user explicitly enables "Keep location".
- Keep large-photo export bounded. iPhone Safari cannot safely allocate very large full-size canvases; retain tiled/banded rendering and streaming encoders for images above the canvas threshold.
- Respect browser capability differences for HEIC, PNG compression, file sharing, PWA installation, and downloads. Show localized, actionable errors rather than silently succeeding.
- Preserve keyboard operation, visible focus, accessible labels, and the existing English/French ARIA strings.

## Files and responsibilities

- `index.html`: complete application UI, state, WebGL renderer, image decoders, metadata, curves, and export.
- `i18n.js`: English and French interface strings.
- `content/`: localized Help and About Markdown.
- `sw.js`: cache version and offline asset list.
- `manifest.webmanifest`: PWA identity, scope, colors, and icons.
- `.htaccess`: Apache MIME, caching, and HTTPS configuration.
- `vendor/`: vendored browser assets and their license files. Do not modify vendored libraries without a specific reason; do not remove their license notices.
- `README.md`: deployment, offline, privacy, iPhone, EXIF, localization, and licensing documentation.

## Service worker and releases

- Every deployed application change must bump `VERSION` in `sw.js`. Use a unique `emulsion-YYYY-MM-DD-N` identifier.
- If a runtime file is added, removed, or renamed, update both `sw.js` `ASSETS` and any related relative references. Optional large files may remain runtime-cached on first use.
- Keep the user-facing `APP_VERSION` in `index.html` synchronized for visible releases; `{version}` in About is replaced with it.
- Do not cache unbounded arbitrary network responses. The service worker currently caches the explicit app shell plus first-use files under `vendor/`.
- Test updates in a fresh browser profile or by clearing site data when a stale cache could hide changes.

## Development and validation

Serve the directory over local HTTP rather than opening it as a `file:` URL:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Service workers and install behavior require HTTPS in production, while localhost is accepted for development.

There is no automated test suite or formatter. Validate changes at the narrowest practical level:

1. Check JavaScript syntax for standalone JavaScript files.
2. Exercise the changed flow in a browser at desktop and mobile-sized viewports.
3. Confirm English and French strings, light/dark mode, keyboard controls, and relevant responsive layout.
4. For image changes, test at least JPG and PNG plus any affected metadata, HEIC, or large-image path.
5. For PWA changes, verify manifest loading, installability, first-load caching, offline reopening, and update behavior.

The app exposes `window.__emulsion` with selected state and functions for interactive development checks. Treat it as a debug surface, not as an external API.

## Public repository hygiene

- Keep generated macOS metadata such as `.DS_Store` out of version control.
- Document third-party provenance and licenses. Preserve the distinction between the app's license and licenses attached to vendored dependencies.
- Do not include personal photos, exports, credentials, local server data, or environment-specific files.
- Keep production URLs, repository examples, and deployment instructions accurate when publishing or changing hosting.
- Update `README.md` when behavior, supported formats, deployment, offline assets, or privacy guarantees change.
