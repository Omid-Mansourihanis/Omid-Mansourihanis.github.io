/* The page: levels for blocks and neighborhoods, the seven small maps, and drawing a line. */
(function () {
'use strict';
const $ = s => document.querySelector(s), C = Core, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const css = getComputedStyle(document.documentElement), hue = k => css.getPropertyValue('--' + k).trim(), LV = [0, 1, 2, 3, 4, 5].map(i => hue('l' + i)), ON = ['#14171a', '#14171a', '#14171a', '#14171a', '#fff', '#fff'];
const PARK = hue('park'), WATER = '#dce3e8', AZ = -.42, TILT = .9, ALL = 7;
// k: column in the data. The questions are the page's own wording; the counts follow the manuscript
const Q = [
  { k: ALL, name: 'Overall', ask: 'All seven qualities together', counts: 'The average of the seven qualities, each with the same weight.' },
  { k: 0, name: 'Permeability', ask: 'How many ways can I walk?', counts: 'Block size and shape, the corners and streets around it, and how much of it is built over.' },
  { k: 1, name: 'Variety', ask: 'Who and what is here?', counts: 'The mix of housing types, incomes, and race and Hispanic origin, and how urban the area is.' },
  { k: 2, name: 'Legibility', ask: 'Can I find my way?', counts: 'Building height, compact blocks, and the distance to the nearest school and hospital.' },
  { k: 3, name: 'Robustness', ask: 'Can it change its use?', counts: 'The mix of building ages and housing types, the number of buildings, and the number of owners and renters.' },
  { k: 5, name: 'Visual appropriateness', ask: 'Can I see what it offers?', counts: 'Compact blocks, buildings of one age, and the size of a typical building.' },
  { k: 4, name: 'Richness', ask: 'What do I see, hear and touch?', counts: 'Building height, coverage, the size and number of buildings, and the mix of housing.' },
  { k: 6, name: 'Personalization', ask: 'Can I make it mine?', counts: 'Many small buildings, the mix of housing, and the share of owners.' }];
let G, E, val = [], rated, cuts = [], areas = [], seats = [], layer = 0, byArea = false, set = null, over = 0, model = true, mode = 'look', hover = -1, lasso = null, fly = null, turn = null, grow = null, frame = 0, run = 0;
const ink = $('#ink'), pen = ink.getContext('2d');

/* ---------- levels ---------- */
function count() { // the scores, five equal groups of blocks, and the averages of the 77 community areas
  const empty = $('#c-empty').checked, novar = $('#c-var').checked, use = [0, 1, 2, 3, 4, 5, 6].filter(k => k !== 1 || !novar), all = val[ALL] = new Float32Array(G.n); rated = new Uint8Array(G.n);
  for (let b = 0; b < G.n; b++) { rated[b] = G.ok[b] && (empty || (G.park[b] < 50 && G.nb[b] > 0 && G.cov[b] > .029)) ? 1 : 0; let s = 0; for (const k of use) s += val[k][b]; all[b] = s / use.length; }
  const on = []; for (let b = 0; b < G.n; b++) if (rated[b]) on.push(b); G.on = on.length;
  cuts = val.map(v => { const s = Float32Array.from(on, b => v[b]).sort(); return [.2, .4, .6, .8].map(p => s[Math.floor(p * s.length)]); });
  areas = val.map(v => { const t = new Float64Array(78), c = new Uint32Array(78); for (const b of on) { t[G.caOf[b]] += v[b]; c[G.caOf[b]]++; } return Array.from(t, (x, i) => x / c[i]); });
}
const five = (k, v) => { let l = 1; for (const c of cuts[k]) if (v >= c) l++; return l; };
const wet = b => !G.ok[b] && Math.floor(G.geoid[b] / 1e10) === 17031, level = (k, b) => !G.ok[b] ? wet(b) ? 7 : 0 : // no score: open water, but for twelve blocks of O'Hare in DuPage County
  rated[b] ? five(k, val[k][b]) : G.park[b] >= 50 ? 6 : 0;
const below = (k, v) => { let c = 0; for (let a = 1; a < 78; a++) if (areas[k][a] < v - 1e-9) c++; return c; }, areaLevel = c => 1 + Math.min(4, Math.floor(c / 77 * 5));
function sum(k, flag) { // one neighborhood in one quality
  let s = 0, n = 0; const mix = [0, 0, 0, 0, 0]; for (let b = 0; b < G.n; b++) if (rated[b] && (!flag || flag[b])) { s += val[k][b]; n++; mix[five(k, val[k][b]) - 1]++; } const mean = s / n, under = below(k, mean); return { mean, n, mix, under, level: areaLevel(under), rank: 77 - under };
}

const the = n => /^(Loop|(Near|Lower) .*Side|East Side)$/.test(n) ? 'the ' + n : n, The = n => the(n).replace(/^t/, 'T');
function seatsOf() { // where each community area's name goes, and its outline when asked
  const t = Array.from({ length: 78 }, () => [0, 0, 0]); for (let b = 0; b < G.n; b++) if (G.ok[b]) { const a = t[G.caOf[b]]; a[0] += G.cx[b] * G.area[b]; a[1] += G.cy[b] * G.area[b]; a[2] += G.area[b]; } seats = t.map(([x, y, a], c) => ({ c, name: G.ca[c], x: x / a, y: y / a, acres: a / 43560, loops: null }));
}
const rimWater = b => { if (!wet(b)) return false; for (let q = G.arcsOf.off[b]; q < G.arcsOf.off[b + 1]; q++) if (G.B[G.arcsOf.it[q]] < 0) return true; return false; }; // open lake inside the city limit
const members = c => Uint8Array.from(G.caOf, (a, b) => a === c && !rimWater(b) ? 1 : 0), outline = flag => C.chain(G, C.border(G, { flag })).map(l => Atlas.flatten(G, l)).filter(p => p.length > 7);
const loopsOf = c => seats[c].loops || (seats[c].loops = outline(members(c)));

/* ---------- choosing an area ---------- */
const slug = n => n.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '');
function official(name) { const c = G.ca.indexOf(name); if (c < 1) return; take({ flag: members(c), name, ca: c }); }
function take(s) { // null: the whole city
  set = s; run++; hover = -1; over = 0; tip(); if (s) { s.loops = outline(s.flag); s.cells = new Set(); for (let b = 0; b < G.n; b++) if (s.flag[b] && G.nb[b]) s.cells.add(Math.floor(G.cx[b] / 8000) + '_' + Math.floor(G.cy[b] / 8000)); s.big = s.cells.size > 24; }
  E.line(s && s.loops); E.dim = s ? .26 : 1; color(); look(); stand(); cards(); panel(); $('#pick').value = s ? s.name || '' : 'Chicago'; const h = s ? s.name ? slug(s.name) : 'my-line' : 'chicago'; if (location.hash.slice(1) !== h) try { history.replaceState(null, '', '#' + h); } catch (e) { /* the frame may not allow it */ }
}
function color() { const k = Q[layer].k, a = byArea ? areas[k].map((v, c) => c ? areaLevel(below(k, v)) : 0) : null; E.levels(b => { const l = level(k, b); return a && l < 6 ? a[G.caOf[b]] : l; }, set && set.flag); E.turn = 0; turn = performance.now(); wake(); }
function look(now) { const flat = !model || !set || set.big || mode === 'draw', loops = set ? set.loops : [E.edge], small = E.W < 620, to = E.fit(loops, flat ? 0 : AZ, flat ? 0 : TILT, set ? [small ? 74 : 84, 40, small ? 90 : 60, 40] : [14, 20, 14, 20]); go(to, now); $('#v-plan').setAttribute('aria-pressed', !model); $('#v-model').setAttribute('aria-pressed', model); $('#views').hidden = !set || set.big; $('#b-city').disabled = !set; }
function go(to, now) { if (calm || now) { Object.assign(E.view, to); fly = null; } else fly = { from: { ...E.view }, to, t: performance.now(), ms: 1100 }; wake(); }
const files = new Map(), file = k => { if (!files.has(k)) files.set(k, fetch(`data/c_${k}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => ({}))); return files.get(k); };
async function stand() { // raise the buildings inside the line
  const me = run; E.grow = 0; E.want = new Set(); if (!set || set.big) { wake(); return; } const need = set.cells;
  await Promise.all([...need].map(async k => { if (E.cells.has(k)) return; const [u, v] = k.split('_').map(Number), g = await file((u >> 1) + '_' + (v >> 1)); if (g[k]) await E.addCell(k, g[k]); }));
  if (me !== run) return; if (E.cells.size > 36) for (const k of [...E.cells.keys()]) if (!need.has(k)) E.dropCell(k); for (const k of need) if (E.cells.get(k)) E.want.add(E.cells.get(k)); grow = performance.now(); wake();
}

/* ---------- drawing ---------- */
let stale = true; // does the map itself need a new picture, or only the names and outlines over it?
function wake(overlay) { if (!overlay) stale = true; if (!frame) frame = requestAnimationFrame(tick); }
function tick() {
  frame = 0; const t = performance.now(); let more = false;
  if (fly) { const p = clamp((t - fly.t) / fly.ms, 0, 1), e = ease(p), V = E.view, a = fly.from, b = fly.to; V.s = Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * e); const w = Math.abs(a.s - b.s) < 1e-6 ? e : (1 / V.s - 1 / a.s) / (1 / b.s - 1 / a.s), m = clamp(Number.isFinite(w) ? w : e, 0, 1); V.x = a.x + (b.x - a.x) * m; V.y = a.y + (b.y - a.y) * m; V.az = a.az + (b.az - a.az) * e; V.tilt = a.tilt + (b.tilt - a.tilt) * e; if (p < 1) more = true; else { Object.assign(V, b); fly = null; } }
  if (turn !== null) { const p = calm ? 1 : clamp((t - turn) / 420, 0, 1); E.turn = ease(p); if (p < 1) more = true; else turn = null; }
  if (grow !== null) { const p = calm ? 1 : clamp((t - grow) / 900, 0, 1); E.grow = ease(p); if (p < 1) more = true; else grow = null; }
  if (stale) E.draw(); stale = false; words(); if (more) wake();
}
function words() { // names, the block under the pointer, and the line while it is being drawn
  const c = pen, r = E.dpr, s = E.view.s; c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, E.W, E.H); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round';
  const used = [[14 + 110, E.H - 72, 230, 130]], put = (t, x, y, font, px, fill) => { c.font = font.replace('$', px); const w = c.measureText(t).width + 10, h = px + 6; if (x < w / 2 || x > E.W - w / 2 || y < 66 || y > E.H - 14 || used.some(u => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - y) < (u[3] + h) / 2)) return; used.push([x, y, w, h]); c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,.92)'; c.strokeText(t, x, y); c.fillStyle = fill; c.fillText(t, x, y); };
  const shape = (loops, a, b) => { c.beginPath(); for (const p of loops) { for (let i = 0; i < p.length; i += 2) { const q = E.toScreen(p[i], p[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); } c.closePath(); } c.lineWidth = a; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = b; c.strokeStyle = hue('ink'); c.stroke(); };
  if (set && mode === 'look') { let top = null; for (const p of set.loops) for (let i = 0; i < p.length; i += 2) { const q = E.toScreen(p[i], p[i + 1]); if (!top || q[1] < top[1]) top = q; } const now = sum(Q[layer].k, set.flag), t = `${set.name ? The(set.name) : 'Your line'}${layer ? ', ' + Q[layer].name.toLowerCase() : ''}: level ${now.level} of 5`; c.font = `800 20px ${hue('big')}`; const w = c.measureText(t).width + 22, x = clamp(top[0], w / 2 + 8, E.W - w / 2 - 8), y = clamp(top[1] - 24, 80, E.H - 40); c.fillStyle = hue('mark'); c.beginPath(); c.roundRect(x - w / 2, y - 17, w, 34, 4); c.fill(); c.fillStyle = hue('ink'); c.fillText(t, x, y + 1); used.push([x, y, w + 10, 44]); }
  if (over) shape(loopsOf(over), 5, 2.5); for (const a of seats.slice(1).sort((p, q) => q.acres - p.acres)) { if (set && set.ca === a.c) continue; const b = C.blockAt(G, a.x, a.y); if (set && b >= 0 && set.flag[b]) continue; const q = E.toScreen(a.x, a.y); put(a.name, q[0], q[1], `700 $px ${hue('big')}`, clamp(11 + Math.sqrt(a.acres) * s * 5, 14, 24), set ? '#5c676f' : '#14171a'); }
  { const q = E.toScreen(108000, clamp(E.view.y, 30000, 125000)); put('Lake Michigan', q[0], q[1], `italic 500 $px ${hue('text')}`, 15, '#5c676f'); }
  if (set && s > .1 && E.view.tilt < .05 && !byArea) { c.font = `800 ${clamp(s * 130, 15, 30)}px ${hue('big')}`; c.lineWidth = 4; for (let b = 0; b < G.n; b++) { if (!set.flag[b] || !rated[b] || G.area[b] * s * s < 700) continue; const q = E.toScreen(G.cx[b], G.cy[b]); if (q[0] < 0 || q[1] < 60 || q[0] > E.W || q[1] > E.H) continue; const l = level(Q[layer].k, b); c.strokeStyle = '#fff'; c.strokeText(l, ...q); c.fillStyle = hue('ink'); c.fillText(l, ...q); } } // in the plan, close up, every block shows its level
  if (hover >= 0) shape(E.ring(hover), 6, 3);
  if (lasso) { c.beginPath(); for (let i = 0; i < lasso.length; i += 2) { const q = E.toScreen(lasso[i], lasso[i + 1]); i ? c.lineTo(...q) : c.moveTo(...q); } c.lineWidth = 9; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 5; c.strokeStyle = hue('mark'); c.stroke(); }
}

/* ---------- the small maps ---------- */
const pips = l => `<span class="pips" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i${i <= l ? ` style="background:${l ? LV[Math.max(2, l)] : ''}"` : ''}></i>`).join('')}</span>`;
let frameOf = null; // from the ground to a small map
function cards() {
  const nav = $('#maps'); if (!nav.children.length) { nav.innerHTML = Q.map((q, i) => `<button data-i="${i}" aria-pressed="${!i}"><span class="at"><canvas></canvas><i></i></span><b>${q.name}</b><span class="lv"></span><small></small></button>`).join(''); nav.onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); }; }
  const cv = nav.querySelectorAll('canvas'), w = Math.round(cv[0].clientWidth), h = Math.round(w / 1.18), r = Math.min(2, devicePixelRatio || 1); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of set ? set.loops : [E.edge]) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  const m = 3, k = Math.min((w - 2 * m) / (x1 - x0), (h - 2 * m) / (y1 - y0)), ox = w / 2 - (x0 + x1) / 2 * k, oy = h / 2 + (y0 + y1) / 2 * k, fill = [...LV, PARK, WATER]; frameOf = { k, ox, oy, w, h }; const list = []; if (set) for (let b = 0; b < G.n; b++) if (set.flag[b]) list.push(b);
  const paths = set && list.length < 4000 ? list.map(b => { const p = new Path2D(); for (const g of E.ring(b)) { for (let i = 0; i < g.length; i += 2) i ? p.lineTo(g[i], g[i + 1]) : p.moveTo(g[i], g[i + 1]); p.closePath(); } return p; }) : null;
  Q.forEach((q, i) => { const c = cv[i]; c.width = w * r; c.height = h * r; const x = c.getContext('2d');
    if (paths) { x.setTransform(k * r, 0, 0, -k * r, ox * r, oy * r); list.forEach((b, j) => { x.fillStyle = x.strokeStyle = fill[level(q.k, b)]; x.lineWidth = .5 / k; x.fill(paths[j]); x.stroke(paths[j]); }); }
    else { const im = x.createImageData(c.width, c.height), px = im.data, pal = fill.map(f => [1, 3, 5].map(j => parseInt(f.slice(j, j + 2), 16))); for (let v = 0, o = 0; v < c.height; v++) for (let u = 0; u < c.width; u++, o += 4) { const b = C.blockAt(G, (u / r - ox) / k, (oy - v / r) / k); if (b < 0 || (set && !set.flag[b])) continue; const p = pal[level(q.k, b)]; px[o] = p[0]; px[o + 1] = p[1]; px[o + 2] = p[2]; px[o + 3] = 255; } x.putImageData(im, 0, 0); }
    const el = c.closest('button'); if (set) { const t = sum(q.k, set.flag); el.querySelector('.lv').innerHTML = pips(t.level); el.querySelector('small').textContent = set.name ? nth(t.rank) + ' of 77' : 'above ' + t.under + ' of 77'; } else { el.querySelector('.lv').innerHTML = ''; el.querySelector('small').textContent = q.ask; } });
}
function show(i) { layer = i; document.querySelectorAll('#maps button').forEach((b, j) => b.setAttribute('aria-pressed', i === j)); color(); panel(); if (hover >= 0) tip(); }

/* ---------- the panel ---------- */
function mixBar(mix, n) { return mix.map((c, i) => { const p = 100 * c / n; return c ? `<b style="flex:${c};background:${LV[i + 1]};color:${ON[i + 1]}">${p >= 7 ? Math.round(p) + '%' : ''}</b>` : ''; }).join(''); }
function panel() {
  const pen = mode === 'draw'; document.body.classList.toggle('drawing', pen); for (const i of ['#area', '#blocks', '#list', '#does', '#src']) $(i).hidden = pen; if (pen) { $('#name').textContent = 'Draw a line'; $('#story').textContent = 'Press and drag around any place on the map, and let go to close the line. It moves to the nearest streets, and the blocks inside get one index.'; return; }
  const q = Q[layer], t = sum(q.k, set && set.flag); $('#ask').textContent = q.ask; $('#counts').textContent = q.counts; $('#what').textContent = q.k === ALL ? 'Overall index' : q.name; $('#area').hidden = !set; $('#list').hidden = !!set;
  $('#mix').innerHTML = mixBar(t.mix, t.n); $('#mix-head').textContent = `${set ? set.name ? 'Its' : 'Your' : 'Chicago’s'} ${t.n.toLocaleString('en-US')} blocks, by level`; $('#blocks').hidden = !set;
  if (!set) { $('#name').textContent = 'Chicago'; $('#story').textContent = `${G.on.toLocaleString('en-US')} blocks in five equal groups, from light to dark. Click a community area, or draw a line around any place.`; const o = areas[q.k].map((v, a) => [v, a]).slice(1).sort((a, b) => b[0] - a[0]), li = ([v, a], i) => `<li><button data-n="${esc(G.ca[a])}"><span>${i}</span><span>${esc(G.ca[a])}</span><span>${v.toFixed(1)}</span></button></li>`; $('#top').innerHTML = o.slice(0, 5).map((r, i) => li(r, i + 1)).join(''); $('#low').innerHTML = o.slice(-5).map((r, i) => li(r, 73 + i)).join(''); return; }
  const seven = Q.slice(1).map(p => ({ ...sum(p.k, set.flag), title: p.name.toLowerCase() })).sort((a, b) => b.under - a.under), last = seven[6]; $('#name').textContent = set.name ? The(set.name) : 'Your line'; let where = '';
  if (!set.name) { const part = new Map(); let all = 0; for (let b = 0; b < G.n; b++) if (set.flag[b]) { part.set(G.caOf[b], (part.get(G.caOf[b]) || 0) + G.area[b]); all += G.area[b]; } const l = [...part].filter(p => p[1] > .08 * all).sort((a, b) => b[1] - a[1]).slice(0, 3).map(p => the(G.ca[p[0]])); where = `It takes in ${l.length > 1 ? 'parts of ' + l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : 'a part of ' + l[0]}. `; }
  $('#story').textContent = `${where}Highest on ${seven[0].title} and ${seven[1].title}, lowest on ${last.title}.`;
  const at = (t.under + .5) / 77 * 100; $('#ladder').innerHTML = [1, 2, 3, 4, 5].map(i => `<b class="${i === t.level ? 'on' : ''}" style="background:${LV[i]};color:${ON[i]}">${i}</b>`).join('') + `<i style="left:${at.toFixed(1)}%;bottom:${t.level === Math.min(5, 1 + Math.floor(at / 20)) ? 46 : 30}px"></i><span style="${at < 50 ? 'left:calc(' + at.toFixed(1) + '% + 8px)' : 'right:calc(' + (100 - at).toFixed(1) + '% + 8px)'}">${esc(set.name ? The(set.name) : 'Your line')}</span>`;
  const most = set.name ? 76 : 77, than = t.under === 0 ? `lower than in ${set.name ? 'every other' : 'every'} community area of Chicago` : t.under === most ? `higher than in ${set.name ? 'every other' : 'every'} community area of Chicago` : `higher than in ${t.under} of Chicago's 77 community areas`; $('#level').innerHTML = `<b>Level ${t.level} of 5.</b> The average block scores ${t.mean.toFixed(1)} out of 100, ${than}.`;
}

/* ---------- one block ---------- */
function streets(b) { const l = new Map(); for (let q = G.arcsOf.off[b]; q < G.arcsOf.off[b + 1]; q++) { const i = G.arcsOf.it[q]; if (G.kind[i] === 0 && G.names[G.nm[i]]) l.set(G.names[G.nm[i]], (l.get(G.names[G.nm[i]]) || 0) + G.len[i]); } const o = [...l].sort((a, b) => b[1] - a[1]).map(x => x[0]), way = n => /^[NS] /.test(n) ? 1 : /^[EW] /.test(n) ? 2 : 0, one = o[0], two = o.find(n => way(n) !== way(one)) || o[1]; return [one, two].filter(Boolean); }
function tip(x, y) {
  const el = $('#tip'), dots = document.querySelectorAll('#maps .at i'); if (hover < 0 && !over) { el.style.visibility = 'hidden'; dots.forEach(d => d.style.visibility = 'hidden'); return; }
  const rows = f => `<dl>${Q.map((q, i) => `<dt${i === layer ? ' class="on"' : ''}>${q.name}</dt><dd>${pips(f(q.k))}<span class="say">level ${f(q.k)} of 5</span></dd>`).join('')}</dl>`, place = () => { if (x !== undefined) { const w = 252, h = el.offsetHeight, L = x + 22 + w < E.W ? x + 22 : x - 22 - w; el.style.transform = `translate(${Math.max(6, L)}px,${clamp(y - 40, 6, Math.max(6, E.H - h - 6))}px)`; } el.style.visibility = 'visible'; };
  if (over) { el.innerHTML = `<b>${esc(The(G.ca[over]))}</b>Community area. Click to open it.` + rows(k => areaLevel(below(k, areas[k][over]))); place(); return; }
  const b = hover, s = streets(b), l = level(ALL, b), facts = [G.nb[b] ? `${G.nb[b]} building${G.nb[b] > 1 ? 's' : ''}` : '', G.stories[b] ? `about ${Math.max(1, Math.round(G.stories[b]))} stor${Math.round(G.stories[b]) > 1 ? 'ies' : 'y'}` : '', G.year[b] ? `built around ${G.year[b]}` : ''].filter(Boolean).join(', ');
  el.innerHTML = `<b>${esc(s.join(' and ') || 'Block')}</b>${esc(facts)}` + (rated[b] ? rows(k => level(k, b)) : `<br>${l === 6 ? 'Park' : l === 7 ? 'Water' : G.ok[b] ? 'Almost no buildings' : 'Outside the data'}: not scored`);
  place(); const inside = !set || set.flag[b]; dots.forEach(d => { d.style.visibility = inside ? 'visible' : 'hidden'; d.style.left = frameOf.ox + G.cx[b] * frameOf.k + 'px'; d.style.top = frameOf.oy - G.cy[b] * frameOf.k + 'px'; });
}
function blockUnder(px, py) { // a building first, then the ground. The lookup grid is coarse, so test the neighbors' outlines too
  const top = E.pick(px, py); if (top >= 0) return top;
  const [x, y] = E.toGround(px, py), seen = new Set(); for (const [u, v] of [[0, 0], [110, 0], [-110, 0], [0, 110], [0, -110], [110, 110], [-110, -110], [110, -110], [-110, 110]]) { const b = C.blockAt(G, x + u, y + v); if (b < 0 || seen.has(b)) continue; seen.add(b); let c = false; for (const p of E.ring(b)) if (C.inRing(p, x, y)) c = !c; if (c) return b; } return -1;
}

/* ---------- hands ---------- */
const V0 = () => !set && E.view.s < .022; // from afar the hand reads neighborhoods, close up it reads blocks
const hint = t => { const h = $('#hint'); h.textContent = t || ''; h.style.visibility = t ? 'visible' : 'hidden'; };
function drawing(on) { mode = on ? 'draw' : 'look'; ink.classList.toggle('draw', on); $('#b-draw').textContent = on ? 'Stop drawing' : 'Draw a line'; hint(on ? 'Press and drag around any place. Let go to close the line.' : ''); }
function startDraw() { if (mode === 'draw') { drawing(false); take(E.kept); return; } E.kept = set; const v = { ...E.view, az: 0, tilt: 0 }; drawing(true); if (set) { const z = E.fit(set.loops, 0, 0, [90, 60, 60, 60]); Object.assign(v, z, { s: z.s * .62 }); } set = null; E.line(null); E.dim = 1; E.grow = 0; color(); panel(); $('#views').hidden = true; $('#b-city').disabled = true; go(v); }
function finish() { const p = lasso; lasso = null; const s = p && p.length > 12 ? C.fromPolygon(G, p) : null; let n = 0; if (s) for (let b = 0; b < G.n; b++) n += s.flag[b] && rated[b]; if (n < 4) { hint('Draw a larger loop, around at least a few blocks.'); wake(); return; } drawing(false); take({ flag: Uint8Array.from(s.flag, (f, b) => f && !rimWater(b) ? 1 : 0), name: '' }); }
const down = new Map(); let moved = 0, spin = false;
const spot = e => { const r = ink.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
ink.addEventListener('pointerdown', e => { if (!G) return; ink.setPointerCapture(e.pointerId); down.set(e.pointerId, spot(e)); moved = 0; spin = e.button === 2 || e.shiftKey; fly = null; if (mode === 'draw' && down.size === 1) { lasso = [...E.toGround(...spot(e))]; } else { lasso = null; ink.classList.add('hold'); } });
ink.addEventListener('pointermove', e => {
  if (!G) return; const p = spot(e), was = down.get(e.pointerId);
  if (!was) { if (e.pointerType !== 'touch' && mode === 'look') { const b = blockUnder(...p), far = V0() , o = far && b >= 0 && G.ok[b] ? G.caOf[b] : 0, h = far ? -1 : b; if (h !== hover || o !== over) { hover = h; over = o; wake(true); } tip(...p); } return; }
  const dx = p[0] - was[0], dy = p[1] - was[1]; moved += Math.abs(dx) + Math.abs(dy); const V = E.view;
  if (lasso) { const g = E.toGround(...p), n = lasso.length; if (Math.hypot(g[0] - lasso[n - 2], g[1] - lasso[n - 1]) * V.s > 3) lasso.push(...g); }
  else if (down.size === 2) { const o = [...down].find(q => q[0] !== e.pointerId)[1], k = Math.hypot(p[0] - o[0], p[1] - o[1]) / Math.max(10, Math.hypot(was[0] - o[0], was[1] - o[1])); zoom(k, (p[0] + o[0]) / 2, (p[1] + o[1]) / 2); pan(dx / 2, dy / 2); }
  else if (spin) { V.az += dx * .006; V.tilt = clamp(V.tilt - dy * .005, 0, 1.15); } else if (moved > 4) pan(dx, dy);
  if (moved > 4 && !lasso) { hover = -1; over = 0; tip(); } down.set(e.pointerId, p); wake();
});
const up = e => { if (!down.delete(e.pointerId)) return; ink.classList.remove('hold'); if (lasso) return finish(); if (moved < 5 && mode === 'look') { const p = spot(e), b = blockUnder(...p); if (b < 0) return; if (set && set.flag[b]) { hover = b; tip(...p); wake(); } else if (G.caOf[b]) official(G.ca[G.caOf[b]]); } };
ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', e => { down.delete(e.pointerId); lasso = null; wake(); }); ink.addEventListener('contextmenu', e => e.preventDefault());
ink.addEventListener('pointerleave', () => { if (!down.size) { hover = -1; over = 0; tip(); wake(true); } });
const pan = (dx, dy) => { const V = E.view, a = E.toGround(0, 0), b = E.toGround(dx, dy); V.x -= b[0] - a[0]; V.y -= b[1] - a[1]; };
const zoom = (k, x, y) => { const V = E.view, a = E.toGround(x, y); V.s = clamp(V.s * k, .0035, .9); const b = E.toGround(x, y); V.x += a[0] - b[0]; V.y += a[1] - b[1]; fly = null; wake(); };
ink.addEventListener('wheel', e => { if (!G || (innerWidth < 1000 && !e.ctrlKey && !e.metaKey)) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), ...spot(e)); hover = -1; over = 0; tip(); }, { passive: false });
ink.addEventListener('keydown', e => { const m = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (m) { pan(...m); wake(); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(1.3, E.W / 2, E.H / 2); else if (e.key === '-') zoom(1 / 1.3, E.W / 2, E.H / 2); else if (e.key === 'Escape' && mode === 'draw') startDraw(); });
$('#z-in').onclick = () => zoom(1.5, E.W / 2, E.H / 2); $('#z-out').onclick = () => zoom(1 / 1.5, E.W / 2, E.H / 2);
$('#v-plan').onclick = () => { model = false; look(); }; $('#v-model').onclick = () => { model = true; look(); };
$('#b-draw').onclick = startDraw; $('#b-city').onclick = () => { drawing(false); take(null); };
$('#pick').onchange = e => { drawing(false); e.target.value === 'Chicago' ? take(null) : official(e.target.value); };
$('#side').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) official(b.dataset.n); });
for (const [i, on] of [['#by-block', false], ['#by-area', true]]) $(i).onclick = () => { byArea = on; $('#by-block').setAttribute('aria-pressed', !on); $('#by-area').setAttribute('aria-pressed', on); $('#k-of').textContent = on ? 'of the 77 community areas' : 'of Chicago’s blocks'; color(); };
for (const i of ['#c-empty', '#c-var']) $(i).onchange = () => { count(); color(); cards(); panel(); };
const route = () => { const h = location.hash.slice(1); if (h === 'chicago') return take(null); const n = G.ca.slice(1).find(n => slug(n) === h); if (n) official(n); else if (h !== 'my-line' || !set) official('Hyde Park'); };
addEventListener('hashchange', () => { if (G) route(); });

