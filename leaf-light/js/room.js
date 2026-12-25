/* The room: draws the two leaf patterns once, eases the sun from moment to moment, and hands every picture to draw.js,
   which works in a worker. Nothing here uses the graphics card, so no graphics card can fail on it. */
'use strict';
const Room = (() => {
/* ---- the leaf pattern: twigs with leaves on a tile of 4 x 4 m, drawn once with more and more leaves ---- */
const LEVELS = [1, 2, 3, 4.5, 6, 8, 10, 14], K = 0.4, PX = 1024, TILE = 4;
function leafLevels(){
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d', {willReadFrequently: true}); g.fillStyle = '#fff'; g.fillRect(0, 0, PX, PX); g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineCap = 'round';
  let seed = 7; const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647, s = PX/TILE, out = [];
  const leaf = (x, y, a, l, w) => { for (const dx of [-PX, 0, PX]) for (const dy of [-PX, 0, PX]) { const X = x+dx, Y = y+dy; if (X < -40 || Y < -40 || X > PX+40 || Y > PX+40) continue;
    g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), X, Y); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l*.45, -w, l, 0); g.quadraticCurveTo(l*.45, w, 0, 0); g.fill(); } g.setTransform(1, 0, 0, 1, 0, 0); };
  const twig = () => { let x = rnd()*PX, y = rnd()*PX, a = rnd()*6.283; const n = 7 + Math.floor(rnd()*9), bend = (rnd()-.5)*.22, step = (.032 + rnd()*.022)*s;
    g.lineWidth = 1.3; for (let i = 0; i < n; i++){ const X = x + Math.cos(a)*step, Y = y + Math.sin(a)*step; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; a += bend + (rnd()-.5)*.2;
      const l = (.055 + rnd()*.045)*s, side = i % 2 ? 1 : -1; leaf((x+PX)%PX, (y+PX)%PX, a + side*(.7 + rnd()*.5), l, l*(.30 + rnd()*.16)); } leaf((x+PX)%PX, (y+PX)%PX, a, .08*s, .028*s); };
  const open = () => { const d = g.getImageData(0, 0, PX, PX).data; let t = 0; for (let i = 0; i < d.length; i += 16) t += d[i]; return t/(d.length/16)/255; };
  for (const L of LEVELS){ const want = Math.exp(-K*L/3); let guard = 0; while (open() > want && guard++ < 400){ const k = Math.max(2, Math.round((open() - want)*260)); for (let i = 0; i < k; i++) twig(); }
    const d = g.getImageData(0, 0, PX, PX).data, m = new Uint8Array(PX*PX); for (let i = 0; i < m.length; i++) m[i] = d[4*i]; out.push(m); }
  return out; }

/* ---- the digital shadow: one small tree, grown branch by branch ---- */
function tree(){
  const w = 576, h = 640, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', {willReadFrequently: true}); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#000'; g.lineCap = 'round';
  let seed = 700; const rnd = () => (seed = (seed*16807) % 2147483647)/2147483647;
  const leaf = (x, y, a, l) => { g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l*.42, -l*.42, l, 0); g.quadraticCurveTo(l*.42, l*.42, 0, 0); g.fill(); g.setTransform(1, 0, 0, 1, 0, 0); };
  const grow = (x, y, a, len, wide, left) => { const n = 7; let bend = (rnd()-.5)*.10; for (let i = 0; i < n; i++){ const X = x + Math.cos(a)*len/n, Y = y + Math.sin(a)*len/n; g.lineWidth = Math.max(1.2, wide*(1 - .3*i/n)); g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; a += bend;
      if (left < 3) for (let k = 0; k < (left < 2 ? 2 : 1); k++) if (rnd() < .72) leaf(x, y, a + (rnd() < .5 ? -1 : 1)*(.5 + rnd()*.8), 11 + rnd()*10); }
    if (!left) return leaf(x, y, a, 20); const m = left > 3 ? 3 : 2 + (rnd() < .45); for (let k = 0; k < m; k++) grow(x, y, a + (k - (m-1)/2)*(.52 + rnd()*.2) + (rnd()-.5)*.25 - .04*Math.cos(a), len*(.66 + rnd()*.14), wide*.62, left-1); };
  grow(w*.54, h + 8, -Math.PI/2 - .02, h*.25, 14, 5); const d = g.getImageData(0, 0, w, h).data, m = new Uint8Array(w*h); for (let i = 0; i < m.length; i++) m[i] = d[4*i]; return [m, w, h]; }

let canvas, ctx, worker = null, busy = false, raf = 0, visible = true, still = false, ok = false, force = true, clock = 0, last = 0, shown = 0;
/* sizes: pixels per CSS pixel for a picture at rest and for a moving one; each goes a step down on a slow computer */
const REST = {steps: [.5, .7, .9, 1.1, 1.25], at: 4, slow: 45, ms: 0, n: 0}, MOVE = {steps: [.3, .4, .5, .6, .75], at: 3, slow: 38, fast: 13, ms: 0, n: 0};
const MOST = 9e5, SPLIT = 60;
const cur = {sunOn: 0, leafMix: 0, leaf: 3, dist: 10, wind: 1, day: 1, digital: 0, sun: [0, .7, .7]}, aim = {...cur, sun: [0, .7, .7]};

