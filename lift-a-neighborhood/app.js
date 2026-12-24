/* Lift a neighborhood: the page. The numbers come from core.js, the threads from piece.js, the picture from engine.js. */
(function () {
'use strict';
const C = Core, $ = s => document.querySelector(s), body = document.body, cv = $('#model'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, framed = (() => { try { return window.self !== window.top; } catch (_) { return true; } })();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * t * (t * (6 * t - 15) + 10), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), pct = v => Math.round(v * 100);
const SILK = ['#454c94', '#dc8a42', '#e9bb52', '#93588f', '#4f9c89', '#5a94c4', '#a5a24f'], INKS = ['#3b428a', '#c06d22', '#b98612', '#84467f', '#2f8270', '#3a78ab', '#7d7a24'];
const LOOP = [84415, 86455], small = Math.min(innerWidth, innerHeight) < 620;
let E, S, V, G, P = null, AREAS = {}, FAR = null, W = 1, H = 1, dpr = 1, mode = 'wait', run = 0;
let pull = 0, goal = 0, speed = 0, lean = [0, 0], leanTo = [0, 0], solo = -1, count = [1, 1, 1, 1, 1, 1, 1], beats = null, seen = 'rest', visit = null, fly = null, home = null, said = '';

/* ---------- loading ---------- */
const get = (n, how) => fetch('data/' + n).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r[how || 'json'](); });
const FIRST = 2123832; let got = 0; async function fetched(n, how) { // the same, telling how much of the first load has arrived
  const r = await fetch('data/' + n); if (!r.ok) throw new Error(n + ' ' + r.status); if (!r.body) return r[how || 'json'](); const parts = [], p = r.body.getReader(); for (;;) { const { done, value } = await p.read(); if (done) break; parts.push(value); got += value.length; const e = $('#wait'); if (e) e.textContent = Math.min(99, Math.round(100 * got / FIRST)) + '%'; } return new Response(new Blob(parts))[how || 'json']();
}
const groups = new Map(), group = k => { if (!groups.has(k)) groups.set(k, get(`c_${k}.json`).catch(() => { groups.delete(k); return {}; })); return groups.get(k); };
let TILES = new Set(), loading = false; const pause = () => new Promise(r => setTimeout(r, 0));
async function stock() { // bring in the parts of the city near what we look at, nearest first
  if (loading || !G) return; loading = true;
  try { for (;;) {
    const x = fly ? fly.b.x : V.x, y = fly ? fly.b.y : V.y, far = S.r1 + 600, want = []; for (const k of TILES) { const [u, v] = k.split('_').map(Number), d = Math.hypot(Math.max(0, Math.abs((u + .5) * 8000 - x) - 4000), Math.max(0, Math.abs((v + .5) * 8000 - y) - 4000)); if (d < far && !E.cells.has(k)) want.push([d, k, u, v]); if (d > far + 16000 && E.cells.get(k)) E.dropCell(k); }
    if (!want.length) break; want.sort((a, b) => a[0] - b[0]); const [, k, u, v] = want[0]; for (const w of want.slice(1, 5)) group((w[2] >> 1) + '_' + (w[3] >> 1)); const g = await group((u >> 1) + '_' + (v >> 1)); if (!g[k]) { TILES.delete(k); continue; }
    const c = await E.addCell(k, g[k]); if (c) { c.grow = calm ? 1 : 0; wake(); } if (groups.size > 14) groups.delete(groups.keys().next().value); await pause();
  } } finally { loading = false; }
}
async function start(kept) {
  E = Engine.create(cv, { small, shadow: small ? 2048 : 4096, samples: window.devicePixelRatio > 1.6 ? 2 : 4 }); if (!E) { body.dataset.mode = 'still'; $('#say').innerHTML = '<p>This is a still picture. The model itself needs 3D graphics (WebGL 2), which this browser has turned off. Another browser, or this one with hardware acceleration on, will let you pull the neighborhood up.</p>'; return; }
  S = E.scene; V = E.view; Object.assign(V, { fov: small ? 26 : 20, pitch: 18, dist: 27000, x: 95312, y: 54919 }); S.silk = SILK.map(h => Engine.lin(h).map(v => v * 1.5)); S.hush = .3;
  const [j, s, areas, far, water, tall, land] = await Promise.all([fetched('chicago.json'), fetched('scores.json'), fetched('areas.json'), fetched('far.webp', 'blob').then(b => createImageBitmap(b)).catch(() => null), fetched('water.json'), fetched('tall.json'), fetched('floor.json'), document.fonts ? Promise.all([document.fonts.load('40px Federo'), document.fonts.load('18px "Alegreya Sans"')]).catch(() => { }) : 0]);
  G = await C.readCity(j); TILES = new Set(j.tiles.map(t => t.join('_'))); AREAS = areas; FAR = await C.unpack(land.d);
  const u = await C.unpack(s.d); C.setScores(G, s.lo.map((lo, k) => Float32Array.from({ length: G.n }, (_, i) => { const v = u[k * G.n + i]; return v === 255 ? NaN : lo + (s.hi[k] - lo) * v / 254; })), C.NAMES);
  E.setCity(G); if (far) E.setFar(far, 0, 0, 116000, 140000); await E.setWater(water); await E.setTall(tall);
  $('#pick').innerHTML = G.ca.slice(1).sort().map(n => `<option>${esc(n)}</option>`).join(''); rows(); size(); body.dataset.mode = mode = 'look'; $('#acts').hidden = $('#silk').hidden = false;
  if (!arrive(location.hash) && !(kept && arrive(kept.at))) lift('Hyde Park', true); if (kept && kept.pull > .3) goal = pull = kept.pull;
  cv.classList.add('on'); wake(); stock().then(() => { if (!calm && !(kept && kept.at)) setTimeout(tug, 900); });
}
function tug() { if (goal === 0 && mode === 'look' && !drag && seen === 'rest') { goal = .075; wake(); setTimeout(() => { if (goal === .075 && !drag) { goal = 0; wake(); } }, 620); } } // a small tug, to show that it moves

