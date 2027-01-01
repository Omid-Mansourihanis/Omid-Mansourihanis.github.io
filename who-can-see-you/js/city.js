// The model of the four cities: small tiles with the surface and the buildings, and the street lines. Puts together any place that is picked on the map.
// Metres are counted from the south-west corner of the model; in a place, from its middle.
import { KIND, KEEP } from './sight.js';
import { trees, hedges } from './plants.js';
const NONE = -1e6, UNKNOWN = 15, STEP = Float32Array.from({ length: 256 }, (_, q) => q <= 30 ? q / 10 : q <= 98 ? 3 + (q - 30) / 4 : 20 + (q - 98) / 2);
export const lerp = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), length = P => P.reduce((v, p, i) => i ? v + far(P[i - 1], p) : 0, 0);
export function along(P, s) {                                 // the point s metres along a line
  for (let i = 1; i < P.length; i++) { const d = far(P[i - 1], P[i]); if (s <= d || i === P.length - 1) return lerp(P[i - 1], P[i], d ? Math.min(1, Math.max(0, s / d)) : 0); s -= d; } return P[0];
}
function off([x, y], P) {                              // distance to a line, and how far along it that is
  let best = 1e9, at = 0, run = 0; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], l2 = (c - a) ** 2 + (d - b) ** 2, f = l2 ? Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / l2)) : 0, e = Math.hypot(x - a - f * (c - a), y - b - f * (d - b)), l = Math.sqrt(l2); if (e < best) { best = e; at = run + f * l; } run += l; } return [best, at];
}
const inside = (x, y, rings) => { let odd = false; for (const R of rings) for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [a, b] = R[i], [c, d] = R[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) odd = !odd; } return odd; };

