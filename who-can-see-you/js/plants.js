// Single plants on a surface of 2 m cells: which cells belong to which tree or hedge, and the plants that give a walk the most windows back.
// The same steps as in plants_core.py of the study.
import { KIND, KEEP } from './sight.js';
const NONE = -1e5, HEDGE_CELLS = 7;

function smooth(h, W, H) {                             // Gaussian of one cell, cut at three cells
  const k = [-3, -2, -1, 0, 1, 2, 3].map(i => Math.exp(-.5 * i * i)), t = k.reduce((a, b) => a + b), a = new Float64Array(W * H), b = new Float64Array(W * H);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { let v = 0; for (let i = -3; i < 4; i++) if (c + i >= 0 && c + i < W) v += k[i + 3] / t * h[r * W + c + i]; a[r * W + c] = v; }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { let v = 0; for (let i = -3; i < 4; i++) if (r + i >= 0 && r + i < H) v += k[i + 3] / t * a[(r + i) * W + c]; b[r * W + c] = v; }
  return b;
}

class Heap {                                           // highest first, then the one that came first
  constructor() { this.k = []; this.a = []; this.i = []; this.clock = 0; }
  before(x, y) { return this.k[x] > this.k[y] || (this.k[x] === this.k[y] && this.a[x] < this.a[y]); }
  swap(x, y) { for (const q of [this.k, this.a, this.i]) [q[x], q[y]] = [q[y], q[x]]; }
  push(key, cell) { let i = this.k.length; this.k.push(key); this.a.push(this.clock++); this.i.push(cell); while (i) { const p = (i - 1) >> 1; if (!this.before(i, p)) break; this.swap(i, p); i = p; } }
  pop() { const top = this.i[0], n = this.k.length - 1; this.swap(0, n); this.k.pop(); this.a.pop(); this.i.pop(); let i = 0; for (;;) { let q = 2 * i + 1; if (q >= n) break; if (q + 1 < n && this.before(q + 1, q)) q++; if (!this.before(q, i)) break; this.swap(q, i); i = q; } return top; }
}

export function trees(top, crown, W, H, lowest = 2.5) { // number of the tree each crown cell belongs to
  const h = Float64Array.from(top, (v, i) => crown[i] ? v : 0), s = smooth(h, W, H), peaks = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const q = r * W + c, v = s[q]; if (!crown[q] || v < lowest) continue; let high = true;
    for (let i = -2; i < 3 && high; i++) for (let j = -2; j < 3; j++) { const a = r + i, b = c + j; if ((i || j) && a >= 0 && a < H && b >= 0 && b < W) { const u = s[a * W + b]; if (u > v || (u === v && (i < 0 || (i === 0 && j < 0)))) { high = false; break; } } }
    if (high) peaks.push(q);
  }
  peaks.sort((a, b) => s[b] - s[a] || a - b); const lab = new Uint16Array(W * H), taken = new Uint8Array(W * H), heap = new Heap(); let n = 0;
  for (const q of peaks) {
    if (taken[q]) continue; const r = q / W | 0, c = q % W, R2 = ((1.6 + .13 * s[q]) / 2) ** 2 * 1.15, d = Math.floor(Math.sqrt(R2)) + 1;
    for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) if (i * i + j * j < R2 && r + i >= 0 && r + i < H && c + j >= 0 && c + j < W) taken[(r + i) * W + c + j] = 1;
    lab[q] = ++n; heap.push(s[q], q);
  }
  while (heap.k.length) { const q = heap.pop(), r = q / W | 0, c = q % W; for (const [a, b] of [[r - 1, c], [r, c - 1], [r, c + 1], [r + 1, c]]) { const p = a * W + b; if (a >= 0 && a < H && b >= 0 && b < W && crown[p] && !lab[p]) { lab[p] = lab[q]; heap.push(s[p], p); } } }
  return [lab, n];
}