/* ---------- which piece ---------- */
const THE = /^(Loop|(Near|Lower|East) .*Side|East Side)$/, the = n => THE.test(n) ? 'the ' + n : n; // names that take an article
const slug = n => n.toLowerCase().replace(/[^a-z]+/g, '-'), title = () => P.name ? the(P.name) : 'your piece', Title = () => title().replace(/^./, c => c.toUpperCase());
function lift(name, now) { const c = G.ca.indexOf(name); if (c < 1) return; const set = C.fromArea(G, c); if (now) cut(set, name, now); else settle(() => cut(set, name)); }
function cut(set, name, now) {
  run++; visit = null; S.side = -1; pair([]); if (!G.on.every((v, k) => v === !!count[k])) C.use(G, count.map(Boolean));
  P = Piece.make(G, set, 1400); P.name = name; const T = P.threads, R = P.size / 2; T.tx = Float32Array.from({ length: T.n }, (_, i) => (T.data[i * 10] - P.cx) / R); T.ty = Float32Array.from({ length: T.n }, (_, i) => (T.data[i * 10 + 1] - P.cy) / R);
  P.sides.forEach(o => { o.hold = Piece.holding(T, 1, count.map(Boolean), o.i); });
  E.setPiece({ rings: E.outline(G, set.flag), threads: T.data, thick: P.thick, knob: [P.cx, P.cy, P.size / 6700] }); for (let i = 0; i < G.n; i++) { E.state[4 * i] = set.flag[i] ? 255 : 0; E.state[4 * i + 1] = E.state[4 * i + 2] = 0; } E.pushState();
  const wide = small ? 9000 : 13500 + clamp((P.size - 7000) * .8, 0, 4000); S.r1 = wide; S.r0 = wide * .7;
  S.plane = [0, 0, P.cx, P.cy]; pull = goal = speed = 0; lean = [0, 0]; S.handle = true; P.heavy = Piece.holding(T, 1, count.map(Boolean)); $('#who').textContent = title(); $('#pick').value = name || ''; home = framing(P, heading(P)); go(home, now ? 0 : 2300); floor(); seen = 'rest'; near(); beat(); say('rest'); address(); lake();
}
function beat() { // the same outline put down elsewhere
  const me = run, all = count.every(Boolean), c = P.name ? G.ca.indexOf(P.name) : 0; beats = null; if (all && c > 0) { beats = AREAS[c]; return; }
  const l = P.line, it = C.trials(G, l, 200, 11); let r = { value: [], done: false }; const step = () => { if (me !== run) return; const end = performance.now() + 7; while (!r.done && performance.now() < end) r = it.next(); if (!r.done) return void setTimeout(step, 0); beats = r.value.length >= 40 ? pct(r.value.filter(v => v < l.score).length / r.value.length) : -1; say(); }; step();
}
function floor() { // its name on the ground that it leaves behind
  if (S.floor) E.freeWords(S.floor.t); const w = lettering(Title() === 'Your piece' ? 'Your piece' : P.name, 150), a = home.az * Math.PI / 180, wide = P.size * .82; S.floor = { t: E.words(w), x: P.cx, y: P.cy, w: wide, h: wide * w.height / w.width, r: [Math.cos(a), -Math.sin(a), Math.sin(a), Math.cos(a)] };
}
function lettering(t, px) { const c = document.createElement('canvas'), x = c.getContext('2d'), f = `${px}px Federo`; x.font = f; c.width = Math.ceil(x.measureText(t).width + px * .5); c.height = Math.ceil(px * 1.5); const y = c.getContext('2d'); y.font = f; y.textAlign = 'center'; y.textBaseline = 'middle'; y.fillStyle = '#fff'; y.fillText(t, c.width / 2, c.height * .5); return c; }
let LAKE = null; function lake() { // the name of the lake, lying on it, where this view has room for all of it
  const keep = { ...V }; Object.assign(V, home); const a = home.az * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = 9000 * home.dist / 25000; if (!LAKE) { const t = lettering('Lake Michigan', 150); LAKE = { t: E.words(t), k: t.height / t.width }; }
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9, at = null, far = 9; for (const q of P.line.loops[0]) for (const z of [0, P.high]) { const [i, k] = E.project(q.x, q.y, z); x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, k); y1 = Math.max(y1, k); }
  if (W > 800) for (let y = -.7; y < .5; y += .06) for (let x = -.8; x < .81; x += .05) { const q = E.ray(x, y, 0); if (!q) continue; const h = w * LAKE.k * .5, p = [[-.5, -1], [.5, -1], [.5, 1], [-.5, 1], [0, 0]].map(([i, k]) => [q[0] + c * i * w + s * k * h, q[1] - s * i * w + c * k * h]); if (!p.every(g => C.inRing(G.lake[0], g[0], g[1]))) continue; const e = p.map(g => E.project(g[0], g[1], 0)), l = Math.min(...e.map(g => g[0])), r = Math.max(...e.map(g => g[0])), b = Math.min(...e.map(g => g[1])), t = Math.max(...e.map(g => g[1])); if (l < -.96 || r > .96 || b < -.88 || t > .5 || (l < x1 + .02 && r > x0 - .02 && b < y1 + .02 && t > y0 - .02) || (r > .42 && t > .16) || (l < -.1 && t > .1)) continue; const d = Math.hypot(x - clamp(x, x0, x1), y - (y0 + y1) / 2); if (d < far) { far = d; at = q; } }
  Object.assign(V, keep); S.decals = at ? [{ t: LAKE.t, x: at[0], y: at[1], w, h: w * LAKE.k, r: [c, -s, s, c], ink: [.02, .02, .09, .42] }] : [];
}

/* ---------- where to stand ---------- */
function heading(p) { const dx = LOOP[0] - p.cx, dy = LOOP[1] - p.cy; return Math.hypot(dx, dy) < 9000 + p.size * .4 ? 58 : Math.atan2(dx, dy) * 180 / Math.PI; } // toward the towers of the Loop
function framing(p, az, pitch) { // near enough to fill the free part of the screen, at rest and lifted
  const keep = { ...V }, tall = W / H < .85, R = tall ? [-.94, -.38, .94, .20] : [-.66, -.84, .80, .19], pts = p.line.loops[0].filter((_, i) => i % 3 === 0); const low = pitch || (tall ? 24 : 18.5); Object.assign(V, { x: p.cx, y: p.cy, az, pitch: low, sx: 0, sy: 0, dist: p.size * 4 });
  for (let i = 0; i < 9; i++) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const up of [0, 1]) { V.az = az + SWING * up; V.pitch = low - DIP * up; for (const q of pts) for (const z of up ? [0, p.high] : [0]) { const [a, b] = E.project(q.x, q.y, z); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); } } const k = Math.max((x1 - x0) / (R[2] - R[0]), (y1 - y0) / (R[3] - R[1])); V.dist = clamp(V.dist * k, 3200, 70000); V.sx += (R[0] + R[2]) / 2 - (x0 + x1) / 2; V.sy += (R[1] + R[3]) / 2 - (y0 + y1) / 2; }
  if (!tall) for (let i = 0; i < 9; i++) { let hit = 0; for (const q of pts) { const [a, b] = E.project(q.x, q.y, p.high + 90); if (b > .12 && (a > .44 || a < -.20) || a > .84 || a < -.80) hit++; } if (!hit) break; V.dist = Math.min(70000, V.dist * 1.05); }
  const o = { x: V.x, y: V.y, az, pitch: low, dist: V.dist, sx: clamp(V.sx, -.5, .5), sy: clamp(V.sy, -.7, .5) }; Object.assign(V, keep); return o;
}
function go(to, ms, p) { if (to === home) { p = visit ? 1 : goal; to = posed(home, p); } const a = { x: V.x, y: V.y, az: V.az, pitch: V.pitch, dist: V.dist, sx: V.sx, sy: V.sy }, b = { ...a, ...to }; if (!ms || calm) { fly = null; if (p !== undefined) swung = p; Object.assign(V, b); wake(); stock(); return; } a.az = b.az + ((a.az - b.az + 540) % 360 + 360) % 360 - 180; const d = Math.hypot(a.x - b.x, a.y - b.y); fly = { a, b, p, t: 0, ms, hop: clamp(d / Math.max(a.dist, b.dist) - .15, 0, 2.2) * .55 }; wake(); stock(); }
const SWING = 9, DIP = 5.2, posed = (h, p) => ({ ...h, az: h.az + SWING * p, pitch: h.pitch - DIP * p }); let swung = 0; function sway() { if (fly || visit || mode !== 'look') return; const d = pull - swung; if (d) { V.az += SWING * d; V.pitch = clamp(V.pitch - DIP * d, 8, 84); swung = pull; } } // the eye goes down as the piece goes up, until the far edge shows under it
function travel(dt) { if (!fly) return false; fly.t = Math.min(1, fly.t + dt * 1000 / fly.ms); const { a, b } = fly, t = ease(fly.t); for (const k of ['x', 'y', 'az', 'pitch', 'sx', 'sy']) V[k] = mix(a[k], b[k], t); V.dist = Math.exp(mix(Math.log(a.dist), Math.log(b.dist), t) + Math.sin(Math.PI * t) * fly.hop); V.pitch += Math.sin(Math.PI * t) * fly.hop * 9; if (fly.t >= 1) { if (fly.p !== undefined) swung = fly.p; fly = null; stock(); } return true; }

