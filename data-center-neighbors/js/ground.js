/* The ground of Northern Virginia: people and homes on a grid of about 50 m, and what stands on the land.
   Every number that moves with the building is counted here. World units are meters at the middle of the map;
   distances are corrected to meters on the ground, which differ by up to 0.6% between the north and south edges. */
const RE = 6378137, V = new URL(import.meta.url).search;
export const G = {}, P = {};                 // the grid, and the places on it
export const RINGS = [250, 500, 1000];
let bytes = 0;

export async function getJSON(url, tell) {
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
const wide = b => { const n = b.length / 2, a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = b[i] | b[n + i] << 8; return a; };
const bits = (b, n) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = b[i >> 3] >> 7 - (i & 7) & 1; return a; };

const lat = wy => Math.atan(Math.sinh((G.midy + wy / G.K) / RE));                    // radians
export const scale = wy => Math.cos(lat(wy)) / G.K;                                  // ground meters in one world unit
export const world = (mx, my) => [(mx - G.w / 2) * G.K, (G.h / 2 - my) * G.K];       // from meters right of and below the corner
export const lonlat = (x, y) => [(G.midx + x / G.K) / RE * 180 / Math.PI, lat(y) * 180 / Math.PI];
export const fromLonLat = (lon, la) => [(RE * lon * Math.PI / 180 - G.midx) * G.K, (RE * Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) - G.midy) * G.K];
export const metersBetween = (x, y, a, b) => Math.hypot(a - x, b - y) * scale((y + b) / 2);

export async function load(tell) {
  const [j, p] = await Promise.all([getJSON('data/ground.json', tell), getJSON('data/places.json', tell)]);
  const n = j.rows * j.cols;
  G.rows = j.rows; G.cols = j.cols; G.w = j.cols * j.cell; G.h = j.rows * j.cell; G.unit = j.unit;
  G.midx = j.left + G.w / 2; G.midy = j.top - G.h / 2; G.K = 1; G.K = Math.cos(lat(0));
  G.W = G.w * G.K; G.H = G.h * G.K; G.s = j.cell * G.K;                               // size of the map and of a cell, world units
  const [people, homes, built, wet, mark, taken] = await Promise.all([j.people, j.homes, j.built, j.wet, j.mark, j.taken].map(unpack));
  Object.assign(G, {people: wide(people), homes: wide(homes), built, wet, mark: bits(mark, n), taken: bits(taken, n)});

  P.now = p.now.filter(d => /Loudoun|Fairfax|Prince|Manassas|Alexandria|Arlington|Falls/.test(d.c)).map(d => ({name: d.n, by: d.o, county: d.c, counted: d.b, rings: d.g.map(poly => poly.map(r => flat(r)))}));
  for (const d of P.now) { const r = d.rings[0][0]; let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; } d.x = x * 2 / r.length; d.y = y * 2 / r.length; d.size = 0; for (const q of d.rings) for (let i = 0; i < q[0].length; i += 2) d.size = Math.max(d.size, Math.sqrt((q[0][i] - d.x) ** 2 + (q[0][i + 1] - d.y) ** 2)); }
  P.sites = p.s2035.map(([x, y, a, b, county, now, there], i) => { const [wx, wy] = world(x, y), [gx, gy] = world(a, b); return {i, x: wx, y: wy, gx, gy, county, now, there}; });
  P.subs = p.subs.map(([x, y, kv]) => { const [a, b] = world(x, y); return {x: a, y: b, kv}; });
  P.schools = p.schools.map(([x, y, name]) => { const [a, b] = world(x, y); return {x: a, y: b, name}; });
  P.lines = p.lines.map(([kv, ...d]) => { let x = 0, y = 0; const a = []; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; a.push(...world(x, y)); } return {kv, a}; });
  P.counties = p.counties.map(c => ({name: c.n, rings: c.g.map(flat)}));
  P.towns = p.towns.map(([name, x, y, pop]) => { const [a, b] = world(x, y); return {name, x: a, y: b, pop}; });
  shape();
}
/* cells whose middle lies in one of the nine counties and cities: only there, and 1.5 km around, is everybody on the grid */
function shape() {
  const f = G.inside = new Uint8Array(G.rows * G.cols);
  for (const c of P.counties) for (const r of c.rings) {
    let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < r.length; i += 2) { y0 = Math.min(y0, r[i]); y1 = Math.max(y1, r[i]); }
    for (let row = Math.max(0, Math.floor((G.H / 2 - y1) / G.s)); row <= Math.min(G.rows - 1, Math.ceil((G.H / 2 - y0) / G.s)); row++) {
      const y = G.H / 2 - (row + .5) * G.s, x = []; for (let i = 2; i < r.length; i += 2) if (r[i - 1] > y !== r[i + 1] > y) x.push(r[i - 2] + (y - r[i - 1]) * (r[i] - r[i - 2]) / (r[i + 1] - r[i - 1]));
      x.sort((a, b) => a - b); for (let i = 0; i + 1 < x.length; i += 2) for (let col = Math.max(0, Math.ceil((x[i] + G.W / 2) / G.s - .5)), e = Math.min(G.cols - 1, Math.floor((x[i + 1] + G.W / 2) / G.s - .5)); col <= e; col++) f[row * G.cols + col] = 1;
    }
  }
}
export const inside = (x, y) => { const c = Math.floor((x + G.W / 2) / G.s), r = Math.floor((G.H / 2 - y) / G.s); return c >= 0 && r >= 0 && c < G.cols && r < G.rows && !!G.inside[r * G.cols + c]; };
const flat = r => { const a = new Float32Array(r.length); for (let i = 0; i < r.length; i += 2) { const [x, y] = world(r[i], r[i + 1]); a[i] = x; a[i + 1] = y; } return a; };