export class City {
  constructor(meta, base, read) {
    Object.assign(this, { m: meta, base, read, files: new Map(), packs: new Map(), has: new Set(meta.tiles) }); this.tall = 2 * meta.h;
    this.streets = meta.streets.map(([city, local, name, tract, a, b, left, right, counted, d]) => { const P = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; P.push([x / 10, y / 10]); } return { city, local, name: name < 0 ? '' : meta.names[name].split(/\s*;\s*/).join(' / '), tract, ends: [a, b], side: [left, right], counted, P, length: length(P), box: [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))] }; });
    this.at = new Map(); this.streets.forEach((s, k) => s.ends.forEach(e => { if (!this.at.has(e)) this.at.set(e, []); this.at.get(e).push(k); }));
  }
  static async open(base, read = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); }) { return new City(await read(`${base}/model.json`), base, read); }

  // ---------------------------------------------------------------- tiles
  once(map, key, work) { if (!map.has(key)) map.set(key, work().catch(e => { map.delete(key); throw e; })); return map.get(key); }          // read once; a failed read can be tried again
  tile(a, b) { const n = `${a}-${b}`; return this.has.has(n) ? this.once(this.files, n, () => this.unpack(n, `${a >> 1}-${b >> 1}`)) : null; }
  async unpack(name, file) {                          // four tiles share a file
    const J = (await this.once(this.packs, file, () => this.read(`${this.base}/tiles/${file}.json`)))[name], B = this.m.tile, N = B * B, raw = Uint8Array.from(atob(J.cells), c => c.charCodeAt(0));
    const d = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), kind = d.subarray(0, N), low = d.subarray(N, 2 * N), high = J.wide ? new Int8Array(d.buffer, 2 * N, N) : null, soil = new Int32Array(N), top = new Uint8Array(N), floor = new Uint8Array(N); let p = (J.wide ? 3 : 2) * N;
    for (let r = 0, i = 0; r < B; r++) for (let c = 0; c < B; c++, i++) { const guess = !i ? J.soil : !r ? soil[i - 1] : !c ? soil[i - B] : (soil[i - 1] + soil[i - B]) >> 1; soil[i] = guess + (high ? (high[i] << 8) | low[i] : (low[i] << 24) >> 24); }
    for (const q of [KIND.CROWN, KIND.ROOFCROWN, KIND.BUILDING, KIND.HEDGE, KIND.OTHER, KIND.HANGING]) for (let i = 0; i < N; i++) if (kind[i] === q) top[i] = d[p++];
    for (let i = 0; i < N; i++) if (kind[i] === KIND.CROWN || kind[i] === KIND.ROOFCROWN || kind[i] === KIND.HANGING) floor[i] = (d[p++] + this.m.guess[top[i]]) & 255;
    const houses = J.houses.map(([id, floors, home, h, g, ...R]) => ({ id, floors, home, h: h / 10, g: g / 10, rings: R.map(r => { const hole = r.length % 2, P = []; let x = 0, y = 0; for (let i = hole; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; P.push([x / 10, y / 10]); } P.hole = !!hole; return P; }) }));
    return { kind, soil, top, floor, houses };
  }

  // ---------------------------------------------------------------- streets
  nearest(x, y, ok = () => true, most = 1e9) { let k = -1, d = most, s = 0; this.streets.forEach((t, i) => { const q = t.box; if (x < q[0] - d || x > q[2] + d || y < q[1] - d || y > q[3] + d || !ok(t)) return; const [a, b] = off([x, y], t.P); if (a < d) { d = a; k = i; s = b; } }); return { k, s, d }; }
  line(k, s, reach) {                                 // about 2 x reach metres of street around a spot, over crossings as long as the name stays the same
    const t = this.streets[k], used = new Set([k]), parts = [{ k, P: t.P, turned: false }];
    const grow = end => {
      for (let guard = 0; guard < 12; guard++) {
        const q = end ? parts.at(-1) : parts[0], u = this.streets[q.k], node = u.ends[(end ? 1 : 0) ^ (q.turned ? 1 : 0)], sum = parts.reduce((v, o) => v + this.streets[o.k].length, 0), before = parts.slice(0, parts.findIndex(o => o.k === k)).reduce((v, o) => v + this.streets[o.k].length, 0) + (parts.find(o => o.k === k).turned ? t.length - s : s);
        if (!t.name || (end ? sum - before : before) >= reach) return; const here = end ? q.P.at(-1) : q.P[0], from = end ? along(q.P, length(q.P) - 8) : along(q.P, 8), go = Math.atan2(here[1] - from[1], here[0] - from[0]);
        let best = null; for (const j of this.at.get(node) ?? []) { const v = this.streets[j]; if (used.has(j) || v.name !== t.name || v.ends[0] === v.ends[1]) continue; const start = v.ends[0] === node, P = start ? v.P : [...v.P].reverse(), n = along(P, 8), b = Math.abs(Math.atan2(Math.sin(Math.atan2(n[1] - here[1], n[0] - here[0]) - go), Math.cos(Math.atan2(n[1] - here[1], n[0] - here[0]) - go))); if (b < .9 && (!best || b < best.b)) best = { j, b, P, start }; }
        if (!best) return; used.add(best.j); if (end) parts.push({ k: best.j, P: best.P, turned: !best.start }); else parts.unshift({ k: best.j, P: [...best.P].reverse(), turned: best.start });
      }
    };
    if (reach) { grow(true); grow(false); }
    let P = [], from = [], run = 0, mid = 0; for (const q of parts) { if (q.k === k) mid = run + (q.turned ? t.length - s : s); from.push([run, q]); P.push(...(P.length ? q.P.slice(1) : q.P)); run += this.streets[q.k].length; }
    const total = length(P), a = reach ? Math.max(0, mid - reach) : 0, b = reach ? Math.min(total, mid + reach) : total; return { P, a, b, mid, total, used, part: v => from.findLast(([r]) => v >= r)?.[1] ?? parts[0] };
  }

  // ---------------------------------------------------------------- a place
  async place(k, s, { reach = 110, spots = null, page } = {}) {
    const L = this.line(k, s, reach), cut = [along(L.P, L.a), ...this.between(L.P, L.a, L.b), along(L.P, L.b)], xs = cut.map(p => p[0]), ys = cut.map(p => p[1]), n = Math.ceil((Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 240) / 4) * 2;
    const c0 = Math.floor((Math.min(...xs) + Math.max(...xs)) / 4) - n / 2, r0 = Math.floor((this.tall - (Math.min(...ys) + Math.max(...ys)) / 2) / 2) - n / 2, X = (c0 + n / 2) * 2, Y = this.tall - (r0 + n / 2) * 2, B = this.m.tile, jobs = [];
    for (let a = Math.floor(r0 / B); a <= Math.floor((r0 + n - 1) / B); a++) for (let b = Math.floor(c0 / B); b <= Math.floor((c0 + n - 1) / B); b++) { const t = this.tile(a, b); if (t) jobs.push(t.then(v => [a, b, v])); }
    const cls = new Uint8Array(n * n).fill(UNKNOWN), top = new Float32Array(n * n), base = new Float32Array(n * n).fill(NONE), gnd = new Float32Array(n * n).fill(NaN), near = new Map();
    for (const [a, b, t] of await Promise.all(jobs)) {
      for (const h of t.houses) near.set(h.id, h);
      for (let r = Math.max(r0, a * B); r < Math.min(r0 + n, (a + 1) * B); r++) for (let c = Math.max(c0, b * B); c < Math.min(c0 + n, (b + 1) * B); c++) { const i = (r - a * B) * B + c - b * B, j = (r - r0) * n + c - c0, q = t.kind[i]; cls[j] = q; if (q === UNKNOWN) continue; gnd[j] = t.soil[i] / 10; top[j] = STEP[t.top[i]]; if (q === KIND.CROWN || q === KIND.ROOFCROWN || q === KIND.HANGING) base[j] = STEP[t.floor[i]]; }
    }
    let z0 = Infinity; for (const v of gnd) if (v < z0) z0 = v; z0 = Number.isFinite(z0) ? Math.floor(z0) : 0;
    const known = cls.map(q => q !== UNKNOWN); fill(gnd, n); for (let i = 0; i < n * n; i++) { gnd[i] -= z0; if (!known[i]) cls[i] = KIND.PAVING; }
    const cell = (x, y) => Math.floor((n - y) / 2) * n + Math.floor((x + n) / 2), here = ([x, y]) => [x - X, y - Y], out = (x, y) => Math.abs(x) >= n || Math.abs(y) >= n;

    // streets in this place, and the cells near them in which plants may change
    const lines = []; this.streets.forEach((t, j) => { const P = t.P.map(here); if (P.some(([x, y]) => Math.abs(x) < n + 60 && Math.abs(y) < n + 60) || (t.length > 100 && off([0, 0], P)[0] < n * 1.5)) lines.push({ P, local: t.local, mine: L.used.has(j), long: t.length > 30 }); });
    const zone = new Uint8Array(n * n); for (const { P, long } of lines) if (long) for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i]; for (let r = Math.max(0, Math.floor((n - Math.max(b, d) - 20) / 2)); r <= Math.min(n - 1, Math.floor((n - Math.min(b, d) + 20) / 2)); r++) for (let q = Math.max(0, Math.floor((Math.min(a, c) - 20 + n) / 2)); q <= Math.min(n - 1, Math.floor((Math.max(a, c) + 20 + n) / 2)); q++) if (!zone[r * n + q] && off([-n + (q + .5) * 2, n - (r + .5) * 2], [P[i - 1], P[i]])[0] <= 20) zone[r * n + q] = 1; }

    // buildings and their windows: one per 4 m of wall on every floor
    const houses = [], W = []; for (const h of near.values()) { const R = h.rings.map(r => Object.assign(r.map(here), { hole: r.hole })), P = R.flat(); if (P.some(([x, y]) => !out(x, y))) houses.push({ rings: R, floors: h.floors, home: h.home, h: h.h, g: h.g - z0, box: [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))] }); }
    const walk = cut.map(here), in_ = (x, y, me) => houses.some((h, j) => j !== me && x > h.box[0] && x < h.box[2] && y > h.box[1] && y < h.box[3] && inside(x, y, h.rings));
    houses.forEach((h, j) => { if (!h.floors || !h.rings.some(r => r.some((p, i) => off(p, walk)[0] < 95 || off(lerp(p, r[(i + 1) % r.length], .5), walk)[0] < 95))) return; for (const r of h.rings) r.forEach((p, i) => { const q = r[(i + 1) % r.length], l = far(p, q); if (l < 1) return; const nx = (q[1] - p[1]) / l, ny = (p[0] - q[0]) / l, m = Math.max(1, Math.floor(l / 4 + .5)); for (let u = 0; u < m; u++) { const [x, y] = lerp(p, q, (u + .5) / m), a = x + .5 * nx, b = y + .5 * ny; if (off([a, b], walk)[0] < 86 && !in_(a, b, j)) for (let f = 1; f <= h.floors; f++) W.push([a, b, h.g + 1.5 + 3 * (f - 1), nx, ny, j, f, h.home]); } }); });
    const win = { n: W.length }; ['x', 'y', 'z', 'nx', 'ny'].forEach((q, i) => win[q] = Float32Array.from(W, w => w[i])); win.house = Int16Array.from(W, w => w[5]); win.floor = Uint8Array.from(W, w => w[6]); win.home = Uint8Array.from(W, w => w[7]);

    // both sidewalks
    const stand = (x, y) => { if (out(x, y)) return 0; const i = cell(x, y), q = cls[i]; return +(known[i] && q !== KIND.BUILDING && (top[i] <= 1.2 || (q === KIND.CROWN && base[i] >= 2))); }, others = lines.filter(l => !l.mine).map(l => l.P), paths = [];
    for (const e of [0, 1]) {
      const path = []; for (let v = L.a; v <= L.b + 1e-6; v += 2) { const { k: j, turned } = L.part(v), t = this.streets[j], o = t.side[turned ? 1 - e : e] || (t.local ? 8 : 10), [px, py] = along(L.P, v), a = along(L.P, Math.max(v - 2, 0)), b = along(L.P, Math.min(v + 2, L.total)), l = far(a, b) || 1, w = (e ? -1 : 1) * o, x = px - w * (b[1] - a[1]) / l - X, y = py + w * (b[0] - a[0]) / l - Y, good = !(t.counted && !t.side[turned ? 1 - e : e]) && stand(x, y) && !others.some(P => off([x, y], P)[0] < 5); path.push([x, y, out(x, y) ? 0 : gnd[cell(x, y)], good ? 1 : 0]); }
      paths.push(path);
    }
    const steps = spots ? spots.map(here).map(([x, y]) => [x, y, gnd[cell(x, y)] + 1.5]) : paths.flatMap(P => P.filter((p, i) => i % 5 === 2 && p[3]).map(([x, y, z]) => [x, y, z + 1.5]));

    // single plants
    const crown = cls.map((q, i) => (q === KIND.CROWN || q === KIND.ROOFCROWN) && top[i] > .5), [T, m] = trees(top, crown, n, n), [E, all] = hedges(cls.map((q, i) => q === KIND.HEDGE && top[i] > KEEP), n, n, m), tree = T.map((v, i) => E[i] || v), sum = Array.from({ length: all + 1 }, () => ({ w: 0, x: 0, y: 0, top: 0, n: 0, roof: 0, low: [] }));
    for (let i = 0; i < n * n; i++) { const o = sum[tree[i]]; if (!tree[i]) continue; const x = -n + (i % n + .5) * 2, y = n - ((i / n | 0) + .5) * 2, w = E[i] ? 1 : top[i]; o.w += w; o.x += w * x; o.y += w * y; o.top = Math.max(o.top, top[i]); o.n++; o.roof += cls[i] === KIND.ROOFCROWN; o.low.push(Math.max(base[i], 0)); }
    const middle = L_ => L_.sort((a, b) => a - b)[L_.length >> 1] ?? 2;
    return { n, kind: 'picked', top, base, gnd, cls: cls.map((q, i) => q | zone[i] << 4), tree, trees: sum.slice(1, m + 1).map(o => [o.x / o.w, o.y / o.w, o.top, middle(o.low), o.n, o.roof / o.n]), hedges: sum.slice(m + 1).map(o => [o.x / o.w, o.y / o.w, o.top, o.n]), win, path: paths, spots: steps, corner: [X, Y], start: L.mid - L.a,
      houses: houses.map(h => ({ p: h.rings.find(r => !r.hole).flat(), h: h.h, g: h.g, f: h.floors, home: h.home })), ...things(cls, top, known, n, houses, lines), roads: lines.flatMap(l => { const p = l.P.flat(); return p.length > 3 ? [{ p, local: l.local, mine: +l.mine }] : []; }), known };
  }
  between(P, a, b) { const out = []; let run = 0; for (let i = 1; i < P.length - 1; i++) { run += far(P[i - 1], P[i]); if (run > a + .1 && run < b - .1) out.push(P[i]); } return out; }
}

