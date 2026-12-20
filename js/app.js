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

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) note(t('n_update'));
      });
    });
  }).catch(() => {});
}

window.__emulsion = { encodeStream, load, setPreset, st, PRESETS, exportImage, render, buildLUT, get size() { return [G.W, G.H]; } };
