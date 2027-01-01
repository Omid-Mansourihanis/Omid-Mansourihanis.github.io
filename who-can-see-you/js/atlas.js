// The map of the four cities at dusk, drawn from the model itself. First a city is picked, then a place on one of its streets.
import { along } from './city.js';
const BACK = '#1b3044', calm = matchMedia('(prefers-reduced-motion:reduce)').matches, ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const FONT = '"Overpass","Helvetica Neue",Arial,sans-serif';

export class Atlas {
  constructor(canvas, city, places, base, hooks) {
    Object.assign(this, { c: canvas, g: canvas.getContext('2d'), city, P: places, base, hooks, open: -1, hover: null, over: -1, mark: null, pics: new Map(), names: [], squares: new Set(places.squares), v: { x: 0, y: 0, k: .05 } });
    this.w = city.m.w * 2; this.h = city.m.h * 2; const n = city.m.cities.length, S = city.streets;
    this.shape = places.cities.map(c => { const p = new Path2D(); for (const r of c.shape) { for (let i = 0; i < r.length; i += 2) p[i ? 'lineTo' : 'moveTo'](r[i] / 10, r[i + 1] / 10); p.closePath(); } return p; });
    this.roads = Array.from({ length: n }, () => [new Path2D(), new Path2D()]); this.box = Array.from({ length: n }, () => [1e9, 1e9, -1e9, -1e9]); this.mid = Array.from({ length: n }, () => [0, 0, 0]);
    for (const s of S) { const p = this.roads[s.city][s.local ? 0 : 1]; s.P.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x, y)); if (!s.counted) continue; const b = this.box[s.city], m = this.mid[s.city]; b[0] = Math.min(b[0], s.box[0]); b[1] = Math.min(b[1], s.box[1]); b[2] = Math.max(b[2], s.box[2]); b[3] = Math.max(b[3], s.box[3]); m[0] += (s.box[0] + s.box[2]) / 2; m[1] += (s.box[1] + s.box[3]) / 2; m[2]++; }
    this.mid = this.mid.map(([x, y, q]) => [x / Math.max(q, 1), y / Math.max(q, 1)]); this.whole = this.box.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    new ResizeObserver(() => this.size()).observe(canvas); this.size(true); this.hands();
  }

  // ---------------------------------------------------------------- the view
  size(first) { const { clientWidth: w, clientHeight: h } = this.c; if (!w || !h) return; const d = Math.min(devicePixelRatio || 1, 2); this.d = d; this.c.width = w * d; this.c.height = h * d; this.W = w; this.H = h; if (first || !this.moved) this.v = this.fit(); this.layout(); this.draw(); }
  get centre() { return this.W > 860 ? [(Math.min(430, this.W * .33) + this.W - 40) / 2, this.H / 2 - 20] : [this.W / 2, this.H / 2]; }      // middle of the part that no sign covers
  fit(i = this.open) {                                // a view that shows the city beside the sign
    const b = i < 0 ? this.whole : this.box[i], wide = this.W > 860, left = wide ? Math.min(430, this.W * .33) : 14, top = wide ? 40 : 30, bottom = wide ? 90 : 26, right = wide ? 40 : 14, k = Math.min((this.W - left - right) / (b[2] - b[0] + 300), (this.H - top - bottom) / (b[3] - b[1] + 300));
    return { k, x: (b[0] + b[2]) / 2 - (left - right) / 2 / k, y: (b[1] + b[3]) / 2 + (top - bottom) / 2 / k };
  }
  move(to, ms = 900) {
    cancelAnimationFrame(this.run); this.moved = to.keep; const a = { ...this.v }, t0 = performance.now(); if (calm || !ms) { this.v = { x: to.x, y: to.y, k: to.k }; this.layout(); this.draw(); return Promise.resolve(); }
    return new Promise(done => { const step = t => { const f = ease(clamp((t - t0) / ms, 0, 1)), k = a.k * (to.k / a.k) ** f, q = Math.abs(to.k - a.k) < 1e-9 ? f : (1 / k - 1 / a.k) / (1 / to.k - 1 / a.k); this.v = { k, x: a.x + (to.x - a.x) * q, y: a.y + (to.y - a.y) * q }; this.draw(); if (f < 1) this.run = requestAnimationFrame(step); else { this.layout(); this.draw(); done(); } }; this.run = requestAnimationFrame(step); });
  }
  zoom(f, x = this.centre[0], y = this.centre[1], ms = 260) { const [a, b] = this.world(x, y), k = clamp(this.v.k * f, this.fit(-1).k * .9, 1.6), to = { k, x: a - (x - this.W / 2) / k, y: b + (y - this.H / 2) / k, keep: true }; this.hold(to); return this.move(to, ms); }
  hold(v) { const b = this.open < 0 ? this.whole : this.box[this.open]; v.x = clamp(v.x, b[0] - 300, b[2] + 300); v.y = clamp(v.y, b[1] - 300, b[3] + 300); }
  world(x, y) { const { v } = this; return [v.x + (x - this.W / 2) / v.k, v.y - (y - this.H / 2) / v.k]; }
  screen(x, y) { const { v } = this; return [(x - v.x) * v.k + this.W / 2, (v.y - y) * v.k + this.H / 2]; }
  choose(i, ms) { this.open = i; this.hood = null; this.over = -1; this.hover = null; this.mark = null; this.c.style.touchAction = i < 0 ? 'pan-y' : 'none'; return this.move(this.fit(i), ms); }

  // ---------------------------------------------------------------- drawing
  pic(name) { let p = this.pics.get(name); if (!p) { p = new Image(); p.decoding = 'async'; p.onload = () => { p.ok = true; this.soon(); }; p.src = `${this.base}/map/${name}.webp`; this.pics.set(name, p); } return p.ok ? p : null; }
  around(shape) { const p = new Path2D(); for (const r of shape) { for (let i = 0; i < r.length; i += 2) p[i ? 'lineTo' : 'moveTo'](r[i] / 10, r[i + 1] / 10); p.closePath(); } this.hood = p; }
  soon() { this.due ||= requestAnimationFrame(() => { this.due = 0; this.draw(); }); }
  draw() {
    const { g, v, d, W, H } = this; if (!W) return; const k = v.k * d, S = 2048; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = BACK; g.fillRect(0, 0, W * d, H * d); g.imageSmoothingQuality = 'high';
    const X = x => (x - v.x) * k + W * d / 2, Y = y => (v.y - y) * k + H * d / 2, all = this.pic('all'); if (all) g.drawImage(all, X(0), Y(this.h), all.naturalWidth * 8 * k, all.naturalHeight * 8 * k);
    if (this.open >= 0 && k > .13) { const [x0, y0] = this.world(0, 0), [x1, y1] = this.world(W, H); for (let a = Math.max(0, Math.floor((this.h - y0) / S)); a <= Math.floor((this.h - y1) / S); a++) for (let b = Math.max(0, Math.floor(x0 / S)); b <= Math.floor(x1 / S); b++) if (this.squares.has(`${a}-${b}`)) { const p = this.pic(`${a}-${b}`); if (p) { const l = Math.floor(X(b * S)), t = Math.floor(Y(this.h - a * S)); g.drawImage(p, l, t, Math.ceil(X((b + 1) * S)) - l, Math.ceil(Y(this.h - (a + 1) * S)) - t); } } }
    g.setTransform(k, 0, 0, -k, W * d / 2 - v.x * k, H * d / 2 + v.y * k); g.lineJoin = g.lineCap = 'round'; const px = d / k;
    const veil = (i, a) => { const p = new Path2D(); p.rect(-1e5, -1e5, 4e5, 4e5); p.addPath(this.shape[i]); g.fillStyle = `rgba(14,32,48,${a})`; g.fill(p, 'evenodd'); };
    if (this.open >= 0) veil(this.open, .72); else if (this.over >= 0) veil(this.over, .5);
    this.shape.forEach((p, i) => { if (this.open >= 0 && i !== this.open) return; g.strokeStyle = i === this.over ? '#ffd27a' : 'rgba(255,255,255,.75)'; g.lineWidth = (i === this.over ? 3 : 1.6) * px; g.stroke(p); });
    if (this.open >= 0) { const [a, b] = this.roads[this.open]; g.strokeStyle = `rgba(222,232,238,${clamp(v.k * 1.4, .12, .5)})`; g.lineWidth = Math.max(1 * px, 5); g.stroke(a); g.strokeStyle = 'rgba(236,242,246,.55)'; g.lineWidth = Math.max(1.6 * px, 8); g.stroke(b); }
    if (this.hood) { g.setLineDash([9 * px, 7 * px]); g.strokeStyle = 'rgba(14,32,48,.7)'; g.lineWidth = 6 * px; g.stroke(this.hood); g.strokeStyle = '#ffd27a'; g.lineWidth = 3 * px; g.stroke(this.hood); g.setLineDash([]); }
    const strip = (o, w, c) => { g.beginPath(); o.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.lineWidth = Math.max(w * px, 9); g.strokeStyle = c; g.stroke(); };
    if (this.mark) { strip(this.mark.L, 7, 'rgba(255,255,255,.95)'); strip(this.mark.L, 4, '#0a5c48'); } if (this.hover) { strip(this.hover.L, 9, 'rgba(19,41,61,.85)'); strip(this.hover.L, 5, '#ffd27a'); }
    g.setTransform(d, 0, 0, d, 0, 0); this.words();
    for (const o of [this.mark, this.hover]) if (o) { const [x, y] = this.screen(...o.at); g.beginPath(); g.arc(x, y, 8, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#13293d'; g.stroke(); }
  }

  words() {
    const { g } = this, say = (t, x, y, a, font, fill, halo) => { g.save(); g.translate(x, y); g.rotate(a); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = halo; g.strokeStyle = 'rgba(14,32,48,.82)'; g.strokeText(t, 0, 1); g.fillStyle = fill; g.fillText(t, 0, 1); g.restore(); };
    if (this.open < 0) return void this.P.cities.forEach((c, i) => { const [x, y] = this.screen(...this.mid[i]); say(c.name, x, y, 0, `800 ${this.W > 860 ? 22 : 16}px ${FONT}`, i === this.over ? '#ffd27a' : '#fff', 6); });
    for (const n of this.names) { const [x, y] = this.screen(...n.at); if (n.stop) { g.fillStyle = '#fff'; g.fillRect(x - 5, y - 5, 10, 10); g.fillStyle = '#13293d'; g.fillRect(x - 2.5, y - 2.5, 5, 5); say(n.t, x, y + 15, 0, n.f, '#fff', 4); } else say(n.t, x, y, n.a, n.f, n.c, n.h); }
  }
  layout() {                                          // which names fit, and where
    this.names = []; if (this.open < 0 || !this.W) return; const { g } = this, taken = [], hit = b => taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]), place = (n, x, y, w, a = 0, tall = 16) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), u = (w * c + tall * s) / 2 + 5, z = (w * s + tall * c) / 2 + 4, b = [x - u, y - z, x + u, y + z]; if (x < -40 || y < -20 || x > this.W + 40 || y > this.H + 20 || hit(b)) return false; taken.push(b); this.names.push(n); return true; };
    if (this.W > 860) taken.push([0, 0, 390, Math.min(this.H, 330)]);
    const r = this.c.getBoundingClientRect(); for (const id of ['cityside', 'mapbar']) { const b = document.getElementById(id).getBoundingClientRect(); if (b.width && b.top < r.bottom && b.bottom > r.top) taken.push([b.left - r.left, b.top - r.top, b.right - r.left, b.bottom - r.top]); }
    for (const n of this.P.names) { const at = [n.at[0] / 10, n.at[1] / 10], [x, y] = this.screen(...at), stop = n.kind === 'station', f = stop ? `700 13px ${FONT}` : `800 15px ${FONT}`; if (!stop && (this.v.k > .7 || this.v.k < .07)) continue; g.font = f; place({ t: n.name, at, a: 0, f, c: '#ffe3ab', h: 5, stop }, x, y + (stop ? 8 : 0), g.measureText(n.name).width, 0, stop ? 34 : 20); }
    const C = this.city, list = this.lists ??= [], L = list[this.open] ??= (() => { const by = new Map(); C.streets.forEach((s, k) => { if (s.city === this.open && s.name && s.length > 45) { if (!by.has(s.name)) by.set(s.name, []); by.get(s.name).push([k, s.length]); } }); return [...by].map(([name, o]) => ({ name, o: o.sort((a, b) => b[1] - a[1]), sum: o.reduce((v, q) => v + q[1], 0), main: o.some(([k]) => !C.streets[k].local) })).sort((a, b) => b.main - a.main || b.sum - a.sum); })();
    let left = 70; for (const s of L) {
      if (left <= 0) break; if (!s.main && this.v.k < .3) break; const f = `${s.main ? 700 : 600} ${s.main ? 13.5 : 12.5}px ${FONT}`; g.font = f; const w = g.measureText(s.name).width, need = w / this.v.k, put = [];
      for (const [k, l] of s.o) { if (put.length > (s.main ? 2 : 0)) break; const t = C.streets[k], [x, y] = this.screen(...along(t.P, l / 2)); if (x < 0 || y < 0 || x > this.W || y > this.H || put.some(p => Math.hypot(p[0] - x, p[1] - y) < 520)) continue; const q = C.line(k, l / 2, need / 2 + 5), a = along(q.P, Math.max(0, q.mid - need / 2)), b = along(q.P, Math.min(q.total, q.mid + need / 2)), d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < need * (s.main ? .8 : .93)) continue; let ang = -Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.abs(ang) > Math.PI / 2) ang -= Math.sign(ang) * Math.PI; const at = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [u, z] = this.screen(...at); if (place({ t: s.name, at, a: ang, f, c: '#eef4f7', h: 4 }, u, z, w, ang)) { put.push([u, z]); left--; } }
    }
  }

  // ---------------------------------------------------------------- hands
  at(x, y) { const [a, b] = this.world(x, y); return this.shape.findIndex(p => { this.g.setTransform(1, 0, 0, 1, 0, 0); return this.g.isPointInPath(p, a, b, 'evenodd'); }); }
  street(x, y, reach) { const [a, b] = this.world(x, y), n = this.city.nearest(a, b, s => s.city === this.open && s.counted, reach / this.v.k); if (n.k < 0) return null; const q = this.city.line(n.k, n.s, 110), L = [along(q.P, q.a), ...this.city.between(q.P, q.a, q.b), along(q.P, q.b)]; return { ...n, L, at: along(this.city.streets[n.k].P, n.s) }; }
  hands() {
    const c = this.c, P = new Map(); let gone = 0, pinch = 0, frame = 0; const here = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { P.set(e.pointerId, here(e)); gone = 0; pinch = 0; if (this.open >= 0) try { c.setPointerCapture(e.pointerId); } catch { /* fine without */ } });
    c.addEventListener('pointermove', e => {
      const p = here(e), o = P.get(e.pointerId);
      if (!o) { if (e.pointerType === 'mouse') frame ||= requestAnimationFrame(() => { frame = 0; if (this.open < 0) { const i = this.at(...p); if (i !== this.over) { this.over = i; this.hooks.over?.(i); this.draw(); } c.style.cursor = i < 0 ? 'default' : 'pointer'; } else { this.hover = this.street(...p, 34); this.hooks.hover?.(this.hover, p); c.style.cursor = this.hover ? 'pointer' : 'grab'; this.draw(); } }); return; }
      if (this.open < 0) { gone += Math.hypot(p[0] - o[0], p[1] - o[1]); P.set(e.pointerId, p); return; }
      if (P.size === 2) { const [q] = [...P].filter(([id]) => id !== e.pointerId).map(v => v[1]), l0 = Math.hypot(o[0] - q[0], o[1] - q[1]), l1 = Math.hypot(p[0] - q[0], p[1] - q[1]); P.set(e.pointerId, p); gone = 99; pinch = 1; this.zoom(l1 / Math.max(l0, 1), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0); return; }
      gone += Math.hypot(p[0] - o[0], p[1] - o[1]); P.set(e.pointerId, p); if (gone > 5) { this.hover = null; this.hooks.hover?.(null); const v = { ...this.v, x: this.v.x - (p[0] - o[0]) / this.v.k, y: this.v.y + (p[1] - o[1]) / this.v.k }; this.hold(v); this.v = v; this.moved = true; c.style.cursor = 'grabbing'; this.soon(); clearTimeout(this.later); this.later = setTimeout(() => { this.layout(); this.draw(); }, 90); }
    });
    const up = e => { const p = P.get(e.pointerId); P.delete(e.pointerId); if (!p || gone > 5 || pinch || e.type === 'pointercancel') return; if (this.open < 0) { const i = this.at(...p); if (i >= 0) this.hooks.city(i); } else { const s = this.street(...p, e.pointerType === 'mouse' ? 60 : 44); s ? this.hooks.pick(s) : this.hooks.miss?.(); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { if (P.size) return; this.over = -1; this.hover = null; this.hooks.over?.(-1); this.hooks.hover?.(null); this.draw(); });
    c.addEventListener('wheel', e => { if (this.open < 0 || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .06 : .0032)), ...here(e), 0); }, { passive: false });
    c.addEventListener('dblclick', e => { if (this.open >= 0) e.preventDefault(); });
    c.addEventListener('keydown', e => { if (this.open < 0) return; const s = 80 / this.v.k, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (m) { e.preventDefault(); const v = { ...this.v, x: this.v.x + m[0], y: this.v.y + m[1], keep: true }; this.hold(v); this.move(v, 160); } else if (e.key === '+' || e.key === '=') this.zoom(1.5); else if (e.key === '-') this.zoom(1 / 1.5); else if (e.key === 'Enter') { const p = this.street(...this.centre, 200); if (p) this.hooks.pick(p); } });
  }
}
