// The numbers of the page: what each measure says about a window, how much it catches, and the made-up studies.
export const MEASURES = ['circle', 'street', 'building', 'side', 'window'];
export function tables(items, fit) {   // per building: values of the five measures for each of its windows (order: position, then floor)
  for (const b of items) {
    const n = b.px.length * b.fl, t = new Float32Array(n), side = new Float32Array(n), sum = [0, 0, 0, 0], cnt = [0, 0, 0, 0]; let s = 0;
    b.t.forEach((q, j) => q.forEach((v, f) => { t[j * b.fl + f] = v; s += v; sum[b.s[j]] += v; cnt[b.s[j]]++; }));
    b.sides = sum.map((v, i) => cnt[i] ? v / cnt[i] : NaN); b.cnt = cnt; b.s.forEach((k, j) => { for (let f = 0; f < b.fl; f++) side[j * b.fl + f] = b.sides[k]; });
    const same = v => new Float32Array(n).fill(v), mean = s / n; b.n = n; b.mean = mean; b.says = [same(fit.circle[0] * b.e + fit.circle[1]), same(fit.street[0] * b.n0 + fit.street[1]), same(mean), side, t]; b.lo = Math.min(...t); b.hi = Math.max(...t);
    b.off = b.says.map(z => z.reduce((a, v, i) => a + Math.abs(v - t[i]), 0) / n);
  }
}
export function pool(items, k) {   // all windows, with the difference between circles made k times larger
  const N = items.reduce((s, b) => s + b.n, 0), Z = [0, 1, 2, 3, 4].map(() => new Float32Array(N)), W = new Float64Array(N), at = new Int32Array(items.length), num = new Int32Array(items.length); let i = 0, m0 = 0;
  for (const b of items) m0 += b.says[0][0] / items.length;
  items.forEach((b, q) => { at[q] = i; num[q] = b.n; const add = (k - 1) * (b.says[0][0] - m0); for (let j = 0; j < b.n; j++, i++) { for (let m = 0; m < 5; m++) Z[m][i] = b.says[m][j] + add; W[i] = 1 / b.n / items.length; } });
  const mean = Z.map(z => { let s = 0; for (let j = 0; j < N; j++) s += W[j] * z[j]; return s; }), x = Z[4]; let vx = 0; const v = [0, 0, 0, 0, 0], c = [0, 0, 0, 0, 0];
  for (let j = 0; j < N; j++) { const dx = x[j] - mean[4]; vx += W[j] * dx * dx; for (let m = 0; m < 5; m++) { const d = Z[m][j] - mean[m]; v[m] += W[j] * d * d; c[m] += W[j] * d * dx; } }
  return {Z, at, num, mean, sd: Math.sqrt(vx), share: v.map((q, m) => c[m] * c[m] / (q * vx))};
}
export const needed = (share, r) => Math.ceil(((1.959964 + .841621) / Math.atanh(r * Math.sqrt(share))) ** 2 + 3);
export function studies(P, n, r, seed) {   // 100 studies of n people: which of them find the link with each measure?
  let a = seed >>> 0; const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const {Z, at, num, mean, sd} = P, B = at.length, noise = Math.sqrt(1 - r * r), found = [0, 1, 2, 3, 4].map(() => new Uint8Array(100)); let spare = 0, has = false;
  const gauss = () => { if (has) { has = false; return spare; } let u, v, s; do { u = rnd() * 2 - 1; v = rnd() * 2 - 1; s = u * u + v * v; } while (s >= 1 || !s); const m = Math.sqrt(-2 * Math.log(s) / s); spare = v * m; has = true; return u * m; };
  const sz = new Float64Array(5), zz = new Float64Array(5), zy = new Float64Array(5);
  for (let q = 0; q < 100; q++) {
    sz.fill(0); zz.fill(0); zy.fill(0); let sy = 0, yy = 0;
    for (let i = 0; i < n; i++) { const b = rnd() * B | 0, j = at[b] + (rnd() * num[b] | 0), y = r * (Z[4][j] - mean[4]) / sd + noise * gauss(); sy += y; yy += y * y; for (let m = 0; m < 5; m++) { const z = Z[m][j] - mean[m]; sz[m] += z; zz[m] += z * z; zy[m] += z * y; } }
    for (let m = 0; m < 5; m++) { const c = zy[m] - sz[m] * sy / n, v = (zz[m] - sz[m] * sz[m] / n) * (yy - sy * sy / n), k = c / Math.sqrt(v); found[m][q] = k * Math.sqrt((n - 2) / (1 - k * k)) > 1.959964 ? 1 : 0; }
  }
  return found;
}