/* ---------- pulling ---------- */
let then = null; const settle = f => { if (calm || pull < .03 || !P) return f(); then = f; goal = 0; wake(); };
function haul(dt) { // it moves like something tied down: slow while threads hold, freer once they have snapped
  const p0 = pull, l0 = lean[0] + lean[1] * 7, held = P ? Piece.holding(P.threads, pull, count.map(Boolean)) : 0, k = mix(230, 70, held), d = 2 * Math.sqrt(k) * .92; if (calm) pull = goal; else for (let n = Math.ceil(dt / .008), h = dt / n; n > 0; n--) { speed += ((goal - pull) * k - speed * d) * h; pull += speed * h; } if (pull < 0) { pull = 0; speed = 0; }
  if (Math.abs(goal - pull) < 2e-4 && Math.abs(speed) < 2e-3) { pull = goal; speed = 0; }
  if (then && pull < .025) { const f = then; then = null; pull = goal = speed = 0; S.lift = S.pull = 0; f(); return true; }
  if (P) { const T = P.threads; let x = 0, y = 0, n = 0; if (pull > .02) for (let i = 0; i < T.n; i++) { const a = T.all[i]; if (!count[a[0]]) continue; n++; if (a[2] > pull) { x += T.tx[i]; y += T.ty[i]; } } leanTo = n ? [x / n, y / n] : [0, 0]; for (const i of [0, 1]) lean[i] += (leanTo[i] - lean[i]) * (calm ? 1 : Math.min(1, dt * 5)); const g = -.62 * P.high * Math.min(1, pull) / (P.size / 2); S.plane = [clamp(lean[0] * g, -.09, .09), clamp(lean[1] * g, -.09, .09), P.cx, P.cy]; S.lift = P.high * pull; S.pull = pull; }
  return pull !== goal || pull !== p0 || Math.abs(leanTo[0] - lean[0]) + Math.abs(leanTo[1] - lean[1]) > 1e-3 || Math.abs(lean[0] + lean[1] * 7 - l0) > 1e-3;
}
const reach = () => { const a = E.project(P.cx, P.cy, 0), b = E.project(P.cx, P.cy, P.high); return Math.max(60, (b[1] - a[1]) * H / 2); };
function hush(dt) { const to = mode === 'cut' ? 0 : visit ? .95 : .30 + .36 * Math.min(1, pull * 1.6), t2 = visit ? 1 : 0, k = calm ? 1 : Math.min(1, dt * 6); S.hush += (to - S.hush) * k; S.hushIn += (t2 - S.hushIn) * k; return Math.abs(to - S.hush) + Math.abs(t2 - S.hushIn) > .004; }
function grow(dt) { let b = false; for (const c of E.cells.values()) if (c && c.grow < 1) { c.born = Math.min(1, (c.born || 0) + dt * 1.15); c.grow = 1 - Math.pow(1 - c.born, 3); if (c.born >= 1) c.grow = 1; b = true; E.dirty(); } return b; }

/* ---------- the loop ---------- */
let raf = 0, last = 0, wasBusy = false, slow = 0, quick = 0, step = 0, full = 1, restAt = 0, sharp = true; const STEPS = [1, .8, .64, .5, .4, .3]; const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
function canvas(k) { const w = Math.max(2, Math.round(W * dpr * k)), h = Math.max(2, Math.round(H * dpr * k)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
function tick(now) {
  raf = 0; if (!E || !G) return; const gap = now - last; last = now; const dt = wasBusy ? Math.min(.05, gap / 1000) : .016;
  if (wasBusy && !document.hidden) { if (gap > 36) { quick = 0; if (++slow > 5 && step < STEPS.length - 1) { step++; slow = 0; } } else { slow = Math.max(0, slow - 1); if (gap < 18 && ++quick > 150 && step) { step--; quick = 0; } } }
  const busy = [travel(dt), haul(dt), sway(), hush(dt), grow(dt), raise(dt)].some(Boolean);
  if (busy || E.need || drag || !sharp) {
    const k = busy || drag ? STEPS[step] : full; canvas(k * (k === 1 ? full : 1)); S.wide = clamp(V.dist / 9000, 1, 2.6); S.on = count.map((c, i) => c ? (solo < 0 || solo === i ? 1 : .12) : 0); S.minpx = (solo >= 0 ? 1.5 : 1.05) * dpr * k; E.lazy = step > 2 && (busy || !!drag); E.draw(); place(); if (busy || drag) strands();
    sharp = k === full; if (!busy && !drag) { const t = performance.now(); requestAnimationFrame(() => { if (performance.now() - t > 800 && full > .5) full *= .75; }); }
  }
  wasBusy = busy; if (busy) wake(); else if (!sharp && !drag) { clearTimeout(restAt); restAt = setTimeout(wake, 140); } if (!busy) { strands(); if (P && !visit && mode === 'look') say(pull > .32 ? 'up' : 'rest'); }
}
function size() { const r = $('#stage').getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.8e6 / (W * H))); if (E) canvas(STEPS[step]); if (P) { const was = home; home = framing(P, home.az); if (!fly && !visit && was && Math.abs(V.dist - was.dist) < was.dist * .02) go(home, 0); } if (E) { sharp = false; wake(); } }

