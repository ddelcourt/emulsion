import { G, st, t, pct, APP_VERSION } from './state.js';
import { PRESETS } from './presets.js';
import { buildLUT, drawCurves, curvesChanged, presetSeedCurves, bestChannel, isAllLinear, LINEAR, CPRE, histSoon, curveFn, clamp01 } from './curves.js';
import { load } from './decode.js';
import { exportImage, clearShare, exportLUT, shareNow, canShareFiles } from './export.js';
import { render } from './renderer.js';
import { exifSummary, metaUI, saveMeta } from './exif.js';
import { initZoom } from './zoom.js';

const $ = id => document.getElementById(id);
export const note = s => { document.getElementById('note').textContent = s; };

const TH = 132;

const touchMQ = matchMedia('(pointer:coarse) and (hover:none), (any-pointer:coarse) and (any-hover:none)');
const touchOnly = () => touchMQ.matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer:fine)').matches);
touchMQ.addEventListener?.('change', () => applyLang());

/* The invisible native thumb is 1.5rem wide, so its centre travels from .75rem to (100% - .75rem). Draw the visible thumb at that same spot so what you see is what you can grab. */
const thumbW = p => `calc(.75rem + (100% - 1.5rem) * ${p/100})`;
export function slider(id, key, min, max, val, extra = '') {
  const pct2 = (val-min)/(max-min)*100;
  return `<div class="srow clay-range ${extra}"><label for="${id}" data-i18n="${key}">${t(key)}</label>
  <div class="clay-range-input"><input class="form-control-range" id="${id}" type="range" min="${min}" max="${max}" step="1" value="${val}">
  <div class="clay-range-track"></div><div class="clay-range-progress" style="width:${thumbW(pct2)}"><div class="clay-range-thumb"></div></div></div>
  <output for="${id}">${val}</output></div>`;
}
export function syncSlider(el) { const p = (el.value-el.min)/(el.max-el.min)*100; const r = el.closest('.srow'); r.querySelector('.clay-range-progress').style.width = thumbW(p); r.querySelector('output').textContent = el.value; }
/* Touch: the native range only reacts to its (invisible) thumb on some phones, so CSS takes the input out of hit-testing there
   and the whole slider box is the drag zone. Mouse events still target the input itself and are left to the browser. */
function touchSliders() {
  let drag = null;
  const set = x => {
    const el = drag.input, r = drag.box.getBoundingClientRect(), p = clamp01((x - r.left - 12) / (r.width - 24));
    const v = String(Math.round(+el.min + p * (el.max - el.min)));
    if (v !== el.value) { el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); }
  };
  document.addEventListener('pointerdown', e => {
    const box = e.target.closest?.('.clay-range-input');
    if (!box || e.target.tagName === 'INPUT' || !e.isPrimary || e.button) return;
    drag = {box, input: box.querySelector('input'), id: e.pointerId, x: e.clientX, on: false};
    box.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on && Math.abs(e.clientX - drag.x) < 4) return;
    drag.on = true; set(e.clientX);
  });
  /* a tap sets the value on release, so a vertical scroll that starts on a slider changes nothing */
  document.addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id) return; set(e.clientX); drag = null; });
  document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
}
export const ADJ = [['exp',-100,100],['con',-100,100],['sat',-100,100],['warm',-100,100],['tint',-100,100],['fade',0,100]];
/* effects (not colour grading): sliders live on the stage, next to Intensity */
export const FX = [['grain',0,100],['vig',0,100]];

export function buildGrid() {
  $('grid').innerHTML = PRESETS.map((p, i) => `<button class="pre" type="button" data-i="${i}" aria-pressed="${i === st.preset}"><canvas width="${TH}" height="${TH}"></canvas>${p.name}</button>`).join('');
}

export function setPreset(i) {
  st.preset = (i+PRESETS.length) % PRESETS.length;
  document.querySelectorAll('.pre').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === st.preset));
  const seed = presetSeedCurves(PRESETS[st.preset]);
  for (const k in st.curves) st.curves[k] = seed[k].map(p => p.slice());
  G.sel = -1; G.ch = bestChannel(seed);
  $('cvPreset').value = isAllLinear() ? 'linear' : 'preset';
  caption(); presetTransition(); buildLUT(); drawCurves(); render(); centerPreset();
}

