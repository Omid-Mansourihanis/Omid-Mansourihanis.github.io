/* Draw a neighborhood: the page. The statistics live in core.js. */
{
const C = globalThis.Core, $ = s => document.querySelector(s), body = document.body;
const css = getComputedStyle(document.documentElement), hue = {}; for (const n of ['water', 'land', 'out', 'park', 'ink', 'mute', 'bld', 'faint', 'mark', 'cut', 's0', 's1', 's2', 's3', 's4', 's5', 's6']) hue[n] = css.getPropertyValue('--' + n).trim();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, framed = window.top !== window;
const stage = $('#stage'), map = $('#map'), ink = $('#ink'), mc = map.getContext('2d', { alpha: false }), ic = ink.getContext('2d');
const DISPLAY = '"Big Shoulders","Arial Narrow",Arial,sans-serif', TEXT = 'Franklin,Arial,sans-serif';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

let G, W = 0, H = 0, dpr = 1, V = { x: 0, y: 0, s: 16 };
let place = 'Hyde Park', placeAt = null, mode = 'draft', tool = 'draw', scores = false, quality = -1;
let line = null, cut = null, old = null, beats = null, sample = [], run = 0;   // the drawn line and what it is compared with
let whose = 'Your line'; // or 'The official line'
let street = null; // the name of the street under the pointer, and where to write it
let pencil = null, corners = null, cursor = null, hover = null, grow = 1, morph = null, showCut = false, showOld = false;

/* ---------- files ---------- */
async function load(name) { const t = document.getElementById('f-' + name); if (t) return JSON.parse(t.textContent); const r = await fetch('data/' + name + '.json'); if (!r.ok) throw new Error(name + ' did not load'); return r.json(); }

/* ---------- shapes for the map ---------- */
const P = {}, ringOf = [], bld = [], bpath = [], cells = new Map();
const trace = (p, s, shut) => { p.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) p.lineTo(s[i], s[i + 1]); if (shut) p.closePath(); };
function flat(loop) { const o = []; for (const [a, d] of loop) { const s = G.off[a], e = G.off[a + 1] - 1; for (let k = 0; k < e - s; k++) { const i = d > 0 ? s + k : e - k; o.push(G.xy[2 * i], G.xy[2 * i + 1]); } } return Float32Array.from(o); }
const ring = b => ringOf[b] || (ringOf[b] = C.rings(G, b).map(flat));
const block = (p, b) => { for (const r of ring(b)) if (r.length > 4) trace(p, r, true); };
function shapes() {
  P.lake = new Path2D(); G.lake.forEach(s => trace(P.lake, s, true)); P.parks = new Path2D(); G.parks.forEach(s => trace(P.parks, s, true)); P.rivers = new Path2D(); G.rivers.forEach(s => trace(P.rivers, s));
  const rim = []; for (let i = 0; i < G.m; i++) if (G.B[i] < 0) rim.push([i, 1]); P.city = new Path2D(); C.chain(G, rim).map(flat).forEach(s => trace(P.city, s, true));
  G.major = []; for (let i = 0; i < G.m; i++) if ((G.kind[i] === 0 && G.cls[G.nm[i]] <= 3 && G.len[i] > 200) || G.kind[i] === 1) G.major.push(i);
}
function wet() { P.wet = new Path2D(); for (let b = 0; b < G.n; b++) if (!G.ok[b] && G.geoid[b] < 170320000000000) block(P.wet, b); } // blocks without a score are water, except the few in DuPage County, which the study leaves out
const groups = new Map(); // building cells travel two by two in one file
function group(k) { if (!groups.has(k)) groups.set(k, load('g_' + k).catch(e => { groups.delete(k); throw e; })); return groups.get(k); }
async function cell(x, y) {
  const k = x + '_' + y; if (cells.has(k)) return; cells.set(k, 0); let j; try { j = (await group((x >> 1) + '_' + (y >> 1)))[k]; } catch (e) { cells.delete(k); return; }
  const [Z, A, B, F, X, Y] = C.streams(await C.unpack(j.d), j.lens); let b = 0, px = 0, py = 0;
  for (let i = 0; i < j.nb; i++) {
    b += Z.u(); const c = Z.u(), pts = [], start = [], tall = [];
    for (let q = 0; q < c; q++) { const st = A.u(); let more = 1; while (more) { const h = B.u(), n = h >> 1; more = h & 1; px += F.z(); py += F.z(); let u = px, v = py; start.push(pts.length); tall.push(st); pts.push(u * j.q + j.x, v * j.q + j.y); for (let t = 1; t < n; t++) { u += X.z(); v += Y.z(); pts.push(u * j.q + j.x, v * j.q + j.y); } } }
    start.push(pts.length); bld[b] = { xy: Float32Array.from(pts), start, tall };
  }
  cells.set(k, 1); repaint(40);
}
function buildings(b) { if (bpath[b]) return bpath[b]; const d = bld[b]; if (!d) return null; const p = new Path2D(); for (let i = 0; i + 1 < d.start.length; i++) trace(p, d.xy.subarray(d.start[i], d.start[i + 1]), true); return bpath[b] = p; }

