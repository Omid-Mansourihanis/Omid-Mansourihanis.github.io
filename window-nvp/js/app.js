// Window NVP explorer: subsidized and senior housing in four cities next to Stanford, with comparison buildings.
// Static page: everything is read from data/ and drawn in the browser. No server, no API key.

const STYLE_URLS = ['https://tiles.openfreemap.org/styles/positron', 'https://tiles.openfreemap.org/styles/liberty'];
const BLANK_STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f3f1ec' } }] };
const CITIES = ['East Palo Alto', 'Menlo Park', 'Palo Alto', 'Redwood City'];
const T_COL = '#1b64be', C_COL = '#7d8590', INK = '#16191f', HOVER_COL = '#e8590c', VIEW_COL = '#c0392b';
const FLOOR_H = 3, SLAB_H = 2.7;
const GREEN = ['#f2f9ee', '#d2edc8', '#a6db9a', '#6fc276', '#37a259', '#15783b', '#00441b'];
const BLUE = ['#f2f7fc', '#d3e4f3', '#a9cbe8', '#77aad6', '#4a86c0', '#255f9f', '#0b3c73'];
const MEAS = {
  nvp: { label: 'Window NVP', lower: 'window NVP', axis: 'window NVP', col: 'nvp', ramp: GREEN, max: 0.8 },
  can: { label: 'Trees and water only', lower: 'NVP from trees, shrubs and water only', axis: 'NVP, trees and water only', col: 'nvp_canopy', ramp: GREEN, max: 0.8 },
  fru: { label: 'Window frustum', lower: 'NVP inside the window frustum', axis: 'NVP inside the frustum', col: 'nvp_frustum', ramp: GREEN, max: 0.8 },
  sky: { label: 'Sky', lower: 'sky share', axis: 'sky share', col: 'sky', ramp: BLUE, max: 0.6 },
};
// what a ray of a window view reaches: codes 0 to 7 of views.json
const VCLS = [['other', '#d4d4d4'], ['trees and shrubs', '#2e9e4f'], ['lawn or low plants', '#9ccf7a'], ['water', '#2c7fb8'],
  ['buildings', '#7d7f83'], ['ground', '#b9ad9f'], ['sky', '#a9cbe8'], ['far', '#e4e4e4']];
const VLEGEND = [['trees and shrubs', [1]], ['lawn or low plants', [2]], ['water', [3]], ['sky', [6]], ['buildings', [4]], ['ground', [5]], ['other', [0, 7]]];
const NS = 'http://www.w3.org/2000/svg';
const DATA_V = '2026-12-23b';   // raise when data/ changes, so browsers never mix old and new files
const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EMPTY = { type: 'FeatureCollection', features: [] };

const $ = (s, root = document) => root.querySelector(s);
const ok = x => x != null && !Number.isNaN(x);
const f1 = x => ok(x) ? Number(x).toFixed(1) : 'n/a';
const f2 = x => ok(x) ? Number(x).toFixed(2) : 'n/a';
const f3 = x => ok(x) ? Number(x).toFixed(3) : 'n/a';
const s3 = x => ok(x) ? (x > 0 ? '+' : '') + Number(x).toFixed(3) : 'n/a';
const pct = x => ok(x) ? Math.round(x * 100) + '%' : 'n/a';
const int = x => ok(x) ? Math.round(x).toLocaleString('en-US') : 'n/a';
const avg = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const groupName = b => b.g === 't' ? 'subsidized or senior housing' : 'comparison building';
const facing = az => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((az % 360) + 360) % 360 / 45) % 8];

const state = { meas: 'nvp', group: 'all', floor: 'all', tilt: '3d', sel: null, selFloor: 1, win: null, mode: 'flat', view: null, yaw: 0, pitch: 0.38, basemap: true };
let map, blds, walls, stats, roofs = null, views = null, viewsPromise = null, hoverId = null, viewFeat = null;
const byId = new Map(), posOf = new Map(), posKey = new Map();

main().catch(err => { console.error(err); setStatus('The page could not load its data: ' + err.message, 'warn'); });

async function main() {
  const [style, B, W, S] = await Promise.all([pickStyle(), getJSON(`data/buildings.json?v=${DATA_V}`),
    getJSON(`data/walls.json?v=${DATA_V}`), getJSON(`data/stats.json?v=${DATA_V}`)]);
  blds = B; walls = W; stats = S;
  if (stats.footprints) roofs = await getJSON(`data/footprints.json?v=${DATA_V}`).catch(() => null);
  for (const b of blds) { byId.set(b.id, b); b.mean = {}; for (const k of Object.keys(MEAS)) b.mean[k] = avg(b[k]); posOf.set(b.id, []); }
  for (let i = 0; i < walls.n; i++) { posOf.get(walls.b[i]).push(i); posKey.set(`${walls.lon[i]},${walls.lat[i]},${walls.az[i]}`, i); }
  setRampMax();
  renderTiles(); renderLegend(); buildFly(); bindControls(); fillText(); drawCharts(); renderChecks(); renderGallery(); bindViewer(); bindLightbox();
  map = new maplibregl.Map({
    container: 'map', style, bounds: bboxOf(blds), fitBoundsOptions: { padding: mapPadding() }, maxZoom: 19.5, maxPitch: 70,
    attributionControl: { compact: true, customAttribution: 'Buildings &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &middot; LiDAR: USGS 3DEP &middot; Housing: HUD &middot; Contains modified Copernicus Sentinel data 2023' },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  if (new URLSearchParams(location.search).has('debug')) window.__wnvp = { map, state, byId };
  map.on('load', () => {
    addLayers(); bindMap();
    setStatus(`Click a building to see its windows floor by floor and the view from one window on each floor. Zoom in to see the walls in 3D: each slab is one window position on one floor.`
      + (state.basemap ? '' : ' The basemap could not be loaded, so only the buildings are drawn.'));
    openFromHash();
  });
  window.addEventListener('hashchange', openFromHash);
}

async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(`${u} (HTTP ${r.status})`); return r.json(); }

async function pickStyle() {
  for (const u of STYLE_URLS) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(u, { signal: ctl.signal }); clearTimeout(t);
      if (r.ok) return await r.json();
    } catch (e) { /* try the next style */ }
  }
  state.basemap = false;
  return BLANK_STYLE;
}

function setStatus(msg, kind = '') { const el = $('#status'); el.textContent = msg; el.className = 'status ' + kind; }

function bboxOf(list) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of list) { if (b.lon < x0) x0 = b.lon; if (b.lat < y0) y0 = b.lat; if (b.lon > x1) x1 = b.lon; if (b.lat > y1) y1 = b.lat; }
  return [[x0, y0], [x1, y1]];
}

function mapPadding() {
  if (window.innerWidth > 820) return { left: 440, right: 50, top: 50, bottom: 50 };
  return { left: 20, right: 20, top: 30, bottom: Math.round(window.innerHeight * 0.52) + 20 };
}

// the colour scale ends at the 95th percentile of the window values, rounded up to 0.1
function setRampMax() {
  for (const [k, M] of Object.entries(MEAS)) {
    const v = walls[k].flat().sort((a, b) => a - b);
    if (!v.length) continue;
    M.max = Math.min(1, Math.max(0.3, Math.ceil(v[Math.floor(0.95 * (v.length - 1))] / 10) / 10));
  }
}