function presetTransition() {
  if (!G.img || !window.gsap) return;
  const src = document.getElementById('view'), prev = document.getElementById('prevView');
  if (!src || !prev) return;
  gsap.killTweensOf(prev);
  gsap.killTweensOf(src);
  gsap.set(src, {opacity: 1});
  prev.width = src.width; prev.height = src.height;
  try { const ctx = prev.getContext('2d'); ctx.clearRect(0,0,prev.width,prev.height); ctx.drawImage(src,0,0); } catch(e) { return; }
  gsap.set(prev, {opacity:1, display:'block'});
  gsap.to(prev, {opacity:0, duration:0.5, ease:'power2.inOut', onComplete:() => gsap.set(prev, {display:'none'})});
}

export function setFmt(f) {
  st.fmt = f; $('fJpg').classList.toggle('active', f === 'jpg'); $('fPng').classList.toggle('active', f === 'png');
  $('fJpg').setAttribute('aria-pressed', f === 'jpg'); $('fPng').setAttribute('aria-pressed', f === 'png');
  $('exportExt').textContent = '.' + f;
  try { localStorage.setItem('emulsion.fmt', f); } catch(e) {}
}

export function setMode(m) {
  document.documentElement.dataset.mode = m; $('themeColor')?.setAttribute('content', m === 'day' ? '#e3e2de' : '#0c0c0c');
  document.querySelectorAll('[data-setmode]').forEach(b => { const on = b.dataset.setmode === m; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  try { localStorage.setItem('emulsion.mode', m); } catch(e) {}
}

export function caption() {
  const P = PRESETS[st.preset]; $('pName').textContent = P.name+(st.preset && st.amt < 100 ? ' · '+pct(st.amt) : '');
  if (!G.img) return;
  $('cap').innerHTML = '';
  const add = (t, b) => { const e = document.createElement(b ? 'strong' : 'span'); e.textContent = t; $('cap').append(e); return e; };
  add(G.fileName, 1); add(`${G.W} × ${G.H} px`); add(st.preset ? t('at', {name:P.name, n:st.amt}) : P.name);
}


/* ---- mobile UI: bottom tabs, adjustment icon row, header actions ---- */
const mqMobile = matchMedia('(max-width:900px)');
const ADJ_ICONS = {
  exp:  '<rect x="4" y="4" width="16" height="16"/><path d="M8 9.5h5M10.5 7v5M12 16h5"/>',
  con:  '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  sat:  '<path d="M12 3.5S5.5 10.5 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3.5 12 3.5z"/>',
  warm: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/>',
  tint: '<path d="M15 4l5 5-3 3-5-5zM12.5 7.5L5 15v4h4l7.5-7.5"/>',
  fade: '<rect x="4" y="4" width="16" height="16"/><path d="M4 8h16" opacity=".85"/><path d="M4 12h16" opacity=".5"/><path d="M4 16h16" opacity=".25"/>',
};
let adjOn = null;
function adjMarks() {
  document.querySelectorAll('#adjIcons .ai').forEach(b => { const k = b.dataset.k; b.setAttribute('aria-pressed', k === adjOn); b.classList.toggle('mod', st.adj[k] !== 0); });
  ADJ.forEach(([k]) => { $('a_'+k)?.closest('.srow')?.classList.toggle('on', k === adjOn); });
}
export function buildAdjIcons() {
  const box = $('adjIcons'); if (!box) return;
  box.innerHTML = ADJ.map(([k]) => `<button class="ai" type="button" data-k="${k}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ADJ_ICONS[k]}</svg><span>${t('adj_'+k)}</span></button>`).join('');
  adjMarks();
}
function centerPreset() {
  const g = $('grid'), b = g.querySelector('[aria-pressed=true]');
  if (b && g.scrollWidth > g.clientWidth) g.scrollLeft = b.offsetLeft - (g.clientWidth-b.offsetWidth)/2;
}
function setTab(name) {
  const side = document.querySelector('.side'); side.dataset.tab = name;
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === name));
  if (name === 'presets') centerPreset();
  if (name === 'curves') drawCurves();
  viewAlign();
}
/* Mobile + Curves tab + landscape photo: slide the photo up under the parameter bar (CSS transition in mobile.css). */
function viewAlign() {
  const v = $('view'), side = document.querySelector('.side'); if (!v || !side) return;
  const w = v.clientWidth, h = v.clientHeight, on = mqMobile.matches && side.dataset.tab === 'curves' && w > h && h > 0;
  /* target: photo top edge sits right under the Intensity / Grain / Vignette bar */
  const barH = document.querySelector('.stage-bottom')?.offsetHeight || 0, free = (v.parentNode.clientHeight - h) / 2;
  v.style.setProperty('--vy', on ? Math.round(Math.min(barH - free, free)) + 'px' : '0px');
  v.classList.toggle('vtop', on);
}
function placeActions() {
  const act = document.querySelector('.cap-act'); if (!act) return;
  const host = mqMobile.matches ? $('topAct') : document.querySelector('.cap-row');
  if (act.parentNode !== host) host.append(act);
}

