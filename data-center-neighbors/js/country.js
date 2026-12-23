/* The lower 48 states with one circle for every data center, of today or of one of PNNL's futures for 2035. */
import {getJSON} from './ground.js';
import {hint, clean} from './charts.js';
const $ = id => document.getElementById(id), num = v => Math.round(v).toLocaleString('en-US'), RULES = ['0', '25', '50', '75', '100'];
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export async function country(R) {
  const D = await getJSON('data/country.json'), cv = $('usmap'), c = cv.getContext('2d'), land = new Path2D(D.land), states = new Path2D(D.states), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const col = {land: '#24604f', line: css('--deep'), pink: css('--near2'), chalk: css('--chalk')}, st = {when: 'now', growth: 'high', rule: 4}; let k = 1, dpr = 1, from = null, t = 1, now = null;
  const set = () => st.when === 'now' ? D.now : D.s2035[st.growth][RULES[st.rule]];
  const size = p => .9 + Math.sqrt(p) / 11.5;
  let order = [];
  function draw() {
    const s = now, e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; c.setTransform(k * dpr, 0, 0, k * dpr, 0, 0); c.clearRect(0, 0, 975, 610); c.fillStyle = col.land; c.fill(land); c.strokeStyle = col.line; c.lineWidth = 1.1; c.stroke(states);
    const grow = 1 / Math.sqrt(k);                                              // circles keep a readable size on a small screen
    for (const i of order) {
      const f = from && from.p.length === s.p.length, x = (f ? from.xy[2 * i] * (1 - e) + s.xy[2 * i] * e : s.xy[2 * i]) / 10, y = (f ? from.xy[2 * i + 1] * (1 - e) + s.xy[2 * i + 1] * e : s.xy[2 * i + 1]) / 10, p = f ? from.p[i] * (1 - e) + s.p[i] * e : s.p[i];
      c.beginPath(); c.arc(x, y, size(p) * grow, 0, 7); c.fillStyle = p < 10 ? col.chalk : col.pink; c.globalAlpha = p < 10 ? .9 : .78; c.fill(); if (p > 250) { c.globalAlpha = .9; c.strokeStyle = col.line; c.lineWidth = .8 * grow; c.stroke(); }
    }
    c.globalAlpha = 1;
  }
  function show(move) {
    const s = set(); from = move && now && now.p.length === s.p.length && !calm ? now : null; now = s; order = [...s.p.keys()].sort((a, b) => s.p[b] - s.p[a]); hint(); say();
    if (!from) { t = 1; draw(); return; } const t0 = performance.now(), run = q => { if (now !== s) return; t = Math.min(1, (q - t0) / 900); draw(); if (t < 1) requestAnimationFrame(run); else from = null; }; requestAnimationFrame(run);
  }
  function say() {
    if (st.when === 'now') { const q = R.now.find(r => r.group === 'all records' && r.meters === 500), low = now.p.filter(p => p < 10).length; $('us-say').innerHTML = `The atlas has <b>${num(q.sites)}</b> data centers. About <b>${num(Math.round(q.people / 1e4) * 1e4)}</b> people live within 500 m of at least one of them. Census blocks are too coarse for an exact number: it lies between ${num(Math.round(q.people_whole_blocks / 1e4) * 1e4)} and ${(q.people_touched_blocks / 1e6).toFixed(1)} million. ${num(low)} of the sites, the small white dots, have fewer than ten neighbors.`; return; }
    const q = R.futures.find(r => r.growth === st.growth && r.rule === +RULES[st.rule]), name = ['at the cheapest places', 'mostly at cheap places', 'halfway between cheap places and today\'s markets', 'mostly close to today\'s markets', 'close to today\'s markets'][st.rule];
    $('us-say').innerHTML = `<b>${num(q.sites)}</b> new sites, ${name}. On average <b>${num(q.people_per_site)}</b> people live within 500 m of a site, with an interval of ${num(q.low)} to ${num(q.high)}. Half of the sites have fewer than ${num(Math.ceil(q.median_people_per_site))}. PNNL's model, not plans. The distance runs from PNNL's own outlines, so these averages are higher than those of the 300 m squares above.`;
  }
  function fit() { const w = cv.clientWidth; if (!w) return; dpr = Math.min(devicePixelRatio || 1, 2); k = w / 975; cv.width = Math.round(w * dpr); cv.height = Math.round(w * 610 / 975 * dpr); if (now) draw(); }
  new ResizeObserver(fit).observe(cv); fit(); show();
  const point = e => {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / k * 10, y = (e.clientY - r.top) / k * 10; let b = -1, bd = 90 / k; for (let i = 0; i < now.p.length; i++) { const d = Math.hypot(now.xy[2 * i] - x, now.xy[2 * i + 1] - y) - size(now.p[i]) * 6; if (d < bd) { bd = d; b = i; } }
    if (b < 0) { hint(); return; } hint(e.clientX, e.clientY, `<b>${clean(st.when === 'now' ? D.now.n[b] || 'Data center without a name' : 'Modeled site for 2035')}</b>${clean(D.counties[now.c[b]])}<br>${num(now.p[b])} people within 500 m`);
  };
  cv.onpointermove = point; cv.onpointerdown = point; cv.onpointerleave = () => hint();
  for (const b of document.querySelectorAll('[data-when]')) b.onclick = () => { st.when = b.dataset.when; for (const q of document.querySelectorAll('[data-when]')) q.setAttribute('aria-pressed', q === b); $('g-lab').hidden = $('r-lab').hidden = st.when === 'now'; show(); };
  $('growth').onchange = e => { st.growth = e.target.value; show(); }; $('rule').oninput = e => { st.rule = +e.target.value; show(true); };
}
