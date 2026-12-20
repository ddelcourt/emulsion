import { G, t } from './state.js';

/* Initialize meta preferences from localStorage */
try {
  const m = JSON.parse(localStorage.getItem('emulsion.meta') || '{}');
  if (typeof m.camera === 'boolean') G.meta.camera = m.camera;
  if (typeof m.gps === 'boolean') G.meta.gps = m.gps;
} catch(e) {}

export const asc = (u, o, n) => String.fromCharCode(...u.subarray(o, o+n));

/* find the TIFF block (EXIF payload) inside a JPEG, PNG or WebP file */
export function findExif(u) {
  if (u[0] === 0xFF && u[1] === 0xD8) {
    let p = 2;
    while (p+4 <= u.length) {
      if (u[p] !== 0xFF) break;
      while (u[p+1] === 0xFF) p++;
      const m = u[p+1];
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
      if (m === 0xDA || m === 0xD9) break;
      const L = (u[p+2] << 8) | u[p+3];
      if (m === 0xE1 && L > 8 && asc(u, p+4, 4) === 'Exif' && u[p+8] === 0 && u[p+9] === 0) return u.slice(p+10, p+2+L);
      p += 2+L;
    }
    return null;
  }
  if (u[0] === 0x89 && asc(u, 1, 3) === 'PNG') {
    let p = 8;
    while (p+8 <= u.length) { const L = ((u[p] << 24)|(u[p+1] << 16)|(u[p+2] << 8)|u[p+3]) >>> 0, t = asc(u, p+4, 4);
      if (t === 'eXIf') return u.slice(p+8, p+8+L);
      if (t === 'IEND') break; p += 12+L; }
    return null;
  }
  if (asc(u, 4, 4) === 'ftyp') return findExifHeif(u);
  if (asc(u, 0, 4) === 'RIFF' && asc(u, 8, 4) === 'WEBP') {
    let p = 12;
    while (p+8 <= u.length) { const t = asc(u, p, 4), L = u[p+4]|(u[p+5] << 8)|(u[p+6] << 16)|(u[p+7] << 24);
      if (t === 'EXIF') { let d = u.slice(p+8, p+8+L); if (asc(d, 0, 4) === 'Exif') d = d.slice(6); return d; }
      p += 8+L+(L&1); }
  }
  return null;
}

/* minimal TIFF reader/writer over a Uint8Array */
export function tiff(t) {
  if (t.length < 8) throw 0;
  const le = t[0] === 0x49 && t[1] === 0x49; if (!le && !(t[0] === 0x4D && t[1] === 0x4D)) throw 0;
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const T = { t, le,
    u16: o => dv.getUint16(o, le), u32: o => dv.getUint32(o, le), s16: (o, v) => dv.setUint16(o, v, le), s32: (o, v) => dv.setUint32(o, v, le),
    SIZE: {1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8},
    entries(o) { if (!o || o+2 > t.length) return []; const n = T.u16(o), a = []; if (o+2+n*12+4 > t.length) throw 0;
      for (let i = 0; i < n; i++) { const e = o+2+i*12, type = T.u16(e+2), count = T.u32(e+4), size = (T.SIZE[type]||1)*count;
        a.push({ pos:e, tag:T.u16(e), type, count, size, val:size<=4?e+8:T.u32(e+8) }); }
      return a; },
    find(o, tag) { return T.entries(o).find(e => e.tag === tag); },
    str(e) { return e ? asc(t, e.val, Math.min(e.count, 200)).replace(/\0+$/, '').trim() : ''; },
    num(e) { if (!e) return null; if (e.type === 3) return T.u16(e.val); if (e.type === 4) return T.u32(e.val);
      if (e.type === 5) { const d = T.u32(e.val+4); return d ? T.u32(e.val)/d : null; }
      if (e.type === 10) { const d = dv.getInt32(e.val+4, le); return d ? dv.getInt32(e.val, le)/d : null; }
      if (e.type === 12) return dv.getFloat64(e.val, le); return null; },
    ifd0: () => dv.getUint32(4, le) };
  return T;
}

