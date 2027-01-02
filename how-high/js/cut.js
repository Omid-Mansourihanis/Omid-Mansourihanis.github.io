// The cut through the street, drawn to scale: your floor on the left, the trees and the person in front of it.
import { ROOM } from './place.js';
const NS = 'http://www.w3.org/2000/svg', S = 10, X0 = 92, Y0 = 388, X = v => X0 + v * S, Y = v => Y0 - v * S, END = 50;
const el = (tag, at = {}, into) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); into?.append(e); return e; };
const soft = P => { let d = `M${P[0]}`; for (let i = 1; i < P.length - 1; i++) d += `Q${P[i]} ${(P[i][0] + P[i + 1][0]) / 2},${(P[i][1] + P[i + 1][1]) / 2}`; return d + `L${P.at(-1)}`; };

export class Cut {
  constructor(svg, pick) {
    this.svg = svg; svg.replaceChildren(); this.back = el('g', {}, svg); this.beam = el('polygon', { class: 'beam' }, svg); this.trees = el('g', {}, svg); this.seen = el('path', { class: 'seen' }, svg); this.tower = el('g', { class: 'tower' }, svg); this.sight = el('line', { class: 'sight' }, svg); this.her = el('g', { class: 'her' }, svg); this.note = el('text', { class: 'note', 'text-anchor': 'end' }, svg);
    el('path', { d: 'M-4.5,-3 Q-4,-13 0,-14 Q4,-13 4.5,-3 Z' }, this.her); el('circle', { cx: 0, cy: -16, r: 2.3 }, this.her); el('path', { d: 'M-1.6,-3 V0 M1.6,-3 V0', class: 'leg' }, this.her);
    this.floors = Array.from({ length: 12 }, (_, i) => { const g = el('g', { class: 'floor' }, this.tower); el('rect', { x: X(-8), y: Y(3 * i + 3), width: 80, height: 30 }, g); el('text', { x: X(-6.6), y: Y(3 * i + .9), 'text-anchor': 'middle' }, g).textContent = i + 1; g.addEventListener('click', () => pick(i + 1)); return g; });
    this.pane = el('line', { class: 'pane', x1: X(0), x2: X(0) }, this.tower); this.you = el('g', { class: 'you' }, this.tower);
  }

  place(P) {
    const C = this.C = P.data.cut.slice(0, END + 1), g = this.back; g.replaceChildren(); this.trees.replaceChildren(); this.P = P;
    const line = C.map((c, i) => [X(i), Y(c[0])]); line.push([X(END), Y(C[END][0])]); const houses = []; for (let i = 0, a = -1; i <= C.length; i++) { const on = i < C.length && C[i][3] > 2.5; if (on && a < 0) a = i; if (!on && a >= 0) { if (i - a > 2) houses.push([a, i]); a = -1; } }
    for (const [a, b] of houses) { const h = Math.max(...C.slice(a, b).map(c => c[0] + c[3])), lo = Math.min(...C.slice(a, b).map(c => c[0])); el('path', { class: 'house', d: `M${X(a)},${Y(lo - .4)}V${Y(h - .9)}L${X((a + Math.min(b, END)) / 2)},${Y(h + .5)}L${X(Math.min(b, END))},${Y(h - .9)}V${Y(lo - .4)}Z` }, g); }
    el('path', { class: 'soil', d: `M${X(-9)},${Y(C[0][0])}L${line.map(p => p.join()).join('L')}V${Y(-3.6)}H${X(-9)}Z` }, g);
    for (let i = 0, a = -1; i <= C.length; i++) {                  // crowns: runs of metres with leaves
      const on = i < C.length && C[i][1] > 2; if (on && a < 0) a = i; if (on || a < 0) continue; const R = C.slice(a, i), m = a + R.reduce((k, c, j) => c[1] > R[k][1] ? j : k, 0) + .5, top = [[X(a - .7), Y(R[0][0] + (R[0][1] + R[0][2]) / 2)], ...R.map((c, j) => [X(a + j + .5), Y(c[0] + c[1])]), [X(Math.min(i + .7, END + 1)), Y(R.at(-1)[0] + (R.at(-1)[1] + R.at(-1)[2]) / 2)]], low = [top.at(-1), ...R.map((c, j) => [X(a + j + .5), Y(c[0] + Math.min(c[2], c[1] - .6))]).reverse(), top[0]];
      const gz = C[Math.min(Math.floor(m), END)][0]; el('line', { class: 'trunk', x1: X(m), x2: X(m), y1: Y(gz), y2: Y(gz + Math.max(1.5, R.reduce((s, c) => s + c[2], 0) / R.length + 1)) }, this.trees); el('path', { class: 'crown', d: soft(top) + soft(low).replace('M', 'L') + 'Z' }, this.trees); a = -1;
    }
    C.forEach((c, i) => { if (c[4] > .6) el('rect', { class: 'hedge', x: X(i), width: S, y: Y(c[0] + Math.min(c[4], 4)), height: Math.min(c[4], 4) * S, rx: 3 }, this.trees); });
  }

