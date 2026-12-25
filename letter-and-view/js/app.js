// The page: loads one project at a time, counts who sees the building, and moves the model.
import {makeSite, FT, SEES} from './core.js';
import {makeScene, INKS} from './scene.js';
import {charts, about} from './charts.js';

const $ = id => document.getElementById(id), fmt = v => Math.round(v).toLocaleString('en-US'), canvas = $('map'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => innerWidth <= 820, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ten = v => fmt(Math.round(v / 10) * 10), hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), INK = Object.fromEntries(Object.entries(INKS).map(([k, v]) => [k, hex(v)]));
const scene = makeScene(canvas), A = {line: 1500, row: 0, bare: 0, floors: 3, b: null, site: null, sel: null, share: [], colors: [], job: null, hover: null}; let D = null, setChart = () => {};
if (!scene) $('r-all').textContent = 'This model needs WebGL 2, which this browser does not offer. The charts below work without it.';

const cache = new Map(); async function load(id, onByte) {
  if (cache.has(id)) return cache.get(id);
  const [js, res] = await Promise.all([fetch(`data/${id}.json`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }), fetch(`data/${id}-surface.json`)]); if (!res.ok) throw Error(res.status);
  const rd = res.body.getReader(), parts = []; let n = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); n += value.length; onByte(n); }
  // the surface is gzip in base64, because plain JSON is served to every visitor
  const t = atob(JSON.parse(await new Blob(parts).text()).gzip), z = new Uint8Array(t.length); for (let i = 0; i < z.length; i++) z[i] = t.charCodeAt(i); const buf = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const s = makeSite(js, new Uint8Array(buf)); cache.set(id, s); return s;
}

// ---- counting, in small slices so that the model keeps moving
function recount() {
  const s = A.site; if (!s) return; const z = s.build(A.b, A.row, A.bare); scene.setBlock(A.b, z, A.row); A.zb = z; const next = new Float32Array(s.homes.length); let k = 0; A.gen = (A.gen || 0) + 1;
  A.job = () => { const t = performance.now(); while (k < s.order.length && performance.now() - t < 11) { const i = s.order[k++]; next[i] = s.homes[i].n > 0 ? s.share(i) : 0; A.share[i] = next[i]; } if (k >= s.order.length) { A.job = null; A.counted = true; tell(); if (A.sel != null) card(A.sel); } A.paint = true; }; wake();
}
function tell() {
  if (!A.counted) { $('r-all').textContent = 'Counting windows.'; return; }
  const s = A.site; let inn = 0, out = 0, mail = 0; s.homes.forEach((h, i) => { const v = A.share[i] * h.n; if (h.ft <= A.line) { inn += v; mail += h.n; } else out += v; }); const all = inn + out, r = v => v < 1 ? '0' : v < 10 ? 'a few' : v < 100 ? fmt(v) : fmt(Math.round(v / 10) * 10);
  $('r-all').textContent = all < 1 ? 'Nobody within a kilometer would see this building from a window.' : `${about(all).replace(/^./, c => c.toUpperCase())} would see this building from a window.`; $('r-inn').textContent = r(inn); $('r-outn').textContent = r(out); $('r-in').style.width = (all < 1 ? 0 : 100 * inn / all) + '%'; $('r-out').style.width = (all < 1 ? 0 : 100 * out / all) + '%';
}
const kind = i => { const h = A.site.homes[i], see = A.share[i] > .02; return h.ft <= A.line ? see ? 'both' : 'letter' : see ? 'view' : 'none'; };
function paint(dt) {   // homes slide from their old color to the new one
  let busy = false; const k = calm ? 1 : Math.min(1, dt / 130); A.site.homes.forEach((h, i) => { const c = A.colors[i], t = INK[kind(i)], s = kind(i) === 'both' || kind(i) === 'view' ? .35 + .65 * Math.min(1, A.share[i] * 1.6) : 1, base = h.ft <= A.line ? INK.letter : INK.none; for (let q = 0; q < 3; q++) { const goal = base[q] + (t[q] - base[q]) * s, d = goal - c[q]; if (Math.abs(d) > .003) { c[q] += d * k; busy = true; } } if (i === A.hover || i === A.sel) busy = busy || false; });
  scene.paintHomes(A.colors.map((c, i) => i === A.hover || i === A.sel ? c.map(v => v * .72) : c)); return busy;
}

