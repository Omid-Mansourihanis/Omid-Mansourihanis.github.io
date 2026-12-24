/* Draw a neighborhood: data and edge statistics. No page code in here.
   Units are feet in Illinois State Plane East, measured from the south-west corner of the data. */
(function (root) {
'use strict';
const WALK = 1320;   // a quarter mile, about a five-minute walk
const NEAR = 600;    // blocks nearer the line count more (Gaussian fall-off)
const CELL = 110;    // size of one cell of the lookup grid

/* ---------- reading the packed files ---------- */
async function unpack(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  const s = new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
class Reader {
  constructor(u8, at) { this.u8 = u8; this.p = at || 0; }
  byte() { return this.u8[this.p++]; }
  u() { let r = 0, m = 1, b; do { b = this.u8[this.p++]; r += (b & 127) * m; m *= 128; } while (b > 127); return r; }
  z() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
}
function streams(u8, lens) { let at = 0; return lens.map(l => { const r = new Reader(u8, at); at += l; return r; }); }

async function readCity(j) {
  const [H, LB, RB, NM, NV, F, X, Y, GI, CA, PK, NB, CV, ST, YR, LN, LX, PN, PX, RN, RX] = streams(await unpack(j.d), j.lens);
  const m = j.arcs, n = j.n, q = j.q;
  const G = { n, m, names: ['', ...j.names.map(n => /Public Way|Unknown|Private Dr/.test(n) ? '' : n)], cls: [99, ...j.cls], ca: j.ca, hoods: j.hoods, places: j.places, suburbs: j.suburbs, ox: j.ox, oy: j.oy,
    kind: new Uint8Array(m), joined: new Uint8Array(m), A: new Int32Array(m), B: new Int32Array(m), nm: new Uint16Array(m),
    off: new Uint32Array(m + 1), geoid: new Float64Array(n), caOf: new Uint8Array(n), park: new Uint8Array(n), nb: new Uint16Array(n),
    cov: new Float32Array(n), stories: new Float32Array(n), year: new Uint16Array(n) };
  let a = 0, px = 0, py = 0, tot = 0;
  for (let i = 0; i < m; i++) { const h = H.byte(); G.kind[i] = h & 7; G.joined[i] = h >> 3; a += LB.z(); G.A[i] = a; const d = RB.z(); G.B[i] = d ? a + d : -1; G.nm[i] = NM.u(); G.off[i] = tot; tot += NV.u(); }
  G.off[m] = tot; const xy = G.xy = new Float32Array(tot * 2);
  for (let i = 0; i < m; i++) {
    px += F.z(); py += F.z(); let x = px, y = py;
    for (let k = G.off[i], e = G.off[i + 1]; k < e; k++) { if (k > G.off[i]) { x += X.z(); y += Y.z(); } xy[2 * k] = x * q; xy[2 * k + 1] = y * q; }
  }
  let id = 170310000000000;
  for (let i = 0; i < n; i++) { id += GI.u(); G.geoid[i] = id; G.caOf[i] = CA.byte(); G.park[i] = PK.byte(); G.nb[i] = NB.u(); G.cov[i] = CV.byte() / 200; G.stories[i] = ST.byte() / 10; const yr = YR.byte(); G.year[i] = yr ? 1830 + yr : 0; }
  const shapes = (N, V, k) => { const out = []; let x = 0, y = 0; while (N.p < k) { const c = N.u(), s = new Float32Array(c * 2); for (let i = 0; i < c; i++) { x += V.z(); y += V.z(); s[2 * i] = x * 4; s[2 * i + 1] = y * 4; } out.push(s); } return out; };
  G.lake = shapes(LN, LX, LX.p); G.parks = shapes(PN, PX, PX.p); G.rivers = shapes(RN, RX, RX.p);
  link(G); return G;
}

/* ---------- blocks, street blocks, lookup grid ---------- */
function lists(n, m, each) { // compressed lists: for i in 0..n-1, items off[i]..off[i+1]
  const off = new Uint32Array(n + 1); each((i) => off[i + 1]++); for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const at = off.slice(), it = new Uint32Array(off[n]); each((i, v) => { it[at[i]++] = v; }); return { off, it };
}
function link(G) {
  const { n, m, A, B, off, xy } = G;
  G.arcsOf = lists(n, m, f => { for (let i = 0; i < m; i++) { f(A[i], i); if (B[i] >= 0) f(B[i], i); } });
  const len = G.len = new Float32Array(m), mid = G.mid = new Float32Array(m * 4); // midpoint and unit direction
  for (let i = 0; i < m; i++) {
    let L = 0; for (let k = off[i] + 1; k < off[i + 1]; k++) L += Math.hypot(xy[2 * k] - xy[2 * k - 2], xy[2 * k + 1] - xy[2 * k - 1]);
    len[i] = L; let h = L / 2, k = off[i] + 1, s = 0;
    for (; k < off[i + 1] - 1; k++) { s = Math.hypot(xy[2 * k] - xy[2 * k - 2], xy[2 * k + 1] - xy[2 * k - 1]); if (h <= s) break; h -= s; }
    const x0 = xy[2 * k - 2], y0 = xy[2 * k - 1], dx = xy[2 * k] - x0, dy = xy[2 * k + 1] - y0, d = Math.hypot(dx, dy) || 1, t = Math.min(1, h / d);
    mid[4 * i] = x0 + dx * t; mid[4 * i + 1] = y0 + dy * t; mid[4 * i + 2] = dx / d; mid[4 * i + 3] = dy / d;
  }
  // which side of each border is block A on?
  G.leftA = new Uint8Array(m);
  for (let i = 0; i < m; i++) { const x = mid[4 * i], y = mid[4 * i + 1], ux = mid[4 * i + 2], uy = mid[4 * i + 3]; G.leftA[i] = inBlock(G, A[i], x - uy * 4, y + ux * 4) ? 1 : 0; }
  // grid of block numbers
  let mx = 0, my = 0; for (let i = 0; i < xy.length; i += 2) { if (xy[i] > mx) mx = xy[i]; if (xy[i + 1] > my) my = xy[i + 1]; }
  const W = G.W = Math.ceil(mx / CELL) + 1, Hh = G.H = Math.ceil(my / CELL) + 1, R = G.grid = new Int32Array(W * Hh).fill(-1);
  G.area = new Float64Array(n); G.cx = new Float32Array(n); G.cy = new Float32Array(n); G.cells = new Uint32Array(n);
  for (let b = 0; b < n; b++) {
    const rows = new Map(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let q = G.arcsOf.off[b]; q < G.arcsOf.off[b + 1]; q++) {
      const i = G.arcsOf.it[q];
      for (let k = off[i] + 1; k < off[i + 1]; k++) {
        let ax = xy[2 * k - 2], ay = xy[2 * k - 1], bx = xy[2 * k], by = xy[2 * k + 1];
        x0 = Math.min(x0, ax, bx); x1 = Math.max(x1, ax, bx); y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by);
        if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
        for (let r = Math.ceil(ay / CELL - .5); (r + .5) * CELL < by; r++) { const y = (r + .5) * CELL; if (y < ay) continue; let l = rows.get(r); if (!l) rows.set(r, l = []); l.push(ax + (bx - ax) * (y - ay) / (by - ay)); }
      }
    }
    let sx = 0, sy = 0, c = 0;
    for (const [r, l] of rows) { l.sort((p, q) => p - q); for (let e = 0; e + 1 < l.length; e += 2) for (let u = Math.ceil(l[e] / CELL - .5); (u + .5) * CELL < l[e + 1]; u++) { R[r * W + u] = b; sx += u + .5; sy += r + .5; c++; } }
    G.cells[b] = c; if (c) { G.cx[b] = sx / c * CELL; G.cy[b] = sy / c * CELL; } else { G.cx[b] = (x0 + x1) / 2; G.cy[b] = (y0 + y1) / 2; }
  }
  // exact areas from the borders (shoelace, block on the left counts plus)
  for (let i = 0; i < m; i++) { let s = 0; for (let k = off[i] + 1; k < off[i + 1]; k++) s += xy[2 * k - 2] * xy[2 * k + 1] - xy[2 * k] * xy[2 * k - 1]; s /= 2; const l = G.leftA[i] ? A[i] : B[i], r = G.leftA[i] ? B[i] : A[i]; if (l >= 0) G.area[l] += s; if (r >= 0) G.area[r] -= s; }
  // street blocks: census blocks joined across their alley
  const p = new Int32Array(n).map((_, i) => i), f = x => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
  for (let i = 0; i < m; i++) if (G.joined[i]) { const r = f(A[i]), s = f(B[i]); if (r !== s) p[Math.max(r, s)] = Math.min(r, s); }
  const num = new Int32Array(n).fill(-1), g = G.g = new Int32Array(n); let c = 0; for (let i = 0; i < n; i++) { const r = f(i); if (num[r] < 0) num[r] = c++; g[i] = num[r]; }
  G.ng = c; G.inG = lists(c, n, h => { for (let i = 0; i < n; i++) h(g[i], i); });
  G.gArea = new Float64Array(c); G.gCells = new Uint32Array(c); G.gx = new Float64Array(c); G.gy = new Float64Array(c);
  for (let i = 0; i < n; i++) { const w = Math.max(1, G.area[i]); G.gArea[g[i]] += w; G.gCells[g[i]] += G.cells[i]; G.gx[g[i]] += G.cx[i] * w; G.gy[g[i]] += G.cy[i] * w; }
  for (let i = 0; i < c; i++) { G.gx[i] /= G.gArea[i]; G.gy[i] /= G.gArea[i]; }
  // cells within the walk, with weights
  const D = [], k = Math.ceil(WALK / CELL); for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) { const d = Math.hypot(x, y) * CELL; if (d <= WALK) D.push([x, y, Math.exp(-d * d / (2 * NEAR * NEAR))]); }
  G.disc = { n: D.length, x: Int32Array.from(D, d => d[0]), y: Int32Array.from(D, d => d[1]), w: Float32Array.from(D, d => d[2]), sum: D.reduce((s, d) => s + d[2], 0) };
}
function inBlock(G, b, x, y) {
  let c = false; const { off, xy } = G;
  for (let q = G.arcsOf.off[b]; q < G.arcsOf.off[b + 1]; q++) { const i = G.arcsOf.it[q]; for (let k = off[i] + 1; k < off[i + 1]; k++) { const ax = xy[2 * k - 2], ay = xy[2 * k - 1], bx = xy[2 * k], by = xy[2 * k + 1]; if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c; } }
  return c;
}
function inRing(s, x, y) { let c = false; for (let i = 0, j = s.length - 2; i < s.length; j = i, i += 2) if ((s[i + 1] > y) !== (s[j + 1] > y) && x < (s[j] - s[i]) * (y - s[i + 1]) / (s[j + 1] - s[i + 1]) + s[i]) c = !c; return c; }
function blockAt(G, x, y) { const u = Math.floor(x / CELL), v = Math.floor(y / CELL); return u < 0 || v < 0 || u >= G.W || v >= G.H ? -1 : G.grid[v * G.W + u]; }

/* the nearest named street, river or railway within r feet: the border number, or -1 */
function streetAt(G, x, y, r) {
  let best = -1, d = r * r; const seen = [];
  for (const [u, v] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const b = blockAt(G, x + u, y + v); if (b < 0 || seen.includes(b)) continue; seen.push(b);
    for (let q = G.arcsOf.off[b]; q < G.arcsOf.off[b + 1]; q++) { const i = G.arcsOf.it[q]; if (!G.nm[i] && G.kind[i] !== 3) continue; for (let k = G.off[i] + 1; k < G.off[i + 1]; k++) { const ax = G.xy[2 * k - 2], ay = G.xy[2 * k - 1], ex = G.xy[2 * k] - ax, ey = G.xy[2 * k + 1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))), e = (ax + ex * t - x) ** 2 + (ay + ey * t - y) ** 2; if (e < d) { d = e; best = i; } } }
  }
  return best;
}