/* Mobile: Grain and Vignette move from the stage into the Effects tab (same elements, so their values and labels follow) */
function placeEffects() {
  FX.forEach(([k]) => {
    const row = $('a_'+k).closest('.srow'), host = mqMobile.matches ? $('sec-effects') : $(k === 'vig' ? 'vigRow' : 'grainRow');
    if (row.parentNode !== host) host.append(row);
  });
}

const DOCS = new Map(); let docSeq = 0;
async function getMd(name) {
  for (const l of G.lang === 'en' ? ['en'] : [G.lang, 'en']) {
    const key = name+'.'+l; if (DOCS.has(key)) return DOCS.get(key);
    try { const r = await fetch(`content/${key}.md`); if (r.ok) { const md = await r.text(); DOCS.set(key, md); return md; } } catch(e) {}
  }
  return null;
}
function mdToHtml(md) { const M = window.marked; const parse = M && (M.parse || M.marked?.parse); return parse ? parse.call(M, md) : null; }
export async function renderDoc(name) {
  const el = $(name === 'help' ? 'helpBody' : 'aboutBody'), my = ++docSeq;
  const md = await getMd(name); if (my !== docSeq) return;
  const html = md != null ? mdToHtml(md.replaceAll('{version}', APP_VERSION)) : null;
  if (!html) { el.textContent = t('n_doc_fail'); return; }
  el.innerHTML = html;
  el.querySelectorAll('a[href^="http"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener'; });
  if (name === 'help') shapeHelp(el);
}
/* group the help page by ## heading, put this visitor's platform first, add install status */
export function shapeHelp(el) {
  const nodes = [...el.childNodes], intro = document.createElement('div'), secs = []; let cur = null;
  for (const n of nodes) { if (n.nodeName === 'H2') { cur = document.createElement('section'); secs.push(cur); } (cur || intro).append(n); }
  const me = platform();
  for (const sec of secs) {
    const h = sec.querySelector('h2');
    for (const c of [...h.childNodes]) if (c.nodeType === 8) { const m = /platform:\s*(\w+)/.exec(c.data); if (m) sec.dataset.platform = m[1]; }
  }
  const plat = secs.filter(x => x.dataset.platform), mine = plat.find(x => x.dataset.platform === me);
  if (mine) { const b = document.createElement('small'); b.textContent = t('this_device'); mine.querySelector('h2').append(' ', b); }
  const ordered = mine ? [mine, ...secs.filter(x => x !== mine)] : secs;
  el.replaceChildren(...intro.childNodes);
  if (standalone()) { const p = document.createElement('p'); p.className = 'ok'; p.textContent = t('installed'); el.append(p); }
  else if (G.installEvt) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-primary'; b.textContent = t('install_now');
    b.addEventListener('click', async () => { const e = G.installEvt; if (!e) return; G.installEvt = null; try { await e.prompt(); await e.userChoice; } catch(err) {} renderDoc('help'); }); el.append(b); }
  el.append(...ordered);
}

