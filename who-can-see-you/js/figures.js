// The two drawings under the street.
const luck = s => () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 14) >>> 0) / 4294967296; }, FT = .3048;

// A cut through a street, to scale: 25 units are one metre.
export function drawCut(svg, step, arms) {
  const X = m => 25 * m, Y = z => 338 - 25 * z, leaves = step ? Math.max(arms[step] * FT, 2.44) : 2.5, hedge = step ? 3 * FT : 1.85, wall = 7, me = [29.4, 1.5], mid = 16.4, out = [];
  const inCrown = (x, z) => z > leaves && ((x - mid) / 3.9) ** 2 + ((z - 6.2) / 4.5) ** 2 < 1, inHedge = (x, z) => x > 10.2 && x < 11.8 && z < hedge;
  out.push(`<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3f60"/><stop offset=".62" stop-color="#5d7f97"/><stop offset=".9" stop-color="#e8b28c"/></linearGradient></defs><rect width="880" height="338" fill="url(#g)"/><rect y="338" width="880" height="62" fill="#34444f"/><path d="M${X(7)} 338h${X(5)}v6h-${X(5)}zM${X(15.2)} 338h${X(2.6)}v6h-${X(2.6)}zM${X(31)} 338h${X(4.2)}v6h-${X(4.2)}z" fill="#5f8a5c"/><path d="M${X(12.2)} 338h${X(2.8)}v6h-${X(2.8)}zM${X(28)} 338h${X(2.8)}v6h-${X(2.8)}z" fill="#c3ccd2"/>`);
  out.push(`<path d="M0 ${Y(9.7)}H${X(wall)}V338H0z" fill="#c9bfae"/><path d="M0 ${Y(9.7)}H${X(wall + .35)}v-7H0z" fill="#6c5a56"/><path d="M0 ${Y(3.1)}H${X(wall)}M0 ${Y(6.2)}H${X(wall)}" stroke="#a79c8b" stroke-width="2"/><path d="M${X(32.6)} 338V${Y(5.2)}l${X(1.7)} -30 60 42V338z" fill="#8c97a0"/>`);
  const r = luck(4), leaf = (x, z, c, s) => { const a = r() * 6.28, u = Math.cos(a) * s, v = Math.sin(a) * s; return `<path d="M${(X(x) - u).toFixed(1)} ${(Y(z) - v).toFixed(1)}L${(X(x) + v * .55).toFixed(1)} ${(Y(z) - u * .55).toFixed(1)}L${(X(x) + u).toFixed(1)} ${(Y(z) + v).toFixed(1)}L${(X(x) - v * .55).toFixed(1)} ${(Y(z) + u * .55).toFixed(1)}z" fill="${c}"/>`; }, tones = ['#3f7a52', '#4d8a58', '#69a062', '#8bb56b', '#2f6447'];
  out.push(`<path d="M${X(mid - .2)} 338L${X(mid - .1)} ${Y(Math.max(leaves + 1.4, 3))}h${X(.2)}L${X(mid + .2)} 338z" fill="#6f6157"/>`);
  for (let i = 0; i < 640; i++) { const x = mid + (r() * 2 - 1) * 3.9, z = 6.2 + (r() * 2 - 1) * 4.5, c = tones[r() * 5 | 0]; const p = leaf(x, z, c, 11 + r() * 6); if (inCrown(x, z - .15)) out.push(p); }
  for (let i = 0; i < 90; i++) { const x = 10.2 + r() * 1.6, z = r() * 1.85, p = leaf(x, z, tones[(r() * 2 | 0) * 4], 10); if (z < hedge) out.push(p); }
  const seen = [];
  [1.5, 4.6, 7.7].forEach(z0 => {
    let crown = 0, low = 0, first = 0; const n = 600, L = Math.hypot(me[0] - wall, me[1] - z0); for (let i = 1; i < n; i++) { const x = wall + (me[0] - wall) * i / n, z = z0 + (me[1] - z0) * i / n, a = inCrown(x, z), b = inHedge(x, z); if (a) crown += L / n; if (b) low += L / n; if ((a || b) && !first) first = i / n; }
    const open = crown <= 3 && low <= 1.5; seen.push(open); const P = f => [X(wall + (me[0] - wall) * f).toFixed(1), Y(z0 + (me[1] - z0) * f).toFixed(1)];
    out.push(open ? `<path d="M${P(0)}L${P(1)}" stroke="#ffd27a" stroke-width="3" fill="none"/>` : `<path d="M${P(0)}L${P(first + .05)}" stroke="#7fdca4" stroke-width="3" fill="none"/><path d="M${P(first + .05)}L${P(1)}" stroke="#d6f5e2" stroke-width="1.6" stroke-dasharray="2 8" fill="none"/>`);
    out.push(`<rect x="${X(wall) - 11}" y="${Y(z0) - 18}" width="15" height="36" fill="${open ? '#ffd27a' : '#7fdca4'}" stroke="#13293d" stroke-width="2"/>`);
  });
  const x = X(me[0]); out.push(`<path d="M${x - 7} 338v-25q0 -10 7 -10t7 10v25z" fill="#fff"/><circle cx="${x}" cy="${Y(1.62)}" r="5.6" fill="#fff"/>`);
  out.push(`<path d="M${X(mid + 1.3)} 338V${Y(leaves)}m-7 0h14m-14 ${(25 * leaves).toFixed(1)}h14" stroke="#fff" stroke-width="2.2" fill="none"/><text x="${X(13)}" y="378" fill="#fff" font-size="21" font-weight="700">${step ? `leaves from ${arms[step]} feet` : 'leaves as today'}</text><text x="${X(11.9)}" y="378" text-anchor="end" fill="#fff" font-size="21" font-weight="700">${step ? 'hedge 3 feet' : 'hedge'}</text>`);
  svg.innerHTML = out.join(''); svg.setAttribute('aria-label', `Cut through a street. ${step ? `Hedges at 3 feet, leaves from ${arms[step]} feet.` : 'Plants as they are today.'} ${['Ground floor', 'Second floor', 'Third floor'].map((n, i) => `${n}: ${seen[i] ? 'sees the person' : 'hidden by leaves'}`).join('. ')}.`);
}

