/* The charts, drawn as SVG at the size they are shown. */
const num = v => Math.round(v).toLocaleString('en-US'), $ = id => document.getElementById(id);

/* every open lot near the building: how far it is, and how many people live near it */
export function trade(fig, {list, base, at, good, side}, {over, press}) {
  const svg = fig.querySelector('svg'), w = svg.clientWidth || 360, h = svg.clientHeight || 130, L = 1, R = 10, T = 16, B = 20;
  const top = Math.max(base.people, ...list.map(l => l.people), 50) * 1.04, X = m => L + 6 + (w - L - R - 6) * m / 2000, Y = v => h - B - (h - T - B) * v / top;
  const l0 = Y(base.people), best = at ? list.reduce((b, l) => Math.hypot(l.x - at.x, l.y - at.y) < 60 && (!b || l.people < b.people) ? l : b, null) : null;
  let o = `<line x1="${L}" x2="${w}" y1="${h - B}" y2="${h - B}" class="ax"/>`;
  for (const m of w < 390 ? [500, 1000, 2000] : [500, 1000, 1500, 2000]) o += `<text x="${X(m)}" y="${h - 4}" text-anchor="${m === 2000 ? 'end' : 'middle'}">${m === 2000 ? '2 km away' : m === 1000 ? '1 km' : m === 1500 ? '1.5 km' : m + ' m'}</text>`;
  o += list.map(l => `<circle cx="${X(l.d).toFixed(1)}" cy="${Y(l.people).toFixed(1)}" r="${l.good ? 3 : 2.4}" class="${l.good ? 'g' : ''}"/>`).join('');
  o += `<line x1="${L}" x2="${w}" y1="${l0}" y2="${l0}" class="now"/><rect x="${L}" y="${l0 - 5}" width="10" height="10" class="me"/><text x="${w}" y="${l0 < 22 ? l0 + 16 : l0 - 6}" text-anchor="end" class="b">${num(base.people)} here</text>`;
  if (best) { const x = X(best.d), y = Y(best.people), r = x > w - 70; o += `<circle cx="${x}" cy="${y}" r="7" class="at"/><text x="${r ? x - 12 : x + 12}" y="${Math.min(y + 4, h - B - 5)}" text-anchor="${r ? 'end' : 'start'}" class="b">${num(best.people)}</text>`; }
  o += '<circle r="7" class="hi" visibility="hidden"/>';
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o;
  svg.setAttribute('aria-label', `${list.length} open lots within 2 km. ${num(base.people)} people live within 500 meters of the first spot${good ? `, ${num(good.people)} of a good lot ${num(good.d)} meters away` : ''}.`);
  fig.querySelector('figcaption').innerHTML = list.length ? `<b>${list.length === 1 ? 'One open lot' : num(list.length) + ' open lots'} within 2 km.</b> The lower the dot, the fewer neighbors. Press one to try it.` : `<b>No open lot of ${side} m within 2 km.</b> The land around is built up, wet, protected or taken.`;
  const hi = svg.querySelector('.hi'), near = e => { const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bd = 26; for (const l of list) { const d = Math.hypot(X(l.d) - x, Y(l.people) - y); if (d < bd) { bd = d; b = l; } } return b; };
  svg.onpointermove = e => { const l = near(e); hi.setAttribute('visibility', l ? 'visible' : 'hidden'); if (l) { hi.setAttribute('cx', X(l.d)); hi.setAttribute('cy', Y(l.people)); } svg.style.cursor = l ? 'pointer' : ''; over(l); };
  svg.onpointerleave = () => { hi.setAttribute('visibility', 'hidden'); over(null); }; svg.onclick = e => { const l = near(e); if (l) press(l); };
}

/* ---------- small helpers ---------- */
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const seen = new WeakMap(), ro = new ResizeObserver(l => { for (const e of l) { const f = seen.get(e.target); if (f && f.w !== Math.round(e.contentRect.width)) { f.w = Math.round(e.contentRect.width); f(); } } });
const live = (svg, f) => { seen.set(svg, f); f.w = Math.round(svg.clientWidth); if (f.w) f(); ro.observe(svg); };
export function hint(x, y, html) { const t = $('tip2'); if (!html) { t.classList.remove('on'); return; } t.innerHTML = html; const w = t.offsetWidth, h = t.offsetHeight; t.style.transform = `translate(${Math.max(6, Math.min(innerWidth - w - 6, x + 14))}px,${y + h + 22 > innerHeight ? y - h - 10 : y + 16}px)`; t.classList.add('on'); }
export const clean = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const hover = (svg, find) => { const on = e => { const r = svg.getBoundingClientRect(), q = find(e.clientX - r.left, e.clientY - r.top); hint(e.clientX, e.clientY, q && q.html); svg.style.cursor = q && q.press ? 'pointer' : ''; return q; }; svg.onpointermove = on; svg.onpointerleave = () => hint(); svg.onclick = e => { const q = on(e); if (q && q.press) { hint(); q.press(); } }; };