/* ---------- words ---------- */
const free = () => { let w = 0, l = 0, n = 0; for (const pts of P.line.loops) for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], d = Math.min(400, Math.hypot(q.x - p.x, q.y - p.y)); n += d; if (p.edge === 'lake' || p.edge === 'water') w += d; else if (p.edge === 'limit') l += d; } return { w: w / n, l: l / n }; };
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1], link = o => `${THE.test(o.name) ? 'the ' : ''}<button data-side="${o.i}">${esc(o.name)}</button>`;
function say(w) {
  const before = seen; if (w) seen = w; let t = ''; if (!P) return; if (seen !== before) { labels(); E.need = true; }
  if (mode === 'cut') t = '<p>Draw around any part of Chicago, as if with a blade. Let go to cut it out.</p><p><button data-do="stay">Keep the piece I had</button></p>';
  else if (visit) t = visit.text;
  else if (seen === 'rest') t = '<p>Take hold of it and pull. Threads tie it to the blocks around it. A thread holds where the two sides are alike, and snaps where they differ.</p>';
  else {
    const o = P.sides.filter(s => s.len > 900).sort((a, b) => b.len - a.len), loose = o.filter(s => s.hold <= .31).slice(0, 4), tight = o.filter(s => s.hold >= .42).slice(0, 4), half = o.filter(s => s.hold > .31 && s.hold < .42).slice(0, 3), a = [];
    if (loose.length) a.push(`It comes away from ${list(loose.map(link))}.`); if (tight.length) a.push(`It holds on to ${list(tight.map(link))}.`); if (half.length) a.push(`It half lets go of ${list(half.map(link))}.`); const e = free(); if (!o.length) a.push('Water and the city limit surround it, so there is little to hold it.'); else if (e.w > .22) a.push('Water runs along the rest.'); else if (e.l > .25) a.push('The rest is the city limit.');
    t = `<p>${a.join(' ')}</p><p>${beats === null ? 'Cutting the same shape elsewhere in Chicago to compare.' : beats < 0 ? 'This shape is too large to compare with other parts of the city.' : beats >= 50 ? `Easier to lift than ${beats} of 100 pieces of the same shape cut elsewhere in Chicago.` : `Harder to lift than ${100 - beats} of 100 pieces of the same shape cut elsewhere in Chicago.`}</p>`;
  }
  if (t !== said) { said = t; $('#say').innerHTML = t; } $('#b-pull').textContent = visit && !visit.leaving ? 'Back to ' + title() : goal > .32 ? 'Put it back' : 'Pull it up';
}
const lead = e => { if (visit || mode !== 'look' || !P) return; const b = e.type === 'pointerover' || e.type === 'focusin' ? e.target.closest('[data-side]') : null, i = b ? +b.dataset.side : -1; if (S.side !== i) { S.side = i; E.need = true; wake(); } }; for (const q of ['#say', '#names']) for (const t of ['pointerover', 'pointerleave', 'focusin', 'focusout']) $(q).addEventListener(t, lead);
$('#say').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.side !== undefined) see(P.sides[+b.dataset.side]); else if (b.dataset.do === 'stay') uncut(); });
function rows() { $('#silk ul').innerHTML = C.NAMES.map((n, k) => `<li><button data-k="${k}" aria-pressed="true"><span>${esc(n)}</span><svg viewBox="0 0 104 26" preserveAspectRatio="none" aria-hidden="true"><path stroke="${INKS[k]}" vector-effect="non-scaling-stroke"/></svg><span></span></button></li>`).join(''); }
let shown = ''; function strands() { // each quality as one thread, broken by as much as has snapped
  if (!P) return; const side = visit ? visit.o.i : -1, q = visit ? 1 : pull, v = C.NAMES.map((_, k) => Piece.holding(P.threads, q, null, side, k)), key = v.map(x => x.toFixed(3)).join() + count.join(); if (key === shown) return; shown = key;
  document.querySelectorAll('#silk li button').forEach((b, k) => { const s = v[k], L = 2 + 50 * s, d = 8 * (1 - s) + 1; b.querySelector('path').setAttribute('d', s !== s ? '' : s > .992 ? 'M2 13H102' : `M2 10Q${(2 + (L - 2) * .6).toFixed(1)} 10 ${L.toFixed(1)} ${(10 + d).toFixed(1)}l3.4 1M${L.toFixed(1)} ${(10 + d).toFixed(1)}l1.8 3.4M102 14Q${(102 - (L - 2) * .6).toFixed(1)} 14 ${(104 - L).toFixed(1)} ${(14 + d * .7).toFixed(1)}l-3.2 1.8M${(104 - L).toFixed(1)} ${(14 + d * .7).toFixed(1)}l-3.4-1.4`); b.lastElementChild.textContent = s !== s ? '' : pct(s) + '%'; b.setAttribute('aria-pressed', !!count[k]); b.setAttribute('aria-label', `${C.NAMES[k]}, ${pct(s || 0)} percent of its threads hold. ${count[k] ? 'Counted' : 'Left out'}`); });
}
const silk = $('#silk'); const point = k => { if (solo === k) return; solo = k; E.need = true; wake(); };
silk.addEventListener('pointerover', e => { const b = e.target.closest('li button'); if (e.pointerType === 'mouse') point(b && count[b.dataset.k] ? +b.dataset.k : -1); }); silk.addEventListener('pointerleave', () => point(-1)); silk.addEventListener('focusin', e => { const b = e.target.closest('li button'); if (b && b.matches(':focus-visible')) point(+b.dataset.k); }); silk.addEventListener('focusout', () => point(-1));
silk.addEventListener('click', e => { const b = e.target.closest('li button'); if (!b || !P) return; const k = +b.dataset.k; if (count[k] && count.reduce((a, c) => a + c, 0) === 1) return tell('At least one quality has to stay'); count[k] = count[k] ? 0 : 1; solo = -1; run++; const on = count.map(Boolean); C.use(G, on); C.score(G, P.line); P.heavy = Piece.holding(P.threads, 1, on); P.sides.forEach(o => { o.hold = Piece.holding(P.threads, 1, on, o.i); }); shown = ''; strands(); beat(); if (visit) visit.text = across(visit.o); labels(); say(); E.need = true; wake(); });