/* closed rings of one block, as a flat list of point runs, for drawing */
function rings(G, b) {
  const out = [], use = []; for (let q = G.arcsOf.off[b]; q < G.arcsOf.off[b + 1]; q++) use.push(G.arcsOf.it[q]);
  return chain(G, use.map(i => [i, 1]), out);
}
const key = (G, k) => G.xy[2 * k] * 1e6 + G.xy[2 * k + 1];
function chain(G, items) { // items: [arc, direction]; returns loops, each a list of [arc, direction]
  const { off } = G, ends = new Map(), used = new Uint8Array(items.length), add = (k, i) => { const l = ends.get(k); if (l) l.push(i); else ends.set(k, [i]); };
  items.forEach(([a], i) => { add(key(G, off[a]), i); add(key(G, off[a + 1] - 1), i); });
  const loops = [];
  for (let s = 0; s < items.length; s++) {
    if (used[s]) continue; used[s] = 1; const a0 = items[s][0], dir0 = items[s][1]; const loop = [[a0, dir0]];
    const start = key(G, dir0 > 0 ? off[a0] : off[a0 + 1] - 1); let end = key(G, dir0 > 0 ? off[a0 + 1] - 1 : off[a0]);
    while (end !== start) {
      const c = (ends.get(end) || []).filter(i => !used[i]); if (!c.length) break;
      let pick = c[0]; if (c.length > 1) pick = c.find(i => { const [a, d] = items[i]; return key(G, d > 0 ? off[a] : off[a + 1] - 1) === end; }) ?? c[0];
      used[pick] = 1; const a = items[pick][0], fw = key(G, off[a]) === end; loop.push([a, fw ? 1 : -1]); end = key(G, fw ? off[a + 1] - 1 : off[a]);
    }
    loops.push(loop);
  }
  return loops;
}

