import {ramp, css, CLASSES} from './scene.js?v=2026-12-23';
const INK = '#16264d', RED = '#b3202f', LEAF = '#16683e';
export const pct = x => { const v = x * 100; return v >= 9.95 ? String(Math.round(v + 1e-9)) : (Math.round(v * 10 + 1e-7) / 10).toFixed(1); };
export const num = x => Math.round(x).toLocaleString('en-US');
export function crisp(c, h) { const k = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth; if (h) c.style.height = h + 'px'; const H = h || c.clientHeight; c.width = Math.round(w * k); c.height = Math.round(H * k); const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, H); return [g, w, H]; }

// ---- five rows of 100 panes
export function shareChart(box, S) {
  const rows = [['Streets within 500 m', S.street500], ['The nearest street', S.near_street], ['The building', S.building], ['The side of the building', S.side], ['The window itself', [1, 1, 1]]];
  const draw = () => {
    const w = box.clientWidth, c = 50, g = 2, s = (w - (c - 1) * g) / c, rh = 30 + 2 * s + g + 22; let o = '';
    rows.forEach(([n, [v, lo, hi]], r) => {
      const y = r * rh, X = q => q * w; o += `<text x="0" y="${y + 17}" class="n">${n}</text><text x="${w}" y="${y + 19}" text-anchor="end" class="v">${pct(v)}%</text>`;
      for (let i = 0; i < 100; i++) { const q = Math.floor(i / 2), k = i % 2, x = q * (s + g), Y = y + 28 + k * (s + g), f = Math.max(0, Math.min(1, v * 100 - i)); o += `<rect x="${x.toFixed(2)}" y="${Y.toFixed(2)}" width="${s.toFixed(2)}" height="${s.toFixed(2)}" class="p"/>`; if (f > 0) o += `<rect x="${x.toFixed(2)}" y="${(Y + s * (1 - f)).toFixed(2)}" width="${s.toFixed(2)}" height="${(s * f).toFixed(2)}" class="f"/>`; }
      if (r < 4) { const Y = y + 28 + 2 * s + g + 9; o += `<path d="M${X(lo)} ${Y}H${X(hi)}M${X(lo)} ${Y - 4}v8M${X(hi)} ${Y - 4}v8" class="ci"/><text x="${X(hi) + 8}" y="${Y + 5}" class="q">${pct(lo)} to ${pct(hi)}</text>`; }
    });
    box.innerHTML = `<svg viewBox="0 0 ${w} ${rows.length * rh - 18}" height="${rows.length * rh - 18}" role="img" aria-label="${rows.map(([n, v]) => `${n}: ${pct(v[0])}%`).join('. ')}"><style>.n{font:600 17px "Hanken Grotesk",sans-serif;fill:${INK}}.v{font:700 25px Rokkitt,serif;fill:${INK}}.q{font:500 13.5px "Hanken Grotesk",sans-serif;fill:#3e4f76}.p{fill:#dbe6f0}.f{fill:${LEAF}}.ci{stroke:${INK};stroke-width:1.75;fill:none}</style>${o}</svg>`;
  };
  new ResizeObserver(draw).observe(box);
}

