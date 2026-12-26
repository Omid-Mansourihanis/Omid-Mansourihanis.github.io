// Page state and controls.

const FIRST_BENCH = 'SEAT.2025.0658';           // 501 W 135 Street

const state = {
  day: JULY_21,
  minute: 840,
  selected: -1,
  street: null,          // outlines around the selected bench
  panorama: null,
  codes: [],             // sun or shade now, one value for each seat
  hours: [],             // hours of direct sun on the chosen day
  colorBy: 'now'
};
// The map: map3d, or mapFlat where 3D is not possible. Until it is ready its functions do nothing.
const nothing = function () {};
let cityMap = { color: nothing, showLeaningBars: nothing, mark: nothing, showStreet: nothing, showPopup: nothing, closePopup: nothing, wholeCity: nothing };
let timer = null;

function $(id) { return document.getElementById(id); }

// ---------- updating the page ----------

function updateCodes() {
  const cell = skyCell(sunPosition(state.day, state.minute));
  state.codes = seats.map(function (s, i) { return shadeCode(i, cell); });
}

function updateHours() {
  const cells = TIMES.map(function (m) { return skyCell(sunPosition(state.day, m)); }).filter(function (c) { return c >= 0; });
  state.hours = seats.map(function (s, i) {
    return cells.filter(function (cell) { return shadeCode(i, cell) === SUN; }).length / 6;
  });
}

function updateCounts() {
  const count = { 0: 0, 1: 0, 2: 0, 3: 0, 255: 0 };
  seats.forEach(function (s, i) { if (s.bench) count[state.codes[i]]++; });
  const isDown = count[NO_SUN] > 0;
  $('count-title').textContent = clockText(state.minute) + ', ' + dateText(state.day) + ', clear sky';
  [SUN, TREE, BUILDING, TRACKS].forEach(function (code) {
    $('count-' + code).textContent = isDown ? '-' : count[code].toLocaleString('en-US');
    $('share-' + code).textContent = isDown ? '-' : Math.round(100 * count[code] / benchCount) + '%';
  });
  $('sun-down').hidden = !isDown;
}

function updateLegend() {
  const byHours = state.colorBy === 'hours';
  $('legend-title').textContent = byHours ? 'Direct sun on ' + dateText(state.day) : 'At ' + clockText(state.minute);
  const rows = byHours
    ? HOUR_CLASSES.map(function (c) { return [c.color, c.label]; })
    : [SUN, TREE, BUILDING, TRACKS].map(function (code) { return [COLORS[code], LABELS[code].toLowerCase()]; });
  $('legend-rows').replaceChildren.apply($('legend-rows'), rows.map(function (r) {
    const li = document.createElement('li');
    const swatch = document.createElement('i');
    swatch.style.background = r[0];
    li.append(swatch, r[1]);
    return li;
  }));
}

function updateBenchPictures() {
  if (state.selected < 0) return;
  showBenchNow(state.selected, state.street);
  drawDayBar($('bench-day'), [{ codes: dayCodes(state.selected, state.day) }], state.minute);
  drawPlan($('plan'), state.selected, state.street);
  drawPanorama($('panorama'), state.selected, state.panorama);
}

function setMinute(minute) {
  state.minute = Math.min(Math.max(minute, 300), 1260);
  $('hour').value = state.minute;
  $('hour-text').textContent = clockText(state.minute);
  updateCodes();
  updateCounts();
  updateLegend();
  cityMap.color();
  document.querySelectorAll('.popup-text').forEach(function (text) { text.textContent = popupText(state.selected); });
  if (dayChart) dayChart.draw();
  updateBenchPictures();
}

function setDay(day) {
  state.day = day;
  $('day').value = day;
  $('day-text').textContent = dateText(day);
  updateHours();
  drawDayChart();
  setMinute(state.minute);
  if (state.selected >= 0) showBenchDetails(state.selected);
}

// ---------- choosing a bench ----------

function hashOf(seat) { return seat.id.replace(/[^A-Za-z0-9]+/g, '-'); }