/* ---------- scores ---------- */
const NAMES = ['Permeability', 'Variety', 'Legibility', 'Robustness', 'Richness', 'Visual appropriateness', 'Personalization'];
function setScores(G, cols, labels) { // cols: one Float32Array per quality, NaN where a block has no score
  const K = cols.length, n = G.n; G.K = K; G.labels = labels; G.raw = cols; G.ok = new Uint8Array(n); G.sd = []; G.mean = []; G.zs = new Float32Array(n * K);
  for (let i = 0; i < n; i++) G.ok[i] = cols.every(c => c[i] === c[i]) ? 1 : 0;
  for (let k = 0; k < K; k++) { let s = 0, t = 0, c = 0; const v = cols[k]; for (let i = 0; i < n; i++) if (G.ok[i]) { s += v[i]; c++; } const mu = s / c; for (let i = 0; i < n; i++) if (G.ok[i]) t += (v[i] - mu) ** 2; const sd = Math.sqrt(t / (c - 1)) || 1; G.sd[k] = sd; G.mean[k] = mu; for (let i = 0; i < n; i++) G.zs[i * K + k] = G.ok[i] ? (v[i] - mu) / sd : 0; }
  G.scored = G.ok.reduce((a, b) => a + b, 0); reference(G);
}
function readCSV(G, text) { // scores_Chicago.csv, as the notebook writes it
  const L = text.split(/\r?\n/), h = L[0].split(',').map(s => s.trim().replace(/^"|"$/g, '')), low = h.map(s => s.toLowerCase()), at = s => low.findIndex(c => c === s);
  const id = at('geoid'), want = [['permeability'], ['variety'], ['legibility'], ['robustness'], ['richness'], ['visual appropriateness'], ['personalisation', 'personalization']].map(a => a.map(at).find(i => i >= 0) ?? -1);
  if (id < 0 || want.some(i => i < 0)) throw new Error('This file needs a GeoID column and the seven principle columns. Found: ' + h.slice(0, 14).join(', '));
  const pos = new Map(); for (let i = 0; i < G.n; i++) pos.set(G.geoid[i], i);
  const cols = want.map(() => new Float32Array(G.n).fill(NaN)); let hit = 0, miss = 0;
  for (let r = 1; r < L.length; r++) { if (!L[r]) continue; const c = L[r].split(','), i = pos.get(Math.round(+c[id].replace(/[^0-9.eE+]/g, ''))); if (i === undefined) { miss++; continue; } want.forEach((w, k) => { cols[k][i] = +c[w]; }); hit++; }
  if (hit < G.n * .5) throw new Error('Only ' + hit + ' of the rows match Chicago blocks. Is this scores_Chicago.csv?');
  return { cols, hit, miss };
}