export function hedges(mask, W, H, first) {            // pieces of hedge of up to seven cells
  const lab = new Uint16Array(W * H), count = [0]; let k = first;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (!mask[r * W + c] || lab[r * W + c]) continue; k++; const q = [[r, c]]; lab[r * W + c] = k; let i = 0;
    while (i < q.length && q.length < HEDGE_CELLS) { const [a, b] = q[i++]; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const x = a + u, y = b + v; if (q.length < HEDGE_CELLS && x >= 0 && x < H && y >= 0 && y < W && mask[x * W + y] && !lab[x * W + y]) { lab[x * W + y] = k; q.push([x, y]); } } }
    if (q.length < 3) {
      let best = 0, small = HEDGE_CELLS * 4;
      for (const [a, b] of q) for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const x = a + u, y = b + v; if (x < 0 || x >= H || y < 0 || y >= W) continue; const l = lab[x * W + y]; if (l && l !== k && count[l - first] < small) { best = l; small = count[l - first]; } }
      if (best) { for (const [a, b] of q) lab[a * W + b] = best; count[best - first] += q.length; k--; continue; }
    }
    count.push(q.length);
  }
  return [lab, k];
}

// Every closed line of a walk with the plants on it: metres of crown and of hedge, and what goes away when one of these plants is changed.
export function ways(S, spots) {
  const L = [], a = S.win, n = S.n, half = S.half, { top, base, cls } = S.now0, gnd = S.gnd; let open = 0;
  for (const [x, y, z] of spots) for (const w of S.near) {
    const dx = x - a.x[w], dy = y - a.y[w], flat = Math.hypot(dx, dy); if (flat > S.page.far || dx * a.nx[w] + dy * a.ny[w] < S.cosFar * flat) continue;
    const v = S.line(w, x, y, z, S.now0); if (v === 2) open++; if (v !== 1) continue;
    const dz = z - a.z[w], d = Math.sqrt(dx * dx + dy * dy + dz * dz), m = Math.max(2, Math.ceil(d / .5)), ds = d / m, on = new Map(); let crown = 0, hedge = 0;
    for (let k = 1; k < m; k++) {
      const f = k / m, t = f * d; if (d - t < 1.5) break; const px = a.x[w] + dx * f, py = a.y[w] + dy * f, i = Math.floor((half - py) / 2) * n + Math.floor((px + half) / 2), h = a.z[w] + dz * f - gnd[i], q = cls[i];
      if (h > top[i] || (q !== KIND.CROWN && q !== KIND.HEDGE && q !== KIND.LAWN && q !== KIND.ROOFCROWN)) continue;
      if (t < 4 && (-half + ((i % n) + .5) * 2 - a.x[w]) * a.nx[w] + (half - ((i / n | 0) + .5) * 2 - a.y[w]) * a.ny[w] + .5 < 2) continue;
      const has = base[i] > NONE; if (q !== KIND.ROOFCROWN && has && h < base[i]) continue; if (has) crown += ds; else hedge += ds;
      const id = S.tree[i]; if (!id || q === KIND.ROOFCROWN || top[i] <= KEEP) continue; const u = S.raised(id); let c2 = 0, h2 = 0;
      if (top[i] <= u) { if (h <= KEEP) h2 = ds; } else if (h >= u) { if (has) c2 = ds; else h2 = ds; }
      let o = on.get(id); if (!o) on.set(id, o = [0, 0]); o[0] += (has ? ds : 0) - c2; o[1] += (has ? 0 : ds) - h2;
    }
    L.push({ w, crown, hedge, on });
  }
  return { L, open };
}

// The plants that open the most closed lines, picked one after the other; a better set may exist.
export function bestPlants({ L }, see, count = 5) {
  const of = new Map(); L.forEach((l, i) => { for (const id of l.on.keys()) { if (!of.has(id)) of.set(id, []); of.get(id).push(i); } });
  const left = L.map(l => [l.crown, l.hedge]), done = new Uint8Array(L.length), ids = [...of.keys()].sort((a, b) => a - b), out = []; let total = 0;
  const after = (i, id) => { const o = L[i].on.get(id); return [left[i][0] - o[0], left[i][1] - o[1]]; }, clear = ([c, h]) => c <= see[0] + 1e-6 && h <= see[1] + 1e-6;
  while (out.length < Math.min(count, ids.length)) {
    let best = -1, gain = -1, more = -1;
    for (const id of ids) { if (out.includes(id)) continue; let g = 0, a = 0; for (const i of of.get(id)) { if (done[i]) continue; if (clear(after(i, id))) g++; else { const o = L[i].on.get(id); a += o[0] / Math.max(see[0], 1) + o[1] / Math.max(see[1], 1); } } if (g > gain || (g === gain && a > more)) { best = id; gain = g; more = a; } }
    for (const i of of.get(best)) { left[i] = after(i, best); if (!done[i] && clear(left[i])) { done[i] = 1; total++; } } out.push(best);
  }
  return { picks: out, opened: total };
}
