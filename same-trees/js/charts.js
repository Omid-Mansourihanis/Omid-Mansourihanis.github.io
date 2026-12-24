// The charts, drawn as SVG at the size they are shown.
export const $ = id => document.getElementById(id);
export const num = v => Math.round(v).toLocaleString('en-US'), one = v => (Math.round(v * 10) / 10).toFixed(1), pct = v => Math.round(v * 100) + '%', mil = v => (v / 1e6).toFixed(1);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const seen = new WeakMap(), ro = new ResizeObserver(l => { for (const e of l) { const f = seen.get(e.target); if (f && f.w !== Math.round(e.contentRect.width)) { f.w = Math.round(e.contentRect.width); f(); } } });
const live = (svg, f) => { const w = Math.round(svg.clientWidth); f.w = w; if (!seen.has(svg)) ro.observe(svg); seen.set(svg, f); if (w) f(); };
export function hint(x, y, html) { const t = $('tip2'); if (!html) { t.classList.remove('on'); return; } t.innerHTML = html; const w = t.offsetWidth, h = t.offsetHeight; t.style.transform = `translate(${Math.max(6, Math.min(innerWidth - w - 6, x + 14))}px,${y + h + 22 > innerHeight ? y - h - 10 : y + 16}px)`; t.classList.add('on'); }
const hover = (svg, find) => { const on = e => { const r = svg.getBoundingClientRect(), q = find(e.clientX - r.left, e.clientY - r.top); hint(e.clientX, e.clientY, q && q.html); svg.style.cursor = q && q.press ? 'pointer' : ''; return q; }; svg.onpointermove = on; svg.onpointerleave = () => hint(); svg.onclick = e => { const q = on(e); if (q && q.press) { hint(); q.press(); } }; };
const bar = (x, y, w, h, c, r = 3) => w <= 0 ? '' : `<path d="M${x} ${y}h${Math.max(w - r, 0)}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${-Math.max(w - r, 0)}z" fill="${c}"/>`;
const box = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${Math.max(w, 0)}" height="${h}" fill="${c}"/>`;

/* cases by plan, split by the estrato of the people */
export function plansChart(svg, rows, top, names) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, slim = w < 540, T = 30, B = 4, rh = (h - T - B) / rows.length, L = slim ? 0 : 232, R = 58, X = v => L + (w - L - R) * v / top, bh = slim ? 17 : 24;
    let o = box(L, 3, 13, 13, css('--plum')) + `<text x="${L + 19}" y="15">estrato 1 and 2</text>` + box(L + 146, 3, 13, 13, css('--petal')) + `<text x="${L + 165}" y="15">estrato 3 to 6</text>`;
    rows.forEach((r, i) => {
      const y = T + rh * i + (slim ? 24 : (rh - bh) / 2), a = X(r.cases * r.share_e12) - L, b = X(r.cases) - L;
      o += `<text x="${slim ? 0 : L - 12}" y="${slim ? y - 6 : y + bh / 2 + 5}" text-anchor="${slim ? 'start' : 'end'}">${names[r.plan]}</text>` + box(L, y, a - 1, bh, css('--plum')) + bar(L + a + 1, y, b - a - 1, bh, css('--petal')) + `<text x="${L + b + 8}" y="${y + bh / 2 + 6}" class="s">${num(r.cases)}</text>`;
    });
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o;
    svg.setAttribute('aria-label', rows.map(r => `${names[r.plan]}: ${num(r.cases)} cases, ${pct(r.share_e12)} in estrato 1 and 2`).join('. '));
    hover(svg, (x, y) => { const r = rows[Math.floor((y - T) / rh)]; return y > T && r && {html: `<b>${names[r.plan]}</b>${num(r.cases)} cases (${num(r.low)} to ${num(r.high)}), ${pct(r.share_e12)} of them in estrato 1 and 2. ${mil(r.adults_reached)} million adults get a new tree within 300 m.`}; });
  });
}

