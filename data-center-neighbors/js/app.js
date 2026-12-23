import * as g from './ground.js';
import {makeScene} from './scene.js';
import {trade, lotChart, forest, farChart, novaChart, pairs} from './charts.js';
const {G, P, RINGS} = g, $ = id => document.getElementById(id), num = v => Math.round(v).toLocaleString('en-US');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const km = m => m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';
const some = (n, one, many = one + 's') => n === 0 ? 'no ' + many : n === 1 ? 'one ' + one : (n < 10 ? ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n - 2] : num(n)) + ' ' + many;

const st = {mode: 'lot', spot: null, base: null, list: [], same: false, moved: false, swap: 0, wide: true, busy: false, solid: []};
let S, dirty = true, labels = [], last = 0;
const jobs = new Set();                                                     // running animations: each gets the time since its start, returns true when done
const kick = () => { if (!dirty) { dirty = true; requestAnimationFrame(frame); } };
function run(ms, step, done) {
  if (calm || !ms) { step(1); done?.(); kick(); return () => {}; }
  const j = {t0: 0, f: now => { j.t0 ||= now; const t = Math.min(1, (now - j.t0) / ms); step(t); if (t === 1) done?.(); return t === 1; }}; jobs.add(j); kick(); return () => jobs.delete(j);
}
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, mix = (a, b, t) => a + (b - a) * t;
function frame(now) {
  for (const j of [...jobs]) if (j.f(now)) jobs.delete(j);
  S.t = now / 1000 % 1000; S.draw(); place(); if (S.dotsPer !== st.per) { st.per = S.dotsPer; $('per').textContent = st.per === 1 ? 'One dot, one person' : `One white dot, ${st.per} people`; solid(); } dirty = jobs.size > 0; if (dirty) requestAnimationFrame(frame);
}

/* ---------- camera ---------- */
let stop = () => {};
function fly(to, ms = 1400, done) {
  stop(); const c = S.cam, a = {...c}, b = {...c, ...to}, far = Math.hypot(b.x - a.x, b.y - a.y) * Math.min(a.ppm, b.ppm) / S.w, dip = Math.min(.75, Math.max(0, far - .6) * .35);
  while (b.bear - a.bear > Math.PI) b.bear -= 2 * Math.PI; while (a.bear - b.bear > Math.PI) b.bear += 2 * Math.PI;
  stop = run(ms, t => { const e = ease(t), z = Math.exp(mix(Math.log(a.ppm), Math.log(b.ppm), e)) * (1 - dip * Math.sin(Math.PI * e)); c.ppm = z; c.pitch = mix(a.pitch, b.pitch, e); c.bear = mix(a.bear, b.bear, e);
    const w = a.ppm === b.ppm || dip ? e : (1 / a.ppm - 1 / Math.exp(mix(Math.log(a.ppm), Math.log(b.ppm), e))) / (1 / a.ppm - 1 / b.ppm); c.x = mix(a.x, b.x, w); c.y = mix(a.y, b.y, w); }, done);
}
const room = () => st.wide ? S.w * (1 - .32) : S.w;
const lotZoom = () => Math.min(room() / 2900, S.h / (st.wide ? 2250 : 2500)) * (S.box.side > 400 ? .86 : 1);
const hold = c => { c.ppm = Math.min(2.5, Math.max(.0085, c.ppm)); const mx = G.W / 2 - 3500, my = G.H / 2 - 3500; c.x = Math.max(-mx, Math.min(mx, c.x)); c.y = Math.max(-my, Math.min(my, c.y)); c.pitch = Math.max(0, Math.min(1.08, c.pitch)); };
const TILT = {pitch: .86, bear: -.3};
function toLot(ms) { fly({x: S.box.x, y: S.box.y, ppm: lotZoom(), ...(st.top ? {} : TILT)}, ms); }
function toAll(ms) {                                                              // all of them on one screen, between the text, the key and the bar
  const p = st.mode === 'today' ? P.now.filter(d => d.counted) : P.sites, xs = p.map(q => q.x), ys = p.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), top = st.wide ? st.solid[1][3] + 6 : 62, low = st.wide ? S.h - st.solid[2][1] + 4 : 46;
  const ppm = Math.min((room() - 30) / (x1 - x0 + 2600), (S.h - top - low) / ((y1 - y0 + 2200) * .95)); fly({x: (x0 + x1) / 2, y: (y0 + y1) / 2 + (top - low) / 2 / ppm, ppm, pitch: st.top ? 0 : .42, bear: 0}, ms);
}

