// Plan of the street around the selected bench, 82 x 82 m, north up, with the shadows of the chosen hour.

function tracePath(ctx, rings, moveX, moveY) {
  ctx.beginPath();
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      if (i) ctx.lineTo(r[i] + moveX, r[i + 1] + moveY); else ctx.moveTo(r[i] + moveX, r[i + 1] + moveY);
    }
    ctx.closePath();
  }
}

// Fills the area that an outline covers while it moves from (x1, y1) to (x2, y2).
function fillSweep(ctx, rings, x1, y1, x2, y2) {
  tracePath(ctx, rings, x1, y1);
  ctx.fill('evenodd');
  tracePath(ctx, rings, x2, y2);
  ctx.fill('evenodd');
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      ctx.beginPath();
      ctx.moveTo(r[j] + x1, r[j + 1] + y1);
      ctx.lineTo(r[i] + x1, r[i + 1] + y1);
      ctx.lineTo(r[i] + x2, r[i + 1] + y2);
      ctx.lineTo(r[j] + x2, r[j + 1] + y2);
      ctx.fill();
    }
  }
}

function areaAndCenter(r) {
  let area = 0, cx = 0, cy = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const cross = r[j] * r[i + 1] - r[i] * r[j + 1];
    area += cross / 2;
    cx += (r[j] + r[i]) * cross;
    cy += (r[j + 1] + r[i + 1]) * cross;
  }
  return { area: Math.abs(area), x: cx / (6 * area), y: cy / (6 * area) };
}

