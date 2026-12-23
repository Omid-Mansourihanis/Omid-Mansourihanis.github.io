// Rays of one window over a small block, with the same rules as the notebook (window_core.py):
// about 2,000 directions of a Fibonacci sphere in the half-space in front of the wall, from 60 degrees below the
// horizon to straight up. Pure functions, no drawing. Coordinates in metres: x east, y north, z up.

export const SKY = 0, TREE = 1, LAWN = 2, BUILDING = 3, GROUND = 4;
export const CLASS_NAMES = ['sky', 'trees', 'lawn', 'buildings', 'paving and bare ground'];

/** Unit directions in the wall frame: x straight out, y to the right when looking out, z up. */
export function windowRays(nTarget = 2000, elMin = -60) {
  const frac = (1 - Math.sin(elMin * Math.PI / 180)) / 4;       // share of the sphere in front of the wall and above elMin
  const n = Math.round(nTarget / frac), golden = Math.PI * (3 - Math.sqrt(5)), zMin = Math.sin(elMin * Math.PI / 180);
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(Math.max(0, 1 - z * z)), th = golden * (i + 0.5);
    const x = r * Math.sin(th), y = r * Math.cos(th);
    if (x > 0 && z >= zMin) out.push(x, y, z);
  }
  return new Float64Array(out);
}

/** Wall-frame directions turned to a wall whose outward normal points to azimuth az (degrees clockwise from north). */
export function toWorld(rays, az) {
  const a = az * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), out = new Float64Array(rays.length);
  for (let i = 0; i < rays.length; i += 3) {
    out[i] = rays[i] * s + rays[i + 1] * c;
    out[i + 1] = rays[i] * c - rays[i + 1] * s;
    out[i + 2] = rays[i + 2];
  }
  return out;
}

/** Distance along a ray to a box {x0,x1,y0,y1,z0,z1}, or Infinity. */
function hitBox(ox, oy, oz, dx, dy, dz, b) {
  let lo = 0, hi = Infinity;
  for (const [o, d, a, c] of [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]]) {
    if (d === 0) { if (o < a || o > c) return Infinity; continue; }
    let t1 = (a - o) / d, t2 = (c - o) / d;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > lo) lo = t1;
    if (t2 < hi) hi = t2;
    if (lo > hi) return Infinity;
  }
  return lo;
}

/** Distance along a ray to a tree crown, an ellipsoid {x,y,z,r,h} with half height h, or Infinity. */
function hitCrown(ox, oy, oz, dx, dy, dz, c) {
  const ex = (ox - c.x) / c.r, ey = (oy - c.y) / c.r, ez = (oz - c.z) / c.h;
  const fx = dx / c.r, fy = dy / c.r, fz = dz / c.h;
  const A = fx * fx + fy * fy + fz * fz, B = ex * fx + ey * fy + ez * fz, C = ex * ex + ey * ey + ez * ez - 1;
  if (C <= 0) return 0;                                         // the window is inside the crown
  const D = B * B - A * C;
  if (D < 0) return Infinity;
  const t = (-B - Math.sqrt(D)) / A;
  return t > 0 ? t : Infinity;
}

/** First hit of every ray: {t, cls}. `from` (an earlier result for other objects) is kept where it is nearer. */
export function cast(origin, dirs, boxes, crowns, ground, from = null, far = 600) {
  const m = dirs.length / 3, t = new Float64Array(m), cls = new Uint8Array(m), [ox, oy, oz] = origin;
  for (let i = 0; i < m; i++) {
    const dx = dirs[3 * i], dy = dirs[3 * i + 1], dz = dirs[3 * i + 2];
    let best, k;
    if (from) { best = from.t[i]; k = from.cls[i]; } else if (dz < 0) { best = -oz / dz; k = GROUND; } else { best = Infinity; k = SKY; }
    for (const b of boxes) { const d = hitBox(ox, oy, oz, dx, dy, dz, b); if (d < best) { best = d; k = BUILDING; } }
    for (const c of crowns) { const d = hitCrown(ox, oy, oz, dx, dy, dz, c); if (d < best) { best = d; k = TREE; } }
    if (best > far) { best = Infinity; k = dz > 0 ? SKY : GROUND; }
    if ((k === GROUND || k === LAWN) && ground && best < Infinity) k = ground(ox + dx * best, oy + dy * best) ? LAWN : GROUND;
    t[i] = best; cls[i] = k;
  }
  return { t, cls };
}

/** Rays of 100 that reach nature (trees and lawns), sky, buildings and ground. */
export function shares(cls) {
  const n = new Array(5).fill(0);
  for (const k of cls) n[k]++;
  const p = n.map(v => 100 * v / cls.length);
  return { nature: p[TREE] + p[LAWN], trees: p[TREE], lawn: p[LAWN], sky: p[SKY], buildings: p[BUILDING], ground: p[GROUND] };
}
