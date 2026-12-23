/* Two drawings that the 3D scene lays flat on the ground: the street around a bench, and the ring with its name. */
import {inside} from './data.js';
export const HALF = 41;                                  // metres from the middle to the edge of the street drawing
const SHORT = {STREET: 'ST', AVENUE: 'AV', BOULEVARD: 'BLVD', ROAD: 'RD', PARKWAY: 'PKWY', PLACE: 'PL', DRIVE: 'DR', HIGHWAY: 'HWY', SQUARE: 'SQ', PLAZA: 'PLZ', EXPRESSWAY: 'EXPY', TURNPIKE: 'TPKE', CONCOURSE: 'CONC'};
export const roadName = t => t.toUpperCase().split(' ').map(w => SHORT[w] || w).join(' ');
const path = (g, rings) => { g.beginPath(); for (const a of rings) { for (let i = 0; i < a.length; i += 2) g[i ? 'lineTo' : 'moveTo'](a[i], a[i + 1]); g.closePath(); } };

export function street(m, s, size, words, yaw = 0) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), k = size / (2 * HALF);
  g.fillStyle = '#dfe0e2'; g.fillRect(0, 0, size, size); g.setTransform(k, 0, 0, -k, size / 2, size / 2);
  const a = (s.look - s.conv) * Math.PI / 180, ux = Math.sin(a), uy = Math.cos(a), vx = -uy, vy = ux;     // u: from the road to the bench
  if (size > 600) { g.strokeStyle = 'rgb(60 70 110 / .13)'; g.lineWidth = .07; g.beginPath();
    for (let q = -60; q <= 60; q += 1.524) for (const [px, py, dx, dy] of [[ux * q, uy * q, vx, vy], [vx * q, vy * q, ux, uy]]) { g.moveTo(px - dx * 60, py - dy * 60); g.lineTo(px + dx * 60, py + dy * 60); }
    g.stroke(); }
  const by = n => m.floor.filter(f => f.c === n);
  for (const [n, col] of [[3, '#a6cf73'], [4, '#6fb2e8'], [5, '#b09a8c']]) for (const f of by(n)) { path(g, f.rings); g.fillStyle = col; g.fill('evenodd'); }
  for (const f of by(1)) { path(g, f.rings); g.strokeStyle = '#f7f7f6'; g.lineWidth = .8; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#929aab'; g.fill('evenodd'); }
  if (words && s.on && s.curb) lettering(g, m, s, by(1), ux, uy, vx, vy, yaw);
  if (size > 600) for (const [x, y] of m.trunks) { g.save(); g.translate(x, y); g.rotate(Math.atan2(vy, vx)); g.fillStyle = '#8d7a6c'; g.fillRect(-.75, -.75, 1.5, 1.5); g.restore(); }
  g.shadowColor = 'rgb(28 36 88 / .62)'; g.shadowBlur = 2.4 * k; g.fillStyle = '#8b90a8';
  for (const b of m.solids) if (!b.deck) { path(g, b.rings); g.fill('evenodd'); }
  return c;
}
/* the name of the street, painted on the roadway like a bus lane sign, where a full line of it fits. yaw: where the picture is first seen from */
function lettering(g, m, s, roads, ux, uy, vx, vy, yaw) {
  const t = roadName(s.on), H = 2.6, S = 1.36 * H / 10, e = yaw * Math.PI / 180, w = ux * -Math.sin(e) + uy * -Math.cos(e) >= 0 ? 1 : -1;
  g.font = '800 10px Overpass, Arial, sans-serif'; const L = g.measureText(t).width * S, ok = (x, y) => Math.hypot(x, y) < 39 && roads.some(r => inside(r.rings, x, y));
  let best = null;
  for (let off = 2.6; off < 9; off += .6) for (let sh = -27; sh <= 27; sh += 1.5) {
    const cx = -ux * (s.curb + off) + vx * sh, cy = -uy * (s.curb + off) + vy * sh; let n = 0;
    for (let i = -4; i <= 4; i++) for (const j of [-1.6, 0, 1.6]) n += ok(cx + vx * i / 4 * (L / 2 + .7) + ux * j, cy + vy * i / 4 * (L / 2 + .7) + uy * j);
    const score = -Math.abs(Math.abs(sh) - 13) * .01 - Math.abs(off - 4.4) * .02; if (n === 27 && (!best || score > best[0])) best = [score, cx, cy];
  }
  if (!best) return;
  const wx = ux * w, wy = uy * w, dx = wy, dy = -wx;            // w: up the letters, d: along the line
  g.save(); g.translate(best[1], best[2]); g.transform(dx * S, dy * S, -wx * S, -wy * S, 0, 0);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgb(255 255 255 / .93)'; g.fillText(t, 0, .8); g.restore();
}

/* the ring around the disc: compass, address, number. The strip runs from north over west, so that it reads from outside */
export function ring(s, W = 4096, H = 160) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), X = az => ((720 - az + s.conv) % 360) / 360 * W;
  g.fillStyle = '#fbfbfa'; g.fillRect(0, 0, W, H); g.fillStyle = '#1c2a52';
  for (let a = 0; a < 360; a += 5) { const l = a % 90 ? a % 15 ? .1 : .17 : .24; g.fillRect(X(a) - 1.5 * W / 4096, 0, 3 * W / 4096, H * l); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const say = (t, a, size, w) => { g.font = `${w} ${size * H}px Overpass, Arial, sans-serif`; const x = X(a), l = g.measureText(t).width, max = W * .2; g.save(); g.translate(x, H * .62); if (l > max) g.scale(max / l, 1); g.fillText(t, 0, 0); g.restore(); if (x < l / 2 || x > W - l / 2) g.fillText(t, x + (x < W / 2 ? W : -W), H * .62); };
  for (const [t, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) say(t, a, .56, 800);
  const where = (s.addr || s.on || 'New York').toUpperCase();
  say(where, 135, .42, 800); say(s.cd.toUpperCase(), 45, .42, 800); say(where, 315, .42, 800); say(s.id, 225, .42, 800);
  return c;
}
