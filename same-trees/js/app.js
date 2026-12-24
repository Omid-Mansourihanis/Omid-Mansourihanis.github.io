import {makeScene, hex} from './scene.js';
import {$, num, one, pct, mil, plansChart, worldChart, worldsChart, capChart, viewChart, lostChart, roomChart} from './charts.js';

const calmed = matchMedia('(prefers-reduced-motion:reduce)'), small = matchMedia('(max-width:860px)');
const page = await (await fetch('data/page.json')).json();
const N = page.trees, state = {plan: 0, risk: 'diagnosed', world: {radius_m: 300, tree_counts: 'NDVI', effect: 'straight'}, width: 3};
const PLANS = [
  {key: 'as planted', name: 'As the city planted them'},
  {key: 'least green first', name: 'Least green corners first'},
  {key: 'better corners, same localities', name: 'Better corners, same localities'},
  {key: 'most cases', name: 'Most cases, anywhere in the city'}];
const row = (plan, risk = state.risk) => page.plans.find(r => r.map === risk && r.plan === plan);
const world = (risk, w) => page.worlds.find(r => r.map === risk && r.radius_m === w.radius_m && r.tree_counts === w.tree_counts && r.effect === w.effect);
const spots = i => i < 2 ? i : page.order.indexOf(`${PLANS[i].key}, ${state.risk}`);
let scene = null;

/* ---------- the panel ---------- */
$('plans').innerHTML = PLANS.map((p, i) => `<button data-plan="${i}"><span>${p.name}</span><b></b><i></i></button>`).join('');
let shown = 0, counting = 0;
function count(to) {
  cancelAnimationFrame(counting); const from = shown, t0 = performance.now();
  if (calmed.matches || from === to) { shown = to; $('n').textContent = num(to); return; }
  const step = now => { const t = Math.min((now - t0) / 2300, 1), e = 1 - (1 - t) ** 3; shown = from + (to - from) * e; $('n').textContent = num(shown); if (t < 1) counting = requestAnimationFrame(step); };
  counting = requestAnimationFrame(step);
}
function say(i) {
  const full = world(state.risk, {radius_m: 300, tree_counts: 'full', effect: 'straight'}), squares = page.cap.find(c => c.map === state.risk && !c.cap).squares, km = page.move[page.order[spots(2)]][0] / 1000;
  const times = one(row(PLANS[i].key).x_planted);
  const caveat = x => `That is ${times} times as many as planted. A good part of this rests on one guess: from space, a new tree on grass hardly shows. If it counted in full, it would be ${one(x)} times.`;
  return [
    ['Bogotá has planted 13,336 trees and shrubs since 2021, each a yellow dot here. Where the city is darker, a tree would do more against depression, according to a model.', (document.body.classList.contains('failed') ? '' : 'Press the map to plant a tree of your own. ') + 'These are preliminary results of a model, <a href="#method">not peer reviewed</a>.'],
    ['All trees go to the corners with the least green around them, however few people live there.', `That is ${times} times as many as planted.`],
    [`Every locality keeps its number of trees. Only the corners change. A tree moves ${one(km)} km on average.`, caveat(full.same_localities / full.as_planted)],
    [`The trees go wherever in the city they prevent the most cases. They crowd into ${squares} squares of 500 m.`, caveat(full.most / full.as_planted)]][i];
}
function panel() {
  const r = row(PLANS[state.plan].key), top = row('most cases').cases, [text, foot] = say(state.plan);
  $('say').textContent = text; count(r.cases);
  $('unit').textContent = `cases of depression prevented once they are grown, if the model holds (95% interval ${num(r.low)} to ${num(r.high)})`;
  $('go').textContent = state.plan ? 'Put them back' : 'Move them to better corners';
  document.querySelectorAll('#plans button').forEach((b, i) => { const v = row(PLANS[i].key).cases; b.querySelector('b').textContent = num(v); b.style.setProperty('--w', v / top); b.setAttribute('aria-pressed', i === state.plan); });
  const mine = scene ? scene.S.mine : [];
  if (mine.length) {
    const each = mine.reduce((s, m) => s + scene.weigh(m.e, m.s)[state.risk], 0) / mine.length;
    $('own').hidden = false; $('own').innerHTML = `<b>Your ${mine.length === 1 ? 'tree' : mine.length + ' trees'}:</b> 13,336 trees planted like ${mine.length === 1 ? 'this one' : 'these'} would prevent about ${num(each * N / 1000)} cases. The page cannot tell if there is room. <button id="clear">Take ${mine.length === 1 ? 'it' : 'them'} away</button>`;
    $('clear').onclick = () => { scene.S.mine.length = 0; scene.S.probe = null; tell(); panel(); legend(); scene.draw(); $('gl').focus({preventScroll: true}); };
  } else $('own').hidden = true;
  $('foot').innerHTML = foot;
  return `${PLANS[state.plan].name}: ${num(r.cases)} cases prevented. ${text}`;
}
function setPlan(i) { state.plan = i; const t = panel(); $('live').textContent = t; if (scene) scene.plan(spots(i)); }
$('go').onclick = () => setPlan(state.plan ? 0 : 2);
$('plans').onclick = e => { const b = e.target.closest('button'); if (b) setPlan(+b.dataset.plan); };