/* ---------- start ---------- */
async function get(n, tell) { const r = await fetch('data/' + n); if (!r.ok) throw new Error(n); if (!r.body) return r.json(); const parts = [], p = r.body.getReader(); let got = 0; for (;;) { const { done, value } = await p.read(); if (done) break; parts.push(value); got += value.length; tell(got); } return JSON.parse(await new Blob(parts).text()); }
async function start() {
  const wait = $('#wait span'), got = [0, 0], tell = i => v => { got[i] = v; wait.textContent = Math.min(99, Math.round((got[0] + got[1]) / 16976)) + '%'; };
  $('#k-steps').innerHTML = [1, 2, 3, 4, 5].map(i => `<b style="background:${LV[i]};color:${ON[i]}">${i}</b>`).join('');
  try { const [j, s] = await Promise.all([get('chicago.json', tell(0)), get('scores.json', tell(1)), document.fonts.load('700 20px "Big Shoulders"').catch(() => { })]); G = await C.readCity(j); const u = await C.unpack(s.d); G.ok = new Uint8Array(G.n).fill(1); val = s.lo.map((lo, k) => Float32Array.from({ length: G.n }, (_, i) => { const v = u[k * G.n + i] * 256 + u[(k + 7) * G.n + i]; if (v === 65535) { G.ok[i] = 0; return 0; } return lo + (s.hi[k] - lo) * v / 65534; })); /* two bytes a score: with one, up to 8% of the blocks fell into the next level */ } catch (e) { $('#wait').textContent = 'The map data did not load. Reload the page to try again.'; throw e; }
  E = Atlas.create($('#map'), G, { wet, levels: [...LV, PARK, WATER], paper: '#ffffff', beyond: '#eef0f1', water: WATER, mark: hue('mark') }); if (!E) { $('#wait').innerHTML = '<img src="preview.jpg" alt="Hyde Park in the model, each block colored by its level"><br>The map needs WebGL 2, which this browser has turned off.<br>This is a picture of it.'; return; }
  const rim = []; for (let i = 0; i < G.m; i++) if (G.B[i] < 0) rim.push([i, 1]); E.edge = C.chain(G, rim).map(l => Atlas.flatten(G, l)).sort((a, b) => b.length - a.length)[0];
  $('#pick').innerHTML = '<option>Chicago</option>' + G.ca.slice(1).sort().map(n => `<option>${esc(n)}</option>`).join(''); count(); seatsOf(); size(); document.body.classList.add('ready'); route(); window.atlas = { G, E, sum, official, take, show, Q, areas: () => areas, get set() { return set; } };
}
function size() { if (!E) return; E.resize(); ink.width = Math.round(E.W * E.dpr); ink.height = Math.round(E.H * E.dpr); }
let later = 0; new ResizeObserver(() => { if (!G || !E) return; clearTimeout(later); later = setTimeout(() => { const w = E.W; size(); if (w) look(true); cards(); }, 60); }).observe($('#stage'));
start();
})();
