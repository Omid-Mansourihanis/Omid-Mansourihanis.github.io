/* Lift a neighborhood: from a set of blocks to a piece of the model with threads along its edge. No page code in here. */
(function (root) {
'use strict';
const SPAN = 34; // feet from the middle of the street to the anchor of a thread

/* how unusual is a difference in one quality, against 5,000 streets of the same kind? */
function tables(G) {
  if (G.kref) return G.kref; const t = [[], []]; for (let c = 0; c < 2; c++) for (let k = 0; k < G.K; k++) { const v = []; for (let i = 0; i < G.refN; i++) if (G.refC[i] === c) v.push(Math.abs(G.ref[i * G.K + k])); t[c].push(Float32Array.from(v).sort()); }
  return G.kref = t;
}
const place = (s, e) => { let a = 0, b = s.length; while (a < b) { const h = a + b >> 1; if (s[h] < e) a = h + 1; else b = h; } return a / s.length; };
function ranks(G, line) { // p.q[k]: share of similar streets whose two sides differ less in quality k
  const T = tables(G); for (const pts of line.loops) { const n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i]; if (p.open) { p.q = null; continue; } p.q = []; const c = Core.onBorder(G, p.a); for (let k = 0; k < G.K; k++) { let a = 0, w = 0; for (let j = -5; j <= 5; j++) { const q = pts[(i + j + n) % n]; if (q && !q.open) { const d = Math.hypot(q.x - p.x, q.y - p.y), g = Math.exp(-d * d / 180000); a += g * Math.abs(q.d[k]); w += g; } } p.q.push(place(T[c][k], a / w)); } } }
}
/* a thread snaps once the piece is pulled past its breaking point. Those that hold where the two sides are closer than at half of similar streets never do */
const breaking = r => r > .5 ? .05 + .93 * (1 - r) / .5 : 2;

/* what lies across the edge: a community area, or a park when the far side is mostly park */
const GREEN = /Park$|Plaisance|Cemetery|Airport/, BROAD = { 'Washington Park': 2600, 'Jackson Park': 3400, 'Midway Plaisance': 1300 }; // some parks touch: the nearer one, for its size, gives the name
function across(G, line, own, official) {
  const list = [], id = new Map(), named = G.namedParks || (G.namedParks = G.places.filter(p => GREEN.test(p[0])).map(([n, x, y]) => [n, G.parks.find(s => Core.inRing(s, x, y)), x, y, BROAD[n] || 2000]).filter(p => p[1]));
  const park = p => { for (const out of [160, 420]) { const x = p.x + p.uy * out, y = p.y - p.ux * out; let best = '', d = 1e9; for (const [n, s, a, b, w] of named) { const e = Math.hypot(a - x, b - y) / w; if (e < d && Core.inRing(s, x, y)) { d = e; best = n; } } if (best) return best; } return ''; };
  const beyond = p => { for (const out of [0, 500, 1000, 1600]) { const b = out ? Core.blockAt(G, p.x + p.uy * out, p.y - p.ux * out) : p.out, c = b >= 0 ? G.caOf[b] : 0; if (c && (c !== own || !official)) return c; } return own; }; // small slips between the official line and the street blocks are looked past
  for (const pts of line.loops) {
    const n = pts.length, L = i => Math.min(400, Math.hypot(pts[(i + 1) % n].x - pts[i].x, pts[(i + 1) % n].y - pts[i].y)), key = pts.map(p => p.open ? '' : (p.park > .42 && park(p)) || (c => c === own ? 'the rest of ' + G.ca[own] : G.ca[c])(beyond(p)));
    for (let pass = 0; pass < 3; pass++) { const runs = []; for (let i = 0; i < n; i++) { const r = runs[runs.length - 1]; if (r && r.k === key[i]) { r.len += L(i); r.to = i; } else runs.push({ k: key[i], len: L(i), from: i, to: i }); } // a run of a few hundred feet joins the longer one beside it
      if (runs.length < 3) break; let done = true; runs.forEach((r, j) => { if (!r.k || r.len > 900) return; const a = runs[(j + runs.length - 1) % runs.length], b = runs[(j + 1) % runs.length], c = a.len > b.len ? a : b; if (!c.k) return; for (let i = r.from; i <= r.to; i++) key[i] = c.k; done = false; }); if (done) break; }
    pts.forEach((p, i) => { p.to = -1; if (!key[i]) return; if (!id.has(key[i])) { id.set(key[i], list.length); list.push({ name: key[i], len: 0, s: 0, nx: 0, ny: 0, pts: [], d: new Float64Array(G.K), st: new Map() }); } const o = list[p.to = id.get(key[i])], l = L(i); o.len += l; o.s += l * p.r; o.nx += l * p.uy; o.ny -= l * p.ux; o.pts.push(p); for (let k = 0; k < G.K; k++) o.d[k] += l * p.d[k]; if (p.name && p.kind !== 2 && p.kind !== 4) o.st.set(p.name, (o.st.get(p.name) || 0) + l); });
  }
  list.forEach((o, i) => { o.i = i; o.r = o.s / o.len; const h = Math.hypot(o.nx, o.ny) || 1; o.nx /= h; o.ny /= h; o.mid = o.pts[o.pts.length >> 1]; for (let k = 0; k < G.K; k++) o.d[k] /= o.len; const t = [...o.st].sort((a, b) => b[1] - a[1])[0]; o.street = t ? G.names[t[0]] : ''; });
  return list;
}

