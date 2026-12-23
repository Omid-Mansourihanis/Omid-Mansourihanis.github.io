import {makeScene, ramp, css, STOPS} from './scene.js?v=2026-12-23';
import {tables, pool, needed, studies} from './study.js?v=2026-12-23';
import {shareChart, sheet, sheetPlan, faces, picture, tally, allChart, envelopes, pct, num, crisp} from './charts.js?v=2026-12-23';

const $ = s => document.querySelector(s), V = new URL(import.meta.url).search, FIRST = 80, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const get = async n => { const r = await fetch(`data/${n}${V}`); if (!r.ok) throw Error(n); return r.json(); };
const st = {b: null, step: 0, sel: 0, hov: -1, moved: false}, T0 = performance.now(); let items, streets, res, views = null, scene = null, pickSheet = () => -1, mark = () => {}, P = null, queued = 0, seed = 1;
const wide = () => innerWidth >= 1000, pane = id => ({j: Math.floor(id / st.b.fl), f: id % st.b.fl}), sideOf = id => st.b.s[pane(id).j];
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', unpack = s => { const o = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { const k = A64.indexOf(s[i]); o[2 * i] = k >> 3; o[2 * i + 1] = k & 7; } return o; };
const stored = id => { const {j, f} = pane(id), v = st.b.v[f]; return v && v[0] === j ? v[1] : -1; };

// ---------------------------------------------------------------- words
function words() {
  const b = st.b, z = b.says[st.step], all = `all ${num(b.n)} windows`, plan = b.plan ??= sheetPlan(b), S = plan.map(p => [faces(p.a), b.sides[p.k]]).sort((p, q) => q[1] - p[1]);
  $('#say').textContent = [
    `Building ${b.id} in ${b.c}. A study that knows only the address gives it the greenery of the streets within 500 m. From that, ${all} should see trees in ${Math.round(z[0])} of 100 lines of sight.`,
    `The nearest street is ${num(b.nm)} m from the middle of the building. Its greenery says ${Math.round(z[0])} of 100, for ${all}.`,
    `Averaged over its own windows, the building sees trees in ${Math.round(z[0])} of 100 lines of sight. ${all[0].toUpperCase() + all.slice(1)} still share one number.`,
    `Now each side has its own number: ${Math.round(S[0][1])} to the ${S[0][0]}, ${Math.round(S.at(-1)[1])} to the ${S.at(-1)[0]}. Same address, same street.`,
    `Every window has its own number now. They run from ${Math.round(b.lo)} to ${Math.round(b.hi)} of 100. Press a window to look out of it.`][st.step];
  const o = b.off[st.step]; $('#missn').textContent = Math.round(o); $('#misst').innerHTML = st.step === 4 ? 'points off. This is the view itself.' : `points of 100 off, on average, at these windows <small>${Math.round(Object.values(res.off)[st.step])} over all 667 buildings</small>`;
  $('#closer').textContent = st.step === 4 ? 'Back to the circle' : 'Move closer'; $('#sheett').textContent = st.step === 4 ? `All ${num(b.n)} windows: lines of sight out of 100 that end on a tree` : `All ${num(b.n)} windows, as the study sees them`;
}
function stamp() {
  const b = st.b, {j, f} = pane(st.sel), t = b.t[j][f], k = stored(st.sel), side = faces(b.az[j]); $('#stampn').textContent = Math.round(t);
  $('#stampt').textContent = `of 100 from this window, floor ${f + 1}, facing ${side}.` + (st.step < 4 ? ` The study says ${Math.round(b.says[st.step][st.sel])}.` : k < 0 ? ' The picture is stored for one window on each floor.' : '');
  const c = $('#view'); if (views && k >= 0) { const codes = st.codes = unpack(views.r[k]); picture(c, views, codes); if (scene) scene.setRays(scene.S.panes[st.sel], views.h, views.el, codes); } else { tally(c, t); if (scene) scene.setRays(null); }
  c.setAttribute('aria-label', `What a window on floor ${f + 1}, facing ${side}, looks out on: ${Math.round(t)} of 100 lines of sight end on a tree`);
}
const flat = () => { pickSheet = sheet($('#flat'), st.b, st.b.says[st.step], st.sel, st.hov, st.step, wide()); };
const paint = instant => { if (scene) scene.paint(Float32Array.from(st.b.says[st.step], v => v / 100), instant || still); };

