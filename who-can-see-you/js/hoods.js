// Whole neighborhoods: how many windows see a person, and how much nature those windows see. A chart and a small map that belong together.
const INK = '#13293d', PAPER = '#f7faf9', FILL = ['#b9c5cc', '#e9a92f', '#4fa884', '#3f6b1f'], WORD = ['Little of both', 'Eyes, little nature', 'Nature, few eyes', 'Eyes and nature'], SHORT = ['Little', 'Eyes', 'Nature', 'Both'], pct = v => Math.round(100 * v) + '%', esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function drawHoods(root, P, open) {
  const $ = q => root.querySelector(q), mid = P.all, shapes = new Map(P.tracts.map(t => [t.id, t.shape])), kind = n => (n.today >= mid.today ? 1 : 0) + (n.nature >= mid.nature ? 2 : 0);
  const N = P.neighborhoods.filter(n => n.streets >= 20 && n['nature in windows'] > 0 && shapes.has(n.id)).map(n => ({ ...n, nature: n['nature in windows'] })).sort((a, b) => a.today - b.today); N.forEach(n => n.kind = kind(n));
  for (const n of N) { const rings = shapes.get(n.id), x = [], y = []; rings[0].forEach((v, i) => (i % 2 ? y : x).push(v)); n.box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; n.name = n.around?.length ? `Around ${n.around.join(' and ')}` : ''; }

  let on = -2, held = -1, ready = false;

  // ---------------------------------------------------------------- the chart
  const chart = $('#dots'), X1 = Math.ceil((Math.max(...N.map(n => n.today)) + 1) / 10) * 10, Y1 = Math.ceil((Math.max(...N.map(n => n.nature)) + .01) * 10) / 10, count = [0, 1, 2, 3].map(k => N.filter(n => n.kind === k).length), L = 76, R = 14, T = 14, B = 60; let W = 0, H = 0, D = [];
  const X = v => L + v / X1 * (W - L - R), Y = v => H - B - v / Y1 * (H - T - B);
  let third = -1; const mine = n => third < 0 || n.income === third;
  const corner = (k, x, y, end) => { const c = N.filter(n => n.kind === k && mine(n)).length, name = (W < 560 ? SHORT : WORD)[k], w = 9.2 * `${name} ${c}`.length + 40; return `<g transform="translate(${end ? x - w : x},${y})"><rect width="${w}" height="34" rx="6" fill="${PAPER}" fill-opacity=".9"/><rect x="8" y="9" width="16" height="16" fill="${FILL[k]}" stroke="${INK}" stroke-width="1.8"/><text x="32" y="23.5" font-weight="700" fill="${INK}">${name} <tspan font-weight="500">${c}</tspan></text></g>`; }, corners = () => corner(2, L + 6, T + 4) + corner(3, W - R - 6, T + 4, true) + corner(0, L + 6, H - B - 40) + corner(1, W - R - 6, H - B - 40, true);
  function draw() {
  const w = Math.round(chart.parentNode.clientWidth); if (!w || w === W) return; W = w; H = Math.round(W < 560 ? W * 1.04 : Math.min(W * .74, 580)); const out = [], small = W < 560;
  for (let v = 0; v <= X1 + .1; v += X1 > 50 && small ? 20 : 10) out.push(`<path d="M${X(v)} ${T}V${H - B}" stroke="#dbe4e8" stroke-width="1.5"/><text x="${X(v)}" y="${H - B + 24}" text-anchor="middle">${v}</text>`);
  for (let v = 0; v <= Y1 + .001; v += .1) out.push(`<path d="M${L} ${Y(v)}H${W - R}" stroke="#dbe4e8" stroke-width="1.5"/><text x="${L - 10}" y="${Y(v) + 6}" text-anchor="end">${pct(v)}</text>`);
  out.push(`<path d="M${X(mid.today)} ${T}V${H - B}M${L} ${Y(mid.nature)}H${W - R}" stroke="${INK}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>`);
  out.push(`<g class="dots">${N.map((n, i) => `<circle data-i="${i}" cx="${X(n.today).toFixed(1)}" cy="${Y(n.nature).toFixed(1)}" r="9" fill="${FILL[n.kind]}" stroke="${INK}" stroke-width="1.8"/>`).join('')}</g>`);
  out.push(`<g class="corners">${corners()}</g>`);
  out.push(`<text x="${(L + W - R) / 2}" y="${H - 10}" text-anchor="middle" font-weight="700" fill="${INK}">${small ? 'Windows that can see you' : 'Windows that can see you, on an average street'}</text><text transform="translate(16 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" font-weight="700" fill="${INK}">Nature in the view of these windows</text>`);
  chart.setAttribute('viewBox', `0 0 ${W} ${H}`); chart.innerHTML = out.join(''); D = [...chart.querySelectorAll('circle')];
  }
  draw(); new ResizeObserver(() => { draw(); const i = on; on = -2; show(i); if (ready) fade(); }).observe(chart.parentNode);

  // ---------------------------------------------------------------- the small map
  const map = $('#hoodmap'), path = s => s.map(r => { let d = ''; for (let i = 0; i < r.length; i += 2) d += `${i ? 'L' : 'M'}${r[i] / 10 | 0} ${-r[i + 1] / 10 | 0}`; return d + 'z'; }).join(''), box = P.view.map(v => v / 10), pad = 200, at = new Map(N.map((n, i) => [n.id, i]));
  map.setAttribute('viewBox', `${box[0] - pad} ${-box[3] - pad} ${box[2] - box[0] + 2 * pad} ${box[3] - box[1] + 2 * pad}`); const u = (box[2] - box[0] + 2 * pad) / 520;
  const spot = c => { const M = N.filter(n => n.city === c.name); if (!M.length) return ''; const s = M.reduce((a, n) => a + n.streets, 0), x = M.reduce((a, n) => a + n.streets * (n.box[0] + n.box[2]) / 20, 0) / s, y = M.reduce((a, n) => a + n.streets * (n.box[1] + n.box[3]) / 20, 0) / s; return `<text x="${x | 0}" y="${-y | 0}" text-anchor="middle" font-size="${21 * u}" font-weight="800" fill="${INK}" stroke="${PAPER}" stroke-width="${5 * u}" stroke-linejoin="round" paint-order="stroke">${c.name}</text>`; };
  map.innerHTML = `<g>${P.tracts.map(t => `<path data-i="${at.get(t.id) ?? ''}" d="${path(t.shape)}" fill="${at.has(t.id) ? FILL[N[at.get(t.id)].kind] : '#e3ebee'}" fill-rule="evenodd" stroke="${PAPER}" stroke-width="${1.6 * u}"/>`).join('')}</g><g fill="none" stroke="${INK}" stroke-width="${1.6 * u}" stroke-linejoin="round" pointer-events="none">${(P.borders ?? P.cities).map(c => `<path d="${path(c.shape)}"/>`).join('')}<path id="ring" stroke-width="${4 * u}"/></g><g pointer-events="none">${P.cities.map(spot).join('')}</g>`;

  // ---------------------------------------------------------------- hands: a dot lights its place, a place lights its dot
  const said = $('#hood'), go = $('#hoodgo');
  function show(i, hold) {
    if (hold) held = i; if (i < 0) i = held; if (i === on && !hold) return; D[on]?.setAttribute('r', 9); D[on]?.setAttribute('stroke-width', 1.8); on = i; $('#ring').setAttribute('d', i < 0 ? '' : path(shapes.get(N[i].id))); go.hidden = held < 0; if (i < 0) return void (said.textContent = 'Point at a dot, or at a neighborhood on the map.');
    const n = N[i]; D[i].setAttribute('r', 13); D[i].setAttribute('stroke-width', 3.5); D[i].parentNode.append(D[i]); said.innerHTML = `<b>${esc(n.name ? `${n.name}, ${n.city}` : `A neighborhood in ${n.city}`)}.</b> On an average street ${n.today < 5 ? 'fewer than five' : Math.round(n.today)} windows can see you. Nature fills ${pct(n.nature)} of their view.`;
  }
  const fade = () => { const f = i => mine(N[i]); chart.querySelector('.corners').innerHTML = corners(); D.forEach(d => d.style.opacity = f(+d.dataset.i) ? '' : '.13'); map.querySelectorAll('path[data-i]').forEach(q => { if (q.dataset.i) q.style.opacity = f(+q.dataset.i) ? '' : '.16'; }); };
  root.querySelectorAll('input[name=third]').forEach(b => b.onchange = () => { third = +b.value; fade(); }); third = +(root.querySelector('input[name=third]:checked')?.value ?? -1); fade(); ready = true;
  const near = e => { const r = chart.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = -1, far = 44; N.forEach((n, i) => { if (!mine(n)) return; const d = Math.hypot(X(n.today) - x, Y(n.nature) - y); if (d < far) { far = d; b = i; } }); return b; }, place = e => { const i = e.target.dataset?.i; return i ? +i : -1; };
  for (const [el, find] of [[chart, near], [map, place]]) { el.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const i = find(e); el.style.cursor = i < 0 ? '' : 'pointer'; show(i); } }); el.addEventListener('pointerleave', () => show(-1)); el.addEventListener('click', e => { const i = find(e); if (i >= 0) show(i, true); }); }
  chart.addEventListener('mousedown', e => e.preventDefault()); chart.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); show((Math.max(held, d > 0 ? -1 : 0) + d + N.length) % N.length, true); } else if (e.key === 'Enter' && held >= 0) open(N[held]); });
  go.onclick = () => open(N[held]); show(-1); return { N, show, count };
}
