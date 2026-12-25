// Who would see a building from a window. The counting of the notebook, for one site, in plain JavaScript.
// Units are metres; x east, y north, from the middle of the lot; heights are above the lowest ground of the site.
export const FT = .3048, FLOOR = 27 * FT, SEES = 1, SETBACK = 10;
const DEG2 = (180 / Math.PI) ** 2, SOLID = -1e9;

export const ringOf = a => { const r = []; for (let i = 0; i < a.length; i += 2) r.push([a[i] / 10, a[i + 1] / 10]); return r; };
export const area = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
export const edge = (r, x, y) => { let m = 1e18; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, (a[0] + t * dx - x) ** 2 + (a[1] + t * dy - y) ** 2); } return Math.sqrt(m); };
export const corners = b => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => { const c = Math.cos(b.a), n = Math.sin(b.a), u = s * b.w / 2, v = t * b.d / 2; return [b.x + u * c - v * n, b.y + u * n + v * c]; });

export function makeSite(js, raw) {
  const [gx0, gy1, res, W, H] = js.grid, N = W * H, up = raw.subarray(0, N), low = raw.subarray(N, 2 * N), kind = raw.subarray(2 * N, 3 * N), [gs, gw, gh, dm] = js.ground, lot = ringOf(js.lot);
  // ground height between the points of the 20 m grid; point (0, 0) is the middle of the first 2 m cell
  const ground = (x, y) => { const u = Math.max(0, Math.min(gw - 1.001, (x - gx0 - res / 2) / gs)), v = Math.max(0, Math.min(gh - 1.001, (gy1 - res / 2 - y) / gs)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * gw + i; return ((dm[k] * (1 - a) + dm[k + 1] * a) * (1 - b) + (dm[k + gw] * (1 - a) + dm[k + gw + 1] * a) * b) / 10; };
  const gz = new Float32Array(N), top0 = new Float32Array(N), base0 = new Float32Array(N), kind0 = new Uint8Array(kind);
  // the stored heights were cut to half metres (crown bases to quarters), so the middle of the step is added back
  for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) { const z = gz[i] = ground(gx0 + (c + .5) * res, gy1 - (r + .5) * res); top0[i] = z + (up[i] ? up[i] / 2 + .25 : 0); base0[i] = kind[i] === 2 && low[i] ? z + low[i] / 4 + .125 : SOLID; }
  const B = 16, bw = Math.ceil(W / B), bh = Math.ceil(H / B), blk0 = new Float32Array(bw * bh).fill(-1e9);
  for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) { const k = (r / B | 0) * bw + (c / B | 0); if (top0[i] > blk0[k]) blk0[k] = top0[i]; }
  // cells of the lot, with their distance to its edge
  const bx = lot.map(p => p[0]), by = lot.map(p => p[1]), cells = [];
  for (let r = Math.max(0, Math.floor((gy1 - Math.max(...by)) / res)), r1 = Math.min(H - 1, Math.ceil((gy1 - Math.min(...by)) / res)); r <= r1; r++) for (let c = Math.max(0, Math.floor((Math.min(...bx) - gx0) / res)), c1 = Math.min(W - 1, Math.ceil((Math.max(...bx) - gx0) / res)); c <= c1; c++) { const x = gx0 + (c + .5) * res, y = gy1 - (r + .5) * res; if (inside(lot, x, y)) cells.push([r * W + c, x, y, edge(lot, x, y)]); }

  // windows: every 4 m along the walls of every home, 1.5 m above each floor, half a metre out
  const homes = js.homes.map(h => { const ring = ringOf(h[0]); return {ring, h: h[1] / 10, f: h[2], ft: h[3], n: h[4], house: !!h[5], s: h[6], q: h[7], cx: ring.reduce((s, p) => s + p[0], 0) / ring.length, cy: ring.reduce((s, p) => s + p[1], 0) / ring.length}; });
  const near = new Map(), key = (x, y) => (Math.floor(x / 60) + 500) * 1000 + Math.floor(y / 60) + 500;
  homes.forEach((h, i) => { const xs = h.ring.map(p => p[0]), ys = h.ring.map(p => p[1]); for (let x = Math.floor(Math.min(...xs) / 60); x <= Math.floor(Math.max(...xs) / 60); x++) for (let y = Math.floor(Math.min(...ys) / 60); y <= Math.floor(Math.max(...ys) / 60); y++) { const k = (x + 500) * 1000 + y + 500; if (!near.has(k)) near.set(k, []); near.get(k).push(i); } });
  homes.forEach((h, id) => {
    const r = area(h.ring) < 0 ? [...h.ring].reverse() : h.ring, w = [];
    r.forEach((a, i) => { const b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1) return; const nx = dy / L, ny = -dx / L, n = Math.max(1, Math.floor(L / 4 + .5)); for (let k = 0; k < n; k++) { const s = (k + .5) / n, x = a[0] + s * dx + .5 * nx, y = a[1] + s * dy + .5 * ny; if ((near.get(key(x, y)) || []).some(j => j !== id && inside(homes[j].ring, x, y))) continue; w.push([x, y, nx, ny, ground(x, y) + 1.5]); } });
    h.w = w; h.nw = w.length * h.f;
  });
  const order = homes.map((h, i) => i).sort((a, b) => homes[a].ft - homes[b].ft);

  const T = new Float32Array(N), G = new Float32Array(N), blk = new Float32Array(bw * bh); let gmax = 0, walls = null;
  // the same surface without any tree or tall shrub, made when it is first asked for
  let bareS = null; const bareTrees = () => { if (bareS) return bareS; const t = new Float32Array(top0), g = new Float32Array(base0), k = new Float32Array(bw * bh).fill(-1e9); for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) { if (kind0[i] === 2) { t[i] = gz[i]; g[i] = SOLID; } else if (kind0[i] === 6) t[i] = gz[i] + low[i] / 4; const q = (r / B | 0) * bw + (c / B | 0); if (t[i] > k[q]) k[q] = t[i]; } return bareS = [t, g, k]; };
  /** Puts the building b = {x, y, w, d, a, h} and a row of trees of height row (0: none) on the lot; bare: no other trees. */
  function build(b, row, bare) {
    const base = bare ? bareTrees() : [top0, base0, blk0]; T.set(base[0]); G.set(base[1]); blk.set(base[2]); const c = Math.cos(b.a), n = Math.sin(b.a), fp = [], strip = [];
    for (const [i, x, y, e] of cells) { const u = (x - b.x) * c + (y - b.y) * n, v = -(x - b.x) * n + (y - b.y) * c, dx = Math.max(Math.abs(u) - b.w / 2, 0), dy = Math.max(Math.abs(v) - b.d / 2, 0); if (!dx && !dy) fp.push(i); else if (row && e >= 1 && e <= 7 && Math.hypot(dx, dy) >= 4) strip.push(i); if (kind0[i] !== 1 && kind0[i] !== 4) { T[i] = gz[i]; G[i] = SOLID; } }
    for (const i of strip) { T[i] = gz[i] + row; G[i] = gz[i] + Math.min(1.5, row / 2); }
    const zs = fp.map(i => gz[i]).sort((p, q) => p - q), z = zs.length ? zs[zs.length >> 1] : ground(b.x, b.y); for (const i of fp) { T[i] = z + b.h; G[i] = SOLID; }
    const seen = new Set(cells.map(q => ((q[0] / W | 0) / B | 0) * bw + ((q[0] % W) / B | 0))); for (const k of seen) { let m = -1e9; const r0 = (k / bw | 0) * B, c0 = (k % bw) * B; for (let r = r0; r < Math.min(H, r0 + B); r++) for (let q = c0; q < Math.min(W, c0 + B); q++) if (T[r * W + q] > m) m = T[r * W + q]; blk[k] = m; }
    gmax = 0; for (const v of blk) if (v > gmax) gmax = v;
    const R = corners(b), P = [], tall = Math.max(4, Math.ceil(b.h / 4)); R.forEach((p, i) => { const q = R[(i + 1) % 4], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), m = Math.max(1, Math.round(L / 12)); for (let k = 0; k < m; k++) for (let t = 0; t < tall; t++) P.push(p[0] + dx * (k + .5) / m, p[1] + dy * (k + .5) / m, z + (t + .5) / tall * b.h, dy / L, -dx / L, L / m * b.h / tall); });
    walls = new Float64Array(P); return z;
  }
  // does a line reach its end? dx, dy, dz: unit direction, nx, ny: the way the window faces
  function clear(x, y, z, dx, dy, dz, nx, ny, tmax) {
    let t = .25; const span = B * res;
    while (t <= tmax) {
      const xx = x + dx * t, yy = y + dy * t, zz = z + dz * t, cf = (xx - gx0) / res, rf = (gy1 - yy) / res; if (cf < 0 || rf < 0 || cf >= W || rf >= H) return true; const c = cf | 0, r = rf | 0; if (dz > 0 && zz > gmax) return true;
      const bc = c >> 4, br = r >> 4, bm = blk[br * bw + bc];
      if (zz > bm) { const X = gx0 + bc * span, Y = gy1 - br * span, tx = dx > 1e-12 ? (X + span - xx) / dx : dx < -1e-12 ? (X - xx) / dx : 1e30, ty = dy > 1e-12 ? (Y - yy) / dy : dy < -1e-12 ? (Y - span - yy) / dy : 1e30, te = Math.max(0, Math.min(tx, ty)); if ((dz < 0 ? zz + dz * te : zz) > bm) { t += te + 1e-3; continue; } }
      const i = r * W + c;
      if (zz <= T[i] && (zz >= G[i] || zz <= gz[i])) { if ((t < 4 || kind0[i] === 3 || kind0[i] === 6) && (gx0 + (c + .5) * res - x) * nx + (gy1 - (r + .5) * res - y) * ny + .5 < 2) { t += 1; continue; } return false; }
      t += 1;
    }
    return true;
  }
  /** Square degrees of the building in view from one window, and the direction of the middle of what is seen. */
  function look(x, y, z, nx, ny, need = 0) {
    let om = 0, sx = 0, sy = 0, sz = 0, open = 0; const n = walls.length;
    for (let j = 0; j < n; j += 6) { const vx = walls[j] - x, vy = walls[j + 1] - y, vz = walls[j + 2] - z, f = vx * nx + vy * ny; if (f <= 0) continue; const c = -(vx * walls[j + 3] + vy * walls[j + 4]); if (c <= 0) continue; const d2 = vx * vx + vy * vy + vz * vz, d = Math.sqrt(d2), a = walls[j + 5], o = c / d * a / (d2 + a / 6.2832) * DEG2; open += o; if (d <= 3.5 || clear(x, y, z, vx / d, vy / d, vz / d, nx, ny, d - 3)) { om += o; sx += vx * o; sy += vy * o; sz += vz * o; if (need && om >= need) return om; } }
    return need ? (open < need ? 0 : om) : {om, open, dir: om ? [sx / om, sy / om, sz / om] : null};
  }
  /** Share of the people of home i who would see it. */
  function share(i) {
    const h = homes[i]; let k = 0;
    for (let f = h.f - 1; f >= 0; f--) for (const [x, y, nx, ny, z] of h.w) if ((walls[0] - x) * nx + (walls[1] - y) * ny > -400 && look(x, y, z + 3 * f, nx, ny, SEES) >= SEES) { if (h.house) return 1; k++; }
    return h.nw ? k / h.nw : 0;
  }
  /** The window of home i with the largest view of the building; if none sees it, the highest one that faces it. */
  function best(i) {
    const h = homes[i]; let b = null, bo = null; for (let f = h.f - 1; f >= 0; f--) for (const [x, y, nx, ny, z] of h.w) { const q = look(x, y, z + 3 * f, nx, ny); const v = {x, y, z: z + 3 * f, nx, ny, f: f + 1, om: q.om, dir: q.dir}; if (!b || q.om > b.om) b = v; if (!bo || q.open > bo.open) bo = {...v, open: q.open}; }
    return b && b.om > 0 ? b : bo;
  }
  /** The walls that face a window, in small pieces: four corners, whether the piece shows, and the way it faces. */
  function pieces(w, b, z) {
    const O = [], tall = Math.max(4, Math.ceil(b.h / 4)), hh = b.h / tall / 4;
    for (let j = 0; j < walls.length; j += 6) { const [X, Y, Z, mx, my, a] = walls.subarray(j, j + 6), hw = a / (b.h / tall) / 6; if ((X - w.x) * mx + (Y - w.y) * my >= 0) continue; for (const s of [-2, 0, 2]) for (const t of [-1, 1]) { const px = X - my * hw * s, py = Y + mx * hw * s, pz = Z + hh * t, vx = px - w.x, vy = py - w.y, vz = pz - w.z, d = Math.hypot(vx, vy, vz); if (vx * w.nx + vy * w.ny <= 0) continue; O.push({q: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([g, k]) => [px - my * hw * g, py + mx * hw * g, pz + hh * k]), n: [mx, my], seen: d <= 3.5 || clear(w.x, w.y, w.z, vx / d, vy / d, vz / d, w.nx, w.ny, d - 3)}); } }
    return O;
  }
  const solid = [...homes, ...js.others.filter(o => !o[1]).map(([h, , r]) => { const ring = ringOf(r); return {ring, h: h / 10, cx: ring.reduce((a, p) => a + p[0], 0) / ring.length, cy: ring.reduce((a, p) => a + p[1], 0) / ring.length}; })];
  /** True if a house, as it is drawn, stands between a window and the middle of what it sees. The scan is finer than the drawing, and blind where houses nearly touch. */
  function crosses(w) {
    if (!w.dir) return false; const l = Math.hypot(w.dir[0], w.dir[1]), dx = w.dir[0] / l, dy = w.dir[1] / l, dz = w.dir[2] / l;
    return solid.some(h => { const vx = h.cx - w.x, vy = h.cy - w.y; if (vx * vx + vy * vy > 160000) return false; const top = ground(h.cx, h.cy) + h.h - .5, r = h.ring; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], ex = b[0] - a[0], ey = b[1] - a[1], det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue; const px = a[0] - w.x, py = a[1] - w.y, t = (px * ey - py * ex) / det, u = (px * dy - py * dx) / det; if (t > .6 && u >= 0 && u <= 1 && top > w.z + dz * t) return true; } return false; });
  }
  // a rectangle fits if it keeps 10 m to the edge of the lot all around
  function fits(b) { const R = corners(b); for (let i = 0; i < 4; i++) { const p = R[i], q = R[(i + 1) % 4], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8); for (let k = 0; k < n; k++) { const x = p[0] + (q[0] - p[0]) * k / n, y = p[1] + (q[1] - p[1]) * k / n; if (!inside(lot, x, y) || edge(lot, x, y) < SETBACK - .3) return false; } } return true; }
  /** The same floor area on fl floors: keeps the place if it can, else the nearest one that fits, else another shape. */
  function reshape(b, fl) {
    const A = js.sqft * FT * FT / fl, a0 = Math.max(1, b.w / b.d), X = [Math.min(...bx), Math.max(...bx)], Y = [Math.min(...by), Math.max(...by)];
    for (const as of [a0, 1.6, 1.25, 1, 2, 2.6, 3.4]) for (const turn of [0, Math.PI / 2]) { const q = {...b, w: Math.sqrt(A * as), d: Math.sqrt(A / as), a: b.a + turn, h: fl * FLOOR}; if (fits(q)) return q; let m = null, md = 1e18; for (let x = X[0]; x <= X[1]; x += 6) for (let y = Y[0]; y <= Y[1]; y += 6) { const d = (x - b.x) ** 2 + (y - b.y) ** 2; if (d < md && inside(lot, x, y)) { const p = {...q, x, y}; if (fits(p)) { m = p; md = d; } } } if (m) return m; }
    return null;
  }
  return {js, lot, homes, order, ground, build, look, share, best, pieces, crosses, fits, reshape, up, low, kind, clear, W, H, res, gx0, gy1, block: {x: js.block[0], y: js.block[1], w: js.block[2], d: js.block[3], a: js.block[4], h: js.height}, far: {x: js.far[0], y: js.far[1], w: js.far[2], d: js.far[3], a: js.far[4], h: js.height}};
}
