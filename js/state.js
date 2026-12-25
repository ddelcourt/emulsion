export const st = {
  preset: 0, amt: 100,
  adj: { exp:0, con:0, sat:0, warm:0, tint:0, fade:0, vig:0, grain:0 },
  fmt: 'jpg',
  curves: { rgb:[[0,0],[1,1]], r:[[0,0],[1,1]], g:[[0,0],[1,1]], b:[[0,0],[1,1]] }
};
export const G = {
  gl:null, curveTex:null, idTex:null, maxTex:4096,
  img:null, W:0, H:0, fileName:'photo',
  texPrev:null, texThumb:null, prevW:0, prevH:0, thumbW:0, thumbH:0,
  exifRaw:null, exifInfo:null, meta:{camera:true, gps:false},
  heifLib:null, shareFile:null, installEvt:null,
  hist:{rgb:null,r:null,g:null,b:null}, histT:0, histFb:null,
  raf:0,
  ch:'rgb', sel:-1, drag:null,
  exportName: null, savedAmt: null,
};
G.lang = (() => {
  try { const l = localStorage.getItem('emulsion.lang'); if (l === 'en' || l === 'fr') return l; } catch(e) {}
  for (const x of navigator.languages || [navigator.language || 'en']) {
    if (/^fr/i.test(x)) return 'fr';
    if (/^en/i.test(x)) return 'en';
  }
  return 'en';
})();
export const APP_VERSION = '1.4.9 · 2026-12-25';
export function t(k, v) {
  const D = window.I18N || {};
  let s = (D[G.lang] && D[G.lang][k]) ?? (D.en && D.en[k]) ?? k;
  if (v) s = s.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m);
  return s;
}
export const pct = n => n + (G.lang === 'fr' ? '\u00A0%' : '%');

/* Adjustments as rendered: while "Original" is on, the effects (vignette, grain) are switched off too */
export const liveAdj = () => G.savedAmt !== null ? {...st.adj, vig:0, grain:0} : st.adj;