const level = L => { for (let i = 0; i < 7; i++) if (L <= LEVELS[i+1]) return i + Math.max(0, (L - LEVELS[i])/(LEVELS[i+1] - LEVELS[i])); return 7; };
/* where the middle of the window's light lands, for the light that bounces off the patch */
function patch(s){ const c = [-.6, 0, 1.41], W = 2.35; if (s[1] < .02) return [c, 0]; let t = c[2]/Math.max(s[2], .02); const tx = s[0] > 0 ? (c[0]+W)/s[0] : s[0] < 0 ? (c[0]-W)/s[0] : 1e9; t = Math.min(t, tx, 5/s[1]); return [[c[0]-s[0]*t, -s[1]*t, c[2]-s[2]*t], 1]; }

/* the worker, or the page itself where workers are not allowed */
function send(m){ if (worker){ worker.postMessage(m); return; } if (m.setup) Draw.setup(m.setup); if (m.view) Draw.view(m.view); if (m.frame) setTimeout(() => arrive(Draw.frame(m.frame)), 0); }
function init(cv){
  canvas = cv; ctx = cv.getContext('2d', {alpha: false, willReadFrequently: true}); if (!ctx) return false; still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  canvas.style.visibility = 'hidden'; /* the color of the wall until the first picture is there */
  const ready = () => { send({setup: {leaves: leafLevels(), tree: tree()}, view}); ok = true; go(); };
  const inPage = () => { worker = null; busy = false; const s = document.createElement('script'); s.src = 'js/draw.js?v=2'; s.onload = ready; document.head.append(s); };
  try { worker = new Worker('js/draw.js?v=2'); worker.onmessage = e => arrive(e.data); worker.onerror = e => { e.preventDefault(); if (worker){ worker.terminate(); ok = false; inPage(); } }; setTimeout(ready, 20); } catch (e){ inPage(); }
  new ResizeObserver(() => go()).observe(cv); new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) go(); }).observe(cv); document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  return true; }
let view = '6'.repeat(1025);
function setView(s){ view = s; if (ok) send({view: s}); go(); }

function ask(moving){
  const r = canvas.getBoundingClientRect(), most = Math.sqrt(MOST/Math.max(1, r.width*r.height)), k = Math.min(moving ? MOVE.steps[MOVE.at] : REST.steps[REST.at]*Math.max(1, Math.min(2, devicePixelRatio || 1)/1.25), most), w = Math.max(2, Math.round(r.width*k)), h = Math.max(2, Math.round(r.height*k)), [pc, pw] = patch(cur.sun), pass = cur.leafMix*Math.exp(-K*cur.leaf) + 1 - cur.leafMix;
  busy = true; send({frame: {w, h, shift: Room.shift || 0, time: clock, sun: [...cur.sun], sunOn: cur.sunOn, leafMix: cur.leafMix, leaf: level(cur.leaf), dist: cur.dist, wind: still ? 0 : cur.wind, day: cur.day, digital: cur.digital, patch: pc, patchPower: pw*cur.sunOn*pass*.62, moving}}); }
function arrive(f){
  busy = false; if (canvas.width !== f.w || canvas.height !== f.h){ canvas.width = f.w; canvas.height = f.h; } ctx.putImageData(new ImageData(f.px, f.w, f.h), 0, 0); canvas.style.visibility = ''; Room.last = f; Room.frames = (Room.frames || 0) + 1;
  const q = f.moving ? MOVE : REST; if (f.geometry < 1 && (f.moving || !f.fresh)){ q.ms += f.moving ? f.light + f.wind : f.wind; if (++q.n === 8){ const ms = q.ms/8; q.ms = q.n = 0; if (ms > q.slow && q.at) q.at--; else if (q.fast && ms < q.fast && q.at < q.steps.length-1) q.at++; } }
  schedule(); }

function tick(ms){ raf = 0; if (!ok || busy || !visible || document.hidden) return; const dt = Math.min(.1, (ms - last)/1000 || 0); let moving = false;
  const e = still ? 1 : 1 - Math.exp(-dt*7); let settled = true; for (const k of ['sunOn','leafMix','leaf','dist','wind','day','digital']) if (Math.abs(aim[k] - cur[k]) > .002) settled = false; for (let i = 0; i < 3; i++) if (Math.abs(aim.sun[i] - cur.sun[i]) > .0004) settled = false;
  if (settled && !force && ms - shown < SPLIT){ schedule(); return; } last = ms;
  for (const k of ['sunOn','leafMix','leaf','dist','wind','day','digital']){ const d = aim[k] - cur[k]; if (Math.abs(d) > .002){ cur[k] += d*e; if (Math.abs(aim[k] - cur[k]) > .002) moving = true; } else cur[k] = aim[k]; }
  for (let i = 0; i < 3; i++){ const d = aim.sun[i] - cur.sun[i]; if (Math.abs(d) > .0004){ cur.sun[i] += d*(still ? 1 : 1 - Math.exp(-dt*12)); if (Math.abs(aim.sun[i] - cur.sun[i]) > .0004) moving = true; } } const n = Math.hypot(...cur.sun) || 1; cur.sun = cur.sun.map(v => v/n);
  clock += dt; force = moving; shown = ms; ask(moving); }
const sways = () => !still && (cur.sunOn*cur.leafMix > .003 || cur.digital > .003);
function schedule(){ if (ok && !raf && !busy && (force || sways())) raf = requestAnimationFrame(tick); }
function go(){ force = true; if (ok && !raf && !busy){ last = performance.now(); raf = requestAnimationFrame(tick); } }
return {init, setView, set(o){ Object.assign(aim, o); go(); }, jump(o){ Object.assign(aim, o); Object.assign(cur, o); cur.sun = [...aim.sun]; go(); }, freeze(t){ clock = t; still = true; go(); }, shift: 0};
})();