/* ---------- names on the map ---------- */
function makeLabels() {
  const box = $('labels'), add = (cls, html, x, y, o = {}) => { const e = document.createElement('span'); e.className = cls; e.innerHTML = html; box.append(e); const l = {e, cls, x, y, w: e.offsetWidth, h: e.offsetHeight, on: true, ...o}; labels.push(l); return l; };
  st.ring = RINGS.map(r => add('ring', '', 0, 0, {r}));
  st.subLabel = add('sub', '', 0, 0); st.drag = add('drag', touch ? 'Drag it, or tap a new spot' : 'Drag it, or press a new spot', 0, 0);
  st.schoolLabels = [0, 1, 2, 3, 4].map(() => add('school', '', 0, 0, {on: false}));
  for (const [n, lon, la] of [['Loudoun', -77.66, 39.07], ['Fairfax', -77.255, 38.86], ['Prince William', -77.52, 38.66], ['Maryland, not counted', -77.255, 39.115]]) { const [x, y] = g.fromLonLat(lon, la); add('land', n, x, y, {max: .03}); }
  for (const [n, lon, la, min] of [['Dulles Airport', -77.4565, 38.9475, .012], ['Potomac River', -77.449, 39.0745, .02]]) { const [x, y] = g.fromLonLat(lon, la); add(n[0] === 'P' ? 'town river' : 'town', n, x, y, {min}); }
  P.towns.filter(t => t.name === 'Washington' || g.inside(t.x, t.y)).forEach((t, i) => add('town', t.name, t.x, t.y, {min: i < 12 ? .009 : i < 22 ? .02 : .035}));
}
function place() {
  const left = st.wide ? $('text').offsetLeft + $('text').offsetWidth + 6 : 4, taken = [...st.solid], fits = (x, y, w, h) => x > left && x + w < S.w - 6 && y > 6 && y + h < S.h - 6 && !taken.some(t => x < t[2] && x + w > t[0] && y < t[3] && y + h > t[1]);
  const put = (l, x, y, ok) => { const v = ok && l.on; if (v !== l.v) { l.e.style.visibility = v ? 'visible' : 'hidden'; l.v = v; } if (v) { l.e.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; taken.push([x - 6, y - 3, x + l.w + 6, y + l.h + 3]); } };
  const k = g.scale(S.box.y), lot = S.box.on > .5 && S.cam.ppm > .06;
  if (st.drag.on && lot && !st.busy && !jobs.size) { const [x, y] = S.project(S.box.x, S.box.y, 40); put(st.drag, x - st.drag.w / 2, y - st.drag.h - 26 - S.box.side * S.cam.ppm * .28, true); } else put(st.drag, 0, 0, false);
  for (const l of [st.ring[1], st.ring[2], st.ring[0]]) {                       // the number for 500 m gets the best place
    if (!lot || !l.n) { put(l, 0, 0, false); continue; }
    const h = S.box.side / 2 / k, r = l.r / k, line = []; for (let i = 0; i < 36; i++) { const t = i / 36 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); line.push(S.project(S.box.x + Math.sign(c) * h + c * r, S.box.y + Math.sign(s) * h + s * r)); }
    let spot = null; for (const [u, v] of [[.55, 1], [-.55, 1], [1, 0], [.55, -1], [-.55, -1]]) { const p = line.reduce((b, q) => q[0] * u + q[1] * v > b[0] * u + b[1] * v ? q : b), x = p[0] - l.w * (u > 0 ? .35 : .65), y = p[1] - l.h / 2; if (fits(x, y, l.w, l.h)) { spot = [x, y]; break; } }
    put(l, spot ? spot[0] : 0, spot ? spot[1] : 0, !!spot);
  }
  if (S.link && lot) { const [x, y] = S.project(st.sub.s.x, st.sub.s.y); put(st.subLabel, x + 9, y - 9, fits(x + 9, y - 9, st.subLabel.w, st.subLabel.h)); } else put(st.subLabel, 0, 0, false);
  for (const l of labels) if (!l.r && l !== st.subLabel && l !== st.drag) {
    if (!l.on || (l.cls === 'school' && !lot) || (l.min && S.cam.ppm < l.min) || (l.max && S.cam.ppm > l.max)) { put(l, 0, 0, false); continue; }
    const p = S.project(l.x, l.y), x = l.cls === 'school' ? p[0] - 12 : p[0] - l.w / 2, y = p[1] - l.h / 2; put(l, x, y, p[2] > 0 && fits(x, y, l.w, l.h));
  }
}
const say = (l, html) => { l.e.innerHTML = html; l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; };

