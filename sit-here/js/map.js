// The map in 3D (MapLibre): streets and buildings from OpenStreetMap, one pin with a bench for each seat.
// Browsers without WebGL get the flat map in map-flat.js, which has the same functions.

const HOUR_CLASSES = [
  { max: 0.01, color: '#fff7d6', label: 'none' },
  { max: 3, color: '#fdd98a', label: 'up to 3 hours' },
  { max: 6, color: '#f0a500', label: '3 to 6 hours' },
  { max: 9, color: '#b86e00', label: '6 to 9 hours' },
  { max: 24, color: '#6b3d00', label: 'more than 9 hours' }
];
const CITY_BOUNDS = [[-74.25, 40.50], [-73.71, 40.915]];
const PIN_ZOOM = 13.6;                              // points when further away, pins when closer
const TILT = 58;                                    // of the 3D view, in degrees

function hoursColor(hours) {
  return HOUR_CLASSES.find(function (c) { return hours <= c.max; }).color;
}
function seatColor(i) {
  return state.colorBy === 'hours' ? hoursColor(state.hours[i]) : COLORS[state.codes[i]];
}
function seatName(seat) {
  return seat.addr || seat.on || 'Bench ' + seat.id;
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
}

// What the popup says about a seat.
function popupContent(i) {
  const box = document.createElement('div');
  const name = document.createElement('b');
  name.textContent = seatName(seats[i]);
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
  return box;
}

// ---------- pins ----------