/* ---------- the two sides of a point ---------- */
const S = { wi: 0, wo: 0, pi: 0, po: 0, d: new Float32Array(8), mi: new Float32Array(8), mo: new Float32Array(8) };
function sides(G, x, y, flag, ux, uy) { // flag: 1 for blocks inside; without it, the left and right of direction (ux, uy)
  const { disc, grid, W, H, ok, zs, K, park } = G, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), { mi, mo } = S; let wi = 0, wo = 0, pi = 0, po = 0; mi.fill(0); mo.fill(0);
  for (let i = 0; i < disc.n; i++) {
    const u = cx + disc.x[i], v = cy + disc.y[i]; if (u < 0 || v < 0 || u >= W || v >= H) continue; const b = grid[v * W + u]; if (b < 0 || !ok[b]) continue;
    const w = disc.w[i], inside = flag ? flag[b] : ux * ((v + .5) * CELL - y) - uy * ((u + .5) * CELL - x) > 0;
    if (inside) { wi += w; pi += w * park[b]; for (let k = 0, q = b * K; k < K; k++) mi[k] += w * zs[q + k]; } else { wo += w; po += w * park[b]; for (let k = 0, q = b * K; k < K; k++) mo[k] += w * zs[q + k]; }
  }
  S.wi = wi / disc.sum; S.wo = wo / disc.sum; S.pi = wi ? pi / wi / 100 : 0; S.po = wo ? po / wo / 100 : 0;
  for (let k = 0; k < K; k++) { mi[k] /= wi || 1; mo[k] /= wo || 1; S.d[k] = mi[k] - mo[k]; }
  return S.wi > .1 && S.wo > .1;
}
const strength = (d, at, K, on) => { let s = 0, c = 0; for (let k = 0; k < K; k++) if (on[k]) { s += d[at + k] ** 2; c++; } return Math.sqrt(s / (c || 1)); };

/* how much do the two sides differ at a typical Chicago street? */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function reference(G) {
  const r = rng(7), pick = [], M = 5000; let tot = 0; const cum = []; for (let i = 0; i < G.m; i++) if (G.kind[i] === 0 && G.B[i] >= 0) { tot += G.len[i]; pick.push(i); cum.push(tot); }
  const d = [], cl = []; let c = 0;
  for (let t = 0; t < M * 1.6 && c < M; t++) { const v = r() * tot; let a = 0, b = cum.length - 1; while (a < b) { const h = a + b >> 1; if (cum[h] < v) a = h + 1; else b = h; } const i = pick[a], q = 4 * i; if (sides(G, G.mid[q], G.mid[q + 1], null, G.mid[q + 2], G.mid[q + 3])) { for (let k = 0; k < G.K; k++) d.push(S.d[k]); cl.push(onBorder(G, i)); c++; } }
  G.ref = Float32Array.from(d); G.refN = c; G.refC = Uint8Array.from(cl); use(G, new Array(G.K).fill(true));
}
/* Some of the scores come from census block groups, whose blocks share one value, so they jump at block group borders.
   A street on such a border is therefore ranked only against other streets on such borders. */
const onBorder = (G, i) => G.B[i] >= 0 && Math.floor(G.geoid[G.A[i]] / 1000) !== Math.floor(G.geoid[G.B[i]] / 1000) ? 1 : 0;
function use(G, on) { G.on = on; const e = [[], []]; for (let i = 0; i < G.refN; i++) e[G.refC[i]].push(strength(G.ref, i * G.K, G.K, on)); G.sorted = e.map(v => Float32Array.from(v).sort()); }
function rank(G, e, i) { const s = G.sorted[onBorder(G, i)]; let a = 0, b = s.length; while (a < b) { const h = a + b >> 1; if (s[h] < e) a = h + 1; else b = h; } return a / s.length; } // i: the piece of street