// ---- controls
function change(fromUser = true) { if (fromUser) hint(''); recount(); buttons(); }
function buttons() { const s = A.site; $('fl').textContent = A.floors; $('fl-').disabled = A.floors <= 1 || !s.reshape(s.block, A.floors - 1); $('fl+').disabled = A.floors >= 8; }
function floors(d) { const s = A.site, f = clamp(A.floors + d, 1, 8), q = s.reshape(A.b, f); if (!q) return; A.b = q; A.floors = f; change(); }
function setLine(v) { A.line = v; $('line').value = v; $('line-v').textContent = fmt(v) + ' ft'; setChart(v); if (scene && A.site) { scene.S.R = v * FT; tell(); A.paint = true; if (A.sel != null) caption(); wake(); } }
$('line').addEventListener('input', e => setLine(+e.target.value)); $('fl-').addEventListener('click', () => floors(-1)); $('fl+').addEventListener('click', () => floors(1));
$('row').addEventListener('change', e => { A.row = +e.target.value; change(); }); $('bare').addEventListener('change', e => { A.bare = +e.target.value; change(); });
$('far').addEventListener('click', () => { const s = A.site, q = s.reshape({...s.far, h: A.b.h}, A.floors); if (q) glide(q); });
$('reset').addEventListener('click', () => { start(); put(false); setLine(1500); home(); change(false); }); $('site').addEventListener('change', e => open(e.target.value));
function glide(q) { if (calm) { A.b = q; change(); return; } const a = {...A.b}; let t0 = null; A.move = t => { t0 ??= t; const k = Math.min(1, (t - t0) / 650), e = k * k * (3 - 2 * k); A.b = {...q, x: a.x + (q.x - a.x) * e, y: a.y + (q.y - a.y) * e}; scene.setBlock(A.b, A.zb, A.row); if (k >= 1) { A.move = null; change(); } }; wake(); }
function start() { const s = A.site; A.b = {...s.block}; A.floors = s.js.floors; A.row = 0; A.bare = 0; for (const n of ['row', 'bare']) document.querySelector(`input[name=${n}][value="0"]`).checked = true; }
let hintT = 0; function hint(t) { const e = $('hint'); if (t) e.textContent = t; e.style.opacity = t ? 1 : 0; clearTimeout(hintT); }

// ---- the postcard: the view from one window
function card(i) { const s = A.site; A.sel = i; A.win = s.best(i); if (!A.win) return; put(true); A.zoomed = scene.postcard($('view'), A.win, s.pieces(A.win, A.b, A.zb)); caption(); A.paint = true; wake(); }
function caption() { const h = A.site.homes[A.sel], w = A.win, om = w.om, letter = h.ft <= A.line, moons = om / .2; $('c-1').textContent = `Floor ${w.f}, ${ten(h.ft)} feet from the lot. ${letter ? 'This home gets the letter.' : 'No letter comes here.'}`; $('c-2').textContent = om >= SEES ? `The building fills ${om < 10 ? om.toFixed(1) : fmt(om)} square degrees, as much as ${fmt(moons < 100 ? moons : Math.round(moons / 10) * 10)} full moons. The dashed line is its full outline.${A.zoomed > 1.25 ? ` The picture is zoomed in ${A.zoomed.toFixed(1)} times.` : ''}${A.site.crosses(w) ? ' The houses are drawn simpler than the scan, so one stands in the way here.' : ''}` : om > 0 ? 'Only a sliver of the building shows, too little to count as a view.' : 'From here the building is out of sight.'; }
function put(v) { $('card').hidden = !v; if (!v) { A.sel = null; A.paint = true; wake(); } } $('c-x').addEventListener('click', () => put(false));
let turn = 0; $('stand').addEventListener('click', () => { const s = A.site, see = s.homes.map((h, i) => i).filter(i => A.share[i] > .02 && s.homes[i].n >= .5), no = see.filter(i => s.homes[i].ft > A.line), yes = see.filter(i => s.homes[i].ft <= A.line), list = turn % 2 ? (yes.length ? yes : no) : (no.length ? no : yes); turn++; if (!list.length) { hint('No home has this building in view. Try bare trees.'); return; } // of a few homes, the one with the largest view that the drawing does not block
  let p = null, m = 0; for (const [L, n] of [[list, 12], [see, 12]]) { for (let k = 0; k < n && p == null || k < 6; k++) { const i = L[Math.random() * L.length | 0], q = s.best(i); if (q && q.om > m && !s.crosses(q)) { m = q.om; p = i; } } if (p != null) break; } card(p ?? list[0]); hint(''); if (narrow()) $('stage').scrollIntoView({behavior: calm ? 'auto' : 'smooth'}); });