// ---------------------------------------------------------------- camera
const near = (a, to) => { while (a - to > Math.PI) a -= 2 * Math.PI; while (a - to < -Math.PI) a += 2 * Math.PI; return a; };
function layout() { if (!scene) return; const r = $('#map').getBoundingClientRect(); if (wide()) { const s = $('#sheet').getBoundingClientRect(), t = $('#text').getBoundingClientRect(), q = $('#stamp').getBoundingClientRect(); scene.view = {l: t.right - r.left + 34, r: innerWidth > 1240 ? r.right - q.left + 4 : 16, t: 10, b: r.bottom - s.top + 6}; } else { scene.view = {l: 0, r: 0, t: 0, b: 0}; $('#stage').style.setProperty('--zt', `${$('#map').offsetTop + 10}px`); } }
function aim(jump) {
  if (!scene) return; layout(); const b = st.b, S = scene.S, to = scene.to, {j, f} = pane(st.sel), q = S.panes[st.sel], az = b.az[j] * Math.PI / 180, turn = .62;
  if (st.step === 0) Object.assign(to, {x: 0, y: 0, z: 0, d: scene.fit(595), pitch: 1.02});
  if (st.step === 1) { const n = S.near, R = (b.R + Math.hypot(...n)) * .72 + 14; Object.assign(to, {x: n[0] * .42, y: n[1] * .42, z: 2, d: scene.fit(R), pitch: .72, yaw: near(Math.atan2(n[0], n[1]) + turn, scene.cam.yaw)}); }
  if (st.step === 2) Object.assign(to, {x: 0, y: 0, z: S.H * .4, d: scene.fit(b.R * 1.02 + 5), pitch: .5});
  if (st.step === 3) { let best = -1, y = to.yaw; const p = b.plan; p.forEach((s, i) => { const n = p[(i + 1) % p.length], d = Math.abs(b.sides[s.k] - b.sides[n.k]); if (d > best) { best = d; const m = Math.atan2(s.n[0] + n.n[0], s.n[1] + n.n[1]); y = m; } }); Object.assign(to, {x: 0, y: 0, z: S.H * .4, d: scene.fit(b.R * .98 + 4), pitch: .42, yaw: near(y + .12, scene.cam.yaw)}); }
  if (st.step === 4) { const T = [turn, -turn, .9, -.9, .3, -.3, 1.15, -1.15, 0].find(t => scene.open(q.c[0] + q.n[0] * .6, q.c[1] + q.n[1] * .6, az + t, 45)) ?? .3; Object.assign(to, {x: q.c[0] + q.n[0] * 1.5, y: q.c[1] + q.n[1] * 1.5, z: q.c[2], d: scene.fit(Math.min(b.R, 12)), pitch: .3, yaw: near(az + T, scene.cam.yaw)}); }
  st.moved = false; if (jump || still) Object.assign(scene.cam, to); wake();
}
let last = 0, busy = false; function wake() { if (!busy) { busy = true; last = performance.now(); requestAnimationFrame(tick); } }
function tick(t) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; const {cam, to, S} = scene, k = 1 - Math.exp(-dt * 3.6); let go = 0;
  for (const q of ['x', 'y', 'z', 'yaw', 'pitch']) { const d = to[q] - cam[q]; cam[q] += d * k; go += Math.abs(d) * (q === 'yaw' || q === 'pitch' ? 60 : 1); } const l = Math.log(to.d / cam.d); cam.d *= Math.exp(l * k); go += Math.abs(l) * 60;
  if (S.T < 1) { S.T = Math.min(1, S.T + dt * 1.25); go += 1; } const B = st.step === 4 ? 1 : 0, N = st.step === 1 ? 1 : 0; S.burst += (B - S.burst) * (1 - Math.exp(-dt * 5)); S.nearA = (S.nearA || 0) + (N - (S.nearA || 0)) * (1 - Math.exp(-dt * 6)); go += Math.abs(B - S.burst) + Math.abs(N - S.nearA);
  scene.render(); tags(); if (go > .02) requestAnimationFrame(tick); else { Object.assign(cam, to); S.burst = B; S.nearA = N; scene.render(); tags(); busy = false; document.body.dataset.idle = 1; }
}
function tags() {   // the numbers that hang on the building
  const b = st.b, S = scene.S, box = $('#tags'), L = []; if (st.step <= 2) L.push([[0, 0, S.H + (st.step ? 1.5 : 6)], `<b>${Math.round(b.says[st.step][0])}</b> for every window`, '', 1]);
  if (st.step === 3) for (const p of b.plan) { const q = p.js.reduce((s, j) => [s[0] + b.px[j] / 10 / p.js.length, s[1] + b.py[j] / 10 / p.js.length], [0, 0]), e = scene.eye, f = (e[0] - q[0]) * p.n[0] + (e[1] - q[1]) * p.n[1]; L.push([[q[0], q[1], S.H * .98 + .8], `<b>${Math.round(b.sides[p.k])}</b> ${faces(p.a)} side`, '', f > 0 ? 1 : 0]); }
  if (st.step === 4) { const q = S.panes[st.sel]; L.push([[q.c[0] + q.n[0] * .2, q.c[1] + q.n[1] * .2, q.c[2] + 7], `<b>${Math.round(b.t[q.j][q.f])}</b> of 100`, 'pick', 1]); }
  while (box.children.length < L.length) box.append(document.createElement('span')); const off = wide() ? 0 : $('#map').offsetTop, W = $('#map').clientWidth;
  [...box.children].forEach((e, i) => { const l = L[i]; if (!l) { e.style.opacity = 0; return; } if (e._h !== l[1]) { e.innerHTML = e._h = l[1]; e.className = l[2]; e._w = e.offsetWidth; } const p = scene.project(l[0]), x = Math.max(4, Math.min(W - e._w - 4, p[0] - e._w / 2)); e.style.opacity = l[3]; e.style.transform = `translate(${x.toFixed(1)}px,${(p[1] - 34 + off).toFixed(1)}px)`; });
}

