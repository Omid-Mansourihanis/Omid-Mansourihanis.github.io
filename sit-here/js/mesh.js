/* Turns the 40 m around a seat into triangles: houses with straight walls and parapets, elevated decks, trunks, leaves,
   the bench and the person on it. Metres, x east, y north, z up, the seat at the origin. */
import earcut from './earcut.js';
import {crownBase} from './data.js';
export const R = 40, SIZE = 28;                          // radius of the disc, bytes of one vertex
export const PLAIN = 0, WALL = 1, ROOF = 2, CUT = 3, BENCH = 4, UNDER = 6;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const PAINT = {house: hex('#f3f3f1'), roof: hex('#fbfbfa'), cut: hex('#ffffff'), deck: hex('#c8553a'), post: hex('#a9442d'), trunk: hex('#6b5a55'),
  bench: hex('#ffc21a'), iron: hex('#2b2f45'), coat: hex('#e8edf6'), skin: hex('#d9a27f'), legs: hex('#26325e'), hair: hex('#2a2230')};

export class Mesh {
  constructor(room = 4096) { this.buf = new ArrayBuffer(room * SIZE); this.views(); this.n = 0; }
  views() { this.f = new Float32Array(this.buf); this.b = new Int8Array(this.buf); this.u = new Uint8Array(this.buf); }
  put(x, y, z, n, c, k, s = 0, t = 0) {
    if ((this.n + 1) * SIZE > this.buf.byteLength) { const b = new ArrayBuffer(this.buf.byteLength * 2); new Uint8Array(b).set(this.u); this.buf = b; this.views(); }
    const i = this.n * 7, j = this.n * SIZE, f = this.f;
    f[i] = x; f[i + 1] = y; f[i + 2] = z; this.b[j + 12] = n[0] * 127; this.b[j + 13] = n[1] * 127; this.b[j + 14] = n[2] * 127;
    this.u[j + 16] = c[0]; this.u[j + 17] = c[1]; this.u[j + 18] = c[2]; this.u[j + 19] = k; f[i + 5] = s; f[i + 6] = t; this.n++;
  }
  quad(a, b, c, d, n, col, k, s0 = 0, s1 = 0, t0 = 0, t1 = 0) {
    this.put(...a, n, col, k, s0, t0); this.put(...b, n, col, k, s1, t0); this.put(...c, n, col, k, s1, t1);
    this.put(...a, n, col, k, s0, t0); this.put(...c, n, col, k, s1, t1); this.put(...d, n, col, k, s0, t1);
  }
  box(x0, x1, y0, y1, z0, z1, col, k = PLAIN, m = p => p, r = n => n) {
    const P = (x, y, z) => m([x, y, z]);
    this.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), r([0, 0, 1]), col, k);
    this.quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0), P(x0, y0, z0), r([0, 0, -1]), col, k);
    this.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), r([0, -1, 0]), col, k);
    this.quad(P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1), r([0, 1, 0]), col, k);
    this.quad(P(x0, y1, z0), P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), r([-1, 0, 0]), col, k);
    this.quad(P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1), r([1, 0, 0]), col, k);
  }
  /* a round thing: ellipsoid */
  ball(cx, cy, cz, rx, ry, rz, col, k = PLAIN, m = p => p, r = n => n, N = 10, M = 6) {
    const v = (i, j) => { const a = i / N * 2 * Math.PI, b = j / M * Math.PI - Math.PI / 2, n = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]; return [m([cx + rx * n[0], cy + ry * n[1], cz + rz * n[2]]), r(n)]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const A = v(i, j), B = v(i + 1, j), C = v(i + 1, j + 1), D = v(i, j + 1);
      for (const [p, n] of [A, B, C, A, C, D]) this.put(...p, n, col, k); }
  }
  /* a round bar from p to q */
  rod(p, q, r0, r1, col, k = PLAIN, N = 6) {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d), w = d.map(v => v / L), a = Math.abs(w[2]) < .9 ? [0, 0, 1] : [1, 0, 0];
    let u = [w[1] * a[2] - w[2] * a[1], w[2] * a[0] - w[0] * a[2], w[0] * a[1] - w[1] * a[0]]; const l = Math.hypot(...u); u = u.map(v => v / l);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const ring = i => { const t = i / N * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [0, 1, 2].map(j => u[j] * c + v[j] * s); };
    for (let i = 0; i < N; i++) { const n = ring(i), m = ring(i + 1), at = (o, e, r) => [o[0] + e[0] * r, o[1] + e[1] * r, o[2] + e[2] * r];
      const A = at(p, n, r0), B = at(p, m, r0), C = at(q, m, r1), D = at(q, n, r1);
      for (const [x, e] of [[A, n], [B, m], [C, m], [A, n], [C, m], [D, n]]) this.put(...x, e, col, k); }
  }
  data() { return new Uint8Array(this.buf, 0, this.n * SIZE); }
}

