/* Sit here: the hour, the day, the camera, the receipt. The numbers come from the data files, the picture from scene.js. */
import {sun, clock, dayName, TIMES, JULY, JANUARY} from './sun.js';
import {city, load, landFirst, cell, at, skyAt, dayOf, around, blocker, inside, crownBase, LOW, EYE} from './data.js';
import {Scene, weather, foliage} from './scene.js';
import {R} from './mesh.js';
import {findings} from './chart.js';

const $ = id => document.getElementById(id), RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(Math.max(v, a), b), mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion:reduce)'), wide = matchMedia('(min-width:1080px)');
const flat = matchMedia('(min-width:560px) and (max-width:1079px) and (max-height:520px)'), tablet = matchMedia('(min-width:800px) and (max-width:1079px) and (min-height:521px) and (max-height:780px)');
const NAME = {0: 'direct sun', 1: 'building shade', 2: 'tree shade', 3: 'shade of tracks or a road'};
const INK = {0: [255, 211, 58], 1: [12, 26, 82], 2: [45, 205, 125], 3: [255, 116, 78], 255: [120, 138, 205]};
const S = {day: JULY, min: 360, pick: -1, focus: -1, view: 'city', bars: false, play: false, bench: []};
let scene, seats = [], codes = new Uint8Array(0), prof = null, hours = null, colour = null, order = [];
const cam = {x: 0, y: 0, z: 0, dist: 1e5, yaw: 180, pitch: 60, seat: 0, sy: 180, sp: 18, sfov: 62, sx: 0, syy: 0}, FOV = 28, STEM = .034;
let swing = 0, fly = null, dirty = true, last = 0, clockT = 0, touched = false, sunXY = null, lit = 1, settle = 0, hover = -1;
const need = () => { dirty = true; };
/* the picture sways a little until someone takes hold of it */
function touch() { if (!touched) { cam.yaw += swing; swing = 0; touched = true; } S.idle = performance.now(); dirty = true; }

/* ---------- the hour and the day ---------- */
function recode() { const c = cell(sun(S.day, S.min)); for (let i = 0; i < seats.length; i++) codes[i] = at(i, c); settle = 1; }
function profile() {                                     // the whole day for every seat: shares by hour, and hours of sun for each
  const cs = TIMES.map(m => cell(sun(S.day, m))), out = cs.map(() => [0, 0, 0, 0]); hours ||= new Float32Array(seats.length);
  for (let i = 0; i < seats.length; i++) { let h = 0; for (let t = 0; t < cs.length; t++) { if (cs[t] < 0) continue; const c = at(i, cs[t]); if (!c) h++; if (seats[i].bench) out[t][c]++; } hours[i] = h / 6; }
  prof = out.map((o, t) => cs[t] < 0 ? null : o.map(v => v / city.benches));
}
const bold = t => { const e = document.createElement('b'); e.textContent = t; return e; };
function tell() {
  let n = [0, 0, 0, 0], low = codes[0] === LOW; if (!low) for (let i = 0; i < seats.length; i++) if (seats[i].bench) n[codes[i]]++;
  $('say').replaceChildren(...(low ? ['At ', bold(clock(S.min)), ' on ', bold(dayName(S.day)), ' ', document.createElement('br'), 'the sun is down, or too low to call.'] : ['At ', bold(clock(S.min)), ' on a clear ', bold(dayName(S.day)), ', ', document.createElement('br'), bold(Math.round(100 * n[0] / city.benches) + ' of every 100'), ' New York street benches are in direct sun.']));
  for (const [b, i] of S.short ||= [...document.querySelectorAll('#visit button')].map(b => [b, seats.findIndex(s => s.id === b.dataset.go)])) if (+b.dataset.k !== codes[i]) b.dataset.k = codes[i];
  for (const [k, id] of [[0, 'k-sun'], [2, 'k-tree'], [1, 'k-bld'], [3, 'k-deck']]) $(id).textContent = low ? '' : Math.round(100 * n[k] / city.benches) + '%';
  $('clock').textContent = clock(S.min); $('dlab').textContent = dayName(S.day); $('hour').value = S.min; $('hour').setAttribute('aria-valuetext', clock(S.min)); $('doy').setAttribute('aria-valuetext', dayName(S.day));
  $('jul').setAttribute('aria-pressed', S.day === JULY); $('jan').setAttribute('aria-pressed', S.day === JANUARY);
}
function setTime(m) { S.min = clamp(m, TIMES[0], TIMES[96]); recode(); tell(); strip(); now(); need(); }
function setDay(d) { S.day = d; $('doy').value = d; profile(); if (S.pick >= 0) receipt(); setTime(S.min); }

/* ---------- the strip: the day of the city, or of one bench ---------- */
function fit(c) { const d = Math.min(devicePixelRatio || 1, 2.5), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return [g, w, h]; }
const TONE = {0: '#ffc926', 1: '#22327d', 2: '#2fa866', 3: '#d4583a'};
function strip() {
  if (!prof) return; const [g, w, h] = fit($('prof')), H = h - 19, X = m => 10 + (m - 300) / 960 * (w - 20), st = (w - 20) / 96, one = S.view !== 'city' && S.pick >= 0;
  g.clearRect(0, 0, w, h); g.fillStyle = '#e8ebf2'; g.fillRect(X(300), 0, w - 20, H); const day = one ? dayOf(S.pick, S.day) : null;
  TIMES.forEach((m, t) => { const x = X(m) - st / 2;
    if (one) { const c = day[t]; if (c === LOW) return; const k = c === 0 ? 1 : c === 2 ? .62 : .4; g.fillStyle = TONE[c]; g.fillRect(x, H * (1 - k), st + .6, H * k); return; }
    const p = prof[t]; if (!p) return; let y = 0; for (const c of [1, 3, 2, 0]) { g.fillStyle = TONE[c]; g.fillRect(x, y, st + .6, p[c] * H + .5); y += p[c] * H; } });
  g.fillStyle = '#17213f'; g.font = '600 13px Overpass, Arial, sans-serif'; g.textAlign = 'center';
  for (let m = 360; m <= 1200; m += w < 430 ? 240 : 120) g.fillText(m === 720 ? 'noon' : clock(m, true), X(m), h - 3);
  const x = X(S.min); g.fillStyle = '#0c1433'; g.fillRect(x - 1.5, 0, 3, H + 2); g.beginPath(); g.arc(x, H / 2, 8, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, H / 2, 3.2, 0, 7); g.fill();
}