function drawPlan(canvas, seatIndex, street) {
  const c = prepareCanvas(canvas), ctx = c.ctx, seat = seats[seatIndex];
  if (!c.w || !street) return;
  const scale = c.w / 82;                       // pixels per metre
  const ratio = canvas.width / c.w;
  const toMetres = function (g) { g.setTransform(scale * ratio, 0, 0, -scale * ratio, canvas.width / 2, canvas.height / 2); };

  // ground
  ctx.fillStyle = '#e9e5dc';
  ctx.fillRect(0, 0, c.w, c.h);
  toMetres(ctx);
  const floorColors = { 3: '#cfe0b0', 4: '#a9cde4', 5: '#d6c4ab', 1: '#c3c5c9' };
  [3, 4, 5, 1].forEach(function (kind) {
    street.floor.forEach(function (f) {
      if (f.kind !== kind) return;
      tracePath(ctx, f.rings, 0, 0);
      ctx.fillStyle = floorColors[kind];
      ctx.fill('evenodd');
    });
  });

  // shadows, drawn on a second canvas so that overlapping ones do not get darker
  const sun = sunPosition(state.day, state.minute);
  const gridAz = toRad(sun.azimuth - seat.conv);
  const sunX = Math.sin(gridAz), sunY = Math.cos(gridAz);
  const sunIsUp = sun.elevation > 5;
  if (sunIsUp) {
    const perMetre = 1 / Math.tan(toRad(sun.elevation));      // length of the shadow of 1 m
    const shadowX = -sunX * perMetre, shadowY = -sunY * perMetre;
    const layer = document.createElement('canvas');
    layer.width = canvas.width;
    layer.height = canvas.height;
    const s = layer.getContext('2d');
    toMetres(s);
    s.fillStyle = '#1e2a4a';
    street.solids.forEach(function (solid) {
      const from = solid.isDeck ? Math.max(solid.height - 2.5, 3.5) : 0;
      fillSweep(s, solid.rings, shadowX * from, shadowY * from, shadowX * solid.height, shadowY * solid.height);
    });
    for (let row = 0; row < 40; row++) {
      for (let col = 0; col < 40; col++) {
        const h = street.crown[row * 40 + col];
        if (!h) continue;
        const x = col * 2 - 40.5 + street.offsetX, y = 40.5 + street.offsetY - row * 2;
        const cell = [[x, y, x + 2, y, x + 2, y - 2, x, y - 2]];
        const base = crownBase(h);
        fillSweep(s, cell, shadowX * base, shadowY * base, shadowX * h, shadowY * h);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.42;
    ctx.drawImage(layer, 0, 0);
    ctx.globalAlpha = 1;
    toMetres(ctx);
  }

  // tree crowns and trunks
  ctx.fillStyle = 'rgba(61, 163, 93, 0.45)';
  for (let row = 0; row < 40; row++) {
    for (let col = 0; col < 40; col++) {
      if (street.crown[row * 40 + col]) ctx.fillRect(col * 2 - 40.5 + street.offsetX, 38.5 + street.offsetY - row * 2, 2, 2);
    }
  }
  ctx.fillStyle = '#6b4a2b';
  street.trunks.forEach(function (t) { ctx.beginPath(); ctx.arc(t[0], t[1], 0.45, 0, 7); ctx.fill(); });

  // buildings, then elevated tracks
  street.solids.forEach(function (solid) {
    tracePath(ctx, solid.rings, 0, 0);
    ctx.fillStyle = solid.isDeck ? 'rgba(160, 48, 90, 0.35)' : '#ffffff';
    ctx.strokeStyle = solid.isDeck ? '#a0305a' : '#555555';
    ctx.lineWidth = 1 / scale;
    ctx.fill('evenodd');
    ctx.stroke();
  });
  ctx.fillStyle = '#a0305a';
  street.columns.forEach(function (p) { ctx.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8); });

  // from here on in pixels
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const px = function (x) { return c.w / 2 + x * scale; };
  const py = function (y) { return c.h / 2 - y * scale; };

  // heights
  ctx.font = '11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  street.solids.forEach(function (solid) {
    const center = areaAndCenter(solid.rings[0]);
    if (center.area < 90 || Math.abs(center.x) > 37 || Math.abs(center.y) > 38) return;
    ctx.fillStyle = solid.isDeck ? '#6d1f3c' : '#333333';
    ctx.fillText(solid.height + ' m', px(center.x), py(center.y));
  });

  // line toward the sun
  if (sunIsUp) {
    const hit = firstObstacle(street, seat, sun.azimuth, sun.elevation);
    const edge = 38 / Math.max(Math.abs(sunX), Math.abs(sunY));
    const end = hit.code !== SUN && state.codes[seatIndex] !== SUN ? Math.min(hit.distance, edge) : edge;
    ctx.strokeStyle = '#d08a00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px(0), py(0));
    ctx.lineTo(px(sunX * end), py(sunY * end));
    ctx.stroke();
    if (end < edge) {
      ctx.strokeStyle = '#d00000';
      const x = px(sunX * end), y = py(sunY * end);
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5);
      ctx.moveTo(x - 5, y + 5); ctx.lineTo(x + 5, y - 5);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(px(sunX * edge), py(sunY * edge), 8, 0, 7);
    ctx.fillStyle = COLORS[SUN];
    ctx.fill();
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // the bench and other seats inside the plan
  seats.forEach(function (other, i) {
    const x = other.x - seat.x, y = other.y - seat.y;
    if (i === seatIndex || Math.abs(x) > 40 || Math.abs(y) > 40) return;
    drawSeat(ctx, px(x), py(y), 4, COLORS[state.codes[i]], '#333');
  });
  drawSeat(ctx, px(0), py(0), 6, COLORS[state.codes[seatIndex]], '#d00000');

  drawNorthArrow(ctx, 20, 14);
  drawScaleBar(ctx, 42, 20, 10 * scale);
  ctx.strokeStyle = '#666';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, c.w - 1, c.h - 1);
}

function drawSeat(ctx, x, y, size, fill, line) {
  ctx.fillStyle = fill;
  ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
  ctx.strokeStyle = line;
  ctx.lineWidth = size > 5 ? 2.5 : 1;
  ctx.strokeRect(x - size, y - size, 2 * size, 2 * size);
}

function drawNorthArrow(ctx, x, y) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 12, y - 8, 24, 42);
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.moveTo(x, y - 4); ctx.lineTo(x - 6, y + 14); ctx.lineTo(x + 6, y + 14);
  ctx.fill();
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y + 24);
}

function drawScaleBar(ctx, x, y, length) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 4, y - 14, length + 40, 22);
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y - 3, length, 4);
  ctx.font = '11px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('10 m', x + length + 5, y - 2);
}