/* ---------- painting the map ---------- */
const PAD = .13, fine = () => clamp(27 * Math.sqrt(868000 / (W * H || 1)), 27, 44); // feet per pixel beyond which blocks stand in for buildings
let cur = null, prev = null, fade = 1, timer = 0, painted = 0;
const mix = (a, b, t) => { const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), p = h(a.length < 5 ? '#ffffff' : a), q = h(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join()})`; };
const BREAKS = [36, 40, 43, 45, 47, 49];
function cuts(k) { // seven classes for the score map
  if (k < 0) return BREAKS; const v = []; for (let i = 0; i < G.n; i += 3) if (G.ok[i]) v.push(G.raw[k][i]); v.sort((a, b) => a - b); return [1, 2, 3, 4, 5, 6].map(i => v[Math.floor(v.length * i / 7)]);
}
const overall = b => { let s = 0; for (let k = 0; k < G.K; k++) s += G.raw[k][b]; return s / G.K; };
function paint(view, set, w, h, ratio, pad, big) {
  const cv = document.createElement('canvas'), pw = w * (1 + 2 * pad), ph = h * (1 + 2 * pad), k = ratio / view.s; cv.width = Math.round(pw * ratio); cv.height = Math.round(ph * ratio); const c = cv.getContext('2d', { alpha: false });
  c.fillStyle = hue.out; c.fillRect(0, 0, cv.width, cv.height); const world = () => c.setTransform(k, 0, 0, -k, cv.width / 2 - view.x * k, cv.height / 2 + view.y * k); world();
  c.fillStyle = c.strokeStyle = hue.water; c.fill(P.lake); c.lineWidth = 2 * view.s; c.stroke(P.lake); c.fillStyle = hue.land; c.fill(P.city, 'evenodd'); c.fillStyle = hue.park; if (!scores) c.fill(P.parks, 'evenodd');
  const hw = pw / 2 * view.s, hh = ph / 2 * view.s, m = 2600, see = []; for (let b = 0; b < G.n; b++) if (Math.abs(G.cx[b] - view.x) < hw + m && Math.abs(G.cy[b] - view.y) < hh + m) see.push(b);
  if (scores) { const q = cuts(quality), bin = [0, 1, 2, 3, 4, 5, 6].map(() => new Path2D()); for (const b of see) if (G.ok[b]) { const v = quality < 0 ? overall(b) : G.raw[quality][b]; let i = 0; while (i < 6 && v >= q[i]) i++; block(bin[i], b); } bin.forEach((p, i) => { c.fillStyle = hue['s' + i]; c.fill(p, 'evenodd'); }); }
  c.fillStyle = c.strokeStyle = hue.water; c.fill(P.wet, 'evenodd'); c.lineJoin = 'round'; c.lineWidth = 1.6 * view.s; c.stroke(P.wet); c.lineWidth = Math.max(170, 1.2 * view.s); c.stroke(P.rivers);
  const far = set && !scores ? hue.faint : hue.ink;
  if (view.s < fine()) { if (scores) c.globalAlpha = .3; for (let pass = 0; pass < 2; pass++) { c.fillStyle = pass ? hue.ink : far; for (const b of see) { if ((set ? set.flag[b] : 1) !== pass) continue; const p = buildings(b); if (p) c.fill(p); } } c.globalAlpha = 1; }
  else if (!scores) { const n = 10, bins = [...Array(2 * n)].map(() => new Path2D()); for (const b of see) if (G.ok[b]) block(bins[(set && !set.flag[b] ? n : 0) + Math.min(n - 1, Math.floor(G.cov[b] * 1.45 * n))], b); bins.forEach((p, i) => { const t = (i % n + .35) / n; c.fillStyle = mix('#ffffff', i < n ? hue.ink : '#8f979d', i < n ? t * .92 : t * .6); c.fill(p, 'evenodd'); }); c.fillStyle = hue.park; c.fill(P.parks, 'evenodd'); c.fillStyle = hue.water; c.fill(P.wet, 'evenodd'); c.stroke(P.rivers); }
  c.setTransform(1, 0, 0, 1, 0, 0); label(c, view, cv.width, cv.height, ratio, set, big || 1); return { cv, view: { ...view }, w: pw, h: ph };
}
function label(c, view, cw, ch, r, set, big) {
  const X = x => (x - view.x) / view.s * r + cw / 2, Y = y => ch / 2 - (y - view.y) / view.s * r, boxes = [], fits = (x, y, w, h) => { for (const b of boxes) if (Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + h) / 2) return false; boxes.push([x, y, w, h]); return true; };
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const say = (t, x, y, font, px, fill, halo, turn) => { px *= r * big; c.font = font.replace('$', px); const w = c.measureText(t).width; if (x < -w || y < -px || x > cw + w || y > ch + px) return; const s = turn ? Math.abs(Math.sin(turn)) : 0; if (!fits(x, y, w * (1 - s) + px * s + 8 * r, w * s + px * (1 - s) + 4 * r)) return; c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.lineWidth = halo * r * big; c.strokeStyle = 'rgba(255,255,255,.94)'; if (halo) c.strokeText(t, 0, 0); c.fillStyle = fill; c.fillText(t, 0, 0); c.restore(); };
  const hoods = G.hoods.slice().sort((a, b) => (b[0] === place) - (a[0] === place) || b[3] - a[3]), low = view.s > 60 ? 1500 : view.s > 38 ? 700 : view.s > 22 ? 250 : 0;
  if (view.s < 95) for (const [n, x, y, ac] of hoods) { const me = n === place && !set; if (!me && ac < low) continue; if (set && line && inside(x, y) && view.s < 30) continue; say(n, X(x), Y(y), `${me ? 800 : 700} $px ${DISPLAY}`, me ? clamp(560 / view.s, 26, 44) : clamp(15 + Math.sqrt(ac) / 6 * 16 / view.s, 15, 25), me ? hue.ink : '#414b52', me ? 7 : 5); }
  if (view.s < 24) for (const [n, x, y] of G.places) say(n, X(x), Y(y), `italic 500 $px ${TEXT}`, 13, /Calumet|Promontory/.test(n) ? '#1d5a7a' : '#3f5a35', 3);
  for (const [n, x, y] of G.suburbs) say(n, X(x), Y(y), `500 $px ${TEXT}`, 13, '#6a747b', 0);
  say('Lake Michigan', X(112000 - (view.y - 55000) * .1), Y(clamp(view.y, 20000, 130000) + 500), `italic 500 $px ${TEXT}`, 16, '#1d5a7a', 0);
  if (view.s < 19) { // street names, one per stretch of screen
    const span = 430 * view.s, top = view.s < 8 ? 3 : 2, seen = new Set(), hw = cw / 2 / r * view.s, hh = ch / 2 / r * view.s;
    for (const i of G.major) { if (G.kind[i] || G.cls[G.nm[i]] > top) continue; const x = G.mid[4 * i], y = G.mid[4 * i + 1]; if (Math.abs(x - view.x) > hw || Math.abs(y - view.y) > hh) continue; const ux = G.mid[4 * i + 2], uy = G.mid[4 * i + 3], flatway = Math.abs(ux) > Math.abs(uy), t = flatway ? x : y, half = G.len[i] / 2, n = Math.round(t / span - .5) + .5; if (Math.abs(t - n * span) > half) continue; const id = G.nm[i] + '|' + n; if (seen.has(id)) continue; seen.add(id); let a = -Math.atan2(uy, ux); if (a > Math.PI / 2 + .01) a -= Math.PI; if (a <= -Math.PI / 2 - .01) a += Math.PI; say(G.names[G.nm[i]], X(x), Y(y), `600 $px ${TEXT}`, 11, '#2d353b', 3.5, a); }
  }
}
function inside(x, y) { const b = C.blockAt(G, x, y); return b >= 0 && line.set.flag[b]; }
function blit() {
  mc.setTransform(1, 0, 0, 1, 0, 0); mc.globalAlpha = 1; mc.fillStyle = hue.water; mc.fillRect(0, 0, map.width, map.height); mc.imageSmoothingQuality = 'medium';
  const put = (l, a) => { if (!l || a <= 0) return; const k = l.view.s / V.s, w = l.w * k, h = l.h * k, x = (l.view.x - V.x) / V.s + W / 2 - w / 2, y = H / 2 - (l.view.y - V.y) / V.s - h / 2; mc.globalAlpha = a; mc.drawImage(l.cv, Math.round(x * dpr * 4) / 4, Math.round(y * dpr * 4) / 4, w * dpr, h * dpr); };
  if (fade < 1) put(prev, 1); put(cur, fade < 1 ? ease(fade) : 1); mc.globalAlpha = 1;
}
function need() { if (V.s >= fine()) return; const w = W * .62 * V.s, h = H * .62 * V.s, l = []; for (const [x, y] of G.tiles) { const dx = Math.max(0, Math.abs(x * 8000 + 4000 - V.x) - 4600), dy = Math.max(0, Math.abs(y * 8000 + 4000 - V.y) - 4600); if (dx < w && dy < h) l.push([Math.hypot(dx, dy), x, y]); } l.sort((a, b) => a[0] - b[0]); l.forEach(c => cell(c[1], c[2])); }
function repaint(wait) { clearTimeout(timer); timer = setTimeout(() => { if (!G || !W) return; need(); const n = paint(V, line && line.set, W, H, dpr, PAD); if (fade >= 1) { prev = cur; } cur = n; painted = performance.now(); wake(); }, wait ?? 90); }
function crossfade() { prev = cur; cur = paint(V, line && line.set, W, H, dpr, PAD); fade = calm ? 1 : 0; wake(); }

/* ---------- the marker ---------- */
const X = x => (x - V.x) / V.s + W / 2, Y = y => H / 2 - (y - V.y) / V.s, ux = x => (x - W / 2) * V.s + V.x, uy = y => (H / 2 - y) * V.s + V.y;
const thick = r => 2.2 + 20 * Math.max(0, (r - .28) / .72) ** 1.7;
function marker(c, l, color, scale, grown, tx, ty) {
  const g = grown === undefined ? 1 : grown; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = color;
  for (const pts of l.loops) {
    const n = pts.length; if (n < 2) continue; const wide = i => { const p = pts[(i + n) % n]; if (p.r !== p.r) return 0; const t = g >= 1 ? 1 : ease((g * 1.22 - (i / n)) / .22); return 2.2 + (thick(p.r) - 2.2) * t; };
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], a = wide(i), b = wide(i + 1), x0 = tx(p.x), y0 = ty(p.y), x1 = tx(q.x), y1 = ty(q.y); if (!a && !b) continue; const w0 = a || b, w1 = b || a, k = Math.abs(w1 - w0) > 1 ? Math.ceil(Math.abs(w1 - w0) / 1.2) : 1; for (let j = 0; j < k; j++) { c.lineWidth = (w0 + (w1 - w0) * (j + .5) / k) * scale; c.beginPath(); c.moveTo(x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k); c.lineTo(x0 + (x1 - x0) * (j + 1) / k, y0 + (y1 - y0) * (j + 1) / k); c.stroke(); } }
    c.save(); c.setLineDash([1, 7 * scale]); c.lineWidth = 3 * scale; c.beginPath(); for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; if (p.r === p.r && q.r === q.r) continue; c.moveTo(tx(p.x), ty(p.y)); c.lineTo(tx(q.x), ty(q.y)); } c.stroke(); c.restore(); // lake, river or city limit: nothing to compare
  }
}
function outline(c, l, color, w, dash, tx, ty) { c.save(); c.strokeStyle = color; c.lineWidth = w; c.lineJoin = 'round'; c.setLineDash(dash || []); c.beginPath(); for (const pts of l.loops) { pts.forEach((p, i) => i ? c.lineTo(tx(p.x), ty(p.y)) : c.moveTo(tx(p.x), ty(p.y))); c.closePath(); } c.stroke(); c.restore(); }
function draw() {
  ic.setTransform(dpr, 0, 0, dpr, 0, 0); ic.clearRect(0, 0, W, H);
  if (hover && line) lens(hover);
  if (morph) { const { a, b, t } = morph, e = ease(t); ic.beginPath(); for (let i = 0; i < a.length; i += 2) ic.lineTo(X(a[i] + (b[i] - a[i]) * e), Y(a[i + 1] + (b[i + 1] - a[i + 1]) * e)); ic.closePath(); ic.lineJoin = 'round'; ic.strokeStyle = '#fff'; ic.lineWidth = 6; ic.stroke(); ic.strokeStyle = hue.mark; ic.lineWidth = 3; ic.stroke(); }
  else if (line) { outline(ic, line, '#fff', 6, null, X, Y); marker(ic, line, hue.mark, 1, grow, X, Y); }
  if (showOld && old) { outline(ic, old, '#fff', 7, null, X, Y); outline(ic, old, hue.ink, 3, [9, 6], X, Y); }
  if (showCut && cut) { outline(ic, cut, '#fff', 7, null, X, Y); marker(ic, cut, hue.cut, .62, 1, X, Y); }
  const free = pencil || (corners && [...corners, ...(cursor ? [cursor] : [])]);
  if (free && free.length) { ic.lineJoin = ic.lineCap = 'round'; ic.beginPath(); free.forEach((p, i) => i ? ic.lineTo(X(p[0]), Y(p[1])) : ic.moveTo(X(p[0]), Y(p[1]))); ic.strokeStyle = '#fff'; ic.lineWidth = 7; ic.stroke(); ic.strokeStyle = hue.mark; ic.lineWidth = 3.5; ic.stroke(); const s = free[0]; ic.beginPath(); ic.arc(X(s[0]), Y(s[1]), 7, 0, 7); ic.fillStyle = '#fff'; ic.fill(); ic.lineWidth = 3; ic.stroke(); if (corners) for (const p of corners.slice(1)) { ic.beginPath(); ic.arc(X(p[0]), Y(p[1]), 4, 0, 7); ic.fillStyle = hue.mark; ic.fill(); } }
  if (street && !(hover && line)) { ic.font = `600 14px ${TEXT}`; ic.textBaseline = 'alphabetic'; ic.lineJoin = 'round'; const w = ic.measureText(street.t).width, x = clamp(street.x + 14, 6, W - w - 6), y = Math.max(18, street.y - street.up); ic.textAlign = 'left'; ic.lineWidth = 5; ic.strokeStyle = '#fff'; ic.strokeText(street.t, x, y); ic.fillStyle = hue.ink; ic.fillText(street.t, x, y); }
}
function nameStreet(x, y, touch) { // tells whoever draws which street they are on
  const i = V.s < 30 && !(hover && line) ? C.streetAt(G, ux(x), uy(y), Math.min(260, 13 * V.s)) : -1, t = i < 0 ? '' : G.kind[i] === 3 ? 'Rail line' : G.names[G.nm[i]]; street = t ? { t, x, y, up: touch ? 54 : 16 } : null;
}
function lens(p) { // what is being compared at this point: the walk on each side
  const r = C.WALK / V.s, x = X(p.x), y = Y(p.y); ic.save(); ic.beginPath(); ic.arc(x, y, r, 0, 7); ic.clip(); ic.fillStyle = 'rgba(255,106,19,.20)'; ic.fillRect(x - r, y - r, 2 * r, 2 * r); ic.beginPath(); for (const pts of line.loops) { pts.forEach((q, i) => i ? ic.lineTo(X(q.x), Y(q.y)) : ic.moveTo(X(q.x), Y(q.y))); ic.closePath(); } ic.fillStyle = '#fff'; ic.globalCompositeOperation = 'destination-out'; ic.fill('evenodd'); ic.globalCompositeOperation = 'source-over'; ic.fillStyle = 'rgba(20,23,26,.16)'; ic.fill('evenodd'); ic.restore(); ic.beginPath(); ic.arc(x, y, r, 0, 7); ic.strokeStyle = hue.ink; ic.lineWidth = 1.5; ic.stroke();
}

/* ---------- one clock for everything that moves ---------- */
let awake = 0, last = 0, fly = null;
function wake() { if (!awake) { awake = requestAnimationFrame(tick); last = performance.now(); } }
function tick(now) {
  const dt = Math.min(60, now - last); last = now; awake = 0; let more = false;
  if (fly) { fly.t += dt / fly.ms; const e = ease(fly.t), z = Math.log(fly.a.s) + (Math.log(fly.b.s) - Math.log(fly.a.s)) * e; V = { x: fly.a.x + (fly.b.x - fly.a.x) * e, y: fly.a.y + (fly.b.y - fly.a.y) * e, s: Math.exp(z) }; if (fly.t >= 1) { V = { ...fly.b }; fly = null; repaint(0); } else { more = true; if (now - painted > 260) repaint(0); } }
  if (fade < 1) { fade = Math.min(1, fade + dt / 420); more = more || fade < 1; }
  if (morph) { morph.t += dt / 520; if (morph.t >= 1) { morph = null; } more = true; } else if (grow < 1) { grow = Math.min(1, grow + dt / 1500); more = true; }
  blit(); draw(); if (more) { awake = requestAnimationFrame(tick); }
}
function go(x, y, s, ms) { const b = { x, y, s: clamp(s, 2.2, 190) }; if (calm || !ms) { V = b; fly = null; repaint(0); } else { fly = { a: { ...V }, b, t: 0, ms }; } wake(); }
function moved() { hover = street = null; tip(); blit(); wake(); repaint(performance.now() - painted > 300 ? 0 : 80); }

/* ---------- reading a drawing ---------- */
const hint = $('#hint'); let hintT = 0; function tell(t, ms) { hint.textContent = t; hint.classList.toggle('on', !!t); clearTimeout(hintT); if (t) hintT = setTimeout(() => hint.classList.remove('on'), ms || 3400); }
function simplify(p, tol) { if (p.length < 3) return p; const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], L = Math.hypot(dx, dy) || 1; for (let i = a + 1; i < b; i++) { const d = L > 1 ? Math.abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / L : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > m) { m = d; k = i; } } if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]); }
function resample(p, n) { const d = [0]; for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; d.push(d[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const out = []; let k = 0; for (let i = 0; i < n; i++) { const t = d[p.length] * i / n; while (d[k + 1] < t) k++; const a = p[k], b = p[(k + 1) % p.length], f = (t - d[k]) / (d[k + 1] - d[k] || 1); out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } return out; }
const signed = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function take(points) { // points: the closed loop someone drew, in feet
  const p = simplify(points, V.s * 1.5); if (p.length < 3) return tell('Draw a loop around the place'); const set = C.fromPolygon(G, p.flat());
  if (!set || set.streets < 4) return tell('Draw a bigger loop, at least a few blocks across'); if (set.area > .3 * 6.5e9) return tell('That is a third of the city. Draw something smaller'); adopt(set, p);
}
function adopt(set, from, who) {
  run++; whose = who || 'Your line'; line = C.readLine(G, set); cut = old = beats = null; showCut = showOld = false; hover = null; tip(); press(); sample = [];
  const to = line.loops[0].map(q => [q.x, q.y]); body.dataset.state = 'reading';
  if (from && !calm) { let a = resample(from, 260), b = resample(to, 260); if (signed(a) * signed(b) < 0) a.reverse(); let best = 0, bd = 1e18; for (let i = 0; i < 260; i += 5) { let d = 0; for (let j = 0; j < 260; j += 20) d += Math.hypot(a[j][0] - b[(i + j) % 260][0], a[j][1] - b[(i + j) % 260][1]); if (d < bd) { bd = d; best = i; } } b = b.map((_, i) => b[(i + best) % 260]); morph = { a: a.flat(), b: b.flat(), t: 0 }; } else morph = null;
  grow = calm ? 1 : 0; crossfade(); repaint(700); compare(line, calm ? 0 : 2050);
}
function compare(l, wait) { // the same shape elsewhere, a little per frame
  const me = run, t0 = performance.now(), it = C.trials(G, l, 200, 11); let r = { value: [], done: false };
  const step = () => { if (me !== run) return; const end = performance.now() + 7; while (!r.done && performance.now() < end) r = it.next(); if (r.done && performance.now() - t0 >= wait) { sample = r.value; beats = sample.length >= 40 ? sample.filter(v => v < l.score).length / sample.length : null; result(); } else setTimeout(step, r.done ? 60 : 0); }; step();
}
function redo(from, to, stroke) { // a stroke from the line back to the line replaces that part of it
  const main = line.loops[0].map(q => [q.x, q.y]), n = main.length, a = near(main, from), b = near(main, to); if (a === b) return false; const part = (i, j) => { const o = []; for (let k = i; ; k = (k + 1) % n) { o.push(main[k]); if (k === j) break; } return o; };
  const p1 = part(a, b), p2 = part(b, a), off = (p) => { let s = 0; const q = resample([...p, ...p.slice().reverse()], 60).slice(0, 30); for (const z of q) { let m = 1e18; for (const w of stroke) m = Math.min(m, (w[0] - z[0]) ** 2 + (w[1] - z[1]) ** 2); s += Math.sqrt(m); } return s; };
  take(off(p1) < off(p2) ? [...stroke, ...p2] : [...stroke.slice().reverse(), ...p1]); return true;
}
const near = (pts, p) => { let b = 0, d = 1e18; pts.forEach((q, i) => { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (e < d) { d = e; b = i; } }); return b; };
const onLine = (x, y, r) => { if (!line) return null; let best = null, d = r * r; for (const pts of line.loops) for (const p of pts) { const e = (X(p.x) - x) ** 2 + (Y(p.y) - y) ** 2; if (e < d) { d = e; best = p; } } return best; };

/* ---------- the panel ---------- */
const names = () => mode === 'real' ? C.NAMES : ['Overall score'], pct = v => Math.round(v * 100);
function why(s) {
  if (s.r < .56) return 'About the same on both sides'; if (s.park > .42) return s.parkIn > .42 ? 'Park on both sides' : 'Park on the far side'; if (s.parkIn > .42) return 'Park on the near side'; const top = s.d.map((v, k) => [Math.abs(v), k, v]).filter(t => G.on[t[1]]).sort((a, b) => b[0] - a[0]);
  if (G.K === 1) { const v = top[0][2] * G.sd[0]; return `Scores ${v > 0 ? 'drop' : 'rise'} ${Math.abs(v).toFixed(1)} points outside`; }
  const [a, b] = top, A = names()[a[1]], w = v => v > 0 ? 'falls' : 'rises'; if (!b || b[0] < a[0] * .55) return `${A} ${w(a[2])} outside`; const B = names()[b[1]]; return a[2] * b[2] > 0 ? `${A} and ${B.toLowerCase()} ${a[2] > 0 ? 'fall' : 'rise'} outside` : `${A} ${w(a[2])}, ${B.toLowerCase()} ${w(b[2])} outside`;
}
function result() {
  body.dataset.state = 'result'; address(code(line)); const b = beats, alone = quality >= 0 ? ` By ${names()[quality].toLowerCase()} alone.` : '';
  const it = whose.toLowerCase(), v = b === null ? line.score * 1.6 - .45 : b; $('#b-1920').hidden = whose !== 'Your line';
  $('#verdict').textContent = v >= .8 ? `The blocks change at ${it}.` : v >= .55 ? `The blocks change along much of ${it}.` : v >= .3 ? `The blocks half agree with ${it}.` : `The blocks hardly notice ${it}.`;
  $('#compare').innerHTML = b === null ? 'This shape is too large to compare with other parts of the city.' + esc(alone) : `Block design changes more here than at <b>${pct(b)}\u00a0of\u00a0100</b> lines of the same shape put down elsewhere in Chicago.${esc(alone)}${G.K > 1 && quality < 0 ? ` ${esc(names()[most()])} changes most.` : ''}`; strip();
  const st = C.stretches(G, line).filter(s => s.name || s.len > 1200), hi = st.filter(s => s.r >= .62).slice(0, 3), lo = st.filter(s => s.r < .62).slice(-3).reverse(), row = (s, i, t) => `<li><button data-s="${t}${i}"><span>${esc(s.name || C.unnamed(G, s))}</span><i style="--h:${thick(s.r).toFixed(1)}px"></i><small>${esc(s.side)} edge. ${esc(why(s))}</small></button></li>`;
  $('#thick').innerHTML = hi.map((s, i) => row(s, i, 'h')).join('') || '<li class="small">Nowhere on this line</li>'; $('#thin').innerHTML = lo.map((s, i) => row(s, i, 'l')).join('') || '<li class="small">Nowhere on this line</li>';
  $('#where').onclick = e => { const k = e.target.closest('button')?.dataset.s; if (!k) return; const s = (k[0] === 'h' ? hi : lo)[+k.slice(1)], p = s.pts[s.pts.length >> 1]; hover = p; go(p.x, p.y, Math.min(V.s, 11), 700); setTimeout(() => { hover = p; showTip(p); wake(); }, calm ? 0 : 760); if (innerWidth < 860) stage.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); };
  $('#social').hidden = !lo.length; bars(); facts(); $('#said').textContent = said();
}
const most = () => line.abs.map((v, k) => [k === G.skip ? -1 : v, k]).sort((a, b) => b[0] - a[0])[0][1];
function strip() {
  const el = $('#strip'); el.hidden = beats === null; if (beats === null) return; const w = Math.max(240, el.clientWidth), a = Math.min(sample[0], line.score, old ? old.score : 1) - .02, z = Math.max(sample[sample.length - 1], line.score, old ? old.score : 0) + .02, x = v => 6 + (v - a) / (z - a) * (w - 12), me = x(line.score), side = me > w * .6 ? 'end' : 'start', sh = side === 'end' ? -10 : 10;
  el.innerHTML = `<svg viewBox="0 0 ${w} 74" role="img" aria-label="${esc(whose)} among ${sample.length} lines of the same shape"><path d="${sample.map(v => `M${x(v).toFixed(1)} 30V54`).join('')}" stroke="${hue.ink}" stroke-opacity=".28" stroke-width="1.6"/>${old && showOld ? `<path d="M${x(old.score)} 24V58" stroke="${hue.ink}" stroke-width="3"/>` : ''}<path d="M${me} 14V60" stroke="${hue.mark}" stroke-width="7"/><text x="${me + sh}" y="22" text-anchor="${side}">${esc(whose.toLowerCase().replace('the ', ''))}</text><text x="6" y="71">changes less</text><text x="${w - 6}" y="71" text-anchor="end">changes more</text></svg>`;
}
function bars() {
  $('#qual').hidden = G.K === 1; if (G.K === 1) return; const on = quality < 0 ? null : quality, o = line.abs.map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]), top = o[0][0] || 1;
  $('#bars').innerHTML = o.map(([v, k]) => { const p = line.diff[k] * G.sd[k]; return `<button data-k="${k}" aria-pressed="${on === k}"${G.skip === k ? ' disabled' : ''}><span>${esc(C.NAMES[k])}</span><i style="--w:${Math.max(2, v / top * 100).toFixed(0)}%"></i><small>${Math.abs(p) < .5 ? 'even' : Math.abs(p).toFixed(1) + (p > 0 ? ' higher inside' : ' lower inside')}</small></button>`; }).join('');
}
function facts() {
  const { inside: a, outside: b } = C.ground(G, line), n = (v, f) => v === v ? f(v) : 'no data', R = [['Size', v => v.toFixed(1) + ' acres', 'acres'], ['Buildings', v => String(Math.round(v)), 'buildings'], ['Ground covered', v => Math.round(v) + '%', 'covered'], ['Height', v => v.toFixed(1) + ' stories', 'stories'], ['Average year built', v => String(Math.round(v)), 'year']];
  $('#facts tbody').innerHTML = R.map(([t, f, k]) => `<tr><td>${t}</td><td>${n(a[k], f)}</td><td>${n(b[k], f)}</td></tr>`).join('');
}
function said() {
  const o = []; if (showOld && old) { const c = C.areaLike(G, line.set).ca, v = sample.length ? pct(sample.filter(v => v < old.score).length / sample.length) : null; o.push(`Dashed: the official line of community area ${c}, ${G.ca[c]}.` + (v === null ? '' : ` It would rank above ${v} of 100.`)); }
  if (showCut && cut) { let add = 0, drop = 0; for (let g = 0; g < G.ng; g++) { if (cut.set.inG[g] && !line.set.inG[g]) add++; if (!cut.set.inG[g] && line.set.inG[g]) drop++; } o.push(add + drop ? `Blue: the strongest edge the blocks could draw within 1,000 feet of it. That adds ${add} street blocks and drops ${drop}.` : 'The blocks would draw the same line.'); }
  return o.join(' ');
}
function press() { $('#b-cut').setAttribute('aria-pressed', showCut); $('#b-1920').setAttribute('aria-pressed', showOld); }
function rescore() { C.use(G, G.K === 1 ? [true] : G.raw.map((_, k) => quality >= 0 ? k === quality : k !== G.skip)); if (!line) { if (scores) repaint(0); return; } run++; C.score(G, line); if (old) C.score(G, old); if (cut) { cut = C.readLine(G, C.redraw(G, line)); } grow = calm ? 1 : .0; compare(line, calm ? 0 : 900); if (scores) repaint(0); wake(); }
function reset() { run++; address(''); line = cut = old = null; pencil = corners = morph = hover = null; showCut = showOld = false; tip(); press(); body.dataset.state = 'ask'; crossfade(); }
function ask(n) { place = n; $('#place').textContent = n; const h = G.hoods.find(h => h[0] === n); reset(); if (h) go(h[1] + (n === 'Hyde Park' ? -600 : 0), h[2] + (n === 'Hyde Park' ? 700 : 0), scaleFor(h[3]), 1100); }
const scaleFor = ac => clamp(Math.sqrt(ac * 43560) * 2.1 / Math.min(W, H), 11, 24);
function official() { const h = G.hoods.find(h => h[0] === place); let c = G.ca.indexOf(place); if (c < 1 && h) { const b = C.blockAt(G, h[1], h[2]); c = b >= 0 ? G.caOf[b] : -1; } if (c < 1) return; const set = C.fromArea(G, c); adopt(set, null, 'The official line'); fit(line); }
function fit(l) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of l.loops[0]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } const s = Math.max((x1 - x0) / (W * .74), (y1 - y0) / (H * .74)); if (s > V.s || x0 < ux(0) || x1 > ux(W) || y0 < uy(H) || y1 > uy(0)) go((x0 + x1) / 2, (y0 + y1) / 2, Math.max(s, 9), 900); }

/* ---------- pointing ---------- */
const tipEl = $('#tip'); function tip() { tipEl.style.display = 'none'; }
function showTip(p) { const x = X(p.x), y = Y(p.y), nm = p.edge === 'lake' ? 'Lakefront' : p.edge === 'limit' ? 'City limit' : p.edge === 'water' ? 'Water' : p.kind === 3 ? 'Rail line' : p.kind === 2 ? 'Alley' : G.names[p.name] || C.unnamed(G, { park: p.park, parkIn: p.parkIn, pts: [p] }); tipEl.innerHTML = `<b>${esc(nm)}</b>${p.open ? 'No blocks to compare on the other side' : `Bigger change than ${pct(p.r)} of 100 similar streets<br>${esc(why({ r: p.r, park: p.park, parkIn: p.parkIn, d: p.d }))}`}`; tipEl.style.display = 'block'; const w = tipEl.offsetWidth, h = tipEl.offsetHeight; tipEl.style.left = clamp(x + 18, 8, W - w - 8) + 'px'; tipEl.style.top = clamp(y - h - 16, 8, H - h - 8) + 'px'; }
const at = e => { const r = ink.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const fingers = new Map(); let drag = null, pinch = null, spare = false;
ink.addEventListener('contextmenu', e => e.preventDefault());
ink.addEventListener('pointerdown', e => {
  if (!G) return; const [x, y] = at(e); fingers.set(e.pointerId, [x, y]); try { ink.setPointerCapture(e.pointerId); } catch (_) { } tell('');
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, v: { ...V } }; pencil = drag = null; wake(); return; }
  if (tool === 'move' || spare || e.button) { drag = { x, y, v: { ...V } }; ink.classList.add('moving'); fly = null; return; }
  const w = [ux(x), uy(y)]; if (corners) { drag = { corner: 1, x, y }; return; } hover = null; tip(); pencil = [w]; drag = { x, y, pen: 1, on: onLine(x, y, 15) }; wake();
});
ink.addEventListener('pointermove', e => {
  if (!G) return; const [x, y] = at(e); if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], s = clamp(pinch.v.s * pinch.d / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), 2.2, 190), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, wx = (pinch.x - W / 2) * pinch.v.s + pinch.v.x, wy = (H / 2 - pinch.y) * pinch.v.s + pinch.v.y; V = { s, x: wx - (mx - W / 2) * s, y: wy - (H / 2 - my) * s }; moved(); return; }
  if (drag && drag.v) { V = { s: drag.v.s, x: drag.v.x - (x - drag.x) * drag.v.s, y: drag.v.y + (y - drag.y) * drag.v.s }; moved(); return; }
  if (pencil && drag) { for (const q of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) { const [a, b] = at(q), l = pencil[pencil.length - 1], w = [ux(a), uy(b)]; if (Math.hypot(w[0] - l[0], w[1] - l[1]) > 2.2 * V.s) pencil.push(w); } nameStreet(x, y, e.pointerType !== 'mouse'); wake(); return; }
  if (corners) { cursor = [ux(x), uy(y)]; nameStreet(x, y); wake(); return; }
  const p = body.dataset.state === 'result' && e.pointerType === 'mouse' ? onLine(x, y, 16) : null; ink.classList.toggle('near', !!p && tool === 'draw'); if (p !== hover) { hover = p; if (p) showTip(p); else tip(); wake(); }
  if (e.pointerType === 'mouse' && tool === 'draw') { const was = street && street.t; nameStreet(x, y); if (street || was) wake(); }
});
function up(e) {
  const n = fingers.size; fingers.delete(e.pointerId); ink.classList.remove('moving'); if (pinch) { if (!fingers.size) pinch = null; return; } if (n > 1) return; const [x, y] = at(e), d = drag; drag = null; if (!d) return;
  if (d.v) { repaint(0); return; }
  if (d.corner) { const w = [ux(x), uy(y)], s = corners[0]; if (corners.length > 2 && Math.hypot(X(s[0]) - x, Y(s[1]) - y) < (e.pointerType === 'mouse' ? 16 : 28)) { const p = corners; corners = null; cursor = null; take(p); } else corners.push(w); wake(); return; }
  const p = pencil; pencil = null; if (e.pointerType !== 'mouse') street = null; if (!p) return; const far = Math.max(...p.map(q => Math.hypot(X(q[0]) - d.x, Y(q[1]) - d.y)));
  if (far < 6) { if (d.on && body.dataset.state === 'result') { hover = d.on; showTip(d.on); wake(); return; } corners = [p[0]]; cursor = null; tell('Click each corner. Close the shape at the first point, or press Enter', 5200); wake(); return; }
  const end = onLine(x, y, 26); if (d.on && end && far > 26 && Math.hypot(x - d.x, y - d.y) > 24) { if (redo([d.on.x, d.on.y], [end.x, end.y], [[d.on.x, d.on.y], ...p, [end.x, end.y]])) return; }
  take(p); wake();
}
ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); if (!fingers.size) pinch = null; pencil = drag = null; wake(); }); ink.addEventListener('pointerleave', () => { if (street && !drag) { street = null; wake(); } if (!drag && !corners && hover && body.dataset.state === 'result') { hover = null; tip(); wake(); } });
ink.addEventListener('dblclick', () => { if (corners && corners.length > 2) { const p = corners; corners = null; cursor = null; take(p); } });
ink.addEventListener('wheel', e => { if (!G) return; e.preventDefault(); const [x, y] = at(e), k = Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * (e.ctrlKey ? .009 : .0022)); zoom(k, x, y); }, { passive: false });
function zoom(k, x, y) { const s = clamp(V.s * k, 2.2, 190), wx = ux(x), wy = uy(y); fly = null; V = { s, x: wx - (x - W / 2) * s, y: wy - (H / 2 - y) * s }; moved(); }
ink.addEventListener('keydown', e => { const d = 90 * V.s, k = e.key; if (k === 'Escape') { corners = pencil = cursor = null; tell(''); wake(); } else if (k === 'Enter' && corners && corners.length > 2) { const p = corners; corners = null; cursor = null; take(p); } else if (k === '+' || k === '=') zoom(.8, W / 2, H / 2); else if (k === '-') zoom(1.25, W / 2, H / 2); else if (k.startsWith('Arrow')) { V.x += k === 'ArrowRight' ? d : k === 'ArrowLeft' ? -d : 0; V.y += k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0; moved(); } else return; e.preventDefault(); });
addEventListener('keydown', e => { if (e.code === 'Space' && e.target === ink) { spare = true; ink.classList.add('move'); e.preventDefault(); } }); addEventListener('keyup', e => { if (e.code === 'Space') { spare = false; if (tool === 'draw') ink.classList.remove('move'); } });
const setTool = t => { tool = t; $('#t-draw').setAttribute('aria-pressed', t === 'draw'); $('#t-move').setAttribute('aria-pressed', t === 'move'); ink.classList.toggle('move', t === 'move'); corners = null; wake(); };
$('#t-draw').onclick = () => setTool('draw'); $('#t-move').onclick = () => setTool('move'); $('#z-in').onclick = () => go(V.x, V.y, V.s / 1.6, 260); $('#z-out').onclick = () => go(V.x, V.y, V.s * 1.6, 260);
$('#t-score').onclick = e => { scores = !scores; e.currentTarget.setAttribute('aria-pressed', scores); $('#ramp').hidden = !scores; crossfade(); };
$('#b-old').onclick = official; $('#b-again').onclick = reset; $('#pick').onchange = e => ask(e.target.value);
$('#b-cut').onclick = () => { if (!cut) cut = C.readLine(G, C.redraw(G, line)); showCut = !showCut; press(); $('#said').textContent = said(); wake(); };
$('#b-1920').onclick = () => { if (!old) old = C.readLine(G, C.fromArea(G, C.areaLike(G, line.set).ca)); showOld = !showOld; press(); $('#said').textContent = said(); strip(); wake(); };
$('#bars').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k === undefined) return; quality = quality === +k ? -1 : +k; rescore(); };
$('#novar').onchange = e => { G.skip = e.target.checked ? 1 : -1; if (quality === 1) quality = -1; rescore(); };

/* ---------- a picture to keep, a link to send ---------- */
function picture() {
  const w = 1600, h = 1000, k = 2, foot = 150, mh = h - foot; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of line.loops[0]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const s = Math.max((x1 - x0) / (w * .62), (y1 - y0) / (mh * .82), 6), v = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s }, base = paint(v, line.set, w, mh, k, 0, 1.15), cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k; const c = cv.getContext('2d'); c.drawImage(base.cv, 0, 0); c.setTransform(k, 0, 0, k, 0, 0); c.save(); c.beginPath(); c.rect(0, 0, w, mh); c.clip(); const tx = x => (x - v.x) / s + w / 2, ty = y => mh / 2 - (y - v.y) / s; outline(c, line, '#fff', 8, null, tx, ty); marker(c, line, hue.mark, 1.3, 1, tx, ty); if (showCut && cut) marker(c, cut, hue.cut, .8, 1, tx, ty); if (showOld && old) outline(c, old, hue.ink, 3.5, [11, 7], tx, ty); c.restore();
  c.fillStyle = hue.water; c.fillRect(0, mh, w, foot); c.fillStyle = hue.ink; c.textBaseline = 'alphabetic'; c.font = `800 58px ${DISPLAY}`; c.fillText($('#verdict').textContent, 40, mh + 72); c.font = `500 23px ${TEXT}`; c.fillText($('#compare').textContent, 40, mh + 114); c.textAlign = 'right'; c.font = `500 19px ${TEXT}`; c.fillText('Draw a neighborhood', w - 40, mh + 44); c.fillText('Omid Mansourihanis, Texas Tech University', w - 40, mh + 72); if (mode !== 'real') { c.textAlign = 'left'; c.font = `600 20px ${TEXT}`; const t = 'Preview scores, not for sharing', q = c.measureText(t).width; c.fillStyle = '#fff'; c.fillRect(24, 24, q + 32, 44); c.fillStyle = hue.ink; c.fillText(t, 40, 53); } return cv;
}
$('#b-save').onclick = async () => { const b = await new Promise(r => picture().toBlob(r, 'image/png')); save('my-chicago-neighborhood.png', b); };
async function save(name, blob) { let d = null; if (window.claude && claude.use) try { d = await claude.use('downloads'); } catch (_) { } if (d) { try { await d.save({ filename: name, data: blob }); } catch (_) { tell('The picture was not saved'); } return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const U = 40, two = v => (v + 648).toString(36).padStart(2, '0'), three = v => Math.max(0, v).toString(36).padStart(3, '0'); // a line as letters and digits only, in steps of 40 feet, so the link survives any mail program
function code(l) { // as short as possible, as long as the link brings back the same blocks, give or take a sliver
  let best = '', miss = 1e9; for (const tol of [60, 30, 15]) { const t = encode(l, tol), q = C.fromPolygon(G, decode(t).flat()); let d = 0; if (q) for (let i = 0; i < G.n; i++) d += q.flag[i] !== l.set.flag[i]; if (q && d < miss) { best = t; miss = d; } if (!miss) break; } return best;
}
function encode(l, tol) {
  const p = simplify(l.loops[0].map(q => [q.x, q.y]), tol).map(q => [Math.round(q[0] / U), Math.round(q[1] / U)]); let [a, b] = p[0], s = three(a) + three(b);
  for (const [x, y] of p.slice(1)) { const n = Math.ceil(Math.max(Math.abs(x - a), Math.abs(y - b)) / 640) || 1, a0 = a, b0 = b; for (let i = 1; i <= n; i++) { const u = Math.round(a0 + (x - a0) * i / n), v = Math.round(b0 + (y - b0) * i / n); s += two(u - a) + two(v - b); a = u; b = v; } } return s;
}
function decode(t) { let a = parseInt(t.slice(0, 3), 36), b = parseInt(t.slice(3, 6), 36); const o = [[a * U, b * U]]; for (let i = 6; i + 4 <= t.length; i += 4) { a += parseInt(t.slice(i, i + 2), 36) - 648; b += parseInt(t.slice(i + 2, i + 4), 36) - 648; o.push([a * U, b * U]); } return o; }
let mine = ''; // the last address this page set itself
function address(s) { mine = s ? '#line-' + s : ''; try { if (framed) location.hash = mine; else history.replaceState(null, '', location.pathname + location.search + mine); } catch (_) { } }
function arrive(h) { const m = /^#line-([a-z0-9]{18,})$/.exec(h || ''); if (!m) return false; const q = C.fromPolygon(G, decode(m[1]).flat()); if (!q || q.streets < 4) return false; adopt(q, null); fit(line); return true; }
addEventListener('hashchange', () => { if (G && location.hash !== mine) arrive(location.hash); });
if (!framed && location.protocol.startsWith('http')) { $('#b-link').hidden = false; $('#b-link').onclick = async () => { try { await navigator.clipboard.writeText(location.href); tell('Link copied. It opens with this line drawn'); } catch (_) { tell('The link is in the address bar'); } }; }

/* ---------- loading the real scores ---------- */
function useScores(cols, real) { mode = real ? 'real' : 'draft'; quality = -1; G.skip = -1; $('#novar').checked = false; C.setScores(G, cols, real ? C.NAMES : ['Overall score']); wet(); }
const KEEP = 'draw-a-neighborhood-scores', shelf = { get() { try { return JSON.parse(localStorage.getItem(KEEP)); } catch (_) { return null; } }, set(v) { try { v ? localStorage.setItem(KEEP, JSON.stringify(v)) : localStorage.removeItem(KEEP); return true; } catch (_) { return false; } } };
const unpackScores = async s => { const u = await C.unpack(s.d); return s.mode === 'real' ? s.lo.map((lo, k) => Float32Array.from({ length: G.n }, (_, i) => { const v = u[k * G.n + i]; return v === 255 ? NaN : lo + (s.hi[k] - lo) * v / 254; })) : [Float32Array.from(u, v => v < 7 ? s.mid[v] : NaN)]; };
async function packScores() { const { u, lo, hi } = packed(), z = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = ''; for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192)); return { mode: 'real', lo, hi, d: btoa(s) }; }
function loaded(hit, m, kept) { $('#draft p').innerHTML = `<b>${hit.toLocaleString('en-US')} blocks loaded</b>, all seven qualities, mean overall score ${m.toFixed(1)}.${kept ? ' Kept in this browser only. Anyone else who opens this page still sees the preview.' : ''}`; $('#b-file').hidden = true; $('#b-forget').hidden = !kept; $('#b-bake').hidden = !document.getElementById('f-scores') || framed; }
const meanOf = cols => { let s = 0, c = 0; for (let i = 0; i < G.n; i++) if (G.ok[i]) { for (const v of cols) s += v[i]; c++; } return [c, s / c / cols.length]; };
async function csv(file) {
  const d = $('#draft p'); d.textContent = 'Reading ' + file.name; try { const { cols } = C.readCSV(G, await file.text()); useScores(cols, true); const [hit, m] = meanOf(cols); loaded(hit, m, shelf.set(await packScores())); reset(); repaint(0); }
  catch (e) { d.textContent = e.message; }
}
$('#b-file').onclick = () => $('#file').click(); $('#file').onchange = e => e.target.files[0] && csv(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) body.classList.remove('drop'); }); addEventListener('drop', e => { e.preventDefault(); body.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f && G) csv(f); });
function packed() { // seven bytes a block, 255 for none
  const lo = G.raw.map(c => c.reduce((a, v) => v < a ? v : a, 1e9)), hi = G.raw.map(c => c.reduce((a, v) => v > a ? v : a, -1e9)), u = new Uint8Array(G.n * 7); for (let k = 0; k < 7; k++) for (let i = 0; i < G.n; i++) u[k * G.n + i] = G.ok[i] ? Math.round((G.raw[k][i] - lo[k]) / (hi[k] - lo[k]) * 254) : 255; return { u, lo, hi };
}
async function bake() { const j = JSON.stringify(await packScores()), a = SOURCE.indexOf('id="f-scores">') + 14, b = SOURCE.indexOf('</' + 'script>', a); save('draw-a-neighborhood.html', new Blob(['<!DOCTYPE html>\n' + SOURCE.slice(0, a) + j + SOURCE.slice(b)], { type: 'text/html' })); }
$('#b-bake').onclick = bake; $('#b-forget').onclick = () => { shelf.set(null); location.reload(); }; const SOURCE = document.getElementById('f-scores') ? document.documentElement.outerHTML : '';

/* ---------- start ---------- */
function size() { const r = stage.getBoundingClientRect(); W = Math.round(r.width); H = Math.round(r.height); dpr = Math.min(2, window.devicePixelRatio || 1); for (const c of [map, ink]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } if (G) { blit(); draw(); repaint(0); if (body.dataset.state === 'result') strip(); } }
async function start(was) {
  size(); const [j, s] = await Promise.all([load('chicago'), load('scores'), document.fonts ? Promise.all([document.fonts.load(`800 30px ${DISPLAY}`), document.fonts.load(`600 11px ${TEXT}`)]).catch(() => { }) : 0]);
  const g = await C.readCity(j); g.tiles = j.tiles; G = g; const own = s.mode === 'real' ? null : shelf.get(), cols = await unpackScores(own || s);
  useScores(cols, !!own || s.mode === 'real'); shapes(); $('#draft').hidden = s.mode === 'real'; if (own) loaded(...meanOf(cols), true);
  $('#pick').innerHTML = G.hoods.map(h => h[0]).sort().map(n => `<option${n === place ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const h = G.hoods.find(h => h[0] === place); V = { x: h[1] - 600, y: h[2] + 700, s: clamp(15200 / H, 13, 24) }; repaint(0); body.classList.add('ready');
  if (!arrive(location.hash) && was && was.line) arrive('#line-' + was.line);
}
new ResizeObserver(() => size()).observe(stage); 
const boot = d => start(d).catch(e => { $('#wait').textContent = 'The map did not load. ' + e.message; }), hot = window.claude && window.claude.hot; // a new version of a hosted page keeps the line that is on screen
if (hot && hot.ready) { hot.snapshot(() => ({ line: line ? code(line) : '' })); hot.ready(boot); } else boot((hot && hot.data) || {});
globalThis.Draw = { get G() { return G; }, get V() { return V; }, get line() { return line; }, get beats() { return beats; }, take, official, ask, go, X, Y, code, decode };
}