// A pin with a small bench (or a leaning bar) in it, drawn once for each color.
function drawPin(color, isBench) {
  const w = 34, h = 46, ratio = 3;
  const canvas = document.createElement('canvas');
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  // the foot, the stem and the head
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath(); ctx.ellipse(17, 43.6, 5, 2, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#333333';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(17, 30); ctx.lineTo(17, 43.6); ctx.stroke();
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(17, 16, 14.5, 0, 7); ctx.fill(); ctx.stroke();
  // white on dark colors, dark on light ones
  const rgb = [1, 3, 5].map(function (k) { return parseInt(color.slice(k, k + 2), 16); });
  const isLight = rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 > 150;
  ctx.fillStyle = isLight ? '#222222' : '#ffffff';
  if (isBench) {
    ctx.fillRect(8.5, 9.6, 17, 2.4);                // back
    ctx.fillRect(8.5, 13, 17, 2.4);
    ctx.fillRect(7.3, 17.2, 19.4, 2.8);             // seat
    ctx.fillRect(9.4, 9.6, 2, 14.2);                // legs
    ctx.fillRect(22.6, 9.6, 2, 14.2);
  } else {
    ctx.fillRect(8, 11.6, 18, 3);                   // bar
    ctx.fillRect(10.4, 11.6, 2, 12);
    ctx.fillRect(21.6, 11.6, 2, 12);
  }
  return { image: ctx.getImageData(0, 0, canvas.width, canvas.height), pixelRatio: ratio };
}

// ---------- the map ----------

const map3d = {
  map: null, popup: null, tip: null, is3d: true, isPhoto: false, showBars: false, colors: [], selected: -1,

  // null if this browser cannot draw it
  create: async function (onSelect) {
    if (!window.maplibregl || !hasWebGL()) return false;
    const note = document.getElementById('mapnote');
    const style = await loadStyle(note);
    const first = seats.findIndex(function (s) { return s.id === FIRST_BENCH; });
    const self = this;
    try {
      this.map = new maplibregl.Map({
        container: 'map', style: style, center: [seats[first].lon, seats[first].lat], zoom: 16,
        minZoom: 8.5, maxZoom: 19, maxPitch: 75, pitch: TILT, bearing: openBearing(first),
        attributionControl: { compact: false }, canvasContextAttributes: { antialias: true }
      });
    } catch (e) {
      console.error(e);
      return false;
    }
    const map = this.map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');
    map.addControl(this.viewControl(), 'top-left');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
    map.on('error', function (e) { console.warn(e.error ? e.error.message : e); });
    await new Promise(function (resolve) {
      if (map.isStyleLoaded()) resolve(); else map.once('style.load', resolve);
    });
    this.addLayers();
    this.connect(onSelect);
    return true;
  },

  addLayers: function () {
    const map = this.map;
    const labels = map.getStyle().layers.find(function (l) { return l.type === 'symbol'; });
    const underLabels = labels && labels.id;

    map.addSource('photo', {
      type: 'raster', tileSize: 256, maxzoom: 20, bounds: [-74.276, 40.489, -73.690, 40.928],
      tiles: ['https://tiles.arcgis.com/tiles/yG5s3afENB5iO9fj/arcgis/rest/services/NYC_Orthos_2024/MapServer/tile/{z}/{y}/{x}'],
      attribution: 'Aerial photo 2024: <a href="https://www.nyc.gov/site/oti/index.page">NYC Office of Technology and Innovation</a>'
    });
    map.addLayer({ id: 'photo', type: 'raster', source: 'photo', layout: { visibility: 'none' } }, underLabels);

    // buildings as volumes
    if (map.getSource('openmaptiles')) {
      map.addLayer({
        id: 'buildings', type: 'fill-extrusion', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': '#e4e0d8',
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.92
        }
      });
    }

    // trees and elevated tracks near the selected bench, from the page's own data
    map.addSource('street', { type: 'geojson', data: emptyData() });
    map.addLayer({
      id: 'street', type: 'fill-extrusion', source: 'street', minzoom: 14,
      paint: {
        'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'top'], 'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-opacity': 0.75
      }
    });

    // all seats as points, for the view from far away
    map.addSource('seats', { type: 'geojson', data: {
      type: 'FeatureCollection',
      features: seats.map(function (s, i) { return seatFeature(i, { bench: s.bench ? 1 : 0 }); })
    } });
    map.addLayer({
      id: 'points', type: 'circle', source: 'seats', maxzoom: PIN_ZOOM, filter: ['==', ['get', 'bench'], 1],
      paint: {
        'circle-color': ['coalesce', ['feature-state', 'color'], '#999999'],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 2, 10, 2.5, 12, 4, 13.5, 6],
        'circle-stroke-color': '#333333', 'circle-stroke-width': 0.6
      }
    });

    // pins for the seats in view
    map.addSource('pins', { type: 'geojson', data: emptyData() });
    map.addSource('chosen', { type: 'geojson', data: emptyData() });
    map.addLayer({
      id: 'chosen', type: 'circle', source: 'chosen',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 7, 14, 11, 18, 17], 'circle-color': 'rgba(0, 0, 0, 0)',
        'circle-stroke-color': '#d00000', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'map'
      }
    });
    map.addLayer({
      id: 'pins', type: 'symbol', source: 'pins', minzoom: PIN_ZOOM,
      layout: {
        'icon-image': ['get', 'icon'], 'icon-anchor': 'bottom', 'icon-offset': [0, 2],
        'icon-size': ['interpolate', ['linear'], ['zoom'], 13.6, 0.55, 15, 0.75, 17, 1],
        'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-z-order': 'viewport-y'
      }
    });
  },

  connect: function (onSelect) {
    const map = this.map, self = this;
    map.on('move', function () { self.updatePins(); });
    ['points', 'pins'].forEach(function (layer) {
      map.on('click', layer, function (e) { onSelect(e.features[0].properties.i); });
      map.on('mousemove', layer, function (e) {
        const i = e.features[0].properties.i;
        map.getCanvas().style.cursor = 'pointer';
        if (!self.tip) self.tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8, className: 'tip' });
        self.tip.setLngLat(e.lngLat).setHTML(escapeHtml(seatName(seats[i])) + '<br>' + LABELS[state.codes[i]]).addTo(map);
      });
      map.on('mouseleave', layer, function () {
        map.getCanvas().style.cursor = '';
        if (self.tip) self.tip.remove();
      });
    });
  },

  // 3D or flat, street map or aerial photo
  viewControl: function () {
    const self = this;
    const box = document.createElement('div');
    box.className = 'maplibregl-ctrl map-choice';
    box.innerHTML = '<div><label><input type="radio" name="tilt" value="3d" checked> 3D</label> '
      + '<label><input type="radio" name="tilt" value="2d"> 2D</label></div>'
      + '<div><label><input type="radio" name="ground" value="map" checked> Street map</label></div>'
      + '<div><label><input type="radio" name="ground" value="photo"> Aerial photo, 2024</label></div>';
    box.onchange = function (e) {
      if (e.target.name === 'tilt') self.setTilt(e.target.value === '3d');
      else self.setPhoto(e.target.value === 'photo');
    };
    return { onAdd: function () { return box; }, onRemove: function () { box.remove(); } };
  },

  setTilt: function (is3d) {
    this.is3d = is3d;
    if (this.map.getLayer('buildings')) this.map.setLayoutProperty('buildings', 'visibility', is3d ? 'visible' : 'none');
    this.map.setLayoutProperty('street', 'visibility', is3d ? 'visible' : 'none');
    this.map.easeTo({ pitch: is3d ? TILT : 0, bearing: is3d ? openBearing(state.selected) : 0 });
  },

  setPhoto: function (isPhoto) {
    this.isPhoto = isPhoto;
    this.map.setLayoutProperty('photo', 'visibility', isPhoto ? 'visible' : 'none');
  },

  // the pins inside the window and a little around it
  updatePins: function () {
    if (this.map.getZoom() < PIN_ZOOM - 0.3) return;
    const b = this.map.getBounds(), features = [], names = [], self = this;
    const dLon = (b.getEast() - b.getWest()) * 0.15, dLat = (b.getNorth() - b.getSouth()) * 0.15;
    seats.forEach(function (s, i) {
      if (!s.bench && !self.showBars) return;
      if (s.lon < b.getWest() - dLon || s.lon > b.getEast() + dLon || s.lat < b.getSouth() - dLat || s.lat > b.getNorth() + dLat) return;
      const color = seatColor(i), icon = (s.bench ? 'bench ' : 'bar ') + color;
      if (!self.map.hasImage(icon)) {
        const pin = drawPin(color, !!s.bench);
        self.map.addImage(icon, pin.image, { pixelRatio: pin.pixelRatio });
      }
      features.push(seatFeature(i, { icon: icon }));
      names.push(i + icon);
    });
    const key = names.join();
    if (key === this.pinKey) return;                // nothing has changed
    this.pinKey = key;
    this.map.getSource('pins').setData({ type: 'FeatureCollection', features: features });
  },

  color: function () {
    const map = this.map, old = this.colors;
    seats.forEach(function (s, i) {
      const color = seatColor(i);
      if (old[i] === color) return;
      old[i] = color;
      map.setFeatureState({ source: 'seats', id: i }, { color: color });
    });
    this.updatePins();
    // the walls that face the sun are brighter
    const sun = sunPosition(state.day, state.minute);
    const isUp = sun.elevation > 0;
    map.setLight({
      anchor: 'map', color: '#ffffff', intensity: isUp ? 0.35 : 0.2,
      position: [1.5, isUp ? sun.azimuth : 180, isUp ? Math.min(90 - sun.elevation, 80) : 30]
    });
  },

  showLeaningBars: function (show) {
    this.showBars = show;
    this.map.setFilter('points', show ? null : ['==', ['get', 'bench'], 1]);
    this.updatePins();
  },

  mark: function (i, zoomIn) {
    this.selected = i;
    this.map.getSource('chosen').setData({ type: 'FeatureCollection', features: [seatFeature(i, {})] });
    this.map.getSource('street').setData(emptyData());
    if (zoomIn) this.goTo(i);
  },

  goTo: function (i) {
    const zoom = Math.max(this.map.getZoom(), 16.6);
    const view = { center: [seats[i].lon, seats[i].lat], zoom: zoom, pitch: this.is3d ? TILT : 0, bearing: this.is3d ? openBearing(i) : 0 };
    const p = this.map.project(view.center), c = this.map.getContainer();
    const isNear = this.map.getZoom() > 14 && p.x > -c.clientWidth && p.x < 2 * c.clientWidth && p.y > -c.clientHeight && p.y < 2 * c.clientHeight;
    if (isNear) this.map.easeTo(Object.assign(view, { duration: 900 })); else this.map.jumpTo(view);
  },

  // what stands around the selected bench, once its street is loaded
  showStreet: function (i, street) {
    if (i !== this.selected) return;
    this.map.getSource('street').setData(streetData(i, street));
  },

  showPopup: function (i) {
    this.closePopup();
    this.popup = new maplibregl.Popup({ offset: [0, this.map.getZoom() < PIN_ZOOM ? -8 : -44], anchor: 'bottom', maxWidth: '260px' })
      .setLngLat([seats[i].lon, seats[i].lat]).setDOMContent(popupContent(i)).addTo(this.map);
  },

  closePopup: function () {
    if (this.popup) this.popup.remove();
    this.popup = null;
  },

  wholeCity: function () {
    this.closePopup();
    this.map.fitBounds(CITY_BOUNDS, { pitch: 0, bearing: 0, padding: 4, duration: 0 });
  }
};