/* ---------- minimum cut (Dinic): node 0 is the source, node 1 the sink ---------- */
function network(N) {
  const to = [], cap = [], next = [], head = new Int32Array(N).fill(-1), put = (a, b, c) => { to.push(b); cap.push(c); next.push(head[a]); head[a] = to.length - 1; };
  return { link(a, b, c, back) { put(a, b, c); put(b, a, back === undefined ? c : back); },
    solve() { // returns 1 for every node left on the source side
      const lvl = new Int32Array(N), it = new Int32Array(N);
      const bfs = () => { lvl.fill(-1); lvl[0] = 0; const q = [0]; for (let h = 0; h < q.length; h++) for (let e = head[q[h]]; e >= 0; e = next[e]) if (cap[e] > 1e-9 && lvl[to[e]] < 0) { lvl[to[e]] = lvl[q[h]] + 1; q.push(to[e]); } return lvl[1] >= 0; };
      const dfs = (u, f) => { if (u === 1) return f; for (; it[u] >= 0; it[u] = next[it[u]]) { const e = it[u], v = to[e]; if (cap[e] > 1e-9 && lvl[v] === lvl[u] + 1) { const g = dfs(v, Math.min(f, cap[e])); if (g > 0) { cap[e] -= g; cap[e ^ 1] += g; return g; } } } return 0; };
      while (bfs()) { it.set(head); while (dfs(0, 1e18) > 0); } return Uint8Array.from(lvl, l => l >= 0 ? 1 : 0); } };
}

/* ---------- from a drawing to a set of blocks ---------- */
function fromPolygon(G, P) { // P: flat list of points. Whole street blocks, as close to the drawing as a short, clean edge allows.
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
  const hit = new Map(), { W, H, grid } = G; for (let v = Math.max(0, Math.floor(y0 / CELL)); v <= Math.min(H - 1, Math.floor(y1 / CELL)); v++) { const y = (v + .5) * CELL, xs = []; for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) if ((P[i + 1] > y) !== (P[j + 1] > y)) xs.push(P[i] + (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1])); xs.sort((p, q) => p - q); for (let e = 0; e + 1 < xs.length; e += 2) for (let u = Math.max(0, Math.ceil(xs[e] / CELL - .5)); u < W && (u + .5) * CELL < xs[e + 1]; u++) { const c = grid[v * W + u]; if (c >= 0) hit.set(G.g[c], (hit.get(G.g[c]) || 0) + 1); } }
  return settle(G, new Map([...hit].map(([g, c]) => [g, Math.min(1, c / Math.max(1, G.gCells[g]))])));
}
function settle(G, share) { // share: how much of each street block is inside. Trades a little area for a short, clean edge.
  const list = [], id = new Map(), add = g => { if (!id.has(g)) { id.set(g, list.length + 2); list.push(g); } }; for (const g of share.keys()) add(g); for (const g of [...share.keys()]) around(G, g, o => { if (o >= 0) add(o); });
  const net = network(list.length + 2), CLEAN = 85, done = new Set(); // CLEAN, in feet: how much area a shorter edge is worth
  for (const g of list) { const A = G.gArea[g], f = share.get(g) || 0; net.link(0, id.get(g), f * A, 0); net.link(id.get(g), 1, (1 - f) * A, 0); around(G, g, (o, i) => { if (o === g || done.has(i)) return; done.add(i); if (o < 0) return; if (id.has(o)) net.link(id.get(g), id.get(o), CLEAN * G.len[i] * (G.kind[i] === 0 || G.kind[i] === 1 || G.kind[i] === 3 ? 1 : 1.5)); else net.link(id.get(g), 1, CLEAN * G.len[i], 0); }); }
  const side = net.solve(), inG = new Uint8Array(G.ng); for (const g of list) inG[g] = side[id.get(g)]; return tidy(G, inG);
}
function fromArea(G, c) { // an official community area
  const w = new Map(); for (let i = 0; i < G.n; i++) if (G.caOf[i] === c) w.set(G.g[i], (w.get(G.g[i]) || 0) + G.area[i]); return settle(G, new Map([...w].map(([g, a]) => [g, Math.min(1, a / G.gArea[g])])));
}
function around(G, g, f) { for (let q = G.inG.off[g]; q < G.inG.off[g + 1]; q++) { const b = G.inG.it[q]; for (let r = G.arcsOf.off[b]; r < G.arcsOf.off[b + 1]; r++) { const i = G.arcsOf.it[r], o = G.A[i] === b ? G.B[i] : G.A[i]; f(o < 0 ? -1 : G.g[o], i); } } }
function tidy(G, inG) { // keep the largest piece, fill holes
  const seen = new Int32Array(G.ng).fill(-1); let best = -1, bestA = 0, c = 0;
  for (let g = 0; g < G.ng; g++) if (inG[g] && seen[g] < 0) { const st = [g]; seen[g] = c; let a = 0; while (st.length) { const h = st.pop(); a += G.gArea[h]; around(G, h, o => { if (o >= 0 && inG[o] && seen[o] < 0) { seen[o] = c; st.push(o); } }); } if (a > bestA) { bestA = a; best = c; } c++; }
  if (best < 0) return null; const keep = new Uint8Array(G.ng); for (let g = 0; g < G.ng; g++) keep[g] = seen[g] === best ? 1 : 0;
  const mark = new Uint8Array(G.ng); // holes: outside pieces that never reach the edge of the city and stay small. 1 = being looked at, 2 = known to be open ground
  for (let g = 0; g < G.ng; g++) if (keep[g]) around(G, g, s => {
    if (s < 0 || keep[s] || mark[s]) return; const st = [s], got = [s]; mark[s] = 1; let open = false, a = 0;
    while (st.length && !open) { const h = st.pop(); a += G.gArea[h]; if (a > bestA * .5) open = true; around(G, h, q => { if (q < 0 || (!keep[q] && mark[q] === 2)) open = true; else if (!keep[q] && !mark[q]) { mark[q] = 1; st.push(q); got.push(q); } }); }
    for (const h of got) if (open) mark[h] = 2; else keep[h] = 1;
  });
  const flag = new Uint8Array(G.n); let blocks = 0, area = 0; for (let i = 0; i < G.n; i++) if (keep[G.g[i]]) { flag[i] = 1; blocks++; area += G.area[i]; }
  let streets = 0; for (let g = 0; g < G.ng; g++) streets += keep[g]; return { inG: keep, flag, blocks, streets, area };
}