/* ---------- the numbers ---------- */
let shown = 0, stopN = () => {};
function count(to, ms = 700) { stopN(); const a = shown; stopN = run(ms, t => { shown = mix(a, to, 1 - (1 - t) ** 3); $('n').textContent = num(shown); }); }
const about = (x, y) => { const t = g.nearestTown(x, y); return t ? 'near ' + t.name : ''; };
const can = (x, y) => g.inside(x, y), only = () => { $('hint').textContent = 'People are counted in Northern Virginia only'; $('hint').classList.add('on'); clearTimeout(st.hint); st.hint = setTimeout(() => $('hint').classList.remove('on'), 1700); };
function measure() {
  const {x, y, side} = S.box, c = g.count(x, y, side); st.now = c;
  for (const l of st.ring) { l.n = 1; say(l, `<b class="r${l.r}">${num(c[l.r].people)}</b>${l.r.toLocaleString('en-US')} m`); }
  return c;
}
function schools() {
  const {x, y, side} = S.box, near = g.schoolsNear(x, y, side, 1000), in500 = g.schoolsNear(x, y, side, 500);
  st.schoolLabels.forEach((l, i) => { const s = near[i]; l.on = !!s; if (s) { l.x = s.x; l.y = s.y; say(l, `<i></i>${escape(s.name)}`); } }); return in500;
}
const escape = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
function substation() {
  const {x, y} = S.box; st.sub = g.nearestSub(x, y); S.freeLine(S.link); S.link = null;
  if (st.sub.d < 5000) { S.link = S.line([[x, y, st.sub.s.x, st.sub.s.y]]); say(st.subLabel, `Substation, ${km(st.sub.d)}`); }
}
/* everything that follows once the building stands still */
function settle({say: words, base = true, ms = 700} = {}) {
  const {x, y, side} = S.box, c = measure(), here = g.ground(x, y, side), s = schools(); substation(); st.spot = {x, y};
  if (base) { st.base = {x, y, people: c[500].people}; st.moved = false; search(); S.path = null; }
  count(c[500].people, ms); $('unit').textContent = `people in ${num(c[500].homes)} homes live within 500 m of it`;
  if (words) $('say').innerHTML = st.said = words;
  const homes = Math.round(here.homes), why = homes > 1 ? `${homes === 1 ? 'One home stands' : num(homes) + ' homes stand'} on this lot, so it is not open land.` : here.taken ? 'A data center already stands on this lot.' : here.built > 5 ? `${Math.round(here.built)}% of this lot is already built up.` : here.wet > 5 ? `${Math.round(here.wet)}% of this lot is water or wetland.` : here.mark > 2 ? 'Part of this lot is a park, a school or other marked land.' : '';
  const school = s.length ? `${some(s.length, 'public school').replace(/^./, a => a.toUpperCase())} within 500 m.` : '';
  st.why = [why, school].filter(Boolean).join(' '); if (!st.moved) $('note').textContent = st.why;
  buttons(); draw(); remember(); kick(); tell(`${num(c[500].people)} people in ${num(c[500].homes)} homes live within 500 meters.`);
}
const tell = t => { clearTimeout(st.tell); st.tell = setTimeout(() => { $('live').textContent = t; }, 500); };
function search() {
  const {x, y} = st.base, sub = st.same ? g.nearestSub(x, y) : null;
  st.list = g.lots(x, y, S.box.side, {near: sub && sub.d <= 2000 ? sub.s : null}); st.good = g.goodLot(st.list, st.base.people); st.best = g.goodLot(st.list, st.base.people, 0);
  const cut = st.list.map(l => l.people).sort((a, b) => a - b)[Math.max(Math.ceil(.1 * st.list.length) - 1, 0)]; for (const l of st.list) l.good = l.people <= cut;
  S.setDabs(st.list); S.dabs.al = 0;
}
function draw() { trade($('trade'), {list: st.list, base: st.base, at: st.moved ? st.spot : null, good: st.good, side: S.box.side}, {over: l => { S.hover = l; kick(); }, press: l => moveTo(l)}); }
function buttons() {
  const lot = st.mode === 'lot'; $('undo').hidden = !(lot && st.moved) && !(st.mode === 'sites' && st.swap); $('undo').textContent = lot ? 'Put it back' : 'Put them back';
  $('move').hidden = st.mode === 'today' || (lot && st.moved) || (!lot && !!st.swap); $('move').textContent = lot ? 'Move it nearby' : 'Move all 69';
  $('next').hidden = !lot; $('trade').hidden = !lot; $('lotset').hidden = !lot; $('places').hidden = st.mode !== 'today'; document.body.dataset.mode = st.mode;
  for (const b of document.querySelectorAll('[data-mode]')) if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', b.dataset.mode === st.mode);
}
function remember() { const [lon, la] = g.lonlat(S.box.x, S.box.y); try { history.replaceState(null, '', `#lot-${Math.round(la * 1e4)}-${Math.round(-lon * 1e4)}-${S.box.side}`); } catch {} }

