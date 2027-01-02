// Towers: twelve floors whose width is the value on that floor. Filled while at least half of the best floor is left.
const NS = 'http://www.w3.org/2000/svg', el = (tag, at = {}, into) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); into?.append(e); return e; };
export const last = v => { const m = Math.max(...v); let f = v.indexOf(m); while (f + 1 < v.length && v[f + 1] >= m / 2) f++; return f + 1; };
const W = 216, H = 25, GAP = 3, TOP = 18, BASE = TOP + 12 * (H + GAP);

export class Tower {
  constructor(svg, { color, unit, name, guess }) {
    Object.assign(this, { svg, unit, name, mark: 0, open: !guess }); svg.setAttribute('viewBox', `0 0 ${W + 70} ${BASE + 10}`); svg.style.setProperty('--c', color); svg.replaceChildren(); el('line', { x1: 24, x2: W + 24, y1: BASE, y2: BASE, class: 'base' }, svg);
    this.rows = Array.from({ length: 12 }, (_, i) => { const g = el('g', { class: 'row' }, svg), y = BASE - (i + 1) * (H + GAP); el('rect', { class: 'hit', x: 0, y, width: W + 70, height: H + GAP }, g); const bar = el('rect', { class: 'bar', y, height: H, x: 24, width: W }, g), t = el('text', { class: 'nr', x: 17, y: y + 18, 'text-anchor': 'end' }, g), v = el('text', { class: 'val', x: W + 32, y: y + 18 }, g); t.textContent = i + 1; if (guess) g.addEventListener('click', () => { if (!this.open) guess(this, i + 1); }); return { g, bar, v }; });
    this.flag = el('path', { class: 'flag', visibility: 'hidden' }, svg); svg.classList.toggle('blank', !!guess);
  }
  set(v, label = this.unit) { this.v = v; if (this.open) this.show(label); return last(v); }
  show(label = this.unit) {
    this.open = true; this.svg.classList.remove('blank'); const m = Math.max(...this.v), l = last(this.v); this.rows.forEach(({ g, bar, v }, i) => { const w = Math.max(2, this.v[i] / m * W); bar.style.width = w + 'px'; bar.style.x = 24 + (W - w) / 2 + 'px'; g.classList.toggle('kept', i < l); g.classList.toggle('nil', this.v[i] < m / 90); v.textContent = label(this.v[i]); });
    this.svg.setAttribute('aria-label', `${this.name}. Floor 1: ${label(this.v[0])}, floor 4: ${label(this.v[3])}, floor 8: ${label(this.v[7])}, floor 12: ${label(this.v[11])}. Lasts to floor ${l}${l === 12 ? ' or higher' : ''}.`); if (this.mark) this.guess(this.mark); return l;
  }
  guess(f) { this.mark = f; const y = BASE - f * (H + GAP) - GAP / 2; this.flag.setAttribute('d', `M14,${y}H${W + 34}`); this.flag.setAttribute('visibility', 'visible'); }
}
