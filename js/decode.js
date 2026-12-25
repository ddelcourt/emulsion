import { G, st, t } from './state.js';
import { upload } from './webgl.js';
import { findExif, isHeif, exifSummary, metaUI } from './exif.js';
import { render, renderThumbs } from './renderer.js';
import { caption, syncSlider } from './ui.js';
import { resetZoom } from './zoom.js';

const $ = id => document.getElementById(id);
const note = s => { document.getElementById('note').textContent = s; };

export const yieldUI = () => new Promise(r => setTimeout(r, 0));

/* high-quality downscale: halve until close, then final draw */
export function scaled(src, sw, sh, maxEdge) {
  const k = Math.min(1, maxEdge/Math.max(sw, sh)), tw = Math.max(1, Math.round(sw*k)), th = Math.max(1, Math.round(sh*k));
  let cur = src, cw = sw, ch = sh;
  while (cw/2 >= tw && ch/2 >= th) { const c = document.createElement('canvas'); c.width = Math.round(cw/2); c.height = Math.round(ch/2); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, c.width, c.height); cur = c; cw = c.width; ch = c.height; }
  const c = document.createElement('canvas'); c.width = tw; c.height = th; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, tw, th); return c;
}

export function loadScript(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load '+src)); document.head.append(s); });
}

export async function decodeHeif(u) {
  if (!G.heifLib) { await loadScript('vendor/libheif-1.23.5.js'); const f = window.libheif; G.heifLib = typeof f === 'function' ? f() : f; if (G.heifLib?.ready) await G.heifLib.ready; }
  await yieldUI();
  const dec = new G.heifLib.HeifDecoder(), imgs = dec.decode(u);
  if (!imgs || !imgs.length) throw new Error('heif: no image');
  const im = imgs[0], w = im.get_width(), h = im.get_height();
  const data = await new Promise((ok, no) => im.display({data:new Uint8ClampedArray(w*h*4), width:w, height:h}, d => d ? ok(d) : no(new Error('heif: display'))));
  for (const x of imgs) try { x.free(); } catch(e) {}
  return createImageBitmap(new ImageData(data.data, w, h));
}

export async function load(f) {
  if (!f || !G.gl) return;
  if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(f.name)) { note(t('n_not_image')); return; }
  note(t('n_reading', {f:f.name}));
  let bytes = null; try { bytes = new Uint8Array(await f.arrayBuffer()); } catch(e) {}
  let i = null;
  /* 1. the browser's own decoder (Safari reads HEIC natively) */
  try { const el = new Image(); el.src = URL.createObjectURL(f); await el.decode(); i = el; } catch(e) {}
  /* 2. HEIC/HEIF that this browser cannot read: libheif (WebAssembly), loaded only when needed */
  if (!i && bytes && isHeif(bytes)) { note(t('n_heic')); try { i = await decodeHeif(bytes); } catch(e) { console.warn(e); } }
  if (!i) { note(t('n_decode')); return; }
  G.img = i; G.W = i.naturalWidth || i.width; G.H = i.naturalHeight || i.height; G.fileName = f.name;
  try { G.exifRaw = bytes ? findExif(bytes) : null; } catch(e) { G.exifRaw = null; }
  G.exifInfo = G.exifRaw ? exifSummary(G.exifRaw) : null; if (!G.exifInfo) G.exifRaw = null; metaUI();
  const base = f.name.replace(/\.[^.]+$/, ''); G.fileName = f.name; G.img.base = base || 'photo';
  const pv = scaled(i, G.W, G.H, Math.min(2048, G.maxTex)); G.prevW = pv.width; G.prevH = pv.height;
  const th = scaled(pv, G.prevW, G.prevH, 320); G.thumbW = th.width; G.thumbH = th.height;
  G.texPrev = upload(G.texPrev || G.gl.createTexture(), pv, G.gl.LINEAR); G.texThumb = upload(G.texThumb || G.gl.createTexture(), th, G.gl.LINEAR);
  const view = $('view'); view.width = G.prevW; view.height = G.prevH;
  $('well').classList.add('has');
  resetZoom();
  $('dims').textContent = `${G.W} × ${G.H}`;
  G.exportName = null;
  if (G.savedAmt !== null) { st.amt = G.savedAmt; G.savedAmt = null; const am = $('amt'); if (am) { am.value = st.amt; syncSlider(am); } }
  const ob = document.getElementById('btnOriginal');
  if (ob) { ob.classList.remove('active'); ob.setAttribute('aria-pressed','false'); }
  ['save', 'saveNav', 'saveM'].forEach(id => { const b = document.getElementById(id); if (b) b.disabled = false; });
  document.querySelectorAll('.pre').forEach(b => b.disabled = false);
  renderThumbs(); render(); caption(); note('');
  if (window.gsap) {
    const viewEl = document.getElementById('view'), flashEl = document.querySelector('.photo-flash');
    gsap.set(viewEl, { opacity: 0 });
    gsap.to(viewEl, { opacity: 1, duration: 0.45, ease: 'power2.out' });
    if (flashEl) { gsap.set(flashEl, { opacity: 0.64 }); gsap.to(flashEl, { opacity: 0, duration: 0.65, ease: 'power1.out' }); }
  }
}