/* ---------- words about one bench ---------- */
const runs = (c, k = v => v === 0) => { const o = []; for (let t = 0; t < c.length; t++) if (k(c[t])) { const a = t; while (t + 1 < c.length && k(c[t + 1])) t++; o.push([TIMES[a], TIMES[t] + 10]); } return o; };
const span = n => (n / 6 | 0) + ' h ' + String(n % 6 * 10).padStart(2, '0'), long_ = n => n < 6 ? n * 10 + ' minutes' : n % 6 ? span(n) : n === 6 ? '1 hour' : n / 6 + ' hours';
function nowText(i) {
  const c = dayOf(i, S.day), k = codes[i], r = runs(c); if (k === LOW) return ['The sun is down', 'or lower than 5 degrees', 1];
  const inside_ = r.find(q => S.min >= q[0] - 5 && S.min < q[1]), next = r.find(q => q[0] > S.min);
  if (k === 0) return ['Sit in the sun', 'until ' + clock(inside_ ? inside_[1] : S.min + 10, true), 0];
  const t = {1: 'Building shade', 2: S.day > 335 || S.day < 100 ? 'Behind bare branches' : 'Tree shade', 3: 'Below tracks or a road'}[k]; return r.length ? [t, next ? 'sun from ' + clock(next[0], true) : 'no more sun today', k] : ['No sun', 'any time on ' + dayName(S.day), k];
}
const title = s => s.addr || s.on || 'Bench ' + s.id;
function now() {
  if (S.pick < 0) return; const [a, b, k] = nowText(S.pick); $('f-a').textContent = a; $('f-b').textContent = b; $('flag').dataset.k = k;
  $('now').textContent = clock(S.min) + (codes[S.pick] === LOW ? '  SUN IS DOWN' : '  ' + NAME[codes[S.pick]].toUpperCase()); const sunny = dayOf(S.pick, S.day).filter(v => v === 0).length, what = {1: 'Building shade', 2: 'Tree shade', 3: 'Below tracks or a road', 255: 'The sun is down'}[k];
  $('p-now').textContent = !sunny ? `${what}. No sun at any time on ${dayName(S.day)}.` : (k === 0 ? 'Direct sun ' : a + ', ') + b + '. ' + long_(sunny) + ' of sun this day.';
}
const lines = (el, rows) => el.replaceChildren(...rows.map(([a, b]) => { const d = document.createElement('div'); for (const [t, x] of [['dt', a], ['i', ''], ['dd', b]]) { const e = document.createElement(t); e.textContent = x; d.append(e); } return d; }));
function receipt() {
  const s = seats[S.pick], c = dayOf(S.pick, S.day), n = k => c.filter(v => v === k).length, w = [s.from && s.to ? 'between ' + s.from + ' and ' + s.to : '', s.cd].filter(Boolean).join(', ');
  $('p-name').textContent = title(s); $('p-more').textContent = w; $('r-where').textContent = title(s) + (w ? ', ' + w : ''); $('r-id').textContent = s.id + ' / ' + s.type; $('r-day').textContent = dayName(S.day).toUpperCase() + ', CLEAR SKY';
  const [g, W, H] = fit($('code')); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#15161a';
  TIMES.forEach((m, t) => { if (m < 330 || m > 1230) return; const x = (m - 330) / 900 * W, u = W / 90; if (c[t] === 1 || c[t] === 3) g.fillRect(x, 0, u * .72, H); else if (c[t] === 2) g.fillRect(x, H * .45, u * .34, H * .55); });
  lines($('r-hours'), [['Direct sun', span(n(0))], ['Tree shade (short bars)', span(n(2))], ['Building shade', span(n(1))], ...(n(3) ? [['Under tracks or a road', span(n(3))]] : [])]);
  const t = runs(c); $('r-times').textContent = t.length ? t.map(q => clock(q[0], true) + ' to ' + clock(q[1], true)).join(', ') : 'Never on this day';
  lines($('r-view'), [['Sky', s.v[0]], ['Buildings', s.v[1]], ['Trees', s.v[2]], ['Tracks, road decks', s.v[3]], ['Road', s.v[4]], ['Paving', s.v[5]], ['Grass or soil', s.v[6]]].filter(r => r[1] >= 1).map(([a, b]) => [a, b + '%']));
  $('r-sure').textContent = 'From points 3 m around, the answer at 2 PM on 21 July is the same at ' + s.same + '%.';
  $('r-sv').href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.lat.toFixed(6)},${s.lon.toFixed(6)}&heading=${s.look}`; $('r-rail').hidden = !s.rail; now();
}
/* the view all around, from the drawn outlines, corrected by the measured sky; as a dithered print */
function inkPicture(i, m) {
  const c = $('ink'), g = c.getContext('2d'), W = c.width, H = c.height, im = g.createImageData(W, H), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], TOP = 84, s = seats[i], roads = m.floor.filter(f => f.c === 1);
  const kind = new Uint8Array(H), dep = new Float32Array(H), el = y => TOP - (y + .5) / H * 98, row = e => clamp(Math.round((TOP - e) / 98 * H - .5), -1, H);
  for (let x = 0; x < W; x++) {
    const az = (x + .5) / W * 360, a = (az - s.conv) * RAD, dx = Math.sin(a), dy = Math.cos(a); kind.fill(0); dep.fill(1e9);
    const band = (k, lo, hi, d) => { for (let y = Math.max(row(hi), 0); y <= Math.min(row(lo), H - 1); y++) if (d < dep[y]) { dep[y] = d; kind[y] = k; } };
    for (const q of m.solids) for (const r of q.rings) for (let p = 0, j = r.length - 2; p < r.length; j = p, p += 2) { const ax = r[j], ay = r[j + 1], bx = r[p], by = r[p + 1], ca = dx * ay - dy * ax, cb = dx * by - dy * bx; if (ca > 0 === cb > 0) continue; const f = ca / (ca - cb), u = (ax + f * (bx - ax)) * dx + (ay + f * (by - ay)) * dy; if (u > .1) band(q.deck ? 3 : 1, Math.atan(((q.deck ? Math.max(q.h - 2.5, 3.5) : 0) - EYE) / u) / RAD, Math.atan((q.h - EYE) / u) / RAD, u); }
    for (let r = 1; r < 56; r += r < 14 ? .5 : 1) { const C = Math.floor((dx * r + 40.5 - m.ox) / 2), Q = Math.floor((40.5 + m.oy - dy * r) / 2), h = C < 0 || Q < 0 || C > 39 || Q > 39 ? 0 : m.crown[Q * 40 + C]; if (h) band(2, Math.atan((crownBase(h) - EYE) / r) / RAD, Math.atan((h - EYE) / r) / RAD, r); }
    const A = Math.floor(az), f = m.far[A] / 2, ft = m.far[720 + A] / 2; if (f) band(1, 0, f, m.far[360 + A] * 2); if (ft) band(2, 0, ft, m.far[1080 + A] * 2);
    for (let y = 0; y < H; y++) { const e = el(y); let k = kind[y], d = dep[y]; if (e < 0) { const r = EYE / Math.tan(-e * RAD); if (r < d) { d = r; k = r < 40 && roads.some(q => inside(q.rings, dx * r, dy * r)) ? 4 : 5; } }
      const q = skyAt(i, A, Math.round(e)); if (q >= 0) { if (q === 0) k = 0; else if (q !== k) { if (k === 0) d = 60; k = q; } }
      const tone = k === 0 ? 0 : k === 1 ? d < 12 ? .88 : d < 30 ? .72 : d < 80 ? .5 : .32 : k === 2 ? .6 : k === 3 ? 1 : k === 4 ? .5 : .12; let b = tone > (B[(y & 3) * 4 + (x & 3)] + .5) / 16; if (k === 2) b = (x * 7 + (y >> 1) * 13 + (x ^ y)) % 5 < 3;
      const o = 4 * (y * W + x); im.data[o] = im.data[o + 1] = im.data[o + 2] = b ? 21 : 255; im.data[o + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
}

/* ---------- where the camera goes ---------- */
const pic = () => [$('gl').clientWidth, $('gl').clientHeight];
function room() {                                        // the part of the picture that no panel covers, in css pixels
  const [w, h] = pic(), big = wide.matches, all = S.view === 'city'; if (S.view === 'seat') return big ? [300, 0, w - 372, h] : [0, 0, w, h];
  if (flat.matches) return all ? [310, 8, w - 8, h - 8] : [300, 34, w - 20, h - 30];
  if (tablet.matches) return all ? [326, 10, w - 8, h - 74] : [318, 46, w - 22, h - 60];
  return big ? [all ? 350 : 352, all ? 14 : 72, all ? w - 8 : w - 384, h - (all ? 6 : 24)] : all ? [8, $('head').offsetHeight + (w > 619 ? 112 : 26), w - 8, h - 108] : [14, 150, w - 14, h - 122];
}
function centre() { const [w, h] = pic(), [a, b, c, d] = room(); return {sx: (a + c - w) / w, syy: (h - b - d) / h}; }
/* the smallest distance from which all points lie in the free part of the picture, and the shift that centres them */
function fill(pts, yaw, pitch, dist) {
  const y = yaw * RAD, p = pitch * RAD, f = [-Math.sin(y) * Math.cos(p), -Math.cos(y) * Math.cos(p), -Math.sin(p)], r = [-Math.cos(y), Math.sin(y), 0], u = [-Math.sin(y) * Math.sin(p), -Math.cos(y) * Math.sin(p), Math.cos(p)], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const [w, h] = pic(), [a, b, c, d] = room(), t = Math.tan(FOV / 2 * RAD); let box;
  for (let n = 0; n < 8; n++) { box = [1e9, -1e9, 1e9, -1e9]; for (const q of pts) { const z = dist + dot(f, q), X = dot(r, q) / z / t * h / w, Y = dot(u, q) / z / t; box = [Math.min(box[0], X), Math.max(box[1], X), Math.min(box[2], Y), Math.max(box[3], Y)]; } dist *= Math.max((box[1] - box[0]) / (2 * (c - a) / w), (box[3] - box[2]) / (2 * (d - b) / h)); }
  return {dist, sx: (a + c - w) / w - (box[0] + box[1]) / 2, syy: (h - b - d) / h - (box[2] + box[3]) / 2};
}
let coast = null;
function whole() {
  const p = wide.matches ? 57 : 64, yaw = 180 + (wide.matches ? 9 : 0), cx = -3500, cy = 500; if (!coast && city.land.length) coast = city.land.filter(l => l.k === 'shore').flatMap(l => { const o = [], r = l.r[0]; for (let i = 0; i < r.length; i += 16) o.push([r[i] - cx, r[i + 1] - cy, r[i + 1] > 9000 ? 2600 : 0]); return o; });
  return {x: cx, y: cy, z: 0, yaw, pitch: p, seat: 0, ...fill(coast || [[-23000, -23000, 0], [23000, 23000, 3000], [23000, -10000, 0]], yaw, p, 1e5)};
}
function around1(i, m) {                                  // a place to look from: the bench in the open, much of its street, the sun in front
  const s = seats[i], near = seats.filter((q, j) => j !== i && q.bench && Math.hypot(q.x - s.x, q.y - s.y) < 34).map(q => [q.x - s.x, q.y - s.y]).slice(0, 5), along = s.look - s.conv + 90; let best = null;
  const spots = Array.from({length: 14}, (_, k) => [Math.sin(k * 2.4) * (6 + 2 * k), Math.cos(k * 2.4) * (6 + 2 * k)]).filter(p => !m.solids.some(q => !q.deck && inside(q.rings, ...p)));
  for (const pitch of [38, 47, 58, 70]) { for (let y = 0; y < 360; y += 6) { const see = (x, z) => { const b = blocker(m, y, y + s.conv, pitch, x, z, .9); return b.code === 0 ? 1 : b.code === 2 ? .35 : 0; };
      const v = see(0, 0), arcOpen = Math.max(0, Math.cos(y * RAD) * Math.cos(pitch * RAD) * .758 + Math.sin(pitch * RAD) * .652), open = spots.reduce((a, p) => a + see(...p), 0) / Math.max(spots.length, 1), mates = near.reduce((a, p) => a + see(...p), 0) / Math.max(near.length, 1), back = Math.max(0, Math.cos((y - 236) * RAD));
      const q = 3 * v + 1.7 * open + (near.length ? 1.1 * mates : 0) + .3 * Math.abs(Math.cos((y - along) * RAD)) + 1.5 * arcOpen - .3 * back - (pitch - 38) * .035; if (!best || q > best.q) best = {q, yaw: y, pitch, v}; } if (best.v === 1) break; }
  return best;
}
function streetCam(i, D, at_) {                             // the disc, its roofs and the sun's path fill the free part of the picture
  const s = seats[i], top = D ? D.top : 20, ring = Array.from({length: 24}, (_, k) => k * 15 * RAD), pts = [...ring.map(a => [Math.sin(a) * 46, Math.cos(a) * 46, -1.7]), ...ring.map(a => [Math.sin(a) * 30, Math.cos(a) * 30, Math.min(top, 90)]), ...pathOf(i).filter(q => q[1] > 0).map(q => dome(q[0] - s.conv, q[1], 59))];
  S.view = 'street'; return {x: s.x, y: s.y, z: 0, yaw: at_.yaw, pitch: at_.pitch, seat: 0, ...fill(pts, at_.yaw, at_.pitch, 240)};
}
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, turn = (a, b) => a + ((b - a + 540) % 360 - 180);
function travel(to, ms, hop = 0) {
  if (fly) fly.end(false); const from = {...cam}, goal = {...from, ...to}; goal.yaw = turn(from.yaw, goal.yaw); goal.sy = turn(from.sy, goal.sy); if (calm.matches) ms = 1;
  const way = [0], n = 48; if (hop) for (let i = 1; i <= n; i++) { const u = (i - .5) / n; way.push(way[i - 1] + Math.exp(mix(Math.log(from.dist), Math.log(goal.dist), u) + hop * Math.sin(Math.PI * u))); }
  const along = u => { const q = u * n, j = Math.min(q | 0, n - 1); return mix(way[j], way[j + 1], q - j) / way[n]; };
  return new Promise(done => { fly = {t: 0, ms, from, goal, hop, along, end: ok => { fly = null; done(ok); }}; need(); });
}
function step(dt) {
  if (!fly) return; const f = fly; f.t += dt; const u = Math.min(f.t / f.ms, 1), k = ease(u), a = f.from, b = f.goal;
  const d = Math.exp(mix(Math.log(a.dist), Math.log(b.dist), k) + f.hop * Math.sin(Math.PI * k)), s = f.hop ? f.along(k) : Math.abs(a.dist - b.dist) > a.dist * .2 ? clamp((a.dist - d) / (a.dist - b.dist), 0, 1) : k;
  cam.x = mix(a.x, b.x, s); cam.y = mix(a.y, b.y, s); cam.dist = d; for (const q of ['z', 'yaw', 'pitch', 'seat', 'sy', 'sp', 'sfov', 'sx', 'syy']) cam[q] = mix(a[q], b[q], k); if (u >= 1) f.end(true);
}

/* ---------- going to a bench ---------- */
let trip = 0;
function mode(v) { S.view = v; document.body.dataset.view = v; for (const b of document.querySelectorAll('#view button')) b.setAttribute('aria-pressed', b.dataset.v === v); strip(); need(); }
const slug = s => s.id.replace(/[^A-Za-z0-9]+/g, '-');
const kindOf = s => /leaning/i.test(s.type) ? 'bar' : /^backed|fair/i.test(s.type) ? 'back' : 'flat';
function furnish(i) {                                    // every seat inside the disc, the chosen one first
  const s = seats[i]; S.bench = seats.map((q, j) => [Math.hypot(q.x - s.x, q.y - s.y), j]).filter(q => q[0] < R - 1).sort((a, b) => a[0] - b[0]).slice(0, 8)
    .map(([, j]) => ({i: j, x: seats[j].x, y: seats[j].y, turn: -(seats[j].look - seats[j].conv) * RAD, kind: kindOf(seats[j]), lit: 1, scale: 1.55, sits: j === i && kindOf(seats[j]) !== 'bar', fine: true, grow: 0}));
}
async function go(i, view = 'street', note = '') {
  if (!scene) { halt(); S.pick = i; mode('street'); receipt(); print1(); inkPicture(i, await around(i)); return; }
  const me = ++trip, s = seats[i], was = S.view, old = S.pick; halt(); touch(); touched = false; S.t0 = 0; S.pick = i; receipt(); print1(); $('p-note').textContent = note; try { history.replaceState(null, '', '#' + slug(s)); } catch { /* a frame may refuse */ }
  const file = around(i), wait = setTimeout(() => { document.body.classList.add('wait'); }, 350); let m;
  if (was === 'seat') { await travel({seat: 0, ...centre()}, 700); if (me !== trip) return; }
  try { m = await file; } catch { clearTimeout(wait); document.body.classList.remove('wait'); $('p-note').textContent = 'The street around this bench did not load. Check the connection and try again.'; mode('street'); return; }
  clearTimeout(wait); document.body.classList.remove('wait'); if (me !== trip) return;
  mode('street'); receipt(); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); if (me !== trip) return;      // the page answers the press first, then the street is built
  const spot = around1(i, m); inkPicture(i, m);
  const far = old >= 0 && was !== 'city' ? Math.hypot(seats[old].x - s.x, seats[old].y - s.y) : 0, D = scene.addDisc(i, s, m, 1, spot.yaw); D.goal = 0; S.focus = i;
  furnish(i); S.model = m;
  const to = streetCam(i, D, spot), long = was === 'city' ? 2900 : 1300 + 320 * Math.log(1 + far / 60); setTimeout(() => { for (const d of scene.discs.values()) if (d.i !== S.focus) d.goal = 0; need(); }, calm.matches || far < 190 ? 0 : long * .3); setTimeout(() => { D.goal = 1; need(); }, calm.matches ? 0 : was === 'city' ? 1750 : Math.min(long * .45, 900));
  const ok = await travel(to, long, was === 'city' ? 0 : Math.log(Math.max(1, far / 190))); if (!ok || me !== trip) return; S.t0 = S.idle = performance.now(); need(); if (view === 'seat') sitDown();
}
function sitDown() { if (S.pick < 0) return; touch(); mode('seat'); const u = sun(S.day, S.min), s = seats[S.pick]; const a = u.el > 2 ? u.az : s.look + 180, f = wide.matches ? 72 : 82; travel({seat: 1, sy: a - s.conv, sp: clamp(u.el - f * .37, 9, 36), sfov: f, ...centre()}, 1900); }
function standUp() { mode('street'); return travel({seat: 0, ...(({dist, z, pitch, sx, syy}) => ({dist, z, pitch, sx, syy}))(streetCam(S.pick, scene.discs.get(S.focus), {yaw: cam.yaw, pitch: cam.pitch}))}, 1300); }
function toCity() { if (!scene) return mode('city'); trip++; halt(); touch(); touched = false; mode('city'); for (const d of scene.discs.values()) d.goal = 0; S.bench = []; S.focus = -1; const w = whole(); travel({...w, sx: w.sx, syy: w.syy}, 2300); try { history.replaceState(null, '', location.pathname + location.search); } catch { /* a frame may refuse */ } }
function nearest(want) {
  const s = seats[S.pick]; let b = -1, d = 1e12; seats.forEach((q, i) => { if (i === S.pick || !q.bench || !(want ? codes[i] === 0 : codes[i] > 0 && codes[i] !== LOW)) return; const e = (q.x - s.x) ** 2 + (q.y - s.y) ** 2; if (e < d) { d = e; b = i; } });
  if (b < 0) { $('p-note').textContent = 'No bench in the city fits at this hour.'; return; } const m = Math.sqrt(d); go(b, S.view === 'seat' ? 'seat' : 'street', `You moved ${m < 100 ? Math.round(m) : Math.round(m / 10) * 10} m.`);
}
function print1() { const p = $('paper'); p.classList.remove('out'); void p.offsetWidth; p.classList.add('out'); }

/* ---------- islands: when the city is close, the streets around its benches ---------- */
let isles = [], asked = new Set();
function chooseIsles() {                                 // benches whose discs do not touch
  const G = new Map(), k = (a, b) => a + ',' + b; isles = []; const r = seats.map((_, i) => [(i * 2654435761 >>> 0) / 2 ** 32 + (seats[i].bench ? 0 : 1), i]).sort((a, b) => a[0] - b[0]);
  for (const [, i] of r) { const s = seats[i], a = Math.floor(s.x / 84), b = Math.floor(s.y / 84); let ok = true; for (let p = -1; p < 2 && ok; p++) for (let q = -1; q < 2 && ok; q++) for (const j of G.get(k(a + p, b + q)) || []) if (Math.hypot(seats[j].x - s.x, seats[j].y - s.y) < 84) { ok = false; break; }
    if (ok) { const c = k(a, b); G.has(c) || G.set(c, []); G.get(c).push(i); isles.push(i); } }
}
function islands() {
  const show = S.view === 'city' && cam.dist < 3600 && !fly, max = scene.small ? 16 : 34, want = new Set();
  if (show) { const reach = cam.dist * .42 * Math.max(1, scene.W / scene.H), O = lastO(), dpr = scene.W / pic()[0], rad = 45 / cam.dist * pic()[1] / 2 / Math.tan(FOV / 2 * RAD), bare = i => { const p = wide.matches && scene.VP && scene.project(seats[i].x - O[0], seats[i].y - O[1], 0, dpr); return !p || p[0] - rad > 372 || p[1] - rad > $('left').offsetTop + $('left').offsetHeight; };
    for (const [, i] of isles.map(i => [Math.hypot(seats[i].x - cam.x, seats[i].y - cam.y), i]).filter(q => q[0] < reach && bare(q[1])).sort((a, b) => a[0] - b[0]).slice(0, max)) want.add(i); }
  for (const d of [...scene.discs.values()]) if (S.view === 'city') d.goal = want.has(d.i) ? 1 : 0;
  let n = 0; for (const i of want) { if (scene.discs.has(i) || asked.has(i) || n++ > 5) continue; asked.add(i); around(i).then(m => { asked.delete(i); if (S.view === 'city') { scene.addDisc(i, seats[i], m, 0, 0); need(); } }).catch(() => asked.delete(i)); }
}

/* ---------- one frame ---------- */
const labels = new Map();
function label(id, text, p, cls = '') { let e = labels.get(id); if (!e) { e = document.createElement('span'); e.textContent = text; $('labels').append(e); labels.set(id, e); } if (e.textContent !== text) e.textContent = text; e.className = cls; if (!p) { e.style.display = 'none'; e.used = true; return; } e.style.display = ''; e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`; e.used = true; }
const BOROUGHS = [['Manhattan', -4700, 9300], ['The Bronx', 4200, 18200], ['Queens', 11400, 3600], ['Brooklyn', -300, -7800], ['Staten Island', -17600, -10600]];
const dome = (az, el, r) => { const a = az * RAD, e = el * RAD; return [Math.sin(a) * Math.cos(e) * r, Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r]; };
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(t - last, 60); last = t; if (!scene || !hours || document.hidden || !onStage) return;
  if (S.play) { clockT += dt; if (clockT > 33) { const m = S.min + clockT * (S.view === 'city' ? .085 : .06); clockT = 0; if (m >= S.stop) { setTime(S.stop); halt(); } else setTime(m); } }
  if (fly) dirty = true; step(dt);
  for (const d of [...scene.discs.values()]) if (d.grow !== d.goal) { const v = d.goal > d.grow ? dt / 1150 : -dt / 420; d.grow = clamp(d.grow + v, 0, 1); if (d.goal > d.grow ? d.grow > d.goal : d.grow <= 0 && d.goal === 0) { if (d.i !== S.focus) scene.drop(d); } dirty = true; }
  for (const b of S.bench) { const d = scene.discs.get(S.focus), g = d ? clamp(d.grow * 2.2 - .9, 0, 1) : 0; if (g !== b.grow) { b.grow = g; dirty = true; } }
  if (settle) dirty = true; const alive = !calm.matches && S.view !== 'city' && !fly && t - (S.idle || 0) < 45000; if (alive) dirty = true;
  if (!dirty || cam.dist === 1e5 && !hours) return; dirty = false; islands(); paint(t, dt);
}
let onStage = true, lastPaint = 0, quality = 1, veil = '0.00';
function paint(t, dt) {
  const [w, h] = pic(), dpr = clamp((devicePixelRatio || 1) * quality, .5, scene.small ? 2 : 2), c = $('gl'); if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const u = sun(S.day, S.min), s = S.pick >= 0 ? seats[S.pick] : null, conv = s ? s.conv : .68, dir = dome(u.az - conv, u.el, 1), W = weather(u.el), leaf = foliage(S.day);
  const here = home(), O = lastO(), T = [cam.x - O[0], cam.y - O[1]], hop = fly && fly.hop ? 1.08 * Math.max(fly.from.dist, fly.goal.dist) : 0;
  const sway = swing = !calm.matches && S.view === 'street' && !fly && !touched ? Math.sin((t - (S.t0 || t)) / 5200) * 7 : 0, k = cam.seat, e = dome(cam.yaw + sway, cam.pitch, cam.dist), eyeO = [T[0] + e[0], T[1] + e[1], cam.z + e[2]], fO = dome(cam.yaw + sway, cam.pitch, -1), fS = dome(cam.sy, cam.sp, 1);
  let eye = eyeO, fwd = fO, fov = FOV; if (k > 0) { const q = k * k * (3 - 2 * k), a = 1 - q, over = [T[0] + e[0] * .12, T[1] + e[1] * .12, 26]; eye = [0, 1, 2].map(i => a * a * eyeO[i] + 2 * a * q * over[i] + q * q * [0, 0, EYE][i]); const z = clamp((k - .15) / .85, 0, 1), y = z * z * (3 - 2 * z); fwd = [0, 1, 2].map(i => mix(fO[i], fS[i], y)); if (Math.hypot(...fwd) < .2) fwd = fS; fov = mix(FOV, cam.sfov, y); }
  const cityA = S.focus >= 0 && hop ? clamp(Math.log(cam.dist / hop) / Math.log(4.5), 0, 1) : S.focus >= 0 ? clamp(Math.log(cam.dist / 700) / Math.log(6000 / 700), 0, 1) : clamp(Math.log(cam.dist / 500) / Math.log(2500 / 500), .55, 1);
  /* the lights */
  const F = scene.dynF, U8 = scene.dynU, kk = settle ? 1 - Math.exp(-dt / 95) : 1; let moving = false;
  for (let i = 0; i < seats.length; i++) { const hide = !seats[i].bench && !S.bars || S.focus >= 0 && cam.dist < (hop ? 2 * hop : 1400) && (i === S.focus || Math.hypot(seats[i].x - seats[S.focus].x, seats[i].y - seats[S.focus].y) > R); F[3 * i] = hide ? -1 : clamp(hours[i] / 13, 0, 1) * rise + .02; F[3 * i + 2] = codes[i] === LOW ? 0 : codes[i]; const q = INK[codes[i]];
    for (let j = 0; j < 3; j++) { const n = 3 * i + j, d = q[j] - colour[n]; if (Math.abs(d) > 1.5) { colour[n] += d * kk; moving = true; } else colour[n] = q[j]; U8[12 * i + 4 + j] = colour[n]; } U8[12 * i + 7] = codes[i] === LOW ? 90 : 255; }
  if (!moving) settle = 0; const z = Math.log2(Math.max(whole0 / cam.dist, 1)), R0 = Math.min((w > 700 ? 2.15 : 1.75) + z * .62, 7.5), low = codes[0] === LOW;
  /* one bench: its sun, its beam, its day on the sky */
  const L = [], over = []; let sunAt = null; sunXY = null; const own = s && here && S.focus === S.pick, g0 = own ? scene.discs.get(S.pick).grow : 0, show = own ? clamp(g0 * 2.4 - 1.4, 0, 1) * clamp(1.6 - Math.log(cam.dist / 320), 0, 1) : 0;
  if (own) {
    const code = codes[S.pick]; lit += ((code === 0 ? 1 : code === LOW ? .5 : 0) - lit) * Math.min(1, dt / 120); if (Math.abs(lit - (code === 0 ? 1 : code === LOW ? .5 : 0)) > .01) dirty = true;
    for (const b of S.bench) { const q = codes[b.i]; b.lit = q === 0 ? 1 : 0; b.scale = mix(b.i === S.pick ? 1.7 : 1.45, 1, k); if (b.i === S.pick) { b.lit = lit; b.sits = kindOf(s) !== 'bar' && k < .55; } }
    if (show > .01) {
      const day = pathOf(S.pick), rad = k > .5 ? 900 : 55, sky = k > .5 ? [0, 0, EYE] : [0, 0, .6], P = q => { const p = dome(q[0] - conv, q[1], rad); return [p[0], p[1], p[2] + sky[2]]; };
      const al = show * (k > .5 ? clamp(k * 4 - 3, 0, 1) : clamp(1 - k * 3, 0, 1)), col = {0: [255, 208, 48, 255], 1: [255, 255, 255, 120], 2: [120, 226, 150, 235], 3: [255, 140, 104, 235], 255: [255, 255, 255, 150]};
      for (const d of [172, 355]) { const q = arc(d); if (Math.abs(d - S.day) > 12) for (let i = 1; i < q.length; i += 2) over.push([...P(q[i - 1]), ...P(q[Math.min(i + 1, q.length - 1)]), [255, 255, 255, 70 * al], 1.1, 0]); }
      for (let i = 1; i < day.length; i++) { const [a, b] = [day[i - 1], day[i]], c = b[2]; (k > .5 && c !== 0 ? over : L).push([...P(a), ...P(b), col[c].map((v, j) => j === 3 ? v * al : v), c === 0 ? 4 : c === 1 ? 1.6 : 2.6, k > .5 && c === 1 ? 5 : 0]); }
      for (const q of day) if (q[3] % 60 === 0 && q[1] > 0) { const p = P(q), n = dome(q[0] - conv, q[1], rad * 1.035); over.push([...p, n[0], n[1], n[2] + sky[2], [255, 255, 255, 230 * al], 2, 0]); }
      if (u.el > -.5) {
        const p = P([u.az, u.el]), hid = code > 0 && code !== LOW; sunAt = {p, r: k > .5 ? 21 : clamp(w / 62, 13, 21), show: al * (hid ? k > .5 ? 1 : .3 : 1), hid: al * (hid ? 1 : 0), col: W.sun.map((v, i) => clamp([1.06, .98, .62][i] * (.62 + .45 * v), 0, 1))}; sunXY = p;
        if (k < .5) { const a = dir, tip = [0, 0, 1.0], pt = q => [tip[0] + a[0] * q, tip[1] + a[1] * q, tip[2] + a[2] * q], b = hid ? blocker(S.model, u.az - conv, u.az, u.el, 0, 0, 1) : null, stop = b && b.code ? Math.min(b.code === 2 && b.tree ? b.tree : b.dist, 53) : hid ? 6 : 0;
          if (!hid || stop < 53) for (const [wd, op] of [[15, 26], [8, 44], [2.4, 235]]) L.push([...pt(stop), ...pt(53), [255, 222, 110, op * al * clamp((u.el + 1) / 4, 0, 1)], wd, 0]);
          if (hid) { over.push([...pt(0), ...pt(stop), [255, 255, 255, 150 * al], 1.6, 5]); } }
      }
      const step2 = w > 700 ? 120 : 180, sw = $('view'), keep = [sw.offsetLeft - 26, sw.offsetLeft + sw.offsetWidth + 26, sw.offsetTop - 14, sw.offsetTop + sw.offsetHeight + 12]; for (let m = 360; m <= 1200; m += 60) { const q = day.find(v => v[3] === m), id = 'h' + m, yes = q && q[1] > (k > .5 ? 4 : 2) && m % step2 === 0 && Math.abs(m - S.min) > 40 && al > .5; let at_ = yes ? at3(dome(q[0] - conv, q[1], rad * (k > .5 ? 1.0 : 1.11)), sky[2], dpr, k > .5 ? -20 : 0) : null; if (at_) at_[0] = at_[0] < -24 || at_[0] > w + 24 ? -99 : clamp(at_[0], 27, w - 27); if (at_ && at_[0] > keep[0] && at_[0] < keep[1] && at_[1] > keep[2] && at_[1] < keep[3]) at_ = null; label(id, m === 720 ? 'noon' : clock(m, true), at_, 'hr'); }
    }
  }
  if (!own || show <= .01) for (const [id, e_] of labels) if (/^[hc]/.test(id)) e_.style.display = 'none';
  const reach = here ? 46 : clamp(cam.dist * .5 * Math.max(1, w / h), 60, 1500), v = {O, eye, fwd, fov: fov * RAD, shift: [cam.sx, cam.syy], near: k > .5 ? .12 : Math.max(cam.dist * .05, .5), far: k > .5 ? 3000 : cam.dist * 12 + 2000, sun: dir, el: u.el, weather: W, leaf, time: t / 1000, dome: clamp(k * 2.4 - 1.1, 0, 1), dpr, wind: calm.matches ? 0 : 1,
    city: clamp(cityA, 0, 1), landA: k > .1 ? 0 : cityA, mid: here ? [0, 0] : T, reach, focus: here ? S.focus : -1, benches: S.focus >= 0 ? S.bench : [], lines: [{seg: L, over: false}, {seg: over, over: true}], sunAt, plate: cam.dist * .0011, dots: k < .3, stem: [cam.dist * STEM, w > 700 ? .55 : .45, k > .05 ? 0 : cam.dist < 2500 && S.focus >= 0 ? .8 : low ? .25 : .62, R0 * (k > .05 ? 1 - k * 3 : 1)]};
  scene.frame(v);
  const haze = clamp(k * 1.7 - .4, 0, 1).toFixed(2); if (haze !== veil) $('stage').style.setProperty('--veil', veil = haze);      // a CSS transition over the canvas made the first flight stutter
  /* names on the picture */
  if (show > .01 && k > .9) for (const [n, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) label('c' + n, n, at3(dome(a - conv, 1.5, 900), EYE, dpr), 'cp'); else for (const [id, e_] of labels) if (id[0] === 'c') e_.style.display = 'none';
  const bo = clamp((cam.dist - 30000) / 25000, 0, 1); for (const [n, x, y] of BOROUGHS) label('b' + n, n, bo > .05 ? scene.project(x - O[0], y - O[1], 0, dpr) : null, 'bo');
  if (own && show > .3 && k < .1) { const p = scene.project(0, 0, 1.6, dpr); flag(p); } else flag(null);
  if (S.view === 'city' && cam.dist < 9000 && !fly) names(O, dpr, w, h); else for (const [id, e_] of labels) if (id[0] === 's') e_.style.display = 'none';
  $('hint').style.opacity = cam.dist > whole0 * .55 ? 1 : 0;
  if (t - lastPaint < 200 && !slow.done && !sitHere.fixed) slow(t - lastPaint); lastPaint = t;
}
function slow(dt) { slow.n = (slow.n || 0) + 1; slow.t = (slow.t || 0) + dt; if (slow.n < 40) return; const a = slow.t / slow.n; slow.n = slow.t = 0; if (a > 42 && quality > .55) { quality = Math.max(.5, quality * .78); need(); } else if (a < 24) slow.ok = (slow.ok || 0) + 1; if (slow.ok > 6) slow.done = true; }
const at3 = (p, z, dpr, dy = 0) => { const q = scene.project(p[0], p[1], p[2] + z, dpr); if (!q) return null; q[1] += dy; return q; };
let flagOn = false;
function flag(p) { const e = $('flag'); if (!p) { if (flagOn) { e.classList.remove('on'); flagOn = false; } return; } if (!flagOn) { e.classList.add('on'); flagOn = true; } e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; }
const memo = {};
function pathOf(i) { const key = i + ':' + S.day; if (memo.key !== key) { memo.key = key; memo.v = []; for (let m = 270; m <= 1290; m += 5) { const u = sun(S.day, m); if (u.el > -.6) memo.v.push([u.az, u.el, at(i, cell(u)), m]); } } return memo.v; }
const arcs = new Map(); function arc(d) { if (!arcs.has(d)) { const o = []; for (let m = 270; m <= 1290; m += 10) { const u = sun(d, m); if (u.el > -.6) o.push([u.az, u.el]); } arcs.set(d, o); } return arcs.get(d); }
function names(O, dpr, w, h) {                            // street names stand in for a street map
  const used = []; let n = 0; for (const [id, e] of labels) if (id[0] === 's') e.style.display = 'none';
  for (const i of near(w, h)) { const s = seats[i]; if (!s.on || n > 26) continue; const d = scene.discs.get(i), on = d && d.goal, a = cam.yaw * RAD, p = on ? scene.project(s.x - O[0] + Math.sin(a) * 43, s.y - O[1] + Math.cos(a) * 43, -2.6, dpr) : scene.project(s.x - O[0], s.y - O[1], cam.dist * STEM * clamp(hours[i] / 13, 0, 1), dpr); if (!p || !on && [...scene.discs.values()].some(q => q.goal && Math.hypot(q.x - s.x, q.y - s.y) < 70)) continue; const x = p[0], y = p[1] + (on ? 14 : -17), l = s.on.length * 7.2; if (x < l / 2 + 4 || x > w - l / 2 - 4 || y < 40 || y > h - 40 || wide.matches && (x - l / 2 < 345 && y < 640 || x + l / 2 > w - 270 && (y < 150 || y > h - 180)) || !wide.matches && (y < 170 || y > h - 120)) continue;
    if (used.some(u => Math.abs(u[1] - y) < 19 && Math.abs(u[0] - x) < (u[2] + l) / 2 + 8 || u[3] === s.on && Math.hypot(u[0] - x, u[1] - y) < 330)) continue; used.push([x, y, l, s.on]); label('s' + n++, s.on, [x, y], 'st'); }
}
function near(w, h) { const r = cam.dist * .4 * Math.max(1, w / h), o = []; for (let i = 0; i < seats.length; i++) { const d = Math.hypot(seats[i].x - cam.x, seats[i].y - cam.y); if (seats[i].bench && d < r) o.push([d, i]); } return o.sort((a, b) => a[0] - b[0]).slice(0, 220).map(q => q[1]); }

/* ---------- hands ---------- */
let whole0 = 1e5, rise = 1;
function pickAt(x, y, reach) {
  const dpr = scene.W / pic()[0]; let b = -1, d = reach * reach; const O = lastO(); if (cam.seat > .3) return -1;
  for (let i = 0; i < seats.length; i++) { if (!seats[i].bench && !S.bars || i === S.focus) continue; if (S.focus >= 0 && Math.hypot(seats[i].x - seats[S.focus].x, seats[i].y - seats[S.focus].y) > 60) continue; const p = scene.project(seats[i].x - O[0], seats[i].y - O[1], cam.dist * STEM * clamp(hours[i] / 13, 0, 1), dpr); const g = S.focus >= 0 && scene.project(seats[i].x - O[0], seats[i].y - O[1], .8, dpr); for (const q of [p, g]) { if (!q) continue; const e = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (e < d) { d = e; b = i; } } }
  return b;
}
const home = () => S.focus >= 0 && scene.discs.has(S.focus) && Math.hypot(cam.x - seats[S.focus].x, cam.y - seats[S.focus].y) < 200;      // over the chosen bench, not on the way to it
const lastO = () => home() ? [seats[S.focus].x, seats[S.focus].y] : cam.dist < 6000 ? [Math.round(cam.x / 64) * 64, Math.round(cam.y / 64) * 64] : [cam.x, cam.y];
function floorAt(x, y) {                                  // the map point under the pointer
  const [w, h] = pic(), t = Math.tan(FOV / 2 * RAD), nx = (x / w * 2 - 1 - cam.sx) * t * w / h, ny = (1 - y / h * 2 - cam.syy) * t, a = cam.yaw * RAD, p = cam.pitch * RAD;
  const f = [-Math.sin(a) * Math.cos(p), -Math.cos(a) * Math.cos(p), -Math.sin(p)], r = [-Math.cos(a), Math.sin(a), 0], u = [-Math.sin(a) * Math.sin(p), -Math.cos(a) * Math.sin(p), Math.cos(p)], d = [0, 1, 2].map(i => f[i] + r[i] * nx + u[i] * ny); if (d[2] > -.02) return null;
  const e = dome(cam.yaw, cam.pitch, cam.dist), k = -(e[2] + cam.z) / d[2]; return [cam.x + e[0] + d[0] * k, cam.y + e[1] + d[1] * k];
}
function zoom(f, x, y) {
  if (fly) return; touch();
  if (S.view === 'seat') { cam.sfov = clamp(cam.sfov * f, 24, 88); if (cam.sfov >= 88) { cam.sfov = 70; standUp(); } need(); return; }
  const d = clamp(cam.dist * f, 70, whole0 * 1.15); if (S.view === 'street') { if (d > 620) { leave(); return; } cam.dist = d; need(); return; }
  const q = x === undefined ? null : floorAt(x, y), k = d / cam.dist; if (q) { cam.x = q[0] + (cam.x - q[0]) * k; cam.y = q[1] + (cam.y - q[1]) * k; } cam.x = clamp(cam.x, -34000, 28000); cam.y = clamp(cam.y, -30000, 31000); cam.dist = d; need();
}
function leave() { touch(); mode('city'); S.focus = -1; S.bench = []; need(); const r = seats.filter(s => s.bench).map(s => Math.hypot(s.x - cam.x, s.y - cam.y)).sort((a, b) => a - b)[9]; travel({dist: clamp(r * 2.3, 900, 3400), z: 0, pitch: 52, ...centre()}, 900); }          // from one street back to the map around it
function wire() {
  const c = $('gl'), P = new Map(); let moved = 0, gap = 0, ang = 0, grab = '', tip = $('tip'); const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const sunNear = p => { if (S.view !== 'street' || !sunXY || fly) return false; const q = scene.project(...sunXY, scene.W / pic()[0]); return q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 36; };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); const p = pos(e); P.set(e.pointerId, p); if (P.size === 1) { moved = 0; grab = sunNear(p) ? 'sun' : 'view'; if (grab === 'sun') halt(); } else moved = 99; gap = 0; tip.style.display = 'none'; S.idle = performance.now(); });
  c.addEventListener('pointermove', e => {
    const p = pos(e), q = P.get(e.pointerId);
    if (!q) { if (!scene.VP || fly) return; const s = sunNear(p), i = s ? -1 : pickAt(...p, 13); hover = i; c.dataset.on = s ? 'sun' : i >= 0 ? 'seat' : ''; tip.style.display = i >= 0 || s ? 'block' : 'none'; if (i >= 0 || s) { tip.textContent = s ? 'Drag the sun' : title(seats[i]) + ': ' + (codes[i] === LOW ? 'no sun at this hour' : NAME[codes[i]]); tip.style.transform = `translate(${Math.min(p[0] + 14, c.clientWidth - 240)}px,${Math.min(p[1] + 16, c.clientHeight - 60)}px)`; } return; }
    P.set(e.pointerId, p); if (P.size === 1) { const dx = p[0] - q[0], dy = p[1] - q[1]; moved += Math.hypot(dx, dy); if (moved < 4) return; if (grab === 'sun') dragSun(p); else if (!fly) drag(dx, dy, e.buttons > 1 || e.shiftKey); }
    else if (!fly) { const [a, b] = [...P.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]), t = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (gap) { zoom(gap / n, x, y); if (S.view !== 'seat') cam.yaw += (t - ang + 540) % 360 - 180; } gap = n; ang = t; }
  });
  const up = e => { const had = P.delete(e.pointerId); if (had && moved < 7 && e.type === 'pointerup' && !fly && grab !== 'sun') { const i = pickAt(...pos(e), e.pointerType === 'mouse' ? 15 : 28); if (i >= 0) go(i); } gap = 0; if (!P.size) grab = ''; };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { tip.style.display = 'none'; }); c.addEventListener('contextmenu', e => e.preventDefault());
  let rest = 0; c.addEventListener('wheel', e => { const n = performance.now(), out = e.deltaY > 0; if (S.view === 'city' && out && cam.dist >= whole0 * 1.14 && (n - rest > 260 || rest < 0)) { rest = -1; return; } if (rest >= 0) rest = n; else if (!out) rest = n; else return; e.preventDefault(); S.idle = n; zoom(Math.exp(clamp(e.deltaY, -240, 240) * (e.ctrlKey ? .009 : .0016)), ...pos(e)); }, {passive: false});
  c.addEventListener('dblclick', e => { if (S.view === 'city') zoom(.45, ...pos(e)); });
  c.addEventListener('keydown', e => { const k = {ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40]}[e.key]; if (k) drag(...k); else if (e.key === '+' || e.key === '=') zoom(.7); else if (e.key === '-') zoom(1.4); else return; e.preventDefault(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && S.view !== 'city' && e.target.tagName !== 'INPUT') S.view === 'seat' ? standUp() : toCity(); });
}
function drag(dx, dy, spin) {
  touch(); const h = pic()[1];
  if (S.view === 'seat') { const k = cam.sfov / h; cam.sy -= dx * k * 1.15; cam.sp = clamp(cam.sp + dy * k * 1.15, -38, 84); }
  else if (S.view === 'street' || spin) { cam.yaw += dx * .32; cam.pitch = clamp(cam.pitch + dy * .24, S.view === 'street' ? 9 : 24, 88); }
  else { const k = 2 * cam.dist * Math.tan(FOV / 2 * RAD) / h, a = cam.yaw * RAD, fx = -Math.sin(a), fy = -Math.cos(a), v = dy * k / Math.sin(cam.pitch * RAD); cam.x = clamp(cam.x + Math.cos(a) * dx * k + fx * v, -34000, 28000); cam.y = clamp(cam.y - Math.sin(a) * dx * k + fy * v, -30000, 31000); }
  need();
}
function dragSun(p) { const s = seats[S.pick], dpr = scene.W / pic()[0]; let b = null, d = 1e9; for (const q of pathOf(S.pick)) { const r = dome(q[0] - s.conv, q[1], 55), z = scene.project(r[0], r[1], r[2] + .6, dpr); if (!z) continue; const e = Math.hypot(z[0] - p[0], z[1] - p[1]) + Math.abs(q[3] - S.min) * .12; if (e < d) { d = e; b = q[3]; } } if (b !== null) setTime(b); }

