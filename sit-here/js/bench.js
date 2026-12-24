// Everything the page says about the selected bench.

const VIEW_NAMES = ['Sky', 'Buildings', 'Trees', 'Tracks and road decks', 'Road', 'Paving', 'Grass or soil'];

function countCode(codes, code) {
  return codes.filter(function (c) { return c === code; }).length;
}

// 10-minute steps -> "9 h 40 min"
function durationText(steps) {
  const h = Math.floor(steps / 6), m = steps % 6 * 10;
  if (!h) return m + ' min';
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

// periods of direct sun as [start, end] in minutes
function sunPeriods(codes) {
  const periods = [];
  for (let t = 0; t < codes.length; t++) {
    if (codes[t] !== SUN) continue;
    const start = t;
    while (codes[t + 1] === SUN) t++;
    periods.push([TIMES[start], TIMES[t] + 10]);
  }
  return periods;
}

function periodsText(periods) {
  if (!periods.length) return 'never on this day';
  return periods.map(function (p) { return clockText(p[0]) + ' to ' + clockText(p[1]); }).join(', ');
}

// what the bench gets now, and when that changes
function nowText(i) {
  const code = state.codes[i];
  if (code === NO_SUN) return 'The sun is down, or lower than 5 degrees.';
  const periods = sunPeriods(dayCodes(i, state.day));
  if (code === SUN) {
    const current = periods.find(function (p) { return state.minute >= p[0] - 5 && state.minute < p[1]; });
    return 'Direct sun' + (current ? ' until ' + clockText(current[1]) : '') + '.';
  }
  let text = LABELS[code];
  if (code === TREE && (state.day > 335 || state.day < 100)) text = 'Behind bare tree branches (counted as tree shade)';
  const next = periods.find(function (p) { return p[0] > state.minute; });
  if (!periods.length) return text + '. No direct sun at any time on ' + dateText(state.day) + '.';
  return text + (next ? '. Direct sun from ' + clockText(next[0]) + '.' : '. No more direct sun that day.');
}

// what stands between the bench and the sun, from the drawn outlines
function obstacleText(i, street) {
  const code = state.codes[i];
  if (!street || code === SUN || code === NO_SUN) return '';
  const sun = sunPosition(state.day, state.minute);
  const hit = firstObstacle(street, seats[i], sun.azimuth, sun.elevation);
  if (hit.code !== code) return '';
  const what = { 1: 'a building', 2: 'a tree', 3: 'elevated tracks or a road' }[code];
  const far = hit.isNear ? '' : ', outside the plan';
  return 'The sun is behind ' + what + ' about ' + Math.max(1, Math.round(hit.distance)) + ' m away' + far + '.';
}

function placeText(seat) {
  const between = seat.from && seat.to ? 'between ' + seat.from + ' and ' + seat.to : '';
  const district = seat.cd.replace(/^([A-Za-z ]+) (\d+)$/, '$1 community district $2');
  return [between, district].filter(Boolean).join(', ');
}

function setRows(table, rows) {
  const body = table.tBodies[0];
  body.replaceChildren.apply(body, rows.map(function (r) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    const td = document.createElement('td');
    th.textContent = r[0];
    if (r[1] instanceof Node) td.append(r[1]); else td.textContent = r[1];
    tr.append(th, td);
    return tr;
  }));
}

function benchRows(i) {
  const seat = seats[i];
  const codes = dayCodes(i, state.day);
  const sideNames = { N: 'north', S: 'south', E: 'east', W: 'west' };
  const streetView = document.createElement('a');
  streetView.href = 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint='
    + seat.lat.toFixed(6) + ',' + seat.lon.toFixed(6) + '&heading=' + seat.look;
  streetView.target = '_blank';
  streetView.rel = 'noopener';
  streetView.textContent = 'Open in Google Street View';

  const rows = [
    ['Location', placeText(seat) || 'not given'],
    ['Number and type', seat.id + ', ' + seat.type],
    ['Side of the street', sideNames[seat.side] || 'not given'],
    ['Heat vulnerability of the ZIP area', seat.hvi ? seat.hvi + ' (1 lowest, 5 highest)' : 'unknown'],
    ['Direct sun on ' + dateText(state.day), durationText(countCode(codes, SUN))],
    ['Times of direct sun', periodsText(sunPeriods(codes))],
    ['Tree shade', durationText(countCode(codes, TREE))],
    ['Building shade', durationText(countCode(codes, BUILDING))]
  ];
  if (countCode(codes, TRACKS)) rows.push(['Under tracks or a road', durationText(countCode(codes, TRACKS))]);
  rows.push(['Same answer 3 m around', seat.same + '% of eight points (21 July, 2 PM)']);
  rows.push(['Coordinates', seat.lat.toFixed(6) + ', ' + seat.lon.toFixed(6)]);
  rows.push(['Photo', streetView]);
  return rows;
}