/* as placed, then on good lots: one row for each setting of the model */
export function lotChart(svg, rows, area) {
  const names = {100: 'Close to today\'s markets', 50: 'Halfway', 0: 'Cheapest places'};
  live(svg, () => {
    const d = rows.filter(r => r.area === area), w = svg.clientWidth, h = svg.clientHeight, T = 8, B = 26, rh = (h - T - B) / 3, X = v => 6 + (w - 18) * v / 540; let o = '';
    for (const v of [0, 100, 200, 300, 400, 500]) o += `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${h - B}" class="${v ? 'grid' : 'zero'}"/><text x="${X(v)}" y="${h - 7}" text-anchor="${v ? 'middle' : 'start'}" class="q">${v}</text>`;
    const spots = [];
    [100, 50, 0].forEach((r, i) => {
      const a = d.find(q => q.rule === r && q.sites_are === 'as placed'), b = d.find(q => q.rule === r && q.sites_are === 'a good lot nearby'), y = T + rh * i + rh * .6, A = X(a.people_per_site_built), Bx = X(b.people_per_site_built);
      o += `<text x="${X(0) + 8}" y="${T + rh * i + 19}" class="s">${names[r]}</text>`;
      o += `<rect x="${X(a.built_low)}" width="${X(a.built_high) - X(a.built_low)}" y="${y - 5}" height="10" rx="5" fill="${css('--ink')}" opacity=".15"/><rect x="${X(b.built_low)}" width="${X(b.built_high) - X(b.built_low)}" y="${y - 5}" height="10" rx="5" fill="${css('--mark')}" opacity=".25"/>`;
      o += `<line x1="${A - 9}" x2="${Bx + 11}" y1="${y}" y2="${y}" stroke="${css('--ink')}" stroke-width="2"/><circle cx="${A}" cy="${y}" r="7.5" fill="#fff" stroke="${css('--ink')}" stroke-width="2.5"/><circle cx="${Bx}" cy="${y}" r="8.5" fill="${css('--mark')}" stroke="#fff" stroke-width="2"/>`;
      o += `<text x="${A}" y="${y - 14}" text-anchor="middle" class="big">${num(a.people_per_site_built)}</text><text x="${Math.max(Bx, X(0) + 16)}" y="${y + 30}" text-anchor="middle" class="big">${num(b.people_per_site_built)}</text>`;
      spots.push([y, a, b, names[r]]);
    });
    svg.innerHTML = o; svg.setAttribute('aria-label', spots.map(([, a, b, n]) => `${n}: ${num(a.people_per_site_built)} people per site as placed, ${num(b.people_per_site_built)} on good lots nearby`).join('. '));
    hover(svg, (x, y) => { const q = spots.find(s => Math.abs(s[0] - y) < rh * .5); return q && {html: `<b>${q[3]}</b>As placed ${num(q[1].people_per_site_built)} (${num(q[1].built_low)} to ${num(q[1].built_high)}), on good lots ${num(q[2].people_per_site_built)} (${num(q[2].built_low)} to ${num(q[2].built_high)}). With people spread evenly over blocks ${num(q[1].people_per_site_even)} and ${num(q[2].people_per_site_even)}. Half of the sites move ${num(q[2].median_move_m)} m or less.`}; });
  });
}

/* estimates with intervals beside a line of no difference */
export function forest(svg, rows, {min, max, ref, ticks, show}) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, slim = w < 520, L = slim ? 4 : Math.min(230, w * .34), R = slim ? 10 : 118, B = 28, rh = (h - B) / rows.length, X = v => L + (w - L - R) * (v - min) / (max - min); let o = '';
    for (const t of ticks) o += `<line x1="${X(t)}" x2="${X(t)}" y1="0" y2="${h - B}" class="${t === ref ? 'zero' : 'grid'}"/><text x="${X(t)}" y="${h - 8}" text-anchor="middle" class="q">${t < 0 ? '\u2212' + -t : t}</text>`;
    rows.forEach((r, i) => {
      const y = rh * (i + (slim ? .7 : .5)), sure = r.lo > ref || r.hi < ref, c = sure ? css('--mark') : css('--ink');
      o += `<text x="${slim ? L : 0}" y="${slim ? rh * i + 19 : y + 5}" class="s"${w < 310 ? ' style="font-size:14px"' : ''}>${r.name}</text><text x="${w}" y="${slim ? rh * i + 19 : y + 5}" text-anchor="end"${sure ? ' style="font-weight:700"' : ''}>${show(r)}</text>`;
      o += `<line x1="${X(r.lo)}" x2="${X(r.hi)}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><rect x="${X(r.v) - 6.5}" y="${y - 6.5}" width="13" height="13" fill="${sure ? c : '#fff'}" stroke="${sure ? '#fff' : c}" stroke-width="${sure ? 2 : 2.5}"/>`;
    });
    svg.innerHTML = o; svg.setAttribute('aria-label', rows.map(r => `${r.name}: ${show(r)}`).join('. '));
  });
}