// ---------- helpers ----------

function emptyData() { return { type: 'FeatureCollection', features: [] }; }

function seatFeature(i, properties) {
  properties.i = i;
  return { type: 'Feature', id: i, properties: properties, geometry: { type: 'Point', coordinates: [seats[i].lon, seats[i].lat] } };
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch (e) {
    return false;
  }
}

// Looking at a seat from the side where the least stands in the way:
// the table of its sky says how much is open 20 to 50 degrees above the horizon.
function openBearing(i) {
  if (i < 0) return 0;
  let best = 180, most = -1;
  for (let az = 80; az <= 280; az += 5) {
    let open = 0;
    for (let a = az - 20; a <= az + 20; a += 4) {
      for (let el = 20; el <= 50; el += 5) if (skyAt(i, a, el) === SUN) open++;
    }
    open -= Math.abs(az - 180) / 60;                // the south, if several are the same
    if (open > most) { most = open; best = az; }
  }
  return (best + 180) % 360;
}

// Tree crowns as blocks of 2 m and elevated tracks, in longitude and latitude.
function streetData(i, street) {
  const seat = seats[i], turn = toRad(seat.conv);
  const perLat = 1 / 111120, perLon = 1 / (111320 * Math.cos(toRad(seat.lat)));
  const place = function (x, y) {                   // metres east and north on the UTM grid
    return [seat.lon + (x * Math.cos(turn) + y * Math.sin(turn)) * perLon, seat.lat + (y * Math.cos(turn) - x * Math.sin(turn)) * perLat];
  };
  const features = [];
  for (let row = 0; row < 40; row++) {
    for (let col = 0; col < 40; col++) {
      const h = street.crown[row * 40 + col];
      if (!h) continue;
      const x = col * 2 - 40.5 + street.offsetX, y = 40.5 + street.offsetY - row * 2;
      const ring = [place(x, y), place(x + 2, y), place(x + 2, y - 2), place(x, y - 2), place(x, y)];
      features.push({ type: 'Feature', properties: { color: '#6fb383', base: crownBase(h), top: h }, geometry: { type: 'Polygon', coordinates: [ring] } });
    }
  }
  street.solids.forEach(function (solid) {
    if (!solid.isDeck) return;
    const rings = solid.rings.map(function (r) {
      const ring = [];
      for (let k = 0; k < r.length; k += 2) ring.push(place(r[k], r[k + 1]));
      ring.push(ring[0]);
      return ring;
    });
    features.push({ type: 'Feature', properties: { color: '#c08aa0', base: Math.max(solid.height - 2.5, 3.5), top: solid.height }, geometry: { type: 'Polygon', coordinates: rings } });
  });
  return { type: 'FeatureCollection', features: features };
}