/* ---------- the building moves ---------- */
let stopHop = () => {};
function hop(power = 1) { stopHop(); if (calm) { S.rise = 0; S.shake = 0; return; } stopHop = run(1500, t => { const s = t * 1.5; S.rise = 115 * power * Math.exp(-3.1 * s) * Math.abs(Math.sin(7.5 * s)); S.shake = 2.6 * power * Math.exp(-3.4 * s); }, () => { S.rise = 0; S.shake = 0; }); }
function drop(x, y, words, {ms = 420, look = false} = {}) {                    // comes down from above on a new spot
  if (!look) st.drag.on = false;
  Object.assign(S.box, {x, y}); S.setSide(S.box.side); S.path = null; S.hover = null; st.moved = false;
  settle({say: words || `Your data center, ${about(x, y)}.`}); if (look) toLot(1300);
  run(ms, t => { S.box.z = 260 * (1 - t) ** 2; S.box.on = Math.min(1, .15 + t); }, () => { S.box.z = 0; S.box.on = 1; hop(); });
}
function moveTo(l, words) {
  if (st.busy || !l) return; st.busy = true; const a = {...st.spot}, b = st.base, from = {x: S.box.x, y: S.box.y}, d = Math.hypot(l.x - from.x, l.y - from.y); S.hover = null;
  st.drag.on = false; S.freeLine(S.path); S.path = S.line([[b.x, b.y, l.x, l.y]]); S.ghost = {x: b.x, y: b.y, a: .9}; stopHop(); S.link = null; st.moved = true;
  const whole = Math.hypot(l.x - b.x, l.y - b.y);
  fly({x: (l.x * 3 + b.x) / 4, y: (l.y * 3 + b.y) / 4, ppm: Math.min(S.cam.ppm, lotZoom() * .92)}, 1700);
  run(calm ? 0 : 1500 + Math.min(500, d / 5), t => {
    const e = ease(t); S.box.x = mix(from.x, l.x, e); S.box.y = mix(from.y, l.y, e); S.box.z = 46 * Math.sin(Math.PI * Math.min(1, t * 1.02)) * (t < 1); S.pathTo = whole; S.rise = 26 * Math.sin(Math.PI * t); S.shake = 1.1 * Math.sin(Math.PI * t);
    if (t < 1) { const c = measure(); $('n').textContent = num(shown = c[500].people); }
  }, () => {
    st.busy = false; S.box.z = 0; const less = b.people - g.count(l.x, l.y, S.box.side)[500].people, w = `Moved ${km(l.d ?? whole)}. The same building, ${less >= 0.5 ? num(less) + ' fewer' : num(-less) + ' more'} people within 500 m.`;
    settle({say: words || w, base: false, ms: 250}); $('note').textContent = [st.why, 'Zoning, owners and slope are not checked here.'].filter(Boolean).join(' '); hop(.8);
  });
}
function move() {
  if (st.mode === 'sites') return swapAll(1); if (st.busy) return; S.setDabs(st.list);
  if (!st.good) { $('note').textContent = st.list.length ? 'No open lot within 2 km has fewer neighbors than this one.' : `No open lot of ${S.box.side} m within 2 km: the land around is built up, wet, protected or taken.`; return; }
  S.dabs.from = [st.base.x, st.base.y, 0]; S.dabs.al = 1; run(700, t => { S.dabs.from[2] = 2900 * t; }); run(calm ? 0 : 480, () => {}, () => moveTo(st.good));
}
function back() { if (st.mode === 'sites') return swapAll(0); if (st.busy) return; const b = st.base; moveBack(b); }
function moveBack(b) {
  st.busy = true; const from = {x: S.box.x, y: S.box.y}; S.ghost = null; S.path = null; S.link = null; run(900, t => { S.dabs.al = 1 - t; }); toBase(b);
  run(calm ? 0 : 900, t => { const e = ease(t); S.box.x = mix(from.x, b.x, e); S.box.y = mix(from.y, b.y, e); if (t < 1) { const c = measure(); $('n').textContent = num(shown = c[500].people); } }, () => { st.busy = false; st.moved = false; settle({say: st.words, ms: 200}); hop(); });
}
const toBase = b => fly({x: b.x, y: b.y, ppm: lotZoom()}, 1000);

/* ---------- PNNL's sites ---------- */
const order = [];                                                            // sites worth opening one after another: many neighbors now, a good lot nearby
const pnnl = s => `A model from a federal lab (PNNL) puts a data center here, ${about(s.x, s.y)}, by 2035. It is not a plan.`;
function open(s, o) { if (S.box.side !== 300) { S.box.side = 300; $('side').value = 300; } st.words = pnnl(s); if (st.mode !== 'lot') setMode('lot', true); S.ghost = null; drop(s.x, s.y, st.words, {look: true, ...o}); }
let at = 0;
function another() { at = (at + 1) % order.length; open(order[at]); }