/* ---------- counting: each cell counts by the share of its 5 x 5 points that lie in the zone ---------- */
const SUB = 5;
function span(x, y, reach) {
  const s = G.s, W = G.W / 2, H = G.H / 2, m = Math.max, n = Math.min;
  return [m(0, Math.floor((H - y - reach) / s)), n(G.rows - 1, Math.floor((H - y + reach) / s)), m(0, Math.floor((x - reach + W) / s)), n(G.cols - 1, Math.floor((x + reach + W) / s))];
}
/* people and homes on a square lot, and within each radius of its edge */
export function count(x, y, side, radii = RINGS, sub = SUB) {
  const k = scale(y), h = side / 2 / k, rr = radii.map(r => (r / k) ** 2), far = radii[radii.length - 1] / k, [r0, r1, c0, c1] = span(x, y, h + far);
  const people = new Float64Array(radii.length + 1), homes = new Float64Array(radii.length + 1), hit = new Int32Array(radii.length + 1), n2 = sub * sub;
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const i = r * G.cols + c, a = G.people[i], b = G.homes[i]; if (!a && !b) continue;
    hit.fill(0);
    for (let v = 0; v < sub; v++) {
      const dy = Math.max(Math.abs(G.H / 2 - (r + (v + .5) / sub) * G.s - y) - h, 0);
      for (let u = 0; u < sub; u++) {
        const dx = Math.max(Math.abs((c + (u + .5) / sub) * G.s - G.W / 2 - x) - h, 0), d = dx * dx + dy * dy;
        if (d === 0) hit[0]++;
        for (let q = 0; q < rr.length; q++) if (d <= rr[q]) hit[q + 1]++;
      }
    }
    for (let q = 0; q < hit.length; q++) { people[q] += a * hit[q]; homes[q] += b * hit[q]; }
  }
  const t = G.unit / n2, out = {onLot: {people: people[0] * t, homes: homes[0] * t}};
  radii.forEach((r, q) => { out[r] = {people: people[q + 1] * t, homes: homes[q + 1] * t}; });
  return out;
}
/* the same for one of today's buildings, measured from its real outline */
export function nearCount(d, r = 500) {
  const k = scale(d.y), [r0, r1, c0, c1] = span(d.x, d.y, r / k + d.size), n = SUB; let people = 0, homes = 0;
  for (let i = r0; i <= r1; i++) for (let c = c0; c <= c1; c++) {
    const q = i * G.cols + c; if (!G.people[q] && !G.homes[q]) continue; let hit = 0;
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) if (toPolygons((c + (u + .5) / n) * G.s - G.W / 2, G.H / 2 - (i + (v + .5) / n) * G.s, d.rings) * k <= r) hit++;
    people += G.people[q] * hit; homes += G.homes[q] * hit;
  }
  return {people: people * G.unit / n / n, homes: homes * G.unit / n / n};
}
export function schoolsNear(x, y, side, r) {
  const k = scale(y), h = side / 2;
  return P.schools.filter(s => Math.hypot(Math.max(Math.abs(s.x - x) * k - h, 0), Math.max(Math.abs(s.y - y) * k - h, 0)) <= r);
}
/* what stands on a lot: shares of its area in percent, and homes */
export function ground(x, y, side) {
  const h = side / 2 / scale(y), s = G.s, [r0, r1, c0, c1] = span(x, y, h); let w = 0, built = 0, wet = 0, mark = 0, homes = 0, taken = 0;
  const part = (lo, a) => Math.max(0, Math.min(lo + s, a + h) - Math.max(lo, a - h)) / s;
  const off = !inside(x, y);
  for (let r = r0; r <= r1; r++) { const py = part(G.H / 2 - (r + 1) * s, y); if (py) for (let c = c0; c <= c1; c++) {
    const q = py * part(c * s - G.W / 2, x); if (!q) continue; const i = r * G.cols + c;
    w += q; built += q * G.built[i]; wet += q * G.wet[i]; mark += q * G.mark[i] * 100; homes += q * G.homes[i] * G.unit; if (G.taken[i] && q > .01) taken++;
  } }
  const g = {built: built / w, wet: wet / w, mark: mark / w, homes, taken, off};
  const e = 1e-6; g.open = !off && g.built <= 5 + e && homes <= 1 + e && g.wet <= 5 + e && g.mark <= 2 + e && !taken;
  return g;
}
/* every possible lot within `move` meters, tried every 100 m, with the people within 500 m of it */
export function lots(x, y, side, {move = 2000, step = 100, near = null} = {}) {
  const k = scale(y), n = Math.floor(move / step), out = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const d = Math.hypot(i, j) * step; if (!d || d > move) continue;
    const a = x + i * step / k, b = y + j * step / k; if (!inside(a, b)) continue;
    if (near && metersBetween(a, b, near.x, near.y) > move) continue;
    if (ground(a, b, side).open) out.push({x: a, y: b, d, people: count(a, b, side, [500])[500].people});
  }
  return out;
}
/* the notebook's rule: of the tenth with the fewest neighbors, the lot closest to the planned spot */
export function goodLot(list, now, share = .1) {
  if (!list.length) return null;
  const cut = list.map(l => l.people).sort((a, b) => a - b)[Math.max(Math.ceil(share * list.length) - 1, 0)];
  const l = list.filter(q => q.people <= cut).sort((a, b) => a.d - b.d || a.people - b.people)[0];
  return l.people < now ? l : null;
}
export const nearestSub = (x, y) => P.subs.reduce((b, s) => { const d = metersBetween(x, y, s.x, s.y); return d < b.d ? {s, d} : b; }, {s: null, d: Infinity});
export const nearestTown = (x, y) => P.towns.reduce((b, t) => { const d = metersBetween(x, y, t.x, t.y); return d < b.d ? {t, d} : b; }, {t: null, d: Infinity}).t;