  // floor, sitting or not, height of the sill, and the person: metres ahead, and what you see of her
  draw({ floor, sit, sill }, ahead, state) {
    const z = ROOM.floor * (floor - 1), C = this.C, e = sit ? [-ROOM.back, z + ROOM.sit] : [-.3, z + ROOM.stand], lo = sit ? (sill - ROOM.sit) / ROOM.back : -3.6, hi = sit ? (ROOM.head - ROOM.sit) / ROOM.back : 1.1, at = (s, x) => e[1] + s * (x - e[0]);
    let hit = END; for (let x = 0; x <= END; x += .25) if (at(lo, x) <= C[Math.min(END, Math.floor(x))][0]) { hit = x; break; }
    const P = [[e[0], e[1]], [hit, Math.max(at(lo, hit), C[Math.min(END, Math.floor(hit))][0])]]; if (hit < END) for (let x = Math.ceil(hit); x <= END; x++) P.push([x, C[x][0]]); let up = END; if (at(hi, END) > 41) up = e[0] + (41 - e[1]) / hi; if (up < END) P.push([END, 41]); P.push([up, at(hi, up)]);
    this.beam.setAttribute('points', P.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')); this.seen.setAttribute('d', hit < END ? 'M' + [[hit, C[Math.floor(hit)][0]], ...C.map((c, i) => [i, c[0]]).filter(([i]) => i > hit), [END, C[END][0]]].map(([x, y]) => `${X(x)},${Y(y)}`).join('L') : '');
    this.floors.forEach((f, i) => f.classList.toggle('on', i + 1 === floor)); this.pane.setAttribute('y1', Y(z + (sit ? sill : .9))); this.pane.setAttribute('y2', Y(z + ROOM.head)); const [x, y] = [X(e[0]), Y(z)]; this.you.innerHTML = sit ? `<path d="M${x - 10},${y}v-5h12v5M${x - 10},${y - 3}v-11"/><path class="body" d="M${x - 5},${y - 6}v-5h0M${x - 5},${y - 6}h6v6"/><circle cx="${x - 4}" cy="${y - 13}" r="2.6"/>` : `<path class="body" d="M${x - 2},${y}v-12"/><circle cx="${x - 2}" cy="${y - 15}" r="2.6"/>`;
    const k = Math.min(END, Math.max(0, Math.floor(ahead))), hz = C[k][0], on = state === 'seen'; this.her.setAttribute('transform', `translate(${X(ahead).toFixed(1)},${Y(hz).toFixed(1)})`); this.her.classList.toggle('gone', !on); this.sight.setAttribute('visibility', on ? 'visible' : 'hidden'); this.sight.setAttribute('x1', X(e[0])); this.sight.setAttribute('y1', Y(e[1])); this.sight.setAttribute('x2', X(ahead)); this.sight.setAttribute('y2', Y(hz + 1.5));
    const n = this.note, feet = Math.round(hit / .3048 / 5) * 5; n.textContent = !sit ? '' : hit < END ? (feet < 5 ? 'Over the sill, the whole street is in view' : `Over the sill, the ground begins at ${feet} feet`) : 'Over the sill, no ground within 160 feet'; n.setAttribute('x', X(END) - 10); n.setAttribute('y', Y(-2.7));
  }
}