/* ---------- controls ---------- */
function halt() { S.play = false; $('play').dataset.on = ''; $('play').setAttribute('aria-label', 'Play the day'); }
function play(stop = 1240) { S.stop = stop; S.play = true; clockT = 0; $('play').dataset.on = '1'; $('play').setAttribute('aria-label', 'Stop'); need(); }
function find(q) { const w = q.toUpperCase().split(/\s+/).filter(Boolean); if (!w.length) return []; const o = []; for (let i = 0; i < seats.length && o.length < 400; i++) { const s = seats[i]; if (!s.bench) continue; const t = (s.addr + ' ' + s.on + ' ' + s.cd).toUpperCase(), k = w.every(x => t.includes(x)); if (k) o.push([(s.addr.toUpperCase().startsWith(w[0]) ? 0 : 1) + (s.on.toUpperCase().startsWith(w[0]) ? 0 : 1), s.on, i]); } return o.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).slice(0, 7).map(v => v[2]); }
function controls() {
  $('hour').oninput = e => { halt(); S.idle = performance.now(); setTime(+e.target.value); }; $('doy').oninput = e => { halt(); setDay(+e.target.value); }; $('jul').onclick = () => setDay(JULY); $('jan').onclick = () => setDay(JANUARY);
  $('play').onclick = () => { if (S.play) return halt(); if (S.min >= 1235) setTime(330); play(); };
  $('bars').onchange = e => { S.bars = e.target.checked; need(); };
  for (const b of document.querySelectorAll('#view button')) b.onclick = () => { const v = b.dataset.v; if (v === S.view) return; if (v === 'city') toCity(); else if (S.pick < 0) go(star(), v); else if (S.view === 'city') go(S.pick, v); else v === 'seat' ? sitDown() : standUp(); };
  $('shade').onclick = () => nearest(false); $('sunny').onclick = () => nearest(true); $('any').onclick = () => { let i; do i = Math.random() * seats.length | 0; while (!seats[i].bench || i === S.pick); go(i, S.view === 'seat' ? 'seat' : 'street'); };
  $('take').onclick = () => go(star());
  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; const i = seats.findIndex(s => s.id === b.dataset.go); if (i < 0) return; if (b.dataset.day) setDay(+b.dataset.day); if (b.dataset.min) { halt(); setTime(+b.dataset.min); } $('app').scrollIntoView({behavior: calm.matches ? 'auto' : 'smooth'}); go(i, b.dataset.view || 'street').then(() => { if (b.dataset.play) { setTime(+b.dataset.play); play(); } }); });
  const f = $('find'), l = $('found'); let at_ = -1; const close = () => { l.hidden = true; at_ = -1; f.setAttribute('aria-expanded', 'false'); };
  f.oninput = () => { const r = find(f.value); l.replaceChildren(...r.map((i, k) => { const b = document.createElement('button'); b.type = 'button'; b.id = 'f' + k; b.setAttribute('role', 'option'); b.dataset.k = codes[i]; b.textContent = title(seats[i]); const s = document.createElement('small'); s.textContent = seats[i].cd; b.append(s); b.onclick = () => { f.value = ''; close(); f.blur(); go(i); }; return b; })); if (!r.length && f.value.trim()) { const p = document.createElement('p'); p.textContent = 'No bench has this in its address. Try a street name, such as Broadway.'; l.append(p); } l.hidden = !l.childElementCount; f.setAttribute('aria-expanded', !l.hidden); };
  f.onkeydown = e => { const b = [...l.querySelectorAll('button')]; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { at_ = clamp(at_ + (e.key === 'ArrowDown' ? 1 : -1), 0, b.length - 1); b.forEach((x, k) => x.setAttribute('aria-selected', k === at_)); f.setAttribute('aria-activedescendant', 'f' + at_); e.preventDefault(); } else if (e.key === 'Enter' && b.length) b[Math.max(at_, 0)].click(); else if (e.key === 'Escape') close(); }; f.onblur = () => setTimeout(close, 180);
  const said = (b, t) => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 1800); };
  const put = async (b, t) => { try { await navigator.clipboard.writeText(t); said(b, 'Copied'); } catch { said(b, 'Copying was refused'); } };
  $('copy').onclick = () => { const s = seats[S.pick]; put($('copy'), ['SIT HERE', $('r-where').textContent, $('r-id').textContent, $('r-day').textContent, ...[...$('r-hours').children].map(d => d.children[0].textContent + ': ' + d.children[2].textContent), 'In direct sun: ' + $('r-times').textContent, $('r-sure').textContent, 'A model of a clear day, not checked on the street.', `${s.lat.toFixed(6)}, ${s.lon.toFixed(6)}`].join('\n')); };
  $('link').onclick = () => put($('link'), location.href.split('#')[0] + '#' + slug(seats[S.pick])); if (window.self === window.top) { $('print').hidden = false; $('print').onclick = () => print(); }
  $('down').onclick = () => $('read').scrollIntoView({behavior: calm.matches ? 'auto' : 'smooth'}); $('paperbtn').onclick = () => $('slot').scrollIntoView({behavior: calm.matches ? 'auto' : 'smooth', block: 'start'});
}
const star = () => Math.max(0, seats.findIndex(s => s.id === $('take').dataset.id));