/* one version of the model: three plans */
export function worldChart(svg, d) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, slim = w < 480, L = slim ? 146 : 232, R = 60, rh = h / 3, top = Math.max(d.most, 1), X = v => (w - L - R) * v / top; let o = '';
    [[slim ? 'As planted' : 'As the city planted them', d.as_planted, '#d3aeda'], [slim ? 'Better corners' : 'Better corners, same localities', d.same_localities, css('--sun')], ['Anywhere in the city', d.most, '#fff']].forEach(([n, v, c], i) => {
      const y = rh * i + (rh - 22) / 2; o += `<text x="${L - 12}" y="${y + 16}" text-anchor="end">${n}</text>${bar(L, y, X(v), 22, c)}<text x="${L + X(v) + 8}" y="${y + 17}" class="s">${num(v)}</text>`;
    });
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o; svg.setAttribute('aria-label', `Cases prevented: as planted ${num(d.as_planted)}, better corners in the same localities ${num(d.same_localities)}, anywhere ${num(d.most)}`);
  });
}
/* all 24 versions: how much better corners bring, and how much of the gain the corner explains */
export function worldsChart(svg, rows, now, tell, press) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, L = 46, R = 12, T = 24, B = 46, X = v => L + 14 + (w - L - R - 28) * Math.log(v / 1.7) / Math.log(17 / 1.7), Y = v => T + (h - T - B) * (1 - v); let o = '';
    for (const v of [0, .5, 1]) o += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'zero'}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end" class="q">${v * 100}%</text>`;
    o += `<text x="0" y="12" class="q">Share of the gain that comes from the corner</text><text x="${w - R}" y="${Y(.5) + 19}" text-anchor="end" class="q">below this line the locality would matter more</text>`;
    for (const v of [2, 4, 8, 16]) o += `<text x="${X(v)}" y="${h - B + 20}" text-anchor="middle" class="q">${v}${v === 2 ? ' times' : ''}</text>`;
    o += `<text x="${w - R}" y="${h - 4}" text-anchor="end" class="q">Better corners compared with as planted</text>`;
    const at = rows.map(r => [X(r.same_localities / r.as_planted), Y(r.corner_share), r]).sort((a, b) => (a[2] === now) - (b[2] === now));
    for (const [x, y, r] of at) o += r === now ? `<circle cx="${x}" cy="${y}" r="9" fill="${css('--sun')}" stroke="${css('--plum')}" stroke-width="2"/>` : `<circle cx="${x}" cy="${y}" r="6" fill="#d3aeda" stroke="${css('--plum')}" stroke-width="1.5"/>`;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o; svg.setAttribute('aria-label', `24 versions of the model. Better corners bring ${one(Math.min(...rows.map(r => r.same_localities / r.as_planted)))} to ${one(Math.max(...rows.map(r => r.same_localities / r.as_planted)))} times as planted. The corner explains ${pct(Math.min(...rows.map(r => r.corner_share)))} to ${pct(Math.max(...rows.map(r => r.corner_share)))} of the gain.`);
    hover(svg, (x, y) => { let b = null, bd = 18; for (const q of at) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; b = q; } } return b && {html: tell(b[2]), press: () => press(b[2])}; });
  });
}

