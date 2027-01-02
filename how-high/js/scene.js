// The view from a room: a real street in daylight, drawn from laser scans, seen through a window whose sill you can move.
import * as T from './three.js';
import { KIND, ROOM } from './place.js';

const SKY = { low: 0xe9f1f2, mid: 0xbcd8e8, high: 0x6fa6cf, mist: 0xd5e3e8 };
const luck = s => () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 14) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;

function spray(count, size, seed) {                    // a bunch of leaves: small diamonds around a ball
  const r = luck(seed), p = [], n = [], c = [], u = new T.Vector3(), v = new T.Vector3(), o = new T.Vector3(), d = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const h = 1 - 2 * (i + .5) / count, a = i * 2.39996 + r() * .5, q = Math.sqrt(1 - h * h); o.set(Math.cos(a) * q, Math.sin(a) * q, h);
    d.copy(o).add(u.set(r() - .5, r() - .5, r() - .5).multiplyScalar(1.25)).normalize(); u.set(r() - .5, r() - .5, r() - .5).cross(d).normalize(); v.crossVectors(d, u);
    const R = .62 + r() * .42, s = size * (.75 + r() * .5), k = .78 + r() * .4, at = (x, y) => p.push(o.x * R + u.x * x * s + v.x * y * s, o.y * R + u.y * x * s + v.y * y * s, o.z * R + u.z * x * s + v.z * y * s);
    at(-1, 0); at(0, -.55); at(1, 0); at(-1, 0); at(1, 0); at(0, .55); for (let j = 0; j < 6; j++) { n.push(o.x, o.y, o.z * .8 + .3); c.push(k, k, k * .94); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
}

class Solid {                                          // walls, roofs and boxes in one mesh
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, d, n, c) { this.p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) { this.n.push(...n); this.c.push(c.r, c.g, c.b); } }
  static ring(flat) { const P = []; for (let i = 0; i < flat.length; i += 2) P.push(new T.Vector2(flat[i], flat[i + 1])); return T.ShapeUtils.area(P) < 0 ? P.reverse() : P; }
  prism(P, lo, hi, wall, roof) {
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = [(b.y - a.y) / l, (a.x - b.x) / l, 0]; this.tri([a.x, a.y, lo], [b.x, b.y, lo], [b.x, b.y, hi], n, wall); this.tri([a.x, a.y, lo], [b.x, b.y, hi], [a.x, a.y, hi], n, wall); });
    if (roof) this.lid(P.map(p => [p.x, p.y, hi]), P, roof);
  }
  lid(V, P, c) { for (const f of T.ShapeUtils.triangulateShape(P, [])) this.tri(...f.map(i => V[i]), [0, 0, 1], c); }
  hip(P, hi, rise, c) {
    const mx = P.reduce((a, q) => a + q.x, 0) / P.length, my = P.reduce((a, q) => a + q.y, 0) / P.length, I = P.map(q => [mx + (q.x - mx) * .4, my + (q.y - my) * .4, hi + rise]);
    P.forEach((a, i) => { const j = (i + 1) % P.length, b = P[j], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = Math.hypot(I[i][0] - a.x, I[i][1] - a.y) || 1, q = Math.hypot(u, rise), n = [(b.y - a.y) / l * rise / q, (a.x - b.x) / l * rise / q, u / q]; this.tri([a.x, a.y, hi], [b.x, b.y, hi], I[j], n, c); this.tri([a.x, a.y, hi], I[j], I[i], n, c); }); this.lid(I, P, c);
  }
  glass(P, g, floors, c) {                             // dark panes on the walls of the houses
    const q = .06; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.y - a.y), m = Math.floor(l / 3.6); if (!m) return; const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, n = [uy, -ux, 0];
      for (let f = 0; f < floors; f++) for (let k = 0; k < m; k++) { const s = (k + .5) * l / m, z = g + .95 + 3 * f, at = (d, h) => [a.x + ux * (s + d) + n[0] * q, a.y + uy * (s + d) + n[1] * q, z + h]; this.tri(at(-.65, 0), at(.65, 0), at(.65, 1.25), n, c); this.tri(at(-.65, 0), at(.65, 1.25), at(-.65, 1.25), n, c); } });
  }
  mesh(m = new T.MeshLambertMaterial({ vertexColors: true, side: 2 })) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); return new T.Mesh(g, m); }
}

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.small = canvas.clientWidth < 700; this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.gl.outputColorSpace = T.SRGBColorSpace;
    this.scene = new T.Scene(); this.scene.background = new T.Color(SKY.mist); this.scene.fog = new T.Fog(SKY.mist, 70, 300); this.cam = new T.PerspectiveCamera(52, 1, .05, 900); this.cam.up.set(0, 0, 1);
    const air = new T.HemisphereLight(0xdcebf5, 0x6d7466, 2.1), sun = new T.DirectionalLight(0xfff0d4, 2.6); air.position.set(0, 0, 1); sun.position.set(-.55, -.6, .9); this.scene.add(air, sun);
    const sky = this.sky = new T.Mesh(new T.SphereGeometry(600, 24, 24), new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false, depthWrite: false })); sky.geometry.rotateX(Math.PI / 2);
    const p = sky.geometry.attributes.position, c = new Float32Array(p.count * 3), [lo, mi, hi, q] = [SKY.low, SKY.mid, SKY.high, 0].map(v => new T.Color(v)); for (let i = 0; i < p.count; i++) { const h = p.getZ(i) / 600; q.copy(lo).lerp(mi, clamp(h / .25, 0, 1)).lerp(hi, clamp((h - .12) / .6, 0, 1)).toArray(c, 3 * i); } sky.geometry.setAttribute('color', new T.BufferAttribute(c, 3)); this.scene.add(sky);
    this.sprays = this.small ? [spray(260, .1, 3), spray(80, .2, 4), spray(34, .36, 5), spray(12, .66, 9)] : [spray(380, .085, 3), spray(130, .16, 4), spray(48, .33, 5), spray(16, .62, 9)];
    this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; this.now = { floor: 1, sit: 0, sill: .9 }; this.goal = { ...this.now }; this.look = { yaw: 0, pitch: 0 }; this.took = []; this.step = 0;
    this.room(); this.woman(); new ResizeObserver(() => this.size()).observe(canvas); this.size(); this.running = true; new IntersectionObserver(e => { this.running = e[0].isIntersecting; }).observe(canvas);
    const loop = t => { requestAnimationFrame(loop); const dt = Math.min(.1, (t - (this.last ?? t)) / 1000); this.last = t; if (this.running && this.place) { this.before?.(dt); this.frame(dt); } }; requestAnimationFrame(loop);
  }
  size() { const { clientWidth: w, clientHeight: h } = this.canvas; if (!w || !h) return; this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.6)); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true; }

  // ---------------------------------------------------------------- the room
  room() {                                             // x to the right, y out of the window, z up from the floor; the glass is at y = 0
    const G = this.cell = new T.Group(), W = 2.7, D = 4.6, H = 2.7, w = ROOM.wide / 2, flat = (c, o) => new T.MeshBasicMaterial({ color: c, fog: false, side: 2, ...o }), box = (x, y, z, sx, sy, sz, c) => { const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), flat(c)); m.position.set(x, y, z); G.add(m); return m; };
    const wall = 0x3d3650; for (const s of [-1, 1]) box(s * (w + (W - w) / 2), -.12, H / 2, W - w, .24, H, wall); box(0, -.12, (H + ROOM.head) / 2, 2 * w, .24, H - ROOM.head, wall);
    this.apron = box(0, -.12, .5, 2 * w, .24, 1, wall); this.ledge = box(0, -.2, 0, 2 * w + .16, .46, .045, 0xf0ebe0); for (const s of [-1, 1]) this[s < 0 ? 'left' : 'right'] = box(s * (w - .025), -.05, 0, .05, .14, 1, 0xf0ebe0); box(0, -.05, ROOM.head - .025, 2 * w, .14, .05, 0xf0ebe0);
    const shade = (pts, cols) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols.flatMap(c => new T.Color(c).toArray()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: 2, fog: false })); G.add(m); };
    for (const s of [-1, 1]) shade([[s * W, 0, 0], [s * W, -D, 0], [s * W, -D, H], [s * W, 0, H]], [0x5d5474, 0x2a2538, 0x2a2538, 0x554c6c]); shade([[-W, 0, H], [W, 0, H], [W, -D, H], [-W, -D, H]], [0x5a5270, 0x5a5270, 0x262133, 0x262133]); shade([[-W, 0, 0], [W, 0, 0], [W, -D, 0], [-W, -D, 0]], [0x8a6f57, 0x8a6f57, 0x3a2e2c, 0x3a2e2c]); 
    for (let i = -6; i <= 6; i++) box(i * .42, -D / 2, .002, .008, D, .002, 0x4c3c37);
    const patch = this.patch = new T.Mesh(new T.BufferGeometry(), flat(0xf3d8a4, { transparent: true, opacity: .42, depthWrite: false })); G.add(patch);
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const c = new T.Mesh(new T.CylinderGeometry(.05, .058, 2.42, 8), flat([0xd9cdb8, 0xc3b49c, 0xe6dcc9][(i * 2 + (s > 0)) % 3])); c.rotation.x = Math.PI / 2; c.position.set(s * (w + .1 + i * .075), -.3, 1.22); G.add(c); }
    const rod = new T.Mesh(new T.CylinderGeometry(.016, .016, 4.2, 8), flat(0x1f1a29)); rod.rotation.z = Math.PI / 2; rod.position.set(0, -.3, 2.46); G.add(rod);
    this.inside = new T.Scene(); this.inside.add(G);
  }
  sill(s) {                                            // moves the lower edge of the window
    const h = Math.max(s, .012); this.apron.scale.z = h; this.apron.position.z = h / 2; this.ledge.position.z = s + .012; this.ledge.visible = s > .03; for (const k of ['left', 'right']) { this[k].scale.z = ROOM.head - s; this[k].position.z = (ROOM.head + s) / 2; }
    const w = ROOM.wide / 2, a = .25 + s * 1.05, b = .25 + ROOM.head * 1.05; this.patch.geometry.setAttribute('position', new T.Float32BufferAttribute([-w + a * .35, -a, .006, w + a * .35, -a, .006, w + b * .35, -b, .006, -w + b * .35, -b, .006], 3)); this.patch.geometry.setIndex([0, 1, 2, 0, 2, 3]);
  }

  woman() {                                            // the person on the sidewalk, in a red coat
    const g = this.her = new T.Group(), M = c => new T.MeshLambertMaterial({ color: c }), add = (geo, c, x, y, z, up = true) => { const m = new T.Mesh(geo, M(c)); if (up) m.rotation.x = Math.PI / 2; m.position.set(x, y, z); g.add(m); return m; };
    add(new T.CylinderGeometry(.17, .31, .78, 12), 0xe5392c, 0, 0, .98); add(new T.SphereGeometry(.185, 12, 8), 0xe5392c, 0, 0, 1.36); add(new T.SphereGeometry(.115, 14, 12), 0xd9a27f, 0, 0, 1.6); add(new T.SphereGeometry(.125, 14, 12), 0x2b1d18, -.025, 0, 1.63);
    this.legs = [-1, 1].map(s => { const l = new T.Group(), m = new T.Mesh(new T.CylinderGeometry(.06, .05, .66, 8), M(0x26222f)); m.rotation.x = Math.PI / 2; m.position.z = -.33; l.add(m); l.position.set(0, s * .09, .66); g.add(l); return l; }); this.arms = [-1, 1].map(s => { const l = new T.Group(), m = new T.Mesh(new T.CylinderGeometry(.055, .045, .6, 8), M(0xc92f24)); m.rotation.x = Math.PI / 2; m.position.z = -.28; l.add(m); l.position.set(0, s * .22, 1.36); g.add(l); return l; });
    this.scene.add(g);
  }
  setHer(x, y, z, yaw, gone) { this.her.position.set(x, y, z); this.her.rotation.z = yaw; const a = Math.sin(gone * 2.3) * .5; this.legs.forEach((l, i) => l.rotation.y = i ? a : -a); this.arms.forEach((l, i) => l.rotation.y = i ? -a * .7 : a * .7); this.dirty = true; }

  // ---------------------------------------------------------------- the street
  setPlace(P) {
    if (this.world) { this.scene.remove(this.world); this.world.traverse(o => { if (o.geometry && !this.sprays.includes(o.geometry)) o.geometry.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } o.dispose?.(); }); }
    this.place = P; this.rnd = luck(7 + P.n); this.world = new T.Group(); this.scene.add(this.world); this.ground(); this.solids(); this.leaves(); this.cell.position.set(P.x, P.y, 0); this.cell.rotation.z = Math.atan2(P.ny, P.nx) - Math.PI / 2; this.gl.compile(this.scene, this.cam); this.dirty = true;
  }
  from(x, y) { return Math.hypot(x - this.place.x, y - this.place.y); }
  middle(i) { const P = this.place; return [-P.half + (i % P.n + .5) * 2, P.half - ((i / P.n | 0) + .5) * 2]; }

  ground() {
    const S = this.place, n = S.n, H = S.half, big = this.small ? 1024 : 2048, k = big / (2 * H), { cls, top } = S, cells = document.createElement('canvas'); cells.width = cells.height = n; const cg = cells.getContext('2d'), im = cg.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const q = cls[i], v = this.rnd() * 10 - 5, c = q === KIND.LAWN || q === KIND.HEDGE ? [134, 164, 98] : q === KIND.CROWN ? [126, 142, 100] : q === KIND.WATER ? [104, 150, 176] : [188, 182, 168]; im.data.set([c[0] + v, c[1] + v, c[2] + v, 255], 4 * i); }
    cg.putImageData(im, 0, 0); const c = document.createElement('canvas'); c.width = c.height = big; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cells, 0, 0, big, big); g.setTransform(k, 0, 0, -k, big / 2, big / 2); g.lineJoin = g.lineCap = 'round';
    const trace = (p, q, dx = 0, dy = 0) => { q.beginPath(); for (let i = 0; i < p.length; i += 2) q[i ? 'lineTo' : 'moveTo'](p[i] + dx, p[i + 1] + dy); }, road = (w, col) => { for (const r of S.data.roads) { trace(r.p, g); g.lineWidth = w(r); g.strokeStyle = col; g.stroke(); } };
    road(r => r.local ? 18 : 24, 'rgba(219,216,206,.96)'); road(r => r.local ? 13 : 18, 'rgba(150,168,112,.9)'); road(r => r.local ? 11 : 16, '#7d8186');
    const sh = document.createElement('canvas'), m = sh.width = sh.height = big / 2, s = sh.getContext('2d'); s.setTransform(k / 2, 0, 0, -k / 2, m / 2, m / 2); s.fillStyle = '#1e2536'; for (const h of S.data.houses) for (let t = 0; t <= 1; t += .25) { trace(h.p, s, t * h.h * .55, t * h.h * .6); s.fill(); }
    for (let i = 0; i < n * n; i++) if (cls[i] === KIND.CROWN || cls[i] === KIND.HEDGE) { const [x, y] = this.middle(i), t = Math.min(top[i], 22) * .55; s.beginPath(); s.arc(x + t, y + t, 1.35, 0, 7); s.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .34; g.drawImage(sh, 0, 0, big, big); g.globalAlpha = 1; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const w = Math.ceil(n / 2) + 1, pos = new Float32Array(w * w * 3), uv = new Float32Array(w * w * 2), idx = []; for (let r = 0; r < w; r++) for (let q = 0; q < w; q++) { const x = Math.min(-H + q * 4, H), y = Math.max(H - r * 4, -H), i = r * w + q; pos.set([x, y, S.ground(x, y) - .05], 3 * i); uv.set([(x + H) / (2 * H), (y + H) / (2 * H)], 2 * i); if (r < w - 1 && q < w - 1) idx.push(i, i + w, i + 1, i + 1, i + w, i + w + 1); }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(pos, 3)); G.setAttribute('uv', new T.BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals(); this.world.add(new T.Mesh(G, new T.MeshLambertMaterial({ map: tex })));
  }

  solids() {
    const M = new Solid(), S = this.place, r = this.rnd, C = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t), pane = new T.Color(0x4c5a66), walls = [0xe9e2d4, 0xd8cfc0, 0xc9d3d3, 0xddc9ae, 0xb9c2b4, 0xf0ece3];
    for (const h of S.data.houses) { const P = Solid.ring(h.p), hi = h.g + Math.max(h.h, 2.4), roof = C(0x87807c, r() < .4 ? 0xa9745b : 0x5f6468, r()), wall = C(walls[r() * 6 | 0], 0xffffff, r() * .3); M.prism(P, h.g - 1.5, hi, wall, null); if (h.f > 0 && this.from(P[0].x, P[0].y) < 170) M.glass(P, h.g, Math.min(h.f, 6), pane); if (T.ShapeUtils.area(P) < 420 && h.f > 0 && h.f < 3 && P.length < 13) M.hip(P, hi, 1.4, roof); else M.lid(P.map(p => [p.x, p.y, hi]), P, roof); }
    const wood = new T.Color(0xa79d90), fence = new T.Color(0x9c8a74); for (const b of S.data.blocks) { const P = Solid.ring(b.p), [x, y] = [P[0].x, P[0].y]; if (this.from(x, y) > 130) continue; const g = S.ground(x, y); M.prism(P, g - .3, g + b.h, b.h < 2.2 ? fence : wood, b.h < 2.2 ? fence : wood); }
    for (const [x, y, a, h] of S.data.cars) { const g = S.ground(x, y), c = C([0xf2f3f2, 0xb7bec4, 0x4a5058, 0x6f2f2b, 0x3f5f86][r() * 5 | 0], 0xc8ccd0, r() * .25), ca = Math.cos(a), sa = Math.sin(a), box = (l, w, z0, z1, k, q) => M.prism([[l, w], [-l, w], [-l, -w], [l, -w]].map(([u, v]) => new T.Vector2(x + (u + k) * ca - v * sa, y + (u + k) * sa + v * ca)), g + z0, g + z1, q, q); box(2.2, .9, .3, h * .56, 0, c); box(1.15, .78, h * .56, h * .95, -.15, new T.Color(0x2e3840)); }
    this.world.add(M.mesh());
  }

  leaves() {
    const S = this.place, n = S.n, { top, base, cls } = S, out = [], tint = {}, plant = i => cls[i] === KIND.CROWN || cls[i] === KIND.ROOFCROWN, r = this.rnd, reach = this.small ? 190 : 250;
    for (let i = 0; i < n * n; i++) {
      const hedge = cls[i] === KIND.HEDGE; if (!plant(i) && !(hedge && top[i] > .5)) continue; const [x, y] = this.middle(i), d = this.from(x, y), id = S.tree[i], ahead = S.local(x, y).ahead; if (d > reach || ahead < -6 || (hedge && d > 130)) continue;
      if (hedge) { out.push([x + (r() - .5) * .4, y + (r() - .5) * .4, S.gnd[i], 0, top[i], 1.32, i, id, d, 0]); continue; }
      const b = Math.max(base[i], 0), h = top[i] - b, k = clamp(Math.round(h / 2.4), 1, d < 60 ? 5 : d < 120 ? 3 : 2), side = [i - 1, i + 1, i - n, i + n], inner = i > n && i < n * n - n && side.every(plant);
      for (let j = 0; j < k; j++) { const lo = b + j * h / k, hi = b + (j + 1) * h / k; if (inner && j < k - 1 && j > 0 && side.every(m => top[m] > hi + .8 && base[m] < lo - .8)) continue; out.push([x + (r() - .5) * 1.1, y + (r() - .5) * 1.1, S.gnd[i], lo, hi, 1.3 + r() * .5, i, id, d, (j + 1) / k]); }
    }
    const steps = this.small ? [9, 20, 36] : [12, 30, 75], sort = [[], [], [], []]; out.sort((a, b) => a[8] - b[8]).forEach((p, k) => { const m = steps.findIndex(v => p[8] < v); sort[m < 0 ? 3 : m === 0 && k > 1000 ? 1 : m].push(p); }); const stuff = new T.MeshLambertMaterial({ side: 2, vertexColors: true }), c = new T.Color(), kinds = [0x4f8a45, 0x5f9a4a, 0x3f7a4c, 0x7aa356, 0x56803f], light = new T.Color(0xc3d684);
    sort.forEach((L, m) => { const I = new T.InstancedMesh(this.sprays[m], stuff, Math.max(L.length, 1)), a = I.instanceMatrix.array; I.count = L.length; I.frustumCulled = false; if (!L.length) I.setColorAt(0, c);
      L.forEach((p, k) => { const t = tint[p[7]] ??= [r(), r() * 5 | 0], tall = S.data.trees[p[7] - 1]?.[2], dome = tall ? clamp((top[p[6]] / tall - .5) / .4, 0, 1) : .5; p[9] ? c.set(kinds[t[1]]).lerp(light, t[0] * .25 + p[9] * .12).multiplyScalar((.6 + p[9] * .44 + r() * .14) * (.82 + .24 * dome)) : c.set(0x4e7d43).multiplyScalar(.85 + r() * .3); I.setColorAt(k, c);
        const [x, y, g, z0, z1, R] = p, w = r() * 6.28, hz = Math.max((z1 - z0) / 2 * 1.08, z0 > 0 ? .75 : .3); a.set([Math.cos(w) * R, Math.sin(w) * R, 0, 0, -Math.sin(w) * R, Math.cos(w) * R, 0, 0, 0, 0, hz, 0, x, y, g + (z0 + z1) / 2, 1], 16 * k); }); this.world.add(I); });
    const g = new T.CylinderGeometry(.75, 1, 1, 6); g.rotateX(Math.PI / 2); g.translate(0, 0, .5); const stems = S.data.trees.filter(t => t[5] < .5 && t[4] > 1 && this.from(t[0], t[1]) < 170), U = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: 0x7d6a5a }), Math.max(stems.length, 1)); U.count = stems.length; U.frustumCulled = false;
    stems.forEach(([x, y, t, lo], k) => { const q = clamp(t * .02, .12, .45), z = lo + Math.min(2.5, t * .25); U.instanceMatrix.array.set([q, 0, 0, 0, 0, q, 0, 0, 0, 0, z, 0, x, y, S.ground(x, y), 1], 16 * k); }); this.world.add(U);
  }

  // ---------------------------------------------------------------- moving
  go(o) { const was = { ...this.goal }; Object.assign(this.goal, o); if ('sit' in o && o.sit !== was.sit) this.look = { yaw: 0, pitch: 0 }; this.dirty = true; if (this.calm) { Object.assign(this.now, this.goal); } }
  turn(dx, dy) { const s = this.goal.sit; this.look.yaw = clamp(this.look.yaw - dx * .004, s ? -.5 : -1.25, s ? .5 : 1.25); this.look.pitch = clamp(this.look.pitch + dy * .004, s ? -.35 : -.75, s ? .35 : .6); this.dirty = true; }
  frame(dt) {
    const N = this.now, G = this.goal; for (const [k, v] of [['floor', 1.1 + Math.abs(G.floor - N.floor) * 1.5], ['sit', 1.5], ['sill', 1.6]]) { const d = G[k] - N[k]; if (d) { N[k] = Math.abs(d) < v * dt ? G[k] : N[k] + Math.sign(d) * v * dt; this.dirty = true; } }
    if (!this.dirty) return void (this.drew = false); this.dirty = false; const P = this.place, z0 = P.z + ROOM.floor * (N.floor - 1), s = ease(N.sit), back = .34 + (ROOM.back - .34) * s, eye = ROOM.stand + (ROOM.sit - ROOM.stand) * s, wide = this.cam.aspect;
    this.cell.position.z = z0; this.sill(N.sill); const x = P.x - P.nx * back, y = P.y - P.ny * back, yaw = Math.atan2(P.ny, P.nx) + this.look.yaw, down = (1 - s) * -(.12 + Math.min(.42, .05 * (N.floor - 1))), pitch = down + this.look.pitch + s * (wide < .9 ? .02 : .03); this.cam.position.set(x, y, z0 + eye); this.cam.lookAt(x + Math.cos(yaw) * Math.cos(pitch), y + Math.sin(yaw) * Math.cos(pitch), z0 + eye + Math.sin(pitch));
    const fov = (wide < .9 ? 66 : wide < 1.25 ? 58 : 52) + (1 - s) * 8; if (Math.abs(fov - this.cam.fov) > .01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } this.sky.position.copy(this.cam.position); const cut = k => { this.cam.near = k; this.cam.updateProjectionMatrix(); }; this.gl.autoClear = false; this.gl.clear(); cut(Math.max(.1, (back + .7) * Math.cos(this.look.yaw) * Math.cos(pitch))); this.gl.render(this.scene, this.cam); this.gl.clearDepth(); cut(.05); this.gl.render(this.inside, this.cam); this.after?.(); if (this.drew) this.pace(dt); this.drew = true;
  }
  sillOnScreen() { const P = this.place, v = new T.Vector3(P.x - P.nx * .42, P.y - P.ny * .42, P.z + ROOM.floor * (this.now.floor - 1) + this.now.sill).project(this.cam); return [(v.x + 1) / 2, (1 - v.y) / 2]; }
  pace(took) { this.took.push(took); const n = this.took.length, very = n >= 6 && Math.min(...this.took) > .095; if (n < 40 && !very) return; const m = this.took.sort((a, b) => a - b)[n >> 1], now = this.gl.getPixelRatio(); this.took = []; if (m > .045 && now > .5) this.gl.setPixelRatio(Math.max(.5, now * (very ? .6 : .75))); }
}
