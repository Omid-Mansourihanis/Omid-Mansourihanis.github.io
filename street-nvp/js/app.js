// Street NVP explorer: four cities next to Stanford.
// Static page: everything is read from data/ and drawn in the browser. No server, no API key.

const STYLE_URLS = ['https://tiles.openfreemap.org/styles/positron', 'https://tiles.openfreemap.org/styles/liberty'];
const BLANK_STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f3f1ec' } }] };
const CITIES = ['East Palo Alto', 'Menlo Park', 'Palo Alto', 'Redwood City'];
const INC = ['Lower', 'Middle', 'Upper'];
const INC_KEY = ['low', 'middle', 'high'];
const INC_COL = ['#519ced', '#1b64be', '#0e3d7e'];       // one hue, light to dark: income thirds are ordered
const EPA_COL = '#3f4650';
const NO_INC = '#c4c4c4';
const INK = '#16191f';
const RAMP = [[0, '#e5f5e0'], [0.1, '#c7e9c0'], [0.2, '#a1d99b'], [0.3, '#74c476'], [0.4, '#31a354'], [0.5, '#006d2c'], [0.6, '#00441b']];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const RAY_COL = { other: '#d4d4d4', vegetation: '#2e9e4f', water: '#2c7fb8', sky: '#a9cbe8', building: '#7d7f83', vehicle: '#d4d4d4', ground: '#b9ad9f', person: '#d4d4d4' };
const RAY_KEYS = [['vegetation', ['vegetation']], ['labelled water (not counted)', ['water']], ['sky', ['sky']], ['buildings', ['building']], ['ground', ['ground']], ['other', ['vehicle', 'person', 'other']]];
const NS = 'http://www.w3.org/2000/svg';
const DATA_V = '2026-12-23a';   // raise when data/ changes, so browsers never mix old and new files
const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (s, root = document) => root.querySelector(s);
const f2 = x => (x == null || Number.isNaN(x)) ? 'n/a' : Number(x).toFixed(2);
const f3 = x => (x == null || Number.isNaN(x)) ? 'n/a' : Number(x).toFixed(3);
const pct = x => (x == null || Number.isNaN(x)) ? 'n/a' : Math.round(x * 100) + '%';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const state = { color: 'estimate', season: 'both', sel: null, mode: 'sphere', ray: null, photo: null, photoPix: null, yaw: -0.7, pitch: 0.32, spin: !REDUCE, basemap: true };
let map, stats, streets, points = [], GEO = null, raysPromise = null, raf = 0;
const byId = new Map();

main().catch(err => { console.error(err); setStatus('The page could not load its data: ' + err.message, 'warn'); });