/* a limit per square: cases against the adults who get a tree */
export function capChart(svg, rows, planted) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, L = 52, R = 14, T = 28, B = 50, top = Math.max(...rows.map(r => r.cases)) * 1.08, X = v => L + (w - L - R) * (v - 1.5) / 4.3, step = top > 1300 ? 500 : 250, Y = v => T + (h - T - B) * (1 - v / top); let o = '';
    for (let v = 0; v <= top; v += step) o += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'zero'}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end" class="q">${num(v)}</text>`;
    for (const v of [2, 3, 4, 5]) o += `<text x="${X(v)}" y="${h - B + 20}" text-anchor="middle" class="q">${v}</text>`;
    o += `<text x="0" y="13" class="q">Cases prevented</text><text x="${w - R}" y="${h - 4}" text-anchor="end" class="q">Million adults with a new tree within 300 m</text>`;
    const p = rows.map(r => [X(r.adults_reached / 1e6), Y(r.cases), r]);
    o += `<polyline points="${p.map(q => q[0] + ',' + q[1]).join(' ')}" fill="none" stroke="${css('--plum')}" stroke-width="2.5"/>` + p.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="7" fill="${css('--plum')}" stroke="${css('--pale')}" stroke-width="2"/>`).join('');
    p.forEach((q, i) => { const c = q[2].cap; if (c === 100 && w < 420) return; o += c ? `<text x="${q[0]}" y="${q[1] + (c === 100 ? 28 : 27)}" text-anchor="middle" class="s">${c === 15 ? 'at most 15' : c}</text>` : `<text x="${q[0] - 12}" y="${q[1] + 5}" text-anchor="end" class="s">no limit</text>`; });
    const c = [X(planted.adults_reached / 1e6), Y(planted.cases)]; o += `<circle cx="${c[0]}" cy="${c[1]}" r="7.5" fill="${css('--sun')}" stroke="${css('--ink')}" stroke-width="2"/><text x="${c[0] + 14}" y="${c[1] + 5}">as planted</text>`;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o; svg.setAttribute('aria-label', rows.map(r => `${r.cap ? 'At most ' + r.cap : 'No limit'}: ${num(r.cases)} cases, ${mil(r.adults_reached)} million adults`).join('. '));
    hover(svg, (x, y) => { let b = null, bd = 22; for (const q of [...p, [...c, planted]]) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; b = q; } } if (!b) return null; const r = b[2]; return {html: `<b>${r === planted ? 'As the city planted them' : r.cap ? `At most ${r.cap} trees per square` : 'No limit'}</b>${num(r.cases)} cases, ${mil(r.adults_reached)} million adults with a new tree within 300 m${r.squares ? `, in ${num(r.squares)} squares` : ''}`}; });
  });
}

/* people who see a tree against cases given up */
export function viewChart(svg, rows, x0, people) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, L = 52, R = 14, T = 28, B = 46, X = v => L + (w - L - R) * v / .15, Y = v => T + (h - T - B) * (1 - v / 140); let o = '';
    for (const v of [0, 50, 100]) o += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'zero'}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end" class="q">${v}</text>`;
    for (const v of [0, .05, .1, .15]) o += `<text x="${X(v)}" y="${h - B + 20}" text-anchor="${v === .15 ? 'end' : 'middle'}" class="q">${Math.round(v * 100)}%</text>`;
    const p = rows.filter(r => r.cases_lost <= .15).map(r => [X(r.cases_lost), Y(r.people)]);
    o += `<text x="0" y="13" class="q">People who see each tree from home</text><path d="M${p.map(q => q.join(' ')).join('L')}" fill="none" stroke="${css('--plum')}" stroke-width="2.5"/>`;
    const x = X(x0), y = Y(people); o += `<line x1="${x}" x2="${x}" y1="${y}" y2="${Y(0)}" stroke="${css('--plum')}" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="9" fill="${css('--sun')}" stroke="${css('--ink')}" stroke-width="2"/><text x="${x > w - 90 ? x - 6 : x + 4}" y="${y - 17}" class="big" text-anchor="${x > w - 90 ? 'end' : 'start'}">${num(people)}</text>`;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o; svg.setAttribute('aria-label', `With ${(x0 * 100).toFixed(1)}% of the cases given up, ${num(people)} people see each tree from home`);
  });
}

