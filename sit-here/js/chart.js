/* Every bench as one dot, sorted by its hours of direct sun and grouped the way the reader asks. Canvas 2D. */
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)');
const HVI = ['', '1, lowest', '2', '3', '4', '5, highest'], num = n => n.toLocaleString('en-US');
const back = s => /^backed/i.test(s.type) ? 'With a back' : /^backless/i.test(s.type) ? 'Backless' : '';
const borough = s => s.cd.replace(/ \d+$|, park.*$/i, '');
const SORT = {
  side: [s => ({N: 'North side', E: 'East side', W: 'West side', S: 'South side'})[s.side] || '', ['North side', 'East side', 'West side', 'South side']],
  back: [back, ['Backless', 'With a back']],
  borough: [borough, ['Staten Island', 'Queens', 'Brooklyn', 'Bronx', 'Manhattan']],
  heat: [s => HVI[s.hvi] || '', HVI.slice(1)]
};
export function findings(seats) {
  const c = $('dots'); if (!c) return; const B = seats.filter(s => s.bench), n = B.length, now = new Float32Array(3 * n), from = new Float32Array(3 * n), to = new Float32Array(3 * n), wait = Float32Array.from({length: n}, (_, i) => (i * .6180339887) % 1 * .35);
  let by = 'side', jan = false, out = false, rows = [], t0 = 0, run = 0, fresh = true, W = 0, H = 0, size = 3;
  const hrs = s => (jan ? s.jan : s.jul) / 6, top = () => jan ? 6 : 8;
  const left = () => W < 620 ? 14 : 150, right = () => 26;
  function plan() {
    const [key, names] = SORT[by], phone = W < 620, bins = top() * 2 + 1, L = left(), w = (W - L - right()) / bins, rowH = (H - 34) / names.length, room = rowH - (phone ? 30 : 16); rows = [];
    const lists = names.map(() => []); B.forEach((s, i) => { const g = names.indexOf(key(s)); if (g >= 0 && !(out && by === 'heat' && borough(s) === 'Manhattan')) lists[g].push(i); });
    let most = 1; const cells = lists.map(l => { const b = Array.from({length: bins}, () => []); for (const i of l) b[Math.min(Math.round(hrs(B[i]) * 2), bins - 1)].push(i); return b; });
    let p = 9; for (; p > 1.4; p -= .1) { const per = Math.max(1, Math.floor((w - 2) / p)); most = Math.max(...cells.flat().map(b => Math.ceil(b.length / per))); if (most * p <= room) break; }
    const per = Math.max(1, Math.floor((w - 2) / p)); size = Math.max(p - (p > 3 ? 1 : .55), 1.1); const placed = new Uint8Array(n);
    cells.forEach((b, g) => { const base = (g + 1) * rowH - 4; b.forEach((l, q) => l.forEach((i, k) => { placed[i] = 1; to[3 * i] = L + q * w + (w - per * p) / 2 + (k % per) * p; to[3 * i + 1] = base - (Math.floor(k / per) + 1) * p; to[3 * i + 2] = 1; }));
      const v = lists[g].map(i => hrs(B[i])).sort((a, z) => a - z), m = v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : 0; rows.push({name: names[g], n: v.length, m, base, x: L + (m * 2 + .5) * w, y: base - room}); });
    for (let i = 0; i < n; i++) if (!placed[i]) { to[3 * i] = from[3 * i] || W / 2; to[3 * i + 1] = H + 20; to[3 * i + 2] = 0; }
    rows.w = w;
  }
  function draw(k) {
    const d = Math.min(devicePixelRatio || 1, 2), g = c.getContext('2d'); if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const phone = W < 620; g.textBaseline = 'alphabetic'; for (const r of rows) { g.fillStyle = 'rgb(255 255 255 / .22)'; g.fillRect(left(), r.base, W - left() - right(), 1); }
    const T = top(); for (let i = 0; i < n; i++) { const u = Math.min(Math.max((k - wait[i]) / .65, 0), 1), e = u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; for (let j = 0; j < 3; j++) now[3 * i + j] = from[3 * i + j] + (to[3 * i + j] - from[3 * i + j]) * e; }
    for (let b = 0; b < 6; b++) { const f = b / 5; g.fillStyle = `rgb(${Math.round(112 + 143 * f)} ${Math.round(132 + 72 * f)} ${Math.round(214 - 176 * f)})`; g.beginPath(); for (let i = 0; i < n; i++) if (Math.round(Math.min(hrs(B[i]) / T, 1) * 5) === b && now[3 * i + 2] > .03) g.rect(now[3 * i], now[3 * i + 1], size, size); g.fill(); }
    if (k >= 1 || fresh) { g.fillStyle = '#fff'; for (const r of rows) { g.textAlign = 'left'; g.font = '800 17px Overpass, Arial, sans-serif'; g.fillText(r.name, phone ? left() : 0, phone ? r.y - 9 : r.base - 26); g.font = '400 14px Overpass, Arial, sans-serif'; const w = phone ? (g.font = '800 17px Overpass, Arial, sans-serif', g.measureText(r.name).width + 10) : 0; g.font = '400 14px Overpass, Arial, sans-serif'; g.fillText(num(r.n) + ' benches', phone ? left() + w : 0, phone ? r.y - 9 : r.base - 7);
        if (!r.n) continue; g.fillRect(r.x - 1.25, r.y + (phone ? 0 : 8), 2.5, r.base - r.y - (phone ? 0 : 8)); const t = 'median ' + (Math.round(r.m * 10) / 10).toFixed(1) + ' h'; g.font = '800 15px Overpass, Arial, sans-serif'; const l = g.measureText(t).width, flip = r.x + l + 8 > W; g.textAlign = flip ? 'right' : 'left'; g.lineWidth = 5; g.strokeStyle = '#14235c'; g.lineJoin = 'round'; const x = r.x + (flip ? -7 : 7), y = r.y + (phone ? 12 : 20); g.strokeText(t, x, y); g.fillText(t, x, y); } }
    g.fillStyle = '#fff'; g.font = '600 14px Overpass, Arial, sans-serif'; g.textAlign = 'center'; for (let h = 0; h <= T; h += 2) g.fillText(h + (h ? ' h' : ''), left() + (h * 2 + .5) * rows.w, H - 6);
  }
  function tick(t) { run = 0; const k = Math.min((t - t0) / 1300, 1); draw(k); if (k < 1) run = requestAnimationFrame(tick); }
  function go(jump) { from.set(now); plan(); if (jump || fresh || calm.matches) { from.set(to); fresh = false; draw(1); return; } t0 = performance.now(); if (!run) run = requestAnimationFrame(tick); }
  const press = () => { for (const b of document.querySelectorAll('[data-sort]')) b.setAttribute('aria-pressed', b.dataset.sort === by); for (const b of document.querySelectorAll('[data-month]')) b.setAttribute('aria-pressed', (b.dataset.month === 'jan') === jan); $('nomanwrap').hidden = by !== 'heat'; $('dotcap').textContent = `Hours of direct sun on a clear ${jan ? '21 January, 10 AM to 4 PM' : '21 July, 10 AM to 6 PM'}. The white line is the median.`; };
  for (const b of document.querySelectorAll('[data-sort]')) b.onclick = () => { by = b.dataset.sort; press(); go(); if (!b.closest('.sorts')) c.scrollIntoView({behavior: calm.matches ? 'auto' : 'smooth', block: 'center'}); };
  for (const b of document.querySelectorAll('[data-month]')) b.onclick = () => { jan = b.dataset.month === 'jan'; press(); go(); };
  $('noman').onchange = e => { out = e.target.checked; go(); };
  const ro = new ResizeObserver(() => { const w = c.clientWidth, h = c.clientHeight; if (w === W && h === H) return; W = w; H = h; go(true); }); ro.observe(c); press(); document.fonts?.ready.then(() => W && draw(1));
  window.sitChart = {get rows() { return rows; }};
}