// ---------------- colour helpers ----------------
const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb2hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const fade = h => rgb2hex(hex2rgb(h).map(v => v + (236 - v) * 0.78));
function rampStops(k, faded = false) { const M = MEAS[k], n = M.ramp.length; return M.ramp.flatMap((c, j) => [M.max * j / (n - 1), faded ? fade(c) : c]); }
function rampColor(k, v) {
  const M = MEAS[k], n = M.ramp.length, t = Math.max(0, Math.min(1, (v ?? 0) / M.max)) * (n - 1), j = Math.min(n - 2, Math.floor(t)), u = t - j;
  const A = hex2rgb(M.ramp[j]), B = hex2rgb(M.ramp[j + 1]);
  return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * u)).join(',')})`;
}
const floorKey = () => state.floor === 'all' ? 'all' : state.floor;

// ---------------- map ----------------
function buildingFeatures() {
  return { type: 'FeatureCollection', features: blds.map(b => {
    const p = { id: b.id, g: b.g === 't' ? 0 : 1 };
    for (const k of Object.keys(MEAS)) {
      p[`${k}_all`] = b.mean[k];
      for (const f of [1, 2, 3]) if (b[k].length >= f) p[`${k}_${f}`] = b[k][f - 1];
      if (b[k].length >= 4) p[`${k}_4`] = avg(b[k].slice(3));
    }
    return { type: 'Feature', id: b.id, geometry: { type: 'Point', coordinates: [b.lon, b.lat] }, properties: p };
  }) };
}

// One slab per window position and floor: as wide as the wall that belongs to the position, 1 m deep across the
// wall line (the window point is 0.5 m outside it), from the floor to 0.3 m below the next one.
function facadeFeatures() {
  const F = [];
  for (let i = 0; i < walls.n; i++) {
    const lat = walls.lat[i], lon = walls.lon[i], a = walls.az[i] * Math.PI / 180, hw = walls.w[i] / 2;
    const nx = Math.sin(a), ny = Math.cos(a), tx = Math.cos(a), ty = -Math.sin(a);
    const kx = 1 / (111320 * Math.cos(lat * Math.PI / 180)), ky = 1 / 110574;
    const c = (s, d) => [lon + (tx * s + nx * d) * kx, lat + (ty * s + ny * d) * ky];
    const ring = [c(-hw, -0.8), c(hw, -0.8), c(hw, 0.2), c(-hw, 0.2), c(-hw, -0.8)];
    const g = byId.get(walls.b[i]).g === 't' ? 0 : 1;
    for (let f = 0; f < walls.nvp[i].length; f++) {
      F.push({ type: 'Feature', id: i * 64 + f, geometry: { type: 'Polygon', coordinates: [ring] },
        properties: { i, b: walls.b[i], f: f + 1, g, nvp: walls.nvp[i][f] / 100, can: walls.can[i][f] / 100, fru: walls.fru[i][f] / 100,
          sky: walls.sky[i][f] / 100, lo: f * FLOOR_H, hi: f * FLOOR_H + SLAB_H } });
    }
  }
  return { type: 'FeatureCollection', features: F };
}

function selIds() {
  const b = state.sel; if (!b) return null;
  const t = b.g === 't' ? b : byId.get(b.m[0]);
  return [t.id, ...t.m];
}

function facadeColor() {
  const k = state.meas, vivid = ['interpolate', ['linear'], ['get', k], ...rampStops(k)], ids = selIds();
  const base = ids ? ['case', ['in', ['get', 'b'], ['literal', ids]], vivid, ['interpolate', ['linear'], ['get', k], ...rampStops(k, true)]] : vivid;
  return ['case', ['boolean', ['feature-state', 'hover'], false], HOVER_COL, ['boolean', ['feature-state', 'view'], false], VIEW_COL, base];
}
function pointColor() { return ['interpolate', ['linear'], ['coalesce', ['get', `${state.meas}_${floorKey()}`], 0], ...rampStops(state.meas)]; }
function groupFilter() { return state.group === 'all' ? null : ['==', ['get', 'g'], state.group === 't' ? 0 : 1]; }
function facadeFilter() {
  const f = ['all'], g = groupFilter();
  if (g) f.push(g);
  if (state.floor === '4') f.push(['>=', ['get', 'f'], 4]); else if (state.floor !== 'all') f.push(['==', ['get', 'f'], +state.floor]);
  return f.length > 1 ? f : null;
}
function pointFilter() {
  const f = ['all'], g = groupFilter();
  if (g) f.push(g);
  if (state.floor !== 'all') f.push(['has', `nvp_${state.floor}`]);
  return f.length > 1 ? f : null;
}

function addLayers() {
  const layers = map.getStyle().layers || [];
  const firstSymbol = layers.find(l => l.type === 'symbol')?.id;
  for (const l of layers) if (l.type === 'fill-extrusion') map.setLayoutProperty(l.id, 'visibility', 'none');
  const bl = layers.find(l => l['source-layer'] === 'building');
  if (roofs) {           // the measured buildings themselves, up to the top of their top floor
    map.addSource('roofs', { type: 'geojson', data: roofs });
    map.addLayer({ id: 'roofs', type: 'fill-extrusion', source: 'roofs', minzoom: 14,
      paint: { 'fill-extrusion-color': '#e4e3dd', 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 1 } });
  } else if (bl) {
    map.addLayer({ id: 'context-3d', type: 'fill-extrusion', source: bl.source, 'source-layer': 'building', minzoom: 14,
      paint: { 'fill-extrusion-color': '#dddcd6', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.5 } }, firstSymbol);
  }
  map.addSource('facades', { type: 'geojson', data: facadeFeatures() });
  const withFilter = f => f ? { filter: f } : {};
  map.addLayer({ id: 'facades', type: 'fill-extrusion', source: 'facades', minzoom: 14, ...withFilter(facadeFilter()),
    paint: { 'fill-extrusion-color': facadeColor(), 'fill-extrusion-height': ['get', 'hi'], 'fill-extrusion-base': ['get', 'lo'], 'fill-extrusion-opacity': 0.97 } });
  map.addSource('viewwin', { type: 'geojson', data: EMPTY });
  map.addLayer({ id: 'viewwin', type: 'fill-extrusion', source: 'viewwin', minzoom: 14,
    paint: { 'fill-extrusion-color': VIEW_COL, 'fill-extrusion-height': ['get', 'hi'], 'fill-extrusion-base': ['get', 'lo'], 'fill-extrusion-opacity': 1 } });
  map.addSource('links', { type: 'geojson', data: EMPTY });
  map.addLayer({ id: 'links', type: 'line', source: 'links', layout: { 'line-cap': 'round' },
    paint: { 'line-color': INK, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1.2, 17, 2.2], 'line-dasharray': [2, 1.6], 'line-opacity': 0.7 } });
  map.addSource('blds', { type: 'geojson', data: buildingFeatures() });
  const r = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 11, a, 14, b, 15.5, c];
  const isT = ['==', ['get', 'g'], 0], byG = (t, c) => ['case', isT, t, c];
  map.addLayer({ id: 'bld-pts', type: 'circle', source: 'blds', maxzoom: 15.6, ...withFilter(pointFilter()),
    layout: { 'circle-sort-key': byG(1, 0) },
    paint: { 'circle-radius': r(byG(4.4, 3), byG(7, 5), byG(9, 6.5)), 'circle-color': pointColor(),
      'circle-stroke-color': ['case', ['==', ['get', 'g'], 0], T_COL, C_COL], 'circle-stroke-width': ['case', ['==', ['get', 'g'], 0], 2.2, 1.3],
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 14.8, 1, 15.5, 0], 'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 14.8, 1, 15.5, 0] } });
  map.addLayer({ id: 'bld-sel', type: 'circle', source: 'blds', maxzoom: 15.6, filter: ['==', ['get', 'id'], -1],
    paint: { 'circle-radius': r(9, 12, 14), 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': VIEW_COL, 'circle-stroke-width': 2.4 } });
}

function refreshMap() {
  if (!map?.getLayer('facades')) return;
  map.setFilter('facades', facadeFilter());
  map.setFilter('bld-pts', pointFilter());
  map.setPaintProperty('facades', 'fill-extrusion-color', facadeColor());
  map.setPaintProperty('bld-pts', 'circle-color', pointColor());
}

function setHover(id) {
  if (hoverId === id) return;
  if (hoverId != null) map.setFeatureState({ source: 'facades', id: hoverId }, { hover: false });
  hoverId = id;
  if (id != null) map.setFeatureState({ source: 'facades', id }, { hover: true });
}

function bindMap() {
  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'tip', maxWidth: '280px' });
  const pick = (pt, pad) => {
    const layers = ['bld-pts', 'facades', 'roofs'].filter(id => map.getLayer(id));
    const fs = map.queryRenderedFeatures([[pt.x - pad, pt.y - pad], [pt.x + pad, pt.y + pad]], { layers });
    return fs.find(f => f.layer.id === 'bld-pts' && map.getZoom() < 15.2) || fs.find(f => f.layer.id === 'facades') || fs.find(f => f.layer.id === 'roofs') || null;
  };
  map.on('mousemove', e => {
    const f = pick(e.point, 3);
    setHover(f && f.layer.id === 'facades' ? f.id : null);
    if (!f) { map.getCanvas().style.cursor = ''; popup.remove(); return; }
    map.getCanvas().style.cursor = 'pointer';
    popup.setLngLat(e.lngLat).setHTML(f.layer.id === 'facades' ? slabTip(f.properties) : buildingTip(byId.get(f.properties.id), f.layer.id === 'roofs')).addTo(map);
  });
  map.on('mouseout', () => { popup.remove(); setHover(null); });
  map.on('click', e => {
    const f = pick(e.point, 6);
    if (!f) return;
    if (f.layer.id === 'bld-pts') selectBuilding(byId.get(f.properties.id), { fly: true });
    else if (f.layer.id === 'roofs') selectBuilding(byId.get(f.properties.id), { fly: false });
    else selectBuilding(byId.get(f.properties.b), { fly: false, floor: f.properties.f, win: f.properties.i });
  });
}

function slabTip(p) {
  const b = byId.get(p.b);
  return `<b>${MEAS[state.meas].label} ${f2(p[state.meas])}</b><br>Building ${b.id}, ${groupName(b)}<br>floor ${p.f} of ${b.fl}, window facing ${facing(walls.az[p.i])}<br><span style="color:#5b6370">Click for the building and its views</span>`;
}
function buildingTip(b, here = false) {
  const k = state.meas, fk = floorKey(), v = fk === 'all' ? b.mean[k] : fk === '4' ? avg(b[k].slice(3)) : b[k][+fk - 1];
  return `<b>Building ${b.id}</b>, ${groupName(b)}<br>${b.fl} floor${b.fl > 1 ? 's' : ''}, ${f1(b.h)} m, ${esc(b.city)}<br>${MEAS[k].label} ${f2(v)} (${fk === 'all' ? 'mean of its floors' : fk === '4' ? 'floors 4 and up' : 'floor ' + fk})<br><span style="color:#5b6370">${here ? 'Click to open it' : 'Click to go there'}</span>`;
}

function setLinks(b) {
  if (!map?.getSource('links')) return;
  const t = b.g === 't' ? b : byId.get(b.m[0]);
  map.getSource('links').setData({ type: 'FeatureCollection', features: t.m.map(id => byId.get(id)).filter(Boolean).map(c => ({
    type: 'Feature', geometry: { type: 'LineString', coordinates: [[t.lon, t.lat], [c.lon, c.lat]] }, properties: {} })) });
}

// ---------------- side panel ----------------
function model(key) { return stats.models.find(m => m.key === key) || {}; }

function renderTiles() {
  const c = stats.counts, md = stats.medians, main = model('main'), size = model('size');
  const rows = [
    [`${f2(md.target)} <small>vs</small> ${f2(md.comparison)}`, `Median window NVP of building floors: ${c.targets} subsidized or senior buildings (${c.properties} properties) and ${c.comparisons} comparison buildings`],
    [`${s3(main.coef)}`, `Subsidized minus comparison, city and floor held fixed (95% interval ${s3(main.lo)} to ${s3(main.hi)}); ${s3(size.coef)} (${s3(size.lo)} to ${s3(size.hi)}) with footprint and height also held fixed`],
    [`${int(c.window_points)}`, `window points on every wall and floor, ${int(c.rays_per_point)} rays each`],
  ];
  $('#tiles').innerHTML = rows.map(([n, t]) => `<div class="tile"><div class="num">${n}</div><div class="txt">${t}</div></div>`).join('');
}

function renderLegend() {
  const M = MEAS[state.meas], grad = M.ramp.map((c, j) => `${c} ${(j / (M.ramp.length - 1)) * 100}%`).join(', ');
  const ticks = [0, M.max / 2, M.max].map((v, j) => `<span>${j === 2 ? f1(v) + ' or more' : f1(v)}</span>`).join('');
  $('#legend').innerHTML = `Walls and dots: ${M.axis}<div class="ramp" style="background:linear-gradient(90deg, ${grad})"></div><div class="ends">${ticks}</div>`
    + `<div class="keys"><span class="key"><i class="ring" style="box-shadow:0 0 0 2.2px ${T_COL}"></i>subsidized or senior housing</span><span class="key"><i class="ring" style="box-shadow:0 0 0 1.3px ${C_COL}"></i>comparison building</span>`
    + `<span class="key"><i class="sq" style="background:${VIEW_COL}"></i>window shown in the view</span><span class="key"><i class="sw" style="background:${INK};height:2px"></i>matched buildings</span></div>`;
}

function buildFly() {
  const box = $('#fly');
  const add = (label, list) => {
    const b = document.createElement('button'); b.textContent = label;
    b.addEventListener('click', () => map.fitBounds(bboxOf(list), { padding: mapPadding(), duration: 900, pitch: 0 }));
    box.appendChild(b);
  };
  CITIES.forEach(c => { const l = blds.filter(b => b.city === c); if (l.length) add(c, l); });
  add('All four', blds);
}

function bindControls() {
  const seg = (id, key, after) => $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    state[key] = b.dataset.v;
    for (const x of $(id).querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
    after();
  });
  seg('#meas', 'meas', () => { renderLegend(); refreshMap(); chartFloor(); if (state.sel) drawCardFloors(state.sel); });
  seg('#group', 'group', refreshMap);
  seg('#floor', 'floor', refreshMap);
  seg('#tilt', 'tilt', () => { if (map) map.easeTo({ pitch: state.tilt === '3d' ? 58 : 0, duration: REDUCE ? 0 : 700 }); });
  seg('#mode', 'mode', () => { setHint(); drawViewer(); });
  $('#toggle').addEventListener('click', () => document.body.classList.toggle('collapsed'));
  $('#c-close').addEventListener('click', closeCard);
}

function closeCard() {
  $('#card').hidden = true; state.sel = null; state.view = null; state.win = null;
  markViewWindow(null);
  if (map?.getLayer('bld-sel')) { map.setFilter('bld-sel', ['==', ['get', 'id'], -1]); map.getSource('links').setData(EMPTY); refreshMap(); }
  history.replaceState(null, '', location.pathname);
}

function openFromHash() {
  const m = location.hash.match(/^#b=(\d+)(?:&f=(\d+))?$/);
  if (!m) return;
  const b = byId.get(+m[1]);
  if (b && state.sel !== b) selectBuilding(b, { fly: true, floor: m[2] ? Math.min(+m[2], b.fl) : null });
}

function selectBuilding(b, { fly = true, floor = null, win = null } = {}) {
  if (!b) return;
  const fresh = state.sel !== b;
  state.sel = b; state.win = win;
  state.selFloor = floor ?? (fresh ? (state.floor !== 'all' ? Math.min(+state.floor, b.fl) : Math.min(2, b.fl)) : state.selFloor);
  if (location.hash !== `#b=${b.id}`) history.replaceState(null, '', `#b=${b.id}`);
  if (map?.getLayer('bld-sel')) { map.setFilter('bld-sel', ['==', ['get', 'id'], b.id]); refreshMap(); setLinks(b); }
  fillCard(b);
  const zoom = 18.1 - Math.min(0.9, Math.max(0, 0.7 * Math.log10(b.a / 400)));
  state.cam = fly && map ? { center: [b.lon, b.lat], zoom: Math.max(map.getZoom(), zoom), pitch: state.tilt === '3d' ? 58 : 0, padding: mapPadding(), duration: REDUCE ? 0 : 1200 } : null;
  if (state.cam) map.easeTo(state.cam);
  loadView();
}