async function main() {
  const [style, s, p, st] = await Promise.all([pickStyle(), getJSON(`data/streets.geojson?v=${DATA_V}`), getJSON(`data/points.json?v=${DATA_V}`), getJSON(`data/stats.json?v=${DATA_V}`)]);
  streets = s; points = p; stats = st;
  for (const q of points) byId.set(q.p, q);
  renderTiles(); renderLegend(); buildFly(); bindControls(); drawCharts(); bindViewer();
  map = new maplibregl.Map({
    container: 'map', style, bounds: bboxOf(streets.features), fitBoundsOptions: { padding: mapPadding() }, maxZoom: 18.5,
    attributionControl: { compact: true, customAttribution: 'Streets &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &middot; Panoramas: Mapillary contributors (CC BY-SA 4.0) &middot; Contains modified Copernicus Sentinel data 2024' },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.on('load', () => {
    addLayers(); bindMap();
    const nS = points.filter(q => !q.w).length, nW = points.length - nS;
    setStatus(`Click a dot to see the 4,000 view rays of that panorama (${nS} summer, ${nW} winter). Hover a street for its estimate.`
      + (state.basemap ? '' : ' The basemap could not be loaded, so only the streets are drawn.'));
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

function bboxOf(features) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of features) for (const [x, y] of f.geometry.coordinates) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [[x0, y0], [x1, y1]];
}

function mapPadding() {
  if (window.innerWidth > 820) return { left: 440, right: 50, top: 50, bottom: 50 };
  return { left: 20, right: 20, top: 30, bottom: Math.round(window.innerHeight * 0.52) + 20 };
}

// ---------------- colour helpers ----------------
const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function rampColor(v) {
  v = Math.max(0, Math.min(0.6, v ?? 0));
  for (let i = 1; i < RAMP.length; i++) {
    if (v <= RAMP[i][0]) {
      const [a, ca] = RAMP[i - 1], [b, cb] = RAMP[i], t = (v - a) / (b - a), A = hex2rgb(ca), B = hex2rgb(cb);
      return `rgb(${A.map((x, j) => Math.round(x + (B[j] - x) * t)).join(',')})`;
    }
  }
  return RAMP[RAMP.length - 1][1];
}
const rampExpr = prop => ['interpolate', ['linear'], ['coalesce', ['get', prop], 0], ...RAMP.flat()];
const streetColor = () => state.color === 'estimate' ? rampExpr('e')
  : ['match', ['get', 'i'], 0, INC_COL[0], 1, INC_COL[1], 2, INC_COL[2], NO_INC];

// ---------------- map ----------------
function seasonFilter() {
  if (state.season === 'none') return ['==', ['get', 'w'], -1];
  if (state.season === 'summer') return ['==', ['get', 'w'], 0];
  if (state.season === 'winter') return ['==', ['get', 'w'], 1];
  return null;
}

function addLayers() {
  const firstSymbol = (map.getStyle().layers || []).find(l => l.type === 'symbol')?.id;
  map.addSource('streets', { type: 'geojson', data: streets });
  map.addSource('points', { type: 'geojson', data: { type: 'FeatureCollection', features: points.map(q => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [q.lon, q.lat] }, properties: { p: q.p, w: q.w, v: q.v } })) } });
  const lw = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 11, a, 14, b, 17, c];
  map.addLayer({ id: 'streets-casing', type: 'line', source: 'streets', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#6b7078', 'line-opacity': 0.35, 'line-width': lw(1.7, 3.8, 9) } }, firstSymbol);
  map.addLayer({ id: 'streets', type: 'line', source: 'streets', layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': streetColor(), 'line-width': lw(1, 2.5, 6.5) } }, firstSymbol);
  map.addLayer({ id: 'streets-hover', type: 'line', source: 'streets', filter: ['==', ['get', 'id'], ''], layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#c0392b', 'line-width': lw(2.4, 4.5, 10), 'line-opacity': 0.85 } }, firstSymbol);
  const r = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 11, a, 14, b, 17, c];
  map.addLayer({ id: 'points-halo', type: 'circle', source: 'points', filter: ['==', ['get', 'w'], 1],
    paint: { 'circle-radius': r(4.2, 6.6, 10.5), 'circle-color': INK } });
  map.addLayer({ id: 'points', type: 'circle', source: 'points',
    paint: { 'circle-radius': r(2.8, 4.8, 8.2), 'circle-color': rampExpr('v'),
      'circle-stroke-color': ['match', ['get', 'w'], 1, '#ffffff', INK], 'circle-stroke-width': r(0.9, 1.5, 2) } });
  map.addLayer({ id: 'points-sel', type: 'circle', source: 'points', filter: ['==', ['get', 'p'], ''],
    paint: { 'circle-radius': r(7, 10, 15), 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#c0392b', 'circle-stroke-width': 2.6 } });
}

function applySeason() {
  const f = seasonFilter();
  map.setFilter('points', f);
  map.setFilter('points-halo', f ? ['all', ['==', ['get', 'w'], 1], f] : ['==', ['get', 'w'], 1]);
}

function hoverStreet(id) { map.setFilter('streets-hover', ['==', ['get', 'id'], id || '']); }

function bindMap() {
  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'tip', maxWidth: '270px' });
  const pointsAt = (pt, pad) => state.season === 'none' ? [] : map.queryRenderedFeatures([[pt.x - pad, pt.y - pad], [pt.x + pad, pt.y + pad]], { layers: ['points'] });
  map.on('mousemove', e => {
    const pf = pointsAt(e.point, 3);
    if (pf.length) {
      const q = byId.get(String(pf[0].properties.p));
      map.getCanvas().style.cursor = 'pointer'; hoverStreet(null);
      if (q) popup.setLngLat([q.lon, q.lat]).setHTML(pointTip(q)).addTo(map);
      return;
    }
    map.getCanvas().style.cursor = '';
    const sf = map.queryRenderedFeatures([[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]], { layers: ['streets'] });
    if (sf.length) { hoverStreet(sf[0].properties.id); popup.setLngLat(e.lngLat).setHTML(streetTip(sf[0].properties)).addTo(map); }
    else { hoverStreet(null); popup.remove(); }
  });
  map.on('mouseout', () => { popup.remove(); hoverStreet(null); });
  map.on('click', e => {
    const pf = pointsAt(e.point, 7);
    if (pf.length) selectPoint(byId.get(String(pf[0].properties.p)), false);
  });
}

const seasonWord = q => q.w ? 'Winter' : 'Summer';
const streetName = n => n ? esc(n) : 'Unnamed street';
const incName = i => i >= 0 ? `${INC[i]} income third` : 'no income value';
const clsName = k => k === 0 ? 'arterial' : 'local';

function pointTip(q) {
  return `<b>Street NVP ${f2(q.v)}</b> &middot; measured<br>${seasonWord(q)} panorama, ${MONTH[q.mo - 1]} ${q.yr}<br>${streetName(q.n)}, ${CITIES[q.c]}<br><span style="color:#5b6370">Click to see its rays</span>`;
}
function streetTip(pr) {
  const e = pr.e == null ? 'n/a' : f2(pr.e);
  return `<b>Estimated street NVP ${e}</b><br><span style="color:#5b6370">from satellite greenness, not measured</span><br>${streetName(pr.n)}, ${CITIES[pr.c] ?? ''}<br>${incName(pr.i ?? -1)}, ${clsName(pr.k)} street`;
}

// ---------------- side panel ----------------
function renderTiles() {
  const H = stats.head;
  const rows = [
    [`${f2(H.wmed.low)} <small>vs</small> ${f2(H.wmed.high)}`, `Median street NVP in the lower and upper income thirds of census tracts (summer panoramas, ${H.n_summer} street segments)`],
    [`${f2(H.epa.winter)} <small>vs</small> ${f2(H.epa.other_high)}`, `East Palo Alto streets against upper-income streets in the other three cities (winter panoramas, ${H.epa.n} in East Palo Alto)`],
    [`${f2(H.repeat.rho)}`, `Agreement (Spearman) between two summer panoramas of the same street from different capture runs (${H.repeat.pairs} streets)`],
  ];
  $('#tiles').innerHTML = rows.map(([n, t]) => `<div class="tile"><div class="num">${n}</div><div class="txt">${t}</div></div>`).join('');
}

function renderLegend() {
  const pts = `<div class="keys"><span class="key"><i class="dot"></i>summer panorama</span><span class="key"><i class="dot" style="border-color:#fff;box-shadow:0 0 0 2px ${INK}"></i>winter panorama</span><span class="key">fill: measured street NVP</span></div>`;
  if (state.color === 'estimate') {
    const grad = RAMP.map(([v, c]) => `${c} ${(v / 0.6) * 100}%`).join(', ');
    $('#legend').innerHTML = `Street lines: estimated street NVP<div class="ramp" style="background:linear-gradient(90deg, ${grad})"></div><div class="ends"><span>0</span><span>0.2</span><span>0.4</span><span>0.6 or more</span></div>${pts}`;
  } else {
    const keys = INC.map((n, i) => `<span class="key"><i class="sw" style="background:${INC_COL[i]}"></i>${n}</span>`).join('') + `<span class="key"><i class="sw" style="background:${NO_INC}"></i>no value</span>`;
    $('#legend').innerHTML = `Street lines: income third of the census tract<div class="keys">${keys}</div>${pts}`;
  }
}

function buildFly() {
  const box = $('#fly');
  const add = (label, feats) => {
    const b = document.createElement('button'); b.textContent = label;
    b.addEventListener('click', () => map.fitBounds(bboxOf(feats), { padding: mapPadding(), duration: 900 }));
    box.appendChild(b);
  };
  CITIES.forEach((c, i) => add(c, streets.features.filter(f => f.properties.c === i)));
  add('All four', streets.features);
}

function bindControls() {
  const seg = (id, key, after) => $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    state[key] = b.dataset.v;
    for (const x of $(id).querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
    after();
  });
  seg('#colorby', 'color', () => { renderLegend(); if (map?.getLayer('streets')) map.setPaintProperty('streets', 'line-color', streetColor()); });
  seg('#season', 'season', () => { if (map?.getLayer('points')) applySeason(); });
  seg('#mode', 'mode', () => { setHint(); startViewer(); });
  $('#toggle').addEventListener('click', () => document.body.classList.toggle('collapsed'));
  $('#c-close').addEventListener('click', () => {
    $('#card').hidden = true; state.sel = null; cancelAnimationFrame(raf);
    if (map?.getLayer('points-sel')) map.setFilter('points-sel', ['==', ['get', 'p'], '']);
    history.replaceState(null, '', location.pathname);
  });
}

function openFromHash() {
  const m = location.hash.match(/^#p=(\d+)$/);
  if (m && byId.has(m[1]) && state.sel?.p !== m[1]) selectPoint(byId.get(m[1]), true);
}

async function selectPoint(q, fly = true) {
  if (!q) return;
  state.sel = q;
  map.setFilter('points-sel', ['==', ['get', 'p'], q.p]);
  if (location.hash !== '#p=' + q.p) history.replaceState(null, '', '#p=' + q.p);
  fillCard(q);
  if (fly) map.easeTo({ center: [q.lon, q.lat], zoom: Math.max(map.getZoom(), 15.5), padding: mapPadding(), duration: 900 });
  $('#c-legend').innerHTML = '<li>Loading the rays.</li>';
  try {
    const R = await (raysPromise ??= getJSON(`data/rays.json?v=${DATA_V}`));
    if (state.sel !== q) return;
    if (!GEO) GEO = makeGeo(R);
    const s = R.r[q.p];
    if (!s) { $('#c-legend').innerHTML = '<li>No rays stored for this panorama.</li>'; return; }
    state.ray = { g: Uint8Array.from(s, ch => ch.charCodeAt(0) - 48), groups: R.groups, rig: R.rig_el };
    drawRayLegend();
    startViewer();
  } catch (err) { console.error(err); $('#c-legend').innerHTML = '<li>The rays could not be loaded.</li>'; }
}

function fillCard(q) {
  $('#card').hidden = false;
  $('#c-kicker').textContent = `${seasonWord(q)} panorama, ${MONTH[q.mo - 1]} ${q.yr}`;
  $('#c-title').textContent = `Street NVP ${f2(q.v)}`;
  $('#c-meta').innerHTML = `${streetName(q.n)}, ${CITIES[q.c]} &middot; ${incName(q.i)} &middot; ${clsName(q.k)} street`;
  const rows = [
    ['Street NVP', f3(q.v), 'Share of rays that reach vegetation; rays more than 50° below the horizon are left out.'],
    ['Near nature', f3(q.nr), 'Rays that reach vegetation within 30 m (distance from an uncalibrated depth model).'],
    ['Open sky', pct(q.sky), 'Share of rays that reach the sky.'],
  ];
  if (q.v3 != null) rows.push(['Same street, other panorama', f3(q.v3), `Summer panorama of this street from ${MONTH[q.mo3 - 1]}, used in the main sample.`]);
  if (q.vw != null) rows.push(['Same street in winter', f3(q.vw), `Winter panorama of this street from ${MONTH[q.mow - 1]}.`]);
  if (q.v2 != null) rows.push(['Same street, second summer panorama', f3(q.v2), `From another capture run, ${MONTH[q.mo2 - 1]}.`]);
  $('#c-dl').innerHTML = rows.map(([t, v, p]) => `<div class="row"><dt>${t}</dt><dd>${v}</dd><p>${p}</p></div>`).join('');
  $('#c-link').href = `https://www.mapillary.com/app/?pKey=${encodeURIComponent(q.p)}&focus=photo`;
  const img = $('#c-img'), fig = $('#c-photo');
  fig.hidden = true; state.photo = null; state.photoPix = null; setHint();
  img.onload = () => { if (state.sel !== q) return; fig.hidden = false; state.photo = img; state.photoPix = pixelsOf(img); setHint(); drawViewer(); };
  img.onerror = () => { fig.hidden = true; state.photo = null; state.photoPix = null; setHint(); };
  img.src = `photos/${encodeURIComponent(q.p)}.jpg?v=${DATA_V}`;
  state.ray = null; clearCanvas();
  $('#card').scrollIntoView({ block: 'nearest', behavior: REDUCE ? 'auto' : 'smooth' });
}

function drawRayLegend() {
  const { g, groups, rig } = state.ray;
  const cnt = {}; let n = 0;
  for (let i = 0; i < g.length; i++) { if (GEO.el[i] < rig) continue; n++; const k = groups[g[i]]; cnt[k] = (cnt[k] || 0) + 1; }
  $('#c-legend').innerHTML = RAY_KEYS.map(([label, ks]) => {
    const c = ks.reduce((a, k) => a + (cnt[k] || 0), 0);
    if (ks[0] === 'water' && !c) return '';
    return `<li><i style="background:${RAY_COL[ks[0]]}"></i>${label} ${pct(c / n)}</li>`;
  }).join('') + '<li><i style="background:#ececec"></i>left out (below -50°)</li>';
}

// ---------------- ray viewer ----------------
function makeGeo(R) {
  const n = R.el.length, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), el = Float32Array.from(R.el), az = Float32Array.from(R.az);
  for (let i = 0; i < n; i++) {
    const e = el[i] * Math.PI / 180, a = az[i] * Math.PI / 180;
    x[i] = Math.cos(e) * Math.sin(a); y[i] = Math.cos(e) * Math.cos(a); z[i] = Math.sin(e);   // east, north, up
  }
  return { x, y, z, el, az };
}

function canvasCtx() {
  const cv = $('#rays'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
function clearCanvas() { const { ctx, w, h } = canvasCtx(); ctx.clearRect(0, 0, w, h); }

function startViewer() {
  cancelAnimationFrame(raf);
  if (!state.ray) return;
  let last = performance.now();
  const loop = t => {
    if (state.spin && state.mode === 'sphere') state.yaw += (t - last) / 1000 * 0.22;
    last = t; drawViewer();
    if (state.spin && state.mode === 'sphere' && !$('#card').hidden) raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}

function drawViewer() { if (!state.ray || !GEO) return; const c = canvasCtx(); state.mode === 'sphere' ? drawSphere(c) : drawFlat(c); }

function sphereProj(cx, cy, R) {
  const cyw = Math.cos(state.yaw), syw = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  // world (east, north, up) -> screen x, screen y, depth (negative = facing the viewer)
  return (X, Y, Z) => { const x1 = X * cyw - Y * syw, y1 = X * syw + Y * cyw; return [cx + x1 * R, cy - (y1 * sp + Z * cp) * R, y1 * cp - Z * sp]; };
}

function sphereRing(ctx, proj, elev, front, dash, colors = ['#8a929d', '#d3d7dc']) {
  const e = elev * Math.PI / 180; let prev = null;
  ctx.setLineDash(dash ? [3, 3] : []); ctx.lineWidth = 1; ctx.strokeStyle = front ? colors[0] : colors[1];
  ctx.beginPath();
  for (let a = 0; a <= 360; a += 3) {
    const r = a * Math.PI / 180, p = proj(Math.cos(e) * Math.sin(r), Math.cos(e) * Math.cos(r), Math.sin(e));
    const ok = (p[2] < 0) === front;
    if (ok && prev) ctx.lineTo(p[0], p[1]); else if (ok) ctx.moveTo(p[0], p[1]);
    prev = ok ? p : null;
  }
  ctx.stroke(); ctx.setLineDash([]);
}

function compassLetters(ctx, proj) {
  ctx.font = '600 11px Calibri, Carlito, "Segoe UI", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [lab, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
    const r = a * Math.PI / 180, p = proj(Math.sin(r) * 1.13, Math.cos(r) * 1.13, 0);
    ctx.fillStyle = p[2] < 0 ? '#5b6370' : '#c2c7cd'; ctx.fillText(lab, p[0], p[1]);
  }
}

function drawSphere({ ctx, w, h }) {
  ctx.clearRect(0, 0, w, h);
  const two = !!state.photoPix;
  if (!two) { raySphere(ctx, w / 2, h / 2 + 6, Math.min(w, h) * 0.44, 2.1); return; }
  const R = Math.min(w / 4 - 9, h * 0.42), cy = h / 2 - 6, cl = w / 4 + 3, cr = 3 * w / 4 - 3;
  raySphere(ctx, cl, cy, R, 1.5);
  photoSphere(ctx, cr, cy, R);
  ctx.font = '12px Calibri, Carlito, "Segoe UI", Arial, sans-serif'; ctx.fillStyle = '#5b6370'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('4,000 rays', cl, h - 8); ctx.fillText('photo', cr, h - 8);
}

function raySphere(ctx, cx, cy, R, dot) {
  const { x, y, z, el } = GEO, { g, groups, rig } = state.ray, proj = sphereProj(cx, cy, R);
  ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, Math.PI * 2); ctx.fillStyle = '#f6f7f8'; ctx.fill();
  for (const front of [false, true]) {
    sphereRing(ctx, proj, 0, front, false); sphereRing(ctx, proj, rig, front, true);
    for (let i = 0; i < g.length; i++) {
      const p = proj(x[i], y[i], z[i]);
      if ((p[2] < 0) !== front) continue;
      const out = el[i] < rig;
      ctx.globalAlpha = front ? (out ? 0.35 : 1) : 0.14;
      ctx.fillStyle = out ? '#dedede' : RAY_COL[groups[g[i]]];
      ctx.beginPath(); ctx.arc(p[0], p[1], front ? dot : dot * 0.7, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 6.2832); ctx.fill();
  compassLetters(ctx, proj);
}

// The photo on a sphere: every screen pixel of the disc is turned back into a world direction (the exact inverse of
// sphereProj) and coloured from the levelled panorama, so a dot on the ray sphere and the same spot on the photo
// sphere always show the same direction.
let DISC = null;
function makeDisc(Rd) {
  const side = 2 * Rd + 1, idx = [], gx = [], gu = [], gd = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const a = (i - Rd) / Rd, b = (Rd - j) / Rd, r2 = a * a + b * b;
    if (r2 > 1) continue;
    idx.push(j * side + i); gx.push(a); gu.push(b); gd.push(-Math.sqrt(1 - r2));
  }
  return { Rd, side, n: idx.length, idx: Int32Array.from(idx), gx: Float32Array.from(gx), gu: Float32Array.from(gu), gd: Float32Array.from(gd), img: null };
}

function photoSphere(ctx, cx, cy, R) {
  const dpr = ctx.getTransform().a || 1, Rd = Math.max(8, Math.round(R * dpr));
  if (!DISC || DISC.Rd !== Rd) DISC = makeDisc(Rd);
  if (!DISC.img) DISC.img = ctx.createImageData(DISC.side, DISC.side);
  const out = DISC.img.data, { d: src, w: pw, h: ph } = state.photoPix;
  const cyw = Math.cos(state.yaw), syw = Math.sin(state.yaw), cp = Math.cos(state.pitch), sp = Math.sin(state.pitch);
  const rigZ = Math.sin((state.ray?.rig ?? -50) * Math.PI / 180);
  out.fill(0);
  for (let k = 0; k < DISC.n; k++) {
    const x1 = DISC.gx[k], up = DISC.gu[k], dp = DISC.gd[k];
    const y1 = sp * up + cp * dp, Z = cp * up - sp * dp;            // undo the tilt
    const X = x1 * cyw + y1 * syw, Y = y1 * cyw - x1 * syw;          // undo the turn
    const az = Math.atan2(X, Y), el = Math.asin(Z > 1 ? 1 : Z < -1 ? -1 : Z);
    let u = ((az / Math.PI + 1) * 0.5 * pw) | 0; if (u >= pw) u = pw - 1;
    let v = ((0.5 - el / Math.PI) * ph) | 0; if (v >= ph) v = ph - 1; else if (v < 0) v = 0;
    const si = (v * pw + u) * 4, o = DISC.idx[k] * 4, sh = 0.72 - 0.28 * dp;   // a little darker towards the rim
    if (Z < rigZ) {                                                   // left out of street NVP: faded, as on the ray sphere
      out[o] = 255 - (255 - src[si] * sh) * 0.45; out[o + 1] = 255 - (255 - src[si + 1] * sh) * 0.45; out[o + 2] = 255 - (255 - src[si + 2] * sh) * 0.45;
    } else { out[o] = src[si] * sh; out[o + 1] = src[si + 1] * sh; out[o + 2] = src[si + 2] * sh; }
    out[o + 3] = 255;
  }
  ctx.putImageData(DISC.img, Math.round(cx * dpr) - Rd, Math.round(cy * dpr) - Rd);
  const proj = sphereProj(cx, cy, R);
  sphereRing(ctx, proj, 0, true, false, ['rgba(255,255,255,0.75)', '']);
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = '#cfd3d8'; ctx.lineWidth = 1; ctx.stroke();
  compassLetters(ctx, proj);
}

function pixelsOf(img) {
  try {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  } catch (e) { console.warn('photo pixels not readable', e); return null; }
}

function setHint() {
  const two = state.mode === 'sphere' && state.photoPix;
  $('#c-hint').textContent = state.mode === 'flat'
    ? 'Each dot is one ray, drawn on the photo where there is one: across, the direction from north; up and down, the angle above or below the horizon.'
    : two ? 'Drag to turn both spheres together. Left: each dot is one ray from the camera, coloured by what it reaches. Right: the photo on the same sphere, so each spot shows what that ray reaches.'
      : 'Drag to turn the sphere. Each dot is one ray from the camera.';
}

function drawFlat({ ctx, w, h }) {
  const { el, az } = GEO, { g, groups, rig } = state.ray;
  const m = { l: 30, r: 8, t: 12, b: 24 }, W = w - m.l - m.r, H = h - m.t - m.b;
  const X = a => m.l + (((a + 180) % 360) / 360) * W, Y = e => m.t + (90 - e) / 180 * H;
  ctx.clearRect(0, 0, w, h);
  const photo = state.photo && state.photo.complete && state.photo.naturalWidth ? state.photo : null;
  if (photo) { ctx.drawImage(photo, m.l, Y(90), W, Y(-90) - Y(90)); ctx.fillStyle = 'rgba(255,255,255,0.55)'; }
  else ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(m.l, Y(rig), W, Y(-90) - Y(rig));
  ctx.strokeStyle = '#cfd3d8'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(m.l, Y(0)); ctx.lineTo(m.l + W, Y(0)); ctx.stroke();
  ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(m.l, Y(rig)); ctx.lineTo(m.l + W, Y(rig)); ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < g.length; i++) {
    const out = el[i] < rig;
    if (photo && out) continue;
    ctx.globalAlpha = out ? 0.45 : (photo ? 0.7 : 1);
    ctx.fillStyle = out ? '#dcdcdc' : RAY_COL[groups[g[i]]];
    ctx.beginPath(); ctx.arc(X(az[i]), Y(el[i]), photo ? 1.25 : 1.7, 0, 6.2832); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.fillStyle = '#5b6370';
  ctx.font = '11px Calibri, Carlito, "Segoe UI", Arial, sans-serif'; ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (const e of [90, 0, -50, -90]) ctx.fillText(e + '°', m.l - 4, Y(e));
  ctx.textAlign = 'center';
  for (const [lab, a] of [['S', 180.01], ['W', 270], ['N', 0], ['E', 90]]) ctx.fillText(lab, X(a), h - 10);
}

function bindViewer() {
  const cv = $('#rays'); let drag = null;
  cv.addEventListener('pointerdown', e => { if (state.mode !== 'sphere') return; drag = [e.clientX, e.clientY]; state.spin = false; cv.setPointerCapture(e.pointerId); });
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
  if (onClick) node.addEventListener('click', () => { hideTip(); onClick(); });
}
function yAxis(svg, y, ticks, x0, x1) {
  for (const t of ticks) {
    svgEl('line', { x1: x0, x2: x1, y1: y(t), y2: y(t), stroke: '#eceef1' }, svg);
    svgText(svg, x0 - 5, y(t) + 3.5, t === 0 ? '0' : t.toFixed(1), { class: 'tick', 'text-anchor': 'end' });
  }
}
function band(svg, y, x0, x1, label) {
  svgEl('rect', { x: x0, width: x1 - x0, y: y(0.25), height: y(0.15) - y(0.25), fill: '#efefef' }, svg);
  if (label) svgText(svg, x1 - 2, y(0.25) - 3, '0.15 to 0.25', { class: 'tick', 'text-anchor': 'end' });
}
function hash01(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

function drawCharts() { chartSummer(); chartWinter(); chartPairs(); }

function chartSummer() {
  const H0 = stats.head, fig = $('#ch-summer');
  fig.innerHTML = `<h4>Summer: streets in lower-income tracts see less nature</h4><p class="sub">Median street NVP (dot) and the middle half of segments (bar), by income third and street class; May to October panoramas, ${H0.n_summer} segments. Grey band: 0.15 to 0.25.</p>`;
  const W = 368, H = 232, m = { l: 32, r: 6, t: 14, b: 52 }, y = v => m.t + (1 - v / 0.6) * (H - m.t - m.b);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Median street NVP by income third and street class in summer' }, fig);
  band(svg, y, m.l, W - m.r, false); yAxis(svg, y, [0, 0.2, 0.4, 0.6], m.l, W - m.r);
  const slot = (W - m.l - m.r) / 7, xs = (gi, ii) => m.l + slot * (gi * 4 + ii + 0.5);
  for (const r of stats.summer) {
    const gi = r.cls === 'arterial' ? 0 : 1, ii = INC_KEY.indexOf(r.inc), x = xs(gi, ii);
    svgEl('line', { x1: x, x2: x, y1: y(r.q25), y2: y(r.q75), stroke: INC_COL[ii], 'stroke-width': 3, 'stroke-linecap': 'round' }, svg);
    svgEl('circle', { cx: x, cy: y(r.median), r: 5.5, fill: INC_COL[ii], stroke: '#fff', 'stroke-width': 2 }, svg);
    svgText(svg, x, H - m.b + 14, INC[ii], { class: 'tick', 'text-anchor': 'middle' });
    svgText(svg, x, H - m.b + 26, 'n ' + r.n, { class: 'tick', 'text-anchor': 'middle' });
    const hit = svgEl('rect', { x: x - slot / 2, width: slot, y: m.t, height: H - m.t - m.b, class: 'hit' }, svg);
    hoverable(hit, `<b>${INC[ii]} income third, ${r.cls} streets</b><br>median <b>${f2(r.median)}</b>, middle half ${f2(r.q25)} to ${f2(r.q75)}<br>${pct(r.band)} of segments between 0.15 and 0.25<br>n ${r.n} segments`);
  }
  svgText(svg, xs(0, 1), H - 6, 'Arterial streets', { class: 'grp', 'text-anchor': 'middle' });
  svgText(svg, xs(1, 1), H - 6, 'Local streets', { class: 'grp', 'text-anchor': 'middle' });
  fig.insertAdjacentHTML('beforeend', `<details><summary>Show the numbers</summary><table><tr><th>Group</th><th>n</th><th>Median</th><th>Middle half</th><th>0.15 to 0.25</th></tr>${stats.summer.map(r => `<tr><td>${INC[INC_KEY.indexOf(r.inc)]}, ${r.cls}</td><td>${r.n}</td><td>${f2(r.median)}</td><td>${f2(r.q25)} to ${f2(r.q75)}</td><td>${pct(r.band)}</td></tr>`).join('')}</table></details>`);
}

function chartWinter() {
  const H0 = stats.head, fig = $('#ch-winter'), wi = stats.winter;
  fig.innerHTML = `<h4>Winter: East Palo Alto streets see the least</h4><p class="sub">Street NVP of December to March panoramas; each dot is one street segment (click to open it). The income thirds cover the other three cities. Grey band: 0.15 to 0.25.</p>`;
  const W = 368, H = 236, m = { l: 32, r: 6, t: 14, b: 40 }, y = v => m.t + (1 - v / 0.7) * (H - m.t - m.b);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Winter street NVP by group, with East Palo Alto separate' }, fig);
  band(svg, y, m.l, W - m.r, false); yAxis(svg, y, [0, 0.2, 0.4, 0.6], m.l, W - m.r);
  const keys = ['low', 'middle', 'high', 'epa'], slot = (W - m.l - m.r) / 4.4, pos = [0.5, 1.5, 2.5, 3.9];
  keys.forEach((k, j) => {
    const d = wi[k], x = m.l + slot * pos[j], col = k === 'epa' ? EPA_COL : INC_COL[j];
    for (const [id, v] of d.pts) {
      const cx = x + (hash01(id) - 0.5) * slot * 0.62;
      const c = svgEl('circle', { cx, cy: y(v), r: 2.6, fill: col, 'fill-opacity': 0.5, stroke: 'transparent', 'stroke-width': 5, style: 'cursor:pointer' }, svg);
      const q = byId.get(id);
      hoverable(c, q ? `<b>Street NVP ${f2(v)}</b><br>${streetName(q.n)}, ${CITIES[q.c]}<br>${MONTH[q.mo - 1]} ${q.yr}` : `Street NVP ${f2(v)}`, q ? () => selectPoint(q, true) : null);
    }
    svgEl('rect', { x: x - 15, width: 30, y: y(d.q75), height: y(d.q25) - y(d.q75), fill: 'none', stroke: INK, 'stroke-width': 1.3, rx: 2 }, svg);
    svgEl('line', { x1: x - 17, x2: x + 17, y1: y(d.median), y2: y(d.median), stroke: INK, 'stroke-width': 2.6 }, svg);
    svgText(svg, x, H - m.b + 14, k === 'epa' ? 'East Palo Alto' : INC[j], { class: k === 'epa' ? 'grp' : 'tick', 'text-anchor': 'middle' });
    svgText(svg, x, H - m.b + 26, `n ${d.n}`, { class: 'tick', 'text-anchor': 'middle' });
  });
  fig.insertAdjacentHTML('beforeend', `<p class="sub">Difference in medians, East Palo Alto minus the upper third: ${f2(H0.epa.diff[0])} (95% interval ${f2(H0.epa.diff[1])} to ${f2(H0.epa.diff[2])}, resampling census tracts).</p><details><summary>Show the numbers</summary><table><tr><th>Group</th><th>n</th><th>Tracts</th><th>Median</th><th>Middle half</th></tr>${keys.map((k, j) => `<tr><td>${k === 'epa' ? 'East Palo Alto' : INC[j] + ' (other cities)'}</td><td>${wi[k].n}</td><td>${wi[k].tracts}</td><td>${f2(wi[k].median)}</td><td>${f2(wi[k].q25)} to ${f2(wi[k].q75)}</td></tr>`).join('')}</table></details>`);
}

function chartPairs() {
  const H0 = stats.head, fig = $('#ch-pairs');
  fig.innerHTML = `<h4>The same street, measured twice</h4><p class="sub">Left: two summer panoramas from different capture runs (Spearman ${f2(H0.repeat.rho)}, ${H0.repeat.pairs} streets). Right: summer against winter on the same streets (Spearman ${f2(H0.season_rho)}, ${H0.season.pairs} streets). Points under the dashed line saw less nature the second time.</p>`;
  const W = 368, H = 196, gap = 22, m = { l: 30, r: 4, t: 8, b: 34 }, pw = (W - m.l - m.r - gap - 26) / 2;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Street NVP of the same street measured twice' }, fig);
  const panels = [[stats.repeat, 'first summer', 'second summer', m.l], [stats.season, 'summer', 'winter', m.l + pw + gap + 26]];
  for (const [data, xl, yl, x0] of panels) {
    const ph = H - m.t - m.b, sx = v => x0 + v / 0.65 * pw, sy = v => m.t + (1 - v / 0.65) * ph;
    for (const t of [0, 0.2, 0.4, 0.6]) {
      svgEl('line', { x1: sx(0), x2: sx(0.65), y1: sy(t), y2: sy(t), stroke: '#eceef1' }, svg);
      svgText(svg, x0 - 4, sy(t) + 3.5, t === 0 ? '0' : t.toFixed(1), { class: 'tick', 'text-anchor': 'end' });
      if (t > 0) svgText(svg, sx(t), m.t + ph + 12, t.toFixed(1), { class: 'tick', 'text-anchor': 'middle' });
    }
    svgEl('line', { x1: sx(0), y1: sy(0), x2: sx(0.65), y2: sy(0.65), stroke: '#8a929d', 'stroke-dasharray': '4 3' }, svg);
    for (const [id, a, b, c] of data) {
      const dot = svgEl('circle', { cx: sx(a), cy: sy(b), r: 2.5, fill: EPA_COL, 'fill-opacity': 0.5, stroke: 'transparent', 'stroke-width': 5, style: 'cursor:pointer' }, svg);
      const q = byId.get(id);
      hoverable(dot, `<b>${f2(a)} then ${f2(b)}</b><br>${q ? `${streetName(q.n)}, ` : ''}${CITIES[c]}`, q ? () => selectPoint(q, true) : null);
    }
    svgText(svg, sx(0.325), H - 6, xl, { class: 'tick', 'text-anchor': 'middle' });
    svgText(svg, x0 - 22, sy(0.325), yl, { class: 'tick', 'text-anchor': 'middle', transform: `rotate(-90 ${x0 - 22} ${sy(0.325)})` });
  }
  fig.insertAdjacentHTML('beforeend', `<details><summary>Show the numbers</summary><table><tr><th>Pairs</th><th>n</th><th>Spearman</th><th>Median of the differences</th></tr><tr><td>Summer, summer</td><td>${H0.repeat.pairs}</td><td>${f2(H0.repeat.rho)}</td><td>absolute ${f3(H0.repeat.mad)}</td></tr><tr><td>Summer, winter</td><td>${H0.season.pairs}</td><td>${f2(H0.season_rho)}</td><td>summer minus winter ${f3(H0.season.diff[0])} (${f3(H0.season.diff[1])} to ${f3(H0.season.diff[2])})</td></tr></table></details>`);
}