// ---------------------------------------------------------------- changes
function setStep(k, o = {}) { st.step = k; document.querySelector(`#steps [value="${k}"]`).checked = true; words(); stamp(); flat(); paint(o.jump); delete document.body.dataset.idle; aim(o.jump); keep(); }
function choose(id) { st.sel = id; if (scene) scene.S.sel = id; stamp(); flat(); words(); if (st.step === 4) aim(); else wakeIf(); keep(); }
const wakeIf = () => scene && wake();
function startWindow(b) { let best = -1, id = 0; for (const [f, [j]] of Object.entries(b.v)) { let d = Math.abs(b.t[j][f] - b.says[0][0]) + Math.min(2, +f) * 12; if (scene) { const q = scene.S.panes[j * b.fl + +f], a = b.az[j] * Math.PI / 180; if ([.62, -.62].some(t => scene.open(q.c[0] + q.n[0] * .6, q.c[1] + q.n[1] * .6, a + t, 45))) d += 30; } if (d > best) { best = d; id = j * b.fl + +f; } } return id; }
function open(b, o = {}) { st.b = b; st.hov = -1; b.plan ??= sheetPlan(b); if (scene) scene.setBuilding(b, items, streets); st.sel = o.sel ?? startWindow(b); if (scene) { scene.S.sel = st.sel; scene.S.hov = -1; const a = b.az[pane(st.sel).j] * Math.PI / 180; scene.to.yaw = near(a + .6, scene.cam.yaw); } mark(b); setStep(o.step ?? st.step, o); paint(true); wakeIf(); }
let ready = false; function keep() { if (ready) history.replaceState(null, '', `#b=${st.b.id}&step=${st.step}`); }
function another() { const pool = items.filter(b => b !== st.b && b.fl >= 2 && b.n >= 40 && b.n <= 500); open(pool[Math.random() * pool.length | 0], {step: st.step}); }