/* ---------- reading a line ---------- */
function border(G, set) { const out = []; for (let i = 0; i < G.m; i++) { const a = set.flag[G.A[i]], b = G.B[i] >= 0 ? set.flag[G.B[i]] : 0; if (a !== b) out.push([i, (a === 1) === (G.leftA[i] === 1) ? 1 : -1]); } return out; } // direction keeps the inside on the left
function readLine(G, set, step) {
  step = step || 150; const loops = chain(G, border(G, set)).map(l => ({ l, len: l.reduce((s, [a]) => s + G.len[a], 0) })).sort((p, q) => q.len - p.len), out = []; let total = 0;
  for (const { l } of loops) {
    const pts = []; // walk the loop and drop a sample every `step` feet
    let carry = 0; for (const [a, d] of l) { const s = G.off[a], e = G.off[a + 1] - 1; for (let k = 0; k < e - s; k++) { const i = d > 0 ? s + k : e - k, j = d > 0 ? i + 1 : i - 1; const ax = G.xy[2 * i], ay = G.xy[2 * i + 1], bx = G.xy[2 * j], by = G.xy[2 * j + 1], L = Math.hypot(bx - ax, by - ay); if (!L) continue; const ux = (bx - ax) / L, uy = (by - ay) / L; let t = carry; for (; t < L; t += step) pts.push({ x: ax + ux * t, y: ay + uy * t, ux, uy, a }); carry = t - L; pts.push({ x: bx, y: by, ux, uy, a, corner: 1 }); } }
    for (const p of pts) { const o = set.flag[G.A[p.a]] ? G.B[p.a] : G.A[p.a]; p.name = G.nm[p.a]; p.kind = G.kind[p.a]; p.out = o; p.open = !sides(G, p.x, p.y, set.flag); p.d = Array.from(S.d.subarray(0, G.K)); p.park = S.po; p.parkIn = S.pi; p.wo = S.wo; p.edge = o < 0 ? (inRing(G.lake[0], p.x + p.uy * 260, p.y - p.ux * 260) ? 'lake' : 'limit') : !G.ok[o] ? 'water' : ''; if (p.edge) p.open = true; }
    out.push(pts); total += pts.length;
  }
  const res = { loops: out, set }; score(G, res); return res;
}
function score(G, line) { // strength and rank at every sample, for the qualities switched on
  let s = 0, w = 0, hard = 0, soft = 0, miles = 0, open = 0; const per = new Float64Array(G.K), sgn = new Float64Array(G.K);
  for (const pts of line.loops) {
    const n = pts.length; for (const p of pts) p.e = p.open ? NaN : strength(p.d, 0, G.K, G.on);
    for (let i = 0; i < n; i++) { const p = pts[i]; if (p.open) { p.r = NaN; continue; } let a = 0, c = 0; for (let j = -5; j <= 5; j++) { const q = pts[(i + j + n) % n]; if (q && !q.open) { const d = Math.hypot(q.x - p.x, q.y - p.y), k = Math.exp(-d * d / 180000); a += k * q.e; c += k; } } p.r = rank(G, a / c, p.a); }
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], L = Math.min(400, Math.hypot(q.x - p.x, q.y - p.y)); miles += L; if (p.open) { open += L; continue; } w += L; s += L * p.r; if (p.r >= .8) hard += L; if (p.r < .5) soft += L; for (let k = 0; k < G.K; k++) { per[k] += L * Math.abs(p.d[k]); sgn[k] += L * p.d[k]; } }
  }
  line.score = w ? s / w : NaN; line.hard = hard / (w || 1); line.soft = soft / (w || 1); line.miles = miles / 5280; line.open = open / (miles || 1); line.abs = Array.from(per, v => v / (w || 1)); line.diff = Array.from(sgn, v => v / (w || 1)); line.read = w; return line;
}