export function platform() {
  const u = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(u)) return 'android';
  if (/Firefox\//.test(u)) return 'firefox';
  if (/Macintosh/.test(u) && /Safari\//.test(u) && !/Chrome|Chromium|Edg\//.test(u)) return 'mac';
  return 'desktop';
}
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function openDlg(id) {
  const d = $(id); if (!d) return;
  document.querySelectorAll('dialog[open]').forEach(x => { if (x !== d) x.close(); });
  if (id === 'dlgHelp') renderDoc('help'); if (id === 'dlgAbout') renderDoc('about');
  if (!d.open) { try { d.showModal(); } catch(e) { d.setAttribute('open', ''); } }
  d.querySelector('.dlg-b')?.scrollTo(0, 0);
}

export function applyLang() {
  document.documentElement.lang = G.lang;
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(e => { const v = t(e.dataset.i18nAria); e.setAttribute('aria-label', v); if (e.matches('button')) e.title = v; });
  const tc = touchOnly();
  $('dropT').textContent = t(tc ? 'drop_title_touch' : 'drop_title'); $('dropX').innerHTML = t(tc ? 'drop_text_touch' : 'drop_text');
  document.querySelectorAll('[data-setlang]').forEach(b => { const on = b.dataset.setlang === G.lang; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  ['save', 'saveNav', 'saveM'].forEach(id => { const b = document.getElementById(id); if (b) b.textContent = t('download'); });
  if (G.exifRaw) G.exifInfo = exifSummary(G.exifRaw);
  buildAdjIcons(); caption(); metaUI(); drawCurves();
  if ($('dlgHelp').open) renderDoc('help'); if ($('dlgAbout').open) renderDoc('about');
}

export function setLang(l) {
  if (l !== G.lang) { G.lang = l; note(''); }
  try { localStorage.setItem('emulsion.lang', l); } catch(e) {}
  applyLang();
}

function cvPos(e) { const r = $('cv').getBoundingClientRect(); return [(e.clientX-r.left)/r.width, 1-(e.clientY-r.top)/r.height]; }

export function initUI() {
  $('amtRow').innerHTML = slider('amt', 'amount', 0, 100, st.amt, 'acc');
  FX.forEach(([k, a, b]) => { $(k === 'vig' ? 'vigRow' : 'grainRow').innerHTML = slider('a_'+k, 'adj_'+k, a, b, st.adj[k]); });
  $('adj').innerHTML = ADJ.map(([k, a, b]) => slider('a_'+k, 'adj_'+k, a, b, st.adj[k])).join('');
  buildGrid();
  touchSliders();
  initZoom();
  if (!G.img) document.querySelectorAll('.pre').forEach(b => b.disabled = true);

  $('cvPreset').value = 'linear'; buildLUT(); drawCurves();

  $('fJpg').onclick = () => { setFmt('jpg'); clearShare(); prepareShare(); }; $('fPng').onclick = () => { setFmt('png'); clearShare(); prepareShare(); };
  try { const f = localStorage.getItem('emulsion.fmt'); setFmt(f === 'png' ? 'png' : 'jpg'); } catch(e) { setFmt('jpg'); }

  /* Share-sheet devices: render while the dialog is open. Controls that change the file (or use the GPU)
     wait until it is ready. */
  function saveState(busy) {
    const b = $('saveConfirm'); b.disabled = busy; b.textContent = t(busy ? 'save_preparing' : 'save_confirm');
    ['fJpg', 'fPng', 'exportLut'].forEach(id => { $(id).disabled = busy; });
    metaUI(); if (busy) { $('kExif').disabled = true; $('kGps').disabled = true; }
  }
  async function prepareShare() {
    if (!canShareFiles() || !G.img || !$('dlgSave').open) return;
    if (G.shareFile) { saveState(false); return; }
    saveState(true);
    const result = await exportImage();
    saveState(false);
    if (result === 'stale') prepareShare();             /* settings changed while rendering */
    else if (!G.shareFile) $('dlgSave').close();        /* failed, or downloaded instead: the message is behind the dialog */
  }
  function openSaveDlg() {
    if (!G.img) return;
    $('exportName').value = G.exportName || G.img.base;
    metaUI();
    openDlg('dlgSave');
    prepareShare();
  }
  async function confirmSave() {
    const raw = $('exportName').value.trim();
    G.exportName = raw || null;
    if (!canShareFiles()) { $('dlgSave').close(); exportImage(); return; }
    if (!G.shareFile) return;
    const name = raw ? `${raw}.${st.fmt}` : G.shareFile.name;
    if (await shareNow(name)) $('dlgSave').close();
  }
  const saveBtnClick = () => openSaveDlg();
  ['save', 'saveNav', 'saveM'].forEach(id => { const b = document.getElementById(id); if (b) b.onclick = saveBtnClick; });
  $('saveConfirm').onclick = confirmSave;
  $('exportName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmSave(); } });
  $('exportLut').onclick = async () => { await exportLUT(); prepareShare(); };   /* exporting a LUT re-renders, which drops the prepared file */
  $('btnReplace').onclick = () => $('file').click();

  /* Mobile: tabs, adjustment icons, header actions */
  buildAdjIcons();
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setTab(document.querySelector('.side').dataset.tab === b.dataset.tab ? '' : b.dataset.tab)));
  $('adjIcons').addEventListener('click', e => { const b = e.target.closest('.ai'); if (!b) return; adjOn = adjOn === b.dataset.k ? null : b.dataset.k; adjMarks(); });
  placeActions(); mqMobile.addEventListener('change', placeActions);
  placeEffects(); mqMobile.addEventListener('change', placeEffects);
  setTab('presets');
  /* toast: any note fades out after 2 s */
  const noteEl = $('note'); let nt1, nt2;
  new MutationObserver(() => {
    if (!noteEl.textContent) return;
    clearTimeout(nt1); clearTimeout(nt2); noteEl.classList.remove('out');
    nt1 = setTimeout(() => noteEl.classList.add('out'), 2000);
    nt2 = setTimeout(() => { noteEl.textContent = ''; noteEl.classList.remove('out'); }, 2400);
  }).observe(noteEl, {childList:true, characterData:true, subtree:true});
  const ro = new ResizeObserver(viewAlign); ro.observe($('view')); ro.observe($('view').parentNode); ro.observe(document.querySelector('.stage-bottom')); mqMobile.addEventListener('change', viewAlign);

  /* Original toggle */
  $('btnOriginal').onclick = () => {
    if (!G.img) return;
    if (G.savedAmt !== null) {
      st.amt = G.savedAmt; G.savedAmt = null;
      $('btnOriginal').classList.remove('active'); $('btnOriginal').setAttribute('aria-pressed','false');
      const el = $('amt'); if (el) { el.value = st.amt; syncSlider(el); }
    } else {
      G.savedAmt = st.amt > 0 ? st.amt : 100;
      st.amt = 0;
      $('btnOriginal').classList.add('active'); $('btnOriginal').setAttribute('aria-pressed','true');
      const el = $('amt'); if (el) { el.value = 0; syncSlider(el); }
    }
    caption(); render();
  };

  $('kExif').onchange = e => { G.meta.camera = e.target.checked; saveMeta(); metaUI(); clearShare(); prepareShare(); };
  $('kGps').onchange = e => { G.meta.gps = e.target.checked; saveMeta(); metaUI(); clearShare(); prepareShare(); };
  metaUI();

  document.querySelectorAll('.tog').forEach(tog => tog.addEventListener('click', () => {
    const open = tog.getAttribute('aria-expanded') !== 'true';
    tog.setAttribute('aria-expanded', open);
    $(tog.getAttribute('aria-controls')).hidden = !open;
    const ctrl = tog.getAttribute('aria-controls');
    if (open && (ctrl === 'sec-adjust' || ctrl === 'sec-curves') && matchMedia('(min-width:901px)').matches) {
      const pt = document.querySelector('[aria-controls="sec-presets"]');
      if (pt) { pt.setAttribute('aria-expanded', 'false'); $('sec-presets').hidden = true; }
    }
  }));

  setMode(document.documentElement.dataset.mode === 'day' ? 'day' : 'night');
  document.querySelectorAll('[data-setmode]').forEach(b => b.addEventListener('click', () => { setMode(b.dataset.setmode); b.closest('dialog.msheet')?.close(); }));
  /* mobile menu sheet is modal: tapping the dimmed area outside it closes it */
  document.querySelectorAll('dialog.msheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }));

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); G.installEvt = e; if ($('dlgHelp').open) renderDoc('help'); });
  addEventListener('appinstalled', () => { G.installEvt = null; if ($('dlgHelp').open) renderDoc('help'); });

  /* Curve editor channel buttons */
  document.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { G.ch = b.dataset.ch; G.sel = -1; drawCurves(); });
  $('cvReset').onclick = () => { const seed = presetSeedCurves(PRESETS[st.preset]); st.curves[G.ch] = seed[G.ch].map(p => p.slice()); G.sel = -1; curvesChanged(); };
  $('cvResetM').onclick = () => $('cvResetAll').click();
  $('cvResetAll').onclick = () => { const seed = presetSeedCurves(PRESETS[st.preset]); for (const k in st.curves) st.curves[k] = seed[k].map(p => p.slice()); G.sel = -1; curvesChanged(); };
  $('cvPreset').onchange = e => { const P = CPRE[e.target.value]; if (!P) return; for (const k in st.curves) st.curves[k] = (P[k] || LINEAR()).map(p => p.slice()); G.sel = -1; curvesChanged(false); };

  /* Curve editor pointer/keyboard events */
  $('cv').addEventListener('pointerdown', e => {
    const [x, y] = cvPos(e), pts = st.curves[G.ch], r = $('cv').getBoundingClientRect(), tol = (e.pointerType === 'mouse' ? 12 : 22)/r.width;
    /* nearest point within reach: with a finger-sized reach, two points can both qualify */
    const dist = p => Math.max(Math.abs(p[0]-x), Math.abs(p[1]-y));
    let i = pts.reduce((best, p, k) => dist(p) < (best < 0 ? tol : dist(pts[best])) ? k : best, -1);
    if (i < 0) {
      if (pts.length >= 16) return;
      const ny = clamp01(curveFn(pts)(x));
      if (Math.abs(ny-y) > 24/r.width) return;          /* only clicks near the curve add a point */
      i = pts.findIndex(p => p[0] > x); if (i < 0) i = pts.length;
      if ((pts[i-1] && x-pts[i-1][0] < .01) || (pts[i] && pts[i][0]-x < .01)) return;
      pts.splice(i, 0, [x, ny]);
    }
    G.sel = i; G.drag = {i, out:false}; $('cv').setPointerCapture(e.pointerId); $('cv').focus({preventScroll:true}); curvesChanged();
  });
  $('cv').addEventListener('pointermove', e => {
    if (!G.drag) return; const pts = st.curves[G.ch], i = G.drag.i; let [x, y] = cvPos(e);
    const end = i === 0 || i === pts.length-1;
    G.drag.out = !end && pts.length > 2 && (x < -.12 || x > 1.12 || y < -.12 || y > 1.12);
    const lo = i > 0 ? pts[i-1][0]+.01 : 0, hi = i < pts.length-1 ? pts[i+1][0]-.01 : 1;
    pts[i] = [Math.min(hi, Math.max(lo, clamp01(x))), clamp01(y)]; curvesChanged();
  });
  const endDrag = () => { if (!G.drag) return; if (G.drag.out) { st.curves[G.ch].splice(G.drag.i, 1); G.sel = -1; } G.drag = null; curvesChanged(); };
  $('cv').addEventListener('pointerup', endDrag); $('cv').addEventListener('pointercancel', endDrag);
  $('cv').addEventListener('dblclick', e => { const pts = st.curves[G.ch]; if (G.sel > 0 && G.sel < pts.length-1) { pts.splice(G.sel, 1); G.sel = -1; curvesChanged(); } });
  $('cv').addEventListener('keydown', e => {
    const pts = st.curves[G.ch];
    if (e.key === 'Tab' || !pts.length) return;
    if (G.sel < 0 && /^Arrow/.test(e.key)) { G.sel = 0; drawCurves(); e.preventDefault(); return; }
    const p = pts[G.sel]; if (!p) return; const k = (e.shiftKey ? 10 : 1)/255;
    const lo = G.sel > 0 ? pts[G.sel-1][0]+.01 : 0, hi = G.sel < pts.length-1 ? pts[G.sel+1][0]-.01 : 1;
    if (e.key === 'ArrowUp') p[1] = clamp01(p[1]+k); else if (e.key === 'ArrowDown') p[1] = clamp01(p[1]-k);
    else if (e.key === 'ArrowLeft') p[0] = Math.max(lo, p[0]-k); else if (e.key === 'ArrowRight') p[0] = Math.min(hi, p[0]+k);
    else if (e.key === '[') G.sel = Math.max(0, G.sel-1); else if (e.key === ']') G.sel = Math.min(pts.length-1, G.sel+1);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && G.sel > 0 && G.sel < pts.length-1) { pts.splice(G.sel, 1); G.sel = -1; }
    else return;
    e.preventDefault(); curvesChanged();
  });

  /* Preset grid */
  $('grid').addEventListener('click', e => { const b = e.target.closest('.pre'); if (b && !b.disabled) setPreset(+b.dataset.i); });
  $('grid').addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setPreset(st.preset+(e.key === 'ArrowRight' ? 1 : -1)); document.querySelector(`.pre[data-i="${st.preset}"]`)?.focus(); } });

  /* Sliders */
  document.querySelector('.side').addEventListener('input', e => {
    const el = e.target; if (el.type !== 'range') return; syncSlider(el);
    st.adj[el.id.slice(2)] = +el.value; adjMarks(); caption(); render();
  });
  document.querySelector('.side').addEventListener('dblclick', e => {
    const l = e.target.closest('.srow label'); if (!l) return; const el = $(l.htmlFor); el.value = 0; el.dispatchEvent(new Event('input', {bubbles:true}));
  });
  /* Stage sliders: intensity, grain, vignette (double-click a label to reset) */
  $('stageInt').addEventListener('input', e => {
    const el = e.target; if (el.type !== 'range') return; syncSlider(el);
    if (el.id !== 'amt') { st.adj[el.id.slice(2)] = +el.value; caption(); render(); return; }
    if (G.savedAmt !== null) { G.savedAmt = null; $('btnOriginal').classList.remove('active'); $('btnOriginal').setAttribute('aria-pressed','false'); }
    st.amt = +el.value; caption(); render();
  });
  $('stageInt').addEventListener('dblclick', e => {
    const g = e.target.closest('.si-grp'); const el = g && g.querySelector('input[type=range]'); if (!el) return;
    el.value = el.id === 'amt' ? 100 : 0; el.dispatchEvent(new Event('input', {bubbles:true}));
  });
  $('resetAdj').onclick = () => { ADJ.forEach(([k]) => { st.adj[k] = 0; const el = $('a_'+k); el.value = 0; syncSlider(el); }); adjMarks(); render(); };

  /* Dialog open/close */
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o) { openDlg(o.dataset.open); return; }
    const c = e.target.closest('[data-close]'); if (c) { c.closest('dialog')?.close(); return; }
    if (e.target.tagName === 'DIALOG') { const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); }
  });

  /* Language buttons */
  document.querySelectorAll('[data-setlang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.setlang)));

  /* Fullscreen */
  let wasAppFullscreen = false;
  function toggleFullscreen() {
    const el = document.getElementById('stageEl');
    if (!el) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl === el) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      wasAppFullscreen = (fsEl === document.documentElement);
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {});
    }
  }
  function toggleAppFullscreen() {
    const el = document.documentElement;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl === el) {
      wasAppFullscreen = false;
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      wasAppFullscreen = false;
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {});
    }
  }
  function onFullscreenChange() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    const isStageFS = fsEl === document.getElementById('stageEl');
    const isAppFS   = fsEl === document.documentElement;
    if (!isStageFS && !isAppFS && wasAppFullscreen) {
      wasAppFullscreen = false;
      document.documentElement.requestFullscreen?.().catch(() => {});
      return;
    }
    if (!isStageFS) wasAppFullscreen = false;
    const stageIcon = document.querySelector('#btnFullscreen .material-symbols-outlined');
    const stageBtn  = document.getElementById('btnFullscreen');
    if (stageIcon) stageIcon.textContent = isStageFS ? 'fullscreen_exit' : 'fullscreen';
    if (stageBtn)  { const l = t(isStageFS ? 'fullscreen_exit' : 'fullscreen'); stageBtn.setAttribute('aria-label', l); stageBtn.title = l; }
    const appIcon = document.querySelector('#btnAppFullscreen .material-symbols-outlined');
    const appBtn  = document.getElementById('btnAppFullscreen');
    if (appIcon) appIcon.textContent = isAppFS ? 'fullscreen_exit' : 'fullscreen';
    if (appBtn)  { const l = t(isAppFS ? 'fullscreen_exit' : 'fullscreen'); appBtn.setAttribute('aria-label', l); appBtn.title = l; }
  }
  $('btnFullscreen').onclick = toggleFullscreen;
  $('btnAppFullscreen').onclick = toggleAppFullscreen;
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  /* Drop / pick file handlers */
  $('drop').onclick = () => $('file').click();
  $('file').onchange = e => { load(e.target.files[0]); e.target.value = ''; };
  let depth = 0;
  addEventListener('dragenter', e => { e.preventDefault(); depth++; $('well').classList.add('over'); });
  addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('well').classList.remove('over'); } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); depth = 0; $('well').classList.remove('over'); const f = [...(e.dataTransfer?.files || [])].find(x => /^image\//.test(x.type)) || e.dataTransfer?.files?.[0]; load(f); });
}