/* ---------- start ---------- */
async function start() {
  const st = $('stage'), small = Math.min(screen.width, screen.height) < 700 || /Mobi|Android/i.test(navigator.userAgent);
  try { scene = new Scene($('gl'), small); } catch (e) { document.body.classList.add('no3d'); console.warn(e.message); }
  const say = b => { if ($('got')) $('got').textContent = (b / 1e6).toFixed(1) + ' MB'; };
  if (scene) landFirst().then(l => { scene.setLand(l); if (!hours) first(); }).catch(() => {});
  await Promise.all([load(say), document.fonts ? Promise.all(['600 16px Overpass', '800 16px Overpass'].map(f => document.fonts.load(f))).catch(() => {}) : 0]); seats = city.seats; codes = new Uint8Array(seats.length); colour = new Float32Array(3 * seats.length).fill(110);
  findings(seats); profile(); if (!scene) { controls(); $('wait').remove(); setTime(840); new ResizeObserver(() => { document.documentElement.style.setProperty('--bar', $('time').offsetHeight + 'px'); strip(); if (S.pick >= 0) receipt(); }).observe($('time')); const i = seats.findIndex(s => '#' + slug(s) === location.hash); if (i >= 0) go(i); return; }
  scene.setSeats(seats); chooseIsles(); document.documentElement.style.setProperty('--bar', $('time').offsetHeight + 'px'); const w = whole(); Object.assign(cam, w); whole0 = w.dist; const find1 = () => seats.findIndex(s => '#' + slug(s) === location.hash), h = find1(); controls(); wire(); $('wait').remove(); document.body.classList.add('ready');
  const ro = new ResizeObserver(() => { document.documentElement.style.setProperty('--bar', $('time').offsetHeight + 'px'); const a = whole(); whole0 = a.dist; if (S.view === 'city' && !fly && !touched) Object.assign(cam, a); else if (!fly) { Object.assign(cam, centre()); if (S.view === 'street' && scene.discs.has(S.focus) && !touched) Object.assign(cam, streetCam(S.pick, scene.discs.get(S.focus), cam)); } strip(); if (S.pick >= 0) receipt(); need(); }); ro.observe(st); ro.observe($('prof')); ro.observe($('time'));
  const io = new IntersectionObserver(e => { onStage = e[0].isIntersecting; need(); }, {threshold: .02}); io.observe(st);
  addEventListener('hashchange', () => { const i = find1(); if (i >= 0 && i !== S.pick) go(i); }); addEventListener('visibilitychange', need); $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); if (performance.now() > 15000) setTimeout(() => location.reload(), 600); else document.body.classList.add('no3d'); });
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  if (h >= 0) { setTime(840); await go(h); } else if (calm.matches) setTime(840); else { setTime(345); S.t0 = performance.now(); play(840); }
}
function first() { const W = weather(sun(S.day, 345).el); Object.assign(cam, whole()); const [w, h] = pic(), d = Math.min(devicePixelRatio || 1, 2); $('gl').width = w * d; $('gl').height = h * d; }
start().catch(e => { const w = $('wait'); if (w) w.textContent = 'The bench data did not load. Reload the page to try again.'; console.error(e); });
window.sitHere = {fixed: false, S, cam, city, sun, cell, at, setDay, setTime, go, halt, play, sitDown, standUp, toCity, travel, get scene() { return scene; }, get codes() { return codes; }, get prof() { return prof; }, get hours() { return hours; }, get fly() { return fly; }, need};