/* the same shape, put down in other parts of the city */
function elsewhere(G, line, want, seed) { const it = trials(G, line, want, seed); let r; do r = it.next(); while (!r.done); return r.value; }
function* trials(G, line, want, seed) { // yields after every try so the page can stay smooth
  const set = line.set, r = rng(seed || 11), W = G.W, H = G.H, cells = []; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) { const b = G.grid[v * W + u]; if (b >= 0 && set.flag[b]) { cells.push(u, v); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); } }
  const cnt = new Uint16Array(G.ng), flag = new Uint8Array(G.n), out = [], M = cells.length / 2;
  for (let t = 0; t < want * 60 && out.length < want; t++) {
    const dx = Math.floor(r() * (W - (x1 - x0))) - x0, dy = Math.floor(r() * (H - (y1 - y0))) - y0; if (Math.abs(dx) + Math.abs(dy) < 24) continue;
    let ok = 0; const probe = Math.max(1, Math.floor(M / 160)); let pr = 0, ph = 0; for (let i = 0; i < M; i += probe) { const b = G.grid[(cells[2 * i + 1] + dy) * W + cells[2 * i] + dx]; pr++; if (b >= 0 && G.ok[b]) ph++; } if (ph < pr * .86) continue;
    const got = []; for (let i = 0; i < M; i++) { const b = G.grid[(cells[2 * i + 1] + dy) * W + cells[2 * i] + dx]; if (b >= 0 && G.ok[b]) { ok++; const g = G.g[b]; if (!cnt[g]++) got.push(g); } }
    const inn = got.filter(g => cnt[g] >= G.gCells[g] / 2); for (const g of got) cnt[g] = 0; if (ok < M * .86 || !inn.length) continue;
    for (const g of inn) for (let q = G.inG.off[g]; q < G.inG.off[g + 1]; q++) flag[G.inG.it[q]] = 1;
    const B = []; let L = 0; for (const g of inn) around(G, g, (o, i) => { if (o >= 0 && !flag[G.inG.it[G.inG.off[o]]] && G.len[i] > 1) { B.push(i); L += G.len[i]; } });
    let s = 0, w = 0; const stepL = L / 70; let acc = stepL * r(); let run = 0; for (const i of B) { run += G.len[i]; let hits = 0; while (acc < run) { hits++; acc += stepL; } if (!hits) continue; if (sides(G, G.mid[4 * i], G.mid[4 * i + 1], flag)) { s += hits * rank(G, strength(S.d, 0, G.K, G.on), i); w += hits; } }
    for (const g of inn) for (let q = G.inG.off[g]; q < G.inG.off[g + 1]; q++) flag[G.inG.it[q]] = 0;
    if (w > 25) out.push(s / w); yield out;
  }
  return out.sort((a, b) => a - b);
}

/* where, within a short walk of this line, is the change strongest? A minimum cut through the street blocks. */
function redraw(G, line, reach) {
  const D = reach || 1000, set = line.set, ng = G.ng, dist = new Float32Array(ng).fill(1e9), P = []; for (const l of line.loops) for (const p of l) P.push(p.x, p.y);
  let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9; for (let i = 0; i < P.length; i += 2) { X0 = Math.min(X0, P[i]); X1 = Math.max(X1, P[i]); Y0 = Math.min(Y0, P[i + 1]); Y1 = Math.max(Y1, P[i + 1]); }
  let cx = 0, cy = 0, ca = 0; const band = [], id = new Int32Array(ng).fill(-1); let deep = -1, deepD = 0;
  for (let g = 0; g < ng; g++) { const x = G.gx[g], y = G.gy[g]; if (set.inG[g]) { cx += x * G.gArea[g]; cy += y * G.gArea[g]; ca += G.gArea[g]; } if (x < X0 - 2 * D || x > X1 + 2 * D || y < Y0 - 2 * D || y > Y1 + 2 * D) continue; let d = 1e18; for (let i = 0; i < P.length; i += 2) { const q = (P[i] - x) ** 2 + (P[i + 1] - y) ** 2; if (q < d) d = q; } dist[g] = Math.sqrt(d); if (set.inG[g] && dist[g] > deepD) { deepD = dist[g]; deep = g; } }
  cx /= ca; cy /= ca; const core = Math.min(D, deepD * .8);
  for (let g = 0; g < ng; g++) if (dist[g] < 1e9 && (set.inG[g] ? dist[g] <= core && g !== deep : dist[g] <= D)) { id[g] = band.length + 2; band.push(g); }
  const node = g => id[g] >= 0 ? id[g] : set.inG[g] ? 0 : 1, net = network(band.length + 2), done = new Set();
  for (const g of band) around(G, g, (o, i) => { if (done.has(i)) return; done.add(i); if (o === g || o < 0) return; const a = id[g], b = node(o); if (a === b) return; const L = G.len[i], x = G.mid[4 * i], y = G.mid[4 * i + 1], r = sides(G, x, y, null, G.mid[4 * i + 2], G.mid[4 * i + 3]) ? rank(G, strength(S.d, 0, G.K, G.on), i) : .6, far = Math.max(600, Math.hypot(x - cx, y - cy)); net.link(a, b, L / far * (.16 + (1 - r) ** 1.6) * (G.kind[i] === 2 || G.kind[i] === 4 ? 1.35 : 1)); });
  for (const g of band) { const c = .16 * Math.sqrt(G.gArea[g]) / Math.max(600, Math.hypot(G.gx[g] - cx, G.gy[g] - cy)) * (.4 + dist[g] / D); if (set.inG[g]) net.link(0, id[g], c, 0); else net.link(id[g], 1, c, 0); }
  const side = net.solve();
  const inG = new Uint8Array(ng); for (let g = 0; g < ng; g++) inG[g] = id[g] >= 0 ? side[id[g]] : set.inG[g]; return tidy(G, inG);
}

