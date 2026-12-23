/* Loads and unpacks the data. seats.json: one row per seat. sky.json: what hides each degree of the sky from each seat.
   near/NN.json: the 40 m around 80 neighbouring seats. land.json: shores, parks and district borders. */
import {TIMES, sun} from './sun.js';
export const LOW = 255, PER = 80;
const AZ0 = 55, NAZ = 251, EL0 = 5, NEL = 70, CELLS = 72, ROW = NAZ * CELLS / 4;   // sky: 1 degree cells, 2 bits each
export const city = {seats: [], sky: null, land: [], benches: 0};
let bytes = 0;
const V = new URL(import.meta.url).search;            // the version of this file, if its address has one, goes on to the data files

async function get(url, tell) {
  const r = await fetch(url + V); if (!r.ok) throw Error(url + ' ' + r.status);
  if (!tell || !r.body) return r.json();
  const rd = r.body.getReader(), parts = [];
  for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); bytes += value.length; tell(bytes); }
  return JSON.parse(await new Blob(parts).text());
}
async function unpack(b64) {
  const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function load(tell) {
  const [rows, sky] = await Promise.all([get('data/seats.json', tell), get('data/sky.json', tell), landFirst()]);
  const F = rows[0]; city.seats = rows.slice(1).map(r => Object.fromEntries(F.map((k, i) => [k, r[i]])));
  city.sky = await unpack(sky.sky); city.benches = city.seats.filter(s => s.bench).length;
  const r = Math.PI / 180; for (const s of city.seats) s.conv = (s.lon + 75) * Math.sin(s.lat * r);     // grid north against true north
  return city;
}
let land = null;                                         // the map comes first, the seats on it a moment later
export const landFirst = () => land ||= get('data/land.json').then(v => city.land = v).catch(e => { land = null; throw e; });

/* 0 direct sun, 1 building shade, 2 tree shade, 3 under tracks or a road, 255 sun below 5 degrees */
export const cell = s => s.el <= EL0 ? -1 : Math.min(Math.max(Math.round(s.az) - AZ0, 0), NAZ - 1) * CELLS + Math.min(Math.max(Math.round(s.el) - EL0, 0), NEL - 1);
export const at = (i, c) => c < 0 ? LOW : city.sky[i * ROW + (c >> 2)] >> 2 * (c & 3) & 3;
export const skyAt = (i, az, el) => az < AZ0 || az >= AZ0 + NAZ || el < EL0 || el >= EL0 + NEL ? -1 : at(i, (az - AZ0) * CELLS + el - EL0);
export const dayOf = (i, d) => TIMES.map(m => at(i, cell(sun(d, m))));

/* ---------- the 40 m around a seat ---------- */
const files = new Map();
function parse(b) {
  const v = new DataView(b.buffer, b.byteOffset), n = v.getUint32(0, true), L = v.getUint32(4, true), out = [], pt = u => u / 255 * 82 - 41; let p = 8;
  const rings = () => { const k = b[p++], r = []; for (let j = 0; j < k; j++) { const m = b[p] | b[p + 1] << 8; p += 2; const a = new Float32Array(2 * m); for (let i = 0; i < 2 * m; i++) a[i] = pt(b[p++]); r.push(a); } return r; };
  const spots = () => { const k = b[p++], r = []; for (let j = 0; j < k; j++, p += 3) r.push([pt(b[p]), pt(b[p + 1]), b[p + 2]]); return r; };
  for (let s = 0; s < n; s++) {
    const m = {ox: (b[p] - 128) / 100, oy: (b[p + 1] - 128) / 100, solids: [], floor: []}; p += 2;
    for (let k = b[p++]; k--;) { const deck = b[p++], h = b[p++]; m.solids.push({deck, h, rings: rings()}); }
    for (let k = b[p++]; k--;) { const c = b[p++]; m.floor.push({c, rings: rings()}); }
    m.trunks = spots(); m.columns = spots(); out.push(m);
  }
  p = 8 + L;
  for (const m of out) { m.crown = b.subarray(p, p + 1600); p += 1600; }
  for (const m of out) { m.far = b.subarray(p, p + 1440); p += 1440; }
  return out;
}
export function around(i) {
  const k = Math.floor(i / PER);
  if (!files.has(k)) files.set(k, get(`data/near/${String(k).padStart(2, '0')}.json`).then(j => unpack(j.near)).then(parse).catch(e => { files.delete(k); throw e; }));
  return files.get(k).then(f => f[i % PER]);
}

/* ---------- geometry questions, answered on the same outlines that are drawn ---------- */
export function inside(rings, x, y) {
  let c = false;
  for (const a of rings) for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if (a[i + 1] > y !== a[j + 1] > y && x < (a[j] - a[i]) * (y - a[i + 1]) / (a[j + 1] - a[i + 1]) + a[i]) c = !c;
  return c;
}
/* every wall that a line from (x, y) in grid direction g meets: distances, sorted, for one outline */
function hits(rings, x, y, dx, dy, far) {
  const t = [];
  for (const a of rings) for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    const ax = a[j] - x, ay = a[j + 1] - y, bx = a[i] - x, by = a[i + 1] - y, ca = dx * ay - dy * ax, cb = dx * by - dy * bx;
    if (ca > 0 === cb > 0) continue;
    const s = ca / (ca - cb), u = (ax + s * (bx - ax)) * dx + (ay + s * (by - ay)) * dy; if (u > .05 && u < far) t.push(u);
  }
  return t.sort((p, q) => p - q);
}
export const EYE = 1.2;
const crownAt = (m, x, y) => { const c = Math.floor((x + 40.5 - m.ox) / 2), r = Math.floor((40.5 + m.oy - y) / 2); return c < 0 || r < 0 || c > 39 || r > 39 ? 0 : m.crown[r * 40 + c]; };
export const crownBase = h => Math.min(Math.max(2.4, .35 * h), h - .5);
/* first thing between the point and the sky: {code, dist, near}. g: grid azimuth in degrees, t: true azimuth for the far skyline */
export function blocker(m, g, t, el, x = 0, y = 0, z = EYE) {
  const a = g * Math.PI / 180, dx = Math.sin(a), dy = Math.cos(a), k = Math.tan(el * Math.PI / 180); let best = 1e9, code = 0;
  for (const s of m.solids) {
    const u = hits(s.rings, x, y, dx, dy, 84); if (!u.length) continue;
    if (s.deck) { const lo = Math.max(s.h - 2.5, 3.5), ins = inside(s.rings, x, y), v = ins ? [0, ...u] : u;
      for (let i = 0; i + 1 < v.length; i += 2) { const p = Math.max(v[i], (lo - z) / k), q = Math.min(v[i + 1], (s.h - z) / k); if (p <= q && p < best) { best = p; code = 3; } } }
    else if (z + k * u[0] <= s.h && u[0] < best) { best = u[0]; code = 1; }
  }
  if (!code && x === 0 && y === 0) { const top = m.far[Math.round(t) % 360] / 2; if (top > 0 && el <= top) { code = 1; best = m.far[360 + Math.round(t) % 360] * 2; } }
  let tree = 0;
  for (let r = .5; r < Math.min(best, 57); r += .5) { const h = crownAt(m, x + dx * r, y + dy * r); if (h) { const q = z + k * r; if (q <= h && q >= crownBase(h)) { tree = r; break; } } }
  if (code) return {code, dist: best, near: best < 41, tree};
  if (tree) return {code: 2, dist: tree, near: true, tree};
  if (x === 0 && y === 0) { const top = m.far[720 + Math.round(t) % 360] / 2; if (top > 0 && el <= top) return {code: 2, dist: m.far[1080 + Math.round(t) % 360] * 2, near: false, tree: 0}; }
  return {code: 0, dist: 0, near: false, tree: 0};
}