// One small window for every window that could see a person: lit if it does, green if leaves are in the way.
export function drawPair(box) {
  const D = JSON.parse(document.getElementById('pair-data').textContent), out = []; let y = 0;
  for (const [name, all, now] of D) {
    out.push(`<text x="0" y="${y + 20}" font-size="20" font-weight="700" fill="#13293d">${name}</text>`); y += 34;
    for (let i = 0; i < all; i++) { const c = i % 12, r = i / 12 | 0, u = c * 45, v = y + r * 46, lit = i < now; out.push(`<rect x="${u + 1}" y="${v + 1}" width="33" height="36" rx="2" fill="${lit ? '#ffd27a' : '#5fae82'}" stroke="#13293d" stroke-width="2"/>${lit ? `<path d="M${u + 17.5} ${v + 1}v36M${u + 1} ${v + 17}h33" stroke="#13293d" stroke-width="1.6"/>` : ''}`); }
    y += Math.ceil(all / 12) * 46 + 26;
  }
  out.push(`<g font-size="17" fill="#13293d"><rect x="1" y="${y - 6}" width="16" height="17" fill="#ffd27a" stroke="#13293d" stroke-width="2"/><text x="26" y="${y + 9}">sees a person</text><rect x="161" y="${y - 6}" width="16" height="17" fill="#5fae82" stroke="#13293d" stroke-width="2"/><text x="186" y="${y + 9}">hidden by leaves</text></g>`);
  box.innerHTML = `<svg viewBox="0 0 540 ${y + 18}" aria-hidden="true">${out.join('')}</svg>`;
}
