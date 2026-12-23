// The SB 79 zones around the five stations, drawn at their height limits. Loaded only when the map comes near the screen.
import { f1, sgn } from './charts.js';

const LIB = 'https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl';
const STYLES = ['https://tiles.openfreemap.org/styles/positron', 'https://tiles.openfreemap.org/styles/liberty'];
const BLANK = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#ebe8e1' } }] };
const EX = 3;                                                             // heights are drawn three times too tall, buildings included
const BAND = { '200 ft': ['#a2502f', 'within 200 ft', 95, 9], 'quarter mile': ['#cf8060', 'within a quarter mile', 75, 7], 'half mile': ['#e9b79f', 'within half a mile', 65, 6] };
const int = x => Math.round(x).toLocaleString('en-US');
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function initMap(stats, zones) {
  const names = Object.keys(stats.stations), box = document.querySelector('#map');
  document.querySelector('#mapkey').innerHTML = Object.values(BAND).map(([c, n, ft, fl]) => `<div><i style="background:${c}"></i>${ft} ft (${fl} floors), ${n}</div>`).join('') + `<div style="color:#7b838f;font-size:12px">heights drawn ${EX} times too tall</div>`;
  let map = null, sel = null, marks = {};
  const pick = name => { sel = name; card(); if (map) fly(); for (const [k, el] of Object.entries(marks)) el.classList.toggle('on', k === name); };

  function card() {
    const el = document.querySelector('#station');
    if (!sel) {
      el.innerHTML = `<p class="small">Pick a station. The number is how many lots this study could rebuild there.</p>` + names.map(n => `<button class="rowbtn" data-n="${n}"><b>${n}</b><span>${int(stats.stations[n].eligible)} of ${int(stats.stations[n].lots)} lots</span></button>`).join('');
      el.querySelectorAll('.rowbtn').forEach(b => b.addEventListener('click', () => pick(b.dataset.n)));
      return;
    }
    const s = stats.stations[sel], q = stats.change[`quarter|any|st:${sel}`], drop = Object.entries(s.dropped).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
    const words = { 'zoning allows no housing or commerce': 'zoned for something else', 'a building stands on more than one lot': 'a building across two lots', 'already as tall as the half-capacity building': 'already built that tall', 'no room for a building 8 m wide': 'too narrow to build on', 'smaller than 600 m2': 'smaller than 600 m²', 'larger than 2 ha': 'larger than 2 hectares', 'existing apartments or condominiums': 'apartments or condominiums' };
    const bar = (n, v, c = '') => `<div class="${c}"><span>${n}</span><em>${int(v)}</em><i style="width:${Math.max(0.6, 100 * v / s.lots)}%"></i></div>`;
    const p = (k, v) => sgn(q[k][v][0], x => x.toFixed(1).replace(/^-0\.0$/, '0.0').replace('-', '\u2212'));
    const extra = sel === 'San Antonio' ? '<p class="small">Only the Palo Alto side is counted; the rest of this zone is in Mountain View.</p>' : sel === 'Menlo Park' ? '<p class="small">No half-mile zone here: the city has fewer than 35,000 residents.</p>' : '';
    el.innerHTML = `<button class="back">&larr; all stations</button><h4>${sel}</h4>${extra}
      <p><b>${int(s.eligible)}</b> of ${int(s.lots)} lots in the zone could be rebuilt under the rules of this study. Trees cover ${Math.round(s.tree_cover)}% of them.</p>
      <div class="fun">${bar('can be rebuilt', s.eligible, 'ok')}${drop.map(([k, v]) => bar(words[k] || k, v)).join('')}</div>
      <p>With full-height buildings on a random quarter of all eligible lots, the ${int(s.measured)} buildings measured around this station change on average by <b>${p('full_removed', 'nature')}</b> rays of nature and <b>${p('full_removed', 'sky')}</b> of sky if the trees go, and by <b>${p('full_kept', 'nature')}</b> and <b>${p('full_kept', 'sky')}</b> if they stay.</p>
      <p class="small">Per 100 rays. 95% interval for the first number: ${f1(q.full_removed.nature[1])} to ${f1(q.full_removed.nature[2])}${q.tracts < 5 ? `, from only ${q.tracts} census tracts` : ''}.</p>`;
    el.querySelector('.back').addEventListener('click', () => pick(null));
  }
  card();

  await new Promise((ok, no) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: LIB + '.css' }), js = Object.assign(document.createElement('script'), { src: LIB + '.js', onload: ok, onerror: no });
    document.head.append(css, js);
  });
  let style = BLANK, basemap = false;
  for (const u of STYLES) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000), r = await fetch(u, { signal: ctl.signal }); clearTimeout(t);
      if (r.ok) { style = await r.json(); basemap = true; break; }
    } catch (e) { /* next style, or none */ }
  }
  const pts = zones.features.flatMap(f => f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.flatMap(p => p[0]));
  const bounds = [[Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]];
  // on a wide screen the railway runs from left to right (view to the north-east), on a phone from top to bottom
  const wide = () => box.clientWidth > 700, pad = () => wide() ? { top: 60, bottom: 60, right: 60, left: 390 } : { top: 34, bottom: 34, right: 40, left: 40 }, turn = () => wide() ? 38 : -28;
  map = new maplibregl.Map({ container: box, style, bounds, pitch: 46, bearing: turn(), maxPitch: 70, cooperativeGestures: true,
    attributionControl: { compact: true, customAttribution: 'Zones: <a href="https://mtc.ca.gov/">MTC</a>' } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  if (new URLSearchParams(location.search).has('debug')) window.__zmap = map;
  const mid = [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
  function fly(first) {
    const p = pad();
    if (!sel) {                                                           // the line of stations fills the free part of the map; its box would leave room at the corners
      const z = map.cameraForBounds(bounds, { padding: p, bearing: turn() }).zoom + (wide() ? 0.5 : 0.25);
      map.easeTo({ center: mid, zoom: z, pitch: 46, bearing: turn(), offset: [(p.left - p.right) / 2, 0], duration: REDUCE || first ? 0 : 1600 }); return;
    }
    // an offset, because a padding given to flyTo would stay on the map
    map.flyTo({ center: zones.stations[sel], zoom: (sel === 'Menlo Park' ? 14.8 : 14.1) - (wide() ? 0 : 0.6), pitch: 60, bearing: wide() ? 34 : -32, offset: [(p.left - p.right) / 2, 30], duration: REDUCE ? 0 : 2200 });
  }
  fly(true);
  map.on('load', () => {
    const layers = map.getStyle().layers, bl = layers.find(l => l['source-layer'] === 'building'), sym = layers.find(l => l.type === 'symbol')?.id;
    map.setLight({ anchor: 'viewport', position: [1.2, 210, 35], color: '#ffffff', intensity: 0.28 });
    for (const l of layers) if (l['source-layer'] === 'place') {          // the markers carry these names already
      try { const f = map.getFilter(l.id), no = ['!', ['in', ['get', 'name'], ['literal', names]]]; map.setFilter(l.id, f ? ['all', f, no] : no); } catch (e) { /* an older filter: leave it */ }
    }
    if (bl) {
      for (const l of layers) if (l['source-layer'] === 'building') map.setLayoutProperty(l.id, 'visibility', 'none');
      map.addLayer({ id: 'city', type: 'fill-extrusion', source: bl.source, 'source-layer': 'building', minzoom: 13, paint: { 'fill-extrusion-color': '#f7f5f0', 'fill-extrusion-opacity': 0.95,
        'fill-extrusion-height': ['*', EX, ['coalesce', ['get', 'render_height'], 5]], 'fill-extrusion-base': ['*', EX, ['coalesce', ['get', 'render_min_height'], 0]] } }, sym);
    }
    if (bl) map.addLayer({ id: 'rail', type: 'line', source: bl.source, 'source-layer': 'transportation', filter: ['all', ['==', ['get', 'class'], 'rail'], ['!', ['has', 'service']]], layout: { 'line-join': 'round' },
      paint: { 'line-color': '#16191f', 'line-opacity': 0.6, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 15, 3] } }, map.getLayer('city') ? 'city' : sym);
    map.addSource('zones', { type: 'geojson', data: zones });
    for (const b of ['half mile', 'quarter mile', '200 ft']) {
      map.addLayer({ id: 'f-' + b, type: 'fill', source: 'zones', filter: ['==', ['get', 'band'], b], paint: { 'fill-color': BAND[b][0], 'fill-opacity': 0.28 } }, sym);
      map.addLayer({ id: 'x-' + b, type: 'fill-extrusion', source: 'zones', filter: ['==', ['get', 'band'], b], paint: { 'fill-extrusion-color': BAND[b][0], 'fill-extrusion-opacity': 0.42, 'fill-extrusion-height': EX * BAND[b][2] * 0.3048, 'fill-extrusion-vertical-gradient': true } }, sym);
    }
    for (const n of names) {
      const el = Object.assign(document.createElement('button'), { className: 'stop', textContent: n }); el.addEventListener('click', e => { e.stopPropagation(); pick(n); });
      const first = names.indexOf(n) % 2 === 0, side = wide() ? (first ? 'u' : 'd') : first ? 'r' : 'l';      // on two sides in turn, so the labels never meet
      const [anchor, offset] = { u: ['bottom', [0, -13]], d: ['top', [0, 13]], r: ['left', [12, 0]], l: ['right', [-12, 0]] }[side];
      el.classList.add(side); marks[n] = el; new maplibregl.Marker({ element: el, anchor, offset }).setLngLat(zones.stations[n]).addTo(map);
    }
    box.dataset.ready = basemap ? 'map' : 'blank';
  });
}