/* ---------- words for the panel ---------- */
const SIDE = (x, y) => Math.abs(x) > Math.abs(y) ? (x > 0 ? 'East' : 'West') : (y > 0 ? 'North' : 'South');
function stretches(G, line) { // runs of the line along one street
  const out = []; for (const pts of line.loops) {
    let run = null; const n = pts.length, close = r => { if (r && r.len > 420) out.push(r); };
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], L = Math.min(400, Math.hypot(q.x - p.x, q.y - p.y)), side = SIDE(p.uy, -p.ux), nm = p.edge || p.kind === 2 || p.kind === 4 ? '' : p.kind === 3 ? 'Rail line' : G.names[p.name]; const k = p.open ? 'open' : side + '|' + nm;
      if (!run || (run.k !== k && !(nm === '' && !p.open && run.gap < 700 && run.k !== 'open'))) { close(run); run = { k, side, name: nm, len: 0, s: 0, gap: 0, pts: [], park: 0, parkIn: 0, d: new Float64Array(G.K), open: p.open, edge: p.edge }; }
      run.gap = run.k === k ? 0 : run.gap + L; run.len += L; run.pts.push(p); if (!p.open) { run.s += L * p.r; run.park += L * p.park; run.parkIn += L * p.parkIn; for (let j = 0; j < G.K; j++) run.d[j] += L * p.d[j]; } }
    close(run);
  }
  const by = new Map(); for (const r of out) { if (r.open) continue; const h = by.get(r.k); if (h) { h.len += r.len; h.s += r.s; h.park += r.park; h.parkIn += r.parkIn; h.pts.push(...r.pts); for (let j = 0; j < G.K; j++) h.d[j] += r.d[j]; } else by.set(r.k, r); }
  return [...by.values()].map(r => ({ side: r.side, name: r.name, len: r.len, r: r.s / r.len, park: r.park / r.len, parkIn: r.parkIn / r.len, d: Array.from(r.d, v => v / r.len), pts: r.pts })).sort((a, b) => b.r - a.r);
}
function unnamed(G, r) { // an edge that follows no street: say which park it is, if it is one
  if (r.park < .5) return 'Unnamed edge'; const p = r.pts[r.pts.length >> 1]; let best = '', d = 6500; for (const [n, x, y] of G.places) if (/Park$|Plaisance|Cemetery|Airport/.test(n)) { const e = Math.hypot(x - p.x, y - p.y); if (e < d) { d = e; best = n; } }
  return best ? (r.parkIn > .5 ? 'Across ' : 'Edge of ') + best : 'Park edge';
}
const median = a => { if (!a.length) return NaN; a.sort((x, y) => x - y); const h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
function ground(G, line) { // a typical street block inside, and within a five-minute walk outside
  const set = line.set, near = new Uint8Array(G.ng), P = []; for (const l of line.loops) for (let i = 0; i < l.length; i += 2) P.push(l[i].x, l[i].y);
  for (let g = 0; g < G.ng; g++) { if (set.inG[g]) continue; const x = G.gx[g], y = G.gy[g]; for (let i = 0; i < P.length; i += 2) if ((P[i] - x) ** 2 + (P[i + 1] - y) ** 2 < WALK * WALK) { near[g] = 1; break; } }
  const f = pick => { const a = [], n = [], s = [], y = [], c = []; let ar = 0, pk = 0; for (let g = 0; g < G.ng; g++) { if (!pick(g)) continue; let nb = 0, st = 0, sw = 0, yr = 0, yw = 0, cv = 0; for (let q = G.inG.off[g]; q < G.inG.off[g + 1]; q++) { const b = G.inG.it[q]; nb += G.nb[b]; cv += G.cov[b] * G.area[b]; if (G.stories[b]) { st += G.stories[b] * G.nb[b]; sw += G.nb[b]; } if (G.year[b]) { yr += G.year[b] * G.nb[b]; yw += G.nb[b]; } ar += G.area[b]; pk += G.area[b] * G.park[b] / 100; } if (nb < 2) continue; a.push(G.gArea[g] / 43560); n.push(nb); c.push(cv / G.gArea[g] * 100); if (sw) s.push(st / sw); if (yw) y.push(yr / yw); } return { acres: median(a), buildings: median(n), covered: median(c), stories: median(s), year: median(y), park: pk / (ar || 1), blocks: a.length }; };
  return { inside: f(g => set.inG[g]), outside: f(g => near[g]) };
}
function areaLike(G, set) { const a = new Float64Array(78), t = new Float64Array(78); let mine = 0; for (let i = 0; i < G.n; i++) { t[G.caOf[i]] += G.area[i]; if (set.flag[i]) { a[G.caOf[i]] += G.area[i]; mine += G.area[i]; } } let best = 0, iou = 0; for (let c = 1; c < 78; c++) { const v = a[c] / (mine + t[c] - a[c]); if (v > iou) { iou = v; best = c; } } return { ca: best, iou, share: a[best] / mine }; }

root.Core = { WALK, CELL, NAMES, S, unpack, streams, Reader, readCity, setScores, readCSV, use, rank, sides, strength, rings, chain, blockAt, streetAt, inRing, fromPolygon, fromArea, readLine, score, elsewhere, trials, redraw, onBorder, stretches, unnamed, ground, areaLike, border, rng };
})(typeof globalThis !== 'undefined' ? globalThis : window);
