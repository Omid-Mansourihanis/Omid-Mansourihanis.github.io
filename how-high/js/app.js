import { Place, ROOM } from './place.js';
import { Cut } from './cut.js';
import { Tower, last } from './towers.js';

const $ = id => document.getElementById(id), all = q => [...document.querySelectorAll(q)], get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };
const pct = v => Math.round(100 * v) + '%', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, inch = .0254;
const my = { floor: 1, sit: true, sill: 35 * inch, place: null, name: 'mid', gone: 22, walking: !calm }, files = new Map(), load = id => files.get(id) ?? files.set(id, get(`data/${id}.json`).then(d => new Place(d))).get(id);
let view = null; try { const { View } = await import('./scene.js'); view = new View($('scene')); } catch (e) { console.error(e); $('stage').classList.add('flat'); }
const cut = new Cut($('cut'), f => ride(f));

// ------------------------------------------------------------------ the person: along this sidewalk, across, back on the other one
function her() {
  const P = my.place, [a, b] = P.walks, L = 24, w = b - a, all = 4 * L + 2 * w, s = ((my.gone % all) + all) % all; let ahead, side, da = 0, ds = 0;
  if (s < 2 * L) [ahead, side, ds] = [a, s - L, 1]; else if (s < 2 * L + w) [ahead, side, da] = [a + s - 2 * L, L, 1]; else if (s < 4 * L + w) [ahead, side, ds] = [b, L - (s - 2 * L - w), -1]; else [ahead, side, da] = [b - (s - 4 * L - w), -L, -1];
  const [x, y] = P.world(ahead, side), dx = da * P.nx + ds * P.ny, dy = da * P.ny - ds * P.nx; return { ahead, side, x, y, z: P.ground(x, y), yaw: Math.atan2(dy, dx) };
}
const WHY = { seen: 'You see her.', below: 'She is below your sill.', aside: 'She is past the side of your window.', above: 'She is above your window.', leaves: 'Leaves hide her.', solid: 'Something solid hides her.', far: 'She is more than 140 feet away.' };
let told = '';
function person() {
  if (!my.place) return; const h = her(), v = my.place.sees(my.floor, my.sit, my.sill, h.x, h.y, h.z); view?.setHer(h.x, h.y, h.z, h.yaw, my.gone); cut.draw(my, h.ahead, v);
  if (v !== told) { told = v; const p = $('her'); p.textContent = WHY[v]; p.classList.toggle('seen', v === 'seen'); }
}

// ------------------------------------------------------------------ what the window holds
const ROWS = [['near', 'Leaves within 100 feet'], ['green', 'Green at all'], ['sun', 'Sun through leaves'], ['people', 'A person on the sidewalk']];
$('counts').innerHTML = ROWS.map(([k, n]) => `<div data-k="${k}"><dt>${n}</dt><dd><b></b> <span></span></dd><i aria-hidden="true">${'<u></u>'.repeat(12)}</i></div>`).join('');
function counts() {
  const P = my.place, F = P.data.floors, of = my.sit ? 'of the glass' : 'of the view', N = P.spots.filter(s => Math.hypot(s.ahead, s.side) <= ROOM.known).length, V = { near: F.near.map((_, i) => P.share('near', i + 1, my.sit, my.sill)), green: F.green.map((_, i) => P.share('green', i + 1, my.sit, my.sill)), sun: F.sun, people: F.near.map((_, i) => P.count(i + 1, my.sit, my.sill)) };
  const say = { near: v => [pct(v), of], green: v => [pct(v), of], sun: v => [v, v === 1 ? 'hour a year' : 'hours a year'], people: v => v ? [v, `of ${N} spots in sight`] : ['None', `of ${N} spots in sight`] };
  for (const [k] of ROWS) { const d = $('counts').querySelector(`[data-k=${k}]`), m = Math.max(...V[k], 1e-9), v = V[k][my.floor - 1], [b, s] = say[k](v); d.querySelector('b').textContent = b; d.querySelector('span').textContent = s; d.classList.toggle('lost', v < m / 2); d.querySelectorAll('u').forEach((u, i) => { u.style.height = Math.max(6, 100 * V[k][i] / m) + '%'; u.classList.toggle('on', i + 1 === my.floor); }); }
}
function ride(f) { my.floor = clamp(f, 1, 12); $('floor').lastChild.textContent = my.floor; $('up').disabled = my.floor === 12; $('down').disabled = my.floor === 1; update(); }
function update() { view?.go({ floor: my.floor, sit: +my.sit, sill: my.sill }); $('sillat').textContent = my.sill < .02 ? 'at the floor' : `${Math.round(my.sill / inch)} inches`; $('sillbox').classList.toggle('off', !my.sit); $('sill').disabled = !my.sit; if (my.place) { counts(); person(); } }
async function visit(name) { my.name = name; $('room').classList.add('busy'); const P = await load(name); if (my.name !== name) return; my.place = P; cut.place(P); view?.setPlace(P); $('trees').textContent = `Trees in front of this house: up to about ${Math.round(P.data.tree_h / .3048 / 5) * 5} feet.`; $('room').classList.remove('busy'); update(); }