const clean = a => { const o = []; for (let i = 0; i < a.length; i += 2) { const n = o.length; if (n && Math.hypot(a[i] - o[n - 2], a[i + 1] - o[n - 1]) < .02) continue; o.push(a[i], a[i + 1]); } return o; };
/* points of the outline that lie on the edge of the disc are put exactly on it */
const snap = a => { for (let i = 0; i < a.length; i += 2) { const r = Math.hypot(a[i], a[i + 1]); if (r > R - .45) { a[i] *= R / r; a[i + 1] *= R / r; } } return a; };
function inset(a, w) {
  const n = a.length / 2, o = [], N = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, x = a[2 * j] - a[2 * i], y = a[2 * j + 1] - a[2 * i + 1], l = Math.hypot(x, y) || 1; N.push([-y / l, x / l]); }
  for (let i = 0; i < n; i++) { const p = N[(i + n - 1) % n], q = N[i], d = Math.max(1 + p[0] * q[0] + p[1] * q[1], .35), x = a[2 * i] + (p[0] + q[0]) / d * w, y = a[2 * i + 1] + (p[1] + q[1]) / d * w, r = Math.max(Math.hypot(x, y) / R, 1); o.push(x / r, y / r); }
  return o;
}

export function houses(m, fine = true) {
  const M = new Mesh(4096); let top = 0, no = 0;
  for (const s of m.solids) {
    const rings = s.rings.map(r => clean(snap(Float32Array.from(r)))).filter(r => r.length >= 6); if (!rings.length) continue;
    const h = Math.max(s.h, 2.5) + no++ % 7 * .012, lo = s.deck ? Math.max(h - 2.5, Math.min(3.5, h - .6)) : 0, C = s.deck ? PAINT.deck : PAINT.house, k = s.deck ? PLAIN : WALL; top = Math.max(top, h);
    const flat = rings.flat(), holes = []; let c = 0; rings.forEach((r, i) => { if (i) holes.push(c); c += r.length / 2; });
    const T = earcut(flat, holes), up = [0, 0, 1], dn = [0, 0, -1]; let ca = 1, sa = 0;
    if (s.deck) { let mx = 0, my = 0, a = 0, b = 0, d = 0; const n = flat.length / 2; for (let i = 0; i < n; i++) { mx += flat[2 * i] / n; my += flat[2 * i + 1] / n; } for (let i = 0; i < n; i++) { const x = flat[2 * i] - mx, y = flat[2 * i + 1] - my; a += x * x; b += y * y; d += x * y; } const w = .5 * Math.atan2(2 * d, a - b); ca = Math.cos(w); sa = Math.sin(w); }
    for (let i = 0; i < T.length; i += 3) { const [a, b, d] = [T[i], T[i + 1], T[i + 2]], ar = (flat[2 * b] - flat[2 * a]) * (flat[2 * d + 1] - flat[2 * a + 1]) - (flat[2 * d] - flat[2 * a]) * (flat[2 * b + 1] - flat[2 * a + 1]);
      for (const v of ar > 0 ? [a, b, d] : [a, d, b]) M.put(flat[2 * v], flat[2 * v + 1], h, up, s.deck ? C : PAINT.roof, s.deck ? PLAIN : ROOF, flat[2 * v], flat[2 * v + 1]);
      if (s.deck) for (const v of ar > 0 ? [a, d, b] : [a, b, d]) M.put(flat[2 * v], flat[2 * v + 1], lo, dn, PAINT.post, UNDER, flat[2 * v] * ca + flat[2 * v + 1] * sa, flat[2 * v + 1] * ca - flat[2 * v] * sa); }
    const rim = s.deck ? .9 : h > 5 ? .8 : .35, w = .38;
    for (const r of rings) {
      const n = r.length / 2, q = fine ? inset(r, w) : null; let run = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = r[2 * i], ay = r[2 * i + 1], bx = r[2 * j], by = r[2 * j + 1], L = Math.hypot(bx - ax, by - ay); if (L < .02) continue;
        const N = [(by - ay) / L, (ax - bx) / L, 0], edge = Math.hypot(ax, ay) > R - .05 && Math.hypot(bx, by) > R - .05 && L < 4;
        const z = fine && !edge ? h + rim : h;
        M.quad([ax, ay, lo], [bx, by, lo], [bx, by, z], [ax, ay, z], N, edge ? PAINT.cut : s.deck ? C : [Math.min(h, 255) | 0, h % 1 * 255, Math.min(L * 3, 255)], edge ? CUT : k, edge ? run : 0, edge ? run + L : L, lo, z);
        if (fine && !edge) {
          const cx = q[2 * i], cy = q[2 * i + 1], dx = q[2 * j], dy = q[2 * j + 1];
          M.quad([ax, ay, z], [bx, by, z], [dx, dy, z], [cx, cy, z], up, s.deck ? C : PAINT.roof, PLAIN);
          M.quad([dx, dy, h], [cx, cy, h], [cx, cy, z], [dx, dy, z], [-N[0], -N[1], 0], C, PLAIN);
        }
        run += L;
      }
    }
  }
  for (const [x, y, h] of m.trunks) { const b = crownBase(Math.max(h, 3)), r = .1 + .012 * h, t = Math.min(b + (h - b) * .55, h - .6);
    M.rod([x, y, 0], [x, y, b], r * 1.25, r, PAINT.trunk, PLAIN, 6);
    if (fine) for (let k = 0; k < 3; k++) { const a = x * 3.1 + y * 1.7 + k * 2.1, u = x + Math.cos(a) * h * .13, v = y + Math.sin(a) * h * .13, c = Math.min(1, (R - .4) / Math.hypot(u, v)); M.rod([x, y, b * .92], [u * c, v * c, t], r * .8, r * .3, PAINT.trunk, PLAIN, 5); } }
  for (const [x, y, h] of m.columns) M.box(x - .28, x + .28, y - .28, y + .28, 0, Math.max(h - 2, 3), PAINT.post);
  return {mesh: M, top};
}