/* new trees that make up for one felled, by locality */
export function lostChart(svg, rows) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, slim = w < 520, T = 46, B = 6, rh = (h - T - B) / rows.length, L = slim ? 150 : 236, R = 46, X = v => L + (w - L - R) * v / 3; let o = '';
    for (const v of [0, 1, 2, 3]) o += `<line x1="${X(v)}" x2="${X(v)}" y1="${T - 8}" y2="${h - B}" class="${v ? 'grid' : 'zero'}"/><text x="${X(v)}" y="${T - 14}" text-anchor="middle" class="q">${v}</text>`;
    o += `<line x1="${X(2)}" x2="${X(2)}" y1="${T - 8}" y2="${h - B}" stroke="${css('--ink')}" stroke-width="2" stroke-dasharray="5 4"/><text x="${X(2)}" y="12" text-anchor="middle" class="s">the city's rule</text><text x="0" y="${T - 14}" class="q">${slim ? 'New trees for one' : 'New trees that make up for one'}</text>`;
    rows.forEach((r, i) => {
      const y = T + rh * (i + .5), v = r.new_trees_for_one, bad = v > 2;
      o += `<text x="0" y="${y + 5}" class="${i ? '' : 's'}">${r.name}${slim ? '' : ` <tspan class="q">(${num(r.felled)}, ${num(r.planted)})</tspan>`}</text>`;
      o += r.felled ? `<line x1="${X(0)}" x2="${X(v)}" y1="${y}" y2="${y}" stroke="${css('--petal')}" stroke-width="2"/><circle cx="${X(v)}" cy="${y}" r="${bad || !i ? 7.5 : 6.5}" fill="${bad ? css('--sun') : css('--plum')}" stroke="${bad ? css('--ink') : '#fff'}" stroke-width="2"/><text x="${w}" y="${y + 5}" text-anchor="end" class="${bad || !i ? 's' : ''}">${v.toFixed(1)}</text>` : `<text x="${X(0) + 9}" y="${y + 5}" class="q">none felled</text>`;
    });
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o; svg.setAttribute('aria-label', rows.map(r => `${r.name}: ${r.felled ? r.new_trees_for_one.toFixed(1) : 'none felled'}`).join('. '));
    hover(svg, (x, y) => { const r = rows[Math.floor((y - T) / rh)]; return y > T && r && r.felled > 0 && {html: `<b>${r.name}</b>${num(r.felled)} felled, ${num(r.planted)} planted in 2025. In the model the felled ones cost ${one(r.lost)} cases and the new ones bring ${one(r.gained)}.`}; });
  });
}

/* trees nearby and free corners nearby, by estrato */
export function roomChart(svg, rows) {
  live(svg, () => {
    const w = svg.clientWidth, h = svg.clientHeight, slim = w < 480, L = slim ? 66 : 92, gap = slim ? 24 : 44, pw = (w - L - gap) / 2, T = 34, rh = (h - T) / rows.length, bh = 26; let o = '';
    [['trees_nearby', 'Trees now', 1190, css('--leaf')], ['free_corners_nearby', 'Free corners', 385, css('--plum')]].forEach(([k, name, top, c], j) => {
      const x0 = L + j * (pw + gap); o += `<text x="${x0}" y="14" class="s">${name}</text>`;
      rows.forEach((r, i) => { const y = T + rh * i + (rh - bh) / 2, v = (pw - 48) * r[k] / top; o += bar(x0, y, v, bh, c) + `<text x="${x0 + v + 7}" y="${y + 18}">${num(r[k])}</text>`; });
    });
    rows.forEach((r, i) => { o += `<text x="0" y="${T + rh * (i + .5) + 5}">${slim ? '' : 'Estrato '}${r.estrato}</text>`; });
    if (slim) o += '<text x="0" y="14" class="q">Estrato</text>';
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = o; svg.setAttribute('aria-label', rows.map(r => `Estrato ${r.estrato}: ${num(r.trees_nearby)} trees, ${num(r.free_corners_nearby)} free corners`).join('. '));
    hover(svg, (x, y) => { const r = rows[Math.floor((y - T) / rh)]; return y > T && r && {html: `<b>Estrato ${r.estrato}</b>${num(r.trees_nearby)} trees in the census and ${num(r.free_corners_nearby)} free corners within 300 m of the median adult. ${mil(r.adults)} million adults.`}; });
  });
}