/* ---------- all sites at once ---------- */
function setMode(m, quiet) {
  if (st.busy) return; if (m === st.mode && !quiet) { if (m === 'lot') toLot(1000); else toAll(1000); return; } const was = st.mode; st.mode = m; S.hover = null; tip();
  if (m === 'lot') {
    const f = S.set.on; run(500, t => { S.set.on = f * (1 - t); S.box.on = t; }, () => { S.setLots(null); S.marks = null; }); if (!quiet) { settle({say: st.said, base: !st.moved}); toLot(1500); } else S.box.on = 0;
  } else {
    S.ghost = S.path = null; S.dabs.al = 0; st.swap = 0; S.marks = null;
    const sites = m === 'sites'; S.setLots(sites ? P.sites : null); S.setField(field(m));
    const a = S.box.on, b = was === 'lot' ? 0 : .3; run(700, t => { S.box.on = Math.min(S.box.on, a * (1 - t)); S.set.on = mix(b, 1, t); }); hop(.5); all(); buttons(); solid(); toAll(1600);
  }
  buttons(); solid(); kick();
}
/* how far every cell is from the nearest site: slow to work out, so it is kept, and made ahead while nothing else happens */
const fields = {}, field = k => fields[k] ||= g.fieldOf(k === 'today' ? P.now.filter(d => d.counted) : P.sites.map(s => k === 'moved' ? {x: s.gx, y: s.gy, side: 300} : {x: s.x, y: s.y, side: 300}));
const ahead = k => (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => field(k));
const round = v => v >= 10000 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10;
function all() {
  const t = st.mode === 'today', s = st.swap;
  $('say').innerHTML = t ? 'Northern Virginia has <b>335</b> mapped data center buildings today.' : s ? 'Each site moved to a good lot of its own within 2 km.' : 'A model from a federal lab (PNNL) adds <b>69</b> large data centers here by 2035 if they stay close to today\'s markets.';
  const n = t ? G.sum.today : s ? G.sum.moved : G.sum.sites; count(round(n[0]), 900); $('unit').textContent = `people in ${num(round(n[1]))} homes live within 500 m of at least one`;
  tell(`${num(round(n[0]))} people live within 500 meters of at least one.`); $('note').textContent = t ? `${touch ? 'Press' : 'Point at'} a building for its name and its own number.` : 'Model results, not plans. Press a site to open it.';
}
function swapAll(to) {
  if (st.busy) return; st.busy = true; st.swap = to; const p = P.sites, a = p.map(s => to ? [s.x, s.y] : [s.gx, s.gy]), b = p.map(s => to ? [s.gx, s.gy] : [s.x, s.y]); S.marks = null;
  const next = field(to ? 'moved' : 'sites'); let done = false;
  run(1600, t => { const e = ease(t); S.setLots(p.map((s, i) => ({x: mix(a[i][0], b[i][0], e), y: mix(a[i][1], b[i][1], e), z: 160 * Math.sin(Math.PI * t) * (t < 1)}))); S.set.on = t < .45 ? 1 - t / .45 : (t - .45) / .55; if (t >= .45 && !done) { done = true; S.setField(next); } }, () => { S.set.on = 1; st.busy = false; hop(.5); });
  all(); buttons();
}