// ---------------------------------------------------------------- hands
function hands() {
  const c = $('#map'); let drag = null, pts = new Map(), pinch = 0; const at = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const zoom = f => { const {to} = scene, b = st.b; to.d = Math.max(scene.fit(5), Math.min(scene.fit(700), to.d * f)); wake(); };
  c.addEventListener('pointerdown', e => { pts.set(e.pointerId, at(e)); drag = {p: at(e), s: at(e), yaw: scene.to.yaw, pitch: scene.to.pitch, far: 0, touch: e.pointerType === 'touch'}; if (!drag.touch) c.setPointerCapture(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  c.addEventListener('pointermove', e => {
    const p = at(e); if (pts.has(e.pointerId)) pts.set(e.pointerId, p); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; drag = null; return; }
    if (drag && pts.size) { const dx = p[0] - drag.s[0], dy = p[1] - drag.s[1]; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 4) { c.classList.add('grab'); scene.to.yaw = drag.yaw + dx * .006; if (!drag.touch) scene.to.pitch = Math.max(.12, Math.min(1.5, drag.pitch + dy * .005)); scene.cam.yaw = scene.to.yaw; scene.cam.pitch = scene.to.pitch; wake(); } return; }
    const id = st.step >= 2 ? scene.pick(...p) : -1; if (id !== st.hov) { st.hov = scene.S.hov = id; c.classList.toggle('point', id >= 0); flat(); wake(); }
  });
  const up = e => { const d = drag; pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; drag = null; c.classList.remove('grab'); if (e.type === 'pointerup' && d && d.far <= 4) { if (st.step < 2) return; const id = scene.pick(...at(e)); if (id >= 0) { choose(id); if (st.step < 4) setStep(4); } } };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { if (st.hov >= 0) { st.hov = scene.S.hov = -1; flat(); wake(); } });
  let ht; c.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(Math.max(-40, Math.min(40, e.deltaY)) * .008)); } else { const h = $('#hint'); h.textContent = `Hold ${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} and scroll to zoom. Drag to turn.`; h.classList.add('on'); clearTimeout(ht); ht = setTimeout(() => h.classList.remove('on'), 1400); } }, {passive: false});
  c.addEventListener('keydown', e => { const k = {ArrowLeft: () => scene.to.yaw -= .2, ArrowRight: () => scene.to.yaw += .2, ArrowUp: () => scene.to.pitch = Math.min(1.5, scene.to.pitch + .1), ArrowDown: () => scene.to.pitch = Math.max(.12, scene.to.pitch - .1), '+': () => zoom(.8), '=': () => zoom(.8), '-': () => zoom(1.25)}[e.key]; if (k) { e.preventDefault(); k(); wake(); } });
  $('#zin').onclick = () => zoom(.72); $('#zout').onclick = () => zoom(1.38);
  c.addEventListener('webglcontextlost', e => e.preventDefault()); c.addEventListener('webglcontextrestored', () => location.reload());
}
function both() {
  document.querySelectorAll('#steps input').forEach(i => i.addEventListener('change', () => setStep(+i.value))); $('#closer').onclick = () => setStep((st.step + 1) % 5); $('#other').onclick = another;
  const f = $('#flat'), at = e => { const r = f.getBoundingClientRect(); return pickSheet(e.clientX - r.left, e.clientY - r.top); };
  f.addEventListener('pointermove', e => { const id = at(e); if (id !== st.hov) { st.hov = id; if (scene) scene.S.hov = id; flat(); wakeIf(); } }); f.addEventListener('pointerleave', () => { st.hov = -1; if (scene) scene.S.hov = -1; flat(); wakeIf(); }); f.addEventListener('click', e => { const id = at(e); if (id >= 0) { choose(id); if (st.step < 4) setStep(4); } });
  let w = 0; new ResizeObserver(() => { if (innerWidth === w && st.h === innerHeight) return; w = innerWidth; st.h = innerHeight; flat(); aim(true); }).observe($('#stage'));
  addEventListener('hashchange', () => { const h = hash(); if (h.b && (h.b !== st.b || h.step !== st.step)) open(h.b, {step: h.step}); });
}
const hash = () => { const q = new URLSearchParams(location.hash.slice(1)), k = +q.get('step'); return {b: items.find(b => b.id === +q.get('b')), step: k >= 0 && k <= 4 ? Math.floor(k) : 0}; };

