import { G, st, liveAdj } from './state.js';
import { PRESETS } from './presets.js';
import { setUniforms, draw, makeFbo } from './webgl.js';
import { curveFn, buildLUT, clamp01, drawCurves, presetSeedCurves, histSoon } from './curves.js';
import { clearShare } from './export.js';

const TH = 132;

export function render(hist = true) {
  clearShare();
  if (hist) histSoon();
  if (G.raf) return;
  G.raf = requestAnimationFrame(() => {
    G.raf = 0;
    if (!G.texPrev) return;
    setUniforms(st.preset, st.amt, liveAdj());
    draw(G.texPrev, G.prevW, G.prevH, null);
  });
}

export function renderThumbs() {
  const gl = G.gl;
  const fb = makeFbo(G.thumbW, G.thumbH), buf = new Uint8Array(G.thumbW*G.thumbH*4);
  const s = Math.min(G.thumbW, G.thumbH), sx = (G.thumbW-s)/2, sy = (G.thumbH-s)/2;
  document.querySelectorAll('.pre').forEach(b => { const i = +b.dataset.i;
    const sd = presetSeedCurves(PRESETS[i]), fM = curveFn(sd.rgb), fR = curveFn(sd.r), fGf = curveFn(sd.g), fB = curveFn(sd.b);
    const tl = new Uint8Array(1024); for (let j = 0; j < 256; j++) { const v = clamp01(fM(j/255)); tl[j*4] = Math.round(clamp01(fR(v))*255); tl[j*4+1] = Math.round(clamp01(fGf(v))*255); tl[j*4+2] = Math.round(clamp01(fB(v))*255); tl[j*4+3] = 255; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.curveTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, tl); gl.activeTexture(gl.TEXTURE0);
    setUniforms(i, 100, {exp:0,con:0,sat:0,warm:0,tint:0,fade:0,vig:0,grain:0}); draw(G.texThumb, G.thumbW, G.thumbH, fb.f, [0,0], [1,1]);
    gl.readPixels(0, 0, G.thumbW, G.thumbH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    /* one scratch canvas per thumbnail: WebKit may run drawImage after a reused source has been overwritten,
       which showed each preset with the next one's colours */
    const tmp = document.createElement('canvas'); tmp.width = G.thumbW; tmp.height = G.thumbH; tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf), G.thumbW, G.thumbH), 0, 0);
    const c = b.querySelector('canvas').getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(tmp, sx, sy, s, s, 0, 0, TH, TH); });
  gl.deleteFramebuffer(fb.f); gl.deleteTexture(fb.t); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  buildLUT(); /* restore the user's current LUT after thumbnail rendering */
}
