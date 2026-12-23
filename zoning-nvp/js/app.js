// What taller housing by the train does to the view of trees. Static page: totals come from data/, the made-up block is
// computed in the browser. No server, no key.
import * as M from './block-model.js';
import { SKY, TREE, LAWN, BUILDING, GROUND, shares } from './rays.js';
import { SCEN, NATURE, picto, trade, effects, floors, f0, isSlim } from './charts.js';

const V = '2026-12-23c';                                                  // raise when data/ changes
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const int = x => Math.round(x).toLocaleString('en-US');
const EYE = { [SKY]: '#a9cfee', [TREE]: '#1f8a43', [LAWN]: '#8cc46c', [BUILDING]: '#8d8f94', [GROUND]: '#c4b7a3' };
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'], WORDS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const seg = (el, opts, get, set) => {
  el.innerHTML = opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('');
  const mark = () => $$('button', el).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(get()))));
  $$('button', el).forEach(b => b.addEventListener('click', () => { touched = true; set(b.dataset.v); mark(); })); mark(); return mark;
};

// ------------------------------------------------------------------ the made-up block
const hero = { scen: 'today', band: 'half mile', win: 'behind', floor: 2, showToday: false };
let block = null, last = null, touched = false;                           // touched: the visitor has chosen something

function drawScenarios() {
  const res = Object.fromEntries(M.SCEN.map(s => [s, M.result(hero.win, hero.floor, s, hero.band)])), v = r => `<span class="v"><b class="n">${f0(r.nature)}</b> nature<br><b class="s">${f0(r.sky)}</b> sky</span>`;
  const cell = s => `<button type="button" class="cell" data-s="${s}" aria-label="${SCEN[s].name}: nature ${f0(res[s].nature)}, sky ${f0(res[s].sky)} of 100 rays"><svg width="34" height="38" viewBox="-14 -36 34 38" aria-hidden="true">${picto(s, 1)}</svg>${v(res[s])}</button>`;
  $('#scen').innerHTML = `<button type="button" class="cell now" data-s="today" aria-label="Today: nature ${f0(res.today.nature)}, sky ${f0(res.today.sky)} of 100 rays"><svg width="34" height="19" viewBox="-14 -18 34 19" aria-hidden="true">${picto(null, 1, true)}</svg><span><b>Today</b></span><span class="v"><b class="n">${f0(res.today.nature)}</b> nature &nbsp;<b class="s">${f0(res.today.sky)}</b> sky</span></button>`
    + `<span></span><span class="hd">trees removed</span><span class="hd">trees kept</span><span class="rw">full height</span>${cell('full_removed')}${cell('full_kept')}<span class="rw">half height</span>${cell('half_removed')}${cell('half_kept')}`;
  $$('#scen .cell').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.s === hero.scen)); b.addEventListener('click', () => { touched = true; hero.scen = b.dataset.s; hero.showToday = false; update(); $(`#scen [data-s="${hero.scen}"]`).focus({ preventScroll: true }); }); });
  hero.res = res;
}
function say() {
  const r = hero.res, t = r.today, q = r[hero.scen], b = M.building(hero.scen, hero.band), d = (a, c) => Math.round(a) === Math.round(c);
  if (!b) { $('#say').innerHTML = `Today ${f0(t.nature)} of 100 rays from this window reach nature and ${f0(t.sky)} reach the sky. Pick a building to see what changes.`; return; }
  const [cap, tr] = hero.scen.split('_'), other = r[`${cap === 'full' ? 'half' : 'full'}_${tr}`], alt = r[`${cap}_${tr === 'kept' ? 'removed' : 'kept'}`];
  let s = `${WORDS[b.floors]} floors, trees ${tr}: nature ${d(t.nature, q.nature) ? `stays at ${f0(q.nature)}` : `goes from ${f0(t.nature)} to ${f0(q.nature)}`}, sky ${d(t.sky, q.sky) ? `stays at ${f0(q.sky)}` : `goes from ${f0(t.sky)} to ${f0(q.sky)}`}. `;
  if (tr === 'removed') s += d(alt.nature, q.nature) ? 'Kept trees would not change that. ' : `With the trees kept, nature would be at ${f0(alt.nature)}. `;
  else if (!d(alt.nature, q.nature)) s += `Without the trees, nature would be at ${f0(alt.nature)}. `;
  if (cap === 'full' && !d(other.sky, q.sky)) s += `At half the height, sky would be at ${f0(other.sky)}.`;
  $('#say').textContent = s;
}
function drawEye(cls) {
  const c = $('#eye'), g = c.getContext('2d'), R = c.width / 2, n = cls.length, rays = M.RAYS;
  g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#efece5'; g.beginPath(); g.arc(R, R, R - 1, 0, 7); g.fill();
  for (let i = 0; i < n; i++) {
    const x = rays[3 * i], y = rays[3 * i + 1], z = rays[3 * i + 2], a = Math.acos(Math.min(1, x)) / (Math.PI / 2) * (R - 6), k = Math.hypot(y, z) || 1;
    g.fillStyle = EYE[cls[i]]; g.beginPath(); g.arc(R + a * y / k, R - a * z / k, 4.7, 0, 7); g.fill();
  }
}
function seen(cls) {
  const show = hero.showToday ? M.look(hero.win, hero.floor, [M.BLOCK.oldHouse], M.BLOCK.siteTrees).cls : cls, q = shares(show), t = hero.res.today, ch = hero.scen !== 'today' && !hero.showToday;
  drawEye(show);
  const row = (n, c, v, w) => `<tr><td><i style="background:${c}"></i>${n}</td><td>${f0(v)}</td><td>${ch ? `today ${f0(w)}` : ''}</td></tr>`;
  $('#seen-table').innerHTML = row('nature', NATURE, q.nature, t.nature) + row('sky', EYE[SKY], q.sky, t.sky) + row('buildings', EYE[BUILDING], q.buildings, t.buildings) + row('paving, soil', EYE[GROUND], q.ground, t.ground);
  $('#seen-name').textContent = hero.showToday || hero.scen === 'today' ? 'today' : `${SCEN[hero.scen].name.toLowerCase()}`;
}
function update() {
  drawScenarios(); say();
  $('#hold').hidden = hero.scen === 'today'; $('#hold').setAttribute('aria-pressed', String(hero.showToday));
  if (block) block.set({ scen: hero.scen, band: hero.band, win: hero.win, floor: hero.floor });
  else { const { boxes, crowns } = M.onLot(hero.scen, hero.band); seen(last = M.look(hero.win, hero.floor, boxes, crowns).cls); }
}
function bindHero() {
  seg($('#band'), Object.entries(M.BANDS).map(([k, b]) => [k, b.label]), () => hero.band, v => { hero.band = v; update(); });
  seg($('#win'), Object.entries(M.WINDOWS).map(([k, w]) => [k, w.label]), () => hero.win, v => { hero.win = v; update(); });
  seg($('#floor'), [[1, '1'], [2, '2']], () => hero.floor, v => { hero.floor = +v; update(); });
  $('#hold').addEventListener('click', () => { hero.showToday = !hero.showToday; $('#hold').setAttribute('aria-pressed', String(hero.showToday)); $('#hold').textContent = hero.showToday ? 'Back to the new building' : 'Show today'; seen(last); });
}
async function startBlock() {
  try {
    const { createBlock } = await import('./block.js');
    block = createBlock($('#stage'), r => { last = r.cls; if (!hero.showToday) seen(r.cls); });
    const fit = () => {
      const wide = innerWidth > 900, low = innerHeight <= 760, rules = $('.rules').getBoundingClientRect(), intro = $('.intro').getBoundingClientRect(), s = $('#stage').getBoundingClientRect();
      block.frame(wide ? { left: low ? 90 : 0, right: (s.right - rules.left) * 0.72, top: Math.max(0, intro.bottom - s.top) * (low ? 0.8 : 0.62), bottom: low ? 18 : 70 } : { left: 0, right: 0, top: 0, bottom: 26 });
    };
    let w = innerWidth, h = innerHeight; fit();
    addEventListener('resize', () => { if (innerWidth !== w || (w > 900 && Math.abs(innerHeight - h) > 60)) { w = innerWidth; h = innerHeight; fit(); } });
    block.set({ ...hero });
    if (new URLSearchParams(location.search).has('debug')) window.__block = block;
    // open with the change itself: the building goes up and the trees go, unless the visitor was faster
    setTimeout(() => { if (!touched) { hero.scen = 'full_removed'; update(); } }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1500);
  } catch (e) { console.error(e); $('#stage').classList.add('still'); $('.nogl').hidden = false; block = null; update(); }
}