/* how the count falls with the distance a site may move */
export function farChart(svg, rows) {
  const names = {100: 'Close to today\'s markets', 50: 'Halfway', 0: 'Cheapest places'}, ink = {100: '#0e2f27', 50: '#2f6d59', 0: '#58907d'}, D = [0, 250, 500, 1000, 1500, 2000];
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, L = 34, R = 12, T = 14, B = 28, X = m => L + (w - L - R) * m / 2000, Y = v => T + (h - T - B) * (1 - v / 400); let o = '';
    for (const v of [0, 100, 200, 300, 400]) o += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'zero'}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end" class="q">${v}</text>`;
    for (const m of w < 310 ? [0, 1000, 2000] : w < 420 ? [0, 500, 1000, 2000] : [0, 500, 1000, 1500, 2000]) o += `<text x="${X(m)}" y="${h - 7}" text-anchor="${m === 2000 ? 'end' : m ? 'middle' : 'start'}" class="q">${m ? num(m) + ' m' : 'stays'}</text>`;
    const at = r => D.map(m => rows.find(q => q.area === 'US' && q.rule === r && q.meters === m));
    for (const r of [0, 50, 100]) { const p = at(r); o += `<path d="M${p.map(q => X(q.meters).toFixed(1) + ' ' + Y(q.people_per_site).toFixed(1)).join('L')}" fill="none" stroke="${ink[r]}" stroke-width="3" stroke-linejoin="round"/>` + p.map(q => `<circle cx="${X(q.meters)}" cy="${Y(q.people_per_site)}" r="4.5" fill="${ink[r]}" stroke="${css('--pale')}" stroke-width="2"/>`).join(''); }
    const a = at(100), c = at(0); const say = w > 560 ? [`${names[100]}, ${num(a[0].people_per_site)} at first`, `Halfway setting, ${num(at(50)[0].people_per_site)}, falls almost the same way`] : [names[100], `${num(a[0].people_per_site)} at first`, `Halfway setting, ${num(at(50)[0].people_per_site)}`];
    o += say.map((t, i) => `<text x="${X(250) + 12}" y="${Y(300) - 8 - 19 * (say.length - 1 - i)}"${i ? '' : ' class="s"'}>${t}</text>`).join('') + `<text x="${X(0) + 6}" y="${Y(w > 440 ? 62 : 12)}" class="s">${names[0]}, ${num(c[0].people_per_site)}</text>`;
    o += `<text x="${X(500) + 10}" y="${Y(a[2].people_per_site) - 8}" class="big" style="fill:${css('--mark')}">${num(a[2].people_per_site)}</text><text x="${X(2000)}" y="${Y(a[5].people_per_site) - 14}" text-anchor="end" class="big" style="fill:${css('--mark')}">${num(a[5].people_per_site)}</text><line class="x" y1="${T}" y2="${h - B}" stroke="${css('--ink')}" stroke-width="1" visibility="hidden"/>`;
    svg.innerHTML = o; svg.setAttribute('aria-label', [100, 50, 0].map(r => `${names[r]}: ` + at(r).map(q => `${num(q.people_per_site)} at ${q.meters} m`).join(', ')).join('. '));
    const line = svg.querySelector('.x'), leave = () => line.setAttribute('visibility', 'hidden');
    hover(svg, x => { const m = D.reduce((b, d) => Math.abs(X(d) - x) < Math.abs(X(b) - x) ? d : b, 0), i = D.indexOf(m); line.setAttribute('x1', X(m)); line.setAttribute('x2', X(m)); line.setAttribute('visibility', 'visible'); return {html: `<b>${m ? 'Up to ' + num(m) + ' m' : 'As placed'}</b>` + [100, 50, 0].map(r => { const q = at(r)[i]; return `${names[r]}: ${num(q.people_per_site)} (${num(q.low)} to ${num(q.high)})`; }).join('<br>')}; }); svg.addEventListener('pointerleave', leave);
  });
}

