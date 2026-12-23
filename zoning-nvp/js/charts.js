// Charts of the station-zoning page, drawn as SVG. Units everywhere: rays of 100.
export const NATURE = '#1a7d3b', SKYC = '#3f8fd0', SKYF = '#92c1e9', REST = '#cfccc4', INK = '#16191f', CLAY = '#cf8060', LINE = '#e2dfd7';
export const SCEN = {
  full_removed: { h: 'full', t: 'removed', name: 'Full height, trees removed' }, full_kept: { h: 'full', t: 'kept', name: 'Full height, trees kept' },
  half_removed: { h: 'half', t: 'removed', name: 'Half height, trees removed' }, half_kept: { h: 'half', t: 'kept', name: 'Half height, trees kept' },
};
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const f1 = x => x.toFixed(1).replace(/^-0\.0$/, '0.0').replace('-', '\u2212');
export const f0 = x => Math.round(x).toString().replace(/^-0$/, '0').replace('-', '\u2212');
export const fd = (x, big) => Math.abs(big ?? x) < 1 ? x.toFixed(2).replace(/^-0\.00$/, '0.00').replace('-', '\u2212') : f1(x);
export const sgn = (x, f = f1) => (x > 0 ? '+' : '') + f(x);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ease = t => 1 - Math.pow(1 - t, 3);

/** A small building with or without its tree; (0, 0) is the middle of its foot. */
export function picto(kind, s = 1, today = false) {
  if (today) return `<g transform="scale(${s})"><path d="M-11 0v-9h16v9z" fill="#fff" stroke="#8d8778" stroke-width="1.2"/>${tree(11, true)}</g>`;
  const { h, t } = SCEN[kind], n = h === 'full' ? 6 : 3, H = n * 5.4 + 1.6;
  let w = '';
  for (let i = 0; i < n; i++) for (const x of [-8.6, -3.6, 1.4]) w += `<rect x="${x}" y="${-H + 2.1 + i * 5.4}" width="3" height="2.9" fill="#fff"/>`;
  return `<g transform="scale(${s})"><rect x="-11" y="${-H}" width="15.6" height="${H}" fill="${CLAY}"/>${w}${tree(12, t === 'kept')}</g>`;
}
const tree = (x, on) => on ? `<path d="M${x} 0v-6" stroke="#7d6e58" stroke-width="1.6"/><ellipse cx="${x}" cy="-10.6" rx="5.6" ry="6.4" fill="${NATURE}"/>`
  : `<ellipse cx="${x}" cy="-1.4" rx="5.4" ry="1.7" fill="none" stroke="#8f9a80" stroke-width="1.1" stroke-dasharray="2.4 1.8"/>`;

function tween(el, to, draw, ms = 750) {                                  // to: flat object of numbers
  const from = el._cur; cancelAnimationFrame(el._raf || 0);
  if (!from || REDUCE) { el._cur = to; draw(to, true); return; }
  const t0 = performance.now(), keys = Object.keys(to);
  const step = tm => {
    const k = Math.min(1, (tm - t0) / ms), e = ease(k), c = {};
    for (const q of keys) c[q] = (from[q] ?? to[q]) + (to[q] - (from[q] ?? to[q])) * e;
    el._cur = c; draw(c, k >= 1);
    if (k < 1) el._raf = requestAnimationFrame(step); else el._cur = to;
  };
  el._raf = requestAnimationFrame(step);
}
export const isSlim = el => el.clientWidth > 0 && el.clientWidth < 470;
function frame(el, html, W, H) {                                          // builds the figure once and again when its width class changes
  const svg = el.querySelector('svg'), box = `0 0 ${W} ${H}`;
  if (!svg) el.innerHTML = html; else if (svg.getAttribute('viewBox') === box) return;
  el.querySelector('svg').setAttribute('viewBox', box); el._cur = null;
}
const niceStep = span => { const p = Math.pow(10, Math.floor(Math.log10(span))); for (const m of [1, 2, 5, 10]) if (m * p >= span) return m * p; return 10 * p; };