// ------------------------------------------------------------------ the measured part
const st = { group: 'home', sub: 'near', share: 'quarter', cap: 'full', trees: 'kept', fst: 'all' };
let S = null;
const GROUPN = { home: 'homes picked at random', sub: 'subsidized and senior homes' }, SUBN = { all: 'in the zones or within 200 m of them', near: 'with a new building within 30 m', facing: 'windows that look straight at a new building within 30 m' };

function drawResult() {
  const key = `${st.share}|${st.group}|${st.sub}`, c = S.change[key], e = S.effects[key], many = st.share === 'quarter' ? 'a quarter of the eligible lots' : 'every eligible lot';
  const who = st.sub === 'facing' ? `Windows of ${GROUPN[st.group]} that look straight at a new building` : `${st.group === 'home' ? 'Homes picked at random' : 'Subsidized and senior homes'}, ${SUBN[st.sub]}`;
  trade($('#ch-trade'), { title: 'Two rules, two directions', sub: `${who}. Change against today when ${many} ${st.share === 'quarter' ? 'are' : 'is'} rebuilt${st.share === 'quarter' ? `, averaged over ${S.draws} random draws` : ''}.`, s: c, n: c.n });
  effects($('#ch-effect'), { e, sub: 'Rays of 100 regained by one change to the full-height building without trees. Lines: 95% intervals.' });
  const own = S.near_today[st.sub === 'facing' ? `${st.share}|${st.group}|facing` : st.sub === 'near' ? `${st.share}|${st.group}` : ''], t = own || S.today[st.group];
  const exact = own || st.sub === 'all', kin = st.sub === 'facing' ? 'windows' : 'homes';      // else today's level is known only for the whole group
  const a = c.full_removed, small = Math.abs(a.nature[0]) < 1, F = x => small ? Math.abs(x).toFixed(2) : Math.abs(x).toFixed(1), n = x => `<span class="n">${x}</span>`, s = x => `<span class="s">${x}</span>`;
  const loss = S.loss5[`${st.share}|${st.group}`], subj = exact ? 'they' : 'those with a new building within 30 m', b = a.sky[0] < 0;
  $('#words').innerHTML = `<p>Today ${f0(t.nature)} of 100 rays from ${exact ? `these ${kin}` : GROUPN[st.group]} reach nature and ${f0(t.sky)} reach the sky. If ${many} get${st.share === 'quarter' ? '' : 's'} a full-height building and lose${st.share === 'quarter' ? '' : 's'} ${st.share === 'quarter' ? 'their' : 'its'} trees, ${subj} lose ${n(`${F(a.nature[0])} rays of nature`)} and ${b ? s(`${F(a.sky[0])} of sky`) : 'no sky'}.</p>
    <p>Keep the lot's trees, and ${n(F(e.trees_full.nature[0]))} of that nature comes back. Halve the height instead, and ${e.half_removed.nature[0] < 0.1 * Math.abs(a.nature[0]) ? `${s(`${F(e.half_removed.sky[0])} of sky`)} comes back, but almost no nature (${n(Math.abs(e.half_removed.nature[0]).toFixed(2))})` : `${n(F(e.half_removed.nature[0]))} comes back, with ${s(`${F(e.half_removed.sky[0])} of sky`)}`}.</p>
    ${st.sub === 'all' && loss ? `<p class="meta">${loss.full_removed[0] < 0.5 ? 'Almost none of these homes lose more than 5 rays of nature.' : `About ${f0(loss.full_removed[0])} in 100 of these homes lose more than 5 rays of nature; ${f0(loss.full_kept[0])} in 100 if the trees stay.`}</p>` : `<p class="meta">${c.n ? `About ${int(c.n)} ${st.group === 'home' ? 'homes' : 'buildings'} per draw.` : ''} ${c.n < 15 ? 'That is few, so read the intervals.' : ''}</p>`}`;
}
function drawInside() {
  const rows = (t, share = 'quarter') => S.floors.filter(q => q.share === share && q.scen === `${st.cap}_${t}` && q.station === st.fst).sort((a, b) => a.floor - b.floor);
  const share = rows('kept').length ? 'quarter' : 'all', f = M.BANDS;
  floors($('#ch-floors'), { rows: rows(st.trees, share), other: rows(st.trees === 'kept' ? 'removed' : 'kept', share), today: S.today_floor, cap: st.cap, trees: st.trees,
    sub: `${st.fst === 'all' ? 'New buildings around all five stations' : `New buildings around ${st.fst}`}, ${st.cap === 'full' ? 'full height' : 'half height'}, trees ${st.trees}. Mean over lots.` });
}
function fill(name, html) { $$(`[data-fill="${name}"]`).forEach(e => { e.innerHTML = html; }); }
function texts() {
  const m = S.measured, all = m.home + m.sub + m.cmp, L = S.lots, dropped = Object.entries(L.dropped).sort((a, b) => b[1] - a[1]);
  if (S.note) { $('#note').hidden = false; $('#note').innerHTML = S.note; }
  fill('lead', `This part uses the real cities. On a LiDAR surface of Redwood City, Menlo Park and Palo Alto I rebuilt a random quarter of the ${int(L.eligible)} lots that the rules allow, ${S.draws} times over, and cast the rays again from ${int(S.points)} window positions on ${int(all)} buildings nearby. The average home loses little. The loss gathers where a new building goes up within 30 m, most of all in windows that look straight at it.`);
  const at = (t, f) => S.floors.find(q => q.share === 'quarter' && q.scen === `full_${t}` && q.station === 'all' && q.floor === f), kept = [1, 2, 3, 4, 5, 6].map(f => at('kept', f)), best = Math.max(...kept.map(q => q.nature)), top = Math.max(...kept.filter(q => q.nature > best - 1).map(q => q.floor)), low = kept.slice(0, top).map(q => q.nature), td = S.today_floor.filter(q => q.floor <= 2);
  $('#inside h2').textContent = `Inside the new buildings, nature thins out above the ${ORD[top]} floor`;
  fill('inside', `The new buildings have windows too. With the lot's trees kept, ${f0(Math.min(...low))} to ${f0(Math.max(...low))} of 100 rays reach nature on the first ${WORDS[top].toLowerCase()} floors. By floor 6 it is ${f0(at('kept', 6).nature)}, while the sky keeps growing. Kept trees help the lower floors most: they add ${f0(at('kept', 1).nature - at('removed', 1).nature)} rays on floor 1 and ${f0(at('kept', 6).nature - at('removed', 6).nature)} on floor 6. Homes around the stations today see ${td.map(q => f0(q.nature)).join(' and ')} on their first two floors.`);
  fill('where', `SB 79 sets the limit by distance: 95 feet next to a station, 75 feet within a quarter mile, 65 feet within half a mile. The map shows those limits as volumes over the city. Of ${int(L.zones)} lots in the zones, ${int(L.eligible)} passed the rules of this study; ${int(dropped[0][1])} of the others are ${dropped[0][0].replace('m2', 'm²')}.`);
  $('#steps').innerHTML = [
    `<b>Zones.</b> SB 79 zones of the Metropolitan Transportation Commission around the Caltrain stations of Redwood City, Menlo Park, Palo Alto, California Avenue and San Antonio (the Palo Alto side).`,
    `<b>Lots.</b> County parcels zoned for housing, mixed use or commerce, 600 m² to 2 hectares, without subsidized housing, existing apartments, a building that stands on two lots, or a building already as tall as the half-height one.`,
    `<b>New buildings.</b> One per lot, on half of it, 10 feet from the street and the rear and 4 feet from the sides. Full height is the state limit (9, 7 or 6 floors). Half height has 5, 4 or 3 floors.`,
    `<b>Trees.</b> Removed: every tree on the lot goes and leaves bare ground. Kept: every crown stays that is outside the new building and 2 m around it. Trees cover ${f0(L.tree_cover)}% of the eligible lots, and ${f0(L.tree_outside)}% of that cover lies outside the new buildings.`,
    `<b>Rays.</b> 2,000 per window position, evenly over the half-sphere that faces away from the wall, over a 2 m surface built from airborne LiDAR. Positions sit every 4 m along each wall and 1.5 m above each floor. The share of rays that first meet plants or water is window NVP, explained on the <a href="../window-nvp/">Window NVP</a> page. It follows the indoor Nature View Potential of Eva Bianchi and Sarah Billington at Stanford (<a href="https://news.stanford.edu/stories/2025/11/indoor-nature-greenery-well-being-stress-research" target="_blank" rel="noopener">Stanford Report</a>).`,
    `<b>Homes.</b> ${int(m.home)} residential buildings picked at random in the zones or within 200 m of them, and the ${int(m.sub)} subsidized and senior buildings and ${int(m.cmp)} comparison buildings of the Window NVP study there. Their floors come from the height of the roof itself, so a tree crown over it does not count. A home whose own lot is rebuilt is left out of that draw.`,
    `<b>Intervals.</b> They combine the choice of lots (${S.draws} draws of ${int(S.per_draw)}) with the choice of buildings (census tracts resampled).`].map(t => `<li>${t}</li>`).join('');
  $('#checks').innerHTML = [
    `A small scene with a known answer: the rays match the exact geometry within ${S.checks.selftest.toFixed(3)} in all four scenarios.`,
    `Before anything is built, the surface gives the Window NVP study again: ${int(S.checks.points06)} window positions, ${S.checks.same06.replace('100.00%', '100%')} identical.`,
    `After all scenarios the surface was back to its first state, value by value.`,
    `Ten lots were checked by eye, before and after. Those pictures are not shown, because they would tell where the lots are.`].map(t => `<li>${t}</li>`).join('');
  $('#care').innerHTML = [
    `Preliminary results, not peer reviewed.`,
    `This is a scenario. Nobody knows which lots will be rebuilt, so they are drawn at random, and every lot gets one building of a simple shape.`,
    `The state rules apply as written. Local exceptions in Menlo Park and Palo Alto are left out, and local rules may have changed since December 2026.`,
    `&ldquo;Trees removed&rdquo; is a worst case, because nothing new is planted. &ldquo;Trees kept&rdquo; is a best case, because a crown stays even where its trunk would have to go.`,
    `The LiDAR was flown in April 2020 (Palo Alto and Menlo Park) and late 2023 (Redwood City). The zoning map dates from 2021 to 2023.`,
    `Window NVP from this surface is probably too high in level (see the street check on the Window NVP page). The scenarios share one surface, so their differences are safer than their levels.`,
    `In simulated conference rooms, about 20% nature view was the most restorative. Nothing here shows that this holds for these windows.`,
    ...(S.care || [])].map(t => `<li>${t}</li>`).join('');
}
function tips() {
  const tip = $('#tip'), show = (el, x, y) => { const h = el._tip?.(); if (!h) return; tip.innerHTML = h; tip.hidden = false; const w = tip.offsetWidth, t = tip.offsetHeight; tip.style.left = Math.min(innerWidth - w - 8, Math.max(8, x + 14)) + 'px'; tip.style.top = (y + t + 22 > innerHeight ? y - t - 12 : y + 16) + 'px'; };
  document.addEventListener('pointermove', e => { const p = e.target.closest?.('.pt, .fl'); if (p) show(p, e.clientX, e.clientY); else tip.hidden = true; });
  document.addEventListener('focusin', e => { const p = e.target.closest?.('.pt'); if (p) { const b = p.getBoundingClientRect(); show(p, b.left + b.width / 2, b.bottom); } });
  document.addEventListener('focusout', () => { tip.hidden = true; });
}