function fillCard(b) {
  $('#card').hidden = false;
  $('#c-kicker').textContent = b.g === 't' ? 'Subsidized or senior housing' : 'Comparison building';
  $('#c-title').textContent = `Building ${b.id}, ${b.city}`;
  $('#c-meta').innerHTML = `${b.fl} floor${b.fl > 1 ? 's' : ''} &middot; ${f1(b.h)} m tall &middot; footprint ${int(b.a)} m&sup2; &middot; ${posOf.get(b.id).length} window positions &middot; LiDAR flown ${b.yr}`;
  drawCardFloors(b);
  const fs = $('#c-floorsel');
  fs.innerHTML = Array.from({ length: b.fl }, (_, j) => `<button data-v="${j + 1}" aria-pressed="${j + 1 === state.selFloor}">${j + 1}</button>`).join('');
  fs.onclick = e => { const x = e.target.closest('button'); if (!x) return; state.selFloor = +x.dataset.v; state.win = null; for (const y of fs.querySelectorAll('button')) y.setAttribute('aria-pressed', String(y === x)); fillIndices(b); drawCardFloors(b); loadView(); };
  fillIndices(b);
  const t = b.g === 't' ? b : byId.get(b.m[0]);
  const btn = id => { const x = byId.get(id); return `<button class="${x.g}" data-id="${id}">Building ${id}</button>`; };
  $('#c-match').innerHTML = b.g === 't'
    ? `<span>Compared with</span>${b.m.map(btn).join('')}`
    : `<span>Comparison for</span>${btn(t.id)}<span>with</span>${t.m.filter(id => id !== b.id).map(btn).join('')}`;
  $('#c-match').onclick = e => { const x = e.target.closest('button'); if (x) selectBuilding(byId.get(+x.dataset.id), { fly: true }); };
  $('#card').scrollIntoView({ block: 'start', behavior: REDUCE ? 'auto' : 'smooth' });
}

