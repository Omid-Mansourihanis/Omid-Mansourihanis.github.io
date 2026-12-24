// Charts (Chart.js) and the two-bench comparison.

let dayChart = null;
let histograms = [];

// red line at the chosen hour
const timeLine = {
  id: 'timeLine',
  afterDatasetsDraw: function (chart) {
    const x = chart.scales.x.getPixelForValue((state.minute - 300) / 10);
    const ctx = chart.ctx;
    ctx.save();
    ctx.strokeStyle = '#d00000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, chart.chartArea.top);
    ctx.lineTo(x, chart.chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  }
};

// share of benches in sun and shade for each time of the day
function cityShares() {
  const cells = TIMES.map(function (m) { return skyCell(sunPosition(state.day, m)); });
  const shares = { 0: [], 1: [], 2: [], 3: [] };
  cells.forEach(function (cell) {
    const count = [0, 0, 0, 0];
    if (cell >= 0) seats.forEach(function (seat, i) { if (seat.bench) count[shadeCode(i, cell)]++; });
    for (let code = 0; code < 4; code++) shares[code].push(cell < 0 ? null : 100 * count[code] / benchCount);
  });
  return shares;
}

function drawDayChart() {
  const shares = cityShares();
  if (dayChart) {
    dayChart.data.datasets.forEach(function (set) { set.data = shares[set.code]; });
    dayChart.update('none');
    return;
  }
  dayChart = new Chart(document.getElementById('day-chart'), {
    type: 'line',
    data: {
      labels: TIMES.map(clockText),
      datasets: [SUN, TREE, BUILDING, TRACKS].map(function (code) {
        return {
          code: code, label: LABELS[code], data: shares[code], fill: true,
          backgroundColor: COLORS[code], borderColor: '#ffffff', borderWidth: 1, pointRadius: 0
        };
      })
    },
    options: {
      animation: false, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      onClick: function (event, items, chart) {
        const k = chart.scales.x.getValueForPixel(event.x);
        if (TIMES[k] !== undefined) setMinute(TIMES[k]);
      },
      scales: {
        x: { ticks: { maxRotation: 0, autoSkip: false, callback: function (v, k) { const m = TIMES[k]; return m % (this.chart.width < 480 ? 240 : 120) === 0 ? clockText(m).replace(':00', '') : ''; } }, grid: { display: false } },
        y: { stacked: true, min: 0, max: 100, title: { display: true, text: '% of benches' } }
      },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: function (item) { return item.dataset.label + ': ' + item.parsed.y.toFixed(0) + '%'; } } }
      }
    },
    plugins: [timeLine]
  });
}

// ---------- hours of sun by group ----------

function boroughOf(seat) { return seat.cd.replace(/ \d+$|, park.*$/i, ''); }

const GROUPINGS = {
  side: {
    names: ['North side', 'East side', 'West side', 'South side'],
    of: function (s) { return { N: 'North side', E: 'East side', W: 'West side', S: 'South side' }[s.side]; }
  },
  back: {
    names: ['Backless', 'With a back'],
    of: function (s) { return /^backless/i.test(s.type) ? 'Backless' : /^backed/i.test(s.type) ? 'With a back' : ''; }
  },
  borough: { names: ['Bronx', 'Brooklyn', 'Manhattan', 'Queens', 'Staten Island'], of: boroughOf },
  heat: {
    names: ['1 (lowest)', '2', '3', '4', '5 (highest)'],
    of: function (s) { return ['', '1 (lowest)', '2', '3', '4', '5 (highest)'][s.hvi]; }
  }
};

function median(values) {
  if (!values.length) return NaN;
  const v = values.slice().sort(function (a, b) { return a - b; });
  return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
}

function drawHistograms() {
  const grouping = GROUPINGS[document.getElementById('group-by').value];
  const january = document.getElementById('month-jan').checked;
  const noManhattan = document.getElementById('no-manhattan').checked;
  const maxHours = january ? 6 : 8;
  const holder = document.getElementById('histograms');

  histograms.forEach(function (chart) { chart.destroy(); });
  histograms = [];
  holder.replaceChildren();

  const groups = grouping.names.map(function (name) {
    const hours = seats.filter(function (s) {
      return s.bench && grouping.of(s) === name && !(noManhattan && boroughOf(s) === 'Manhattan');
    }).map(function (s) { return (january ? s.jan : s.jul) / 6; });       // stored in steps of 10 minutes
    const bins = new Array(maxHours * 2 + 1).fill(0);                      // half hours, the last one is "all the time"
    hours.forEach(function (h) { bins[Math.min(Math.round(h * 2), bins.length - 1)]++; });
    return { name: name, hours: hours, percent: bins.map(function (b) { return hours.length ? 100 * b / hours.length : 0; }) };
  }).filter(function (g) { return g.hours.length; });

  const top = Math.ceil(Math.max.apply(null, groups.map(function (g) { return Math.max.apply(null, g.percent); })) / 10) * 10;
  groups.forEach(function (g) {
    const box = document.createElement('div');
    const title = document.createElement('p');
    const size = document.createElement('div');
    const canvas = document.createElement('canvas');
    title.innerHTML = '<b></b><br>' + g.hours.length.toLocaleString('en-US') + ' benches, median ' + median(g.hours).toFixed(1) + ' h';
    title.firstChild.textContent = g.name;
    size.className = 'histogram';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Histogram for ' + g.name + ', median ' + median(g.hours).toFixed(1) + ' hours');
    size.append(canvas);
    box.append(title, size);
    holder.append(box);
    histograms.push(new Chart(canvas, {
      type: 'bar',
      data: {
        labels: g.percent.map(function (p, k) { return k / 2; }),
        datasets: [{ data: g.percent, backgroundColor: '#f0a500', borderColor: '#a87300', borderWidth: 1, categoryPercentage: 1, barPercentage: 0.95 }]
      },
      options: {
        animation: false, maintainAspectRatio: false,
        scales: {
          x: { title: { display: true, text: 'hours of direct sun' }, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: false, callback: function (v, k) { return k % 4 === 0 ? k / 2 : ''; } } },
          y: { min: 0, max: top, title: { display: true, text: '% of benches' } }
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: function (items) { return items[0].label + ' hours'; },
            label: function (item) { return item.parsed.y.toFixed(1) + '% of benches'; }
          } }
        }
      }
    }));
  });

  document.getElementById('histogram-note').textContent = 'Hours of direct sun on a clear '
    + (january ? '21 January, 10 AM to 4 PM' : '21 July, 10 AM to 6 PM') + ', in steps of half an hour'
    + (noManhattan ? ', without Manhattan' : '') + '.';
}

// ---------- the two benches on W 135 Street ----------

function drawTwoBenches() {
  const north = seats.findIndex(function (s) { return s.id === 'SEAT.2025.0658'; });
  const south = seats.findIndex(function (s) { return s.id === 'SEAT.2025.0668'; });
  drawDayBar(document.getElementById('two-benches'), [
    { name: 'North, 21 July', codes: dayCodes(north, JULY_21) },
    { name: 'South, 21 July', codes: dayCodes(south, JULY_21) },
    { name: 'North, 21 Jan', codes: dayCodes(north, JANUARY_21) },
    { name: 'South, 21 Jan', codes: dayCodes(south, JANUARY_21) }
  ]);
}