/* ---------- pointing, dragging, zooming ---------- */
const cv = $('gl');
const here = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function onBox(px, py) { if (st.mode !== 'lot') return false; const p = S.under(px, py); if (!p) return false; const k = g.scale(S.box.y), m = (touch ? 26 : 10) / S.cam.ppm, h = S.box.side / 2 / k + m; return Math.abs(p[0] - S.box.x) < h && Math.abs(p[1] - S.box.y) < h; }
function pick(px, py) {
  const p = S.under(px, py); if (!p) return null; const reach = 9 / S.cam.ppm;
  if (st.mode === 'sites') { let b = null, bd = Math.max(190, reach * 1.4); for (const s of P.sites) { const x = st.swap ? s.gx : s.x, y = st.swap ? s.gy : s.y, d = Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)); if (d < bd) { bd = d; b = {site: s, x, y}; } } if (b) return b; }
  if (st.mode === 'lot' && S.dabs.al > .5) for (const l of st.list) if (Math.max(Math.abs(p[0] - l.x), Math.abs(p[1] - l.y)) < Math.max(40, reach * .5)) return {lot: l, x: l.x, y: l.y};
  let b = null, bd = reach; for (const d of P.now) if (Math.abs(d.x - p[0]) < 600 + reach && Math.abs(d.y - p[1]) < 600 + reach) { const q = g.toPolygons(p[0], p[1], d.rings); if (q < bd) { bd = q; b = d; } } return b ? {now: b, x: b.x, y: b.y} : null;
}
function near(d) { if (d.people == null) { const f = g.nearCount(d); d.people = f.people; } return d.people; }
function tip(px, py, q) {
  const e = $('tip'); if (!q) { e.classList.remove('on'); return; }
  e.innerHTML = q.site ? `<b>${escape(q.site.county)}, site for 2035</b>${num(g.count(q.x, q.y, 300, [500])[500].people)} people within 500 m` : q.lot ? `<b>${num(q.lot.people)} people within 500 m</b>Open lot, ${km(q.lot.d)} from the first spot` : `<b>${escape(q.now.name || (q.now.by ? q.now.by + ' data center' : 'Data center without a name'))}</b>${num(near(q.now))} people within 500 m`;
  const w = e.offsetWidth, h = e.offsetHeight; e.style.transform = `translate(${Math.min(Math.max(6, px + 14), S.w - w - 6)}px,${py + h + 26 > S.h ? py - h - 12 : py + 18}px)`; e.classList.add('on');
}
let down = null, two = null; const pts = new Map();
cv.addEventListener('pointerdown', e => {
  const [x, y] = here(e); pts.set(e.pointerId, [x, y]); if (st.busy) return; stop();
  if (pts.size === 2) { const [a, b] = [...pts.values()]; two = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), t: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cam: {...S.cam}}; down = null; return; }
  const p = S.under(x, y); down = {x, y, p, box: onBox(x, y), turn: e.button === 2 || e.ctrlKey, cam: {...S.cam}, moved: false, dx: p ? p[0] - S.box.x : 0, dy: p ? p[1] - S.box.y : 0, t: performance.now()};
  if (e.pointerType !== 'touch' || down.box) cv.setPointerCapture(e.pointerId); tip(); if (down.box) cv.classList.add('grab');
});
cv.addEventListener('touchstart', e => { if (e.touches.length > 1 || (down && down.box)) e.preventDefault(); }, {passive: false});
cv.addEventListener('touchmove', e => { if (e.touches.length > 1 || (down && down.box)) e.preventDefault(); }, {passive: false});
let waiting = 0;
cv.addEventListener('pointermove', e => {
  const [x, y] = here(e); if (pts.has(e.pointerId)) pts.set(e.pointerId, [x, y]);
  if (two && pts.size === 2) {
    const [a, b] = [...pts.values()], c = S.cam, d = Math.hypot(a[0] - b[0], a[1] - b[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; Object.assign(c, two.cam); S.look();
    const g0 = S.under(...two.m); c.ppm = two.cam.ppm * d / two.d; c.bear = two.cam.bear - (t - two.t); hold(c); S.look(); const g1 = S.under(...m); if (g0 && g1) { c.x += g0[0] - g1[0]; c.y += g0[1] - g1[1]; } hold(c); kick(); return;
  }
  if (!down) {
    if (e.pointerType === 'touch' || st.busy || waiting) return; waiting = 1;
    requestAnimationFrame(() => { waiting = 0; if (down) return; const b = onBox(x, y), q = b ? null : pick(x, y); cv.classList.toggle('on', b); cv.classList.toggle('pick', !!q); tip(x, y, q); const h = q ? (q.site ? {x: q.x, y: q.y, side: 300} : q.lot || null) : null; if (S.hover?.x !== h?.x) { S.hover = h; kick(); } }); return;
  }
  if (Math.hypot(x - down.x, y - down.y) > 5) down.moved = true; if (!down.moved) return;
  if (down.box) {
    const p = S.under(x, y); if (!p) return; const nx = p[0] - down.dx, ny = p[1] - down.dy; if (!can(nx, ny)) { only(); return; } st.drag.on = false; document.body.classList.add('moving'); S.box.x = nx; S.box.y = ny; S.box.z = 30; stopHop(); S.rise = 30; S.shake = .9; S.link = S.path = S.ghost = null; S.dabs.al = 0; st.schoolLabels.forEach(l => l.on = false);
    const c = measure(); stopN(); $('n').textContent = num(shown = c[500].people); $('unit').textContent = `people in ${num(c[500].homes)} homes live within 500 m of it`; kick();
  } else if (down.turn) { Object.assign(S.cam, {bear: down.cam.bear + (x - down.x) * .006, pitch: down.cam.pitch - (y - down.y) * .005}); hold(S.cam); kick(); }
  else if (e.pointerType !== 'touch' && down.p) { Object.assign(S.cam, down.cam); S.look(); const p = S.under(x, y); if (p) { S.cam.x = down.cam.x + down.p[0] - p[0]; S.cam.y = down.cam.y + down.p[1] - p[1]; hold(S.cam); } cv.classList.add('grab'); kick(); }
});
function up(e) {
  const [x, y] = here(e); pts.delete(e.pointerId); document.body.classList.remove('moving'); if (pts.size < 2) two = null; const d = down; down = null; cv.classList.remove('grab'); if (!d || st.busy || e.type === 'pointercancel' && !d.box) return;
  if (d.box && d.moved) { S.box.z = 0; S.setSide(S.box.side); st.words = `Your data center, ${about(S.box.x, S.box.y)}.`; settle({say: st.words}); hop(); return; }
  if (d.moved || d.turn || performance.now() - d.t > 700) return; const q = pick(x, y);
  if (q?.site) { open(q.site); return; } if (q?.lot) { moveTo(q.lot); return; }
  if (st.mode === 'lot' && !d.box && d.p) { if (!can(...d.p)) only(); else { S.ghost = null; st.words = `Your data center, ${about(...d.p)}.`; drop(d.p[0], d.p[1], st.words); } } else if (q) tip(x, y, q);
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', () => { tip(); if (S?.hover) { S.hover = null; kick(); } });
function zoom(f, px = S.w * (1 + S.shift[0]) / 2, py = S.h * (1 - S.shift[1]) / 2, ms = 0) {
  if (ms) { const a = S.cam.ppm; stop(); let done = 1; stop = run(ms, t => { const v = f ** (1 - (1 - t) ** 3); zoom(v / done, px, py); done = v; }); return; }
  S.look(); const a = S.under(px, py); S.cam.ppm *= f; hold(S.cam); S.look(); const b = S.under(px, py); if (a && b) { S.cam.x += a[0] - b[0]; S.cam.y += a[1] - b[1]; hold(S.cam); } kick();
}
let hinted = 0;
cv.addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) { const n = performance.now(); if (n - hinted > 400) { $('hint').textContent = 'Hold Ctrl to zoom with the wheel'; $('hint').classList.add('on'); clearTimeout(st.hint); st.hint = setTimeout(() => $('hint').classList.remove('on'), 1300); } hinted = n; return; }
  e.preventDefault(); stop(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0022) * (Math.abs(e.deltaY) < 30 ? 4 : 1)), ...here(e));
}, {passive: false});
cv.addEventListener('dblclick', e => { if (st.mode !== 'lot') zoom(2, ...here(e), 350); });
cv.addEventListener('keydown', e => {
  const d = {ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[e.key];
  if (d && st.mode === 'lot' && !st.busy) { e.preventDefault(); const m = (e.shiftKey ? 500 : 100) / g.scale(S.box.y), c = Math.cos(S.cam.bear), s = Math.sin(S.cam.bear), nx = S.box.x + (d[0] * c + d[1] * s) * m, ny = S.box.y + (d[1] * c - d[0] * s) * m; if (!can(nx, ny)) { only(); return; } S.box.x = nx; S.box.y = ny; S.ghost = null; st.words = `Your data center, ${about(S.box.x, S.box.y)}.`; settle({say: st.words, ms: 200}); hop(.4); fly({x: S.box.x, y: S.box.y}, 300); }
  else if (e.key === '+' || e.key === '=') zoom(1.4, undefined, undefined, 250); else if (e.key === '-') zoom(1 / 1.4, undefined, undefined, 250); else if (e.key === 'm' || e.key === 'M') move();
});

/* ---------- start ---------- */
function size() {
  const r = $('view').getBoundingClientRect(), t = $('text').getBoundingClientRect(); st.wide = matchMedia('(min-width: 900px)').matches; if (!r.width) return; S.resize(r.width, r.height, Math.min(devicePixelRatio || 1, touch ? 2 : 2));
  const edge = st.wide ? (t.right - r.left) / r.width : 0; S.shift = st.wide ? [edge * .9, 0] : [0, 0]; S.mask = st.wide ? [edge * 2 - 1 - .05, edge * 2 - 1 + .2] : [-3, -2.9]; solid(); kick();
}
const solid = () => { const r = $('view').getBoundingClientRect(); st.solid = ['zoom', 'key', 'bar'].map(i => $(i).getBoundingClientRect()).map(q => [q.left - r.left - 4, q.top - r.top - 4, q.right - r.left + 4, q.bottom - r.top + 4]); };
async function start() {
  S = makeScene(cv); if (!S) throw Error('webgl');
  const [sum] = await Promise.all([g.getJSON('data/sums.json'), g.load(b => { $('wait').style.setProperty('--p', Math.min(1, b / 2.1e6)); })]); G.sum = sum;
  S.addLand(); S.addPeople(); S.rise = 0; makeLabels();
  order.push(...P.sites.filter(s => s.now > 500 && s.there < s.now * .35).sort((a, b) => b.now - a.now)); const h = /^#lot-(\d+)-(\d+)-(150|300|600)$/.exec(location.hash), first = order[0]; let from = null;
  if (h) { const [x, y] = g.fromLonLat(-h[2] / 1e4, h[1] / 1e4); if (can(x, y)) from = {x, y, side: +h[3]}; }
  Object.assign(S.box, from || {x: first.x, y: first.y, side: 300}); $('side').value = S.box.side; S.ready(); size(); const known = P.sites.find(s => Math.hypot(s.x - S.box.x, s.y - S.box.y) < 12 && S.box.side === 300); if (known && order.includes(known)) at = order.indexOf(known);
  st.words = known ? pnnl(known) : `Your data center, ${about(S.box.x, S.box.y)}.`; dirty = false;
  const [cx, cy] = g.fromLonLat(-77.42, 38.93); Object.assign(S.cam, calm ? {x: S.box.x, y: S.box.y, ppm: lotZoom(), ...TILT} : {x: mix(cx, S.box.x, .5), y: mix(cy, S.box.y, .5), ppm: Math.min(room() / 40000, S.h / 36000), pitch: .5, bear: 0}); S.box.on = calm ? 1 : 0; settle({say: st.words, ms: calm ? 0 : 2400});
  document.body.classList.add('ready'); if (!calm) { fly({x: S.box.x, y: S.box.y, ppm: lotZoom(), ...TILT}, 2300); run(1500, () => {}, () => run(700, t => { S.box.z = 420 * (1 - t) ** 2; S.box.on = t; }, () => { S.box.z = 0; S.box.on = 1; hop(1.1); })); }
  new ResizeObserver(size).observe($('view')); kick();
  $('move').onclick = move; $('undo').onclick = back; $('next').onclick = another; $('zin').onclick = () => zoom(1.6, undefined, undefined, 300); $('zout').onclick = () => zoom(1 / 1.6, undefined, undefined, 300);
  $('tilt').onclick = () => { st.top = !st.top; $('tilt').textContent = st.top ? 'Tilted view' : 'Top view'; fly(st.top ? {pitch: 0, bear: 0} : TILT, 800); };
  for (const b of document.querySelectorAll('button[data-mode]')) b.onclick = () => setMode(b.dataset.mode);
  $('side').onchange = e => { S.setSide(+e.target.value); st.moved = false; S.ghost = S.path = null; settle({say: st.words}); toLot(700); hop(.6); };
  $('same').onchange = e => { st.same = e.target.checked; if (st.moved) { st.moved = false; S.ghost = S.path = null; const b = st.base; Object.assign(S.box, {x: b.x, y: b.y}); settle({say: st.words}); toLot(700); } else { search(); draw(); } };
  for (const b of document.querySelectorAll('[data-fly]')) b.onclick = () => { const [lon, la, z] = b.dataset.fly.split(',').map(Number), [x, y] = g.fromLonLat(lon, la); fly({x, y, ppm: z, ...(st.top ? {} : {pitch: .8, bear: -.2})}, 1600); };
  document.body.dataset.ready = 1; setTimeout(() => ['today', 'sites', 'moved'].forEach(ahead), 4500);
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); jobs.clear(); st.lost = S; });
cv.addEventListener('webglcontextrestored', () => {
  const o = st.lost; if (!o) return; st.lost = null; S = makeScene(cv); S.addLand(); S.addPeople(); Object.assign(S.box, o.box, {z: 0}); Object.assign(S.cam, o.cam); S.ready(); S.shift = o.shift; S.mask = o.mask; S.w = o.w; S.h = o.h; S.dpr = o.dpr; S.rise = S.shake = 0; st.busy = false; dirty = false;
  if (st.mode === 'lot') { S.box.on = 1; settle({say: st.said, base: !st.moved, ms: 0}); } else { const m = st.mode; st.mode = 'lot'; setMode(m); } kick();
});
window.__page = {st, solid, G, get S() { return S; }, g, setMode, fly, kick, move, back, run, frame, open, order, toLot};
start().catch(e => { console.error(e); document.body.classList.add('failed'); $('wait').hidden = true; $('note').textContent = S ? 'The data of the map could not be loaded. Reload the page to try again. The findings below work without it.' : 'The map needs WebGL 2, which this browser does not offer. The findings below work without it.'; });