$('up').onclick = () => ride(my.floor + 1); $('down').onclick = () => ride(my.floor - 1);
all('input[name=pose]').forEach(r => r.onchange = () => { my.sit = r.value === '1'; update(); }); all('input[name=where]').forEach(r => r.onchange = () => visit(r.value));
$('sill').oninput = e => { my.sill = e.target.value * inch; update(); };
$('pause').onclick = () => { my.walking = !my.walking; $('pause').textContent = my.walking ? 'Stop her walk' : 'Let her walk'; }; if (calm) $('pause').textContent = 'Let her walk';
addEventListener('keydown', e => { if (e.target !== $('scene')) return; const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); ride(my.floor + d); } });
let hold = null; const C = $('scene'), G = $('grip');
C.addEventListener('pointerdown', e => { hold = [e.clientX, e.clientY, 0]; C.setPointerCapture(e.pointerId); }); C.addEventListener('pointermove', e => { if (!hold) return; view?.turn(e.clientX - hold[0], e.pointerType === 'mouse' ? e.clientY - hold[1] : 0); hold = [e.clientX, e.clientY]; }); for (const q of ['pointerup', 'pointercancel']) C.addEventListener(q, () => { hold = null; });
let pull = null; G.addEventListener('pointerdown', e => { pull = [e.clientY, my.sill]; G.setPointerCapture(e.pointerId); e.preventDefault(); }); G.addEventListener('pointermove', e => { if (!pull) return; const h = C.clientHeight, m = 2 * 2.3 * Math.tan(view.cam.fov * Math.PI / 360) / h; my.sill = clamp(Math.round((pull[1] - (e.clientY - pull[0]) * m) / inch), 0, 36) * inch; $('sill').value = Math.round(my.sill / inch); update(); }); for (const q of ['pointerup', 'pointercancel']) G.addEventListener(q, () => { pull = null; });
if (view) { view.before = dt => { if (my.walking && my.place) { my.gone += dt * 1.9; person(); } }; view.after = () => { const on = my.sit && view.now.sit > .97 && Math.abs(view.look.pitch) < .3; G.classList.toggle('on', on); if (on) { const [x, y] = view.sillOnScreen(); G.style.left = 100 * x + '%'; G.style.top = Math.min(100 * y, 90) + '%'; } }; }

