/* Émulsion service worker: caches the whole app so it opens and works offline.
   Bump VERSION on every deploy. The new version installs in the background and
   activates at once; the open page offers a Reload button (see js/app.js). */
const VERSION = 'emulsion-2026-12-24-31';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/base.css',
  'css/layout.css',
  'css/controls.css',
  'css/curves.css',
  'css/dialogs.css',
  'css/mobile.css',
  'js/app.js',
  'js/curves.js',
  'js/decode.js',
  'js/exif.js',
  'js/export.js',
  'js/presets.js',
  'js/renderer.js',
  'js/state.js',
  'js/ui.js',
  'js/webgl.js',
  'vendor/clay-atlas-3.167.0.css',
  'vendor/inter-latin-wght-normal.woff2',
  'vendor/material-symbols-subset.woff2',
  'vendor/jpeg-stream.js',
  'vendor/gsap-3.12.5.min.js',
  'i18n.js',
  'vendor/marked-18.4.0.umd.js',
  'content/help.en.md',
  'content/help.fr.md',
  'content/about.en.md',
  'content/about.fr.md',
  'icons/favicon.svg',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-192.png',
  'icons/maskable-512.png'
];

self.addEventListener('install', e => {
  /* cache:'reload' skips the browser's HTTP cache, so a new version never precaches stale copies of its own files */
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(ASSETS.map(u => c.add(new Request(u, {cache:'reload'}))))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('emulsion-') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        /* large optional files (the HEIC decoder) are cached on first use, then work offline */
        if (res.ok && new URL(req.url).pathname.includes('/vendor/')) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() =>
        req.mode === 'navigate' ? caches.match('index.html') : Response.error()
      );
    })
  );
});