/* ---------- names standing at the edge ---------- */
let tags = []; function near() { $('#names').innerHTML = ''; tags = P.sides.filter(s => s.len > 1100 && !/^the rest/.test(s.name)).map(o => { const el = document.createElement('button'); el.className = 'near off'; el.dataset.side = o.i; $('#names').append(el); el.onclick = () => see(o); const f = 700 + P.size * .085; return { o, el, x: o.mid.x + o.nx * f, y: o.mid.y + o.ny * f, w: 0 }; }); labels(); }
function labels() { for (const t of tags) { const h = t.o.hold; t.el.innerHTML = `${esc(t.o.name)}${seen === 'up' ? `<small>${h >= .42 ? 'holds on' : h <= .31 ? 'lets go' : 'half lets go'}</small>` : ''}`; t.w = 0; } }
function place() { // keep them over their spot on the ground
  const boxes = small ? [] : [$('header'), silk].map(e => { const r = e.getBoundingClientRect(); return [r.left - 8, r.top - 8, r.right + 14, r.bottom + 6]; }), used = [];
  for (const t of tags) { if (!t.w) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; } const [x, y, w] = E.project(t.x, t.y, 0), X = (x + 1) / 2 * W, Y = (1 - y) / 2 * H, b = [X - t.w / 2, Y - t.h / 2, X + t.w / 2, Y + t.h / 2]; const hit = q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]; const ok = !visit && mode === 'look' && w > 0 && b[0] > 4 && b[2] < W - 4 && b[1] > 4 && b[3] < H - 34 && V.pitch < 75 && (pull < .06 || !covered(X, Y)) && (!fly || fly.t > .8) && !boxes.some(hit) && !used.some(hit); if (ok) used.push(b); t.el.classList.toggle('off', !ok); t.el.tabIndex = ok ? 0 : -1; t.el.style.transform = `translate(${b[0].toFixed(1)}px,${b[1].toFixed(1)}px)`; }
  const row = cards.map(c => [c, E.project(c.x, c.y, c.z())[0]]).sort((a, b) => a[1] - b[1]), half = W < 700 && row.length > 1;
  for (const [c] of row) { const left = c === row[0][0]; const [x, y] = E.project(c.x, c.y, c.z()), X = (x + 1) / 2 * W, Y = (1 - y) / 2 * H; if (!c.w) { c.w = c.el.offsetWidth; c.h = c.el.offsetHeight; } c.el.style.transform = `translate(${clamp(X, half && !left ? W / 2 + 6 : 8, (half && left ? W / 2 - 4 : W - 8) - c.w).toFixed(1)}px,${clamp(Y - c.h - 44, 8, H - c.h - 40).toFixed(1)}px)`; c.el.style.opacity = visit && !visit.leaving && (!fly || fly.t > .75) ? 1 : 0; }
}

/* ---------- one edge, seen from close by, with a typical block from each side ---------- */
let cards = [], rise = 0, riseTo = 0; function pair(p) { cards.forEach(c => c.el.remove()); cards = []; E.setPair(p); rise = riseTo = 0; S.rise = [0, 0]; }
function raise(dt) { if (rise === riseTo) return false; rise += (riseTo - rise) * (calm ? 1 : Math.min(1, dt * 4.2)); if (Math.abs(rise - riseTo) < .002) rise = riseTo; const h = visit ? visit.high * rise : 0; S.rise = [h, h]; if (rise === 0 && visit && visit.leaving) shut(); return true; }
function typical(o, inside) { // the street block closest to the average of the blocks on that side of the edge
  const K = G.K, mean = new Float64Array(K), pool = new Map(); let sum = 0;
  for (let i = 0; i < o.pts.length; i += 2) { const p = o.pts[i]; for (const f of [180, 420, 700, 1000]) { const s = inside ? -f : f, b = C.blockAt(G, p.x + p.uy * s, p.y - p.ux * s); if (b < 0 || !G.ok[b] || !!P.set.flag[b] !== inside) continue; const g = G.g[b], d = Math.hypot(G.gx[g] - o.mid.x, G.gy[g] - o.mid.y); if (!pool.has(g) || pool.get(g) > d) pool.set(g, d); } }
  const facts = g => { let n = 0, a = 0, cover = 0, st = 0, sw = 0, y = 0, yw = 0, far = 0; const z = new Float64Array(K); for (let q = G.inG.off[g]; q < G.inG.off[g + 1]; q++) { const b = G.inG.it[q], A = G.area[b]; if (!G.ok[b]) return null; n += G.nb[b]; a += A; cover += G.cov[b] * A; far += FAR[b] / 20 * A; if (G.stories[b]) { st += G.stories[b] * G.nb[b]; sw += G.nb[b]; } if (G.year[b]) { y += G.year[b] * G.nb[b]; yw += G.nb[b]; } for (let k = 0; k < K; k++) z[k] += G.zs[b * K + k] * A; } return { g, n, acres: a / 43560, cover: cover / a, far: far / a, stories: sw ? st / sw : 0, year: yw ? y / yw : 0, z: z.map(v => v / a), a }; };
  const c = [...pool].map(([g, d]) => { const f = facts(g); if (f) f.d = d; return f; }).filter(f => f && f.n >= 4 && f.acres > 1 && f.acres < 16); if (!c.length) return null; for (const f of c) { sum += f.a; for (let k = 0; k < K; k++) mean[k] += f.z[k] * f.a; } for (let k = 0; k < K; k++) mean[k] /= sum;
  let best = null, e = 1e9; for (const f of c) { let s = 0; for (let k = 0; k < K; k++) if (count[k]) s += (f.z[k] - mean[k]) ** 2; s = Math.sqrt(s) + f.d / 2600; if (s < e) { e = s; best = f; } } return best;
}
const across = o => { const v = C.NAMES.map((n, k) => [Piece.holding(P.threads, 1, null, o.i, k), n.toLowerCase(), k]).filter(t => t[0] === t[0] && count[t[2]]).sort((a, b) => b[0] - a[0]), same = v.filter(t => t[0] >= .6).slice(0, 2).map(t => t[1]), diff = v.filter(t => t[0] <= .25).slice(-2).reverse().map(t => t[1]), h = pct(o.hold);
  return `<p>${o.street ? `Along ${esc(o.street)}, ` : 'Along this edge, '}${h < 1 ? 'no thread holds' : `${h} of 100 threads hold`}.${same.length ? ` The two sides are most alike in ${list(same)}.` : ''}${diff.length ? ` They differ most in ${list(diff)}.` : ''}${visit && visit.o === o ? visit.bare : ''}</p>`; };
