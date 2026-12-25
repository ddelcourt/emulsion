# Émulsion — PWA

Vintage colour presets for photographs (after CSSgram), with adjustments, RGB curves and full-resolution JPG/PNG export. Everything runs in the browser and photos never leave the device. Once the app has been opened one time, it also works offline.

## Run locally

No build or package installation is required. Serve the repository over localhost:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Localhost is accepted for service-worker development; production hosting must use HTTPS.

## Files

```
index.html                 the app (WebGL renderer, UI, export, menu, help, about)
i18n.js                    interface strings, English and French
content/                   help.en.md, help.fr.md, about.en.md, about.fr.md
manifest.webmanifest       name, colours, icons, standalone display
sw.js                      service worker: caches the app for offline use
.htaccess                  Apache: MIME types, caching, HTTPS redirect
icons/                     favicon-32.png,
                           apple-touch-icon.png (180, iOS),
                           icon-192/512.png (Android, desktop),
                           maskable-192/512.png (Android adaptive icons)
vendor/                    Clay CSS 3.167.0, Inter (variable, Latin),
                           Material Symbols subset (3 icons, 2 KB),
                           marked 18.4.0 (Markdown), libheif 1.23.5 (HEIC,
                           loaded on demand), jpeg-stream.js
                           (streaming JPEG encoder), licences
```

No CDN is used, so the app loads fully offline.

## Publish with GitHub Pages

1. Push the `main` branch to the public repository at `https://github.com/ddelcourt/emulsion`.
2. In the repository settings, open **Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
3. The public app is published at `https://ddelcourt.github.io/emulsion/`.
4. After each update, bump `VERSION` in `sw.js` so returning visitors install the new app shell. Add new runtime files to `ASSETS`.

All app paths are relative, and `.nojekyll` keeps GitHub Pages from processing the static PWA.

## Languages

The interface is in English and French. On first visit the language follows the browser (French for any `fr-*` locale, English otherwise); after that the visitor's choice is remembered. Interface strings live in `i18n.js`: edit a string there, keep the keys identical in both languages, and bump `VERSION` in `sw.js`. The Help and About pages are plain Markdown in `content/`, one file per page and language, rendered with marked. Each `##` heading starts a section. In the help files, a heading that ends with `<!-- platform: ios -->` (or `android`, `desktop`, `mac`, `firefox`) is moved to the top and marked *This device* for visitors on that platform. `{version}` in the About page is replaced with the app version. A page missing in French falls back to English. Only you edit these files, so their HTML is not filtered. To add a language, copy the `en` block under a new code, add `help.xx.md` and `about.xx.md`, and add a button with `data-setlang="xx"` in the header and the menu.

The Help page lists install steps for iPhone/iPad, Android, Chrome/Edge on a computer, Safari on Mac and Firefox, and puts the visitor's own platform first. In Chrome and Edge it also shows an **Install now** button when the browser allows it.

## Deploy on Apache

1. Upload the whole folder over SFTP, for example to `https://your-domain/emulsion/`. Keep the folder structure as it is. The app works from any sub-folder because every path is relative.
2. **HTTPS is required.** Browsers only install PWAs and run service workers on secure origins.
3. Keep `.htaccess` (dotfiles are hidden in some SFTP clients). It serves `sw.js`, `index.html` and the manifest with `Cache-Control: no-cache`, which update detection relies on. If `AllowOverride` is off on the server, copy its rules into the virtual host instead. The one that matters most is the `application/manifest+json` type for `.webmanifest`.
4. **On every update, bump `VERSION` in `sw.js`**, for example `emulsion-2026-12-20-2`. Returning users get the new version in the background, and the app shows a banner with a Reload button (the app checks for a new version every hour while it runs, when it returns to the foreground and when the connection comes back, and stays silent when offline). If you add a file, also add it to `ASSETS` in `sw.js`.

## Install

- **iPhone / iPad (Safari):** Share → *Add to Home Screen*. It opens full screen with the dark status bar.
- **Android (Chrome):** menu → *Install app*, or use the install banner. Android shows the maskable icon in the launcher's shape.
- **Desktop (Chrome, Edge):** the install icon in the address bar. **Safari on macOS:** File → *Add to Dock*.

## iPhone notes

- **Zoom:** on phones, pinch the photo to zoom (up to 4×), drag to move around and double-tap to zoom in or out. Only the photo scales. It shows the preview (2048 px on the long edge at most), not the full-resolution file.
- **Large photos:** iPhone Safari refuses canvases above about 16.7 megapixels, and iPhones shoot 12, 24 or 48 MP. Photos up to 16 MP are encoded with the browser's own encoder. Larger ones are rendered in 1024 px bands and encoded band by band (JPEG via `vendor/jpeg-stream.js`, PNG via the native `CompressionStream`), so no full-size canvas is ever created. Tested at 6048 × 4032 (24 MP).
- **Saving:** on phones, the photo is rendered while the Save dialog is open (*Preparing…*), then *Save* opens the share sheet straight away. Choose *Save Image* to put it in Photos, or AirDrop or share it. iOS only allows the share sheet straight after a tap, which is why the file is prepared first. On desktop it downloads directly.
- **HEIC:** Safari (iPhone, iPad, Mac) reads HEIC itself. Chrome, Edge and Firefox can't, so when someone opens a HEIC file there, Émulsion loads `vendor/libheif-1.23.5.js` (2 MB, WebAssembly) the first time it's needed and decodes the photo with it. The service worker then keeps a copy, so it also works offline afterwards. Camera data is read from HEIC files too. Exports are still JPG or PNG, because browsers can't write HEIC.
- **LUT export:** the Save dialog can also write the current look (preset, adjustments, curves, intensity) as a 33×33×33 `.cube` 3D LUT. Spatial effects (vignette, grain, gradient layers) can't be expressed in a LUT and are left out.
- **Camera data (EXIF):** read from the original JPEG, PNG or WebP and copied into the export (JPEG APP1 segment, PNG eXIf chunk). The orientation tag is reset to normal, because the pixels are already upright. The pixel size is updated, and the original's embedded preview is dropped so no app shows the unedited photo. Location is removed unless *Keep location* is on: the coordinates are zeroed, not just unlinked. Both switches are remembered on the device. The colour profile isn't copied, because exports are sRGB.
- **Photo picker:** depending on the iOS version and the picker's options, iOS may strip location or other metadata before Safari hands the photo to the app.

## Licences

Original Émulsion code is available under the [MIT License](LICENSE). This does not replace the licenses of vendored dependencies.

Preset recipes: CSSgram by Una Kravets (MIT). Clay CSS: Liferay (BSD-3-Clause). Inter: SIL OFL 1.1. Material Symbols: Apache 2.0. marked: MIT. libheif / libheif-js: LGPL-3.0, shipped unmodified as a separate file that can be replaced. JPEG encoder adapted from jpeg-js (BSD-3-Clause). See the license notices embedded in vendored files and `vendor/LICENSE-*`.