export function exifSummary(raw) {
  try {
    const T = tiff(raw), i0 = T.ifd0(), ex = T.find(i0, 0x8769), eo = ex ? T.u32(ex.val) : 0, gp = T.find(i0, 0x8825);
    const make = T.str(T.find(i0, 0x010F)), model = T.str(T.find(i0, 0x0110));
    const cam = model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(' ');
    const f = T.num(T.find(eo, 0x829D)), x = T.num(T.find(eo, 0x829A)), iso = T.num(T.find(eo, 0x8827));
    const d = (T.str(T.find(eo, 0x9003)) || T.str(T.find(i0, 0x0132))).replace(/^(\d{4}):(\d\d):(\d\d).*/, '$1\u2011$2\u2011$3');
    const gps = !!(gp && T.entries(T.u32(gp.val)).some(e => e.tag === 2 || e.tag === 4));
    const parts = [cam, f && ('f/'+(Math.round(f*10)/10)), x && (x >= 1 ? x+' s' : '1/'+Math.round(1/x)+' s'), iso && ('ISO '+iso), d].filter(Boolean);
    return { text:parts.join(' · ') || t('camera_present'), gps };
  } catch(e) { return null; }
}

/* copy for export: orientation reset (pixels are already upright), size updated,
   embedded preview of the original dropped, location removed unless kept */
export function cleanExif(raw, keepGps) {
  try {
    const t = raw.slice(), T = tiff(t), i0 = T.ifd0();
    const e0 = T.entries(i0), n0 = e0.length;
    const o = e0.find(e => e.tag === 0x0112); if (o && o.type === 3) T.s16(o.val, 1);
    T.s32(i0+2+n0*12, 0);                                   /* unlink IFD1 (thumbnail) */
    const ex = e0.find(e => e.tag === 0x8769);
    if (ex) { const eo = T.u32(ex.val); for (const e of T.entries(eo)) {
      if (e.tag === 0xA002 || e.tag === 0xA003) { const v = e.tag === 0xA002 ? G.W : G.H; if (e.type === 3 && v < 65536) T.s16(e.val, v); else if (e.type === 4) T.s32(e.val, v); }
      if (e.tag === 0x0112 && e.type === 3) T.s16(e.val, 1); } }
    const g = e0.find(e => e.tag === 0x8825);
    if (g && !keepGps) {
      const go = T.u32(g.val);
      for (const e of T.entries(go)) { if (e.size > 4 && e.val+e.size <= t.length) t.fill(0, e.val, e.val+e.size); }
      const gn = go+2 <= t.length ? T.u16(go) : 0; if (go+2+gn*12+4 <= t.length) t.fill(0, go, go+2+gn*12+4);
      /* remove the GPS pointer from IFD0 */
      const idx = e0.indexOf(g), start = i0+2+idx*12, end = i0+2+n0*12;
      t.copyWithin(start, start+12, end+4); t.fill(0, end-8, end+4); T.s16(i0, n0-1);
    }
    return t;
  } catch(e) { return null; }
}

export async function attachExif(blob, png) {
  if (!G.exifRaw || !G.meta.camera) return blob;
  const t = cleanExif(G.exifRaw, G.meta.gps); if (!t) return blob;
  if (png) {
    const head = new Uint8Array(await blob.slice(0, 33).arrayBuffer());
    if (asc(head, 12, 4) !== 'IHDR') return blob;
    return new Blob([blob.slice(0, 33), ...chunk('eXIf', t), blob.slice(33)], {type:'image/png'});
  }
  const L = 2+6+t.length; if (L > 65535) return blob;
  const seg = new Uint8Array(2+L); seg[0] = 0xFF; seg[1] = 0xE1; seg[2] = L >> 8; seg[3] = L & 255; seg.set([0x45,0x78,0x69,0x66,0,0], 4); seg.set(t, 10);
  return new Blob([blob.slice(0, 2), seg, blob.slice(2)], {type:'image/jpeg'});
}

export function metaUI() {
  const $ = id => document.getElementById(id);
  const k = $('kExif'), g = $('kGps'); k.checked = G.meta.camera; g.checked = G.meta.gps;
  const has = !!G.exifInfo; k.disabled = !has; g.disabled = !has || !G.meta.camera || !G.exifInfo.gps;
  let text;
  if (!G.img) text = t('meta_default');
  else if (!has) text = t('meta_none');
  else text = G.exifInfo.text + (G.exifInfo.gps ? (G.meta.camera && G.meta.gps ? t('loc_kept') : t('loc_removed')) : t('loc_none'));
  $('metaInfo').textContent = text;
}

