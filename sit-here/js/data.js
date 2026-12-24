// Loading and reading the data files.
//
//   data/seats.json      first row: column names, then one row for each seat
//   data/sky.json        what hides each degree of the sky from each seat
//   data/near/NN.json    buildings, trees and roads within 41 m of 80 neighbouring seats
//   data/outline.json shoreline, parks and community district borders

const SUN = 0, BUILDING = 1, TREE = 2, TRACKS = 3, NO_SUN = 255;

const LABELS = {
  0: 'Direct sun',
  1: 'Building shade',
  2: 'Tree shade',
  3: 'Under tracks or a road',
  255: 'Sun is down or below 5 degrees'
};
const COLORS = { 0: '#f0a500', 1: '#2b4a9b', 2: '#3da35d', 3: '#a0305a', 255: '#999999' };

let seats = [];
let benchCount = 0;
let skyBytes = null;

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ' ' + response.status);
  return response.json();
}

// the binary files are gzipped and written as base64 text
async function unpack(base64) {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function loadSeats() {
  const [rows, sky] = await Promise.all([getJson('data/seats.json'), getJson('data/sky.json')]);
  const names = rows[0];
  seats = rows.slice(1).map(function (row) {
    const seat = {};
    names.forEach(function (name, k) { seat[name] = row[k]; });
    // angle between grid north (UTM 18N) and true north, in degrees
    seat.conv = (seat.lon + 75) * Math.sin(toRad(seat.lat));
    return seat;
  });
  skyBytes = await unpack(sky.sky);
  benchCount = seats.filter(function (s) { return s.bench; }).length;
}

// ---------- the sky table ----------
// One value for each degree: azimuth 55 to 305, elevation 5 to 76, 2 bits each.

const SKY_AZ0 = 55, SKY_AZ_COUNT = 251, SKY_EL0 = 5, SKY_EL_COUNT = 72, SKY_EL_USED = 70;
const SKY_BYTES_PER_SEAT = SKY_AZ_COUNT * SKY_EL_COUNT / 4;

// position in the table for a sun position, or -1 if the sun is too low
function skyCell(sun) {
  if (sun.elevation <= SKY_EL0) return -1;
  const a = Math.min(Math.max(Math.round(sun.azimuth) - SKY_AZ0, 0), SKY_AZ_COUNT - 1);
  const e = Math.min(Math.max(Math.round(sun.elevation) - SKY_EL0, 0), SKY_EL_USED - 1);
  return a * SKY_EL_COUNT + e;
}

// 0 direct sun, 1 building, 2 tree, 3 tracks or road deck, 255 no sun
function shadeCode(seatIndex, cell) {
  if (cell < 0) return NO_SUN;
  const byte = skyBytes[seatIndex * SKY_BYTES_PER_SEAT + (cell >> 2)];
  return (byte >> (2 * (cell & 3))) & 3;
}

// what hides one direction of the sky, or -1 outside the table
function skyAt(seatIndex, azimuth, elevation) {
  if (azimuth < SKY_AZ0 || azimuth >= SKY_AZ0 + SKY_AZ_COUNT) return -1;
  if (elevation < SKY_EL0 || elevation >= SKY_EL0 + SKY_EL_USED) return -1;
  return shadeCode(seatIndex, (azimuth - SKY_AZ0) * SKY_EL_COUNT + elevation - SKY_EL0);
}

// the whole day of one seat, one value for each entry of TIMES
function dayCodes(seatIndex, day) {
  return TIMES.map(function (m) { return shadeCode(seatIndex, skyCell(sunPosition(day, m))); });
}

// ---------- the street around a seat ----------

const SEATS_PER_FILE = 80;
const streetFiles = {};

function loadStreet(seatIndex) {
  const n = Math.floor(seatIndex / SEATS_PER_FILE);
  if (!streetFiles[n]) {
    const url = 'data/near/' + String(n).padStart(2, '0') + '.json';
    streetFiles[n] = getJson(url)
      .then(function (json) { return unpack(json.near); })
      .then(readStreets)
      .catch(function (error) { delete streetFiles[n]; throw error; });
  }
  return streetFiles[n].then(function (list) { return list[seatIndex % SEATS_PER_FILE]; });
}

// Coordinates are metres east and north of the seat, stored as one byte from -41 to 41.
function readStreets(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const count = view.getUint32(0, true);
  const outlineLength = view.getUint32(4, true);
  let pos = 8;

  function coordinate() { return bytes[pos++] / 255 * 82 - 41; }
  function readRings() {
    const rings = [];
    let n = bytes[pos++];
    while (n--) {
      const points = bytes[pos] | bytes[pos + 1] << 8;
      pos += 2;
      const ring = new Float32Array(2 * points);
      for (let i = 0; i < ring.length; i++) ring[i] = coordinate();
      rings.push(ring);
    }
    return rings;
  }
  function readPoints() {
    const points = [];
    let n = bytes[pos++];
    while (n--) points.push([coordinate(), coordinate(), bytes[pos++]]);
    return points;
  }

  const streets = [];
  for (let s = 0; s < count; s++) {
    const street = { offsetX: (bytes[pos] - 128) / 100, offsetY: (bytes[pos + 1] - 128) / 100, solids: [], floor: [] };
    pos += 2;
    let n = bytes[pos++];
    while (n--) {
      const isDeck = bytes[pos++], height = bytes[pos++];
      street.solids.push({ isDeck: isDeck, height: height, rings: readRings() });
    }
    n = bytes[pos++];
    while (n--) {
      const kind = bytes[pos++];                      // 1 road, 3 grass, 4 water, 5 soil
      street.floor.push({ kind: kind, rings: readRings() });
    }
    street.trunks = readPoints();
    street.columns = readPoints();
    streets.push(street);
  }

  // tree crown heights, 40 x 40 cells of 2 m, then the skyline beyond 41 m
  pos = 8 + outlineLength;
  for (const street of streets) { street.crown = bytes.subarray(pos, pos + 1600); pos += 1600; }
  for (const street of streets) { street.skyline = bytes.subarray(pos, pos + 1440); pos += 1440; }
  return streets;
}