/* ---------- the findings below the map ---------- */
async function findings() {
  const R = await g.getJSON('data/results.json'), area = a => { lotChart($('c-lot'), R.lot, a); for (const b of document.querySelectorAll('[data-area]')) b.setAttribute('aria-pressed', b.dataset.area === a); };
  for (const b of document.querySelectorAll('[data-area]')) b.onclick = () => area(b.dataset.area); area('US');
  const pts = v => (v < 0 ? '\u2212' : '') + Math.abs(Math.round(100 * v)), place = {US: 'The country', VA: 'Virginia'}, how = {'built-up': 'on built-up land', even: 'spread evenly'};
  forest($('c-gap'), R.verdict.map(v => ({name: `${place[v.area]}, ${how[v.count]}`, v: 100 * v.gap, lo: 100 * v.gap_low, hi: 100 * v.gap_high, txt: `${pts(v.gap)} (${pts(v.gap_low)} to ${pts(v.gap_high)})`})), {min: -12, max: 212, ref: 0, ticks: [0, 50, 100, 150, 200], show: r => r.txt});
  farChart($('c-far'), R.far);
  novaChart($('c-nova'), R.nova, q => { const [x, y] = g.world(q[3], q[4]); $('stage').scrollIntoView({behavior: calm ? 'auto' : 'smooth'}); if (!S) return; if (st.mode !== 'today') setMode('today'); fly({x, y, ppm: .3, ...(st.top ? {} : TILT)}, 1900, () => { S.look(); const p = S.project(x, y), d = P.now.reduce((b, n) => Math.hypot(n.x - x, n.y - y) < Math.hypot(b.x - x, b.y - y) ? n : b); tip(p[0], p[1], {now: d}); }); });
  pairs($('pairs'), R.counties);
  const who = {'under 18': 'Under 18', 'Hispanic or Latino': 'Hispanic or Latino', 'White, not Hispanic': 'White', 'Black, not Hispanic': 'Black', 'Asian, not Hispanic': 'Asian'};
  forest($('c-who'), Object.keys(who).map(k => { const r = R.who.find(q => q.who === k && q.area === 'all counties'); return {name: who[k], v: r.ratio, lo: r.low, hi: r.high}; }), {min: .55, max: 1.65, ref: 1, ticks: [.6, .8, 1, 1.2, 1.4, 1.6], show: r => `${r.v.toFixed(2)} (${r.lo.toFixed(2)} to ${r.hi.toFixed(2)})`});
  let once = false; new IntersectionObserver((l, o) => { if (once || !l.some(e => e.isIntersecting)) return; once = true; o.disconnect(); import('./country.js').then(m => m.country(R)).catch(e => { console.error(e); $('us-say').textContent = 'The map of the country could not be loaded.'; }); }, {rootMargin: '900px'}).observe($('country'));
}
findings().catch(e => console.error(e));