function fill(z, n) {                                  // ground where nothing is known: that of the closest known cell in the row, then in the column
  for (let r = 0; r < n; r++) { let v = NaN; for (let c = 0; c < n; c++) { const i = r * n + c; if (Number.isNaN(z[i])) z[i] = v; else v = z[i]; } v = NaN; for (let c = n - 1; c >= 0; c--) { const i = r * n + c; if (Number.isNaN(z[i])) z[i] = v; else v = z[i]; } }
  for (let c = 0; c < n; c++) { let v = NaN; for (let r = 0; r < n; r++) { const i = r * n + c; if (Number.isNaN(z[i])) z[i] = v; else v = z[i]; } v = 0; for (let r = n - 1; r >= 0; r--) { const i = r * n + c; if (Number.isNaN(z[i])) z[i] = v; else v = z[i]; } }
}

export function things(cls, top, known, n, houses, lines) {   // what is neither plant nor building: cars along the curb and in driveways, fences as thin walls, sheds as boxes
  const cars = [], blocks = [], mid = i => [-n + (i % n + .5) * 2, n - ((i / n | 0) + .5) * 2], half = L => L.sort((a, b) => a - b)[L.length >> 1], curb = new Map(), yard = new Set();
  const near = lines.map(l => { const xs = l.P.map(p => p[0]), ys = l.P.map(p => p[1]); return { ...l, reach: l.local ? 8.8 : 11.5, box: [Math.min(...xs) - 12, Math.min(...ys) - 12, Math.max(...xs) + 12, Math.max(...ys) + 12] }; });
  for (let i = 0; i < n * n; i++) {
    if (cls[i] !== KIND.OTHER || !known[i] || top[i] <= .5) continue; const p = mid(i); let best = null, d = 1e9;
    if (top[i] < 2.6) near.forEach((l, j) => { if (p[0] < l.box[0] || p[0] > l.box[2] || p[1] < l.box[1] || p[1] > l.box[3]) return; const [e, v] = off(p, l.P); if (e < l.reach && e < d) { d = e; best = [j, v]; } });
    if (best) { const [j, v] = best, P = near[j].P, a = along(P, Math.max(v - 1, 0)), b = along(P, v + 1), side = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0 ? 1 : 0, key = `${j} ${side} ${d < 3.5 ? 0 : 1}`; if (!curb.has(key)) curb.set(key, []); curb.get(key).push([v, p, top[i]]); continue; }
    if (top[i] > 2.3 && houses.some(h => p[0] > h.box[0] - 3 && p[0] < h.box[2] + 3 && p[1] > h.box[1] - 3 && p[1] < h.box[3] + 3 && (inside(...p, h.rings) || h.rings.some(R => off(p, [...R, R[0]])[0] < 2.6)))) continue; yard.add(i);      // not the eaves
  }
  for (const [key, C] of curb) {                       // one car per six metres of curb
    const P = near[+key.split(' ')[0]].P; C.sort((a, b) => a[0] - b[0]); let from = 0; for (let u = 1; u <= C.length; u++) if (u === C.length || C[u][0] - C[u - 1][0] > 3.2) { const G = C.slice(from, u), lo = G[0][0], len = G.at(-1)[0] - lo + 2, k = Math.max(1, Math.round(len / 6)); from = u; for (let q = 0; q < k; q++) { const e = lo - 1 + (q + .5) * len / k, a = along(P, Math.max(e - 1, 0)), b = along(P, e + 1), w = [...G].sort((x, y) => Math.abs(x[0] - e) - Math.abs(y[0] - e)).slice(0, 3); cars.push([w.reduce((v, x) => v + x[1][0], 0) / w.length, w.reduce((v, x) => v + x[1][1], 0) / w.length, Math.atan2(b[1] - a[1], b[0] - a[0]), Math.min(2.2, Math.max(1.3, half(w.map(x => x[2]))))]); } }
  }
  // the yards: whole squares of cells are boxes, or cars if they have their size; the rest are fences
  const full = new Set(), has = i => yard.has(i); for (const i of yard) if (i % n < n - 1 && has(i + 1) && has(i + n) && has(i + n + 1)) for (const q of [i, i + 1, i + n, i + n + 1]) full.add(q);
  const left = new Set(full); for (const i of [...full].sort((a, b) => a - b)) {
    if (!left.has(i)) continue; let w = 1, v = 1; while ((i + w) % n && left.has(i + w)) w++; const row = r => Array.from({ length: w }, (_, c) => i + r * n + c); while (row(v).every(c => left.has(c))) v++; const C = []; for (let r = 0; r < v; r++) row(r).forEach(c => { left.delete(c); C.push(c); });
    const h = half(C.map(c => top[c])), [x, y] = mid(i); if (h > 1.2 && h < 2.1 && Math.min(w, v) === 2 && Math.max(w, v) <= 4) { cars.push([x + w - 1, y - v + 1, w >= v ? 0 : Math.PI / 2, h]); continue; }
    if (Math.min(w, v) > 1 || h > 2.6) blocks.push({ p: [x - .65, y - 2 * v + 1.35, x + 2 * w - 1.35, y - 2 * v + 1.35, x + 2 * w - 1.35, y + .65, x - .65, y + .65], h: Math.min(h, 9) }); else C.forEach(c => full.delete(c));
  }
  const wall = (a, b, h) => { const l = far(a, b), u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, e = .16; blocks.push({ p: [a[0] - e * u + e * v, a[1] - e * v - e * u, b[0] + e * u + e * v, b[1] + e * v - e * u, b[0] + e * u - e * v, b[1] + e * v + e * u, a[0] - e * u - e * v, a[1] - e * v + e * u], h: Math.min(h, 4), thin: 1 }); };
  for (const i of yard) { let links = 0; for (const [q, x, y] of [[i + 1, 0, 0], [i + n, 0, 0], [i + n + 1, i + 1, i + n], [i + n - 1, i - 1, i + n], [i - 1, 0, 0], [i - n, 0, 0], [i - n - 1, i - 1, i - n], [i - n + 1, i + 1, i - n]]) { if (!has(q) || Math.abs(q % n - i % n) > 1 || (x && (has(x) || has(y)))) continue; links++; if (q > i && !(full.has(i) && full.has(q))) wall(mid(i), mid(q), (top[i] + top[q]) / 2); } if (!links && top[i] > .8 && !full.has(i)) { const [x, y] = mid(i); blocks.push({ p: [x - .5, y - .5, x + .5, y - .5, x + .5, y + .5, x - .5, y + .5], h: Math.min(top[i], 3) }); } }
  return { cars, blocks };
}
