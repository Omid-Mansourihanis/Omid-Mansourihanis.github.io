// The city map (Leaflet).

const HOUR_CLASSES = [
  { max: 0.01, color: '#fff7d6', label: 'none' },
  { max: 3, color: '#fdd98a', label: 'up to 3 hours' },
  { max: 6, color: '#f0a500', label: '3 to 6 hours' },
  { max: 9, color: '#b86e00', label: '6 to 9 hours' },
  { max: 24, color: '#6b3d00', label: 'more than 9 hours' }
];

let map = null;
let benchLayer = null;
let barLayer = null;
let selectedRing = null;
const markers = [];

function markerRadius() {
  const z = map.getZoom();
  if (z <= 10) return 2;
  if (z <= 11) return 2.5;
  if (z <= 13) return 4;
  if (z <= 15) return 6;
  return 8;
}

function hoursColor(hours) {
  return HOUR_CLASSES.find(function (c) { return hours <= c.max; }).color;
}

function seatName(seat) {
  return seat.addr || seat.on || 'Bench ' + seat.id;
}

// Two backgrounds to choose from. Neither needs a key.
function addBackgrounds() {
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 20, maxNativeZoom: 19, className: 'street-tiles', referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  const photo = L.tileLayer('https://tiles.arcgis.com/tiles/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Orthos_2024/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 20, bounds: [[40.489, -74.276], [40.928, -73.690]],
    attribution: 'Aerial photo 2024: <a href="https://www.nyc.gov/site/oti/index.page">NYC Office of Technology and Innovation</a>'
  });
  L.control.layers({ 'Street map': street, 'Aerial photo, 2024': photo }, null, { position: 'topleft', collapsed: window.innerWidth < 700 }).addTo(map);
  street.addTo(map);

  // if one background cannot be loaded, show the other one; the city outline lies under both
  const failed = [];
  [street, photo].forEach(function (layer) {
    let loaded = 0, errors = 0;
    layer.on('tileload', function () { loaded++; });
    layer.on('tileerror', function () {
      errors++;
      if (errors < 3 || loaded > 0 || failed.indexOf(layer) >= 0) return;
      failed.push(layer);
      map.removeLayer(layer);
      const other = layer === street ? photo : street;
      if (failed.indexOf(other) < 0) other.addTo(map);
      document.getElementById('mapnote').textContent = failed.length === 2
        ? 'No map background could be loaded here, so only the city outline is shown.'
        : (layer === street ? 'The street map' : 'The aerial photo') + ' could not be loaded here.';
    });
  });
}

// in the view of the whole city, everything outside its shore is paler
function fadeSurroundings(geojson) {
  const rings = [[[-60, 35], [-60, 46], [-88, 46], [-88, 35]]];
  geojson.features.forEach(function (f) {
    if (f.properties.kind !== 'shore') return;
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    polygons.forEach(function (p) { rings.push(p[0]); });
  });
  const pane = map.createPane('fade');
  pane.style.zIndex = 250;
  pane.style.pointerEvents = 'none';
  L.polygon(rings.map(function (ring) { return ring.map(function (c) { return [c[1], c[0]]; }); }), {
    pane: 'fade', renderer: L.canvas({ pane: 'fade' }), interactive: false, stroke: false, fillColor: '#ffffff', fillOpacity: 0.6
  }).addTo(map);
  function update() { pane.style.display = map.getZoom() < 13 ? '' : 'none'; }
  map.on('zoomend', update);
  update();
}

function createMap(onSelect) {
  map = L.map('map', { preferCanvas: true, renderer: L.canvas({ tolerance: 5 }), minZoom: 9, maxZoom: 20 });
  map.fitBounds([[40.50, -74.25], [40.915, -73.71]]);

  addBackgrounds();
  map.createPane('outline').style.zIndex = 150;            // under the backgrounds
  fetch('data/outline.json').then(function (r) { return r.json(); }).then(function (geojson) {
    L.geoJSON(geojson, {
      pane: 'outline', renderer: L.canvas({ pane: 'outline' }), interactive: false,
      style: function (f) {
        if (f.properties.kind === 'shore') return { color: '#8a9aa5', weight: 1, fillColor: '#f4f2ec', fillOpacity: 1 };
        if (f.properties.kind === 'park') return { stroke: false, fillColor: '#d5e6c6', fillOpacity: 1 };
        return { color: '#b9b9b9', weight: 1, fill: false };
      }
    }).addTo(map);
    fadeSurroundings(geojson);
  });
  L.control.scale().addTo(map);

  benchLayer = L.featureGroup().addTo(map);
  barLayer = L.featureGroup();
  const radius = markerRadius();
  seats.forEach(function (seat, i) {
    const marker = L.circleMarker([seat.lat, seat.lon], {
      radius: radius, stroke: true, weight: 0.5, color: '#333', fillOpacity: 0.95, fillColor: '#999'
    });
    marker.seatIndex = i;
    markers.push(marker);
    marker.addTo(seat.bench ? benchLayer : barLayer);
  });

  [benchLayer, barLayer].forEach(function (layer) {
    layer.on('click', function (e) { onSelect(e.layer.seatIndex); });
    layer.bindTooltip(function (marker) {
      const i = marker.seatIndex;
      return escapeHtml(seatName(seats[i])) + '<br>' + LABELS[state.codes[i]];
    });
  });

  map.on('zoomend', function () {
    const r = markerRadius();
    markers.forEach(function (m) { m.setRadius(r); });
    if (selectedRing) selectedRing.setRadius(r + 5);
  });
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
}

function colorMarkers() {
  const byHours = state.colorBy === 'hours';
  markers.forEach(function (marker, i) {
    const color = byHours ? hoursColor(state.hours[i]) : COLORS[state.codes[i]];
    if (marker.options.fillColor !== color) marker.setStyle({ fillColor: color });
  });
}

function showLeaningBars(show) {
  if (show) barLayer.addTo(map); else barLayer.remove();
}

function markSelected(i, zoomIn) {
  const position = [seats[i].lat, seats[i].lon];
  if (!selectedRing) {
    selectedRing = L.circleMarker(position, { radius: markerRadius() + 5, color: '#d00000', weight: 3, fill: false, interactive: false }).addTo(map);
  }
  selectedRing.setLatLng(position);
  if (zoomIn) map.setView(position, Math.max(map.getZoom(), 17));
}

function showPopup(i) {
  const seat = seats[i];
  const box = document.createElement('div');
  const name = document.createElement('b');
  name.textContent = seatName(seat);
  const text = document.createElement('div');
  const steps = countCode(dayCodes(i, state.day), SUN);
  text.textContent = LABELS[state.codes[i]] + ' at ' + clockText(state.minute) + '. '
    + (steps ? durationText(steps) + ' of' : 'No') + ' direct sun on ' + dateText(state.day) + '.';
  const link = document.createElement('a');
  link.href = '#bench';
  link.textContent = 'Details of this bench';
  link.onclick = function (e) {
    e.preventDefault();
    document.getElementById('bench').scrollIntoView();
  };
  box.append(name, text, link);
  L.popup().setLatLng([seat.lat, seat.lon]).setContent(box).openOn(map);
}
