// What footprints miss: forward view from building footprints vs levelled street-level photos, Manhattan.
// Data: data/points.json (forward-view-streetlevel, fvsl.compare --web) and views/meta.json (fvsl.webviews).
const V = '20261122';
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const MAX_DRAW_FT = 250;
const FT = 0.3048;

const CAT = {
  open:  { label: 'Open in both', color: 'var(--c-open)', hex: '#2a78d6' },
  veh:   { label: 'Vehicle (footprints: open)', color: 'var(--c-veh)', hex: '#eb6834' },
  veg:   { label: 'Tree (footprints: open)', color: 'var(--c-veg)', hex: '#1baf7a' },
  other: { label: 'Building, fence or wall (footprints: open)', color: 'var(--c-other)', hex: '#52514e' },
  both:  { label: 'Blocked in both', color: 'var(--c-both)', hex: '#c3c2bd' },
  seen:  { label: 'Open in photo only', color: 'var(--c-open)', hex: '#2a78d6', dash: true },
};
const VEHICLES = new Set(['car', 'truck', 'bus', 'train', 'motorcycle', 'bicycle']);
const DIV = ['#c0392b', '#ec8f84', '#bdbcb6', '#6da7ec', '#1c5cab'];
const BAR_GROUPS = [
  ['Car', k => k === 'car', '#eb6834'],
  ['Truck or bus', k => k === 'truck' || k === 'bus' || k === 'train', '#eb6834'],
  ['Tree', k => k === 'vegetation', '#1baf7a'],
  ['Fence or wall', k => k === 'fence' || k === 'wall', '#52514e'],
  ['Building', k => k === 'building', '#52514e'],
  ['Other', () => true, '#8a8984'],
];

const $ = id => document.getElementById(id);
const fmt = n => n.toLocaleString('en-US');
const pct = x => `${Math.round(x * 100)}%`;
const SVGNS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};

let D, META = {}, PTS = [], R = 80, PHIS = [], KINDS = [];
const state = { img: 'all', cls: 'all', sel: null };

function category(p, j) {
  const i = p.i[j];
  if (i == null) return null;
  const fo = p.f[j] >= R, io = i >= R;
  if (fo && io) return 'open';
  if (!fo && !io) return 'both';
  if (!fo && io) return 'seen';
  const k = KINDS[p.kd[j]] || '';
  if (VEHICLES.has(k)) return 'veh';
  if (k === 'vegetation') return 'veg';
  return 'other';
}

const visible = p => (state.img === 'all' || (state.img === 'pano') === !!p.pano) && (state.cls === 'all' || p.c === state.cls);

function spearman(x, y) {
  const rank = a => {
    const idx = a.map((v, i) => [v, i]).sort((m, n) => m[0] - n[0]);
    const r = new Array(a.length);
    for (let s = 0; s < idx.length;) {
      let e = s; while (e + 1 < idx.length && idx[e + 1][0] === idx[s][0]) e++;
      for (let t = s; t <= e; t++) r[idx[t][1]] = (s + e) / 2;
      s = e + 1;
    }
    return r;
  };
  const rx = rank(x), ry = rank(y), n = x.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n, my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}

function rayStats(pts) {
  let fOpen = 0, blocked = 0; const by = {};
  for (const p of pts) for (let j = 0; j < PHIS.length; j++) {
    if (p.i[j] == null || p.f[j] < R) continue;
    fOpen++;
    if (p.i[j] < R) { blocked++; const k = KINDS[p.kd[j]] || ''; by[k] = (by[k] || 0) + 1; }
  }
  return { fOpen, blocked, by };
}