// ---- moving the model
const cam = scene?.cam, to = scene?.to; function frame() { if (narrow()) scene.view = {l: 0, r: 0, t: 0, b: 0}; else scene.view = {l: 400, r: 20, t: 10, b: 56}; }
function home(jump) { const s = A.site; frame(); let x = 0, y = 0, n = 0; s.homes.forEach(h => { const v = h.n * (h.s[0] + .02); x += (h.cx - 0) * v; y += h.cy * v; n += v; }); to.yaw = n ? Math.atan2(y / n, x / n) + .35 : -1; while (to.yaw - cam.yaw > Math.PI) to.yaw -= 2 * Math.PI; while (to.yaw - cam.yaw < -Math.PI) to.yaw += 2 * Math.PI; to.pitch = narrow() ? .95 : .78; to.d = scene.fit(narrow() ? 900 : 1120); const c = Math.cos(to.yaw), q = Math.sin(to.yaw); to.x = c * 40; to.y = q * 40; to.z = s.ground(0, 0); if (jump || calm) Object.assign(cam, to); }
const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, ptr = new Map(); let mode = null, grab = null, moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', e => { if (!A.site) return; const [x, y] = at(e), hit = scene.pick(x, y); ptr.set(e.pointerId, [x, y]); moved = 0; if (ptr.size === 1) { mode = hit === 'block' ? 'block' : 'turn'; if (mode === 'block') { const p = scene.onPlane(x, y, A.zb + A.b.h * .6); grab = p && [p[0] - A.b.x, p[1] - A.b.y]; A.move = null; } } else { mode = 'pinch'; const q = [...ptr.values()]; pinch = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); } canvas.setPointerCapture(e.pointerId); canvas.classList.toggle('drag', mode !== null); });
canvas.addEventListener('touchstart', e => { if (mode === 'block' || e.touches.length > 1) e.preventDefault(); }, {passive: false}); canvas.addEventListener('touchmove', e => { if (mode === 'block' || mode === 'pinch') e.preventDefault(); }, {passive: false});
canvas.addEventListener('pointermove', e => {
  if (!A.site) return; const [x, y] = at(e), p = ptr.get(e.pointerId);
  if (!p) { A.at = [x, y]; wake(); return; } const dx = x - p[0], dy = y - p[1]; moved += Math.abs(dx) + Math.abs(dy); ptr.set(e.pointerId, [x, y]);
  if (mode === 'block' && grab) { const q = scene.onPlane(x, y, A.zb + A.b.h * .6); if (q) slide(q[0] - grab[0], q[1] - grab[1]); }
  else if (mode === 'pinch' && ptr.size > 1) { const q = [...ptr.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (pinch) to.d = cam.d = clamp(cam.d * pinch / d, 350, 6500); pinch = d; wake(); }
  else if (mode === 'turn') { to.yaw = cam.yaw -= dx * .006; to.pitch = cam.pitch = clamp(cam.pitch + dy * .005, .16, 1.5); wake(); }
});
function slide(x, y) { const s = A.site, b = A.b, f = (u, v) => { const q = {...b, x: u, y: v}; return s.fits(q) ? q : null; }; let q = f(x, y); if (!q) { let lo = 0, hi = 1; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; f(b.x + (x - b.x) * m, b.y + (y - b.y) * m) ? lo = m : hi = m; } q = f(b.x + (x - b.x) * lo, b.y + (y - b.y) * lo); for (const a of [.6, -.6, 1.2, -1.2]) { const c = Math.cos(a), n = Math.sin(a), u = x - b.x, v = y - b.y, p = f(b.x + (u * c - v * n) * .5, b.y + (u * n + v * c) * .5); if (p && Math.hypot(p.x - x, p.y - y) < Math.hypot((q || b).x - x, (q || b).y - y)) q = p; } } if (q && (q.x !== b.x || q.y !== b.y)) { A.b = q; hint(''); recount(); } }
const up = e => { if (!ptr.delete(e.pointerId)) return; if (!ptr.size) { scene.S.hot = 0; if (e.pointerType === 'mouse') A.at = at(e); if (moved < 6 && mode === 'turn' && e.type === 'pointerup') { const h = scene.pick(...at(e)); if (typeof h === 'number') { card(h); hint(''); } } mode = null; canvas.classList.remove('drag'); } else mode = 'turn'; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { A.at = null; A.hover = null; scene.S.hot = 0; A.paint = true; wake(); });
canvas.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); to.d = clamp(to.d * Math.exp(clamp(e.deltaY, -60, 60) * .006), 350, 6500); wake(); }, {passive: false});
const zoom = k => { to.d = clamp(to.d * k, 350, 6500); if (calm) cam.d = to.d; wake(); }; $('zin').addEventListener('click', () => zoom(.7)); $('zout').addEventListener('click', () => zoom(1.42));
canvas.addEventListener('keydown', e => { const k = {ArrowLeft: [-.18, 0], ArrowRight: [.18, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1]}[e.key]; if (k) { to.yaw += k[0]; to.pitch = clamp(to.pitch + k[1], .16, 1.5); } else if (e.key === '+' || e.key === '=') zoom(.8); else if (e.key === '-') zoom(1.25); else return; e.preventDefault(); wake(); });