function fillIndices(b) {
  const f = state.selFloor - 1, n = posOf.get(b.id).length;
  const rows = [
    ['Window NVP', f3(b.nvp[f]), `Mean of the ${n} window points on floor ${f + 1}: the share of rays that first reach vegetation or water.`],
    ['Trees and water only', f3(b.can[f]), 'The same without lawns and other plants under 1 m.'],
    ['Inside the window frustum', f3(b.fru[f]), 'Only rays within 60° left or right of straight out and 30° above or below the horizon.'],
    ['Nature within 30 m', f3(b.near[f]), 'Rays that reach vegetation or water no more than 30 m away.'],
    ['Sky', pct(b.sky[f]), 'Share of rays that reach the open sky.'],
    ['Buildings and ground', `${pct(b.bld[f])} and ${pct(b.gnd[f])}`, 'Rays that first meet a wall or roof, and bare or paved ground.'],
  ];
  $('#c-dl').innerHTML = rows.map(([t, v, p]) => `<div class="row"><dt>${t}</dt><dd>${v}</dd><p>${p}</p></div>`).join('');
  const i = state.win;
  $('#c-win').innerHTML = i != null && walls.b[i] === b.id && walls.nvp[i].length > f
    ? `The wall slab you clicked (floor ${f + 1}, facing ${facing(walls.az[i])}): window NVP ${f2(walls.nvp[i][f] / 100)}, trees and water ${f2(walls.can[i][f] / 100)}, frustum ${f2(walls.fru[i][f] / 100)}, sky ${walls.sky[i][f]}%.`
    : '';
}

function fillText() {
  const c = stats.counts, by = c.by_city || {};
  const fill = (k, html) => { const el = $(`[data-fill="${k}"]`); if (el) el.innerHTML = html; };
  const md = stats.medians, mn = model('main'), sz = model('size'), el = model('elderly'), ot = model('other'), pm = stats.paired.median;
  const neg = x => f3(-x);
  if (mn.coef != null) fill('summary', `Windows of subsidized and senior buildings see less nature than windows of comparison buildings in the same cities. The median window NVP of their floors is ${f2(md.target)}, against ${f2(md.comparison)}. With city and floor held fixed, it is lower by ${neg(mn.coef)} (95% interval ${neg(mn.hi)} to ${neg(mn.lo)}). Subsidized buildings are larger and taller; once footprint and height are held fixed too, the gap is ${s3(sz.coef)} (${s3(sz.lo)} to ${s3(sz.hi)})${sz.hi > 0 ? ', an interval that includes zero' : ''}. The gap is in the properties that are not for elderly residents (${s3(ot.coef)}, interval ${s3(ot.lo)} to ${s3(ot.hi)}); senior housing shows none (${s3(el.coef)}, ${s3(el.lo)} to ${s3(el.hi)}). Against each building's own three comparison buildings, floor by floor, the difference is smaller and not certain: median ${s3(pm.est)} (${s3(pm.lo)} to ${s3(pm.hi)}).`);
  const ss = stats.street_summary || {}, v2 = ss.v2;
  if (v2) fill('levels', `At street level, the LiDAR finds more nature than the photos at the same points (median ${f2(v2.median)} against ${f2(ss.image.median)}), though it ranks the places much like the photos do (Spearman ${f2(v2.spearman)}). The surface has no gaps in tree crowns and misses cars, fences and poles, so window NVP levels are likely too high in the same way. The comparison between the two groups uses the same method for both, but it would still shift if this error differs between their surroundings.`);
  fill('housing', `${c.properties} properties in the four cities (${c.lihtc} LIHTC, ${c.hud_mf} HUD multifamily, ${c.hud_202} Section 202; some are on more than one list), ${c.elderly} of them for elderly residents: ${CITIES.map(n => `${n} ${by[n] ?? 0}`).join(', ')}. They have ${c.targets} buildings in the LiDAR.`);
  fill('pairs', `${int(c.pairs_within_one_floor)} of the ${int(c.comparisons)} still are after the correction, and with only those the gap is ${s3(model('pairs').coef)}`);
  const ly = c.lidar || {};
  fill('lidar', `The 2020 survey covers ${ly['2020'] ?? 0} of the properties and the 2023 survey ${ly['2023'] ?? 0}.`);
  const cr = stats.crowns;
  const mil = x => (x / 1e6).toFixed(1) + ' million';
  fill('crowns', cr ? `Here ${mil(cr.assumed)} cells of taller vegetation got an assumed base at ${f2(cr.ratio)} times their height (at least 2 m), the median of ${mil(cr.ratio_from_cells)} cells where the base is visible; ${mil(cr.over_buildings)} crown cells overhang roofs.` : '');
  fill('version', stats.version === 'v2'
    ? 'This is version 2 of the analysis. Version 1 left out the ground under tree crowns, so rays going down met leaves instead of the ground and NVP came out far too high; the street check above shows both versions. On December 23, 2026 the building heights were corrected: a tree crown over a roof had counted as roof, so ' + (stats.heights ? int(stats.heights.buildings_changed) : 'many') + ' of the 700 buildings had floors that do not exist. Those floors are gone; the values of the real floors are the same as before. The gap was -0.045 and is now ' + s3(mn.coef) + ', with a wider interval.'
    : 'Draft: these numbers come from version 1 of the analysis, which left out the ground under tree crowns. They will be replaced.');
}

// ---------------- the card: window NVP by floor ----------------
function svgEl(tag, attrs = {}, parent) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; }
function svgText(parent, x, y, s, attrs = {}) { const t = svgEl('text', { x, y, ...attrs }, parent); t.textContent = s; return t; }
const tipEl = () => $('#tip');
function showTip(html, ev) {
  const t = tipEl(); t.innerHTML = html; t.hidden = false;
  const x = Math.min(ev.clientX + 14, window.innerWidth - t.offsetWidth - 8), y = Math.max(8, ev.clientY - t.offsetHeight - 12);
  t.style.left = x + 'px'; t.style.top = y + 'px';
}
function hideTip() { tipEl().hidden = true; }
function hoverable(node, html, onClick) {
  node.addEventListener('pointerenter', ev => showTip(html, ev));
  node.addEventListener('pointermove', ev => showTip(html, ev));
  node.addEventListener('pointerleave', hideTip);
  if (onClick) { node.style.cursor = 'pointer'; node.addEventListener('click', () => { hideTip(); onClick(); }); }
}
const niceMax = v => Math.max(0.2, Math.ceil(v * 10 - 1e-9) / 10);
function xTicks(max) { const step = max > 0.6 ? 0.2 : 0.1; const t = []; for (let v = 0; v <= max + 1e-9; v += step) t.push(Math.round(v * 10) / 10); return t; }

