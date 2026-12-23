// The made-up block in 3D: draws what block-model.js describes and re-casts the window's rays while things change.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import * as M from './block-model.js';
import { SKY, TREE, LAWN, BUILDING, GROUND } from './rays.js';

export const RAY_COL = { [SKY]: '#3f8fd0', [TREE]: '#1f8a43', [LAWN]: '#7fb85c', [BUILDING]: '#85888e', [GROUND]: '#b3a48f' };
const PAPER = '#f3f1ec', CLAY = '#cf8060', INK = '#16191f', RED = '#c0392b';
const P = (x, y, h = 0) => new THREE.Vector3(x, h, -y);                   // plan (x east, y north) to three.js (y up)
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const VIEWS = {                                                           // camera position and target, in plan metres
  next: { from: [5, -84, 49], to: [2, 15, 5] },
  behind: { from: [95, 14, 40], to: [8, 31, 6] },
  across: { from: [96, 18, 42], to: [9, 4, 6] },
};
const TALL = { '200 ft': [1.26, 6], 'quarter mile': [1.09, 2.5], 'half mile': [1, 0] };      // taller limits: further away and aimed higher

function facadeTexture() {                                                // one bay by one floor, repeated over the walls
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#dd9a7b'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#fbf1ea'; g.fillRect(13, 13, 38, 33);
  g.fillStyle = '#ecc9b8'; g.fillRect(31, 13, 2, 33);
  g.fillStyle = '#c57d5d'; g.fillRect(0, 61, 64, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 14, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
}

export function createBlock(stage, onLook) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAPER);
  scene.fog = new THREE.Fog(PAPER, 130, 330);
  const cam = new THREE.PerspectiveCamera(32, 1, 1, 900);
  const ctl = new OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minDistance = 28; ctl.maxDistance = 260; ctl.maxPolarAngle = 1.46;
  ctl.enablePan = false; ctl.zoomSpeed = 0.7;
  ctl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };

  scene.add(new THREE.HemisphereLight('#ffffff', '#d8d0bf', 1.75));
  const sun = new THREE.DirectionalLight('#fff3df', 2.1);
  sun.position.set(88, 92, 70); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 330 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5; sun.shadow.radius = 3;
  sun.target.position.set(9, 0, -20); scene.add(sun, sun.target);

  const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
  const flat = (x0, x1, y0, y1, h, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), lam(color));
    m.rotation.x = -Math.PI / 2; m.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, h)); m.receiveShadow = true; scene.add(m); return m;
  };
  // ---- ground, streets, yards
  flat(-500, 500, -500, 500, 0, '#ece7dd');
  const D = M.LOT.y1;
  for (const [a, b] of [[M.STREET.y0, 0], [2 * D, 2 * D + 17], [M.STREET.y0 - 2 * D - 17, M.STREET.y0 - 2 * D]]) {
    flat(-500, 500, a, b, 0.02, '#f6f3ec'); flat(-500, 500, a + 3.2, b - 3.2, 0.04, '#d9d3c7');
  }
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const lawns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lam('#dbe6c6'), M.BLOCK.lawns.length);
  M.BLOCK.lawns.forEach((l, i) => lawns.setMatrixAt(i, m4.compose(P((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, 0.05), qf, new THREE.Vector3(l.x1 - l.x0, l.y1 - l.y0, 1))));
  lawns.receiveShadow = true; scene.add(lawns);

  // ---- houses: white blocks with drawn edges
  const boxG = new THREE.BoxGeometry(1, 1, 1), others = M.BLOCK.houses.filter(h => !h.watch), edgePts = [];
  const place = (b, h = b.z1) => [P((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, h / 2), new THREE.Vector3(b.x1 - b.x0, h, b.y1 - b.y0)];
  const drawEdges = (b, list) => {
    const c = [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
    for (let i = 0; i < 4; i++) {
      const [a, d] = [c[i], c[(i + 1) % 4]];
      list.push(P(...a, b.z1), P(...d, b.z1), P(...a, 0), P(...a, b.z1));
    }
  };
  const houses = new THREE.InstancedMesh(boxG, lam('#fbfaf6'), others.length);
  others.forEach((b, i) => { const [p, s] = place(b); houses.setMatrixAt(i, m4.compose(p, q0, s)); drawEdges(b, edgePts); });
  houses.castShadow = houses.receiveShadow = true; scene.add(houses);
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edgePts), new THREE.LineBasicMaterial({ color: '#cbc4b6' })));
  for (const b of M.BLOCK.houses.filter(h => h.watch)) {
    const m = new THREE.Mesh(boxG, lam('#ffffff')), [p, s] = place(b), e = [];
    m.position.copy(p); m.scale.copy(s); m.castShadow = m.receiveShadow = true; drawEdges(b, e);
    scene.add(m, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(e), new THREE.LineBasicMaterial({ color: '#8d94a0' })));
  }
  const oldHouse = new THREE.Mesh(boxG, lam('#fbfaf6')); oldHouse.castShadow = oldHouse.receiveShadow = true; scene.add(oldHouse);

  // ---- trees
  const crownG = new THREE.IcosahedronGeometry(1, 2);
  { const p = crownG.attributes.position, v = new THREE.Vector3(), seen = new Map();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const k = v.toArray().map(n => n.toFixed(3)).join();
      if (!seen.has(k)) seen.set(k, 0.95 + 0.09 * Math.abs(Math.sin(v.x * 12.9 + v.y * 78.2 + v.z * 37.7) * 43758.5 % 1));
      v.multiplyScalar(seen.get(k)); p.setXYZ(i, v.x, v.y, v.z);
    }
    crownG.computeVertexNormals(); }
  const trunkG = new THREE.CylinderGeometry(0.16, 0.24, 1, 6), T = M.BLOCK.trees, greens = ['#b3cfa8', '#a6c59b', '#c0d7b3', '#9cbd93'];
  const crowns = new THREE.InstancedMesh(crownG, new THREE.MeshLambertMaterial({ flatShading: true }), T.length);
  const trunks = new THREE.InstancedMesh(trunkG, lam('#a89b87'), T.length);
  const spin = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  T.forEach((t, i) => {
    crowns.setMatrixAt(i, m4.compose(P(t.x, t.y, t.z), spin.setFromAxisAngle(up, i * 1.7), new THREE.Vector3(t.r, t.h, t.r)));
    crowns.setColorAt(i, new THREE.Color(greens[i % 4]));
    trunks.setMatrixAt(i, m4.compose(P(t.x, t.y, t.z / 2), q0, new THREE.Vector3(1, t.z, 1)));
  });
  crowns.castShadow = trunks.castShadow = true; crowns.receiveShadow = true; scene.add(crowns, trunks);
  const site = M.BLOCK.siteTrees.map((t, i) => {
    const g = new THREE.Group(), c = new THREE.Mesh(crownG, new THREE.MeshLambertMaterial({ color: '#4f9f5d', flatShading: true })), k = new THREE.Mesh(trunkG, lam('#8a7a63'));
    c.scale.set(t.r, t.h, t.r); c.position.y = t.z; c.rotation.y = i * 2.1; c.castShadow = c.receiveShadow = true;
    k.scale.y = t.z; k.position.y = t.z / 2; k.castShadow = true; g.add(c, k); g.position.copy(P(t.x, t.y, 0)); scene.add(g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(t.r - 0.16, t.r, 56), new THREE.MeshBasicMaterial({ color: '#7c8a6c', transparent: true, opacity: 0 }));
    ring.rotation.x = -Math.PI / 2; ring.position.copy(P(t.x, t.y, 0.09)); scene.add(ring);
    return { t, g, ring };
  });

  // ---- the lot's outline
  { const l = M.LOT, w = 0.28, mat = new THREE.MeshBasicMaterial({ color: INK });
    for (const [x0, x1, y0, y1] of [[l.x0, l.x1, l.y0 - w, l.y0], [l.x0, l.x1, l.y1, l.y1 + w], [l.x0 - w, l.x0, l.y0 - w, l.y1 + w], [l.x1, l.x1 + w, l.y0 - w, l.y1 + w]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), mat); m.rotation.x = -Math.PI / 2; m.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, 0.1)); scene.add(m);
    } }

  // ---- the new building: four walls whose windows keep their size while it grows, and a roof
  const F = M.FOOTPRINT, bw = F.x1 - F.x0, bd = F.y1 - F.y0, tex = facadeTexture(), nb = new THREE.Group(), walls = [];
  for (const [len, x, y, rot, bays] of [[bw, (F.x0 + F.x1) / 2, F.y0, 0, 5], [bd, F.x1, (F.y0 + F.y1) / 2, Math.PI / 2, 8], [bw, (F.x0 + F.x1) / 2, F.y1, Math.PI, 5], [bd, F.x0, (F.y0 + F.y1) / 2, -Math.PI / 2, 8]]) {
    const map = tex.clone(); map.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ map }));
    m.rotation.y = rot; m.position.copy(P(x, y, 0)); m.receiveShadow = true; nb.add(m); walls.push({ m, map, bays });
  }
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), lam('#f0c9b5')); roof.rotation.x = -Math.PI / 2; roof.receiveShadow = true; nb.add(roof);
  const core = new THREE.Mesh(boxG, lam(CLAY)); core.castShadow = true; core.material.colorWrite = false; core.material.depthWrite = false; nb.add(core);     // throws the shadow
  scene.add(nb);
  const ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#a2502f', dashSize: 0.9, gapSize: 0.7, transparent: true, opacity: 0 }));
  scene.add(ghost);

  // ---- window marker, rays, and where they land
  const pane = new THREE.Group();
  for (const [rad, color, order] of [[0.95, '#ffffff', 5], [0.68, RED, 6]]) {       // always on top, so the rays do not hide it
    const s = new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 16), new THREE.MeshBasicMaterial({ color, fog: false, depthTest: false, transparent: true })); s.renderOrder = order; pane.add(s);
  }
  scene.add(pane);
  const NR = M.RAYS.length / 3, shown = []; for (let i = 0; i < NR; i++) if ((i * 0.6180339887) % 1 < 0.2) shown.push(i);
  const lineG = new THREE.BufferGeometry(), lp = new Float32Array(shown.length * 6), lc = new Float32Array(shown.length * 6);
  lineG.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lineG.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lines = new THREE.LineSegments(lineG, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
  const dotG = new THREE.BufferGeometry(), dp = new Float32Array(NR * 3), dc = new Float32Array(NR * 3);
  dotG.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dotG.setAttribute('color', new THREE.BufferAttribute(dc, 3));
  const dots = new THREE.Points(dotG, new THREE.PointsMaterial({ size: 0.8, map: dotTexture(), alphaTest: 0.5, vertexColors: true, sizeAttenuation: true, fog: false }));
  lines.frustumCulled = dots.frustumCulled = false; scene.add(lines, dots);
  const cols = Object.fromEntries(Object.entries(RAY_COL).map(([k, v]) => [k, new THREE.Color(v)])), paper = new THREE.Color(PAPER);

  // ---- labels
  const label = cls => { const d = document.createElement('div'); d.className = 'lbl ' + cls; stage.append(d); return d; };
  const lbB = label('b'), lbW = label('w'), lbT = label('t');
  const lbs = [[lbB, new THREE.Vector3()], [lbW, new THREE.Vector3()], [lbT, new THREE.Vector3()]];

  // ---- state: what is drawn now, where it is going
  const st = { scen: 'today', band: 'half mile', win: 'behind', floor: 2 };
  const now = { H: 0, fh: 3.3, old: 1, trees: site.map(() => 1), ghost: 0 };
  let tween = null, fly = null, dirty = true, visible = true;

  const target = () => {
    const b = M.building(st.scen, st.band), today = st.scen === 'today', kept = st.scen.endsWith('kept');
    return { H: b ? b.z1 : 0, fh: b ? b.z1 / b.floors : now.fh, old: today ? 1 : 0, trees: site.map(s => today || (kept && s.t.fits) ? 1 : 0), ghost: st.scen.startsWith('half') ? 1 : 0 };
  };
  function drawState() {
    nb.visible = now.H > 0.05;
    for (const w of walls) { w.m.scale.y = Math.max(now.H, 0.01); w.map.repeat.set(w.bays, now.H / now.fh); }
    roof.position.copy(P((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, now.H));
    core.scale.set(bw - 0.1, Math.max(now.H - 0.1, 0.01), bd - 0.1); core.position.copy(P((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, now.H / 2));
    const o = M.BLOCK.oldHouse, [p, s] = place(o, Math.max(o.z1 * now.old, 0.01)); oldHouse.position.copy(p); oldHouse.scale.copy(s); oldHouse.visible = now.old > 0.02;
    site.forEach((x, i) => { const k = now.trees[i]; x.g.visible = k > 0.02; x.g.scale.setScalar(Math.max(k, 0.001)); x.ring.material.opacity = 0.85 * (1 - k); });
    ghost.material.opacity = 0.9 * now.ghost;
    const boxes = [], cr = [];
    if (now.H > 0.05) boxes.push({ ...F, z0: 0, z1: now.H });
    if (now.old > 0.02) boxes.push({ ...o, z1: o.z1 * now.old });
    site.forEach(({ t }, i) => { const k = now.trees[i]; if (k > 0.02) cr.push({ x: t.x, y: t.y, r: t.r * k, z: t.z * k, h: t.h * k }); });
    const r = M.look(st.win, st.floor, boxes, cr);
    drawRays(r);
    dirty = true;
    onLook(r, st);
  }
  function drawRays({ origin: [ox, oy, oz], dirs, t, cls }) {
    let j = 0;
    for (const i of shown) {
      const sky = cls[i] === SKY, L = Math.min(t[i], sky ? 55 : 170), c = cols[cls[i]];
      lp[j] = ox; lp[j + 1] = oz; lp[j + 2] = -oy;
      lp[j + 3] = ox + dirs[3 * i] * L; lp[j + 4] = oz + dirs[3 * i + 2] * L; lp[j + 5] = -(oy + dirs[3 * i + 1] * L);
      lc[j] = c.r; lc[j + 1] = c.g; lc[j + 2] = c.b;
      const e = sky || t[i] > 170 ? paper : c; lc[j + 3] = e.r; lc[j + 4] = e.g; lc[j + 5] = e.b;
      j += 6;
    }
    for (let i = 0; i < NR; i++) {
      const far = cls[i] === SKY || t[i] > 170, L = far ? 0 : t[i] * 0.996, c = cols[cls[i]];
      dp[3 * i] = far ? 0 : ox + dirs[3 * i] * L; dp[3 * i + 1] = far ? -50 : oz + dirs[3 * i + 2] * L; dp[3 * i + 2] = far ? 0 : -(oy + dirs[3 * i + 1] * L);
      dc[3 * i] = c.r; dc[3 * i + 1] = c.g; dc[3 * i + 2] = c.b;
    }
    for (const a of [lineG.attributes.position, lineG.attributes.color, dotG.attributes.position, dotG.attributes.color]) a.needsUpdate = true;
  }
  function placeWindow() {
    const [x, y, z] = M.eye(st.win, st.floor);
    pane.position.copy(P(x, y, z));
    lbs[1][1].copy(P(x, y, z + 1.9));
  }
  function ghostBox() {
    const b = M.BANDS[st.band].ft * 0.3048, c = [[F.x0, F.y0], [F.x1, F.y0], [F.x1, F.y1], [F.x0, F.y1]], pts = [];
    const h0 = M.building('half_kept', st.band).z1;
    for (let i = 0; i < 4; i++) pts.push(P(...c[i], b), P(...c[(i + 1) % 4], b), P(...c[i], h0), P(...c[i], b));
    ghost.geometry.dispose(); ghost.geometry = new THREE.BufferGeometry().setFromPoints(pts); ghost.computeLineDistances();
  }
  function labels() {
    const b = M.building(st.scen, st.band), kept = st.scen.endsWith('kept');
    lbB.textContent = b ? `${b.floors} floors, ${Math.round(b.z1 / 0.3048)} ft` : 'one-story house'; lbs[0][1].copy(P((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, (b ? b.z1 : M.BLOCK.oldHouse.z1) + 1.6));
    lbW.textContent = 'the window';
    lbT.textContent = st.scen === 'today' ? 'trees on the lot' : kept ? 'trees kept' : 'trees removed'; lbs[2][1].copy(P(9, 37.5, st.win === 'next' && b ? 4 : kept || st.scen === 'today' ? 13.6 : 1));
  }
  function camTo(name, instant) {
    const free = (stage.clientWidth - pad.right - pad.left) / Math.max(1, stage.clientHeight - pad.top - pad.bottom), full = stage.clientHeight / Math.max(1, stage.clientHeight - pad.top - pad.bottom);
    const v = VIEWS[name], [k, up] = TALL[st.band], zoom = full * Math.max(1, 1.45 / free) * k, to = P(...v.to), from = P(...v.from).sub(to).multiplyScalar(zoom).add(to);
    to.y += up; from.y += up;
    if (instant || REDUCE) { cam.position.copy(from); ctl.target.copy(to); ctl.update(); dirty = true; return; }
    fly = { t0: performance.now(), p0: cam.position.clone(), q0: ctl.target.clone(), p1: from, q1: to };
  }

  function frame(tm) {
    requestAnimationFrame(frame);
    if (!visible) return;
    if (tween) {
      const k = Math.min(1, (tm - tween.t0) / 900), e = ease(k), mix = (a, b) => a + (b - a) * e;
      now.H = mix(tween.a.H, tween.b.H); now.fh = mix(tween.a.fh, tween.b.fh); now.old = mix(tween.a.old, tween.b.old); now.ghost = mix(tween.a.ghost, tween.b.ghost);
      now.trees = tween.a.trees.map((v, i) => mix(v, tween.b.trees[i]));
      if (k >= 1) tween = null;
      drawState();
    }
    if (fly) {
      const k = Math.min(1, (tm - fly.t0) / 1100), e = ease(k);
      cam.position.lerpVectors(fly.p0, fly.p1, e); ctl.target.lerpVectors(fly.q0, fly.q1, e);
      if (k >= 1) fly = null; dirty = true;
    }
    if (ctl.update() || dirty) { dirty = false; renderer.render(scene, cam); moveLabels(); }
  }
  const v3 = new THREE.Vector3();
  function hidden(p) {                                                    // does the new building stand between the camera and this point?
    let lo = 0, hi = 1; const c = cam.position;
    for (const [a, b, x, y] of [[c.x, p.x, F.x0, F.x1], [-c.z, -p.z, F.y0, F.y1], [c.y, p.y, 0, now.H]]) {
      const d = b - a; if (Math.abs(d) < 1e-9) { if (a < x || a > y) return false; continue; }
      lo = Math.max(lo, Math.min((x - a) / d, (y - a) / d)); hi = Math.min(hi, Math.max((x - a) / d, (y - a) / d));
    }
    return lo < hi && hi < 1;
  }
  function moveLabels() {
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const [el, p] of lbs) {
      v3.copy(p).project(cam);                                             // the projection already holds the view offset
      const off = v3.z > 1 || Math.abs(v3.x) > 1.02 || Math.abs(v3.y) > 1.02 || (el === lbT && now.H > 0.05 && hidden(p));
      el.style.opacity = off ? 0 : 1; el.style.transform = `translate(-50%, -100%) translate(${((v3.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v3.y) / 2 * h).toFixed(1)}px)`;
    }
  }
  let pad = { left: 0, right: 0, top: 0, bottom: 0 };                                // parts of the stage covered by text and controls
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.setViewOffset(w, h, (pad.right - pad.left) / 2, (pad.bottom - pad.top) / 2, w, h); cam.updateProjectionMatrix(); dirty = true;
  }
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; dirty = true; }, { rootMargin: '80px' }).observe(stage);
  ctl.addEventListener('start', () => { fly = null; });

  resize(); placeWindow(); ghostBox(); labels(); camTo(st.win, true); drawState(); requestAnimationFrame(frame);
  return {
    state: st,
    set(next) {
      const old = { ...st }; Object.assign(st, next);
      if (st.win !== old.win || st.floor !== old.floor) placeWindow();
      if (st.win !== old.win || st.band !== old.band) camTo(st.win);
      if (st.band !== old.band) ghostBox();
      labels();
      const b = target();
      if (REDUCE) { Object.assign(now, b); tween = null; drawState(); return; }
      tween = { t0: performance.now(), a: { ...now, trees: [...now.trees] }, b };
    },
    home() { camTo(st.win); },
    frame(p) { pad = { ...pad, ...p }; resize(); camTo(st.win, true); },
  };
}