function see(o) {
  if (mode !== 'look') return; const a = typical(o, true), b = typical(o, false), chosen = [a, b]; pair([]); goal = 0; S.side = o.i; S.handle = false;
  for (let i = 0; i < G.n; i++) { E.state[4 * i + 1] = a && G.g[i] === a.g ? 255 : 0; E.state[4 * i + 2] = b && G.g[i] === b.g ? 255 : 0; if (E.state[4 * i + 1]) E.state[4 * i] = 0; else E.state[4 * i] = P.set.flag[i] ? 255 : 0; } E.pushState();
  const ringsOf = f => { const flag = new Uint8Array(G.n); for (let q = G.inG.off[f.g]; q < G.inG.off[f.g + 1]; q++) flag[G.inG.it[q]] = 1; return { rings: inset(E.outline(G, flag), 20), thick: 34 }; };
  const have = chosen.filter(Boolean); E.setPair(chosen.map(f => f ? ringsOf(f) : { rings: [[0, 0, 1, 0, 1, 1]], thick: 1 }));
  const pts = have.length ? have.map(f => [G.gx[f.g], G.gy[f.g]]) : [[o.mid.x, o.mid.y]]; if (have.length < 2) pts.push([o.mid.x + o.nx * 500, o.mid.y + o.ny * 500]); const mx = (pts[0][0] + pts[1][0]) / 2, my = (pts[0][1] + pts[1][1]) / 2, D = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
  const dx = pts[1][0] - pts[0][0], dy = pts[1][1] - pts[0][1], az1 = Math.atan2(-dy, dx) * 180 / Math.PI, turn = z => Math.abs(((z - V.az + 540) % 360 + 360) % 360 - 180), az = turn(az1) < turn(az1 + 180) ? az1 : az1 + 180, k = 1 / Math.tan(V.fov * Math.PI / 360), tall = W / H < .85, dist = clamp((D + 900) * k / (tall ? 1.5 : .98) / Math.min(1.7, W / H), 2600, 14000);
  visit = { o, high: dist * .05, bare: have.length < 2 ? have.length ? ' The far side is open ground.' : ' Both sides are open ground here.' : '' }; visit.text = across(o); const words = [['in ' + title(), a], ['in ' + the(o.name), b]]; cards = [];
  chosen.forEach((f, i) => { if (!f) return; const el = document.createElement('div'); el.className = 'card'; el.innerHTML = `<b>A typical block<br>${esc(words[i][0])}</b>${f.acres.toFixed(1)} acres, ${f.n} buildings<br>${pct(f.cover)}% built over${f.stories ? `, ${f.stories.toFixed(1)} stories` : ''}<br>Floor area ratio ${f.far.toFixed(1)}${f.year ? `<br>Average year built ${Math.round(f.year)}` : ''}`; $('#names').append(el); cards.push({ el, x: G.gx[f.g], y: G.gy[f.g], z: () => S.rise[0] + 30, w: 0 }); });
  $('#head').innerHTML = `<span>${esc(Title())} meets ${esc(the(o.name))}</span>`; $('#silk-head').textContent = 'Threads that hold here'; $('#b-cut').hidden = $('#silk-note').hidden = true; riseTo = 1; say(); shown = ''; strands(); go({ x: mx, y: my, az, pitch: tall ? 40 : 31, dist, sx: tall ? 0 : .06, sy: tall ? -.16 : -.60 }, 2200);
}
const HEAD = $('#head').innerHTML; function leave() { if (!visit) return; visit.leaving = true; riseTo = 0; if (rise === 0) shut(); $('#head').innerHTML = HEAD; $('#who').textContent = title(); bindPick(); $('#silk-head').textContent = 'Threads that hold'; $('#b-cut').hidden = $('#silk-note').hidden = false; cards.forEach(c => { c.el.style.opacity = 0; }); go(home, 1900); goal = 0; const v = visit; visit = v; S.side = -1; seen = 'rest'; said = ''; $('#say').innerHTML = ''; wake(); }
function shut() { visit = null; pair([]); for (let i = 0; i < G.n; i++) { E.state[4 * i] = P.set.flag[i] ? 255 : 0; E.state[4 * i + 1] = E.state[4 * i + 2] = 0; } E.pushState(); S.handle = true; shown = ''; goal = 1; say('up'); }
function inset(rings, d) { return rings.map(p => { const n = p.length / 2, o = []; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; let x1 = p[2 * i] - p[2 * a], y1 = p[2 * i + 1] - p[2 * a + 1], x2 = p[2 * b] - p[2 * i], y2 = p[2 * b + 1] - p[2 * i + 1]; const l1 = Math.hypot(x1, y1) || 1, l2 = Math.hypot(x2, y2) || 1; x1 /= l1; y1 /= l1; x2 /= l2; y2 /= l2; let nx = -(y1 + y2), ny = x1 + x2; const q = nx * nx + ny * ny; if (q < .2) { nx = -y1; ny = x1; } else { nx *= 2 / q; ny *= 2 / q; } o.push(p[2 * i] + nx * d, p[2 * i + 1] + ny * d); } return o; }); }

/* ---------- cutting a piece of one's own ---------- */
let path = null, was = null; const blade = $('#blade').querySelectorAll('path');
function ready() { if (visit) return; was = { set: P.set, name: P.name }; run++; goal = 0; pull = 0; mode = body.dataset.mode = 'cut'; E.setPiece(null); S.handle = false; for (let i = 0; i < G.n; i++) E.state[4 * i] = 0; E.pushState(); $('#head').innerHTML = '<span>Cut your own piece</span>'; $('#acts').hidden = true; said = ''; say(); go({ x: P.cx, y: P.cy, pitch: 58, dist: clamp(V.dist * .92, 17000, 34000), sx: W / H < .85 ? 0 : .1, sy: W / H < .85 ? -.1 : 0 }, 1500); }
function done(set, name) { mode = body.dataset.mode = 'look'; $('#head').innerHTML = HEAD; bindPick(); $('#acts').hidden = false; blade.forEach(b => b.removeAttribute('d')); path = null; cut(set, name); setTimeout(tug, 2600); }
const uncut = () => done(was.set, was.name);
function finish() { const p = path; path = null; const clear = () => blade.forEach(b => b.removeAttribute('d')); if (!p || p.length < 8) { clear(); return; } const q = C.fromPolygon(G, p.flat()); if (!q || q.streets < 4) { clear(); return tell('Draw a bigger loop, at least a few blocks across'); } if (q.area > 1.9e9) { clear(); return tell('That is a third of the city. Draw something smaller'); } const like = C.areaLike(G, q); done(q, like.iou > .97 ? G.ca[like.ca] : ''); }
const redrawBlade = () => { if (!path) return; const d = 'M' + path.map(q => { const [x, y] = E.project(q[0], q[1], 0); return ((x + 1) / 2 * W).toFixed(1) + ' ' + ((1 - y) / 2 * H).toFixed(1); }).join('L'); blade.forEach(b => b.setAttribute('d', d)); };

