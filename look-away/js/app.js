/* How long can you look away? State, drive, settings and charts. */
(function () {
  'use strict';
  const LA = window.LA, $ = id => document.getElementById(id), FT = 3.28084;
  const WHO = ['slow cyclist', 'cyclist', 'fast cyclist', 'e-bike rider', 'driver'], NAME = ['Cyclist', 'Cyclist', 'Cyclist', 'E-bike', 'Other car'];
  const START = { street: 'Amherst Street', cross: 'Hayward Street', left: 0 };                     // next to MIT building E40
  const LEAD = 1;                                                                                    // seconds between the warning and the red part of the lane
  const S = { i: -1, iv: 2, ic: 1, react: 1.5, glance: 2, from: null, warn: false, mode: 'rest', c: 0 };      // from: seconds before the paths cross at which the glance starts
  let D, city, scene, map, big, C = null, times, median, away = [], raf = 0, last = 0, slow = 0, cells = new Map();
  const one = x => (Math.round(x * 10 + 1e-7) / 10).toFixed(1), pct = x => x > 0 && x < .01 ? 'under 1%' : Math.round(x * 100) + '%', num = x => x.toLocaleString('en-US'), feet = m => { const f = Math.max(1, Math.round(m * FT)); return f + (f > 1 ? ' feet' : ' foot'); };

  /* ---- files ---- */
  const bin = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); });
  function cell(i, j) {                                                      // a promise for one square kilometre
    const k = i + '_' + j; if (!city.has.has(k)) return Promise.resolve(null);
    if (!cells.has(k)) { const o = { v: null }; o.p = bin('data/km/' + k + '.bin').then(b => { o.v = LA.cell(b, i, j, 0, 0); map.dirty = big.dirty = true; wake(); return o.v; }, () => { cells.delete(k); return null; }); cells.set(k, o); }
    return cells.get(k).p;
  }
  const ready = (i, j) => { const o = cells.get(i + '_' + j); if (o) return o.v; cell(i, j); return null; };

  /* ---- one corner ---- */
  function open(i, ms) {
    S.i = i; const x = D.ox[i], y = D.oy[i], R = 330, want = [], u = Array.from(D.u.subarray(i * 4, i * 4 + 4)), oa = D.twoA[i] * LA.HALF, oc = D.twoC[i] * LA.HALF, [sa, sc] = LA.meet(...u, oa, oc);
    const X = LA.leg(D, i, 1), A = LA.leg(D, i, 0), n = { i, ox: x, oy: y, u, oa, oc, sa, sc, A, X, lenA: LA.length(A), lenX: LA.length(X), left: D.left[i], sign: D.sign[i], half2: 4.2, street: city.streets[D.street[i]], cross: city.streets[D.cross[i]], town: city.towns[D.town[i]], limit: D.limit[i], walls: [] };
    for (let a = Math.floor((x - R) / 1000); a <= Math.floor((x + R) / 1000); a++) for (let b = Math.floor((y - R) / 1000); b <= Math.floor((y + R) / 1000); b++) want.push(cell(a, b));
    $('shield').classList.add('wait');
    Promise.all(want).then(q => {
      if (S.i !== i) return; const near = { B: [], S: [] }, move = P => { const o = new Float32Array(P.length); for (let k = 0; k < P.length; k += 2) { o[k] = P[k] - x; o[k + 1] = P[k + 1] - y; } return o; };
      for (const c of q) if (c) { for (const b of c.B) if (Math.abs(b.P[0] - x) < R + 90 && Math.abs(b.P[1] - y) < R + 90) near.B.push({ h: b.h, style: b.style, P: move(b.P) }); for (const s of c.S) near.S.push({ c: s.c, one: s.one, P: move(s.P) }); }
      n.near = near; C = n; $('shield').classList.remove('wait'); rest(true); if (ms !== undefined) map.go(map.around(C), ms); history.replaceState(null, '', location.href.split('#')[0] + (i === home ? '' : '#' + D.ap[i] + (D.left[i] ? 'l' : 'r')));
    });
  }
  let home = 0;
  const find = () => { for (let i = 0; i < D.n; i++) if (city.streets[D.street[i]] === START.street && city.streets[D.cross[i]] === START.cross && D.left[i] === START.left) return i; return 0; };
  const sides = a => { const o = []; for (let i = D.first[a]; i < D.first[a + 1]; i++) o.push(i); return o; };
  const time = i => D.T[i * 25 + S.iv * 5 + S.ic] * city.step, atLeast = i => D.low[i] >>> (S.iv * 5 + S.ic) & 1;
  const worst = a => sides(a).reduce((p, i) => (time(i) + (atLeast(i) ? 50 : 0) < time(p) + (atLeast(p) ? 50 : 0) ? i : p));

  /* back to the start of the drive, with the present settings */
  function rest(fresh) {
    if (!C) return; stop(); S.mode = 'rest'; away = [];
    C.T = time(C.i); C.low = atLeast(C.i); C.v = city.driver[S.iv] * LA.MPH; C.w = city.cross[S.ic] * LA.MPH; C.kind = S.ic; C.need = LA.need(city.driver[S.iv], S.react); C.spare = C.T - C.need;
    if (fresh) { S.from = null; scene.load(C, C.near); C.walls = scene.walls; } else scene.zone();
    const reach = (C.lenA - C.sa - LA.EYE - .5) / C.v; C.start = Math.max(Math.min(Math.max(C.T, C.need) + 2.4, Math.max(reach, C.need + .6)), .8);
    S.c = -Math.min(C.start, Math.max(C.T, C.need) + .9); C.run = null; $('verdict').hidden = true; words(); strip(); wake();
  }
  const begin = () => (S.from !== null ? S.from : S.warn ? C.T + LEAD + .7 : C.T), finish_ = () => { const e = begin() - S.glance; return S.warn && begin() > C.T && e < C.T ? C.T : e; };   // start and end of the glance
  /* when the driver has the other in view with the eyes on the road, for a glance from `a` to `e` seconds before */
  const seen = (a, e) => (a + 1e-9 >= C.T && e < C.T ? e : C.T);

  /* ---- drive ---- */
  function drive(self) {
    if (!C) return; stop(); S.mode = self ? 'self' : 'auto'; S.c = -Math.max(C.start, self ? 0 : Math.min(begin() + .5, C.start + 3)); away = []; S.hold = S.under = false; C.byHand = self; $('verdict').hidden = true;
    C.see = self ? null : S.warn && begin() <= C.T ? C.T : seen(begin(), finish_()); S.told = null; C.run = self ? null : LA.drive(city.driver[S.iv], S.react, Math.max(0, C.see));
    if (!self && !(S.warn && begin() <= C.T)) away = [[begin(), finish_()]]; buttons(); last = 0; if (matchMedia('(max-width: 899px)').matches) $('stage').scrollIntoView({ block: 'start' }); wake(); ($(self ? 'hold' : 'halt')).focus({ preventScroll: true });
  }
  function step(dt) {
    const c0 = S.c; S.c += dt;
    if (S.mode === 'self') {
      const t = -S.c; if (S.hold) { if (!S.block) { S.block = [-c0, t]; away.push(S.block); } S.block[1] = t; } else S.block = null;
      if (C.see === null && t <= C.T && !S.hold) { C.see = t + dt >= C.T ? C.T : t; C.run = LA.drive(city.driver[S.iv], S.react, Math.max(0, C.see)); }
      if (C.see === null && S.c >= 0) { C.see = 0; C.run = LA.drive(city.driver[S.iv], S.react, 0); }
    }
    const end = C.run ? (C.run.stops ? C.run.end + .5 : C.run.end - Math.min(.3, 2.4 / C.v)) : 9; if (S.c >= end) { S.c = end; finish(); }
  }
  function finish() {
    S.mode = 'done'; S.hold = false; const r = C.run, g = Math.max(0, C.T - C.see), v = $('verdict'), who = S.ic === 4 ? 'other car' : 'rider', late = C.need - C.see;
    const speed = Math.max(1, Math.round(r.last)), full = r.last > city.driver[S.iv] - .5;
    v.className = r.stops ? 'ok' : 'late';
    v.innerHTML = r.stops ? '<b>Stopped in time</b><span>' + feet(r.gap) + ' before the path of the ' + who + '.' + (S.warn && !C.byHand && S.glance >= .05 && begin() - S.glance < C.T ? ' The warning ' + (begin() > C.T ? 'brought your eyes back.' : 'kept your eyes on the road.') : S.told !== null ? ' You looked up ' + one(S.told) + ' s after the warning.' : '') + '</span>'
      : '<b>Too late by ' + one(Math.max(.1, late)) + ' s</b><span>' + (full ? 'Still ' + speed + ' mph where the paths cross.' : 'Down to ' + speed + ' mph where the paths cross.') + (g < .06 && C.spare < 0 ? ' Even with your eyes on the road.' : '') + '</span>';
    v.hidden = false; const f = document.activeElement; buttons(); if (f === $('hold') || f === $('halt')) $('drive').focus({ preventScroll: true }); strip();
  }
  function stop() { S.hold = false; S.block = null; }
  const dark = () => S.mode === 'self' ? S.hold : S.mode === 'auto' && away[0] && -S.c <= away[0][0] && -S.c > away[0][1];
  const place = () => (C.run ? C.run.at(S.c) : [-C.v * S.c, city.driver[S.iv]]);

  function frame(now) {
    raf = 0; const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; const go = S.mode === 'auto' || S.mode === 'self';
    if (go) { step(dt); slow = dt > .045 ? slow + 1 : Math.max(0, slow - 1); if (slow > 14) { slow = 0; scene.ease(); } } if (map.move) map.move(now);
    if (C && (go || S.draw)) {
      const [dist, mph] = place(), off = dark(), hide = S.mode === 'self' && -S.c > C.T; S.draw = false;
      const p = scene.draw(S.c, dist, mph, { ghost: S.mode !== 'self' && !C.low }), el = $('away'); el.classList.toggle('on', !!off); if (off) { const a = S.mode === 'self' ? S.block : away[0]; $('away-s').textContent = a ? one(Math.max(0, a[0] + S.c)) : '0.0'; }
      tag(p, off, hide); C.now = { c: S.c, dist, dark: null }; if (S.mode !== 'self' && S.glance >= .05 && !(S.warn && begin() <= C.T)) C.now.dark = [C.v * begin(), Math.max(-6, C.v * finish_())]; C.now.hide = hide; map.dirty = true; head(); alarm(off);
    }
    if (map.dirty) map.draw(C, C && C.now); if (big.move) big.move(now); if (big.dirty && (big.seen || !big.drawn)) { big.draw(C, C && C.now); big.drawn = true; }
    if (S.mode === 'auto' || S.mode === 'self' || map.move || map.dirty || big.move || big.dirty && big.seen || S.draw) raf = requestAnimationFrame(frame); else last = 0;
  }
  function wake() { S.draw = true; if (!raf && scene && map) { last = 0; raf = requestAnimationFrame(frame); } }

  /* the warning: one second before the red part begins, until the driver looks up */
  function alarm(off) {
    const go = S.mode === 'auto' || S.mode === 'self', t = -S.c, on = S.warn && go && t <= C.T + LEAD && t > C.T - (S.mode === 'self' ? 9 : 0) && (S.mode === 'auto' || S.hold || t > C.T + LEAD - .8);
    if (S.mode === 'self' && S.warn && t <= C.T + LEAD) { if (S.hold) S.under = true; else if (S.under && S.told === null) { S.told = C.T + LEAD - t; S.under = false; } }
    $('up1').hidden = $('up2').hidden = !on; $('away').classList.toggle('told', on);
  }

  /* a small label at the one who crosses */
  function tag(p, off, hide) {
    const t = $('tag'), view = -S.c <= C.T || C.low; if (!p || off || hide || p.X < 8 || p.X > scene.W - 8 || S.mode === 'done') { t.hidden = true; return; }
    t.hidden = false; t.textContent = view ? 'in view' : NAME[S.ic].toLowerCase() + ' behind the building'; t.className = view ? 'in' : ''; const w = t.offsetWidth / 2 + 6;
    t.style.transform = 'translate(' + Math.round(Math.max(w, Math.min(scene.W - w, p.X))) + 'px,' + Math.round(p.Y - p.k * 2.05) + 'px) translate(-50%,-100%)';
  }

  /* ---- words and numbers ---- */
  function words() {
    const g = one(S.glance), sp = C.spare, sure = !C.low;
    $('where').textContent = C.street; $('cross').textContent = 'at ' + C.cross + ', ' + C.town;
    $('spare').textContent = sp > 0 ? one(sp) : '0';
    $('means').innerHTML = sp <= 0 ? '<b>seconds.</b> Too late here even if you never look away.' : sure ? '<b>seconds</b> is the longest glance that still leaves time to stop here.' : '<b>seconds or longer.</b> The street ends before a building blocks the view.';
    const list = sides(D.ap[C.i]), note = []; document.querySelectorAll('#side button').forEach((e, k) => { const i = list.find(q => D.left[q] === 1 - k); e.disabled = i === undefined; e.dataset.i = i; e.setAttribute('aria-pressed', i === C.i); });
    if (C.sign === 2) note.push(C.cross + ' has a stop sign on the map: this ' + WHO[S.ic] + ' does not stop.'); if (C.limit && C.limit !== city.driver[S.iv]) note.push('Speed limit on the map: ' + C.limit + ' mph.');
    $('note').textContent = note.join(' ');
    const [la, lo] = LA.degrees(city.x0 + C.ox + LA.place(C.A, C.sa + LA.EYE + C.v * Math.min(C.T, 6), C.u[0], C.u[1], 0)[0], city.y0 + C.oy + LA.place(C.A, C.sa + LA.EYE + C.v * Math.min(C.T, 6), C.u[0], C.u[1], 0)[1]);
    $('photo').href = 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + la.toFixed(6) + ',' + lo.toFixed(6) + '&heading=' + Math.round((Math.atan2(-C.u[0], -C.u[1]) * 180 / Math.PI + 360) % 360);
    $('drive').textContent = S.glance >= .05 ? 'Drive, look away for ' + g + ' s' : 'Drive, eyes on the road'; buttons();
  }
  function whole() {
    const need = LA.need(city.driver[S.iv], S.react), sh = LA.share(times, need, S.glance); map.color(times, need, S.glance); big.color(times, need, S.glance);
    $('o-glance').textContent = one(S.glance) + ' s'; $('o-react').textContent = one(S.react) + ' s'; $('all').innerHTML = S.glance >= .05 ? one(S.glance) + ' s is too long at <b>' + pct(sh) + '</b> of ' + num(D.na) + ' approaches.' : 'Too late without any glance: <b>' + pct(sh) + '</b> of ' + num(D.na) + '.';
    curve(need, sh); wake();
  }
  function settle(speeds) { if (speeds) times = LA.times(D, S.iv, S.ic); whole(); rest(false); }
  function buttons() { const go = S.mode === 'auto' || S.mode === 'self'; $('drive').hidden = $('self').hidden = go; $('halt').hidden = S.mode !== 'auto'; $('hold').hidden = S.mode !== 'self'; }

  /* ---- the strip under the windshield ---- */
  function strip() {
    const far = Math.max(4.2, C.T + 1.1, C.need + 1.1, begin() + .5, C.start, S.warn ? C.T + LEAD + .4 : 0), at = t => (1 - t / far) * 100, full = $('rows').clientWidth, bar = (id, a, b, ...txt) => { const e = $(id), w = Math.max(0, at(b) - at(a)); e.style.left = at(a) + '%'; e.style.width = w + '%'; e.firstElementChild.textContent = txt.find(t => t.length * 7.5 + 14 < w / 100 * full) || ''; };
    C.at = at; C.far = far; const sp = Math.round(C.spare * 10) / 10, need = Math.round(C.need * 10) / 10, T = need + sp;
    $('n-other').textContent = NAME[S.ic];
    const plus = C.low ? '+ s' : ' s', brake = one(need - Math.round(S.react * 10) / 10) + ' s';
    bar('b-hid', far, C.T, ...(C.low ? ['street ends'] : ['behind a building', 'hidden'])); bar('b-seen', C.T, 0, ''); bar('b-react', C.need, C.need - S.react, 'react ' + one(S.react) + ' s', 'react'); bar('b-brake', C.need - S.react, 0, 'brake ' + brake, brake);
    const g = $('b-away'); const e = finish_(), len = one(begin() - e) + ' s'; bar('b-away', Math.min(far, begin()), Math.max(-.02, e), len + ' away', len); g.hidden = S.glance < .05 || S.mode === 'self' || S.warn && begin() <= C.T; const wn = $('warned'); wn.hidden = !S.warn; wn.style.left = at(C.T + LEAD) + '%';
    g.setAttribute('aria-valuenow', one(begin())); g.setAttribute('aria-valuemax', one(far)); g.setAttribute('aria-valuetext', 'starts ' + one(begin()) + ' seconds before the paths cross');
    const w = $('window'); w.hidden = C.spare <= 0; if (C.spare > 0) { w.style.left = at(C.T) + '%'; w.style.width = Math.max(.35, at(C.need) - at(C.T)) + '%'; } $('look').textContent = 'look up in these ' + one(sp) + ' s'; const wide = Math.max(0, at(C.need) - at(C.T)) / 100 * full, room = at(0) / 100 * full - at(C.T) / 100 * full - wide, sn = $('b-seen').firstElementChild; $('look').className = wide > 190 ? 'in' : at(C.T) > 45 ? 'l' : 'r'; sn.style.marginLeft = wide + 'px'; sn.textContent = ['in view ' + one(T) + plus, one(T) + plus].find(t => t.length * 7.5 + 14 < room) || '';
    const ax = $('axis'); ax.innerHTML = ''; for (let t = 0; t <= far; t += far > 8 ? 2 : 1) { const e = document.createElement('i'); e.style.left = at(t) + '%'; e.textContent = t || '0 s'; ax.append(e); }
    hands(); head();
  }
  /* glances made by hand */
  function hands() { const r = $('r-eyes'); r.querySelectorAll('.mine').forEach(e => e.remove()); if (S.mode !== 'self' && !(S.mode === 'done' && C.byHand)) return; $('b-away').hidden = true; for (const [a, b] of away) { const e = document.createElement('i'); e.className = 'mine'; e.style.left = C.at(Math.min(a, C.far)) + '%'; e.style.width = C.at(Math.max(0, b)) - C.at(Math.min(a, C.far)) + '%'; r.append(e); } }
  function head() { const h = $('head'), x = Math.max(0, Math.min(100, C.at(-S.c))); h.style.left = x + '%'; h.hidden = S.mode === 'rest'; if (S.mode === 'self') hands(); }

  /* ---- share of approaches by length of the glance ---- */
  function curve(need, sh) {
    const c = $('curve'), W = Math.max(280, c.parentElement.clientWidth), tight = W < 470, H = tight ? 270 : 330, l = 50, r = 12, t = 14, b = 46, x = g => l + g / 6 * (W - l - r), y = p => t + (1 - p) * (H - t - b), n = v => v.toFixed(1);
    let d = ''; for (let k = 0; k <= 60; k++) d += (k ? 'L' : 'M') + n(x(k / 10)) + ' ' + n(y(LA.share(times, need, k / 10)));
    const text = (X, Y, s, at, cls) => '<text x="' + n(X) + '" y="' + n(Y) + '" text-anchor="' + (at || 'start') + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + s + '</text>', end = S.glance > (tight ? 3 : 4.4), gx = x(S.glance), gy = y(sh); let s = '';
    for (const p of [.25, .5, .75, 1]) s += '<path class="grid" d="M' + l + ' ' + n(y(p)) + 'H' + (W - r) + '"/>';
    s += '<path class="area" d="' + d + 'V' + y(0) + 'H' + l + 'Z"/><path class="line" d="' + d + '"/><path class="mark" d="M' + n(x(2)) + ' ' + t + 'V' + y(0) + 'M' + n(x(6)) + ' ' + t + 'V' + y(0) + '"/>';
    for (const p of [0, .25, .5, .75, 1]) s += text(l - 8, y(p) + 5, p * 100 + (p === 1 ? '%' : ''), 'end'); for (let g = 0; g <= 6; g++) s += text(x(g), y(0) + 20, g + (g % 6 ? '' : ' s'), g === 6 ? 'end' : g ? 'middle' : 'start'); s += text((l + W - r) / 2, y(0) + 41, 'length of the glance', 'middle');
    s += text(x(2) + 8, y(0) - (W < 640 ? 32 : 10), 'US guideline for screens', 'start', 'in') + text(x(6) - 8, y(0) - 10, 'EU warning, at the latest', 'end', 'in');
    c.setAttribute('viewBox', '0 0 ' + W + ' ' + H); c.style.height = H + 'px';
    c.innerHTML = s + '<path class="drop" d="M' + n(gx) + ' ' + y(0) + 'V' + n(gy) + '"/><circle cx="' + n(gx) + '" cy="' + n(gy) + '" r="10"/>' + text(gx + (end ? -14 : 14), Math.min(gy + 36, y(0) - 56), pct(sh) + ' at ' + one(S.glance) + ' s', end ? 'end' : 'start', 'now');
    $('curve-set').textContent = 'With the settings of the drive above: car ' + city.driver[S.iv] + ' mph, ' + WHO[S.ic].replace('driver', 'other car') + ' ' + city.cross[S.ic] + ' mph, reaction ' + one(S.react) + ' s. Drag the dot.';
  }

  /* ---- wiring ---- */
  function wire() {
    $('drive').onclick = () => drive(false); $('self').onclick = () => drive(true); $('halt').onclick = () => { rest(false); $('drive').focus({ preventScroll: true }); };
    const h = $('hold'), press = on => e => { if (e.type.startsWith('key')) { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (e.repeat) return; } S.hold = on; h.classList.toggle('on', on); };
    h.addEventListener('pointerdown', e => { h.setPointerCapture(e.pointerId); press(true)(e); }); for (const n of ['pointerup', 'pointercancel', 'blur']) h.addEventListener(n, press(false)); h.addEventListener('keydown', press(true)); h.addEventListener('keyup', press(false)); h.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { S.hold = false; h.classList.remove('on'); } });
    $('glance').oninput = e => { S.glance = +e.target.value; whole(); rest(false); }; $('react').oninput = e => { S.react = +e.target.value; whole(); rest(false); };
    document.querySelectorAll('input[name=v]').forEach(q => { q.onchange = () => { S.iv = +q.value; S.from = null; settle(true); map.go(map.around(C), 500); }; }); $('who').onchange = e => { S.ic = +e.target.value; S.from = null; settle(true); };
    $('side').onclick = e => { const b = e.target.closest('button'); if (b) open(+b.dataset.i, 700); }; $('other').onclick = () => { let a; do a = Math.floor(Math.random() * D.na); while (!Number.isFinite(times[a])); open(worst(a), 1600); }; $('mit').onclick = () => open(home, 1600);
    $('zin').onclick = () => { map.zoom(1.7); wake(); }; $('zout').onclick = () => { map.zoom(1 / 1.7); wake(); }; $('towns').onclick = () => { map.go(map.whole(), 1300); wake(); }; $('here').onclick = () => { if (C) map.go(map.around(C), 1300); wake(); };
    $('zin2').onclick = () => { big.zoom(1.7); wake(); }; $('zout2').onclick = () => { big.zoom(1 / 1.7); wake(); }; $('all2').onclick = () => { big.go(big.whole(), 1000); wake(); };
    $('warn').onchange = e => { S.warn = e.target.checked; S.from = null; rest(false); }; $('try').onclick = () => { S.warn = $('warn').checked = true; S.from = null; if (S.glance < 2) { S.glance = 2; $('glance').value = 2; whole(); } $('stage').scrollIntoView({ block: 'start' }); rest(false); setTimeout(() => drive(false), 700); };
    new IntersectionObserver(q => { big.seen = q[0].isIntersecting; wake(); }, { rootMargin: '200px' }).observe($('c-all'));
    for (const n of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown']) for (const m of ['c-map', 'c-all']) $(m).addEventListener(n, () => wake(), { passive: true });
    // the glance on the strip
    const g = $('b-away'); let grab = null; const lay = t => { S.from = Math.max(S.glance * .2, Math.min(C.far - .2, t)); if (Math.abs(S.from - C.T) < .08) S.from = null; const keep = C.far; rest(false); void keep; };
    g.addEventListener('pointerdown', e => { if (S.mode === 'auto') return; g.setPointerCapture(e.pointerId); grab = [e.clientX, begin(), C.far]; }); g.addEventListener('pointermove', e => { if (grab) lay(grab[1] - (e.clientX - grab[0]) / $('rows').clientWidth * grab[2]); }); for (const n of ['pointerup', 'pointercancel']) g.addEventListener(n, () => { grab = null; });
    g.addEventListener('keydown', e => { const d = { ArrowLeft: .1, ArrowRight: -.1, ArrowUp: .1, ArrowDown: -.1 }[e.key]; if (d && S.mode !== 'auto') { e.preventDefault(); lay(begin() + d); } });
    // the chart
    const c = $('curve'); let on = false; const set = e => { const r = c.getBoundingClientRect(), v = (e.clientX - r.left - 50) / (r.width - 62) * 6; S.glance = Math.max(0, Math.min(6, Math.round(v * 10) / 10)); $('glance').value = S.glance; whole(); rest(false); };
    c.addEventListener('pointerdown', e => { on = true; c.setPointerCapture(e.pointerId); set(e); }); c.addEventListener('pointermove', e => { if (on) set(e); }); for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { on = false; });
    let w = innerWidth; const fit = () => { scene.size(); map.size(); if (C) { strip(); if (innerWidth !== w) { w = innerWidth; map.go(map.around(C), 0); } } wake(); }; new ResizeObserver(fit).observe($('shield')); new ResizeObserver(fit).observe($('c-map').parentElement); new ResizeObserver(() => { const far = big.view.s < .2; big.size(); if (far) big.view = big.whole(); wake(); }).observe($('c-all').parentElement); let cw = 0; new ResizeObserver(q => { const k = q[0].contentRect.width; if (Math.abs(k - cw) > 1) { cw = k; whole(); } }).observe($('curve').parentElement);
    addEventListener('hashchange', () => { const i = hash(); if (i >= 0 && i !== S.i) open(i, 900); }); if (document.fonts) document.fonts.ready.then(wake);
  }
  function hash() { const m = /^#(\d+)([lr])$/.exec(location.hash); if (!m || +m[1] >= D.na) return -1; const q = sides(+m[1]); return q.find(i => D.left[i] === (m[2] === 'l' ? 1 : 0)) ?? q[0]; }

  Promise.all([fetch('data/city.json').then(r => r.json()), bin('data/corners.bin'), bin('data/roads.bin')]).then(([a, b, r]) => {
    city = a; city.has = new Set(a.km); D = LA.read(b, city); times = LA.times(D, S.iv, S.ic); scene = new LA.Scene($('c-road'));
    map = new LA.Map($('c-map'), D, r, ready, a => { open(worst(a), 900); }, { top: 50 }); map.view = map.whole(); big = new LA.Map($('c-all'), D, r, ready, a => { open(worst(a), 0); $('stage').scrollIntoView({ block: 'start' }); }, { calm: true }); big.view = big.whole(); home = find(); wire(); whole(); const i = hash(); open(i >= 0 ? i : home, 0);
    window.LOOK = { S, D, city, scene, map, big, open, drive, get C() { return C; } };
  }).catch(e => { console.error(e); $('verdict').hidden = false; $('verdict').className = 'late'; $('verdict').innerHTML = '<b>The map data did not load</b><span>Reload the page, or open it from a web address and not as a file.</span>'; });
})();
