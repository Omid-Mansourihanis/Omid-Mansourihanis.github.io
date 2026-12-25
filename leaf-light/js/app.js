/* Leaf light: the calendar, the front of the building and the charts. The room itself is drawn by room.js. */
'use strict';
{
const $ = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString('en-US');
const SIDE = ['north', 'east', 'south', 'west'], LAT = 37.45, LON = -122.17, RAD = Math.PI/180;
/* middle of every bin of the count: meters of foliage, and distance to it */
const LMID = [1, 2, 3, 4, 5, 6, 7.5, 9.5, 14], DMID = [2.5, 4.5, 7, 10.5, 15.5, 23, 34, 60], T0 = 300, T1 = 1260, STEP = 20;
const INK = '#251d47', SOFT = '#554d78', LINE = '#c3bddd', CHAIR = '#c4492f', GREENS = ['#86c98a', '#6dba76', '#55aa65', '#45995a', '#398b50', '#2f7d46', '#297140', '#226338'];
const S = {b: null, f: 1, day: 0, min: 960, play: false, digital: false};
let B = new Map(), ROOMS = new Map(), SUN = [], DAYS = [], POS = [], room = null, hasGL = false, calBase = null, cells = [], ranked = [];

/* ---- the sun (the formulas of the notebook) ---- */
const doy = md => { const [m, d] = md.split('-').map(Number); return Math.round((Date.UTC(2025, m-1, d) - Date.UTC(2025, 0, 1))/864e5) + 1; };
function sun(md, min){ let n = doy(md), m = min + (md >= '03-09' && md < '11-02' ? 420 : 480); if (m >= 1440){ m -= 1440; n++; }
  const g = 2*Math.PI/365*(n + m/1440 - 1), e = 229.18*(.000075 + .001868*Math.cos(g) - .032077*Math.sin(g) - .014615*Math.cos(2*g) - .040849*Math.sin(2*g));
  const d = .006918 - .399912*Math.cos(g) + .070257*Math.sin(g) - .006758*Math.cos(2*g) + .000907*Math.sin(2*g) - .002697*Math.cos(3*g) + .00148*Math.sin(3*g);
  const h = ((((m + e + 4*LON)%1440) + 1440)%1440/4 - 180)*RAD, a = LAT*RAD, el = Math.asin(Math.sin(a)*Math.sin(d) + Math.cos(a)*Math.cos(d)*Math.cos(h));
  return {el: el/RAD, az: (Math.atan2(Math.sin(h), Math.cos(h)*Math.sin(a) - Math.tan(d)*Math.cos(a))/RAD + 540)%360 }; }
const clock = m => { const r = Math.round(m/5)*5, h = Math.floor(r/60); return `${(h+11)%12+1}:${String(r%60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const dayName = md => new Date(2025, md.slice(0, 2)-1, md.slice(3)).toLocaleDateString('en-US', {month: 'long', day: 'numeric'});

/* ---- what the sun meets at one moment ---- */
function meets(ch){ const c = ch.charCodeAt(0); if (c === 32) return {k: 'behind'}; if (c === 33) return {k: 'direct'}; if (c === 35) return {k: 'solid'};
  const L = (c-36) >> 3, D = (c-36) & 7; return {k: L > 7 ? 'dense' : D > 6 ? 'far' : 'leaf', L, D}; }
const at = (day, min) => { const c = Math.round((min - T0)/STEP); return POS[day] && POS[day][c] !== undefined ? POS[day][c] : -1; };

function update(jump){
  if (!room) return; const md = DAYS[S.day], s = sun(md, S.min), i = at(S.day, S.min), m = s.el < 5 || i < 0 ? {k: s.el < 0 ? 'night' : 'low'} : meets(room.l[i]);
  const h = (s.az - room.az)*RAD, e = Math.max(s.el, .1)*RAD, on = ['direct', 'leaf', 'dense', 'far'].includes(m.k), foliage = on && m.k !== 'direct', wind = i >= 0 ? SUN[i][5] : 3.5;
  const digital = S.digital && m.k !== 'leaf' && m.k !== 'night';
  if (hasGL) Room[jump ? 'jump' : 'set']({sun: [Math.sin(h)*Math.cos(e), Math.cos(h)*Math.cos(e), Math.sin(e)], sunOn: on ? 1 : 0, leafMix: foliage ? 1 : 0, ...(foliage ? {leaf: LMID[m.L], dist: DMID[m.D]} : {}), wind: wind/4, day: Math.max(.0, Math.min(1, (s.el + 5)/24))**.7, digital: digital ? 1 : 0});
  const out = i >= 0 ? ` The sun is out ${Math.round(SUN[i][4]*100)}% of the time at this hour.` : '';
  const T = {leaf: ['leaf light', () => `Through about ${Math.round(LMID[m.L])} m of leaves, ${Math.round(DMID[m.D])} m from the window.${out}`], direct: ['direct sun', () => `No tree in the way.${out}`],
    dense: ['the shade of a tree', () => 'Behind more than 10 m of leaves almost no sun gets through.'], far: ['sun through a distant tree', () => 'More than 40 m away: too blurred for a leaf pattern.'],
    solid: ['no sun', () => 'A building or another solid thing stands in the way.'], behind: ['no sun on this side', () => 'The sun is on another side of the building.'],
    low: ['a very low sun', () => 'Below 5 degrees the sun is not counted.'], night: ['night', () => 'The sun is down.']}[m.k];
  const w = i >= 0 ? ` It sways with the average wind at this hour, ${Math.round(wind*2.237)} mph.` : '';
  $('now').firstElementChild.textContent = `${dayName(md)}, ${clock(S.min)}: ${T[0]}`;
  $('now').lastElementChild.textContent = S.digital ? (digital ? `The digital shadow fills in.${w}` : m.k === 'leaf' ? 'Real leaves now: the digital shadow rests.' : T[1]()) : T[1]();
  drawCal(); }

/* ---- calendar: one row per day, one column per 20 minutes ---- */
const fit = (c, w, h) => { const r = Math.min(devicePixelRatio || 1, 2.5); c.width = Math.round(w*r); c.height = Math.round(h*r); const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return g; };
const calBox = () => { const c = $('c-cal'); return {w: c.clientWidth, h: c.clientHeight, l: 36, r: 4, t: 2, b: 21}; };
const font = (w, s) => `${w} ${s}px "Alegreya Sans", "Gill Sans", sans-serif`;
function calendar(){
  const q = calBox(), N = (T1-T0)/STEP; if (!room || !q.w) return; calBase = document.createElement('canvas'); const g = fit(calBase, q.w, q.h), cw = (q.w-q.l-q.r)/N, rh = (q.h-q.t-q.b)/DAYS.length;
  DAYS.forEach((d, y) => { for (let c = 0; c < N; c++){ const i = POS[y][c]; if (i === undefined) continue; const m = meets(room.l[i]);
    g.fillStyle = m.k === 'leaf' ? GREENS[m.L] : {direct: '#ffdf6e', dense: '#5b5880', far: '#5b5880', solid: '#bdb6d8', behind: '#efecf8'}[m.k]; g.fillRect(q.l + (c-.5)*cw, q.t + y*rh, cw + .4, rh + .4); } });
  g.fillStyle = SOFT; g.font = font(500, 14); g.textBaseline = 'middle'; g.textAlign = 'left';
  for (const m of ['01', '03', '05', '07', '09', '11']){ const a = DAYS.findIndex(d => d.startsWith(m)), n = DAYS.filter(d => d.startsWith(m)).length; g.fillText(new Date(2025, m-1, 15).toLocaleDateString('en-US', {month: 'short'}), 0, q.t + (a + n/2)*rh); }
  g.textBaseline = 'alphabetic'; g.textAlign = 'center'; for (const [h, t] of [[6, '6 am'], [9, '9 am'], [12, 'noon'], [15, '3 pm'], [18, '6 pm']]) g.fillText(t, q.l + (h*60-T0)/STEP*cw, q.h - 5);
  drawCal(); }
function drawCal(){ if (!calBase) return; const c = $('c-cal'), q = calBox(), g = fit(c, q.w, q.h), x = q.l + (S.min-T0)/(T1-T0)*(q.w-q.l-q.r), y = q.t + (S.day+.5)*(q.h-q.t-q.b)/DAYS.length;
  g.drawImage(calBase, 0, 0, q.w, q.h); g.strokeStyle = 'rgba(37,29,71,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(q.l, y); g.lineTo(q.w-q.r, y); g.stroke();
  g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = CHAIR; g.stroke(); g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fillStyle = CHAIR; g.fill(); }
function calMove(e){ const r = $('c-cal').getBoundingClientRect(), q = calBox(); stop(); S.min = Math.max(T0, Math.min(T1, T0 + (e.clientX-r.left-q.l)/(q.w-q.l-q.r)*(T1-T0))); S.day = Math.max(0, Math.min(DAYS.length-1, Math.floor((e.clientY-r.top-q.t)/(q.h-q.t-q.b)*DAYS.length))); update(); }

/* ---- front of the building: every window, side by side, floor above floor ---- */
const RAMP = [[0, [233,229,245]], [50, [205,228,203]], [150, [150,205,152]], [300, [98,173,107]], [600, [47,125,70]], [1200, [20,74,40]]];
const tone = h => { let i = 0; while (i < RAMP.length-2 && h > RAMP[i+1][0]) i++; const [a, u] = RAMP[i], [b, v] = RAMP[i+1], f = Math.min(1, (h-a)/(b-a)); return `rgb(${u.map((x, k) => Math.round(x + (v[k]-x)*f))})`; };
function front(){
  const b = S.b, c = $('c-front'); if (!b) return; const w = c.clientWidth, F = b.fl, rh = innerWidth < 900 ? (F <= 3 ? 40 : F <= 5 ? 34 : 28) : F <= 3 ? 30 : F <= 5 ? 24 : 18, h = F*rh, n = b.n.reduce((a, x) => a+x, 0), used = b.n.filter(Boolean).length, gap = 8, cw = (w - gap*(used-1))/n;
  c.style.height = h + 'px'; $('floors').style.height = h + 'px'; const g = fit(c, w, h); cells = []; let x = 0, k = 0; const names = [];
  b.n.forEach((m, s) => { if (!m) return; names.push([SIDE[s], x, m*cw]); for (let j = 0; j < m; j++, k++) for (let f = 1; f <= F; f++){ const y = (F-f)*rh, v = b.h[f-1][k]; g.fillStyle = tone(v); g.fillRect(x + j*cw + (cw > 4 ? .6 : 0), y + 2, cw - (cw > 4 ? 1.2 : -.3), rh - 4); cells.push({x: x + j*cw, y, w: cw, h: rh, f, s, v, t: b.t[f-1] === k}); } x += m*cw + gap; });
  for (const q of cells) if (q.t){ const W = Math.max(q.w, 9), X = Math.min(w-W-1, Math.max(1, q.x + q.w/2 - W/2)), on = q.f === S.f; g.lineWidth = on ? 3.5 : 2; g.strokeStyle = on ? CHAIR : INK; g.strokeRect(X, q.y + 3, W, q.h - 6); }
  $('sides').replaceChildren(...names.map(([t, a, m]) => { const e = document.createElement('span'); e.textContent = m > 38 ? t : m > 11 ? t[0].toUpperCase() : ''; e.style.left = a + 'px'; return e; })); }
function floors(){ const F = S.b.fl; $('floors').replaceChildren(...Array.from({length: F}, (_, i) => F-i).map(f => { const l = document.createElement('label'), r = document.createElement('input'); r.type = 'radio'; r.name = 'floor'; r.id = 'floor-' + f; r.value = f; r.checked = f === S.f; r.disabled = !ROOMS.has(`${S.b.id}-${f}`); r.addEventListener('change', () => enter(S.b.id, f)); l.append(r, `Floor ${f}`); return l; })); }

/* ---- going into a room ---- */
/* share of the window's light that lands on a part of the room the picture shows, and how large the patch is */
function shows(el, a){ const e = el*RAD, h = a*RAD, x = Math.sin(h)*Math.cos(e), y = Math.cos(h)*Math.cos(e), z = Math.sin(e); if (y < .12) return 0; let n = 0;
  for (const wx of [-1.7, -1.15, -.6, -.05, .5]) for (const wz of [.7, 1.4, 2.1]){ const t = Math.min(wz/z, (x > 0 ? wx+2.35 : 2.35-wx)/Math.max(Math.abs(x), 1e-6)), X = wx - x*t, D = 4.9 - y*t, Z = wz - z*t; if (D > .8 && Math.abs(X-.1) < .7*D && (1.56-Z)/(1.17*D) < .6) n += Z < .01 ? 1 : .3; }
  return n/15*(.35 + .65*Math.min(1, y/z)); }
function best(){ let top = 0, at = null; SUN.forEach(([, , el, az, sh], i) => { const m = meets(room.l[i]); if (m.k !== 'leaf') return;
  const v = [.7, 1, 1, .9, .7, .5, .35, .2][m.L]*[.8, 1, 1, .9, .7, .45, .25][m.D]*(.5 + .5*sh)*(.02 + shows(el, ((az - room.az + 540)%360) - 180)); if (v > top){ top = v; at = i; } }); return at; }
function enter(id, f, keep){
  const b = B.get(id); if (!b) return false; const fresh = S.b !== b; S.b = b; const has = k => ROOMS.has(`${id}-${k}`); if (!has(f)) f = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(has) || 1; S.f = f; room = ROOMS.get(`${id}-${f}`); $('n').value = id;
  if (fresh) floors(); else $('floors').querySelectorAll('input').forEach(r => r.checked = +r.value === f);
  $('about').textContent = `${b.g === 't' ? 'Subsidized or senior housing' : 'Comparison building'}, ${b.c}, ${b.fl} floor${b.fl > 1 ? 's' : ''}`;
  let s = 0; for (let k = b.t[f-1]; k >= b.n[s]; s++) k -= b.n[s]; $('h').textContent = fmt(room.h); $('hw').lastElementChild.textContent = `Floor ${f}, ${SIDE[s]}. Median of all windows: 140`;
  if (hasGL) Room.setView(room.v); if (!keep){ const i = best(); if (i !== null){ S.day = DAYS.indexOf(SUN[i][0]); S.min = SUN[i][1]; } }
  front(); calendar(); update(fresh); try { history.replaceState(null, '', `#b${id}-${f}`); } catch (e) { /* the frame may refuse */ } return true; }
const fromHash = () => { const m = /^#b(\d+)-(\d+)$/.exec(location.hash); return m ? enter(+m[1], +m[2]) : false; };

/* ---- playing a day ---- */
let raf = 0, lastT = 0;
function stop(){ S.play = false; cancelAnimationFrame(raf); $('play').textContent = 'Play the day'; }
function play(){ if (S.play) return stop(); const d = DAYS[S.day]; let a = T0, z = T1; while (sun(d, a).el < 1) a += 5; while (sun(d, z).el < 1) z -= 5; if (S.min >= z-10 || S.min < a) S.min = a; S.play = true; $('play').textContent = 'Pause'; lastT = performance.now();
  const go = t => { if (!S.play) return; S.min += Math.min(100, t-lastT)/1000*52; lastT = t; if (S.min >= z){ S.min = z; update(); return stop(); } update(); raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); }
function next(){ stop(); const here = [S.day, S.min + 10]; let first = null, hit = null; for (let i = 0; i < SUN.length; i++){ if (meets(room.l[i]).k !== 'leaf') continue; const d = DAYS.indexOf(SUN[i][0]), t = SUN[i][1]; if (first === null) first = [d, t]; if (d > here[0] || (d === here[0] && t >= here[1])){ hit = [d, t]; break; } }
  const g = hit || first; if (!g){ $('now').firstElementChild.textContent = 'No leaf light at this window, all year'; $('now').lastElementChild.textContent = 'Turn on the digital shadow, or try another floor.'; return; } [S.day, S.min] = g; update(); }

/* ---- 700 buildings: one column each, from the window with the least to the window with the most ---- */
const plot = () => { const c = $('c-all'), w = c.clientWidth, h = c.clientHeight, l = w < 600 ? 50 : 92; return {c, w, h, l, t: 34, b: 6, dx: (w-l)/ranked.length}; };
function all(mark){ const {c, w, h, l, t, b, dx} = plot(); if (!w || !ranked.length) return; const g = fit(c, w, h), r = c.width/w, max = ranked.at(-1).hi, y = v => h-b - Math.sqrt(v/max)*(h-t-b), X = i => Math.round((l + i*dx)*r)/r;
  g.fillStyle = '#b5dab9'; ranked.forEach((q, i) => g.fillRect(X(i), y(q.hi), Math.max(1/r, X(i+1) - X(i)), y(q.lo) - y(q.hi)));
  g.font = font(500, w < 600 ? 14 : 16); g.textBaseline = 'middle'; g.textAlign = 'right';
  for (const v of [0, 50, 300, 1000, 2000]){ if (v > max) continue; const key = v === 50 || v === 300; g.fillStyle = key ? INK : 'rgba(85,77,120,.35)'; g.fillRect(l, Math.round(y(v)*r)/r, w-l, key ? 1.5 : 1); g.fillStyle = key ? INK : SOFT; g.fillText(w < 600 ? `${fmt(v)} h` : `${fmt(v)} hours`, l-8, Math.min(h-9, y(v))); }
  const d = w < 600 ? .9 : 1.5; g.fillStyle = INK; ranked.forEach((q, i) => { g.beginPath(); g.arc(l + (i+.5)*dx, y(q.md), d, 0, 7); g.fill(); });
  const i = mark ?? ranked.findIndex(q => S.b && q.id === S.b.id); if (i < 0) return; const q = ranked[i], x = l + (i+.5)*dx; g.fillStyle = CHAIR; g.fillRect(x-2, y(q.hi), 4, y(q.lo) - y(q.hi)); g.beginPath(); g.arc(x, y(q.md), 5.5, 0, 7); g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
  const s = `Building ${q.id}: ${fmt(q.lo)} to ${fmt(q.hi)} hours, median ${fmt(q.md)}`; g.font = font(700, w < 600 ? 16 : 18); g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = CHAIR; const m = g.measureText(s).width; g.fillText(s, Math.max(0, Math.min(w-m, x-m/2)), 4); }
const allAt = e => { const {c, l, dx} = plot(); return Math.max(0, Math.min(ranked.length-1, Math.floor((e.clientX - c.getBoundingClientRect().left - l)/dx))); };

/* ---- start ---- */
const tip = (e, t) => { const q = $('tip'); q.classList.toggle('on', !!t); if (!t) return; q.textContent = t; q.style.transform = `translate(${Math.min(innerWidth - q.offsetWidth - 8, Math.max(8, e.clientX - q.offsetWidth/2))}px,${e.clientY - q.offsetHeight - 14}px)`; };
async function get(name, size, bar){ const r = await fetch('data/' + name); if (!r.ok) throw new Error(`${name}: ${r.status}`); if (!r.body || !bar) return r.json(); const rd = r.body.getReader(), dec = new TextDecoder(); let n = 0, s = ''; for (;;){ const {done, value} = await rd.read(); if (done) break; n += value.length; s += dec.decode(value, {stream: true}); bar(Math.min(1, n/size)); } return JSON.parse(s + dec.decode()); }
async function start(){
  hasGL = Room.init($('c-room')); if (!hasGL){ const p = document.createElement('p'); p.id = 'nogl'; p.textContent = 'This browser cannot draw the room (it has no WebGL 2). The calendar and the numbers still work.'; $('room').append(p); $('digital').hidden = true; }
  const bar = $('load').firstElementChild, [bl, sn, rm] = await Promise.all([get('buildings.json'), get('sun.json'), get('rooms.json', 3704385, v => bar.style.width = v*100 + '%')]);
  SUN = sn; DAYS = [...new Set(sn.map(s => s[0]))]; POS = DAYS.map(() => []); sn.forEach((s, i) => POS[DAYS.indexOf(s[0])][Math.round((s[1]-T0)/STEP)] = i); rm.forEach(r => ROOMS.set(r.k, r)); bl.forEach(b => { b.fl = b.h.length; B.set(b.id, b); });
  ranked = bl.map(b => { const v = b.h.flat().sort((x, y) => x-y); return {id: b.id, lo: v[0], hi: v.at(-1), md: v[v.length >> 1]}; }).sort((a, b) => a.hi-b.hi); $('load').remove();
  if (!fromHash()) enter(541, 1); all();
  $('n').addEventListener('change', e => { stop(); const v = Math.round(+e.target.value); if (!enter(v, 1)) e.target.value = S.b.id; else all(); }); $('n').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('other').addEventListener('click', () => { stop(); const p = bl.filter(b => b.fl > 1 && b !== S.b); enter(p[Math.floor(Math.random()*p.length)].id, 1); all(); });
  $('play').addEventListener('click', play); $('next').addEventListener('click', next); $('digital').addEventListener('click', e => { S.digital = !S.digital; e.currentTarget.setAttribute('aria-pressed', S.digital); update(); });
  $('give').addEventListener('click', () => { const p = rm.filter(r => r.h < 50 && B.get(+r.k.split('-')[0]).g === 't'), [b, f] = p[Math.floor(Math.random()*p.length)].k.split('-').map(Number); stop(); enter(b, f, true);
    S.digital = true; $('digital').setAttribute('aria-pressed', true); [S.day, S.min] = [DAYS.indexOf('04-15'), 900]; while (meets(room.l[at(S.day, S.min)]).k === 'leaf' && S.min > 660) S.min -= 20; update(); all(); scrollTo({top: 0}); $('digital').focus({preventScroll: true}); });
  const cal = $('c-cal'); let drag = false; cal.addEventListener('pointerdown', e => { drag = true; cal.setPointerCapture(e.pointerId); calMove(e); }); cal.addEventListener('pointermove', e => { if (drag) calMove(e); }); for (const k of ['pointerup', 'pointercancel']) cal.addEventListener(k, () => drag = false);
  cal.addEventListener('keydown', e => { const k = {ArrowLeft: [0, -20], ArrowRight: [0, 20], ArrowUp: [-1, 0], ArrowDown: [1, 0]}[e.key]; if (!k) return; e.preventDefault(); stop(); $('now').setAttribute('aria-live', 'polite'); S.day = Math.max(0, Math.min(DAYS.length-1, S.day+k[0])); S.min = Math.max(T0, Math.min(T1, Math.round(S.min/20)*20 + k[1])); update(); }); cal.addEventListener('blur', () => $('now').setAttribute('aria-live', 'off'));
  const fr = $('c-front'), hit = e => { const r = fr.getBoundingClientRect(), x = e.clientX-r.left, y = e.clientY-r.top; return cells.find(c => x >= c.x && x < c.x+c.w && y >= c.y && y < c.y+c.h); };
  fr.addEventListener('pointermove', e => { const c = hit(e); tip(e, c && `Floor ${c.f}, ${SIDE[c.s]} side: ${fmt(c.v)} hours a year`); }); fr.addEventListener('pointerleave', e => tip(e)); fr.addEventListener('click', e => { const c = hit(e); if (c){ stop(); enter(S.b.id, c.f); } });
  const ca = $('c-all'); ca.addEventListener('pointermove', e => all(allAt(e))); ca.addEventListener('pointerleave', () => all()); ca.addEventListener('click', e => { stop(); enter(ranked[allAt(e)].id, 1); all(); scrollTo({top: 0}); }); addEventListener('hashchange', fromHash);
  let w = 0; const ro = new ResizeObserver(() => { const n = innerWidth*1e4 + $('c-cal').clientHeight; if (n === w) return; w = n; front(); calendar(); all(); }); ro.observe($('c-cal')); ro.observe($('c-front')); document.fonts?.ready.then(() => { front(); calendar(); all(); }); }
start().catch(e => { console.error(e); $('now').firstElementChild.textContent = 'The data did not load'; $('now').lastElementChild.textContent = 'Reload the page to try again.'; });
}