function threads(G, line, want) {
  let len = 0; for (const pts of line.loops) for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if (!p.open) len += Math.min(400, Math.hypot(q.x - p.x, q.y - p.y)); }
  const step = Math.max(6, Math.min(30, len / want)), out = [], r = Core.rng(5), all = []; let n = 0, carry = 0; // all: quality, side, breaking point of every thread
  for (const pts of line.loops) for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < .01 || L > 500) continue; if (p.open || !p.q) { carry = 0; continue; } const ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, ex = uy, ey = -ux; let t = carry;
    for (; t < L; t += step) { const f = t / L, k = n % G.K, a = p.q[k], b = q.q ? q.q[k] : a, v = a + (b - a) * f, x = p.x + ux * t, y = p.y + uy * t, sk = ((n % 2) ? 1 : -1) * (10 + 26 * r()), c = breaking(v), br = c > 1.5 ? 2 : Math.max(.03, Math.min(.985, c + (r() - .5) * .04)), u = r(), w = r();
      out.push(x + ux * sk * .5, y + uy * sk * .5, x - ux * sk * .5 + ex * SPAN, y - uy * sk * .5 + ey * SPAN, k + 8 * (p.to + 1), br, u, w, ex, ey); all.push([k, p.to, br]); n++; }
    carry = t - L; }
  return { data: Float32Array.from(out), n, all, len };
}
/* share of the threads that still hold at a given pull. on: qualities that count, side: one neighbor only, k: one quality only */
function holding(T, pull, on, side, k) { let h = 0, c = 0; for (const [q, s, b] of T.all) { if (on && !on[q] || side >= 0 && s !== side || k >= 0 && q !== k) continue; c++; if (b > pull) h++; } return c ? h / c : NaN; }

function make(G, set, want) {
  const like = Core.areaLike(G, set), own = like.ca, official = like.iou > .9, line = Core.readLine(G, set); ranks(G, line); const sides = across(G, line, own, official), T = threads(G, line, want || 1400); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, sx = 0, sy = 0, a = 0;
  for (const p of line.loops[0]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } for (let i = 0; i < G.n; i++) if (set.flag[i]) { sx += G.cx[i] * G.area[i]; sy += G.cy[i] * G.area[i]; a += G.area[i]; }
  const size = Math.sqrt(set.area); return { set, line, own, official, sides, threads: T, box: [x0, y0, x1, y1], cx: sx / a, cy: sy / a, size, thick: Math.max(140, Math.min(420, size * .036)), high: Math.max(900, Math.min(4200, size * .35)) };
}
root.Piece = { make, ranks, across, threads, holding, breaking, SPAN };
})(typeof window !== 'undefined' ? window : globalThis);