function drawCardFloors(b) {
  const k = state.meas, M = MEAS[k], fig = $('#c-floors');
  const t = b.g === 't' ? b : byId.get(b.m[0]), comps = t.m.map(id => byId.get(id)).filter(Boolean), set = [t, ...comps];
  const maxF = Math.max(...set.map(x => x.fl)), xmax = niceMax(Math.max(...set.flatMap(x => x[k])));
  fig.innerHTML = `<h4>${M.label} by floor</h4><p class="sub">${b.g === 't' ? 'This building' : `Building ${t.id}, the subsidized or senior building that this one was matched to,`} (blue) and its comparison buildings (grey). Hover a dot for its value; click a grey dot to open that building.</p>`;
  const W = 368, rowH = maxF > 12 ? 12 : maxF > 8 ? 16 : 20, m = { l: 46, r: 12, t: 6, b: 28 }, H = m.t + m.b + rowH * Math.max(maxF, 4);
  const x = v => m.l + v / xmax * (W - m.l - m.r), y = f => H - m.b - (f - 0.5) * rowH;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${M.label} by floor for building ${t.id} and its comparison buildings` }, fig);
  svgEl('rect', { x: m.l, width: W - m.l - m.r, y: y(state.selFloor) - rowH / 2, height: rowH, fill: '#f1f2f4' }, svg);
  for (const v of xTicks(xmax)) {
    svgEl('line', { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, stroke: '#eceef1' }, svg);
    svgText(svg, x(v), H - m.b + 13, v === 0 ? '0' : v.toFixed(1), { class: 'tick', 'text-anchor': 'middle' });
  }
  const every = maxF > 8 ? 2 : 1;
  for (let f = 1; f <= maxF; f++) if (f === 1 || f % every === 0) svgText(svg, m.l - 6, y(f) + 3.5, `floor ${f}`, { class: 'tick', 'text-anchor': 'end' });
  svgText(svg, W - m.r, H - 2, M.axis, { class: 'tick', 'text-anchor': 'end' });
  const order = [...comps, t];
  for (const x_ of order) {
    const tg = x_.g === 't', col = tg ? T_COL : C_COL, pts = x_[k].map((v, j) => [x(v), y(j + 1)]);
    svgEl('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: col, 'stroke-width': tg ? 2.4 : 1.2, 'stroke-opacity': tg ? 1 : 0.8 }, svg);
    x_[k].forEach((v, j) => {
      const isSel = x_ === b;
      const c = svgEl('circle', { cx: x(v), cy: y(j + 1), r: tg ? 4 : 3.2, fill: tg ? T_COL : '#fff', stroke: isSel ? INK : col, 'stroke-width': isSel ? 2 : 1.4 }, svg);
      hoverable(c, `<b>Building ${x_.id}</b>, ${groupName(x_)}<br>floor ${j + 1}: ${M.lower} <b>${f2(v)}</b>`, x_ === b ? null : () => selectBuilding(x_, { fly: true, floor: Math.min(j + 1, x_.fl) }));
    });
  }
}

// ---------------- the card: the view from one window ----------------
function prepViews(V) {
  const n = V.h.length, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
  for (let i = 0; i < n; i++) { const e = V.el[i] * Math.PI / 180, a = V.h[i] * Math.PI / 180; x[i] = Math.cos(e) * Math.cos(a); y[i] = Math.cos(e) * Math.sin(a); z[i] = Math.sin(e); }
  V.idx = new Map(V.key.map((k, i) => [k, i])); V.wx = x; V.wy = y; V.wz = z;
  return V;
}

async function loadView() {
  const b = state.sel, f = state.selFloor;
  if (!b) return;
  if (!stats.views) {
    $('#c-viewer').hidden = true;
    $('#c-legend').innerHTML = ''; $('#c-vnote').innerHTML = '';
    return;
  }
  $('#c-viewer').hidden = false; setHint();
  if (!views) $('#c-legend').innerHTML = '<li>Loading the window views.</li>';
  $('#c-vnote').innerHTML = '';
  try {
    views ??= await (viewsPromise ??= getJSON(`data/views.json?v=${DATA_V}`).then(prepViews));
    if (state.sel !== b || state.selFloor !== f) return;
    const row = views.idx.get(`${b.id}-${f}`);
    if (row == null) {
      state.view = null; clearCanvas(); markViewWindow(null);
      $('#c-legend').innerHTML = (views.dropped || []).includes(`${b.id}-${f}`)
        ? '<li>The stored view of this floor no longer matched its window NVP once the window position was rounded, so it is left out.</li>'
        : '<li>No view is stored for this floor.</li>';
      return;
    }
    const [lon, lat, az, nvp] = views.w[row], s = views.r[row], codes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) codes[i] = s.charCodeAt(i) - 48;
    state.view = { b, f, row, lon, lat, az, nvp, codes, world: worldDirs(az) };
    state.yaw = az * Math.PI / 180 + Math.PI - 0.95;
    markViewWindow(posKey.get(`${lon},${lat},${az}`) ?? null, f);
    drawViewLegend(); drawViewer();
    if (state.cam && state.tilt === '3d') {        // turn the camera so the marked window faces it
      map.easeTo({ ...state.cam, bearing: (az + 180) % 360, duration: REDUCE ? 0 : 1400 });
      state.cam = null;
    }
  } catch (err) { console.error(err); $('#c-legend').innerHTML = '<li>The window views could not be loaded.</li>'; }
}

function markViewWindow(i, f) {
  if (!map?.getSource('facades')) return;
  if (viewFeat != null) map.setFeatureState({ source: 'facades', id: viewFeat }, { view: false });
  viewFeat = i == null ? null : i * 64 + (f - 1);
  if (viewFeat != null) map.setFeatureState({ source: 'facades', id: viewFeat }, { view: true });
  if (i == null) { map.getSource('viewwin').setData(EMPTY); return; }
  // the window, standing out of the wall, and a thin pole from it to above the roof so it shows from any side
  const b = byId.get(walls.b[i]), pole = slab(i, f, 0, 1.6, 0.6, 1.0);
  pole.properties = { lo: (f - 1) * FLOOR_H + SLAB_H - 0.2, hi: b.fl * FLOOR_H + 4 };
  map.getSource('viewwin').setData({ type: 'FeatureCollection', features: [slab(i, f, 1.5, 1.1), pole] });
}

// a box at window position i on floor f, wider by grow (m) and standing out of the wall by out (m);
// with width, a box that wide, from out - depth to out
function slab(i, f, grow = 0, out = 0.2, width = null, depth = null) {
  const lat = walls.lat[i], lon = walls.lon[i], a = walls.az[i] * Math.PI / 180, hw = width ? width / 2 : Math.min(walls.w[i], 2.4) / 2 + grow / 2;
  const d0 = depth ? out - depth : -0.8;
  const nx = Math.sin(a), ny = Math.cos(a), tx = Math.cos(a), ty = -Math.sin(a);
  const kx = 1 / (111320 * Math.cos(lat * Math.PI / 180)), ky = 1 / 110574;
  const c = (s_, d) => [lon + (tx * s_ + nx * d) * kx, lat + (ty * s_ + ny * d) * ky];
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[c(-hw, d0), c(hw, d0), c(hw, out), c(-hw, out), c(-hw, d0)]] },
    properties: { lo: (f - 1) * FLOOR_H + 0.2, hi: (f - 1) * FLOOR_H + SLAB_H - 0.2 } };
}

// wall frame (x out of the wall, y to the right when looking out, z up) to east, north, up
function worldDirs(azDeg) {
  const a = azDeg * Math.PI / 180, sa = Math.sin(a), ca = Math.cos(a), n = views.wx.length;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = views.wx[i] * sa + views.wy[i] * ca; Y[i] = views.wx[i] * ca - views.wy[i] * sa; Z[i] = views.wz[i]; }
  return { X, Y, Z };
}

function drawViewLegend() {
  const v = state.view, cnt = new Array(8).fill(0);
  for (const c of v.codes) cnt[c]++;
  const n = v.codes.length, b = v.b, mean = b.nvp[v.f - 1];
  $('#c-legend').innerHTML = VLEGEND.map(([label, ks]) => {
    const c = ks.reduce((s, k) => s + cnt[k], 0);
    if ((label === 'water' || label === 'other') && !c) return '';
    return `<li><i style="background:${VCLS[ks[0]][1]}"></i>${label} ${pct(c / n)}</li>`;
  }).join('');
  $('#c-vnote').innerHTML = `This window faces ${facing(v.az)} and has an NVP of <b>${f2((cnt[1] + cnt[2] + cnt[3]) / n)}</b>. Of the ${posOf.get(b.id).length} windows on floor ${v.f}, it is the one closest to their mean (${f2(mean)}); it is marked red on the map.`;
}

function canvasCtx() {
  const cv = $('#view'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
function clearCanvas() { const { ctx, w, h } = canvasCtx(); ctx.clearRect(0, 0, w, h); }
function drawViewer() {
  if (!state.view || $('#card').hidden) return;
  $('#view').classList.toggle('drag', state.mode === 'sphere');
  const c = canvasCtx(); state.mode === 'sphere' ? drawSphere(c) : drawFlat(c);
}

function setHint() {
  $('#c-hint').textContent = state.mode === 'flat'
    ? 'Each dot is one ray from this window, laid out as you would see it looking out: across, left or right of straight out; up and down, above or below the horizon. Dashed box: the window frustum.'
    : 'Drag to turn the sphere. Each dot is one ray from this window; the dark ring is the wall, and the rays fill the half facing away from it.';
}

function drawFlat({ ctx, w, h }) {
  const { codes } = state.view, H_ = views.h, E_ = views.el;
  const m = { l: 34, r: 10, t: 10, b: 26 }, W = w - m.l - m.r, H = h - m.t - m.b;
  const X = a => m.l + (a + 90) / 180 * W, Y = e => m.t + (90 - e) / 150 * H;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#e6e8eb'; ctx.lineWidth = 1;
  for (const e of [60, 30, -30]) { ctx.beginPath(); ctx.moveTo(m.l, Y(e)); ctx.lineTo(m.l + W, Y(e)); ctx.stroke(); }
  ctx.strokeStyle = '#aeb4bb'; ctx.beginPath(); ctx.moveTo(m.l, Y(0)); ctx.lineTo(m.l + W, Y(0)); ctx.stroke();
  for (let i = 0; i < codes.length; i++) {
    ctx.fillStyle = VCLS[codes[i]][1];
    ctx.beginPath(); ctx.arc(X(H_[i]), Y(E_[i]), 1.85, 0, 6.2832); ctx.fill();
  }
  ctx.setLineDash([4, 3]); ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.strokeRect(X(-60), Y(30), X(60) - X(-60), Y(-30) - Y(30)); ctx.setLineDash([]);
  ctx.fillStyle = '#5b6370'; ctx.font = '11px Calibri, Carlito, "Segoe UI", Arial, sans-serif'; ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const e of [90, 30, 0, -30, -60]) ctx.fillText(e + '°', m.l - 4, Y(e));
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('straight out', X(0), h - 8);
  ctx.textAlign = 'left'; ctx.fillText('left', X(-90), h - 8);
  ctx.textAlign = 'right'; ctx.fillText('right', X(90), h - 8);
}

function sphereProj(cx, cy, R) {
  const cyw = Math.cos(state.yaw), syw = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  // world (east, north, up) -> screen x, screen y, depth (negative = facing the viewer)
  return (X, Y, Z) => { const x1 = X * cyw - Y * syw, y1 = X * syw + Y * cyw; return [cx + x1 * R, cy - (y1 * sp + Z * cp) * R, y1 * cp - Z * sp]; };
}

function ringPath(ctx, proj, pt, front, style) {
  let prev = null;
  ctx.setLineDash(style.dash || []); ctx.lineWidth = style.width || 1; ctx.strokeStyle = front ? style.front : style.back;
  ctx.beginPath();
  for (let a = 0; a <= 360; a += 3) {
    const p = proj(...pt(a * Math.PI / 180)), on = (p[2] < 0) === front;
    if (on && prev) ctx.lineTo(p[0], p[1]); else if (on) ctx.moveTo(p[0], p[1]);
    prev = on ? p : null;
  }
  ctx.stroke(); ctx.setLineDash([]);
}

function drawSphere({ ctx, w, h }) {
  const { codes, world: { X, Y, Z }, az } = state.view;
  const cx = w / 2, cy = h / 2 + 4, R = Math.min(w, h) * 0.42, proj = sphereProj(cx, cy, R);
  const a = az * Math.PI / 180, ta = Math.cos(a), tb = -Math.sin(a);
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, Math.PI * 2); ctx.fillStyle = '#f6f7f8'; ctx.fill();
  const ring = el => t => [Math.cos(el) * Math.sin(t), Math.cos(el) * Math.cos(t), Math.sin(el)];
  const wall = t => [Math.sin(t) * ta, Math.sin(t) * tb, Math.cos(t)];
  for (const front of [false, true]) {
    ringPath(ctx, proj, ring(0), front, { front: '#8a929d', back: '#d3d7dc' });
    ringPath(ctx, proj, ring(-60 * Math.PI / 180), front, { front: '#8a929d', back: '#d3d7dc', dash: [3, 3] });
    ringPath(ctx, proj, wall, front, { front: INK, back: '#b9bec4', width: front ? 1.8 : 1.2 });
    for (let i = 0; i < codes.length; i++) {
      const p = proj(X[i], Y[i], Z[i]);
      if ((p[2] < 0) !== front) continue;
      ctx.globalAlpha = front ? 1 : 0.16; ctx.fillStyle = VCLS[codes[i]][1];
      ctx.beginPath(); ctx.arc(p[0], p[1], front ? 2.1 : 1.5, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 6.2832); ctx.fill();
  ctx.font = '600 11px Calibri, Carlito, "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [lab, d] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
    const r = d * Math.PI / 180, p = proj(Math.sin(r) * 1.13, Math.cos(r) * 1.13, 0);
    ctx.fillStyle = p[2] < 0 ? '#5b6370' : '#c2c7cd'; ctx.fillText(lab, p[0], p[1]);
  }
}

function bindViewer() {
  const cv = $('#view'); let drag = null;
  cv.addEventListener('pointerdown', e => { if (state.mode !== 'sphere') return; drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    state.yaw += (e.clientX - drag[0]) * 0.012;
    state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch + (e.clientY - drag[1]) * 0.012));
    drag = [e.clientX, e.clientY]; drawViewer();
  });
  const end = () => { drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  window.addEventListener('resize', () => drawViewer());
}

// ---------------- charts ----------------
function drawCharts() { chartFloor(); chartModels(); chartPairs(); chartStreet(); }

function rowsFor(col) { return stats.by_floor.filter(r => r.measure === col); }

function chartFloor() {
  const M = MEAS[state.meas], col = M.col, fig = $('#ch-floor'), rows = rowsFor(col);
  const cats = ['1', '2', '3', '4+', 'all'].filter(c => rows.some(r => r.floor === c));
  const get = (c, g) => rows.find(r => r.floor === c && r.group === g);
  const dif = c => stats.diffs.find(d => d.floor === c && d.measure === col);
  const title = { nvp: 'Less nature on every floor of subsidized and senior buildings, clearly so on the first', can: 'The same with trees, shrubs and water only',
    fru: 'The same inside the window frustum', sky: 'About the same amount of sky' }[state.meas];
  fig.innerHTML = `<h4>${title}</h4><p class="sub">${M.label === 'Sky' ? 'Sky share' : M.label} by floor: median of building floors (dot) with a 95% interval from resampling census tracts (line). Blue: subsidized and senior housing; grey: comparison buildings. The chart follows the map's color choice; hover for the numbers.</p>`;
  const W = 368, H = 222, m = { l: 34, r: 6, t: 12, b: 40 };
  const ymax = niceMax(Math.max(...rows.map(r => r.hi))), y = v => m.t + (1 - v / ymax) * (H - m.t - m.b);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${M.label} by floor, subsidized and comparison buildings` }, fig);
  for (const t of xTicks(ymax)) {
    svgEl('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t), stroke: '#eceef1' }, svg);
    svgText(svg, m.l - 5, y(t) + 3.5, t === 0 ? '0' : t.toFixed(1), { class: 'tick', 'text-anchor': 'end' });
  }
  const slot = (W - m.l - m.r) / (cats.length + 0.4);
  cats.forEach((c, j) => {
    const xc = m.l + slot * (j + 0.5 + (c === 'all' ? 0.4 : 0));
    [['target', -7, T_COL], ['comparison', 7, C_COL]].forEach(([g, dx, colr]) => {
      const r = get(c, g); if (!r) return;
      svgEl('line', { x1: xc + dx, x2: xc + dx, y1: y(r.lo), y2: y(r.hi), stroke: colr, 'stroke-width': 2.4, 'stroke-linecap': 'round' }, svg);
      svgEl('circle', { cx: xc + dx, cy: y(r.median), r: 5, fill: colr, stroke: '#fff', 'stroke-width': 1.6 }, svg);
    });
    const a = get(c, 'target'), b = get(c, 'comparison'), d = dif(c);
    svgText(svg, xc, H - m.b + 14, c === 'all' ? 'all floors' : c === '4+' ? 'floor 4+' : `floor ${c}`, { class: c === 'all' ? 'grp' : 'tick', 'text-anchor': 'middle' });
    svgText(svg, xc, H - m.b + 27, `${a?.buildings ?? 0} / ${b?.buildings ?? 0}`, { class: 'tick', 'text-anchor': 'middle' });
    const hit = svgEl('rect', { x: xc - slot / 2, width: slot, y: m.t, height: H - m.t - m.b, class: 'hit' }, svg);
    hoverable(hit, `<b>${c === 'all' ? 'All floors' : `Floor ${c}`}</b><br>subsidized or senior: median <b>${f2(a?.median)}</b> (${f2(a?.lo)} to ${f2(a?.hi)}), ${a?.n} building floors<br>comparison: median <b>${f2(b?.median)}</b> (${f2(b?.lo)} to ${f2(b?.hi)}), ${b?.n} building floors<br>difference ${s3(d?.diff)} (${s3(d?.lo)} to ${s3(d?.hi)})`);
  });
  svgText(svg, W - m.r, H - 2, 'buildings: subsidized / comparison', { class: 'tick', 'text-anchor': 'end' });
  fig.insertAdjacentHTML('beforeend', `<details><summary>Show the numbers</summary><table><tr><th>Floors</th><th>Subsidized</th><th>Comparison</th><th>Difference (95% interval)</th></tr>${cats.map(c => { const a = get(c, 'target'), b = get(c, 'comparison'), d = dif(c); return `<tr><td>${c === 'all' ? 'all' : c}</td><td>${f3(a?.median)}</td><td>${f3(b?.median)}</td><td>${s3(d?.diff)} (${s3(d?.lo)} to ${s3(d?.hi)})</td></tr>`; }).join('')}</table></details>`);
}

function chartModels() {
  const fig = $('#ch-models'), ms = stats.models.filter(m => m.coef != null);
  fig.innerHTML = `<h4>Every check points the same way; for senior housing the gap is close to zero</h4><p class="sub">Subsidized minus comparison, in window NVP from a regression with city and floor held fixed, errors clustered by census tract: estimate (dot) and 95% interval (line). Left of the dashed line: less nature for subsidized and senior housing.</p>`;
  const W = 368, rh = 21, m = { l: 168, r: 18, t: 6, b: 38 }, H = m.t + m.b + rh * ms.length;
  const lim = Math.max(0.05, Math.ceil(Math.max(...ms.map(m_ => Math.max(Math.abs(m_.lo), Math.abs(m_.hi)))) * 20) / 20);
  const x = v => m.l + (v + lim) / (2 * lim) * (W - m.l - m.r);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Regression estimates of the difference, subsidized minus comparison' }, fig);
  const step = lim > 0.1 ? 0.05 : 0.025;
  for (let v = -lim; v <= lim + 1e-9; v += step) {
    const vv = Math.round(v * 1000) / 1000;
    svgEl('line', { x1: x(vv), x2: x(vv), y1: m.t, y2: H - m.b, stroke: vv === 0 ? '#8a929d' : '#eceef1', 'stroke-dasharray': vv === 0 ? '4 3' : '' }, svg);
    svgText(svg, x(vv), H - m.b + 13, vv === 0 ? '0' : (vv > 0 ? '+' : '') + vv.toFixed(step < 0.05 ? 3 : 2), { class: 'tick', 'text-anchor': 'middle' });
  }
  ms.forEach((md, j) => {
    const yc = m.t + rh * (j + 0.5), main = md.key === 'main';
    svgText(svg, m.l - 8, yc + 3.5, md.name, { class: main ? 'grp' : 'tick', 'text-anchor': 'end' });
    svgEl('line', { x1: x(md.lo), x2: x(md.hi), y1: yc, y2: yc, stroke: T_COL, 'stroke-width': main ? 2.6 : 1.8, 'stroke-linecap': 'round' }, svg);
    svgEl('circle', { cx: x(md.coef), cy: yc, r: main ? 5 : 4, fill: T_COL, stroke: '#fff', 'stroke-width': 1.4 }, svg);
    const hit = svgEl('rect', { x: 0, width: W, y: yc - rh / 2, height: rh, class: 'hit' }, svg);
    hoverable(hit, `<b>${esc(md.name)}</b><br>${s3(md.coef)} (95% interval ${s3(md.lo)} to ${s3(md.hi)}), p = ${md.p < 0.001 ? '< 0.001' : md.p.toFixed(3)}<br>${int(md.n)} building floors, ${md.tracts} census tracts`);
  });
  svgText(svg, W - m.r, H - 1, 'subsidized minus comparison', { class: 'tick', 'text-anchor': 'end' });
}

function hash01(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

function chartPairs() {
  const P = stats.paired, fig = $('#ch-pairs'), pts = P.pts;
  fig.innerHTML = `<h4>Against each building's own comparisons, the gap is smaller</h4><p class="sub">One dot per floor of a subsidized or senior building: its window NVP minus the mean of its comparison buildings on the same floor. Median ${s3(P.median.est)} (95% interval ${s3(P.median.lo)} to ${s3(P.median.hi)}, resampling properties); ${pct(P.share_lower)} of ${P.median.n} floors are below their comparisons. Click a dot to open the building.</p>`;
  const W = 368, H = 150, m = { l: 12, r: 12, t: 10, b: 28 };
  const lim = Math.min(0.6, Math.max(0.2, Math.ceil(Math.max(...pts.map(p => Math.abs(p[2]))) * 10) / 10));
  const x = v => m.l + (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim) * (W - m.l - m.r), mid = (m.t + H - m.b) / 2, span = (H - m.t - m.b) / 2 - 4;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Paired differences, subsidized floor minus its comparison buildings' }, fig);
  svgEl('rect', { x: x(P.median.lo), width: Math.max(1, x(P.median.hi) - x(P.median.lo)), y: m.t, height: H - m.t - m.b, fill: '#eef1f6' }, svg);
  for (const v of [-lim, -lim / 2, 0, lim / 2, lim]) {
    svgEl('line', { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, stroke: v === 0 ? '#8a929d' : '#eceef1', 'stroke-dasharray': v === 0 ? '4 3' : '' }, svg);
    svgText(svg, x(v), H - m.b + 13, v === 0 ? '0' : (v > 0 ? '+' : '') + v.toFixed(2), { class: 'tick', 'text-anchor': 'middle' });
  }
  for (const [id, fl, d] of pts) {
    const b = byId.get(id), c = svgEl('circle', { cx: x(d), cy: mid + (hash01(`${id}-${fl}`) - 0.5) * 2 * span, r: 2.5, fill: T_COL, 'fill-opacity': 0.45, stroke: 'transparent', 'stroke-width': 5 }, svg);
    hoverable(c, `<b>Building ${id}, floor ${fl}</b><br>${s3(d)} against its comparison buildings<br>${b ? esc(b.city) : ''}`, b ? () => selectBuilding(b, { fly: true, floor: fl }) : null);
  }
  svgEl('line', { x1: x(P.median.est), x2: x(P.median.est), y1: m.t - 2, y2: H - m.b + 2, stroke: INK, 'stroke-width': 2.2 }, svg);
  svgText(svg, m.l, H - 1, 'less nature than its comparisons', { class: 'tick', 'text-anchor': 'start' });
  svgText(svg, W - m.r, H - 1, 'more', { class: 'tick', 'text-anchor': 'end' });
}