// ---- labels and the loop
function tag(el, p, text, dy = 0) { if (!p) { el.style.opacity = 0; return; } if (text != null) el.textContent = text; const r = canvas.getBoundingClientRect(), w = el.offsetWidth, l = narrow() ? 6 : 400, x = p[0] - w / 2; if (x < l || x + w > r.width - 6 || p[1] < 6 || p[1] > r.height - 30) { el.style.opacity = 0; return; } el.style.transform = `translate(${Math.round(x)}px,${Math.round(p[1] + dy)}px)`; el.style.opacity = 1; }
function labels() {
  const s = A.site, S = scene.S; let best = null; for (let k = 0; k < 24; k++) { const a = cam.yaw + (k - 12) / 12 * 1.5, q = scene.onLine(a, S.R), p = scene.project([...q, s.ground(...q)]); if (p[0] > (narrow() ? 90 : 500) && p[0] < canvas.clientWidth - 90 && (!best || p[1] > best[1])) best = p; } tag($('t-line'), best, `Letters go to ${fmt(A.line)} feet`, 8);
  let up = null; if (!narrow() && A.line !== 1000) for (let k = 0; k < 24; k++) { const a = cam.yaw + Math.PI + (k - 12) / 12 * 1.2, q = scene.onLine(a, S.R0), u = scene.project([...q, s.ground(...q)]); if (u[0] > 580 && u[0] < canvas.clientWidth - 200 && (!up || u[1] < up[1])) up = u; } tag($('t-old'), up, null, -34);
  const p = scene.project([A.b.x, A.b.y, A.zb + A.b.h]); tag($('t-block'), p, `${s.js.name}, ${fmt(s.js.sqft / 1000)},000 sq ft`, -38);
  if (A.hover != null && mode === null) { const h = s.homes[A.hover], q = scene.project([h.cx, h.cy, h.z + h.h]), v = A.share[A.hover] > .02; tag($('t-home'), q, `${h.n < 1 ? 'Hardly anyone' : 'About ' + fmt(h.n) + (h.n < 1.5 ? ' person' : ' people')}, ${ten(h.ft)} ft. ${v ? 'Sees it' : 'No view'}, ${h.ft <= A.line ? 'letter' : 'no letter'}`, -36); } else $('t-home').style.opacity = 0;
}
let raf = 0, last = 0; function wake() { if (!raf) raf = requestAnimationFrame(tick); }
function tick(t) {
  raf = 0; if (!A.site) return; const dt = Math.min(60, t - last || 16); last = t; let busy = false; A.move?.(t); if (A.job) { A.job(); busy = true; } if (A.move) busy = true;
  const k = calm ? 1 : 1 - Math.exp(-dt / 110); for (const q of ['x', 'y', 'z', 'd', 'yaw', 'pitch']) { const d = to[q] - cam[q]; if (Math.abs(d) > (q === 'yaw' || q === 'pitch' ? 4e-4 : .3)) { cam[q] += d * k; busy = true; } else cam[q] = to[q]; }
  const B = A.bare - scene.S.bare; if (Math.abs(B) > .01) { scene.S.bare += calm ? B : clamp(B, -dt / 420, dt / 420); scene.S.dirty = true; busy = true; } else if (B) { scene.S.bare = A.bare; scene.S.dirty = true; }
  if (A.at && !ptr.size) { const h = scene.pick(...A.at); A.at = null; const id = typeof h === 'number' ? h : null; if (id !== A.hover) { A.hover = id; A.paint = true; } scene.S.hot = h === 'block' ? 1 : 0; canvas.classList.toggle('onblock', h === 'block'); canvas.classList.toggle('onhome', id != null); } if (mode === 'block') scene.S.hot = 1;
  if (A.paint) { A.paint = paint(dt); busy = busy || A.paint; } scene.render(); labels(); if (busy) wake();
}