async function main() {
  bindHero(); update(); startBlock(); tips();
  const get = async u => { const r = await fetch(`${u}?v=${V}`); if (!r.ok) throw new Error(`${u} (HTTP ${r.status})`); return r.json(); };
  const [stats, zones] = await Promise.all([get('data/stats.json'), get('data/zones.json')]); S = stats;
  texts();
  seg($('#group'), [['home', 'Picked at random'], ['sub', 'Subsidized and senior']], () => st.group, v => { st.group = v; drawResult(); });
  seg($('#sub'), [['all', 'All in or near the zones'], ['near', 'New building within 30 m'], ...(S.change['quarter|home|facing'] ? [['facing', 'Windows facing it']] : [])], () => st.sub, v => { st.sub = v; drawResult(); });
  seg($('#share'), [['quarter', 'A quarter'], ['all', 'All eligible lots']], () => st.share, v => { st.share = v; drawResult(); });
  seg($('#cap'), [['full', 'Full height'], ['half', 'Half height']], () => st.cap, v => { st.cap = v; drawInside(); });
  seg($('#trees'), [['removed', 'Removed'], ['kept', 'Kept']], () => st.trees, v => { st.trees = v; drawInside(); });
  seg($('#fstation'), [['all', 'All five'], ...Object.keys(S.stations).map(n => [n, n])], () => st.fst, v => { st.fst = v; drawInside(); });
  drawResult(); drawInside();
  let slim = isSlim($('#ch-trade')); addEventListener('resize', () => { const q = isSlim($('#ch-trade')); if (q !== slim) { slim = q; drawResult(); drawInside(); } });
  const io = new IntersectionObserver(async e => { if (!e.some(q => q.isIntersecting)) return; io.disconnect(); const { initMap } = await import('./map.js'); initMap(S, zones).catch(err => { console.error(err); $('#map').innerHTML = '<p class="nomap">This browser cannot draw the map. The list of stations still works.</p>'; }); }, { rootMargin: '700px' });
  io.observe($('#where'));
}
main().catch(e => { console.error(e); $('#note').hidden = false; $('#note').textContent = 'The page could not load its data: ' + e.message; });
