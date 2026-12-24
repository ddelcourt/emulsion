import { G, st, t } from './state.js';
import { PRESETS } from './presets.js';
import { setUniforms, draw, makeFbo } from './webgl.js';
import { render } from './renderer.js';

export const CH = { rgb:'var(--ink)', r:'#ff4438', g:'#33c759', b:'#4a86ff' };
export const LINEAR = () => [[0,0],[1,1]];
export const CPRE = {
  linear: {},
  contrast: { rgb:[[0,0],[.25,.2],[.75,.8],[1,1]] },
  strong: { rgb:[[0,0],[.25,.14],[.75,.86],[1,1]] },
  cross: { r:[[0,0],[.25,.18],[.75,.86],[1,1]], g:[[0,0],[.25,.2],[.75,.83],[1,1]], b:[[0,.13],[.5,.5],[1,.8]] },
  matte: { rgb:[[0,.1],[.25,.27],[.75,.78],[1,.94]] },
  negative: { rgb:[[0,1],[1,0]] },
};

/* Fritsch–Carlson monotone cubic: smooth, never overshoots between points */
export function curveFn(pts) {
  const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1]);
  if (n < 2) return () => y[0] ?? 0;
  const d = [], m = new Array(n);
  for (let i = 0; i < n-1; i++) { const dx = x[i+1]-x[i]; d[i] = dx > 1e-6 ? (y[i+1]-y[i])/dx : 0; }
  m[0] = d[0]; m[n-1] = d[n-2];
  for (let i = 1; i < n-1; i++) m[i] = d[i-1]*d[i] <= 0 ? 0 : (d[i-1]+d[i])/2;
  for (let i = 0; i < n-1; i++) { if (d[i] === 0) { m[i] = 0; m[i+1] = 0; continue; } const a = m[i]/d[i], b = m[i+1]/d[i], s = a*a+b*b; if (s > 9) { const t = 3/Math.sqrt(s); m[i] = t*a*d[i]; m[i+1] = t*b*d[i]; } }
  return t => {
    if (t <= x[0]) return y[0]; if (t >= x[n-1]) return y[n-1];
    let i = 0; while (i < n-2 && t > x[i+1]) i++;
    const h = x[i+1]-x[i]; if (h < 1e-6) return y[i+1];
    const u = (t-x[i])/h, u2 = u*u, u3 = u2*u;
    return (2*u3-3*u2+1)*y[i]+(u3-2*u2+u)*h*m[i]+(-2*u3+3*u2)*y[i+1]+(u3-u2)*h*m[i+1];
  };
}

export const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const isLinear = p => p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1;
export const bestChannel = seed => !isLinear(seed.rgb) ? 'rgb' : !isLinear(seed.r) ? 'r' : !isLinear(seed.g) ? 'g' : 'rgb';
export const pathOf = pts => { const f = curveFn(pts); let d = ''; for (let i = 0; i <= 128; i++) { const x = i/128; d += (i ? 'L' : 'M') + (x*256).toFixed(1) + ',' + ((1-clamp01(f(x)))*256).toFixed(1); } return d; };

export function buildLUT() {
  const gl = G.gl;
  const M = curveFn(st.curves.rgb), R = curveFn(st.curves.r), Gf = curveFn(st.curves.g), B = curveFn(st.curves.b);
  const lut = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) { const v = clamp01(M(i/255)); lut[i*4] = Math.round(clamp01(R(v))*255); lut[i*4+1] = Math.round(clamp01(Gf(v))*255); lut[i*4+2] = Math.round(clamp01(B(v))*255); lut[i*4+3] = 255; }
  if (gl) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.curveTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, lut); gl.activeTexture(gl.TEXTURE0); }
  return lut;
}

export const isAllLinear = () => ['rgb','r','g','b'].every(k => isLinear(st.curves[k]));

/* histogram of the graded result: preset + adjustments + curves + intensity (effects excluded) */
export function histSoon() { clearTimeout(G.histT); G.histT = setTimeout(computeHist, 140); }

export function computeHist() {
  const gl = G.gl;
  if (!G.texThumb || !gl) return;
  if (!G.histFb || G.histFb.w !== G.thumbW || G.histFb.h !== G.thumbH) {
    if (G.histFb) { gl.deleteFramebuffer(G.histFb.f); gl.deleteTexture(G.histFb.t); }
    G.histFb = makeFbo(G.thumbW, G.thumbH); G.histFb.w = G.thumbW; G.histFb.h = G.thumbH;
  }
  /* the colour grade as displayed, minus the effects (grain, vignette), which are not colour grading */
  setUniforms(st.preset, st.amt, {...st.adj, vig:0, grain:0}); draw(G.texThumb, G.thumbW, G.thumbH, G.histFb.f, [0,0], [1,1]);
  const px = new Uint8Array(G.thumbW*G.thumbH*4); gl.readPixels(0, 0, G.thumbW, G.thumbH, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const h = { rgb:new Float32Array(256), r:new Float32Array(256), g:new Float32Array(256), b:new Float32Array(256) };
  for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i+1], b = px[i+2]; h.r[r]++; h.g[g]++; h.b[b]++; h.rgb[Math.round(.299*r+.587*g+.114*b)]++; }
  G.hist = h; drawCurves();
}