// ---------------- tiles ----------------
function renderTiles() {
  const pano = PTS.filter(p => p.pano), reg = PTS.filter(p => !p.pano);
  $('tN').textContent = fmt(PTS.length); $('nAll').textContent = fmt(PTS.length);
  $('tNsub').textContent = `${fmt(pano.length)} 360° panoramas · ${fmt(reg.length)} dashcam photos`;
  const md = pano.reduce((a, p) => a + p.ti - p.tf, 0) / pano.length;
  $('tDiff').textContent = `${md < 0 ? '−' : '+'}${Math.abs(md).toFixed(0)}°`;
  $('tRhoSub').textContent = `rank agreement between the two, Spearman ρ = ${spearman(pano.map(p => p.tf), pano.map(p => p.ti)).toFixed(2)}`;
  const s = rayStats(pano);
  $('tMiss').textContent = pct(s.blocked / s.fOpen);
  const vv = Object.entries(s.by).filter(([k]) => VEHICLES.has(k) || k === 'vegetation').reduce((a, [, v]) => a + v, 0);
  $('tVeh').textContent = pct(vv / s.blocked);
}

// ---------------- map ----------------
let map;
function geo(p, phi, ft) {
  const a = (p.b + phi) * Math.PI / 180, m = ft * FT;
  return [p.lon + (m * Math.sin(a)) / (111320 * Math.cos(p.lat * Math.PI / 180)), p.lat + (m * Math.cos(a)) / 111320];
}
function pointsGeoJSON() {
  return { type: 'FeatureCollection', features: PTS.map((p, idx) => ({
    type: 'Feature', id: idx, geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
    properties: { idx, d: p.ti - p.tf, pano: p.pano, c: p.c } })) };
}
function fanGeoJSON(p) {
  const feats = [];
  PHIS.forEach((phi, j) => {
    const cat = category(p, j);
    const ft = Math.min(p.f[j], MAX_DRAW_FT);
    feats.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: [[p.lon, p.lat], geo(p, phi, ft)] },
      properties: { col: cat ? CAT[cat].hex : '#9a9993', w: cat ? 2.4 : 1, o: cat ? 0.95 : 0.45 } });
  });
  return { type: 'FeatureCollection', features: feats };
}
function initMap() {
  map = new maplibregl.Map({ container: 'map', style: STYLE_URL, center: [-73.975, 40.772], zoom: 11.6, attributionControl: { compact: true } });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'top-right');
  map.on('load', () => {
    map.addSource('pts', { type: 'geojson', data: pointsGeoJSON() });
    map.addSource('fan', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'fan', type: 'line', source: 'fan', paint: { 'line-color': ['get', 'col'], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'o'] } });
    map.addLayer({ id: 'pts', type: 'circle', source: 'pts', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3.2, 14, 5.5, 17, 8],
      'circle-color': ['step', ['get', 'd'], DIV[0], -45, DIV[1], -15, DIV[2], 15.0001, DIV[3], 45.0001, DIV[4]],
      'circle-stroke-color': ['case', ['boolean', ['feature-state', 'sel'], false], '#16191f', '#ffffff'],
      'circle-stroke-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3, 1],
      'circle-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 1, 0.9] } });
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    map.on('mousemove', 'pts', e => {
      map.getCanvas().style.cursor = 'pointer';
      const p = PTS[e.features[0].properties.idx];
      pop.setLngLat([p.lon, p.lat]).setHTML(`<b>${esc(p.n)}</b><br>θ(80 ft): footprints ${p.tf}°, photo ${p.ti}°`).addTo(map);
    });
    map.on('mouseleave', 'pts', () => { map.getCanvas().style.cursor = ''; pop.remove(); });
    map.on('click', 'pts', e => select(e.features[0].properties.idx, { fly: false }));
    applyFilter();
    const h = new URLSearchParams(location.hash.slice(1)).get('p');
    const k = h && PTS.findIndex(p => p.k === h);
    if (k != null && k >= 0) select(k, { scroll: false });
  });
}
function applyFilter() {
  if (!map || !map.getLayer('pts')) return;
  const f = ['all'];
  if (state.img !== 'all') f.push(['==', ['get', 'pano'], state.img === 'pano' ? 1 : 0]);
  if (state.cls !== 'all') f.push(['==', ['get', 'c'], state.cls]);
  map.setFilter('pts', f.length > 1 ? f : null);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------- detail ----------------
function rayX(p, g, j) {
  const phi = PHIS[j];
  if (g.t === 'cyl') return (phi + 90) / 180 * g.w;
  if (Math.abs(phi) >= 89.9) return null;
  const x = g.w / 2 + g.fp * Math.tan(phi * Math.PI / 180);
  return x >= g.x0 && x <= g.x1 ? x : null;
}
function drawRays(svg, p, g, interactive, tip = $('rayTip'), box = $('photoBox')) {
  svg.innerHTML = '';
  const [cx0, cw] = crop(g);
  svg.setAttribute('viewBox', `${cx0} 0 ${cw} ${g.h}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const sw = cw / 500;                                    // ~1 css px at the panel width
  const top = Math.max(12 * sw, g.hy - 0.30 * g.h), bot = Math.min(g.h - 12 * sw, g.hy + 0.22 * g.h);
  for (let j = 0; j < PHIS.length; j++) {
    const cat = category(p, j); if (!cat) continue;
    const x = rayX(p, g, j); if (x == null) continue;
    const c = CAT[cat];
    el('line', { x1: x, x2: x, y1: top, y2: bot, stroke: '#000', 'stroke-opacity': .25, 'stroke-width': 3 * sw }, svg);
    el('line', { x1: x, x2: x, y1: top, y2: bot, stroke: c.hex, 'stroke-width': 1.4 * sw, 'stroke-opacity': cat === 'both' ? .55 : .85,
      ...(c.dash ? { 'stroke-dasharray': `${5 * sw} ${3 * sw}` } : {}) }, svg);
    el('rect', { x: x - 2.4 * sw, y: 0, width: 4.8 * sw, height: 10 * sw, fill: p.f[j] >= R ? CAT.open.hex : '#8a8984' }, svg);
    el('rect', { x: x - 2.4 * sw, y: g.h - 10 * sw, width: 4.8 * sw, height: 10 * sw, fill: c.hex }, svg);
    if (interactive) {
      const hit = el('line', { x1: x, x2: x, y1: 0, y2: g.h, class: 'hit', 'stroke-width': 10 * sw }, svg);
      hit.addEventListener('mouseenter', ev => rayTip(ev, p, j, tip, box));
      hit.addEventListener('mousemove', ev => moveTip(tip, ev, box));
      hit.addEventListener('mouseleave', () => { tip.hidden = true; });
      hit.addEventListener('click', () => openLightbox());
    }
  }
}
// dashcam views: show only the columns the source photo covers
const crop = g => (g.t === 'persp' && g.x1 > g.x0 ? [g.x0, g.x1 - g.x0 + 1] : [0, g.w]);
function layoutPhoto(img, g) {
  const [x0, cw] = crop(g);
  img.style.width = `${(g.w / cw) * 100}%`; img.style.maxWidth = 'none';
  img.style.marginLeft = `${(-x0 / cw) * 100}%`;
}
function rayTip(ev, p, j, t, box) {
  const phi = PHIS[j];
  const side = phi === 0 ? 'straight ahead' : `${Math.abs(phi)}° ${phi < 0 ? 'left' : 'right'}`;
  const f = p.f[j] >= 1200 ? 'over 1,200 ft' : `${fmt(p.f[j])} ft`;
  const k = KINDS[p.kd[j]] || '';
  const i = p.i[j] >= R ? `open (≥ ${R} ft)` : `${k === 'vegetation' ? 'tree' : k || 'obstruction'} at about ${fmt(p.i[j])} ft`;
  t.innerHTML = `<b>Ray ${side}</b><br>Footprints: first building ${f}<br>Photo: ${i}`;
  t.hidden = false; moveTip(t, ev, box);
}
function openLightbox() {
  const p = PTS[state.sel], g = p && META[p.k]; if (!g) return;
  $('lbTitle').textContent = `${p.n} · ${p.pano ? '360° panorama, forward half plane (90° left to 90° right)' : 'dashcam photo'}`;
  $('lbImg').src = `views/${p.k}.jpg?v=${V}`; layoutPhoto($('lbImg'), g);
  $('lbBox').style.setProperty('--ar', crop(g)[1] / g.h);
  $('lbImg').alt = $('photo').alt;
  drawRays($('lbRays'), p, g, true, $('lbTip'), $('lbBox'));
  $('lbRays').style.display = $('showRays').checked ? '' : 'none';
  $('lbLegend').innerHTML = $('rayLegend').innerHTML + ` · ${$('credit').innerHTML}`;
  $('lightbox').hidden = false; $('lbClose').focus();
}
const closeLightbox = () => { $('lightbox').hidden = true; };
function moveTip(t, ev, box) {
  const r = box.getBoundingClientRect();
  let x = ev.clientX - r.left + 12, y = ev.clientY - r.top + 12;
  if (x + t.offsetWidth > r.width) x = ev.clientX - r.left - t.offsetWidth - 12;
  if (y + t.offsetHeight > r.height) y = Math.max(0, ev.clientY - r.top - t.offsetHeight - 12);
  t.style.left = `${x}px`; t.style.top = `${y}px`;
}
function drawFan(svg, p, which) {
  svg.innerHTML = '';
  const ox = 110, oy = 118, sc = 104 / MAX_DRAW_FT;
  const pt = (phi, ft) => { const a = phi * Math.PI / 180, r = Math.min(ft, MAX_DRAW_FT) * sc; return [ox + r * Math.sin(a), oy - r * Math.cos(a)]; };
  const poly = [[ox, oy]];
  PHIS.forEach((phi, j) => {
    const d = which === 'f' ? p.f[j] : p.i[j];
    poly.push(d == null ? [ox, oy] : pt(phi, d));
  });
  el('polygon', { points: poly.map(q => q.join(',')).join(' '), fill: '#2a78d6', 'fill-opacity': .08 }, svg);
  PHIS.forEach((phi, j) => {
    const d = which === 'f' ? p.f[j] : p.i[j];
    const [x, y] = pt(phi, d == null ? MAX_DRAW_FT : d);
    let col, op = 1, dash;
    if (which === 'f') { col = p.f[j] >= R ? CAT.open.hex : '#8a8984'; if (p.i[j] == null) op = .35; }
    else { const c = category(p, j); if (!c) return; col = CAT[c].hex; if (CAT[c].dash) dash = '3 2'; }
    el('line', { x1: ox, y1: oy, x2: x, y2: y, stroke: col, 'stroke-width': 1.25, 'stroke-opacity': op, ...(dash ? { 'stroke-dasharray': dash } : {}) }, svg);
  });
  const r80 = R * sc;
  el('path', { d: `M ${ox - r80} ${oy} A ${r80} ${r80} 0 0 1 ${ox + r80} ${oy}`, fill: 'none', stroke: '#16191f', 'stroke-dasharray': '3 3', 'stroke-width': .9 }, svg);
  el('text', { x: ox + r80 * 0.72 + 4, y: oy - r80 * 0.72 - 2, 'font-size': 8.5, fill: '#52514e', 'font-family': 'Calibri, Carlito, Arial' }, svg).textContent = '80 ft';
  el('circle', { cx: ox, cy: oy, r: 3, fill: '#16191f' }, svg);
}
function rayLegend(p) {
  const n = {}; for (let j = 0; j < PHIS.length; j++) { const c = category(p, j); if (c) n[c] = (n[c] || 0) + 1; }
  $('rayLegend').innerHTML = Object.keys(CAT).filter(c => n[c]).map(c =>
    `<span><i class="${CAT[c].dash ? 'dash' : ''}" style="background:${CAT[c].hex}"></i>${CAT[c].label} <b>${n[c]}</b></span>`).join('') +
    '<span>Top ticks: footprints · bottom ticks: photo</span>';
}

function select(idx, { fly = true, scroll = true } = {}) {
  const p = PTS[idx]; if (!p) return;
  if (state.sel != null && map) map.setFeatureState({ source: 'pts', id: state.sel }, { sel: false });
  state.sel = idx;
  if (map && map.getSource('fan')) {
    map.setFeatureState({ source: 'pts', id: idx }, { sel: true });
    map.getSource('fan').setData(fanGeoJSON(p));
    if (fly) map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 17), speed: 1.6 });
    else map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 17) });
  }
  history.replaceState(null, '', `#p=${p.k}`);
  $('placeholder').hidden = true; $('sel').hidden = false;
  $('selName').textContent = p.n;
  $('selMeta').textContent = `${p.c === 'a' ? 'Avenue' : 'Local street'} · ${p.pano ? '360° panorama' : 'dashcam photo'}${p.y ? `, ${p.y}` : ''} · direction of travel ${Math.round(p.b)}°`;
  $('selTf').textContent = `${p.tf}°`; $('selTi').textContent = `${p.ti}°`;
  const g = META[p.k], img = $('photo'), svg = $('rays');
  $('rayTip').hidden = true;
  if (g) {
    $('noPhoto').hidden = true; img.hidden = false; svg.style.display = $('showRays').checked ? '' : 'none';
    img.src = `views/${p.k}.jpg?v=${V}`; layoutPhoto(img, g);
    img.alt = `Levelled street-level ${p.pano ? 'panorama' : 'photo'} on ${p.n}, facing the direction of travel`;
    drawRays(svg, p, g, true);
    $('credit').innerHTML = `Photo: ${esc(g.by || 'Mapillary contributor')}, <a href="https://www.mapillary.com/app/?pKey=${p.id}&focus=photo" target="_blank" rel="noopener">Mapillary</a>, CC BY-SA 4.0 (levelled, cropped)`;
  } else {
    img.hidden = true; img.removeAttribute('src'); svg.innerHTML = ''; $('noPhoto').hidden = false;
    $('credit').innerHTML = `<a href="https://www.mapillary.com/app/?pKey=${p.id}&focus=photo" target="_blank" rel="noopener">Open the photo in Mapillary</a>`;
  }
  rayLegend(p);
  drawFan($('fanF'), p, 'f'); drawFan($('fanI'), p, 'i');
  renderScatter();
  if (scroll && window.innerWidth <= 1100) $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------------- charts ----------------
function renderScatter() {
  const svg = $('scatter'); svg.innerHTML = '';
  const W = 560, H = 420, m = { l: 48, r: 14, t: 10, b: 42 };
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const reg = state.img === 'reg';
  const pts = PTS.map((p, idx) => [p, idx]).filter(([p]) => (reg ? !p.pano : p.pano) && (state.cls === 'all' || p.c === state.cls));
  const top = reg ? 55 : 185, step = reg ? 10 : 45, vmax = reg ? 50 : 180;
  const sx = v => m.l + v / top * (W - m.l - m.r), sy = v => H - m.b - v / top * (H - m.t - m.b);
  $('scTitle').textContent = reg ? 'Dashcam photos: θ(80 ft) within ±25° of straight ahead' : '360° panoramas: θ(80 ft) over the forward half plane';
  for (let v = 0; v <= vmax; v += step) {
    el('line', { x1: sx(v), x2: sx(v), y1: sy(0), y2: sy(top), class: 'grid' }, svg);
    el('line', { x1: sx(0), x2: sx(top), y1: sy(v), y2: sy(v), class: 'grid' }, svg);
    el('text', { x: sx(v), y: H - m.b + 16, 'text-anchor': 'middle' }, svg).textContent = `${v}°`;
    el('text', { x: m.l - 7, y: sy(v) + 4, 'text-anchor': 'end' }, svg).textContent = `${v}°`;
  }
  el('line', { x1: sx(0), y1: sy(0), x2: sx(top), y2: sy(top), class: 'diag' }, svg);
  el('text', { x: (m.l + W - m.r) / 2, y: H - 6, 'text-anchor': 'middle' }, svg).textContent = 'θ(80 ft) from building footprints';
  el('text', { x: 13, y: (m.t + H - m.b) / 2, 'text-anchor': 'middle', transform: `rotate(-90 13 ${(m.t + H - m.b) / 2})` }, svg).textContent = 'θ(80 ft) from the photo';
  const jit = k => ((Math.sin(k * 12.9898) * 43758.5453) % 1) * (reg ? 0.9 : 1.6);
  let selNode = null;
  for (const [p, idx] of pts) {
    const c = el('circle', { cx: sx(p.tf + jit(idx)), cy: sy(p.ti + jit(idx + 7)), r: 4, fill: '#2a78d6', 'fill-opacity': .45, stroke: '#fcfcfb', 'stroke-width': 1 }, svg);
    c.addEventListener('click', () => select(idx));
    c.addEventListener('mouseenter', ev => { const t = $('scTip'); t.innerHTML = `<b>${esc(p.n)}</b><br>${p.pano ? 'Panorama' : 'Dashcam'} · footprints ${p.tf}°, photo ${p.ti}°`; t.hidden = false; moveTip(t, ev, svg.parentElement); c.setAttribute('r', 6); });
    c.addEventListener('mousemove', ev => moveTip($('scTip'), ev, svg.parentElement));
    c.addEventListener('mouseleave', () => { $('scTip').hidden = true; c.setAttribute('r', 4); });
    if (idx === state.sel) selNode = [p, idx];
  }
  if (selNode) {
    const [p, idx] = selNode;
    el('circle', { cx: sx(p.tf + jit(idx)), cy: sy(p.ti + jit(idx + 7)), r: 7, fill: '#2a78d6', stroke: '#16191f', 'stroke-width': 2.5, 'pointer-events': 'none' }, svg);
  }
  const rho = pts.length > 5 ? spearman(pts.map(([p]) => p.tf), pts.map(([p]) => p.ti)) : NaN;
  const md = pts.reduce((a, [p]) => a + (p.ti - p.tf), 0) / Math.max(1, pts.length);
  $('scMeta').textContent = `n = ${fmt(pts.length)} locations · Spearman ρ = ${rho.toFixed(2)} · mean difference ${md >= 0 ? '+' : '−'}${Math.abs(md).toFixed(0)}°`;
}
function renderBars() {
  const s = rayStats(PTS.filter(visible));
  const rows = BAR_GROUPS.map(([lab, , col]) => [lab, 0, col]);
  for (const [k, v] of Object.entries(s.by)) {
    const g = BAR_GROUPS.findIndex(([, test]) => test(k)); rows[g][1] += v;
  }
  const max = Math.max(1, ...rows.map(r => r[1]));
  $('bars').innerHTML = rows.filter(r => r[1] > 0).map(([lab, v, col]) =>
    `<div class="bar" title="${lab}: ${fmt(v)} rays"><span class="lab">${lab}</span><span class="track"><span class="fill" style="display:block;width:${v / max * 100}%;background:${col}"></span></span><span class="val">${pct(v / s.blocked)} · ${fmt(v)}</span></div>`).join('');
  $('barMeta').textContent = `${fmt(s.blocked)} of ${fmt(s.fOpen)} rays that footprints call open (${pct(s.blocked / s.fOpen)}) are blocked in the photo`;
}

// ---------------- examples ----------------
function pickExamples() {
  const HIGHWAY = /FDR|Harlem River Drive|Henry Hudson|Bridge|Expressway|Highway|Tunnel|Ramp|West Side/i;
  const withView = PTS.map((p, idx) => [p, idx]).filter(([p]) => META[p.k] && !HIGHWAY.test(p.n));
  const count = (p, test) => { let n = 0; for (let j = 0; j < PHIS.length; j++) if (category(p, j) && p.f[j] >= R && p.i[j] < R && test(KINDS[p.kd[j]] || '')) n++; return n; };
  const used = new Set(), usedEdge = new Set(), out = [];
  const take = (tag, title, score, text) => {
    const best = withView.filter(([p, idx]) => !used.has(idx) && !usedEdge.has(p.k.split('_')[0]))
      .map(([p, idx]) => [score(p), p, idx]).filter(r => r[0] > 0).sort((a, b) => b[0] - a[0])[0];
    if (!best) return;
    const [, p, idx] = best; used.add(idx); usedEdge.add(p.k.split('_')[0]);
    out.push({ idx, p, tag, title, text: text(p) });
  };
  const panoBonus = p => (p.pano ? 1.5 : 1);
  take('Parked cars', 'Cars close the view', p => count(p, k => k === 'car') * panoBonus(p), p => `${count(p, k => k === 'car')} rays open past the footprints end at a car.`);
  take('Street trees', 'Trees close the view', p => count(p, k => k === 'vegetation') * panoBonus(p), p => `${count(p, k => k === 'vegetation')} rays open past the footprints end at a tree.`);
  take('Trucks and buses', 'Large vehicles', p => count(p, k => k === 'truck' || k === 'bus') * panoBonus(p), p => `${count(p, k => k === 'truck' || k === 'bus')} rays end at a truck or bus.`);
  take('Fences and walls', 'Fences, walls, construction', p => count(p, k => k === 'fence' || k === 'wall') * panoBonus(p), p => `${count(p, k => k === 'fence' || k === 'wall')} rays end at a fence or wall.`);
  take('Agreement', 'Footprints and photo agree', p => (p.pano && Math.abs(p.ti - p.tf) <= 5 && p.tf >= 50 && p.tf <= 150 ? 1 + p.tf / 1000 : 0), p => `θ(80 ft) ${p.tf}° from footprints, ${p.ti}° from the photo.`);
  take('Open avenue', 'A wide-open view', p => (p.c === 'a' && p.pano && p.ti >= 140 ? p.ti + p.tf / 10 : 0), p => `θ(80 ft) ${p.tf}° from footprints, ${p.ti}° from the photo.`);
  return out;
}
function renderExamples() {
  const ex = pickExamples();
  $('gallery').innerHTML = ex.map(e => `<button class="card" data-idx="${e.idx}">
      <div class="thumb"><img loading="lazy" src="views/${e.p.k}.jpg?v=${V}" alt="Street-level photo on ${esc(e.p.n)}"></div>
      <div class="txt"><span class="tag">${e.tag}</span><h4>${esc(e.p.n)}</h4><p>${e.text} ${e.p.pano ? 'Panorama' : 'Dashcam'}, ${e.p.c === 'a' ? 'avenue' : 'local street'}.</p></div>
    </button>`).join('');
  $('gallery').querySelectorAll('.card').forEach(b => b.addEventListener('click', () => {
    $('explore').scrollIntoView({ behavior: 'smooth' }); select(+b.dataset.idx, { scroll: false });
  }));
  $('quick').innerHTML = ex.slice(0, 4).map(e => `<button data-idx="${e.idx}">${esc(e.p.n)}<small>${e.title}</small></button>`).join('');
  $('quick').querySelectorAll('button').forEach(b => b.addEventListener('click', () => select(+b.dataset.idx)));
}

// ---------------- controls ----------------
document.querySelectorAll('.seg[data-filter]').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  state[seg.dataset.filter] = b.dataset.v;
  applyFilter(); renderScatter(); renderBars();
}));
$('enlarge').addEventListener('click', openLightbox);
$('photo').addEventListener('click', openLightbox);
$('lbClose').addEventListener('click', closeLightbox);
$('lightbox').addEventListener('click', e => { if (e.target.id === 'lightbox') closeLightbox(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });
$('showRays').addEventListener('change', e => { $('rays').style.display = e.target.checked ? '' : 'none'; });

async function main() {
  const [d, meta] = await Promise.all([
    fetch(`data/points.json?v=${V}`).then(r => r.json()),
    fetch(`views/meta.json?v=${V}`).then(r => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  D = d; META = meta; PTS = d.points; R = d.R; PHIS = d.phis; KINDS = d.kinds;
  if (d.osmDate) $('osmDate').textContent = d.osmDate;
  renderTiles(); renderScatter(); renderBars(); renderExamples();
  initMap();
}
main();