// ---- all windows of the building, side by side
export const WIND = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const faces = a => WIND[Math.round(((a % 360) + 360) % 360 / 45) % 8];
export function sheetPlan(b) {   // sides in clockwise order; inside a side, positions from left to right as seen from outside
  const sides = [0, 1, 2, 3].map(k => { const js = b.s.map((s, j) => s === k ? j : -1).filter(j => j >= 0); if (!js.length) return null; let x = 0, y = 0; js.forEach(j => { x += Math.sin(b.az[j] * Math.PI / 180); y += Math.cos(b.az[j] * Math.PI / 180); }); const a = Math.atan2(x, y) * 180 / Math.PI, r = [-Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]; js.sort((p, q) => (b.px[p] - b.px[q]) * r[0] + (b.py[p] - b.py[q]) * r[1]); return {k, js, a: (a + 360) % 360, n: [Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)]}; }).filter(Boolean);
  return sides.sort((p, q) => (p.a + 22.5) % 360 - (q.a + 22.5) % 360);
}
export function sheet(canvas, b, vals, sel, hov, step, wide) {
  const plan = b.plan ??= sheetPlan(b), gap = wide ? 22 : 14, W = canvas.clientWidth, cols = plan.reduce((s, p) => s + p.js.length, 0), pad = 5;
  const rowsOf = cols * (wide ? 3 : 7) + gap * 5 < W ? [plan] : [plan.slice(0, 2), plan.slice(2)], most = Math.max(...rowsOf.map(r => r.reduce((s, p) => s + p.js.length, 0))), g0 = Math.max(...rowsOf.map(r => r.length)) - 1;
  const s = Math.max(.5, Math.min(wide ? 27 : 24, (W - g0 * gap - 2 * pad * (g0 + 1)) / most, (wide ? 104 / rowsOf.length : 150) / b.fl)), rh = b.fl * s + 2 * pad + 24, [g] = crisp(canvas, Math.ceil(rh * rowsOf.length)), spots = [];
  rowsOf.forEach((row, R) => { let x = 0; for (const p of row) {
    const w = p.js.length * s + 2 * pad, y = R * rh + 22, h = b.fl * s + 2 * pad; g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.fillStyle = '#c5dbee'; const n = Math.max(2, Math.round(w / 7)), m = Math.max(2, Math.round(h / 7)); for (let i = 0; i <= n; i++) for (const Y of [y, y + h]) { g.beginPath(); g.arc(x + i / n * w, Y, 1.7, 0, 7); g.fill(); } for (let i = 1; i < m; i++) for (const X of [x, x + w]) { g.beginPath(); g.arc(X, y + i / m * h, 1.7, 0, 7); g.fill(); }
    p.js.forEach((j, i) => { for (let f = 0; f < b.fl; f++) { const id = j * b.fl + f, X = x + pad + i * s, Y = y + pad + (b.fl - 1 - f) * s, q = s > 7 ? 1 : s > 3 ? .5 : 0; g.fillStyle = css(ramp(vals[id] / 100)); g.fillRect(X + q, Y + q, s - 2 * q, s - 2 * q); spots.push([X, Y, s, id]); } });
    g.fillStyle = INK; g.font = '600 14px "Hanken Grotesk",sans-serif'; g.textAlign = 'left'; const t = faces(p.a), T = t[0].toUpperCase() + t.slice(1), full = step >= 3 ? `${T}, ${Math.round(b.sides[p.k])}` : T; const fits = q => g.measureText(q).width <= w + gap - 6; g.fillText(fits(full) ? full : fits(T) ? T : t.replace(/north/, 'N').replace(/south/, 'S').replace(/east/, 'E').replace(/west/, 'W'), x, y - 7); x += w + gap;
  } });
  for (const [id, c] of [[hov, INK], [sel, RED]]) { const q = spots.find(v => v[3] === id); if (q) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(q[0], q[1], q[2], q[2]); g.strokeStyle = c; g.lineWidth = 2.5; g.strokeRect(q[0], q[1], q[2], q[2]); } }
  return (mx, my) => { const q = spots.find(v => mx >= v[0] && mx < v[0] + v[2] && my >= v[1] && my < v[1] + v[2]); return q ? q[3] : -1; };
}

// ---- the picture on the stamp: every line of sight takes the same area
let near = null;
export function picture(canvas, V, codes) {
  const w = canvas.width, h = canvas.height, g = canvas.getContext('2d'), y0 = Math.sin(-Math.PI / 3), n = V.h.length;
  if (!near) { const X = V.h.map(a => (a + 90) / 180 * w), Y = V.el.map(e => (1 - (Math.sin(e * Math.PI / 180) - y0) / (1 - y0)) * h), c = 16, nx = Math.ceil(w / c), ny = Math.ceil(h / c), grid = Array.from({length: nx * ny}, () => []); X.forEach((x, i) => grid[Math.min(ny - 1, Y[i] / c | 0) * nx + Math.min(nx - 1, x / c | 0)].push(i)); near = new Uint16Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let b = 1e9, k = 0; const gx = x / c | 0, gy = y / c | 0; for (let q = Math.max(0, gy - 1); q <= Math.min(ny - 1, gy + 1); q++) for (let p = Math.max(0, gx - 1); p <= Math.min(nx - 1, gx + 1); p++) for (const i of grid[q * nx + p]) { const d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < b) { b = d; k = i; } } near[y * w + x] = k; } }
  const im = g.createImageData(w, h), d = im.data; for (let i = 0; i < w * h; i++) { const k = near[i], c = CLASSES[codes[k]], j = ((k * 2654435761) >>> 0) / 4294967296 * 7 - 3.5; d[4 * i] = c[0] + j; d[4 * i + 1] = c[1] + j; d[4 * i + 2] = c[2] + j; d[4 * i + 3] = 255; } g.putImageData(im, 0, 0);
}
export function tally(canvas, v) { const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height; g.fillStyle = '#d6e4f1'; g.fillRect(0, 0, w, h); const c = 20, r = 5, s = Math.min((w - 40) / c, (h - 40) / r), x0 = (w - c * s) / 2, y0 = (h - r * s) / 2; for (let i = 0; i < 100; i++) { const x = x0 + (i / r | 0) * s, y = y0 + (i % r) * s; g.fillStyle = i < Math.round(v) ? LEAF : '#fff'; g.fillRect(x + 2, y + 2, s - 4, s - 4); } }