export function histPath(a) {
  if (!a) return ''; let mx = 0; for (let i = 1; i < 255; i++) mx = Math.max(mx, a[i]); mx = Math.sqrt(mx || 1);
  let d = 'M0,256'; for (let i = 0; i < 256; i++) { const v = Math.min(1, Math.sqrt(a[i])/mx); d += `L${i+.5},${(256-v*236).toFixed(1)}`; } return d + 'L256,256Z';
}

export function drawCurves() {
  const $ = id => document.getElementById(id);
  const cv = $('cv'), pts = st.curves[G.ch], col = CH[G.ch];
  let s = `<path class="hist" d="${histPath(G.hist[G.ch])}"/>`;
  for (const g of [64,128,192]) s += `<line class="gr" x1="${g}" y1="0" x2="${g}" y2="256"/><line class="gr" x1="0" y1="${g}" x2="256" y2="${g}"/>`;
  s += `<rect class="frame" x="0" y="0" width="256" height="256"/>`;
  s += `<line class="base" x1="0" y1="256" x2="256" y2="0"/>`;
  for (const k of ['rgb','r','g','b']) if (k !== G.ch && !isLinear(st.curves[k])) s += `<path class="ghost" stroke="${CH[k]}" d="${pathOf(st.curves[k])}"/>`;
  s += `<path class="curve" stroke="${col}" d="${pathOf(pts)}"/>`;
  pts.forEach((p, i) => { s += `<circle class="pt${i === G.sel ? ' on' : ''}${G.drag && G.drag.i === i && G.drag.out ? ' gone' : ''}" style="color:${col}" stroke="${col}" cx="${p[0]*256}" cy="${(1-p[1])*256}" r="4.5"/>`; });
  cv.innerHTML = s;
  document.querySelectorAll('[data-ch]').forEach(b => { const on = b.dataset.ch === G.ch; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  const p = pts[G.sel]; $('cvRead').textContent = p ? t('cv_read', {i:Math.round(p[0]*255), o:Math.round(p[1]*255)}) : '';
}

export function curvesChanged(custom=true) {
  const $ = id => document.getElementById(id);
  if (custom) {
    const seed = presetSeedCurves(PRESETS[st.preset]);
    const atSeed = ['rgb','r','g','b'].every(k => { const a = st.curves[k], b = seed[k]; return a.length === b.length && a.every((p, i) => Math.abs(p[0]-b[i][0]) < .001 && Math.abs(p[1]-b[i][1]) < .001); });
    $('cvPreset').value = atSeed && !isAllLinear() ? 'preset' : isAllLinear() ? 'linear' : 'custom';
  }
  buildLUT(); drawCurves(); render(false); histSoon();
}

/* Compute per-channel seed curves by running the preset through the full WebGL shader
   on a 256-entry grey ramp with position fixed at the image centre.
   uOrigin=[0.5,0.5] + uScale=[0,0] keeps all blend layers at the centre pixel while
   vUv still sweeps 0→1 to sample the grey-ramp source (idTex).
   Solid-fill layers are captured here (position-independent → exact).
   Gradient layers are excluded (position-dependent → stay in the shader pipeline only).
   The result is cached on preset._seed. */
export function presetSeedCurves(preset) {
  const gl = G.gl;
  if (preset._seed) return preset._seed;
  const L = () => [[0,0],[1,1]];
  const pi = PRESETS.indexOf(preset);
  const fb = makeFbo(256, 1);
  /* forSeed=true: all matrix ops + only solid-fill layers, zero adjustments */
  setUniforms(pi, 100, {exp:0,con:0,sat:0,warm:0,tint:0,fade:0,vig:0,grain:0}, true);
  /* idTex doubles as both the grey-ramp source image and the identity LUT bypass */
  draw(G.idTex, 256, 1, fb.f, [.5,.5], [0,0], G.idTex);
  const buf = new Uint8Array(256*4);
  gl.readPixels(0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  gl.deleteFramebuffer(fb.f); gl.deleteTexture(fb.t); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  /* sample 5 key input values: 0, 64, 128, 192, 255 */
  const xs = [0,64,128,192,255], rP = [], gP = [], bP = [];
  for (const i of xs) { const v = i/255; rP.push([v, buf[i*4]/255]); gP.push([v, buf[i*4+1]/255]); bP.push([v, buf[i*4+2]/255]); }
  /* identity: no meaningful tonal effect at the centre (e.g. gradient-only presets) */
  if (rP.every(([x,y]) => Math.abs(x-y) < .003) && gP.every(([x,y]) => Math.abs(x-y) < .003) && bP.every(([x,y]) => Math.abs(x-y) < .003))
    return preset._seed = { rgb:L(), r:L(), g:L(), b:L() };
  /* all channels equal → RGB master keeps the editor clean */
  const same = rP.every((p, i) => Math.abs(p[1]-gP[i][1]) < .003 && Math.abs(p[1]-bP[i][1]) < .003);
  return preset._seed = same ? { rgb:rP, r:L(), g:L(), b:L() } : { rgb:L(), r:rP, g:gP, b:bP };
}