function chartStreet() {
  const S = stats.street, SS = stats.street_summary, fig = $('#ch-street');
  const keys = ['v1', 'v2'].filter(k => S[k]);
  const name = { v1: 'version 1', v2: 'version 2' };
  fig.innerHTML = `<h4>The LiDAR ranks places like the photos do, but finds more nature</h4><p class="sub">Street NVP from the LiDAR surface against street NVP from photos (vegetation only, median ${f2(SS.image.median)}). At ${SS.image.n} panoramas of the Street NVP sample, the same 4,000 rays were cast from 2.5 m above the street over the LiDAR surface. Ranks should agree. Levels can differ: a 2 m surface has no gaps between leaves and misses cars, fences and poles, which the photos see. Click a dot to open that panorama on the Street NVP page.</p>`;
  const W = 368, H = 214, gap = 24, m = { l: 30, r: 12, t: 34, b: 32 }, n = keys.length, pw = (W - m.l - m.r - (n - 1) * (gap + 24)) / n;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'LiDAR street NVP against photo street NVP' }, fig);
  keys.forEach((k, j) => {
    const x0 = m.l + j * (pw + gap + 24), ph = H - m.t - m.b, sx = v => x0 + v * pw, sy = v => m.t + (1 - v) * ph, s = SS[k];
    for (const t of [0, 0.5, 1]) {
      svgEl('line', { x1: sx(0), x2: sx(1), y1: sy(t), y2: sy(t), stroke: '#eceef1' }, svg);
      svgText(svg, x0 - 4, sy(t) + 3.5, t === 0 ? '0' : t.toFixed(1), { class: 'tick', 'text-anchor': 'end' });
      if (t > 0) svgText(svg, sx(t), m.t + ph + 12, t.toFixed(1), { class: 'tick', 'text-anchor': 'middle' });
    }
    svgEl('line', { x1: sx(0), y1: sy(0), x2: sx(1), y2: sy(1), stroke: '#8a929d', 'stroke-dasharray': '4 3' }, svg);
    S[k].forEach((v, i) => {
      const c = svgEl('circle', { cx: sx(S.image[i]), cy: sy(v), r: 2.4, fill: k === 'v2' ? T_COL : C_COL, 'fill-opacity': 0.55, stroke: 'transparent', 'stroke-width': 5 }, svg);
      hoverable(c, `<b>LiDAR ${f2(v)}, photo ${f2(S.image[i])}</b><br>${name[k]}`, () => window.open(`../street-nvp/#p=${encodeURIComponent(S.id[i])}`, '_blank', 'noopener'));
    });
    svgText(svg, x0, 11, name[k], { class: 'grp', 'text-anchor': 'start' });
    svgText(svg, x0, 24, `Spearman ${f2(s.spearman)}, median ${f2(s.median)}`, { class: 'tick', 'text-anchor': 'start' });
    svgText(svg, sx(0.5), H - 4, 'photos', { class: 'tick', 'text-anchor': 'middle' });
    svgText(svg, x0 - 20, sy(0.5), 'LiDAR', { class: 'tick', 'text-anchor': 'middle', transform: `rotate(-90 ${x0 - 20} ${sy(0.5)})` });
  });
  const rows = Object.entries(SS).filter(([k]) => k !== 'image');
  fig.insertAdjacentHTML('beforeend', `<details><summary>Show the numbers</summary><table><tr><th>Surface</th><th>Spearman (95% interval)</th><th>Median</th><th>Mean abs. difference</th></tr>${rows.map(([k, s]) => `<tr><td>${{ v1: 'version 1', g: 'observed crown bases only', v2: 'version 2' }[k] ?? k}</td><td>${f2(s.spearman)} (${f2(s.lo)} to ${f2(s.hi)})</td><td>${f2(s.median)}</td><td>${f2(s.mad)}</td></tr>`).join('')}<tr><td>photos</td><td></td><td>${f2(SS.image.median)}</td><td></td></tr></table></details>`);
}