/* ---------- the map ---------- */
const color = {land: hex('#e3e8dd'), hill: hex('#bccdb6'), lo: hex('#f3e0f2'), mid: hex('#b56abc'), hi: hex('#43094e'), g0: hex('#efe9e0'), g1: hex('#1f6433'), tree: hex('#ffd42e'), cut: hex('#d23b1e'), ink: hex('#2b0a32'), inkCss: '#2b0a32'};
const LAYERS = [
  () => ['Cases prevented by 1,000 trees on pavement', ['0', num(page.tops[state.risk === 'diagnosed' ? 0 : 1] / 2), num(page.tops[state.risk === 'diagnosed' ? 0 : 1])], '#f3e0f2,#b56abc,#43094e'],
  () => ['Adults per hectare', ['0', '270', 'over 1,000'], '#f3e0f2,#b56abc,#43094e'],
  () => ['Greenness seen by satellite (NDVI)', ['0', '0.4', '0.8'], '#efe9e0,#1f6433']];
function legend() {
  const S = scene.S, [t, ends, c] = LAYERS[S.layer](); $('l-title').textContent = t; $('l-bar').style.background = `linear-gradient(90deg,${c})`;
  document.querySelectorAll('#l-ends span').forEach((s, i) => { s.textContent = ends[i]; });
  $('l-keys').innerHTML = '<span><i style="--c:var(--sun)"></i>new tree</span>' + (S.felled ? '<span><i class="cut" style="--c:var(--brick)"></i>felled since 2024</span>' : '') + (S.mine.length ? '<span><i class="own" style="--c:#fff"></i>yours</span>' : '');
}
function marks() {
  const S = scene.S; let m = 10000; for (const v of [10000, 5000, 2000, 1000, 500, 200, 100]) if (v * S.k <= (small.matches ? 90 : 130)) { m = v; break; }
  $('scale').querySelector('i').style.width = m * S.k + 'px'; $('scale').querySelector('b').textContent = m >= 1000 ? m / 1000 + ' km' : m + ' m';
  $('all').hidden = S.k < S.kfit * 1.06; document.body.classList.toggle('up', !S.east); $('north').setAttribute('aria-label', S.east ? 'North is left' : 'North is up');
}
function setRisk(r) {
  state.risk = r; $('risk').value = r; document.querySelectorAll('[data-risk]').forEach(b => b.setAttribute('aria-pressed', b.dataset.risk === r));
  panel(); findings(); if (scene) { scene.risk(+(r === 'at risk')); scene.plan(spots(state.plan), 1800); legend(); if (scene.S.probe) tell(); }
}
$('risk').onchange = e => setRisk(e.target.value);
document.querySelectorAll('[data-risk]').forEach(b => { b.onclick = () => setRisk(b.dataset.risk); });