async function selectBench(i, options) {
  options = options || {};
  state.selected = i;
  state.street = null;
  state.panorama = null;
  $('bench-message').textContent = options.message || '';
  cityMap.mark(i, options.zoom !== false);
  if (options.popup !== false) cityMap.showPopup(i); else cityMap.closePopup();
  showBenchDetails(i);
  updateBenchPictures();
  if (options.keepHash !== true) {
    try { history.replaceState(null, '', '#' + hashOf(seats[i])); } catch (e) { /* not allowed in some frames */ }
  }
  try {
    const street = await loadStreet(i);
    if (state.selected !== i) return;                 // another bench was chosen meanwhile
    state.street = street;
    cityMap.showStreet(i, street);
    state.panorama = makePanorama(i, street);
    updateBenchPictures();
  } catch (e) {
    console.error(e);
    $('bench-message').textContent = 'The street around this bench could not be loaded.';
  }
}

function nearestBench(wantSun) {
  const here = seats[state.selected];
  let best = -1, bestDistance = Infinity;
  seats.forEach(function (s, i) {
    if (i === state.selected || !s.bench) return;
    const code = state.codes[i];
    if (wantSun ? code !== SUN : code === SUN || code === NO_SUN) return;
    const d = Math.hypot(s.x - here.x, s.y - here.y);
    if (d < bestDistance) { bestDistance = d; best = i; }
  });
  if (best < 0) {
    $('bench-message').textContent = 'No bench in the city fits at this hour.';
    return;
  }
  const metres = bestDistance < 100 ? Math.round(bestDistance) : Math.round(bestDistance / 10) * 10;
  selectBench(best, { message: 'Nearest bench in ' + (wantSun ? 'the sun' : 'the shade') + ' at ' + clockText(state.minute) + ', ' + metres + ' m from the last one.' });
}

function searchBenches(query) {
  const words = query.toUpperCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return seats
    .map(function (s, i) {
      const address = s.addr.toUpperCase(), street = s.on.toUpperCase();
      const text = address + ' ' + street + ' ' + s.cd.toUpperCase();
      if (!s.bench || !words.every(function (w) { return text.includes(w); })) return null;
      const rank = (address.startsWith(words[0]) ? 0 : 1) + (street.startsWith(words[0]) ? 0 : 1);
      return { i: i, rank: rank, street: s.on };
    })
    .filter(Boolean)
    .sort(function (a, b) { return a.rank - b.rank || a.street.localeCompare(b.street); })
    .slice(0, 8)
    .map(function (r) { return r.i; });
}

function showSearchResults() {
  const list = $('results-list');
  const query = $('search').value.trim();
  const found = searchBenches(query);
  list.replaceChildren.apply(list, found.map(function (i) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link';
    button.textContent = seatName(seats[i]) + ' (' + seats[i].cd + ')';
    button.onclick = function () { list.replaceChildren(); $('search').value = ''; selectBench(i); };
    li.append(button);
    return li;
  }));
  if (query && !found.length) {
    const li = document.createElement('li');
    li.textContent = 'No bench has this in its address.';
    list.append(li);
  }
}

// ---------- animation ----------

function stopAnimation() {
  clearInterval(timer);
  timer = null;
  $('play').textContent = 'Play';
}

function startAnimation() {
  if (state.minute >= 1230) setMinute(330);
  $('play').textContent = 'Stop';
  timer = setInterval(function () {
    if (state.minute >= 1230) stopAnimation(); else setMinute(state.minute + 10);
  }, 150);
}

// ---------- start ----------

async function copyText(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    $('bench-message').textContent = done;
  } catch (e) {
    $('bench-message').textContent = 'The browser did not allow copying.';
  }
}

