// The view all around from the seat, 360 degrees wide and from 14 degrees below to 84 above the horizon,
// with the path of the sun on the chosen day.

const PANO_TOP = 84, PANO_BOTTOM = -14;
const PANO_W = 720, PANO_H = 196;                 // half a degree for each pixel

const PANO_COLORS = {
  sky: [205, 226, 244], tree: [96, 158, 96], tracks: [160, 72, 108],
  road: [150, 153, 160], paving: [214, 208, 196], grass: [176, 204, 142]
};
// near buildings are darker than far ones
function buildingColor(distance) {
  if (distance < 12) return [96, 100, 112];
  if (distance < 30) return [122, 126, 138];
  if (distance < 80) return [150, 154, 165];
  return [176, 180, 190];
}

function makePanorama(seatIndex, street) {
  const seat = seats[seatIndex];
  const picture = document.createElement('canvas');
  picture.width = PANO_W;
  picture.height = PANO_H;
  const ctx = picture.getContext('2d');
  const image = ctx.createImageData(PANO_W, PANO_H);
  const degPerPixel = (PANO_TOP - PANO_BOTTOM) / PANO_H;
  const elevationOf = function (y) { return PANO_TOP - (y + 0.5) * degPerPixel; };
  const rowOf = function (el) { return Math.round((PANO_TOP - el) / degPerPixel - 0.5); };
  const roads = street.floor.filter(function (f) { return f.kind === 1; });
  const green = street.floor.filter(function (f) { return f.kind === 3; });

  const kind = new Uint8Array(PANO_H);            // codes as in data.js
  const depth = new Float32Array(PANO_H);

  function paint(code, low, high, distance) {
    const first = Math.max(rowOf(high), 0), last = Math.min(rowOf(low), PANO_H - 1);
    for (let y = first; y <= last; y++) {
      if (distance < depth[y]) { depth[y] = distance; kind[y] = code; }
    }
  }
  const angle = function (height, distance) { return toDeg(Math.atan((height - EYE_HEIGHT) / distance)); };

  for (let x = 0; x < PANO_W; x++) {
    const azimuth = (x + 0.5) / PANO_W * 360;
    const deg = Math.floor(azimuth);
    const a = toRad(azimuth - seat.conv);
    const dx = Math.sin(a), dy = Math.cos(a);
    kind.fill(SUN);
    depth.fill(1e9);

    for (const solid of street.solids) {
      const bottom = solid.isDeck ? Math.max(solid.height - 2.5, 3.5) : 0;
      for (const d of wallDistances(solid.rings, dx, dy)) {
        paint(solid.isDeck ? TRACKS : BUILDING, angle(bottom, d), angle(solid.height, d), d);
      }
    }
    for (let r = 1; r < 56; r += r < 14 ? 0.5 : 1) {
      const h = crownHeight(street, dx * r, dy * r);
      if (h) paint(TREE, angle(crownBase(h), r), angle(h, r), r);
    }
    const farBuilding = street.skyline[deg] / 2, farTree = street.skyline[720 + deg] / 2;
    if (farBuilding) paint(BUILDING, 0, farBuilding, street.skyline[360 + deg] * 2);
    if (farTree) paint(TREE, 0, farTree, street.skyline[1080 + deg] * 2);

    for (let y = 0; y < PANO_H; y++) {
      const el = elevationOf(y);
      let code = kind[y], distance = depth[y], color;

      if (el < 0 && EYE_HEIGHT / Math.tan(toRad(-el)) < distance) {
        const r = EYE_HEIGHT / Math.tan(toRad(-el));
        const onRoad = r < 40 && roads.some(function (f) { return insideRings(f.rings, dx * r, dy * r); });
        const onGrass = r < 40 && !onRoad && green.some(function (f) { return insideRings(f.rings, dx * r, dy * r); });
        color = onRoad ? PANO_COLORS.road : onGrass ? PANO_COLORS.grass : PANO_COLORS.paving;
      } else {
        // where the sun can be, the measured sky table decides
        const measured = skyAt(seatIndex, deg, Math.round(el));
        if (measured >= 0 && measured !== code) {
          if (code === SUN) distance = 60;
          code = measured;
        }
        color = code === SUN ? PANO_COLORS.sky
          : code === BUILDING ? buildingColor(distance)
            : code === TREE ? PANO_COLORS.tree : PANO_COLORS.tracks;
      }
      const k = 4 * (y * PANO_W + x);
      image.data[k] = color[0];
      image.data[k + 1] = color[1];
      image.data[k + 2] = color[2];
      image.data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return picture;
}

function drawPanorama(canvas, seatIndex, picture) {
  const c = prepareCanvas(canvas), ctx = c.ctx;
  if (!c.w || !picture) return;
  const left = 34, bottom = 20, w = c.w - left - 2, h = c.h - bottom - 2;
  const x = function (azimuth) { return left + azimuth / 360 * w; };
  const y = function (el) { return 1 + (PANO_TOP - el) / (PANO_TOP - PANO_BOTTOM) * h; };
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(picture, left, 1, w, h);

  // axes
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillStyle = '#222';
  ctx.lineWidth = 1;
  ctx.font = '12px Arial, sans-serif';
  ctx.textAlign = 'right';
  [0, 30, 60].forEach(function (el) {
    ctx.beginPath(); ctx.moveTo(left, y(el)); ctx.lineTo(left + w, y(el)); ctx.stroke();
    ctx.fillText(el + '\u00b0', left - 5, y(el) + 4);
  });
  [['N', 0], ['E', 90], ['S', 180], ['W', 270], ['N', 360]].forEach(function (d) {
    ctx.textAlign = d[1] === 360 ? 'right' : 'center';
    ctx.fillText(d[0], x(d[1]), c.h - 5);
  });
  ctx.strokeStyle = '#666';
  ctx.strokeRect(left, 1, w, h);

  // path of the sun: thick where it reaches the seat, thin and dashed where something hides it
  const hidden = [], inSun = [];                 // lists of lines, each line a list of points
  let previous = null, line = null, lastCode = null;
  for (let m = 300; m <= 1260; m += 5) {
    const sun = sunPosition(state.day, m);
    if (sun.elevation < 0) { previous = null; line = null; continue; }
    const code = shadeCode(seatIndex, skyCell(sun)) === SUN ? SUN : BUILDING;
    if (previous) {
      if (!line || code !== lastCode) {
        line = [previous];
        (code === SUN ? inSun : hidden).push(line);
      }
      line.push(sun);
      lastCode = code;
    }
    previous = sun;
  }
  function strokeLines(lines, color, width, dash) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    lines.forEach(function (points) {
      ctx.beginPath();
      points.forEach(function (p) { ctx.lineTo(x(p.azimuth), y(p.elevation)); });
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  strokeLines(hidden, '#ffffff', 3, []);
  strokeLines(hidden, '#222222', 1.5, [5, 4]);
  strokeLines(inSun, '#5a3b00', 6, []);
  strokeLines(inSun, COLORS[SUN], 3.5, []);
  // hours along the path
  ctx.lineJoin = 'round';
  ctx.font = '11px Arial, sans-serif';
  ctx.textAlign = 'center';
  for (let m = 360; m <= 1200; m += c.w < 500 ? 240 : 120) {
    const sun = sunPosition(state.day, m);
    if (sun.elevation < 2) continue;
    const label = m === 720 ? 'noon' : (m / 60 % 12) + (m < 720 ? ' AM' : ' PM');
    const ty = Math.max(y(sun.elevation) - 9, 11);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.strokeText(label, x(sun.azimuth), ty);
    ctx.fillStyle = '#111';
    ctx.fillText(label, x(sun.azimuth), ty);
  }
  // the sun now
  const now = sunPosition(state.day, state.minute);
  if (now.elevation > 0) {
    ctx.beginPath();
    ctx.arc(x(now.azimuth), y(now.elevation), 7, 0, 7);
    ctx.fillStyle = state.codes[seatIndex] === SUN ? COLORS[SUN] : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#d00000';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