/* ---------- hands ---------- */
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, ndc = (x, y) => [x / W * 2 - 1, 1 - y / H * 2], fingers = new Map(); let drag = null, pinch = null;
function onPiece(x, y) { if (!P || visit || mode !== 'look') return false; const [a, b] = ndc(x, y); if (S.handle) { const z = E.height(P.cx, P.cy), k = P.size / 6700, t = E.project(P.cx, P.cy, z + 280 * k), u = E.project(P.cx + 200 * k, P.cy, z), r = Math.max(26, Math.abs(u[0] - t[0]) * W / 2 + 14); if (Math.hypot((t[0] - a) * W / 2, (t[1] - b) * H / 2) < r) return true; } for (const off of [0, P.thick * .5, P.thick * .95]) { let q = E.ray(a, b, S.lift - off); for (let i = 0; q && i < 3; i++) q = E.ray(a, b, E.height(q[0], q[1]) - off); if (q) { const c = C.blockAt(G, q[0], q[1]); if (c >= 0 && P.set.flag[c]) return true; } } return false; }
function covered(x, y) { for (const [i, k] of [[0, -14], [0, 12], [-34, 0], [34, 0]]) { const [a, b] = ndc(x + i, y + k); for (const off of [-60, P.thick * .5, P.thick]) { let q = E.ray(a, b, S.lift - off); for (let i = 0; q && i < 2; i++) q = E.ray(a, b, E.height(q[0], q[1]) - off); if (q) { const c = C.blockAt(G, q[0], q[1]); if (c >= 0 && P.set.flag[c]) return true; } } } return false; } // is this spot on the ground behind the lifted piece?
const turnable = () => { if (fly && fly.t < .98) { if (fly.p !== undefined) swung = mix(swung, fly.p, ease(fly.t)); fly = null; stock(); } };
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!P) return; const [x, y] = at(e); fingers.set(e.pointerId, [x, y]); try { cv.setPointerCapture(e.pointerId); } catch (_) { }
  if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), t: Math.atan2(b[1] - a[1], b[0] - a[0]), v: { ...V }, at: E.ray(...ndc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), 0) }; if (drag && drag.kind === 'pull') goal = pull; drag = { kind: 'pinch' }; path = null; turnable(); return; }
  if (mode === 'cut' && !e.button && !e.shiftKey) { if (fly) { Object.assign(V, fly.b); fly = null; } const q = E.ray(...ndc(x, y), 0); path = q ? [q] : null; drag = { kind: 'cut', x, y }; wake(); return; }
  if (!e.button && !e.shiftKey && onPiece(x, y)) { drag = { kind: 'pull', y, from: pull, px: reach() * (1 + 1.1 * P.heavy) }; cv.className = 'on held'; turnable(); wake(); return; }
  drag = e.button || e.shiftKey ? { kind: 'slide', at: E.ray(...ndc(x, y), 0) } : { kind: 'turn', x, y, az: V.az, pitch: V.pitch }; cv.className = 'on turn'; turnable();
});
cv.addEventListener('pointermove', e => {
  if (!P) return; const [x, y] = at(e); if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
  if (!drag) { if (e.pointerType === 'mouse' && mode === 'look') cv.className = onPiece(x, y) ? 'on hold' : 'on turn'; return; }
  if (drag.kind === 'pinch') { if (fingers.size < 2) return; const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]); V.dist = clamp(pinch.v.dist * pinch.d / Math.max(24, d), 1500, 70000); V.az = pinch.v.az + ((t - pinch.t) * 180 / Math.PI + 540) % 360 - 180; keepUnder(pinch.at, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  else if (drag.kind === 'pull') { const g = drag.from + (drag.y - y) / drag.px; goal = g > 1 ? 1 + (1 - Math.exp(-(g - 1) * 2)) * .12 : Math.max(0, g); }
  else if (drag.kind === 'cut') { if (path) { const q = E.ray(...ndc(x, y), 0), l = path[path.length - 1]; if (q && Math.hypot(q[0] - l[0], q[1] - l[1]) > V.dist * .003) path.push(q); redrawBlade(); } return; }
  else if (drag.kind === 'turn') { V.az = drag.az + (x - drag.x) * .22; V.pitch = clamp(drag.pitch + (y - drag.y) * .14, 8, 84); }
  else if (drag.kind === 'slide') keepUnder(drag.at, x, y);
  E.need = true; wake();
});
function keepUnder(q, x, y) { if (!q) return; const r = E.ray(...ndc(x, y), 0); if (!r) return; V.x = clamp(V.x + q[0] - r[0], 0, 116000); V.y = clamp(V.y + q[1] - r[1], 0, 140000); stock(); }
function up(e) { const n = fingers.size; fingers.delete(e.pointerId); if (!drag) return; const k = drag.kind; if (k === 'pinch') { if (!fingers.size) drag = null; stock(); sharp = false; wake(); return; } if (n > 1) return; drag = null; cv.className = 'on'; if (k === 'pull') { goal = goal < .05 ? 0 : Math.min(1, goal); say(goal > .32 ? 'up' : seen); } else if (k === 'cut') finish(); else stock(); sharp = false; wake(); }
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { path = null; blade.forEach(b => b.removeAttribute('d')); up(e); });
cv.addEventListener('wheel', e => { if (!P) return; e.preventDefault(); if (fly && mode !== 'cut') turnable(); else if (fly) return; const [x, y] = at(e), q = E.ray(...ndc(x, y), 0); V.dist = clamp(V.dist * Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * (e.ctrlKey ? .009 : .0016)), 1500, 70000); if (q) keepUnder(q, x, y); E.need = true; sharp = false; clearTimeout(restAt); restAt = setTimeout(wake, 160); wake(); }, { passive: false });
cv.addEventListener('dblclick', () => { if (P && !visit && mode === 'look') go(home, 1100); });
cv.addEventListener('keydown', e => { if (!P) return; const k = e.key; if (mode === 'cut') { if (k === 'Escape') uncut(); return; } if (k === 'ArrowUp' && !visit) goal = Math.min(1, goal + .1); else if (k === 'ArrowDown' && !visit) goal = Math.max(0, goal - .1); else if (k === 'ArrowLeft' || k === 'ArrowRight') { turnable(); V.az += k === 'ArrowLeft' ? -6 : 6; } else if (k === '+' || k === '=') { turnable(); V.dist = Math.max(1500, V.dist * .85); } else if (k === '-') { turnable(); V.dist = Math.min(70000, V.dist * 1.18); } else if (k === 'Escape') { if (visit) leave(); else { go(home, 900); goal = 0; } } else return; e.preventDefault(); E.need = true; sharp = false; say(goal > .32 ? 'up' : 'rest'); wake(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && e.target !== cv && visit && !$('#about').open) leave(); });

$('#b-pull').onclick = () => { if (!P) return; if (visit) return leave(); goal = goal > .32 ? 0 : 1; say(goal ? 'up' : 'rest'); wake(); };
$('#b-cut').onclick = () => { if (!visit) settle(ready); }; $('#b-about').onclick = () => $('#about').showModal(); $('#about').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
const bindPick = () => { const s = $('#pick'); if (!s.options.length || s.options.length < 5) s.innerHTML = G.ca.slice(1).sort().map(n => `<option>${esc(n)}</option>`).join(''); s.value = P && P.name || ''; s.onchange = () => { if (s.value) lift(s.value); }; }; $('#pick').onchange = e => lift(e.target.value);
const hosted = !!(window.claude && window.claude.use); if (hosted) claude.use('downloads').then(d => { if (!d) $('#b-save').remove(); }).catch(() => { });
let quiet = 0;  function tell(t) { const e = $('#tell'); e.textContent = t; e.classList.add('on'); clearTimeout(quiet); quiet = setTimeout(() => e.classList.remove('on'), 3400); }