// ------------------------------------------------------------------ height against trees
export function trade(el, d) {
  const slim = isSlim(el), W = slim ? 372 : 640, H = slim ? 430 : 470, m = { l: slim ? 6 : 18, r: slim ? 26 : 18, t: 34, b: slim ? 62 : 52 }, pw = W - m.l - m.r, ph = H - m.t - m.b, ids = Object.keys(SCEN);
  frame(el, `<h4></h4><p class="sub"></p><svg role="img"></svg><details><summary>Table</summary><div class="tb"></div></details>`, W, H);
  el.querySelector('h4').textContent = d.title; el.querySelector('.sub').textContent = d.sub;
  // the same length for one ray on both axes, wide enough for the intervals
  const lo = v => Math.min(...ids.map(k => d.s[k][v][1])), hi = v => Math.max(0, ...ids.map(k => d.s[k][v][2]));
  const pad = 0.06 * (hi('nature') - lo('nature')), xs = hi('nature') - lo('nature') + 2 * pad, ys = hi('sky') - lo('sky') + 2 * pad, k = Math.min(pw / xs, ph / ys);
  const to = { k, x1: hi('nature') + pad + (pw / k - xs) / 2, y1: hi('sky') + pad + (ph / k - ys) / 2 };
  for (const s of ids) for (const v of ['nature', 'sky']) d.s[s][v].forEach((q, i) => { to[`${s}.${v}.${i}`] = q; });
  const svg = el.querySelector('svg'), small = Math.max(...ids.map(s => Math.abs(d.s[s].nature[0]))) < 1;
  const F = x => small ? x.toFixed(2).replace('-', '\u2212') : f1(x);
  svg.setAttribute('aria-label', `${d.title}. ${ids.map(s => `${SCEN[s].name}: nature ${F(d.s[s].nature[0])}, sky ${F(d.s[s].sky[0])}`).join('; ')}.`);
  tween(el, to, c => {
    const X = v => m.l + pw - (c.x1 - v) * c.k, Y = v => m.t + (c.y1 - v) * c.k, P = s => [X(c[`${s}.nature.0`]), Y(c[`${s}.sky.0`])];
    const step = niceStep((slim ? 46 : 62) / c.k), g = [];
    for (let v = 0; X(v) > m.l; v -= step) g.push(`<path d="M${X(v)} ${m.t}V${m.t + ph}" stroke="${v === 0 ? '#a9a497' : '#eceae4'}"/><text class="tick" x="${X(v)}" y="${m.t + ph + 16}" text-anchor="middle">${v === 0 ? '0' : fd(v, step)}</text>`);
    for (let v = 0; Y(v) < m.t + ph; v -= step) g.push(`<path d="M${m.l} ${Y(v)}H${W - m.r}" stroke="${v === 0 ? '#a9a497' : '#eceae4'}"/><text class="tick" x="${W - m.r + 2}" y="${Y(v) + 4}">${v === 0 ? '0' : fd(v, step)}</text>`);
    g.push(`<text class="axis" x="${m.l}" y="${H - 14}">\u2190 less nature</text><text class="axis" x="${slim ? m.l : W - m.r}" y="${H - (slim ? 30 : 14)}"${slim ? '' : ' text-anchor="end"'}>change in rays that reach nature (per 100)</text>`);
    g.push(`<text class="axis" x="${m.l}" y="${m.t - 16}">change in rays that reach the sky (per 100)</text><text class="axis" transform="translate(${m.l + 11} ${m.t + ph - 6}) rotate(-90)">\u2190 less sky</text>`);
    for (const s of ids) {                                               // intervals, quietly
      const [x, y] = P(s);
      g.push(`<path d="M${X(c[`${s}.nature.1`])} ${y}H${X(c[`${s}.nature.2`])}M${x} ${Y(c[`${s}.sky.1`])}V${Y(c[`${s}.sky.2`])}" stroke="#cfc9ba" stroke-width="1.3"/>`);
    }
    const [ox, oy] = [X(0), Y(0)], fr = P('full_removed'), fk = P('full_kept'), hr = P('half_removed'), hk = P('half_kept');
    g.push(`<path d="M${ox} ${oy}L${fr}" stroke="#b9b4a6" stroke-width="1.3" stroke-dasharray="2 5" fill="none"/>`);
    g.push(arrow(hr, hk, NATURE, 1.6, 0.45), arrow(fk, hk, SKYC, 1.6, 0.45), arrow(fr, fk, NATURE, 3, 1), arrow(fr, hr, SKYC, 3, 1));
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a = mid(fr, fk), b = mid(fr, hr);
    g.push(halo(a[0], Math.max(fr[1], fk[1]) + 19, 'keep the trees', 'middle', NATURE), halo(b[0] - 11, b[1] + 4, 'halve the height', 'end', '#2a6fa8'));
    g.push(`<circle cx="${ox}" cy="${oy}" r="6" fill="${INK}" stroke="#fff" stroke-width="2"/>`, halo(ox - 10, oy - 10, 'today', 'end', INK));
    const place = { full_removed: [-1, 1], full_kept: [1, 1], half_removed: [-1, -1], half_kept: [1, -1] };
    for (const s of ids) {
      const [x, y] = P(s), [sx, sy] = place[s], ix = slim ? Math.max(98, Math.min(W - 98, x + sx * 22)) : x + sx * 30, iy = y + (sy > 0 ? 44 : -10);
      g.push(`<g class="pt" data-s="${s}" tabindex="0" role="button" aria-label="${SCEN[s].name}"><circle cx="${x}" cy="${y}" r="7" fill="#fff" stroke="${INK}" stroke-width="2.4"/>`
        + `<g transform="translate(${ix} ${iy})">${picto(s, 1.05)}</g>`
        + halo(ix + (sx < 0 ? -19 : 25), iy - 14, SCEN[s].h === 'full' ? 'Full height,' : 'Half height,', sx < 0 ? 'end' : 'start', INK, 'big') + halo(ix + (sx < 0 ? -19 : 25), iy, `trees ${SCEN[s].t}`, sx < 0 ? 'end' : 'start', INK, 'big')
        + `<circle cx="${x}" cy="${y}" r="20" fill="transparent"/></g>`);
    }
    svg.innerHTML = defs() + g.join('');
    svg.querySelectorAll('.pt').forEach(p => { p._tip = () => tipScen(p.dataset.s, d, F); });
  });
  el.querySelector('.tb').innerHTML = `<table><tr><th>Change per 100 rays (95% interval)</th><th>nature</th><th>sky</th></tr>${ids.map(s => `<tr><td>${SCEN[s].name}</td>${['nature', 'sky'].map(v => `<td>${iv(d.s[s][v], F)}</td>`).join('')}</tr>`).join('')}</table>`;
}
const iv = (q, F) => `${F(q[0])} (${F(q[1])} to ${F(q[2])})`;
const tipScen = (s, d, F) => `<b>${SCEN[s].name}</b><br>nature ${iv(d.s[s].nature, F)}<br>sky ${iv(d.s[s].sky, F)}<br><span style="color:#555d6a">change per 100 rays, 95% interval${d.n ? `; about ${Math.round(d.n)} homes per draw` : ''}</span>`;
const defs = () => `<defs>${[['n', NATURE], ['s', SKYC]].map(([i, c]) => `<marker id="ah-${i}" viewBox="0 0 10 10" refX="8.4" refY="5" markerWidth="5.4" markerHeight="5.4" orient="auto"><path d="M0 0.6L9.4 5L0 9.4z" fill="${c}"/></marker>`).join('')}</defs>`;
function arrow(a, b, col, w, op) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 20) return '';
  const p = [a[0] + dx / L * 9, a[1] + dy / L * 9], q = [b[0] - dx / L * 10, b[1] - dy / L * 10];
  return `<path d="M${p}L${q}" stroke="${col}" stroke-width="${w}" opacity="${op}" fill="none" marker-end="url(#ah-${col === NATURE ? 'n' : 's'})"/>`;
}
const halo = (x, y, s, anchor, col, cls = 'big') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}" style="fill:${col};paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round">${esc(s)}</text>`;

