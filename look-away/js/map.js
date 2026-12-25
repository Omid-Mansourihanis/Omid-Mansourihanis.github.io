/* The map on the car's screen: from one corner, seen from above, to all four towns. */
(function () {
  'use strict';
  const LA = window.LA, KIND = ['#5e0b14', '#d6202a', '#93a5ad'];       // too late in any case, glance too long, glance fits
  // name, its place inside the town, and for a small map its place beside the town: on the left (-1) or on the right (1)
  const TOWNS = [['Boston', 42.3135, -71.0905, 42.3180, -71.0290, 1], ['Cambridge', 42.3790, -71.1180, 42.3860, -71.1640, -1], ['Somerville', 42.3975, -71.1035, 42.4060, -71.0720, 1], ['Brookline', 42.3230, -71.1400, 42.3200, -71.1860, -1]];
  LA.KIND = KIND;

  LA.Map = class {
    /* get(i, j) gives the buildings and streets of one square kilometre, or null while they load */
    constructor(canvas, D, roads, get, pick, opt) {
      Object.assign(this, { top: 0, calm: false }, opt, { c: canvas, g: canvas.getContext('2d'), D, get, pick, roads: [], view: { x: 0, y: 0, s: 1, a: 0 }, paths: new Map(), kinds: null, dirty: true });
      const v = new DataView(roads), R = [0, 1, 2, 3].map(() => new Path2D()); let p = 4;
      for (let k = v.getUint32(0, true); k > 0; k--) { const c = v.getUint8(p), n = v.getUint8(p + 1); p += 2; for (let q = 0; q < n; q++, p += 4) { const x = v.getUint16(p, true), y = v.getUint16(p + 2, true); q ? R[c].lineTo(x, y) : R[c].moveTo(x, y); } }
      this.roads = R;
      // each approach as a short line on its own side of the street
      const L = this.lines = new Float32Array(D.na * 4); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let a = 0; a < D.na; a++) {
        const i = D.first[a], P = LA.leg(D, i, 0), len = LA.length(P), ux = D.u[i * 4], uy = D.u[i * 4 + 1], off = D.twoA[i] ? 3 : 0, b = LA.place(P, 5, ux, uy, off), e = LA.place(P, Math.min(36, len - 1), ux, uy, off);
        L[a * 4] = D.ox[i] + b[0]; L[a * 4 + 1] = D.oy[i] + b[1]; L[a * 4 + 2] = D.ox[i] + e[0]; L[a * 4 + 3] = D.oy[i] + e[1];
        x0 = Math.min(x0, D.ox[i]); x1 = Math.max(x1, D.ox[i]); y0 = Math.min(y0, D.oy[i]); y1 = Math.max(y1, D.oy[i]);
      }
      this.all = [x0, y0, x1, y1];
      const at = (la, lo) => { const p = LA.plane(la, lo); return [p[0] - D.city.x0, p[1] - D.city.y0]; };
      this.towns = TOWNS.map(([n, la, lo, la2, lo2, side]) => ({ n, in: at(la, lo), by: at(la2, lo2), side }));
      this.e40 = LA.plane(42.36102, -71.08519); this.e40[0] -= D.city.x0; this.e40[1] -= D.city.y0;
      this.size(); this.hands();
    }
    size() {
      const r = this.c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2); this.W = Math.max(200, r.width); this.H = Math.max(150, r.height); this.d = d;
      this.c.width = Math.round(this.W * d); this.c.height = Math.round(this.H * d); this.dirty = true;
    }
    whole() { const [a, b, c, d] = this.all, top = this.top, s = Math.min(this.W / (c - a + 900), (this.H - top) / (d - b + 700)); return { x: (a + c) / 2, y: (b + d) / 2 + top / 2 / s, s, a: 0 }; }
    /* the corner with the way the car drives pointing up, like the windshield */
    around(C) {
      const h = [-C.u[0], -C.u[1]], back = Math.max(30, Math.min(118, C.v * Math.min(Math.max(C.T, C.need) + .9, C.start) + 8)), s = Math.min((this.H - 64) / (back + 6), (this.W - 24) / 74);
      const f = (back - 6 - 50 / s) / 2, side = (C.left ? 1 : -1) * Math.min(14, this.W / s / 8);
      return { x: C.ox - h[0] * f - h[1] * side, y: C.oy - h[1] * f + h[0] * side, s, a: Math.atan2(h[0], h[1]) };
    }
    go(to, ms) {
      const from = Object.assign({}, this.view); let da = to.a - from.a; da -= Math.round(da / 2 / Math.PI) * 2 * Math.PI;
      if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.view = Object.assign({}, to); this.move = null; this.dirty = true; return; }
      const far = Math.hypot(to.x - from.x, to.y - from.y), l = Math.log, ends = Math.min(l(from.s), l(to.s)), dip = Math.min(0, l(Math.max(this.whole().s, this.W * .55 / Math.max(1, far))) - ends), t0 = performance.now();
      this.move = now => {
        const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), s = Math.exp(l(from.s) + (l(to.s) - l(from.s)) * e + 4 * e * (1 - e) * dip);
        this.view = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s, a: from.a + da * e }; this.dirty = true; if (t >= 1) this.move = null;
      };
    }
    screen(x, y) { const v = this.view, c = Math.cos(v.a), s = Math.sin(v.a), dx = x - v.x, dy = y - v.y; return [this.W / 2 + (dx * c - dy * s) * v.s, this.H / 2 - (dx * s + dy * c) * v.s]; }
    world(X, Y) { const v = this.view, c = Math.cos(v.a), s = Math.sin(v.a), p = (X - this.W / 2) / v.s, q = -(Y - this.H / 2) / v.s; return [v.x + p * c + q * s, v.y - p * s + q * c]; }
    zoom(f, X, Y) { X = X ?? this.W / 2; Y = Y ?? this.H / 2; const p = this.world(X, Y), v = this.view; this.move = null; v.s = Math.max(this.whole().s * .8, Math.min(14, v.s * f)); const q = this.world(X, Y); v.x += p[0] - q[0]; v.y += p[1] - q[1]; this.dirty = true; }

    hands() {
      const c = this.c, P = new Map(); let moved = 0, span = 0;
      c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.offsetX, e.offsetY]); if (P.size === 1) moved = 0; span = 0; });
      c.addEventListener('pointermove', e => {
        const o = P.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY];
        if (P.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 4) { const a = this.world(...o), b = this.world(...n); this.move = null; this.view.x += a[0] - b[0]; this.view.y += a[1] - b[1]; this.dirty = true; } }
        P.set(e.pointerId, n);
        if (P.size === 2) { moved = 99; const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (span) this.zoom(d / span, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); span = d; }
      });
      const up = e => { const o = P.get(e.pointerId); P.delete(e.pointerId); span = 0; if (o && moved <= 4 && e.type === 'pointerup') { const a = this.near(...o); if (a >= 0) this.pick(a); } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', e => { if (this.calm && document.activeElement !== c) return; e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.offsetX, e.offsetY); }, { passive: false });
      c.addEventListener('keydown', e => { const v = this.view, d = 60 / v.s, k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (k) { const a = Math.cos(v.a), s = Math.sin(v.a); v.x += (k[0] * a + k[1] * s) * d; v.y += (-k[0] * s + k[1] * a) * d; this.move = null; this.dirty = true; e.preventDefault(); } else if (e.key === '+' || e.key === '=') this.zoom(1.5); else if (e.key === '-') this.zoom(1 / 1.5); });
    }
    /* the approach closest to a point of the picture */
    near(X, Y) {
      const p = this.world(X, Y), L = this.lines, reach = Math.max(26 / this.view.s, 12); let best = -1, low = reach;
      for (let a = 0, k = 0; k < L.length; a++, k += 4) { const dx = L[k + 2] - L[k], dy = L[k + 3] - L[k + 1], t = Math.max(0, Math.min(1, ((p[0] - L[k]) * dx + (p[1] - L[k + 1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(L[k] + dx * t - p[0], L[k + 1] + dy * t - p[1]); if (d < low) { low = d; best = a; } }
      return best;
    }
    /* spare: Float32Array, one value for each approach */
    color(t, need, glance) {
      const L = this.lines, K = [new Path2D(), new Path2D(), new Path2D()];
      for (let a = 0, k = 0; k < L.length; a++, k += 4) { const s = t[a] - need, p = K[s < 0 ? 0 : s < glance ? 1 : 2]; p.moveTo(L[k], L[k + 1]); p.lineTo(L[k + 2], L[k + 3]); }
      this.kinds = K; this.dirty = true;
    }

    cell(i, j) {
      const k = i + '_' + j; if (this.paths.has(k)) return this.paths.get(k); const q = this.get(i, j); if (!q) return null;
      const B = new Path2D(), S = LA.WIDTH.map(() => new Path2D()), poly = (p, P) => { p.moveTo(P[0], P[1]); for (let m = 2; m < P.length; m += 2) p.lineTo(P[m], P[m + 1]); };
      for (const b of q.B) if (b.style !== 9) { poly(B, b.P); B.closePath(); } for (const s of q.S) poly(S[s.c], s.P);
      const o = { B, S }; this.paths.set(k, o); return o;
    }

    draw(C, now) {
      const g = this.g, v = this.view, { W, H, d } = this, s = v.s, px = 1 / s, cs = Math.cos(v.a) * s * d, sn = Math.sin(v.a) * s * d;
      g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#eef1f0'; g.fillRect(0, 0, W, H);
      const world = () => g.setTransform(cs, -sn, -sn, -cs, (W / 2) * d - v.x * cs + v.y * sn, (H / 2) * d + v.x * sn + v.y * cs);
      world(); g.lineCap = 'round'; g.lineJoin = 'round';
      const close = s > .33; let wait = false;
      if (close) {
        const q = [[0, 0], [W, 0], [W, H], [0, H]].map(p => this.world(...p)), a0 = Math.floor((Math.min(...q.map(p => p[0])) - 60) / 1000), a1 = Math.floor((Math.max(...q.map(p => p[0])) + 60) / 1000), b0 = Math.floor((Math.min(...q.map(p => p[1])) - 60) / 1000), b1 = Math.floor((Math.max(...q.map(p => p[1])) + 60) / 1000), cells = [];
        for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) { const c = this.cell(i, j); if (c) cells.push(c); else if (this.D.city.has.has(i + '_' + j)) wait = true; }
        g.strokeStyle = '#cdd4d5'; for (const c of cells) c.S.forEach((p, k) => { g.lineWidth = LA.WIDTH[k] + 2 * px; g.stroke(p); });
        g.strokeStyle = '#fff'; for (const c of cells) c.S.forEach((p, k) => { g.lineWidth = LA.WIDTH[k]; g.stroke(p); });
        g.fillStyle = '#c3cacc'; for (const c of cells) g.fill(c.B); if (s > 2.4) { g.strokeStyle = '#98a3a7'; g.lineWidth = px; for (const c of cells) g.stroke(c.B); }
      }
      if (!close || wait) { g.strokeStyle = '#d5dbdb'; this.roads.forEach((p, k) => { g.lineWidth = Math.max([2.6, 2, 1.5, 1][k] * px, LA.WIDTH[k]); g.stroke(p); }); }
      if (this.kinds && s < 1.5) { g.lineCap = s < .2 ? 'round' : 'butt'; g.lineWidth = Math.max(1.35 * px, Math.min(3, 4 * px)); [2, 1, 0].forEach(k => { g.strokeStyle = KIND[k]; g.stroke(this.kinds[k]); }); g.lineCap = 'round'; }
      if (C) this.corner(C, now, world);
      g.setTransform(d, 0, 0, d, 0, 0);
      if (s < .13) this.names(C, s);
      if (s > 2) { const p = this.screen(...this.e40); this.label('MIT E40', p[0], p[1], 13, 600, '#3b454b'); }
      this.foot(); this.wait = wait; this.dirty = false;
    }

    /* the four towns, clear of each other and of the mark for the corner */
    names(C, s) {
      const g = this.g, size = !this.calm ? 15 : this.W < 480 ? 16 : 19, small = !this.calm && s < .019, m = C && this.screen(C.ox, C.oy); g.font = '700 ' + size + 'px Overpass, sans-serif';
      for (const t of this.towns) {
        const half = g.measureText(t.n).width / 2, p = this.screen(...(small ? t.by : t.in)); if (small) p[0] = Math.max(half + 6, Math.min(this.W - half - 6, p[0] + t.side * half));
        if (m && Math.abs(m[0] - p[0]) < half + 12) { const dy = m[1] - p[1], free = size / 2 + 12; if (Math.abs(dy) < free) p[1] = m[1] + (dy > 0 ? -free : free); }
        this.label(t.n, p[0], p[1], size, 700);
      }
    }

    label(t, x, y, size, weight, color) { const g = this.g; g.font = weight + ' ' + size + 'px Overpass, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.92)'; g.strokeText(t, x, y); g.fillStyle = color || '#15191c'; g.fillText(t, x, y); }

    corner(C, now, world) {
      const g = this.g, s = this.view.s, d = this.d, px = 1 / s, X = p => [C.ox + p[0], C.oy + p[1]];
      if (s < .9) {                                                             // far away: one mark
        const p = this.screen(C.ox, C.oy); g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#fff'; g.strokeStyle = '#15191c'; g.lineWidth = 3; g.beginPath(); g.arc(p[0], p[1], 7, 0, 7); g.fill(); g.stroke(); return;
      }
      const along = (P, a, b, ux, uy, off) => { g.beginPath(); const n = Math.max(1, Math.ceil(Math.abs(b - a) / 1.5)); for (let k = 0; k <= n; k++) { const q = X(LA.place(P, a + (b - a) * k / n, ux, uy, off)); k ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); };
      const u = C.u; g.lineCap = 'butt';
      g.strokeStyle = 'rgba(21,25,28,.3)'; g.lineWidth = Math.max(.25, 1.2 * px); g.setLineDash([1.2, 1.2]); along(C.X, C.sc, C.sc + 60, u[2], u[3], C.oc); along(C.A, C.sa, C.sa + 100, u[0], u[1], C.oa); g.setLineDash([]);
      if (C.T > C.need) { g.strokeStyle = '#d6202a'; g.lineWidth = 3; along(C.A, C.sa + C.v * C.need, C.sa + C.v * C.T, u[0], u[1], C.oa); }
      if (now.dark) { g.strokeStyle = '#15191c'; g.lineWidth = 1.5; along(C.A, C.sa + now.dark[0], C.sa + now.dark[1], u[0], u[1], C.oa); }
      const eye = LA.place(C.A, C.sa + LA.EYE + now.dist, u[0], u[1], C.oa), o = LA.place(C.X, C.sc - C.w * now.c, u[2], u[3], C.oc), m = X(LA.place(C.A, C.sa, u[0], u[1], C.oa)), a = X(eye), b = X(o);
      g.strokeStyle = '#fff'; g.lineWidth = .9; g.beginPath(); g.arc(m[0], m[1], 1.3, 0, 7); g.stroke(); g.strokeStyle = '#15191c'; g.lineWidth = .32; g.beginPath(); g.arc(m[0], m[1], 1.3, 0, 7); g.stroke();
      // the line from the driver's eyes to the other: full when open, broken where a building cuts it
      if (!now.hide) {
      const hit = now.c > -.01 ? 1 : this.cut(C, eye, o); g.lineCap = 'round'; g.strokeStyle = '#15191c'; g.lineWidth = Math.max(.22, 1.6 * px);
      g.beginPath(); g.moveTo(...a); g.lineTo(a[0] + (b[0] - a[0]) * hit, a[1] + (b[1] - a[1]) * hit); g.stroke();
      if (hit < 1) { g.setLineDash([.5, 1.5]); g.beginPath(); g.moveTo(a[0] + (b[0] - a[0]) * hit, a[1] + (b[1] - a[1]) * hit); g.lineTo(...b); g.stroke(); g.setLineDash([]); const h = [a[0] + (b[0] - a[0]) * hit, a[1] + (b[1] - a[1]) * hit]; g.fillStyle = '#15191c'; g.beginPath(); g.arc(h[0], h[1], Math.max(.6, 3.2 * px), 0, 7); g.fill(); }
      }
      const big = Math.max(1, 3.4 / s), body = (p, dx, dy, front, back, half, color) => { const q = (f, r) => [p[0] + (dx * f + dy * r) * big, p[1] + (dy * f - dx * r) * big]; g.beginPath(); const c = .55; [[front, -half + c], [front, half - c], [front - c, half], [-back + c, half], [-back, half - c], [-back, -half + c], [-back + c, -half], [front - c, -half]].forEach((z, k) => k ? g.lineTo(...q(...z)) : g.moveTo(...q(...z))); g.closePath(); g.fillStyle = color; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = Math.max(.16, px); g.stroke(); return q; };
      const q = body(a, eye[2], eye[3], LA.EYE, 2.2, .92, '#15191c'); g.fillStyle = '#9fc4d8'; g.beginPath(); [[1.1, -.72], [1.1, .72], [.35, .62], [.35, -.62]].forEach((z, k) => k ? g.lineTo(...q(...z)) : g.moveTo(...q(...z))); g.fill();
      if (now.hide) { /* the driver cannot know yet */ } else if (C.kind === 4) body(b, o[2], o[3], 2.2, 2.2, .92, '#f0b800');
      else { g.fillStyle = '#ffcf00'; g.strokeStyle = '#15191c'; g.lineWidth = Math.max(.24, 1.4 * px); const z = (f, r) => [b[0] + (o[2] * f + o[3] * r) * big, b[1] + (o[3] * f - o[2] * r) * big]; g.beginPath(); g.moveTo(...z(1.5, 0)); g.lineTo(...z(-1, .85)); g.lineTo(...z(-.5, 0)); g.lineTo(...z(-1, -.85)); g.closePath(); g.fill(); g.stroke(); }
      if (C.sign === 2) { const e = X(LA.place(C.X, C.sc + 5.5, u[2], u[3], C.half2 + 1.4)); g.fillStyle = '#b5121b'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(.2, px); g.beginPath(); for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4 + Math.PI / 8; g.lineTo(e[0] + 1.25 * Math.cos(t), e[1] + 1.25 * Math.sin(t)); } g.closePath(); g.fill(); g.stroke(); }
      // names of the two streets, along them
      const name = (t, P, at, ux, uy, off) => {
        const p = X(LA.place(P, at, ux, uy, off)), r = LA.place(P, at, ux, uy, 0); let ang = -Math.atan2(r[3], r[2]) - this.view.a + 0, S = this.screen(...p); const D1 = this.screen(p[0] + r[2], p[1] + r[3]); ang = Math.atan2(D1[1] - S[1], D1[0] - S[0]); if (Math.abs(ang) > Math.PI / 2 + .01) ang += Math.PI;
        g.save(); g.setTransform(d, 0, 0, d, 0, 0); g.translate(...S); g.rotate(ang); this.label(t, 0, 0, 13, 600, '#3b454b'); g.restore(); world();
      };
      if (s > 2.6) { name(C.street, C.A, Math.min(24, C.lenA * .5), u[0], u[1], C.left ? 9 : -9); name(C.cross, C.X, Math.min(34, C.lenX * .6), u[2], u[3], C.oc ? -2.6 : 0); }
    }
    /* how far along the line from the eyes the first wall stands, 1 when there is none */
    cut(C, a, b) { let t = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; for (const w of C.walls) { const ex = w.bx - w.ax, ey = w.by - w.ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue; const qx = w.ax - a[0], qy = w.ay - a[1], p = (qx * ey - qy * ex) / den, q = (qx * dy - qy * dx) / den; if (p > 0 && p < t && q >= 0 && q <= 1) t = p; } return t; }

    foot() {
      const g = this.g, { H, W } = this, a = this.view.a, ft = [5, 10, 20, 50, 100, 200, 500, 1000, 5280, 10560, 26400].find(f => f * .3048 * this.view.s > 46) || 26400, w = ft * .3048 * this.view.s, t = ft >= 5280 ? ft / 5280 + (ft === 5280 ? ' mile' : ' miles') : ft + ' ft';
      g.lineCap = 'butt'; g.strokeStyle = '#15191c'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, H - 20); g.lineTo(14, H - 14); g.lineTo(14 + w, H - 14); g.lineTo(14 + w, H - 20); g.stroke(); this.label(t, 14 + w / 2, H - 25, 12, 600);
      const x = W - 22, y = H - 24; g.save(); g.translate(x, y); g.rotate(-a); g.fillStyle = '#15191c'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -13); g.lineTo(6, 6); g.lineTo(0, 2.5); g.lineTo(-6, 6); g.closePath(); g.stroke(); g.fill(); g.translate(0, 13); g.rotate(a); this.label('N', 0, 0, 11, 700); g.restore();
    }
  };
})();