// ---------------------------------------------------------------- the studies
const NAMES = ['Streets within 500 m', 'The nearest street', 'The building', 'The side of the building', 'The window itself'], people = v => { const n = 200 * 100 ** (v / 100), p = 10 ** Math.floor(Math.log10(n) - 1); return Math.round(n / p) * p; };
function study() {
  const box = $('#c-study'); box.innerHTML = NAMES.map(n => `<div><h3>${n}</h3><canvas aria-hidden="true"></canvas><p></p></div>`).join(''); const cells = [...box.children], N = $('#n'), K = $('#k'), R = $('#r'); let kNow = 0;
  const run = () => {
    queued = 0; const n = people(+N.value), k = +K.value, r = +R.value; if (k !== kNow) { P = pool(items, k); kNow = k; } const F = studies(P, n, r, seed * 7919); $('#nv').textContent = num(n); $('#kv').textContent = k === 1 ? 'as here' : `${k} times`;
    st.F = F.map(f => f.reduce((a, b) => a + b, 0)); cells.forEach((c, m) => { envelopes(c.querySelector('canvas'), F[m]); const q = needed(P.share[m], r); c.querySelector('p').innerHTML = `<strong>${st.F[m]}</strong> of 100 found it. Needed: ${num(q >= 1000 ? Math.round(q / 100) * 100 : Math.round(q / 10) * 10)} people.`; });
    $('#kt').textContent = k === 1 ? `Places differ little in these four cities, and a national study compares places that differ far more. Move the second slider to see what that does: the windows inside each neighborhood stay as they are, and only the circles move apart.` : `With circles ${k} times as far apart, the streets within 500 m catch ${pct(P.share[0])}% of the difference between windows, and a study needs ${pct(1 / P.share[0] / 100)} times as many people as one that knows the window. This is a thought experiment: how far apart places lie across the country was not measured here.`;
  };
  const ask = () => { if (!queued) queued = requestAnimationFrame(run); }; [N, K, R].forEach(e => e.addEventListener('input', ask)); $('#again').onclick = () => { seed++; ask(); };
  let done = false; new IntersectionObserver((e, o) => { if (e[0].isIntersecting && !done) { done = true; run(); o.disconnect(); new ResizeObserver(ask).observe(box); } }, {rootMargin: '300px'}).observe(box); st.run = run;
}

// ---------------------------------------------------------------- start
(async () => {
  $('#ramp').style.background = `linear-gradient(90deg,${STOPS.map(([t, c]) => `${css(c)} ${t * 100}%`).join(',')})`;
  try { await Promise.all([document.fonts.load('700 40px Rokkitt'), document.fonts.load('600 14px "Hanken Grotesk"')]).catch(() => {}); [items, streets, res] = await Promise.all(['buildings.json', 'streets.json', 'results.json'].map(get)); } catch (e) { document.body.classList.add('nogl'); $('#say').textContent = 'The data of the building could not be loaded. Reload the page to try again. The text below works without it.'; document.body.dataset.ready = 'failed'; return; }
  for (const b of items) { b.n0 = b.n; } tables(items, res.fit); const S = res.shares, sh = [S.street500, S.near_street, S.building, S.side, [1]]; document.querySelectorAll('#steps b').forEach((e, i) => { e.textContent = `${pct(sh[i][0])}%`; });
  try { scene = makeScene($('#map')); } catch (e) { console.warn(e); } if (!scene) { document.body.classList.add('nogl'); $('#hint').textContent = 'The 3D view needs WebGL 2, which this browser does not offer. The windows are complete without it.'; }
  const h = hash(); both(); if (scene) hands(); mark = allChart($('#c-all'), items, res.fit, b => { open(b, {step: Math.max(2, st.step)}); $('#stage').scrollIntoView({behavior: still ? 'auto' : 'smooth'}); });
  open(h.b || items.find(b => b.id === FIRST), {step: h.b ? h.step : 0, jump: true}); ready = true; shareChart($('#c-share'), S); study(); document.body.dataset.ready = 1;
  window.__page = {st, items, res, get scene() { return scene; }, get P() { return P; }, pool, studies, needed, setStep, open, choose, people};
  get('views.json').then(v => { views = v; stamp(); wakeIf(); document.body.dataset.views = 1; }).catch(() => {});
})();