// ------------------------------------------------------------------ what each rule gives back
export function effects(el, d) {
  const slim = isSlim(el), W = slim ? 372 : 470, H = 218, l = slim ? 152 : 168, r = 16, t = 26, rows = [['nature', 'trees_full', 'Keep the trees'], ['nature', 'half_removed', 'Halve the height'], ['sky', 'half_removed', 'Halve the height'], ['sky', 'trees_full', 'Keep the trees']];
  frame(el, `<h4>What each rule gives back</h4><p class="sub"></p><svg role="img"></svg><details><summary>Table</summary><div class="tb"></div></details>`, W, H);
  el.querySelector('.sub').textContent = d.sub;
  const all = rows.flatMap(([v, e]) => d.e[e][v]), a = Math.min(0, ...all), b = Math.max(0, ...all), pad = 0.05 * (b - a), to = { a: a - pad, b: b + pad };
  rows.forEach(([v, e], i) => d.e[e][v].forEach((q, j) => { to[`${i}.${j}`] = q; }));
  const small = Math.max(...rows.map(([v, e]) => Math.abs(d.e[e][v][0]))) < 1, two = z => z.toFixed(2).replace('-', '\u2212'), F = (x, tiny) => sgn(x, small || tiny ? two : f1);
  const tiny = q => Math.abs(q[0]) < 0.1;                                 // a second digit where one would read 0.0
  const svg = el.querySelector('svg'), yy = i => t + 22 + i * 40 + (i > 1 ? 18 : 0);
  svg.setAttribute('aria-label', rows.map(([v, e, n]) => `${n}: ${v} ${F(d.e[e][v][0], tiny(d.e[e][v]))}`).join('; '));
  tween(el, to, c => {
    const X = v => l + (v - c.a) / (c.b - c.a) * (W - l - r), step = niceStep((c.b - c.a) / (slim ? 3.2 : 4.4)), g = [];
    for (let v = Math.ceil(c.a / step) * step; v <= c.b + 1e-9; v += step) g.push(`<path d="M${X(v)} ${t}V${H - 24}" stroke="${Math.abs(v) < 1e-9 ? '#a9a497' : '#eceae4'}"/><text class="tick" x="${X(v)}" y="${H - 8}" text-anchor="middle">${Math.abs(v) < 1e-9 ? '0' : sgn(v, x => fd(x, step))}</text>`);
    rows.forEach(([v, e, n], i) => {
      const y = yy(i), col = v === 'nature' ? NATURE : SKYC, m = c[`${i}.0`];
      if (i % 2 === 0) g.push(`<text class="big" x="0" y="${y - 21}" style="fill:${v === 'nature' ? NATURE : '#2a6fa8'}">${v === 'nature' ? 'Nature' : 'Sky'}</text>`);
      g.push(`<text class="axis" x="0" y="${y + 4}" style="fill:${INK};font-size:13.5px">${n}</text><text class="num" x="${l - 12}" y="${y + 4}" text-anchor="end">${F(m, tiny(d.e[e][v]))}</text>`
        + `<path d="M${X(c[`${i}.1`])} ${y}H${X(c[`${i}.2`])}" stroke="${col}" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>`
        + (v === 'nature' ? `<circle cx="${X(m)}" cy="${y}" r="6" fill="${col}" stroke="#fff" stroke-width="1.6"/>` : `<rect x="${X(m) - 5.4}" y="${y - 5.4}" width="10.8" height="10.8" rx="1.5" fill="${col}" stroke="#fff" stroke-width="1.6"/>`));
    });
    svg.innerHTML = g.join('');
  });
  el.querySelector('.tb').innerHTML = `<table><tr><th>Rays of 100 regained (95% interval)</th><th>nature</th><th>sky</th></tr>${[['trees_full', 'Keep the trees'], ['half_removed', 'Halve the height']].map(([e, n]) => `<tr><td>${n}</td>${['nature', 'sky'].map(v => `<td>${iv(d.e[e][v], x => F(x, tiny(d.e[e][v])))}</td>`).join('')}</tr>`).join('')}</table>`;
}