function tell() {
  const S = scene.S, t = $('tip'); if (!S.probe) { t.classList.remove('on'); return ''; }
  const [e, s] = S.probe, q = scene.weigh(e, s), place = scene.where(e, s), mean = row('as planted').per_1000; let html, text;
  if (!q || q.adults < 30) { text = 'Hardly anybody lives within 300 m of here, so a tree prevents next to nothing in this model.'; html = `<b>${place || 'Outside the city'}</b>${text}`; }
  else {
    const v = q[state.risk], x = v / mean, ad = q.adults >= 1000 ? num(q.adults / 100) * 100 : Math.round(q.adults / 10) * 10, near = `About ${(q.adults >= 1000 ? Math.round(q.adults / 100) * 100 : ad).toLocaleString('en-US')} adults live within 300 m.`;
    const word = q.part < .15 ? 'The ground is green already, so a new tree hardly shows.' : x > 1.05 ? `${x < 9.95 ? one(x) : num(x)} times the average tree the city planted.` : x > .95 ? 'About the same as the average tree the city planted.' : 'The average tree the city planted does better.';
    html = `<b>${place || 'Outside the city'}</b><strong>${v < 9.95 ? one(v) : num(v)}</strong>cases prevented by 1,000 trees here. ${word} ${near}`; text = `${place}: ${v < 9.95 ? one(v) : num(v)} cases prevented by 1,000 trees here. ${word} ${near}`;
  }
  t.innerHTML = html; const [x, y] = scene.put(e, s), w = t.offsetWidth, h = t.offsetHeight, r = Math.max(300 * S.k, 6) + 10;
  const left = x + r + w + 8 < S.w ? x + r : x - r - w > 6 ? x - r - w : Math.max(6, Math.min(S.w - w - 6, x - w / 2)), beside = left === x + r || left === x - r - w;
  t.style.transform = `translate(${left}px,${beside ? Math.max(6, Math.min(S.h - h - 6, y - h / 2)) : y - r - h > 6 ? y - r - h : Math.min(y + r, S.h - h - 6)}px)`; t.classList.add('on'); return text;
}
function plant(e, s) {
  const S = scene.S, q = scene.weigh(e, s); S.probe = [e, s]; const text = tell();
  if (!q || !scene.where(e, s)) { scene.draw(); $('live').textContent = 'Outside the city'; return; }
  S.mine.push({e, s}); if (S.mine.length > 400) S.mine.shift(); panel(); legend(); scene.draw(); $('live').textContent = `Tree planted. ${text}`;
}

const wide = () => !small.matches;
function size() { const r = $('view').getBoundingClientRect(); if (r.width < 10) return; scene.resize(Math.round(r.width), Math.round(r.height), wide() ? [28, 26, 84, 26] : [12, 10, 12, 10], wide()); marks(); if (scene.S.probe) tell(); }

try {
  const buffer = await (await fetch('data/trees.bin')).arrayBuffer();
  try { await Promise.all([document.fonts.load('650 14px AncizarSans'), document.fonts.load('800 25px AncizarSerif')]); } catch { /* the fallback fonts will do */ }
  scene = await makeScene({gl: $('gl'), over: $('over'), page, buffer, color, calm: () => calmed.matches});
  const S = scene.S, gl = $('gl'), draw0 = scene.draw; size(); legend(); document.body.classList.add('ready');
  new ResizeObserver(size).observe($('view'));
  const place = $('place'); page.names.map((n, i) => [n, i]).sort((a, b) => a[0].localeCompare(b[0], 'es')).forEach(([n, i]) => place.add(new Option(n, i)));
  const after = () => { let n = 0; const f = () => { marks(); if (S.probe) tell(); if (n++ < 70) requestAnimationFrame(f); }; f(); };
  place.onchange = () => { S.probe = null; tell(); if (place.value === '') scene.fly(null); else { const [e, s] = page.label[+place.value]; scene.fly([e - 2600, s - 2600, e + 2600, s + 2600]); } after(); };
  $('layer').onchange = e => { scene.show(+e.target.value); legend(); };
  $('felled').onchange = e => { S.felled = e.target.checked; legend(); scene.draw(); };
  $('see-felled').onclick = () => { $('felled').checked = true; S.felled = true; legend(); setPlan(0); scene.draw(); $('stage').scrollIntoView({behavior: calmed.matches ? 'auto' : 'smooth'}); $('felled').focus({preventScroll: true}); };
  $('zin').onclick = () => { scene.zoom(1.7, undefined, undefined, 260); after(); }; $('zout').onclick = () => { scene.zoom(1 / 1.7, undefined, undefined, 260); after(); }; $('all').onclick = () => { place.value = ''; scene.fly(null, 700); after(); $('zin').focus(); };

  const at = e => { const r = gl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = new Map(); let moved = false, pinch = 0, last = null;
  gl.addEventListener('pointerdown', e => { if (e.button) return; const p = at(e); down.set(e.pointerId, p); last = p; if (down.size === 1) moved = false; if (down.size === 2) { const [a, b] = [...down.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = true; } if (e.pointerType !== 'touch') gl.setPointerCapture(e.pointerId); });
  gl.addEventListener('pointermove', e => {
    const p = at(e);
    if (down.has(e.pointerId)) {
      const q = down.get(e.pointerId); if (!moved && Math.hypot(p[0] - last[0], p[1] - last[1]) > 5) { moved = true; gl.classList.add('grab'); }
      down.set(e.pointerId, p);
      if (down.size === 2) { const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) scene.zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); scene.pan((p[0] - q[0]) / 2, (p[1] - q[1]) / 2); pinch = d; marks(); tell(); }
      else if (moved && (e.pointerType !== 'touch' || S.k > S.kfit * 1.06)) { scene.pan(p[0] - q[0], p[1] - q[1]); tell(); }
    } else if (e.pointerType !== 'touch') { S.probe = scene.back(...p); tell(); scene.ask(); }
  });
  const up = e => { const was = down.delete(e.pointerId); gl.classList.remove('grab'); if (was && !moved && e.type === 'pointerup') plant(...scene.back(...at(e))); };
  gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
  gl.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && !down.size) { S.probe = null; tell(); scene.ask(); } });
  // with one finger the page scrolls until the map is zoomed in; two fingers always move the map
  gl.addEventListener('touchmove', e => { if (e.touches.length > 1 || S.k > S.kfit * 1.06) e.preventDefault(); }, {passive: false});
  let hinted = 0; gl.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) { $('hint').classList.add('on'); clearTimeout(hinted); hinted = setTimeout(() => $('hint').classList.remove('on'), 900); return; } e.preventDefault(); scene.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0035)), ...at(e)); marks(); tell(); }, {passive: false});
  gl.addEventListener('keydown', e => {
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
    if (d) { e.preventDefault(); const p = S.probe ? scene.put(...S.probe) : [S.w / 2, S.h / 2], n = e.shiftKey ? 60 : 16, q = [Math.min(Math.max(p[0] + d[0] * n, 8), S.w - 8), Math.min(Math.max(p[1] + d[1] * n, 8), S.h - 8)]; S.probe = scene.back(...q); $('live').textContent = tell(); scene.draw(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (S.probe) plant(...S.probe); }
    else if (e.key === '+' || e.key === '=') $('zin').click(); else if (e.key === '-') $('zout').click();
    else if (e.key === 'Escape' && S.probe) { S.probe = null; tell(); scene.draw(); }
  });
  window.__page = {scene, page, state, setPlan, setRisk, plant, draw0};
} catch (err) { console.warn(err); scene = null; document.body.classList.add('failed', 'ready'); $('wait').textContent = 'This browser cannot draw the moving map. The picture shows the trees as planted.'; $('see-felled').hidden = true; panel(); }