// ------------------------------------------------------------------ the towers
const D = await get('data/towers.json'), one = v => v < .005 ? '0%' : pct(v), hours = v => Math.round(v) + ' h';
const FIVE = [['green', 'Green at all', 'Share of the view that is trees, shrubs, lawn or water', '#7fae7a', one], ['near', 'Leaves within 100 feet', 'Share of the view', '#2f7b4f', one], ['sun', 'Sun through leaves', 'Hours a year', '#e0a11b', hours], ['stand43', 'A person, if you stand at the glass', 'Homes that see the sidewalk within 140 feet', '#e5392c', one], ['sit90', 'The same person, from a chair', 'With a window sill of 35 inches', '#b32a20', one]];
const towers = FIVE.map(([k, name, sub, color, unit]) => { const f = document.createElement('figure'); f.innerHTML = `<figcaption><h3>${name}</h3><p>${sub}</p></figcaption><svg></svg><div class="floors"><label>Your guess <select aria-label="Your guess for: ${name}"><option value="">Floor</option>${Array.from({ length: 12 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></label></div><p class="out" aria-live="polite"></p>`; $('towers').append(f);
  const t = new Tower(f.querySelector('svg'), { color, unit, name, guess: (t, n) => answer(n) }), answer = n => { if (n) t.guess(n); const l = t.show(); f.classList.add('done'); $('key').hidden = false; f.querySelector('.out').innerHTML = l === 12 ? '<b>Not lost</b> up to floor 12' : `Lasts up to <b>floor ${l}</b>`; if (towers.every(t => t.open)) $('showall').parentElement.hidden = true; }; t.svg.setAttribute('role', 'img'); t.svg.setAttribute('aria-label', `${name}. Pick a floor to see the answer.`); t.set(D[k]); t.answer = answer; f.querySelector('select').onchange = e => answer(+e.target.value); return t; });
$('showall').onclick = () => towers.forEach(t => t.open || t.answer(0));
const word = l => l === 12 ? 'up to floor 12, and we looked no higher' : `up to floor ${l}`;
function picker(id, name, color, unit, sets, say, out, input) { const t = new Tower($(id), { color, unit, name }), go = i => { const l = t.set(sets[i]); $(out).textContent = say(i, l, sets[i]); }; all(`input[name=${input}]`).forEach(r => r.onchange = () => go(+r.value)); go(+(document.querySelector(`input[name=${input}]:checked`)?.value ?? 0)); return go; }
picker('t-sill', 'Homes that see a person from a chair', '#ff6a55', one, [D.sit90, D.sit45, D.sit0], (i, l) => `She stays in the window ${word(l)}.`, 'sillsay', 's');
picker('t-near', 'Homes that see a person, standing', '#e5392c', one, [D.stand15, D.stand25, D.stand43], (i, l) => ['Alexander’s four floors. People stay near up to floor 4.', 'Two floors more than Gehl’s five. People stay near up to floor 7.', 'No limit in sight: most homes still see somebody on floor 12.'][i], 'nearsay', 'n');
$('bands').insertAdjacentHTML('beforeend', D.bands.map((b, i) => `<label><input type="radio" name="b" value="${i}"${i === 1 ? ' checked' : ''}><span>${b.name}</span></label>`).join(''));
const drawTree = m => { const h = 28 / 3, H = m * h, y = 354, w = Math.min(92, 26 + H * .24), lo = y - H * .24, c = y - H * .62; $('tree').innerHTML = `<path d="M95,${y}V${c}" class="stem"/><path class="tuft" d="M95,${y - H}C${95 + w * .7},${y - H} ${95 + w},${c - H * .1} ${95 + w},${c + H * .08}C${95 + w},${lo - 4} ${95 + w * .5},${lo} 95,${lo}C${95 - w * .5},${lo} ${95 - w},${lo - 4} ${95 - w},${c + H * .08}C${95 - w},${c - H * .1} ${95 - w * .7},${y - H} 95,${y - H}Z"/><path d="M0,${y}H190" class="base"/>`; };
picker('t-tree', 'Leaves within 100 feet', '#9fd08a', one, D.bands.map(b => b.v), (i, l, v) => { drawTree(D.bands[i].m); return `Leaves last ${word(l)}. On floor 5 they fill ${pct(v[4])} of the view.`; }, 'treesay', 'b');

window.page = { my, get view() { return view; }, ride, visit, person, load, last };
ride(1); await visit('mid'); for (const n of ['low', 'tall', 'city']) setTimeout(() => load(n), 2500);