// The street map: a plain grey style of OpenFreeMap (no key needed) with green parks and blue water.
// If it cannot be loaded, the picture tiles of OpenStreetMap over the outline of the city, without buildings.
async function loadStyle(note) {
  try {
    const answer = await fetch('https://tiles.openfreemap.org/styles/positron', { signal: AbortSignal.timeout(8000) });
    if (!answer.ok) throw new Error('style ' + answer.status);
    const style = await answer.json();
    const paint = { park: '#d9e8cd', water: '#bcd5e3', landcover_wood: '#d3e4c6' };
    style.layers.forEach(function (l) { if (paint[l.id]) l.paint['fill-color'] = paint[l.id]; });
    return style;
  } catch (e) {
    console.warn(e);
    note.textContent = 'The buildings could not be loaded here, so the map is flat.';
    return {
      version: 8,
      sources: {
        outline: { type: 'geojson', data: 'data/outline.json' },
        osm: {
          type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#cfdde6' } },
        { id: 'shore', type: 'fill', source: 'outline', filter: ['==', ['get', 'kind'], 'shore'], paint: { 'fill-color': '#f4f2ec', 'fill-outline-color': '#8a9aa5' } },
        { id: 'parks', type: 'fill', source: 'outline', filter: ['==', ['get', 'kind'], 'park'], paint: { 'fill-color': '#d5e6c6' } },
        { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.5 } }
      ]
    };
  }
}
