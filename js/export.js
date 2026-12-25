import { G, st, t, liveAdj } from './state.js';
import { PRESETS } from './presets.js';
import { setUniforms, draw, makeFbo, upload } from './webgl.js';
import { attachExif, chunk } from './exif.js';
import { render } from './renderer.js';
import { yieldUI } from './decode.js';

const $ = id => document.getElementById(id);
const note = s => { document.getElementById('note').textContent = s; };

export const CANVAS_MAX = 16e6;  /* iPhone Safari refuses canvases above ~16.7 megapixels */

export function clearShare() { G.shareFile = null; }

export function anchorSave(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

export const touch = () => matchMedia('(pointer:coarse)').matches;

export function progress(f, msg) { $('busy').style.width = (f*100)+'%'; if (msg) note(msg); }

/* Phones and tablets save through the share sheet. iOS only opens it straight from a tap, and rendering takes
   too long for that, so the file is prepared while the Save dialog is open and its button shares it at once. */
export const canShareFiles = () => touch() && !!navigator.canShare?.({files:[new File([''], 'a.jpg', {type:'image/jpeg'})]});

export async function deliver(blob, name) {
  const mb = (blob.size/1048576).toFixed(1), info = `${name} · ${G.W} × ${G.H} · ${mb} MB`;
  const file = new File([blob], name, {type:blob.type});
  if (canShareFiles() && navigator.canShare({files:[file]})) { G.shareFile = file; note(''); return; }
  anchorSave(blob, name); note(t('n_exported', {info}));
}

/* Must be called directly from a tap. Resolves false when the person dismisses the share sheet. */
export async function shareNow(name) {
  let f = G.shareFile; if (!f) return false;
  if (name && name !== f.name) f = new File([f], name, {type:f.type});
  try { await navigator.share({files:[f]}); note(t('n_shared', {f:f.name})); }
  catch(e) { if (e?.name === 'AbortError') return false; anchorSave(f, f.name); note(t('n_downloaded', {f:f.name})); }
  return true;
}

/* Render the full-resolution image tile by tile. onTile(buf, sx, sy, sw, sh) receives each tile's RGBA. */
export async function renderTiles(Tm, onTile, onRowDone) {
  const gl = G.gl;
  const tile = document.createElement('canvas'), tx = tile.getContext('2d'), tex = gl.createTexture(), fb = makeFbo(Tm, Tm), buf = new Uint8Array(Tm*Tm*4);
  const nx = Math.ceil(G.W/Tm), ny = Math.ceil(G.H/Tm), n = nx*ny; let k = 0;
  try {
    setUniforms(st.preset, st.amt, liveAdj());
    for (let ty = 0; ty < ny; ty++) {
      for (let txi = 0; txi < nx; txi++) {
        const sx = txi*Tm, sy = ty*Tm, sw = Math.min(Tm, G.W-sx), sh = Math.min(Tm, G.H-sy);
        tile.width = sw; tile.height = sh; tx.clearRect(0, 0, sw, sh); tx.drawImage(G.img, sx, sy, sw, sh, 0, 0, sw, sh);
        upload(tex, tile, gl.NEAREST);
        draw(tex, sw, sh, fb.f, [sx/G.W, sy/G.H], [sw/G.W, sh/G.H]);
        gl.readPixels(0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        onTile(buf, sx, sy, sw, sh);
        k++; progress(k/n*.6, t('n_render', {k, n}));
        await yieldUI();
      }
      if (onRowDone) await onRowDone(ty*Tm, Math.min(Tm, G.H-ty*Tm), ty === ny-1);
    }
  } finally { gl.deleteFramebuffer(fb.f); gl.deleteTexture(fb.t); gl.deleteTexture(tex); gl.bindFramebuffer(gl.FRAMEBUFFER, null); render(); }
}

/* Small and medium photos: one canvas, native encoder */
export async function encodeCanvas(mime) {
  const out = document.createElement('canvas'); out.width = G.W; out.height = G.H;
  const ox = out.getContext('2d'); if (!ox) return null;
  await renderTiles(Math.min(2048, G.maxTex), (buf, sx, sy, sw, sh) => ox.putImageData(new ImageData(new Uint8ClampedArray(buf.buffer, 0, sw*sh*4), sw, sh), sx, sy));
  progress(.8, t('n_encode', {fmt:mime === 'image/png' ? 'PNG' : 'JPG'}));
  const blob = await new Promise(r => out.toBlob(r, mime, .95));
  out.width = out.height = 1;               /* free the memory at once (matters on iPhone) */
  return blob;
}

/* Large photos: band by band, no full-size canvas, so 24 and 48 MP iPhone photos work */
export async function encodeStream(png) {
  const Tm = Math.min(1024, G.maxTex), band = new Uint8Array(G.W*Tm*4), rowBytes = G.W*4;
  let jpg = null, pw = null;
  if (png) { if (!('CompressionStream' in window)) throw new Error(t('n_png_big')); pw = pngWriter(G.W, G.H); }
  else { jpg = new JPEGStream(92); jpg.begin(G.W, G.H, 92); }
  await renderTiles(Tm, (buf, sx, sy, sw, sh) => {
    for (let r = 0; r < sh; r++) band.set(buf.subarray(r*sw*4, (r+1)*sw*4), r*rowBytes+sx*4);
  }, async (y0, bh, last) => {
    const step = 128;
    for (let r = 0; r < bh; r += step) { const n = Math.min(step, bh-r), part = band.subarray(r*rowBytes, (r+n)*rowBytes);
      if (png) await pw.rows(part, n); else jpg.band(part, n);
      progress(.6+.38*((y0+r+n)/G.H), t('n_encode_p', {fmt:png?'PNG':'JPG', p:Math.round((y0+r+n)/G.H*100)})); await yieldUI(); }
  });
  if (png) return pw.finish();
  return new Blob(jpg.finish(), {type:'image/jpeg'});
}

/* Minimal streaming PNG writer (RGBA, Sub filter, zlib through CompressionStream) */
export function pngWriter(w, h) {
  const cs = new CompressionStream('deflate'), wr = cs.writable.getWriter(), out = new Response(cs.readable).arrayBuffer(), rb = w*4;
  return {
    async rows(data, n) { const o = new Uint8Array(n*(rb+1));
      for (let r = 0; r < n; r++) { const s = r*rb, d = r*(rb+1); o[d] = 1; for (let i = 0; i < 4 && i < rb; i++) o[d+1+i] = data[s+i]; for (let i = 4; i < rb; i++) o[d+1+i] = (data[s+i]-data[s+i-4]) & 255; }
      await wr.ready; wr.write(o); },
    async finish() { await wr.close(); const z = new Uint8Array(await out);
      const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer); v.setUint32(0, w); v.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 6;
      const parts = [new Uint8Array([137,80,78,71,13,10,26,10]), ...chunk('IHDR', ihdr)];
      for (let i = 0; i < z.length; i += 1<<23) parts.push(...chunk('IDAT', z.subarray(i, Math.min(z.length, i+(1<<23)))));
      parts.push(...chunk('IEND', new Uint8Array(0))); return new Blob(parts, {type:'image/png'}); }
  };
}

/* one render at a time: a second request joins the running one */
let job = null;
export function exportImage() { return job || (job = runExport().finally(() => { job = null; })); }

/* everything the exported file depends on, to drop a file that was edited away while it rendered */
const settings = () => JSON.stringify([st, G.meta, G.savedAmt, G.fileName, G.W, G.H]);

async function runExport() {
  if (!G.img) return;
  const btns = ['save', 'saveNav', 'saveM'].map(id => document.getElementById(id)).filter(Boolean);
  btns.forEach(b => b.disabled = true);
  const png = st.fmt === 'png', mime = png ? 'image/png' : 'image/jpeg', before = settings();
  try {
    let blob = null;
    if (G.W*G.H <= CANVAS_MAX) blob = await encodeCanvas(mime);
    if (!blob) blob = await encodeStream(png);   /* large photo, or the canvas refused */
    progress(1, '');
    const slug = PRESETS[st.preset].name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    blob = await attachExif(blob, png);
    const baseName = G.exportName || `${G.img.base}_${slug}`;
    if (canShareFiles() && settings() !== before) return 'stale';
    await deliver(blob, `${baseName}.${png?'png':'jpg'}`);
  } catch(e) { note(t('n_failed', {e:e?.message||e})); return false; }
  finally { btns.forEach(b => b.disabled = false); setTimeout(() => $('busy').style.width = '0', 400); }
}

/* Export the colour pipeline (preset + adjustments + curves + intensity) as a 33³ .cube LUT.
   Spatial effects (vignette, grain, gradient layers) cannot live in a 3D LUT and are left out. */
export async function exportLUT() {
  if (!G.img) return;
  const N = 33, W = N*N, gl = G.gl;
  const px = new Uint8ClampedArray(W*N*4);
  for (let g = 0; g < N; g++) for (let b = 0; b < N; b++) for (let r = 0; r < N; r++) {
    const i = (g*W + b*N + r)*4;
    px[i] = Math.round(r/(N-1)*255); px[i+1] = Math.round(g/(N-1)*255); px[i+2] = Math.round(b/(N-1)*255); px[i+3] = 255;
  }
  const tex = gl.createTexture(), fb = makeFbo(W, N), buf = new Uint8Array(W*N*4);
  try {
    upload(tex, new ImageData(px, W, N), gl.NEAREST);
    setUniforms(st.preset, G.savedAmt ?? st.amt, {...st.adj, vig:0, grain:0}, false, true);
    draw(tex, W, N, fb.f);
    gl.readPixels(0, 0, W, N, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const slug = PRESETS[st.preset].name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const base = (G.exportName || `${G.img.base}_${slug}`).replace(/"/g, '');
    const lines = [`TITLE "${base}"`, `LUT_3D_SIZE ${N}`, 'DOMAIN_MIN 0.0 0.0 0.0', 'DOMAIN_MAX 1.0 1.0 1.0', ''];
    /* .cube order: red varies fastest, then green, then blue */
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
      const i = (g*W + b*N + r)*4;
      lines.push(`${(buf[i]/255).toFixed(6)} ${(buf[i+1]/255).toFixed(6)} ${(buf[i+2]/255).toFixed(6)}`);
    }
    const blob = new Blob([lines.join('\n') + '\n'], {type:'text/plain'});
    anchorSave(blob, `${base}.cube`);
    note(t('n_exported', {info:`${base}.cube · ${N}³`}));
  } catch(e) { note(t('n_failed', {e:e?.message||e})); }
  finally { gl.deleteFramebuffer(fb.f); gl.deleteTexture(fb.t); gl.deleteTexture(tex); gl.bindFramebuffer(gl.FRAMEBUFFER, null); render(); }
}
