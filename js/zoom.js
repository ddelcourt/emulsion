/* Mobile: pinch, drag and double-tap zoom on the photo alone; the interface keeps its size.
   Uses the CSS `scale` / `translate` properties, so it does not disturb the `transform` used to lift the photo on the Curves tab. */

const MAX = 4, TAP_ZOOM = 2.5;
const mobile = matchMedia('(max-width:900px)');
let well, view, prev, s = 1, x = 0, y = 0;   /* scale, and offset of the photo's centre from its resting place */
const fingers = new Map();
let tap = null, lastTap = null;

/* how much of the stage the top slider and the open panel (or the tab bar) cover */
function covered() {
  const r = well.getBoundingClientRect(), panel = [...document.querySelectorAll('.side .blk:not(.blk-curves)')].find(b => b.offsetParent) || document.getElementById('tabbar');
  return {top: document.querySelector('.stage-bottom').offsetHeight, bottom: Math.max(0, r.bottom - panel.getBoundingClientRect().top)};
}

function apply() {
  if (s === 1) x = y = 0;
  else {
    const w = view.offsetWidth*s/2, h = view.offsetHeight*s/2, bw = well.clientWidth/2, bh = well.clientHeight/2, c = covered();
    const mx = Math.max(0, w - bw), my = Math.max(0, h - bh);
    x = Math.min(mx, Math.max(-mx, x));
    /* vertically, each edge of the photo can be dragged clear of the bar that covers it */
    y = Math.min(Math.max(my, h - bh + c.top), Math.max(Math.min(-my, bh - c.bottom - h), y));
  }
  for (const c of [view, prev]) { c.style.scale = s === 1 ? '' : s; c.style.translate = s === 1 ? '' : `${x}px ${y}px`; }
  view.classList.toggle('zoomed', s > 1);
}

export function resetZoom() { if (!view) return; s = 1; x = y = 0; apply(); }

/* change the scale while the photo point under `from` ends up under `to` (both measured from the well's centre) */
function zoomAt(next, from, to = from) {
  next = Math.min(MAX, Math.max(1, next));
  x = to.x - (from.x - x)*next/s; y = to.y - (from.y - y)*next/s; s = next; apply();
}

const at = e => { const r = well.getBoundingClientRect(); return {x: e.clientX - r.left - r.width/2, y: e.clientY - r.top - r.height/2}; };
const mid = (a, b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
const gap = (a, b) => Math.hypot(a.x-b.x, a.y-b.y);

export function initZoom() {
  well = document.getElementById('well'); view = document.getElementById('view'); prev = document.getElementById('prevView');

  well.addEventListener('pointerdown', e => {
    if (!mobile.matches || !well.classList.contains('has') || fingers.size >= 2) return;
    fingers.set(e.pointerId, at(e)); well.setPointerCapture(e.pointerId);
    tap = fingers.size === 1 ? {...at(e), time:e.timeStamp} : null;
  });
  well.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId)) return;
    const before = [...fingers.values()];
    fingers.set(e.pointerId, at(e));
    const after = [...fingers.values()];
    if (tap && gap(tap, after[0]) > 10) tap = null;
    if (after.length === 2) zoomAt(s * gap(...after)/(gap(...before) || 1), mid(...before), mid(...after));
    else if (s > 1) { x += after[0].x - before[0].x; y += after[0].y - before[0].y; apply(); }
  });
  const end = e => {
    if (!fingers.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && tap && e.timeStamp - tap.time < 300) {
      if (lastTap && e.timeStamp - lastTap.time < 350 && gap(tap, lastTap) < 30) { zoomAt(s > 1 ? 1 : TAP_ZOOM, tap); lastTap = null; }
      else lastTap = {...tap, time:e.timeStamp};
    }
    tap = null;
  };
  well.addEventListener('pointerup', end); well.addEventListener('pointercancel', end);
  /* iOS Safari also runs its own page zoom from these events */
  for (const n of ['gesturestart', 'gesturechange']) well.addEventListener(n, e => { if (mobile.matches) e.preventDefault(); });

  /* rotation, window resize, another photo: back to the fitted view */
  const ro = new ResizeObserver(resetZoom); ro.observe(view); ro.observe(well);
  mobile.addEventListener('change', resetZoom);
}