function showBenchDetails(i) {
  const seat = seats[i];
  document.getElementById('bench-name').textContent = seatName(seat) + (seat.bench ? '' : ' (leaning bar)');
  setRows(document.getElementById('bench-table'), benchRows(i));
  setRows(document.getElementById('view-table'), VIEW_NAMES
    .map(function (name, k) { return [name, seat.v[k]]; })
    .filter(function (r) { return r[1] >= 1; })
    .map(function (r) { return [r[0], r[1] + '%']; }));
  document.getElementById('rail-note').hidden = !seat.rail;
  document.getElementById('bench-day-label').textContent = dateText(state.day);
  drawDayBar(document.getElementById('bench-day'), [{ codes: dayCodes(i, state.day) }], state.minute);
}

function showBenchNow(i, street) {
  document.getElementById('bench-now').textContent =
    clockText(state.minute) + ', ' + dateText(state.day) + ': ' + nowText(i) + ' ' + obstacleText(i, street);
}

function benchAsText(i) {
  const lines = [seatName(seats[i])];
  benchRows(i).forEach(function (r) { if (typeof r[1] === 'string') lines.push(r[0] + ': ' + r[1]); });
  VIEW_NAMES.forEach(function (name, k) { if (seats[i].v[k] >= 1) lines.push('View, ' + name.toLowerCase() + ': ' + seats[i].v[k] + '%'); });
  lines.push('Model of a clear day, not checked on the street.');
  return lines.join('\n');
}

// Canvas with the right number of pixels for the screen. Returns the 2D context and the size in CSS pixels.
function prepareCanvas(canvas) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx: ctx, w: w, h: h };
}

// One horizontal bar for each row, 6 AM to 8 PM, colored by sun and shade.
function drawDayBar(canvas, rows, minute) {
  const c = prepareCanvas(canvas), ctx = c.ctx;
  if (!c.w) return;
  const left = rows[0].name ? 118 : 12, right = 12, top = 2, axis = 20;
  const barHeight = (c.h - axis - top) / rows.length;
  const x = function (m) { return left + (m - 330) / (1230 - 330) * (c.w - left - right); };
  ctx.font = '12px Arial, sans-serif';
  rows.forEach(function (row, k) {
    const y = top + k * barHeight, h = barHeight - 4;
    ctx.fillStyle = '#eeeeee';
    ctx.fillRect(x(330), y, x(1230) - x(330), h);
    TIMES.forEach(function (m, t) {
      if (row.codes[t] === NO_SUN || m < 330 || m >= 1230) return;
      ctx.fillStyle = COLORS[row.codes[t]];
      ctx.fillRect(x(m), y, x(m + 10) - x(m) + 0.5, h);
    });
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 1;
    ctx.strokeRect(x(330), y, x(1230) - x(330), h);
    if (row.name) {
      ctx.fillStyle = '#222';
      ctx.textAlign = 'right';
      ctx.fillText(row.name, left - 8, y + h / 2 + 4);
    }
  });
  ctx.fillStyle = '#222';
  ctx.textAlign = 'center';
  const step = c.w < 420 ? 180 : 120;
  for (let m = 360; m <= 1200; m += step) {
    ctx.fillRect(x(m) - 0.5, c.h - axis - 3, 1, 5);
    ctx.fillText(m === 720 ? 'noon' : (m / 60 % 12) + (m < 720 ? ' AM' : ' PM'), x(m), c.h - 5);
  }
  if (minute !== undefined && minute >= 330 && minute <= 1230) {
    ctx.strokeStyle = '#d00000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x(minute), 0);
    ctx.lineTo(x(minute), c.h - axis);
    ctx.stroke();
  }
}