// ---- 667 buildings
export function allChart(canvas, items, fit, open) {
  let cur = null, hov = null, X, Y, box; const sorted = [...items];
  const draw = () => {
    const [g, w, h] = crisp(canvas), L = 34, R = 8, T = 26, B = 40; X = e => L + (e - .12) / (.415 - .12) * (w - L - R); Y = v => T + (100 - v) / 100 * (h - T - B); box = [L, R, T, B, w, h];
    g.font = '500 14px "Hanken Grotesk",sans-serif'; g.fillStyle = '#3e4f76'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.strokeStyle = '#a9c4dd'; g.lineWidth = 1; for (const v of [0, 25, 50, 75, 100]) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(w - R, Y(v)); g.stroke(); g.fillText(v, L - 7, Y(v)); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; for (const e of w > 620 ? [.15, .2, .25, .3, .35, .4] : [.2, .3, .4]) g.fillText(Math.round(e * 100), X(e), h - B + 19); g.textAlign = 'left'; g.fillText('Lines of sight out of 100 that end on a tree', L, 13); g.textAlign = 'right'; g.fillText(w > 620 ? 'Greenery of the streets within 500 m, out of 100' : 'Street greenery within 500 m', w - R, h - 3);
    g.lineWidth = 1; g.strokeStyle = 'rgba(22,38,77,.22)'; g.beginPath(); for (const b of sorted) { g.moveTo(X(b.e), Y(b.lo)); g.lineTo(X(b.e), Y(b.hi)); } g.stroke(); g.fillStyle = 'rgba(22,104,62,.8)'; for (const b of sorted) { g.beginPath(); g.arc(X(b.e), Y(b.mean), w > 620 ? 2.6 : 1.9, 0, 7); g.fill(); }
    const f = e => fit.circle[0] * e + fit.circle[1], e0 = .13, e1 = .406; for (const [c, k] of [['#c5dbee', 9], [INK, 3.5]]) { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); g.moveTo(X(e0), Y(f(e0))); g.lineTo(X(e1), Y(f(e1))); g.stroke(); }
    const lab = (t, x, y, a) => { g.font = '700 15px "Hanken Grotesk",sans-serif'; g.textAlign = a; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#c5dbee'; g.strokeText(t, x, y); g.fillStyle = INK; g.fillText(t, x, y); };
    for (const [b, c] of [[cur, RED], [hov, INK]]) if (b) { g.strokeStyle = '#c5dbee'; g.lineWidth = 8; g.beginPath(); g.moveTo(X(b.e), Y(b.lo) + 3); g.lineTo(X(b.e), Y(b.hi) - 3); g.stroke(); g.strokeStyle = c; g.lineWidth = 3.5; g.beginPath(); g.moveTo(X(b.e), Y(b.lo)); g.lineTo(X(b.e), Y(b.hi)); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(X(b.e), Y(b.mean), 5.5, 0, 7); g.fill(); }
    const b = hov || cur; if (w > 620) { lab('what the circle predicts', X(.4), Y(f(.4)) + (0) - 12, 'right'); } if (b) { const t = `Building ${b.id}: ${Math.round(b.lo)} to ${Math.round(b.hi)}, average ${Math.round(b.mean)}`, y = Y(b.hi) > T + 14 ? Y(b.hi) + 4 : T + 10; g.font = '700 15px "Hanken Grotesk",sans-serif'; const m = g.measureText(t).width; if (X(b.e) + 9 + m < w) lab(t, X(b.e) + 9, y, 'left'); else if (X(b.e) - 9 - m > 0) lab(t, X(b.e) - 9, y, 'right'); else lab(t, w / 2, T - 26 + 13 + 24, 'center'); }
  };
  const at = e => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 14; for (const b of items) { const dx = Math.abs(X(b.e) - x), dy = Math.max(0, Y(b.hi) - y, y - Y(b.lo)), my = Math.abs(Y(b.mean) - y); const d = Math.hypot(dx, dy) + my * .02; if (d < bd) { bd = d; best = b; } } return best; };
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const b = at(e); if (b !== hov) { hov = b; draw(); } }); canvas.addEventListener('pointerleave', () => { hov = null; draw(); }); canvas.addEventListener('click', e => { const b = at(e); if (b) { hov = null; open(b); } });
  new ResizeObserver(draw).observe(canvas); return b => { cur = b; draw(); };
}

// ---- 100 envelopes
export function envelopes(canvas, found) {
  const w = canvas.clientWidth, cw = w / 10, h = cw * .74, [g] = crisp(canvas, Math.ceil(h * 10)); for (let i = 0; i < 100; i++) { const x = (i % 10) * cw + 1, y = (i / 10 | 0) * h + 1, a = cw - 3.4, b = h - 3.4, on = found[i]; g.lineWidth = 1.1; g.fillStyle = on ? '#bfe3a2' : 'transparent'; g.strokeStyle = on ? '#bfe3a2' : '#6f83ab'; if (on) g.fillRect(x, y, a, b); g.strokeRect(x, y, a, b); g.strokeStyle = on ? INK : '#6f83ab'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + a / 2, y + b * .58); g.lineTo(x + a, y); g.stroke(); }
}
