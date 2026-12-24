import { initWebGL } from './webgl.js';
import { G, st, t } from './state.js';
import { buildLUT, drawCurves } from './curves.js';
import { render } from './renderer.js';
import { initUI, applyLang, note, setPreset } from './ui.js';
import { encodeStream, exportImage } from './export.js';
import { load } from './decode.js';
import { PRESETS } from './presets.js';

const viewEl = document.getElementById('view');
const initialized = initWebGL(viewEl);
if (!initialized) {
  const e = document.createElement('span');
  e.textContent = t('n_nogl');
  document.getElementById('cap').replaceChildren(e);
} else {
  viewEl.addEventListener('webglcontextlost', e => { e.preventDefault(); note(t('n_ctx')); });
  buildLUT();
  drawCurves();
  initUI();
  applyLang();
}

/* Updates: the new service worker activates by itself (skipWaiting + claim), but this page keeps
   running the old code until it reloads, so offer a Reload button instead of a silent note. */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const hadController = !!navigator.serviceWorker.controller;  /* false on the very first install */
  const bar = document.getElementById('upd');
  const showUpdate = () => {
    const k = G.img ? 'upd_msg_photo' : 'upd_msg', m = document.getElementById('updMsg');
    m.dataset.i18n = k; m.textContent = t(k); bar.hidden = false;
  };
  document.getElementById('updReload').onclick = () => location.reload();
  document.getElementById('updLater').onclick = () => { bar.hidden = true; };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdate(); });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(reg => {
    /* Look for a new version every hour while the app is running, when it comes back to the foreground
       (installed apps are suspended, not relaunched) and when the connection returns. Offline or failed
       checks are silent: reg.update() re-fetches sw.js, and a changed VERSION installs the new worker,
       which raises the banner above. */
    const HOUR = 60*60*1000, RESUME_GAP = 10*60*1000;
    let last = Date.now();
    const check = () => { if (navigator.onLine === false) return; last = Date.now(); reg.update().catch(() => {}); };
    setInterval(check, HOUR);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now()-last > RESUME_GAP) check(); });
  }).catch(() => {});
}

window.__emulsion = { encodeStream, load, setPreset, st, PRESETS, exportImage, render, buildLUT, get size() { return [G.W, G.H]; } };