async function open(id) {
  const p = D.projects.find(q => q.id === id); $('site').value = id; $('note').textContent = p.note || ''; $('r-all').textContent = 'Building the model.'; put(false); hint(''); const my = A.asked = (A.asked || 0) + 1;
  try { const s = await load(id, n => { if (my === A.asked) $('r-all').textContent = `Building the model, ${(n / 1e6).toFixed(1)} MB`; }); if (my !== A.asked) return; A.site = s; A.counted = false; $('r-inn').textContent = $('r-outn').textContent = '\u00a0'; $('r-in').style.width = $('r-out').style.width = 0; A.share = s.homes.map(() => 0); A.colors = s.homes.map(() => [...INK.none]); A.hover = null; start(); scene.setSite(s); scene.S.bare = 0; home(true); setLine(A.line); change(false); hint('Drag the black building. Click a home.'); hintT = setTimeout(() => hint(''), 9000); }
  catch (e) { console.error(e); $('r-all').textContent = 'The model could not be loaded. Try again.'; }
}
addEventListener('resize', () => { if (A.site) { frame(); to.d = Math.max(to.d, 400); wake(); } }); canvas.addEventListener('webglcontextrestored', () => location.reload());
fetch('data/summary.json').then(r => r.json()).then(d => {
  D = d; const P = [...d.projects].sort((a, b) => b.see - a.see); $('site').innerHTML = ''; for (const p of P) { const o = document.createElement('option'); o.value = p.id; o.textContent = `${p.full}${p.mw ? ', ' + p.mw : ''}`; $('site').append(o); } setChart = charts(d, setLine); $('missing').textContent = !d.projects.some(p => p.id === 'charlotte') ? 'The site on Charlotte Drive is being counted again and will follow.' : ''; if (scene) open((d.projects.find(p => p.id === 'embedded') || P[0]).id); else setLine(1500);
});
if (window.top === window) $('take').hidden = false;   // files can be saved only where the page stands alone
if (/[?&]test/.test(location.search)) window.__app = {A, scene};