/* ---------- a picture to keep, a link to send ---------- */
function print() {
  const k = Math.min(2.4, 2600 / W), w0 = cv.width, h0 = cv.height; cv.width = Math.round(W * k); cv.height = Math.round(H * k); S.minpx = 1.05 * k; E.draw(); const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const c = o.getContext('2d'); c.drawImage(cv, 0, 0); cv.width = w0; cv.height = h0; sharp = false; wake(); c.scale(k, k);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, W * .62); g.addColorStop(0, 'rgba(246,230,212,.95)'); g.addColorStop(.5, 'rgba(246,230,212,.72)'); g.addColorStop(1, 'rgba(246,230,212,0)'); c.save(); c.scale(1, H * .62 / (W * .62)); c.fillStyle = g; c.fillRect(0, 0, W, W); c.restore(); c.fillStyle = '#2c2340'; c.textBaseline = 'top'; const m = W * .032;
  const wrap = (t, x, y, w, f, l) => { c.font = f; let s = ''; for (const q of t.split(' ')) { if (c.measureText(s + q).width > w && s) { c.fillText(s.trim(), x, y); y += l; s = ''; } s += q + ' '; } c.fillText(s.trim(), x, y); return y + l; };
  const big = `${W * .0355}px Federo`; let y = m; for (const t of visit ? [Title(), 'meets ' + the(visit.o.name)] : ['Lift ' + title(), 'out of Chicago']) y = wrap(t, m, y, W * .5, big, W * .038); y += W * .008; for (const p of $('#say').querySelectorAll('p')) if (!p.querySelector('[data-do]')) y = wrap(p.textContent, m, y, W * .37, `${W * .0135}px "Alegreya Sans"`, W * .0185) + W * .005;
  if (!visit) { c.textAlign = 'center'; for (const t of tags) if (!t.el.classList.contains('off')) { const [x, y] = E.project(t.x, t.y, 0), X = (x + 1) / 2 * W, Y = (1 - y) / 2 * H - t.h / 2; c.save(); c.shadowColor = '#f1ddcf'; c.shadowBlur = 9 * k; for (let i = 0; i < 3; i++) { c.font = '20px Federo'; c.fillText(t.o.name, X, Y + 5); c.font = '500 15px "Alegreya Sans"'; const m = t.el.querySelector('small'); if (m) c.fillText(m.textContent, X, Y + 27); } c.restore(); } }
  c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff6ea'; c.shadowColor = 'rgba(44,35,64,.8)'; c.shadowBlur = 8 * k; c.font = `${W * .0115}px "Alegreya Sans"`; c.fillText('Lift a neighborhood. Omid Mansourihanis, Texas Tech University. Preliminary results, not peer reviewed.', m, H - W * .014); return o;
}
$('#b-save').onclick = async () => { const b = await new Promise(r => print().toBlob(r, 'image/jpeg', .93)), name = `lift-${slug(title())}.jpg`; let d = null; if (hosted) try { d = await claude.use('downloads'); } catch (_) { } if (d) { try { await d.save({ filename: name, data: b }); } catch (_) { tell('The picture was not saved'); } return; } if (hosted) return tell('Saving is not possible in this view'); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const U = 40, two = v => (v + 648).toString(36).padStart(2, '0'), three = v => Math.max(0, v).toString(36).padStart(3, '0'); // an outline as letters and digits only, in steps of 40 feet
const simplify = (p, tol) => { const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, i = -1; const [x0, y0] = p[a], dx = p[b][0] - x0, dy = p[b][1] - y0, l = Math.hypot(dx, dy); for (let k = a + 1; k < b; k++) { const d = l < 1 ? Math.hypot(p[k][0] - x0, p[k][1] - y0) : Math.abs((p[k][0] - x0) * dy - (p[k][1] - y0) * dx) / l; if (d > m) { m = d; i = k; } } if (m > tol) { keep[i] = 1; st.push([a, i], [i, b]); } } return p.filter((_, i) => keep[i]); };
function code() { let best = '', miss = 1e9; for (const tol of [60, 30, 15]) { const t = encode(tol), q = C.fromPolygon(G, decode(t).flat()); let d = 0; if (q) for (let i = 0; i < G.n; i++) d += q.flag[i] !== P.set.flag[i]; if (q && d < miss) { best = t; miss = d; } if (!miss) break; } return best; }
function encode(tol) { const p = simplify(P.line.loops[0].map(q => [q.x, q.y]), tol).map(q => [Math.round(q[0] / U), Math.round(q[1] / U)]); let [a, b] = p[0], s = three(a) + three(b); for (const [x, y] of p.slice(1)) { const n = Math.ceil(Math.max(Math.abs(x - a), Math.abs(y - b)) / 640) || 1, a0 = a, b0 = b; for (let i = 1; i <= n; i++) { const u = Math.round(a0 + (x - a0) * i / n), v = Math.round(b0 + (y - b0) * i / n); s += two(u - a) + two(v - b); a = u; b = v; } } return s; }
function decode(t) { let a = parseInt(t.slice(0, 3), 36), b = parseInt(t.slice(3, 6), 36); const o = [[a * U, b * U]]; for (let i = 6; i + 4 <= t.length; i += 4) { a += parseInt(t.slice(i, i + 2), 36) - 648; b += parseInt(t.slice(i + 2, i + 4), 36) - 648; o.push([a * U, b * U]); } return o; }
let mine = ''; function address() { mine = P.name ? '#' + slug(P.name) : '#cut-' + code(); try { if (framed) location.hash = mine; else history.replaceState(null, '', location.pathname + location.search + mine); } catch (_) { } }
function arrive(h) { const m = /^#cut-([a-z0-9]{18,})$/.exec(h || ''); if (m) { const q = C.fromPolygon(G, decode(m[1]).flat()); if (!q || q.streets < 4) return false; cut(q, '', true); return true; } const n = G.ca.find((n, i) => i && '#' + slug(n) === h); if (!n) return false; lift(n, true); return true; }
addEventListener('hashchange', () => { if (G && location.hash !== mine && mode === 'look' && !visit) arrive(location.hash); });

new ResizeObserver(() => { if (E && G) size(); }).observe($('#stage')); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); E = null; $('#say').innerHTML = '<p>The graphics card let go of the model. Reload the page to set it up again.</p>'; });
const boot = d => start(d).catch(e => { $('#say').innerHTML = `<p>The model did not load. ${esc(e.message)}</p>`; console.error(e); }), hot = window.claude && window.claude.hot; // a new version of a hosted page keeps the piece that is on screen
if (hot && hot.ready) { hot.snapshot(() => ({ at: mine, pull })); hot.ready(boot); } else boot((hot && hot.data) || {});
globalThis.Lift = { get E() { return E; }, get G() { return G; }, get P() { return P; }, get V() { return V; }, get S() { return S; }, get pull() { return pull; }, set(p) { goal = pull = p; speed = 0; wake(); }, lift, see, leave, ready, go, get home() { return home; }, get beats() { return beats; }, get visit() { return visit; }, get busy() { return !!raf || loading || !!fly; }, tick, code, print, still(k) { canvas(k || 1); S.wide = clamp(V.dist / 9000, 1, 2.6); S.minpx = 1.05 * dpr; E.lazy = false; E.draw(); place(); } };
})();