/* ---------- the findings ---------- */
const NAMES = {'as planted': 'As the city planted them', 'any corner': 'Any free corner, by lot', 'least green first': 'Least green corners first', 'better corners, same localities': 'Better corners, same localities', 'estrato 1 and 2 first': 'Estrato 1 and 2 first', 'most cases': 'Most cases, anywhere'};
const KNOBS = [
  ['risk', 'Who counts as depressed', [['diagnosed', 'Ever diagnosed'], ['at risk', 'At risk in a screening']], ''],
  ['radius_m', 'How far from home green matters', [[100, '100 m'], [300, '300 m'], [500, '500 m']], 'The model uses 300 m.'],
  ['tree_counts', 'What a tree on grass is worth', [['NDVI', 'What a satellite sees'], ['full', 'As much as on pavement']], 'This guess changes the most. Many of the city\'s trees stand on green ground.'],
  ['effect', 'What more green does where there is much already', [['straight', 'As much as elsewhere'], ['bending', 'Less and less']], '']];
$('knobs').innerHTML = KNOBS.map(([k, name, opts, note]) => `<fieldset><legend>${name}</legend><div class="seg">${opts.map(([v, t]) => `<button data-knob="${k}" data-value="${v}">${t}</button>`).join('')}</div>${note ? `<small>${note}</small>` : ''}</fieldset>`).join('');
$('knobs').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.knob, v = b.dataset.value; if (k === 'risk') setRisk(v); else { state.world[k] = k === 'radius_m' ? +v : v; worlds(); } };
const inWords = r => `${r.map === 'diagnosed' ? 'Ever diagnosed' : 'At risk'}, ${r.radius_m} m, tree on grass ${r.tree_counts === 'full' ? 'in full' : 'as seen by satellite'}, ${r.effect === 'straight' ? 'same effect everywhere' : 'less effect where it is green'}`;
function worlds() {
  const d = world(state.risk, state.world);
  document.querySelectorAll('[data-knob]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.knob === 'risk' ? state.risk : state.world[b.dataset.knob]) === b.dataset.value));
  $('t-world').textContent = `Better corners in the same localities would prevent ${one(d.same_localities / d.as_planted)} times as many cases as planted. Of all that could be gained, ${pct(d.corner_share)} comes from better corners and ${pct(1 - d.corner_share)} from moving trees to other localities.`;
  worldChart($('c-world'), d);
  worldsChart($('c-24'), page.worlds, d, r => `<b>${one(r.same_localities / r.as_planted)} times, ${pct(r.corner_share)} from the corner</b>${inWords(r)}`, r => { Object.assign(state.world, {radius_m: r.radius_m, tree_counts: r.tree_counts, effect: r.effect}); if (r.map !== state.risk) setRisk(r.map); else worlds(); });
}
function given() {
  const x = +$('give-in').value / 100, rows = page.view.filter(r => r.map === state.risk), i = Math.max(1, rows.findIndex(r => r.cases_lost >= x)), a = rows[i - 1], b = rows[i], t = Math.min(Math.max((x - a.cases_lost) / (b.cases_lost - a.cases_lost), 0), 1), people = a.people + (b.people - a.people) * t;
  $('give-out').textContent = (x * 100).toFixed(x * 100 % 1 ? 1 : 0) + '%';
  const seen = page.seen.find(r => r.plan === 'as planted').people_who_see_it;
  $('t-view').textContent = x ? `Give up ${$('give-out').textContent} of the cases and each tree is seen by ${num(people)} people from home, ${pct(people / rows[0].people - 1)} more than in the plan with the most cases. The trees of the city are seen by ${num(seen)}.` : `In the plan with the most cases, each tree is seen by ${num(people)} people from home. The trees of the city are seen by ${num(seen)}.`;
  viewChart($('c-view'), rows, x, people);
}
$('give-in').oninput = given;
$('width').innerHTML = page.width.map(w => `<button data-width="${w.sidewalk_at_least_m}">${w.sidewalk_at_least_m} m</button>`).join('');
$('width').onclick = e => { const b = e.target.closest('button'); if (b) { state.width = +b.dataset.width; room(); } };
function room() {
  const w = page.width.find(r => r.sidewalk_at_least_m === state.width);
  document.querySelectorAll('[data-width]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.width === state.width));
  $('t-width').textContent = `If a tree needs ${state.width} m of sidewalk, ${num(w.free_corners)} corners are free, and the best plan prevents ${num(w['best_per_1000_' + state.risk])} cases with every 1,000 trees.`;
  roomChart($('c-room'), page.room);
}
function findings() {
  const best = row('most cases'), poor = row('estrato 1 and 2 first'), planted = row('as planted');
  $('t-poor').textContent = `If the trees go to corners near people in estrato 1 and 2 first, ${pct(poor.share_e12)} of the prevented cases are theirs, against ${pct(planted.share_e12)} as planted. The price is ${pct(1 - poor.cases / best.cases)} of the cases in the best plan.`;
  plansChart($('c-plans'), ['as planted', 'any corner', 'least green first', 'better corners, same localities', 'estrato 1 and 2 first', 'most cases'].map(p => row(p)), Math.max(...page.plans.map(p => p.cases)), NAMES);
  worlds();
  const caps = page.cap.filter(c => c.map === state.risk && ![200, 500].includes(c.cap)).map(c => ({...c, cases: c.per_1000 * N / 1000})), c15 = caps[0], free = caps.at(-1);
  $('t-cap').textContent = `The plan with the most cases reaches ${mil(free.adults_reached)} million adults. With at most 15 trees per square, ${mil(c15.adults_reached)} million adults get a new tree within 300 m. That costs ${pct(1 - c15.share_of_the_best)} of the cases, and it is still ${one(c15.x_planted)} times as many as planted.`;
  capChart($('c-cap'), caps, planted);
  given(); room();
  const led = page.ledger.filter(r => r.years === '2025' && r.map === state.risk), get = w => led.find(r => r.who === w), all = get('whole city'), over = led.filter(r => page.names.includes(r.who) && r.felled && r.new_trees_for_one > 2);
  $('t-lost').textContent = `In 2025 the city planted ${num(all.planted)} trees and felled ${num(all.felled)}. If all were the same size, about ${Math.abs(all.new_trees_for_one - 1) < .1 ? 'one new tree' : one(all.new_trees_for_one) + ' new trees'} would make up for one felled. Two are not enough in ${over.map(r => r.who).join(' and ')}, where few trees were felled.`;
  lostChart($('c-lost'), [{...all, name: 'Whole city'}, ...led.filter(r => page.names.includes(r.who)).map(r => ({...r, name: r.who})).sort((a, b) => (b.felled > 0) - (a.felled > 0) || b.new_trees_for_one - a.new_trees_for_one)]);
}
setRisk('diagnosed'); shown = row('as planted').cases; cancelAnimationFrame(counting); $('n').textContent = num(shown);
