// One 3D view of a street with its controls: walk, change the plants, pick five of them, move a light, look out of a window.
// The page uses it twice: for the twelve streets at the top, and for the places picked on the map.
import { Street, FT } from './sight.js';
import { Stage } from './scene.js';
import { ways, bestPlants } from './plants.js';

const pct = v => Math.round(100 * v) + '%', plural = (n, a, b) => n === 1 ? a : b, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const FLOORS = ['', 'Ground floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor'];
const mean = L => L.reduce((a, b) => a + b, 0) / Math.max(L.length, 1);

export function walk(root, page, { real = false } = {}) {
  const $ = n => root.querySelector(`.s-${n}`), all = q => [...root.querySelectorAll(q)], canvas = $('scene');
  // On a real place the page does not say how few windows see it, or which ones: no map of blind spots.
  const LEAST = real ? 5 : 3, hush_ = n => real && n < LEAST, few = n => n >= LEAST ? String(n) : real ? '&lt;5' : '0–2';
  let stage = null, S = null, mode = 'walk', side = 0, k = 0, view = 'above', eye = -1, lift = 0, picks = new Set(), states = null, walking = 0, totals = null, today = null, busy = 0, kept = [], best = null, wait = 0;
  try { stage = new Stage(canvas); } catch (e) { root.classList.add('still'); $('glass')?.remove(); $('eyes')?.remove(); }

  // ---------------------------------------------------------------- the walk
  const path = () => S.data.path[side];
  function stand(q) {                                  // the place at step q, or the nearest one where a person can stand
    const P = path(), n = P.length - 1, a = Math.max(0, Math.min(n, Math.floor(q))), b = Math.min(n, a + 1), f = q - a;
    if (P[a][3] && (f < 1e-6 || P[b][3])) return [0, 1, 2].map(i => P[a][i] + (P[b][i] - P[a][i]) * Math.min(f, 1));
    for (let d = 0; d <= n; d++) for (const i of [Math.round(q) - d, Math.round(q) + d]) if (P[i]?.[3]) return P[i].slice(0, 3);
    return P[a].slice(0, 3);
  }
  const heading = (P = path(), q = k) => { const a = P[Math.max(0, Math.floor(q) - 2)], b = P[Math.min(P.length - 1, Math.floor(q) + 2)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };

  function put(q, quiet) {                             // moves the person, or the light, and counts again
    k = Math.max(0, Math.min(path().length - 1, q)); const [x, y, z] = stand(k), n = S.look(x, y, z + 1.5, states, mode === 'light'); S.count = n;
    if (stage) { stage.setMe(x, y, z, heading() + (mode === 'light' && side ? Math.PI : 0)); stage.setStates(hush_(n[0]) ? states.map(v => v === 2 ? 0 : v) : states); if (view === 'eyes') stage.look.yaw = stage.look.yaw ?? heading(); }
    if (!quiet) $('pos').value = Math.round(k); sign();
  }
  function go(to, speed = 6) {                         // walks there; speed in steps of 2 m per second
    cancelAnimationFrame(walking); if (calm || !stage) return put(to); let last = 0;
    const step = t => { const dt = last ? Math.min(.05, (t - last) / 1000) : 0; last = t; const d = to - k, m = speed * dt; put(Math.abs(d) <= m ? to : k + Math.sign(d) * m); if (Math.abs(to - k) > 1e-3) walking = requestAnimationFrame(step); }; walking = requestAnimationFrame(step);
  }
  function near(x, y, speed = 14) {                    // walks to the step closest to a point
    let far = 1e9, q = 0; path().forEach(([a, b], i) => { const d = Math.hypot(a - x, b - y); if (d < far) { far = d; q = i; } }); speed ? go(q, speed) : put(q);
  }

  // ---------------------------------------------------------------- nature in the windows of this street, for every height of the leaves
  function keep(i) {                                   // share that stays; counted here for places from the map, when it is first wanted
    if (S.data.nature) return S.data.nature.reduce((v, r) => v + r[i], 0) / S.data.nature.reduce((v, r) => v + r[0], 0);
    if (kept[i] === undefined && !wait) wait = setTimeout(() => { wait = 0; const here = S, now = S.now, some = S.near.filter((_, j) => j % Math.ceil(S.near.length / 160) === 0), view_ = s => mean(some.map(w => here.view(w, s))); kept[0] ??= view_(S.now0); if (i === lift && mode === 'all') kept[i] = view_(now) / Math.max(kept[0], 1e-6); if (S === here) sign(); }, 40);
    return kept[i];
  }

  // ---------------------------------------------------------------- the sign over the street
  let hush = 0;
  function sign() {
    const [see, hid, was] = S.count, b = $('big'), how = hush_(see) ? '<span>On a real street this page does not say how few, or which ones.</span>' : null; $('hint').textContent = !stage ? '' : how ? 'Walk a few steps, or drag to turn.' : 'Click any lit window to look out of it. Drag to turn.'; const say = (n, t, s) => { b.innerHTML = `<strong>${n}</strong><span>${t}</span>`; $('small').innerHTML = s; clearTimeout(hush); hush = setTimeout(() => $('told').textContent = `${b.innerText.replace(/\s+/g, ' ')}. ${$('small').innerText}`, 900); };
    if (view === 'window') {
      const v = S.view(eye), a = S.win, where = `${FLOORS[a.floor[eye]] ?? a.floor[eye] + 'th floor'}${a.home[eye] ? ' of a home' : ''}.`;
      return say(pct(v), 'of this window’s view is nature', `${states[eye] === 2 && !how ? '<i class="y"></i>' : states[eye] === 1 ? '<i></i>' : ''}<span>${where} ${states[eye] === 2 && how ? 'Fewer than five windows can see this spot, so the page does not say if this is one of them.' : states[eye] === 2 ? (mode === 'light' ? 'It can see the light.' : 'It can see you.') : states[eye] === 1 ? `Only leaves hide ${mode === 'light' ? 'the light' : 'you'} from it.` : 'Something solid is in the way, or you are too far to the side.'}${S.now !== S.now0 ? ` It was ${pct(S.view(eye, S.now0))} before the change.` : ''}</span>`);
    }
    if (mode === 'five') {
      const p = picks.size, back = totals ? (totals.now - totals.today) / Math.max(totals.all - totals.today, 1) : 0;
      return say(pct(back), 'of the hidden windows are back', p ? `<span>Counted over the whole walk. ${totals?.nature === undefined ? 'Counting the nature …' : `The windows lose ${Math.max(0, 100 * (1 - totals.nature)).toFixed(1)}% of their nature.`}</span>` : '<i></i><span>Green lines: only leaves hide you from these windows.</span>');
    }
    if (mode === 'light') return say(few(see), `home ${plural(how ? 2 : see, 'window', 'windows')} can see this light`, how ?? `<i></i><span>Leaves hide it from ${hid} more.</span>`);
    if (mode === 'all' && lift) { const n = keep(lift); return say(few(see), `${plural(how ? 2 : see, 'window', 'windows')} can see you`, how ?? `<span>${hush_(was) ? 'More than today.' : `${see - was} more than today.`} The windows of this street keep ${n === undefined ? '…' : pct(n)} of their nature.</span>`); }
    say(few(see), `${plural(how ? 2 : see, 'window', 'windows')} can see you`, how ?? `<i></i><span>Leaves hide you from ${hid} more.</span>`);
  }

  // ---------------------------------------------------------------- picking plants
  function whole() {                                   // counts over the whole walk
    const o = new Uint8Array(S.win.n), per = []; let now = 0, was = 0, any = 0;
    for (const [x, y, z] of S.data.spots) { const [a, b, c] = S.look(x, y, z, o); now += a; was += c; any += a + b; per.push([x, y, z - 1.5, a - c]); }
    totals = { now, today: was, all: any, per };
  }
  const five = () => best ??= S.data.best ?? bestPlants(ways(S, S.data.spots), page.see).picks;
  function recount() {
    S.change(0, picks); whole(); if (stage) { stage.setLift(); stage.choose(picks); stage.setMarks(totals.per.map(([x, y, z, g]) => [x, y, z, Math.min(1, g / 12)])); }
    put(k, true); clearTimeout(busy); if (picks.size) busy = setTimeout(() => { const count = () => mean(S.near.map(w => S.view(w))); if (today === null) { S.change(0, new Set()); today = count(); S.change(0, picks); } if (totals) { totals.nature = count() / today; sign(); } }, 60);
    const n = picks.size, T = S.data.trees.length, t = [...picks].filter(i => i <= T).length, top = n > 0 && best && n === best.length && best.every(i => picks.has(i)), list = [t && `${t} ${plural(t, 'tree', 'trees')}`, n - t && `${n - t} ${plural(n - t, 'hedge', 'hedges')}`].filter(Boolean).join(' and ');
    $('picked').textContent = !n ? 'Click a tree to raise its leaves, a hedge to cut it to 3 feet.' : top ? `The best five a computer found here: ${list}.` : n < 5 ? `${list} picked, ${5 - n} to go. Click a plant again to put it back.` : `Your five: ${list}. Click one to put it back, or compare with the best five.`;
  }
  function toggle(id) { if (picks.has(id)) picks.delete(id); else if (picks.size < 5) picks.add(id); else return void ($('picked').textContent = 'That is five already. Click one of yours to put it back.'); recount(); }
  function helper() {                                  // the plant whose change opens the most lines at this spot
    const [x, y, z] = stand(k), a = S.win, shut = S.near.filter(w => states[w] === 1), T = new Map();
    for (const w of shut) { const n = Math.ceil(Math.hypot(x - a.x[w], y - a.y[w]) * 2); for (let i = 1; i < n; i++) { const f = i / n, id = S.tree[Math.floor((S.half - a.y[w] - (y - a.y[w]) * f) / 2) * S.n + Math.floor((a.x[w] + (x - a.x[w]) * f + S.half) / 2)]; if (id && !picks.has(id)) T.set(id, 0); } }
    let top = 0, most = 0; for (const id of T.keys()) { S.change(0, new Set([...picks, id])); const c = shut.filter(w => S.line(w, x, y, z + 1.5) === 2).length; if (c > most) { most = c; top = id; } } S.change(0, picks); return top;
  }
  function lookouts() {                                // windows with a good view of this spot, the best first
    const [x, y] = stand(k), a = S.win, L = S.near.filter(w => states[w]).map(w => { const dx = x - a.x[w], dy = y - a.y[w], d = Math.hypot(dx, dy), c = (dx * a.nx[w] + dy * a.ny[w]) / d; return [w, (states[w] === 2 ? 3 : 0) + c + (a.floor[w] > 1 ? .6 : 0) - Math.abs(d - 26) / 40]; });
    return L.sort((p, q) => q[1] - p[1]).map(p => p[0]);
  }

  // ---------------------------------------------------------------- modes and views
  function setMode(m) {
    mode = m; all('.s-modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m)); all('.s-tools [data-for]').forEach(e => e.hidden = e.dataset.for !== m); $('along').querySelector('span').textContent = m === 'light' ? 'Move the light along the street' : 'Walk along the street';
    S.change(m === 'all' ? page.arms[lift] * FT : 0, m === 'five' ? picks : new Set());
    if (stage) { stage.hidden = m === 'five'; stage.night(m === 'light'); stage.setLift(); stage.choose([]); stage.setMarks([]); stage.zoom = m === 'five' ? 1.12 : 1; }
    totals = null; if (m === 'five') { setView('above'); recount(); } else put(k, true);
  }
  function setView(v, w = -1) {
    view = v; eye = w; root.classList.toggle('inside', v === 'window'); $('back').hidden = v !== 'window'; if (stage) { $('eyes').hidden = v === 'window'; $('glass').textContent = v === 'window' ? 'Another window' : 'Look out of a window'; $('eyes').setAttribute('aria-pressed', v === 'eyes'); $('eyes').textContent = v === 'eyes' ? 'See it from above' : 'See it with my eyes'; }
    stage?.setView(v, w); if (S) sign();
  }
  function show(D, { start, label, turn = .55, as = mode } = {}) {   // puts a street on the stage
    mode = as;     cancelAnimationFrame(walking); clearTimeout(busy); clearTimeout(wait); wait = 0; S = new Street(D, page); if (!S.near) S.findNear(); S.count = [0, 0, 0]; states = new Uint8Array(S.win.n); picks = new Set(); totals = null; today = null; kept = []; best = null; side = D.path[0].some(p => p[3]) ? 0 : 1; const n = path().length; $('pos').max = n - 1; k = Math.min(n - 1, start ?? Math.round(n * .45)); $('pos').value = k; $('cross').hidden = !D.path.every(P => P.some(p => p[3]));
    if (stage) { const P = path(), a = P[0], b = P[n - 1]; stage.yaw = Math.atan2(b[1] - a[1], b[0] - a[0]) + turn; stage.setStreet(S); }
    setView('above'); setMode(mode); if (label) canvas.setAttribute('aria-label', label);
  }

  // ---------------------------------------------------------------- hands
  $('pos').addEventListener('input', e => { cancelAnimationFrame(walking); put(+e.target.value, true); });
  $('cross').onclick = () => { const [x, y] = stand(k); side = 1 - side; near(x, y, 0); };
  if (stage) $('eyes').onclick = () => setView(view === 'eyes' ? 'above' : 'eyes');
  $('back').onclick = () => setView('above');
  if (stage) $('glass').onclick = () => { if (hush_(S.count[0]) && mode !== 'five') return void ($('small').innerHTML = '<span>Too few windows here. Walk a few steps, or raise the leaves.</span>'); const L = lookouts(), i = L.indexOf(eye); if (L.length) setView('window', L[(i + 1) % L.length]); else $('small').innerHTML = '<span>Walk a few steps first.</span>'; };
  $('best').onclick = () => { const b = five(); if (!b.length) return void ($('picked').textContent = 'No plant hides you on this walk.'); picks = new Set(b); recount(); };
  $('clear').onclick = () => { picks = new Set(); recount(); };
  $('help').onclick = () => { if (picks.size >= 5) return void ($('picked').textContent = 'That is five already. Click one of yours to put it back.'); const id = helper(); if (id) toggle(id); else $('picked').textContent = 'No single plant opens a line here. Walk a few steps and try again.'; };
  all('.s-modes button').forEach(b => b.onclick = () => { cancelAnimationFrame(walking); setMode(b.dataset.mode); });
  all('.s-lift input').forEach(b => b.onchange = () => { lift = +b.value; S.change(page.arms[lift] * FT, new Set()); stage?.setLift(); put(k, true); });
  addEventListener('keydown', e => {
    const r = canvas.getBoundingClientRect(), middle = (r.top + r.bottom) / 2; if (!S || !r.height || middle < 0 || middle > innerHeight) return; if (e.key === 'Escape' && view !== 'above') return setView('above');
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); cancelAnimationFrame(walking); put(Math.round(k) + d);
  });
  let down = null, moved = 0, at = 0;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; moved = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* fine without */ } });
  canvas.addEventListener('pointermove', e => {
    if (!stage || !S) return; if (!down) return void (at ||= requestAnimationFrame(() => { at = 0; const p = stage.pick(e.clientX, e.clientY); canvas.classList.toggle('on', mode === 'five' ? !!p.plant : p.window >= 0); }));
    const dx = e.clientX - down[0], dy = e.clientY - down[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) stage.drag(dx, e.pointerType === 'mouse' ? dy : 0); down = [e.clientX, e.clientY];
  });
  canvas.addEventListener('pointercancel', () => down = null);
  canvas.addEventListener('pointerup', e => {
    const click = down && moved <= 6; down = null; if (!click || !stage || !S) return; const p = stage.pick(e.clientX, e.clientY);
    if (mode === 'five' && view === 'above') { if (p.plant) return toggle(p.plant); if (p.ground) near(...p.ground); return; }
    if (p.window >= 0 && !(hush_(S.count[0]) && states[p.window] !== 1)) return setView('window', p.window); if (view === 'above' && p.ground) near(...p.ground);
  });
  lift = +(all('.s-lift input').find(b => b.checked)?.value ?? 0);
  return { show, put, go, setMode, setView, toggle, $, get S() { return S; }, get stage() { return stage; }, get state() { return { mode, view, k, side, count: S?.count, picks: [...picks], totals }; } };
}