/* leaves: small paper lozenges, spread through every 2 m cell of the canopy between the base and the top of the crown */
const rnd = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function leaves(m, max, seed) {
  const cells = []; let want = 0, top = 0; const r = rnd(seed);
  for (let i = 0; i < 1600; i++) { const h = m.crown[i]; if (!h) continue; const x = (i % 40) * 2 - 39.5 + m.ox, y = 39.5 + m.oy - Math.floor(i / 40) * 2, d = Math.hypot(x, y); if (d > R - .8) continue;
    const c = i % 40, a = Math.floor(i / 40), on = (p, q) => p >= 0 && q >= 0 && p < 40 && q < 40 && m.crown[q * 40 + p] ? 1 : 0, full = (on(c - 1, a) + on(c + 1, a) + on(c, a - 1) + on(c, a + 1)) / 4;
    const deep = h - crownBase(h), w = (d < 9 ? 2.3 : d < 18 ? 1.35 : 1) * (.7 + Math.min(deep, 12) / 12); cells.push([x, y, h, w, full]); want += w; top = Math.max(top, h); }
  const k = Math.min(max / Math.max(want, 1), 46), out = new Float32Array(4 * Math.ceil(want * k + cells.length)); let n = 0;
  for (const [x, y, top_, w, full] of cells) { const b0 = crownBase(top_), D = top_ - b0, lo = b0 + D * .3 * (1 - full), h = top_ - D * .22 * (1 - full), wide = 1.9 + full;
    for (let c = Math.floor(w * k + r()); c > 0; c--) { const px = x + (r() - .5) * wide, py = y + (r() - .5) * wide; if (Math.hypot(px, py) > R - .15) continue;
      const u = r(), z = lo + (h - lo) * (u < .5 ? .72 + .3 * r() : r() ** .8); out.set([px, py, Math.max(z, 2.2), r()], 4 * n++); } }
  return {data: out.subarray(0, 4 * n), n, k, top};
}

/* the bench: the steel three-seater of the city, 2.2 m long, along x, its back at +y */
export function benchMesh(kind) {
  const M = new Mesh(1500), Y = PAINT.bench, I = PAINT.iron, k = BENCH;
  if (kind === 'bar') { M.rod([-.75, 0, .82], [.75, 0, .82], .05, .05, Y, k, 8); M.rod([-.75, 0, .62], [.75, 0, .62], .035, .035, Y, k, 8); for (const x of [-.7, .7]) M.box(x - .04, x + .04, -.05, .05, 0, .84, I, k); return M; }
  for (const x of [-.735, 0, .735]) M.box(x - .345, x + .345, -.25, .25, .41, .46, Y, k);
  for (const x of [-1.1, -.367, .367, 1.1]) { M.box(x - .022, x + .022, -.25, .25, .38, .62, I, k); }
  for (const x of [-1.08, 1.08]) for (const y of [-.2, .2]) M.box(x - .035, x + .035, y - .035, y + .035, 0, .42, I, k);
  if (kind === 'back') for (const x of [-.735, 0, .735]) for (let j = 0; j < 3; j++) M.box(x - .345, x + .345, .25 + j * .03, .285 + j * .03, .52 + j * .13, .62 + j * .13, Y, k);
  if (kind === 'back') for (const x of [-1.1, 1.1]) M.box(x - .022, x + .022, .22, .36, .4, .92, I, k);
  return M;
}
/* someone sitting on it, facing -y, a little left of the middle */
export function sitterMesh() {
  const M = new Mesh(2500), k = BENCH, x = -.05, P = PAINT;
  M.ball(x, .06, .82, .2, .13, .3, P.coat, k); M.ball(x, .03, 1.24, .1, .115, .135, P.skin, k); M.ball(x, .06, 1.28, .11, .115, .12, P.hair, k);
  for (const s of [-1, 1]) { M.rod([x + s * .09, 0, .53], [x + s * .11, -.44, .53], .085, .07, P.legs, k, 8); M.rod([x + s * .11, -.44, .53], [x + s * .11, -.46, .08], .065, .05, P.legs, k, 8); M.box(x + s * .11 - .05, x + s * .11 + .05, -.62, -.4, 0, .09, P.iron, k);
    M.rod([x + s * .2, .05, 1.02], [x + s * .26, -.12, .72], .05, .045, P.coat, k, 6); M.rod([x + s * .26, -.12, .72], [x + s * .1, -.32, .64], .042, .035, P.coat, k, 6); }
  return M;
}
export {earcut};