function renderChecks() {
  const box = $('#checks'), st = stats.selftest || [], L = stats.labels || {}, f1s = stats.floor1_street;
  let html = '';
  if (st.length) html += `<table class="plain"><caption>Scenes with a known answer</caption><tr><th>Scene</th><th>NVP exact</th><th>rays</th><th>sky exact</th><th>rays</th></tr>${st.map(r => `<tr><td>${esc(r.scene)}</td><td>${f3(r.nvp_exact)}</td><td>${f3(r.nvp_rays)}</td><td>${f3(r.sky_exact)}</td><td>${f3(r.sky_rays)}</td></tr>`).join('')}</table>`;
  const surveys = Object.entries(L);
  if (surveys.length) {
    const cls = Object.keys(surveys[0][1].label_share || {});
    html += `<table class="plain"><caption>What the LiDAR surface is made of</caption><tr><th>Label</th>${surveys.map(([k]) => `<th>${k.includes('2020') ? '2020 survey' : '2023 survey'}</th>`).join('')}</tr>${cls.map(c => `<tr><td>${esc(c)}</td>${surveys.map(([, q]) => `<td>${pct(q.label_share?.[c])}</td>`).join('')}</tr>`).join('')}</table>`;
  }
  if (f1s) html += `<p class="meta">Floor 1 window NVP against the street NVP of the nearest panorama within 50 m: Spearman ${f2(f1s.spearman)} (95% interval ${f2(f1s.lo)} to ${f2(f1s.hi)}; ${f1s.n} buildings). The two look in different directions, so only a loose agreement is expected.</p>`;
  box.innerHTML = html;
}

function renderGallery() {
  const qa = stats.qa || [];
  if (!qa.length) { $('#gallery').hidden = true; return; }
  $('#thumbs').innerHTML = qa.map(q => { const b = byId.get(q.id); return `<figure><img src="figures/qa_${q.id}.png?v=${DATA_V}" loading="lazy" alt="Building ${q.id}: LiDAR surface around it and the rays of one window" data-id="${q.id}"><figcaption>Building ${q.id}, ${b ? groupName(b) : ''} &middot; <button class="linkbtn" data-go="${q.id}">show on the map</button></figcaption></figure>`; }).join('');
  $('#thumbs').addEventListener('click', e => {
    const go = e.target.closest('[data-go]'); if (go) { selectBuilding(byId.get(+go.dataset.go), { fly: true }); return; }
    const img = e.target.closest('img'); if (!img) return;
    $('#lb-img').src = img.src; $('#lb-img').alt = img.alt; $('#lb-cap').textContent = img.alt; $('#lightbox').hidden = false;
  });
}

function bindLightbox() {
  const close = () => { $('#lightbox').hidden = true; };
  $('#lb-close').addEventListener('click', close);
  $('#lightbox').addEventListener('click', e => { if (e.target.id === 'lightbox') close(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