export function saveMeta() { try { localStorage.setItem('emulsion.meta', JSON.stringify(G.meta)); } catch(e) {} }

/* HEIC / HEIF */
export const HEIF_BRANDS = /^(heic|heix|heim|heis|hevc|hevx|hevm|hevs|mif1|msf1)$/;
export function isHeif(u) {
  if (u.length < 16 || asc(u, 4, 4) !== 'ftyp') return false;
  if (HEIF_BRANDS.test(asc(u, 8, 4))) return true;
  const n = (u[0] << 24|u[1] << 16|u[2] << 8|u[3]) >>> 0; for (let o = 16; o+4 <= Math.min(n, u.length); o += 4) if (HEIF_BRANDS.test(asc(u, o, 4))) return true; return false;
}

/* EXIF inside HEIF: meta → iinf (find the "Exif" item) → iloc (where its bytes are) */
export function findExifHeif(u) {
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const boxes = (s, e) => { const a = []; let p = s; while (p+8 <= e) { let n = dv.getUint32(p), h = 8; const t = asc(u, p+4, 4);
    if (n === 1) { n = Number(dv.getBigUint64(p+8)); h = 16; } else if (n === 0) n = e-p; if (n < h || p+n > e) break; a.push({t, s:p+h, e:p+n}); p += n; } return a; };
  const meta = boxes(0, u.length).find(b => b.t === 'meta'); if (!meta) return null;
  const inner = boxes(meta.s+4, meta.e), iinf = inner.find(b => b.t === 'iinf'), iloc = inner.find(b => b.t === 'iloc'); if (!iinf || !iloc) return null;
  const iv = u[iinf.s], cnt = iv === 0 ? 4+2 : 4+4; let id = null;
  for (const b of boxes(iinf.s+cnt, iinf.e)) { if (b.t !== 'infe') continue; const v = u[b.s]; if (v < 2) continue;
    const iid = v === 2 ? dv.getUint16(b.s+4) : dv.getUint32(b.s+4), o = b.s+4+(v === 2 ? 2 : 4)+2; if (asc(u, o, 4) === 'Exif') { id = iid; break; } }
  if (id == null) return null;
  const v = u[iloc.s]; let p = iloc.s+4; const os = u[p] >> 4, ls = u[p] & 15, bs = u[p+1] >> 4, is = (v === 1 || v === 2) ? u[p+1] & 15 : 0; p += 2;
  const rd = n => { let x = 0; for (let k = 0; k < n; k++) x = x*256+u[p++]; return x; };
  const count = v < 2 ? rd(2) : rd(4);
  for (let k = 0; k < count; k++) {
    const iid = v < 2 ? rd(2) : rd(4); let cm = 0; if (v === 1 || v === 2) cm = rd(2) & 15; rd(2); const base = rd(bs), ec = rd(2), parts = [];
    for (let x = 0; x < ec; x++) { if (is) rd(is); const off = rd(os), len = rd(ls); parts.push([base+off, len]); }
    if (iid !== id) continue; if (cm !== 0) return null;
    const tot = parts.reduce((a, [,l]) => a+l, 0), d = new Uint8Array(tot); let q = 0;
    for (const [o, l] of parts) { if (o+l > u.length) return null; d.set(u.subarray(o, o+l), q); q += l; }
    const hdr = (d[0] << 24|d[1] << 16|d[2] << 8|d[3]) >>> 0, start = 4+hdr; if (start >= d.length) return null;
    return d.slice(start);
  }
  return null;
}

/* PNG chunk helpers (also used by export.js) */
export const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(parts) { let c = 0xFFFFFFFF; for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC[(c^p[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
export function chunk(type, data) { const len = new Uint8Array(4), tb = new TextEncoder().encode(type), crc = new Uint8Array(4); new DataView(len.buffer).setUint32(0, data.length); new DataView(crc.buffer).setUint32(0, crc32([tb, data])); return [len, tb, data, crc]; }