function connectControls() {
  $('hour').oninput = function () { stopAnimation(); setMinute(+this.value); };
  $('day').oninput = function () { stopAnimation(); setDay(+this.value); };
  $('july').onclick = function () { setDay(JULY_21); };
  $('january').onclick = function () { setDay(JANUARY_21); };
  $('play').onclick = function () { if (timer) stopAnimation(); else startAnimation(); };

  document.querySelectorAll('input[name=color]').forEach(function (radio) {
    radio.onchange = function () { state.colorBy = radio.value; cityMap.color(); updateLegend(); };
  });
  $('bars').onchange = function () { cityMap.showLeaningBars(this.checked); };
  $('search').oninput = showSearchResults;
  $('search-form').onsubmit = function (e) {
    e.preventDefault();
    const first = $('results-list').querySelector('button');
    if (first) first.click();
  };
  $('whole-city').onclick = function () { cityMap.wholeCity(); };

  document.querySelectorAll('[data-bench]').forEach(function (button) {
    button.onclick = function () {
      const box = $('map-box').getBoundingClientRect();
      if (box.bottom < 200 || box.top > window.innerHeight - 200) $('map-box').scrollIntoView();
      selectBench(seats.findIndex(function (s) { return s.id === button.dataset.bench; }));
    };
  });
  $('nearest-sun').onclick = function () { nearestBench(true); };
  $('nearest-shade').onclick = function () { nearestBench(false); };
  $('random').onclick = function () {
    let i;
    do { i = Math.floor(Math.random() * seats.length); } while (!seats[i].bench || i === state.selected);
    selectBench(i);
  };
  $('copy').onclick = function () { copyText(benchAsText(state.selected), 'Copied.'); };
  $('copy-link').onclick = function () {
    copyText(location.href.split('#')[0] + '#' + hashOf(seats[state.selected]), 'Link copied.');
  };

  $('group-by').onchange = drawHistograms;
  $('month-jul').onchange = drawHistograms;
  $('month-jan').onchange = drawHistograms;
  $('no-manhattan').onchange = drawHistograms;

  window.addEventListener('hashchange', function () {
    const i = seats.findIndex(function (s) { return '#' + hashOf(s) === location.hash; });
    if (i >= 0 && i !== state.selected) selectBench(i);
  });
  let resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { updateBenchPictures(); drawTwoBenches(); }, 150);
  });
}

function loadFile(tag, attributes) {
  return new Promise(function (resolve, reject) {
    const element = Object.assign(document.createElement(tag), attributes);
    element.onload = resolve;
    element.onerror = function () { reject(new Error('could not load ' + (attributes.src || attributes.href))); };
    document.head.append(element);
  });
}

async function openMap(onSelect) {
  if (await map3d.create(onSelect)) return map3d;
  $('mapnote').textContent = 'This browser cannot draw the map in 3D, so it is flat here.';
  await loadFile('link', { rel: 'stylesheet', href: 'lib/leaflet.css' });
  await loadFile('script', { src: 'lib/leaflet.js' });
  await loadFile('script', { src: 'js/map-flat.js?v=2026-12-26' });
  mapFlat.create(onSelect);
  return mapFlat;
}

async function start() {
  await loadSeats();
  updateCodes();
  updateHours();
  connectControls();
  setDay(JULY_21);
  drawHistograms();
  drawTwoBenches();
  const linked = seats.findIndex(function (s) { return '#' + hashOf(s) === location.hash; });
  if (linked >= 0) selectBench(linked);
  else selectBench(seats.findIndex(function (s) { return s.id === FIRST_BENCH; }), { popup: false, keepHash: true });
  $('loading').textContent = 'Loading the map...';

  // the rest of the page works while the map is being loaded
  cityMap = await openMap(function (i) { selectBench(i, { zoom: false }); });
  $('loading').remove();
  cityMap.color();
  cityMap.showLeaningBars($('bars').checked);
  cityMap.mark(state.selected, true);
  if (state.street) cityMap.showStreet(state.selected, state.street);
  if (linked >= 0) cityMap.showPopup(state.selected);
}

start().catch(function (error) {
  console.error(error);
  $('loading').textContent = 'The data could not be loaded. Please reload the page.';
});