/* one dot for every building, by the people within 500 m of it; buildings with nobody near stand apart at the left */
export function novaChart(svg, list, press) {
  const order = ['Loudoun', 'Prince William', 'Fairfax', 'Manassas'], share = [.44, .22, .2, .14];
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, small = w < 600, B = 28, across = small ? 5 : 7; let r = small ? 3.1 : 4.6, zero, X, rows;
    const stack = () => { zero = across * 2 * r + (small ? 12 : 26); X = v => zero + (w - zero - 12) * Math.sqrt(v / 3300); let top = 0, fits = true;
      rows = order.map((n, k) => {
        const d = list.filter(q => q[0] === n).sort((a, b) => a[2] - b[2]), rh = (h - B) * share[k], base = top + rh - 10, put = []; let none = 0;
        for (const q of d) {
          if (q[2] < .5) { put.push([r + none % across * 2 * r, base - r - Math.floor(none / across) * 2 * r]); none++; continue; }
          const x = X(q[2]) + (q[2] < 1 ? r : 0); let y = base - r; for (let ok = false; !ok;) { ok = true; for (const p of put) if (Math.abs(p[0] - x) < 2 * r && (p[0] - x) ** 2 + (p[1] - y) ** 2 < (2 * r) ** 2 * .98) { y = p[1] - Math.sqrt((2 * r) ** 2 - (p[0] - x) ** 2) - .01; ok = false; } } put.push([x, y]);
        }
        if (put.some(p => p[1] - r < top || (p[0] + r > w - 185 && p[1] - r < top + 43))) fits = false; const row = {n, d, put, top, rh, base}; top += rh; return row;
      }); return fits; };
    while (!stack() && r > 1.7) r -= .2;
    let o = ''; const spots = [], says = [];
    for (const v of small ? [100, 500, 1000, 2000, 3000] : [10, 50, 100, 250, 500, 1000, 1500, 2000, 2500, 3000]) o += `<line x1="${X(v)}" x2="${X(v)}" y1="0" y2="${h - B}" class="grid"/><text x="${X(v)}" y="${h - 7}" text-anchor="middle" class="q">${num(v)}</text>`;
    o += `<line x1="${X(0)}" x2="${X(0)}" y1="0" y2="${h - B}" class="zero"/><text x="${small ? 0 : across * r}" y="${h - 7}" text-anchor="${small ? 'start' : 'middle'}" class="q">none</text>`;
    rows.forEach(({n, d, put, top, rh, base}) => {
      const mean = d.reduce((s, q) => s + q[2], 0) / d.length, med = d.length % 2 ? d[d.length >> 1][2] : (d[d.length / 2 - 1][2] + d[d.length / 2][2]) / 2; put.forEach((p, i) => spots.push([...p, d[i]]));
      o += put.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r - .5}" fill="${css('--ink')}" opacity=".62"/>`).join('');
      o += `<line x1="${X(mean)}" x2="${X(mean)}" y1="${base - Math.min(rh * .6, 62)}" y2="${base + 5}" stroke="${css('--mark')}" stroke-width="3"/><line x1="${X(med)}" x2="${X(med)}" y1="${base - 2}" y2="${base + 8}" stroke="${css('--ink')}" stroke-width="3"/>`;
      o += `<text x="${w}" y="${top + 20}" text-anchor="end" class="s">${n}, ${d.length} buildings</text><text x="${w}" y="${top + 39}" text-anchor="end">average ${num(mean)}, median ${num(med)}</text>`; says.push(`${n}: ${d.length} buildings, average ${num(mean)}, median ${num(med)}`);
    });
    svg.innerHTML = o + `<circle class="hi" r="${r + 2.5}" fill="none" stroke="${css('--mark')}" stroke-width="2.5" visibility="hidden"/>`; svg.setAttribute('aria-label', 'People within 500 meters of each building. ' + says.join('. ')); const hi = svg.querySelector('.hi');
    hover(svg, (x, y) => { let b = null, bd = 16; for (const s of spots) { const q = Math.hypot(s[0] - x, s[1] - y); if (q < bd) { bd = q; b = s; } } hi.setAttribute('visibility', b ? 'visible' : 'hidden'); if (b) { hi.setAttribute('cx', b[0]); hi.setAttribute('cy', b[1]); } return b && {html: `<b>${clean(b[2][1] || 'Data center without a name')}</b>${b[2][0]}, ${num(b[2][2])} people within 500 m`, press: () => press(b[2])}; });
  });
}

/* counties: buildings above, neighbors below */
export function pairs(box, counties) {
  const by = k => [...counties].sort((a, b) => b[k] - a[k]).slice(0, 5), all = [...new Set([...by(2), ...by(3)])].sort((a, b) => b[2] - a[2]), mb = Math.max(...all.map(c => c[2])), mp = Math.max(...all.map(c => c[3]));
  box.innerHTML = all.map(c => `<div><b>${c[0]}, ${c[1]}</b><span><i style="--w:${c[2] / mb * 100}%"></i>${num(c[2])} building${c[2] > 1 ? 's' : ''}</span><span><i class="p" style="--w:${c[3] / mp * 100}%"></i>${num(c[3])} people</span></div>`).join('');
}