/* ---------- distance from every cell to the nearest of many shapes, in steps of 5 m, 255 for far away ---------- */
export function fieldOf(shapes) {
  const f = new Uint8Array(G.rows * G.cols).fill(255);
  for (const q of shapes) {
    const k = scale(q.y), [r0, r1, c0, c1] = span(q.x, q.y, 1050 / k + (q.side ? q.side : q.size));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const px = (c + .5) * G.s - G.W / 2, py = G.H / 2 - (r + .5) * G.s;
      const dx = Math.max(Math.abs(px - q.x) * k - q.side / 2, 0), dy = Math.max(Math.abs(py - q.y) * k - q.side / 2, 0), d = q.side ? Math.sqrt(dx * dx + dy * dy) : toPolygons(px, py, q.rings) * k;
      const v = d / 5, i = r * G.cols + c; if (v < 254 && v < f[i]) f[i] = Math.round(v);
    }
  }
  return f;
}
export function toPolygons(px, py, polys) {
  let best = Infinity;
  for (const rings of polys) {
    let inn = false;
    for (const a of rings) for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      const x0 = a[j], y0 = a[j + 1], x1 = a[i], y1 = a[i + 1], dx = x1 - x0, dy = y1 - y0;
      if ((y1 > py) !== (y0 > py) && px < dx * (py - y0) / dy + x0) inn = !inn;
      let t = ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const u = px - x0 - t * dx, v = py - y0 - t * dy, d = u * u + v * v;
      if (d < best) best = d;
    }
    if (inn) return 0;
  }
  return Math.sqrt(best);
}