// ------------------------------------------------------------------ a section through the new building
export function floors(el, d) {
  const slim = isSlim(el), W = slim ? 372 : 700, rowH = slim ? 30 : 33, top = 40, l = slim ? 26 : 66, bw = slim ? 278 : 470, maxF = 9, H = top + maxF * rowH + 40 + 2 * rowH + 34;
  frame(el, `<h4>What 100 rays reach, floor by floor</h4><p class="sub"></p><div class="legend"><span class="key"><i style="background:${NATURE}"></i>nature</span><span class="key"><i style="background:${SKYF}"></i>sky</span><span class="key"><i style="background:${REST}"></i>buildings and ground</span></div><svg role="img"></svg><details><summary>Table</summary><div class="tb"></div></details>`, W, H);
  el.querySelector('.sub').textContent = d.sub + (slim && d.rows.length > (d.cap === 'half' ? 3 : 6) ? (d.cap === 'half' ? ' Floor 5 exists only next to a station, floor 4 only within a quarter mile.' : ' Floors 8 and 9 exist only next to a station, floor 7 only within a quarter mile.') : '');
  const by = Object.fromEntries(d.rows.map(q => [q.floor, q])), other = Object.fromEntries(d.other.map(q => [q.floor, q])), to = {};
  for (let f = 1; f <= maxF; f++) { const q = by[f]; to[`w${f}`] = q ? 1 : 0; to[`n${f}`] = q ? q.nature : (el._cur?.[`n${f}`] ?? 30); to[`s${f}`] = q ? q.sky : (el._cur?.[`s${f}`] ?? 45); }
  const today = d.today.filter(q => q.floor <= 2), base = top + maxF * rowH, svg = el.querySelector('svg');
  svg.setAttribute('aria-label', d.rows.map(q => `floor ${q.floor}: nature ${f0(q.nature)}, sky ${f0(q.sky)}`).join('; '));
  tween(el, to, c => {
    const g = [`<text class="axis" x="${l + bw + 14}" y="${top - 22}">Kept trees</text><text class="axis" x="${l + bw + 14}" y="${top - 7}">add nature</text>`];
    const bar = (y, n, s, w, lab, note, id) => {
      const a = bw * n / 100 * w, b = bw * s / 100 * w, tot = bw * w;
      return `<g ${id ? `class="fl" data-f="${id}"` : ''}><rect x="${l}" y="${y + 1.5}" width="${tot}" height="${rowH - 3}" fill="${REST}"/><rect x="${l + a}" y="${y + 1.5}" width="${b}" height="${rowH - 3}" fill="${SKYF}"/><rect x="${l}" y="${y + 1.5}" width="${a}" height="${rowH - 3}" fill="${NATURE}"/>`
        + `<path d="M${l + a} ${y + 1.5}v${rowH - 3}M${l + a + b} ${y + 1.5}v${rowH - 3}" stroke="#fff" stroke-width="2"/>`
        + (w > 0.96 ? `<text class="num" x="${l + 10}" y="${y + rowH / 2 + 4.5}" style="fill:#fff">${f0(n)}</text><text class="num" x="${l + a + 9}" y="${y + rowH / 2 + 4.5}" style="fill:#12324f">${f0(s)}</text><text class="num" x="${l + bw - 9}" y="${y + rowH / 2 + 4.5}" text-anchor="end" style="fill:#4d4f53">${f0(100 - n - s)}</text>` : '')
        + `<text class="big" x="${l - 12}" y="${y + rowH / 2 + 5}" text-anchor="end">${lab}</text>${note || ''}</g>`;
    };
    const F = d.rows.length, ghost = maxF - F;
    if (ghost > 0) g.push(`<rect x="${l + 1}" y="${top + 1}" width="${bw - 2}" height="${ghost * rowH - 2}" fill="none" stroke="#cbbfae" stroke-dasharray="5 5"/><text class="axis" x="${l + bw / 2}" y="${top + ghost * rowH / 2 + 4}" text-anchor="middle" style="fill:#a39a89">${d.cap === 'half' ? 'left out at half height' : ''}</text>`);
    for (let f = 1; f <= maxF; f++) {
      if (c[`w${f}`] < 0.02) continue;
      const y = base - f * rowH, q = by[f], o = other[f], add = q && o ? (d.trees === 'kept' ? q.nature - o.nature : o.nature - q.nature) : null;
      g.push(bar(y, c[`n${f}`], c[`s${f}`], c[`w${f}`], f, add != null ? `<text class="num" x="${l + bw + 14}" y="${y + rowH / 2 + 4.5}" style="fill:${NATURE}">${sgn(add, f0)}</text>` : '', f));
    }
    const edge = [[d.cap === 'half' ? 5 : 8, 'next to the station'], [d.cap === 'half' ? 4 : 7, 'within a quarter mile']];
    if (!slim) for (const [f, s] of edge) if (by[f]) g.push(`<text class="tick" x="${l + bw + 52}" y="${base - f * rowH + (s[0] === 'n' && d.cap === 'full' ? 4 : rowH / 2 + 4)}">${s}</text>`);
    const x0 = slim ? 0 : l - 34; g.push(`<path d="M${x0} ${base + 1}H${W - 8}" stroke="${INK}" stroke-width="2"/>`);
    g.push(`<text class="big" x="${l}" y="${base + 30}">Homes around the stations today</text>`);
    today.forEach(q => g.push(bar(base + 40 + (2 - q.floor) * rowH, q.nature, q.sky, 1, q.floor, '', 't' + q.floor)));
    g.push(`<path d="M${x0} ${base + 41 + 2 * rowH}H${W - 8}" stroke="${INK}" stroke-width="2"/>`);
    svg.innerHTML = g.join('');
    svg.querySelectorAll('.fl').forEach(p => {
      const id = p.dataset.f, q = id[0] === 't' ? today.find(z => 't' + z.floor === id) : by[id];
      p._tip = () => q ? `<b>${id[0] === 't' ? 'Homes today' : 'New buildings'}, floor ${q.floor}</b><br>nature ${f1(q.nature)}, sky ${f1(q.sky)}, buildings and ground ${f1(100 - q.nature - q.sky)}<br><span style="color:#555d6a">${id[0] === 't' ? `mean of ${q.n} homes picked at random` : `mean of ${q.n} lots; half of them between ${f0(q.q25)} and ${f0(q.q75)} rays of nature`}</span>` : '';
    });
  }, 650);
  el.querySelector('.tb').innerHTML = `<table><tr><th>Floor</th><th>nature</th><th>sky</th><th>buildings, ground</th><th>lots</th></tr>${[...d.rows].reverse().map(q => `<tr><td>${q.floor}</td><td>${f1(q.nature)}</td><td>${f1(q.sky)}</td><td>${f1(100 - q.nature - q.sky)}</td><td>${q.n}</td></tr>`).join('')}${[...today].reverse().map(q => `<tr><td>today, floor ${q.floor}</td><td>${f1(q.nature)}</td><td>${f1(q.sky)}</td><td>${f1(100 - q.nature - q.sky)}</td><td>${q.n} homes</td></tr>`).join('')}</table>`;
}
