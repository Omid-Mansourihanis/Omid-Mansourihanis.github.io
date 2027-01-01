// The last panel: pick a city, click a place on its map, and the street is built there from the model.
import { City, along } from './city.js';
import { Atlas } from './atlas.js';
import { walk } from './walk.js';
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, read = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };

export async function start(root, first, page, places) {
  const base = 'data/four', $ = id => document.getElementById(id), [city] = await Promise.all([City.open(base, read), document.fonts?.load('800 20px Overpass')]), tract = new Map(places.tracts.map((t, i) => [i, places.neighborhoods.find(n => n.id === t.id)]));
  const names = city.m.cities, order = names.map((_, i) => i).filter(i => places.average?.[names[i]]).sort((a, b) => places.average[names[a]].today - places.average[names[b]].today); let stage = null, view = null, busy = false, last = null;

  // ---------------------------------------------------------------- the sign with the cities
  const guide = $('guide'); guide.innerHTML = order.map(i => `<button type="button" data-city="${i}"><span>${names[i]}</span><b>${Math.round(places.average[names[i]].today)}</b></button>`).join('');
  const rows = [...guide.querySelectorAll('button')], plate = $('plate'), tip = $('here'), say = t => { plate.textContent = t; };
  const atlas = new Atlas($('map'), city, places, base, {
    over: i => rows.forEach(b => b.classList.toggle('on', +b.dataset.city === i)), city: choose, pick, miss: () => say('Click closer to a street.'),
    hover(h, p) { tip.hidden = !h; if (!h) return; const s = city.streets[h.k]; tip.textContent = s.name || 'A street without a name'; tip.style.transform = `translate(${Math.min(Math.max(p[0], 90), atlas.W - 90)}px,${p[1] < 80 ? p[1] + 26 : p[1] - 46}px) translateX(-50%)`; },
  });
  rows.forEach(b => { const i = +b.dataset.city; b.onclick = () => choose(i); b.onpointerenter = () => { if (atlas.open < 0) { atlas.over = i; atlas.draw(); } }; b.onpointerleave = () => { if (atlas.open < 0) { atlas.over = -1; atlas.draw(); } }; });
  function choose(i) {
    const a = places.average[names[i]]; root.classList.toggle('open', i >= 0); rows.forEach(b => { b.hidden = i >= 0 && +b.dataset.city !== i; b.classList.remove('on'); }); $('cities').hidden = $('zin').hidden = $('zout').hidden = $('search').hidden = i < 0; tip.hidden = true;
    $('ask').textContent = i < 0 ? 'Choose a city first.' : 'Now click a place on a street.'; say(i < 0 ? 'Windows that can see you, on an average sidewalk.' : `Windows that can see you on an average sidewalk. Leaves hide you from ${Math.round(100 * (1 - a.today / a.possible))}% of all that could.`);
    if (i >= 0) $('streets').innerHTML = [...new Set(city.streets.filter(s => s.city === i && s.counted && s.name).map(s => s.name))].sort().map(n => `<option value="${n.replace(/"/g, '&quot;')}">`).join(''); $('find').value = ''; return atlas.choose(i);
  }
  choose(-1); $('cities').onclick = () => { choose(-1); rows[0]?.focus({ preventScroll: true }); }; $('zin').onclick = () => atlas.zoom(1.8); $('zout').onclick = () => atlas.zoom(1 / 1.8);
  $('find').onchange = e => { const n = e.target.value.trim().toLowerCase(); if (!n) return; const L = city.streets.map((s, k) => [s, k]).filter(([s]) => s.city === atlas.open && s.counted && s.name.toLowerCase() === n).sort((a, b) => b[0].length - a[0].length); if (!L.length) return say('No street of that name on this map.'); const [s, k] = L[0], q = city.line(k, s.length / 2, 110); e.target.blur(); pick({ k, s: s.length / 2, at: along(s.P, s.length / 2), L: q.P }); };

  // ---------------------------------------------------------------- the place in 3D, with the same controls as at the top
  function second() {
    stage = first.cloneNode(true); stage.removeAttribute('id'); stage.classList.remove('inside', 'still'); stage.classList.add('mine'); stage.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); stage.querySelectorAll('input[name=lift]').forEach(b => { b.name = 'lift2'; b.checked = b.value === '0'; }); stage.querySelector('header').innerHTML = '<p class="blade"></p><p class="where"></p>'; const next = stage.querySelector('.s-next'); next.textContent = 'Back to the map'; next.classList.add('main'); next.disabled = false; next.onclick = back; stage.setAttribute('aria-label', 'The street you picked'); root.append(stage); view = walk(stage, page, { real: true });
  }
  async function pick(h) {
    if (busy) return; busy = true; root.classList.add('busy'); const s = city.streets[h.k], name = s.name || 'A street without a name'; atlas.hover = null; atlas.mark = h; tip.hidden = true; say(`Building ${name} from laser scans …`); atlas.draw();
    try {
      const [D] = await Promise.all([city.place(h.k, h.s, { page }), atlas.move({ x: h.at[0], y: h.at[1], k: Math.max(atlas.v.k, .85), keep: true }, calm ? 0 : 650)]); if (!stage) second(); stage.hidden = false; $('atlas').hidden = true; const n = tract.get(s.tract), t = view.$('nr');
      stage.querySelector('.blade').textContent = name; stage.querySelector('.where').textContent = n && n.streets >= 8 ? `${names[s.city]}. On an average street of this neighborhood, ${n.today < 5 ? 'fewer than five' : Math.round(n.today)} windows can see you${n['nature in windows'] > 0 ? `, and nature fills ${Math.round(100 * n['nature in windows'])}% of their view` : ''}.` : `${names[s.city]}.`; t.textContent = view.stage ? `${name}.` : 'This browser cannot draw the street in 3D. The counts still work.';
      const at = Math.round(D.start / 2), from = calm ? at : Math.max(0, at - 14); view.show(D, { as: 'walk', start: from, label: `Drawing of ${name} in ${names[s.city]} with its houses and trees. Lines run from every window that can see the person on the sidewalk.` }); if (!calm) view.go(at, 6); last = h; stage.querySelector('.s-next').focus({ preventScroll: true });
    } catch (e) { console.error(e); say('This place could not be loaded. Please try another one.'); }
    busy = false; root.classList.remove('busy');
  }
  function back() { stage.hidden = true; $('atlas').hidden = false; $('ask').textContent = 'Pick the next place.'; say('Click another street, or choose another city.'); atlas.size(); if (last) atlas.move({ x: last.at[0], y: last.at[1], k: .5, keep: true }, 500); $('map').focus({ preventScroll: true }); }
  function visit(n) {                                  // a neighborhood from the chart above: its city opens, close to it
    const i = names.indexOf(n.city); if (i < 0) return; if (stage && !stage.hidden) back(); choose(i); atlas.around(places.tracts.find(t => t.id === n.id).shape); const b = n.box.map(v => v / 10), k = Math.min((atlas.W * .55) / (b[2] - b[0] + 200), (atlas.H * .8) / (b[3] - b[1] + 200), 1.1), c = atlas.centre; atlas.move({ k, x: (b[0] + b[2]) / 2 - (c[0] - atlas.W / 2) / k, y: (b[1] + b[3]) / 2 + (c[1] - atlas.H / 2) / k, keep: true }, 1100); $('ask').textContent = 'Now click a street in this neighborhood.';
  }
  return { city, atlas, choose, pick, back, visit, get view() { return view; } };
}
