// Draws one street at dusk: buildings, leaves, windows, and the lines between the windows and you.
import * as T from './three.js';
import { KIND, KEEP } from './sight.js';

const DUSK = { mist: 0x4f7390, low: 0xf7b684, high: 0x1c3f60, sky: 0xa8ccf0, soil: 0x22374c, sun: 0xffb27c, air: 1.02, warm: 1.8 };
const NIGHT = { mist: 0x142a3f, low: 0x2f4b66, high: 0x071422, sky: 0x86abd0, soil: 0x0f1f2e, sun: 0xa9c4e0, air: .5, warm: .2 };
const LIT = new T.Color(0xffd27a), HID = new T.Color(0x7fdca4), DARK = new T.Color(0x2b4156), BLACK = new T.Color(0);
const luck = s => () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((s ^ s >>> 14) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function dot(size = 64) {                              // a soft round spot of light
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  r.addColorStop(0, '#fff'); r.addColorStop(.22, 'rgba(255,255,255,.75)'); r.addColorStop(.5, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, size, size); return new T.CanvasTexture(c);
}

function pin(size = 64) {                              // a marker for plants picked by hand
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.beginPath(); g.arc(size / 2, size / 2, size * .4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = size * .1; g.strokeStyle = '#13293d'; g.stroke(); g.beginPath(); g.arc(size / 2, size / 2, size * .2, 0, 7); g.fillStyle = '#e9a92f'; g.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

function spray(count, size, seed) {                    // a bunch of leaves: small diamonds around a ball
  const r = luck(seed), p = [], n = [], c = [], u = new T.Vector3(), v = new T.Vector3(), o = new T.Vector3(), d = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const h = 1 - 2 * (i + .5) / count, a = i * 2.39996 + r() * .5, q = Math.sqrt(1 - h * h); o.set(Math.cos(a) * q, Math.sin(a) * q, h);
    d.copy(o).add(u.set(r() - .5, r() - .5, r() - .5).multiplyScalar(1.25)).normalize(); u.set(r() - .5, r() - .5, r() - .5).cross(d).normalize(); v.crossVectors(d, u);
    const R = .62 + r() * .42, s = size * (.75 + r() * .5), k = .8 + r() * .35, at = (x, y) => p.push(o.x * R + u.x * x * s + v.x * y * s, o.y * R + u.y * x * s + v.y * y * s, o.z * R + u.z * x * s + v.z * y * s);
    at(-1, 0); at(0, -.55); at(1, 0); at(-1, 0); at(1, 0); at(0, .55); for (let j = 0; j < 6; j++) { n.push(o.x, o.y, o.z * .8 + .25); c.push(k, k, k * .96); }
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
  mesh() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: 2 })); }
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.small = canvas.clientWidth < 700;
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.gl.outputColorSpace = T.SRGBColorSpace;
    this.scene = new T.Scene(); this.scene.fog = new T.Fog(DUSK.mist, 150, 330); this.cam = new T.PerspectiveCamera(32, 1, .3, 900); this.cam.up.set(0, 0, 1);
    this.air = new T.HemisphereLight(); this.air.position.set(0, 0, 1); this.sun = new T.DirectionalLight(); this.sun.position.set(-.8, -.38, .5); this.scene.add(this.air, this.sun);
    this.sky = new T.Mesh(new T.SphereGeometry(600, 24, 24), new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false, depthWrite: false })); this.sky.geometry.rotateX(Math.PI / 2); this.scene.add(this.sky);
    this.spot = dot(); this.near = spray(this.small ? 30 : 46, .36, 5); this.far = spray(this.small ? 12 : 16, .66, 9); this.fine = spray(170, .155, 3); this.world = null; this.view = 'above'; this.yaw = 0; this.look = { yaw: 0, pitch: 4 }; this.me = { x: 0, y: 0, z: 0, yaw: 0 }; this.eye = -1; this.lamp = false; this.zoom = 1; this.liftNow = 0;
    this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; this.person(); this.night(false); this.dirty = true; this.last = 0; this.took = [];
    this.lines = new T.LineSegments2(new T.LineSegmentsGeometry(), new T.LineMaterial({ vertexColors: true, linewidth: this.small ? 1.2 : 1.7, transparent: true, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, fog: false })); this.lines.frustumCulled = false; this.lines.renderOrder = 5; this.scene.add(this.lines);
    this.marks = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ size: 4, map: this.spot, vertexColors: true, transparent: true, depthTest: false, depthWrite: false, fog: false })); this.marks.frustumCulled = false; this.marks.renderOrder = 6; this.marks.visible = false; this.scene.add(this.marks);
    this.pins = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ size: 25, sizeAttenuation: false, map: pin(), transparent: true, depthTest: false, depthWrite: false, fog: false })); this.pins.frustumCulled = false; this.pins.renderOrder = 9; this.pins.visible = false; this.scene.add(this.pins);
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
    this.running = true; new IntersectionObserver(e => { this.running = e[0].isIntersecting; if (this.running) this.dirty = true; }).observe(canvas);
    const loop = t => { requestAnimationFrame(loop); if (this.running) this.frame(t); }; requestAnimationFrame(loop);
  }

  size() {
    const { clientWidth: w, clientHeight: h } = this.canvas; if (!w || !h) return;
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, w < 700 ? 2 : 1.75)); this.gl.setSize(w, h, false); this.lines.material.resolution.set(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true;
  }

  person() {
    const g = this.you = new T.Group(), m = new T.MeshBasicMaterial({ color: 0xffffff, fog: false }), body = new T.Mesh(new T.CapsuleGeometry(.27, .85, 4, 10), m), head = new T.Mesh(new T.SphereGeometry(.17, 12, 10), m); body.rotation.x = Math.PI / 2; this.figure = [body, head];
    const flat = (geo, o, z, order) => { const q = new T.Mesh(geo, new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, ...o })); q.position.z = z; q.renderOrder = order; g.add(q); return q; };
    this.pool = flat(new T.PlaneGeometry(1, 1), { map: this.spot, color: 0xffd9a0, blending: T.AdditiveBlending }, .12, 2); this.ring = flat(new T.RingGeometry(1.55, 1.9, 40), { color: 0xffffff }, .15, 7);
    const post = this.post = new T.Group(), steel = new T.MeshBasicMaterial({ color: 0xdfe8ee, fog: false }), rod = (r, l, x, z, turn) => { const q = new T.Mesh(new T.CylinderGeometry(r, r, l, 8), steel); q.position.set(x, 0, z); q.rotation[turn ? 'z' : 'x'] = Math.PI / 2; post.add(q); };
    rod(.11, 8, 0, 4, false); rod(.07, 1.8, .9, 7.95, true); const bulb = new T.Mesh(new T.BoxGeometry(.9, .36, .16), new T.MeshBasicMaterial({ color: 0xfff0c8, fog: false })); bulb.position.set(1.9, 0, 7.9); post.add(bulb); const halo = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([1.9, 0, 7.9], 3)), new T.PointsMaterial({ map: this.spot, color: 0xffe2a6, size: 9, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); post.add(halo);
    post.position.x = -1.9; body.renderOrder = head.renderOrder = 8; post.visible = false; g.add(body, head, post); this.scene.add(g);
  }

  night(on) {
    const P = this.mood = on ? NIGHT : DUSK; this.dark = this.lamp = on; this.air.color.set(P.sky); this.air.groundColor.set(P.soil); this.air.intensity = P.air * Math.PI / 2; this.sun.color.set(P.sun); this.sun.intensity = P.warm * 1.6; this.scene.fog.color.set(P.mist); this.scene.background = new T.Color(P.mist);
    const p = this.sky.geometry.attributes.position, c = new Float32Array(p.count * 3), lo = new T.Color(P.low), mi = new T.Color(P.mist), hi = new T.Color(P.high), q = new T.Color();
    for (let i = 0; i < p.count; i++) { const h = p.getZ(i) / 600; q.copy(lo).lerp(mi, clamp(h / .3, 0, 1)).lerp(hi, clamp((h - .15) / .6, 0, 1)); if (h < 0) q.copy(lo).lerp(mi, clamp(-h / .1, 0, 1)); q.toArray(c, 3 * i); }
    this.sky.geometry.setAttribute('color', new T.BufferAttribute(c, 3)); this.fresh = this.lighting = this.dirty = true;
  }

  // ---------------------------------------------------------------- the place
  setStreet(S) {
    if (this.world) { this.scene.remove(this.world); this.world.traverse(o => { if (o.geometry && o.geometry !== this.near && o.geometry !== this.far && o.geometry !== this.fine) o.geometry.dispose(); if (o.material) { if (o.material.map && o.material.map !== this.spot) o.material.map.dispose(); o.material.dispose(); } o.dispose?.(); }); }
    this.S = S; this.world = new T.Group(); this.scene.add(this.world); this.rnd = luck(7 + S.n);
    const P = S.data.path.flat(); this.reach = (x, y) => { let d = 1e9; for (let k = 0; k < P.length; k += 4) d = Math.min(d, Math.hypot(P[k][0] - x, P[k][1] - y)); return d; };
    this.ground(); this.solids(); this.leaves(); this.glass(); this.liftNow = S.lift; this.grow(); this.at = null; this.dirty = true;
  }

  height(x, y) { const S = this.S, c = clamp(Math.floor((x + S.half) / 2), 0, S.n - 1), r = clamp(Math.floor((S.half - y) / 2), 0, S.n - 1); return S.gnd[r * S.n + c]; }
  middle(i) { const S = this.S; return [-S.half + (i % S.n + .5) * 2, S.half - ((i / S.n | 0) + .5) * 2]; }

  ground() {
    const S = this.S, n = S.n, H = S.half, big = this.small ? 1024 : 2048, k = big / (2 * H), { cls, top } = S.now0;
    const cells = document.createElement('canvas'); cells.width = cells.height = n; const cg = cells.getContext('2d'), im = cg.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const q = cls[i], v = this.rnd() * 7 - 3.5, c = q === KIND.LAWN || q === KIND.HEDGE ? [98, 142, 94] : q === KIND.CROWN ? [92, 116, 100] : q === KIND.WATER ? [70, 116, 156] : [128, 141, 151]; im.data.set([c[0] + v, c[1] + v, c[2] + v, 255], 4 * i); }
    cg.putImageData(im, 0, 0);
    const c = document.createElement('canvas'); c.width = c.height = big; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cells, 0, 0, big, big); g.setTransform(k, 0, 0, -k, big / 2, big / 2); g.lineJoin = g.lineCap = 'round';
    const trace = (p, q, dx = 0, dy = 0) => { q.beginPath(); for (let i = 0; i < p.length; i += 2) q[i ? 'lineTo' : 'moveTo'](p[i] + dx, p[i + 1] + dy); }, road = (w, col) => { for (const r of S.data.roads) { trace(r.p, g); g.lineWidth = w(r); g.strokeStyle = col; g.stroke(); } };
    road(r => r.local ? 17.5 : 23, 'rgba(171,183,190,.95)'); road(r => r.local ? 11 : 16, '#4f5d6c');
    const sh = document.createElement('canvas'), m = sh.width = sh.height = big / 4, s = sh.getContext('2d'); s.setTransform(k / 4, 0, 0, -k / 4, m / 2, m / 2); s.fillStyle = '#000';          // long evening shadows
    for (const h of S.data.houses) for (let t = 0; t <= 1; t += .2) { trace(h.p, s, t * Math.min(h.h, 14), t * Math.min(h.h, 14) * .47); s.fill(); }
    for (let i = 0; i < n * n; i++) if (cls[i] === KIND.CROWN || cls[i] === KIND.HEDGE) { const [x, y] = this.middle(i), t = Math.min(top[i], 16) * .6; s.fillRect(x - 1 + t, y - 1 + t * .47, 2.1, 2.1); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .36; g.drawImage(sh, 0, 0, big, big); g.globalAlpha = 1;
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const w = Math.ceil(n / 2) + 1, pos = new Float32Array(w * w * 3), uv = new Float32Array(w * w * 2), idx = [];
    for (let r = 0; r < w; r++) for (let q = 0; q < w; q++) { const x = Math.min(-H + q * 4, H), y = Math.max(H - r * 4, -H), i = r * w + q; pos.set([x, y, this.height(x, y) - .05], 3 * i); uv.set([(x + H) / (2 * H), (y + H) / (2 * H)], 2 * i); if (r < w - 1 && q < w - 1) idx.push(i, i + w, i + 1, i + 1, i + w, i + w + 1); }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(pos, 3)); G.setAttribute('uv', new T.BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals(); this.world.add(new T.Mesh(G, new T.MeshLambertMaterial({ map: tex })));
  }

  solids() {
    const M = new Solid(), S = this.S, r = this.rnd, C = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t);
    for (const h of S.data.houses) {
      const P = Solid.ring(h.p), hi = h.g + Math.max(h.h, 2.4), roof = C(0x8d9ca8, r() < .35 ? 0xa67b69 : 0x57687a, r()); M.prism(P, h.g - 1.5, hi, C(0xb3c0c8, 0xe2cfb5, r()), null);
      if (T.ShapeUtils.area(P) < 420 && h.f > 0 && h.f < 3 && P.length < 13) M.hip(P, hi, 1.4, roof); else M.lid(P.map(p => [p.x, p.y, hi]), P, roof);
    }
    const wood = new T.Color(0x7f8d98), top = new T.Color(0x8c99a3), fence = new T.Color(0x857a70), rail = new T.Color(0x9a8e82); for (const b of S.data.blocks) { const P = Solid.ring(b.p), [x, y] = [P[0].x, P[0].y]; if (this.reach(x, y) > 110) continue; const g = this.height(x, y); M.prism(P, g - .3, g + b.h, b.thin ? fence : wood, b.thin ? rail : top); }
    for (const [x, y, a, h] of S.data.cars) { const g = this.height(x, y), c = C([0xd9e0e4, 0x9aa9b5, 0x55646f, 0x7d4f4a, 0x4f6f8a][r() * 5 | 0], 0x90a0ac, r() * .4), ca = Math.cos(a), sa = Math.sin(a), box = (l, w, z0, z1, k, q) => M.prism([[l, w], [-l, w], [-l, -w], [l, -w]].map(([u, v]) => new T.Vector2(x + (u + k) * ca - v * sa, y + (u + k) * sa + v * ca)), g + z0, g + z1, q, q); box(2.2, .9, .3, h * .56, 0, c); box(1.15, .78, h * .56, h * .95, -.15, new T.Color(0x3b4d5c)); }
    this.world.add(M.mesh());
  }

  leaves() {
    const S = this.S, n = S.n, { top, base, cls } = S.now0, out = [], tint = {}, plant = i => cls[i] === KIND.CROWN || cls[i] === KIND.ROOFCROWN, r = this.rnd;
    for (let i = 0; i < n * n; i++) {
      const q = cls[i], hedge = q === KIND.HEDGE; if (!plant(i) && !(hedge && top[i] > .5)) continue;
      const [x, y] = this.middle(i), d = this.reach(x, y), id = S.tree[i]; if (d > 125) continue;
      if (hedge) { out.push([x + (r() - .5) * .4, y + (r() - .5) * .4, S.gnd[i], 0, top[i], 1.32, i, id, d, 0]); continue; }
      const b = Math.max(base[i], 0), h = top[i] - b, k = clamp(Math.round(h / 2.4), 1, d < 60 ? 4 : 2), side = [i - 1, i + 1, i - n, i + n], inner = i > n && i < n * n - n && side.every(plant);
      for (let j = 0; j < k; j++) {
        const lo = b + j * h / k, hi = b + (j + 1) * h / k; if (inner && j < k - 1 && j > 0 && side.every(m => top[m] > hi + .8 && base[m] < lo - .8)) continue;      // nobody can see it
        out.push([x + (r() - .5) * 1.1, y + (r() - .5) * 1.1, S.gnd[i], lo, hi, 1.4 + r() * .7, i, id, d, (j + 1) / k]);
      }
    }
    const close = this.small ? 18 : 44; out.sort((a, b) => (a[8] > close) - (b[8] > close)); this.leaf = out; this.turn = out.map(() => r() * 6.28); const s = out.findIndex(p => p[8] > close), at = this.split = s < 0 ? out.length : s;
    const stuff = new T.MeshLambertMaterial({ side: 2, vertexColors: true }), c = new T.Color(), light = new T.Color(0xb6cf7c); this.puffs = [new T.InstancedMesh(this.near, stuff, Math.max(at, 1)), new T.InstancedMesh(this.far, stuff, Math.max(out.length - at, 1))];
    out.forEach((p, k) => { const t = tint[p[7]] ??= r(), tall = S.data.trees[p[7] - 1]?.[2], dome = tall ? clamp((top[p[6]] / tall - .5) / .4, 0, 1) : .5; p[9] ? c.set(0x4f8a5c).lerp(light, t * .62 + p[9] * .2).multiplyScalar((.62 + p[9] * .42 + r() * .14) * (.8 + .26 * dome)) : c.set(0x44784f).multiplyScalar(.9 + r() * .3); this.puffs[+(k >= at)].setColorAt(k < at ? k : k - at, c); });
    this.puffs[0].count = at; this.puffs[1].count = out.length - at; for (const m of this.puffs) { if (!m.instanceColor) m.setColorAt(0, c); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.world.add(m); m.tints = m.instanceColor?.array.slice(); }
    const F = this.closest = new T.InstancedMesh(this.fine, stuff, 1100); F.count = 0; F.frustumCulled = false; F.instanceMatrix.setUsage(T.DynamicDrawUsage); F.setColorAt(0, c); this.world.add(F);
    const g = new T.CylinderGeometry(.75, 1, 1, 6); g.rotateX(Math.PI / 2); g.translate(0, 0, .5); this.stems = S.data.trees.map((t, k) => [...t, k + 1]).filter(t => t[5] < .5 && t[4] > 1); this.trunks = new T.InstancedMesh(g, new T.MeshLambertMaterial({ color: 0x8a7a6c }), Math.max(this.stems.length, 1)); this.trunks.count = this.stems.length; this.trunks.frustumCulled = false; this.world.add(this.trunks);
  }

  grow() {                                            // gives every bunch of leaves its size for the plants of now
    const S = this.S, E = S.edits, L = this.liftNow, A = this.puffs.map(m => m.instanceMatrix.array), { top, cls } = S.now0;
    this.leaf.forEach(([x, y, g, lo, hi, r, i, id, , j], k) => {
      const h = Math.max(S.zone[i] && cls[i] !== KIND.ROOFCROWN ? L : 0, id && E.has(id) ? S.raised(id) : 0); let s = 1, z0 = lo, z1 = hi;
      if (h > KEEP || (h && !j)) { if (top[i] <= h) { if (j && lo > Math.max(S.now0.base[i], 0) + .1) s = 0; else { z0 = 0; z1 = Math.min(KEEP, top[i]); r = Math.min(r, 1.3); } } else if (hi <= h) s = 0; else z0 = Math.max(lo, h); }
      const c = Math.cos(this.turn[k]) * r * (s ? 1 : 0), q = Math.sin(this.turn[k]) * r * (s ? 1 : 0), hz = s ? Math.max((z1 - z0) / 2 * 1.2, z0 > 0 ? .75 : .3) : 0, far = k >= this.split, a = A[+far], o = 16 * (far ? k - this.split : k);
      a[o] = c; a[o + 1] = q; a[o + 2] = a[o + 3] = 0; a[o + 4] = -q; a[o + 5] = c; a[o + 6] = a[o + 7] = a[o + 8] = a[o + 9] = 0; a[o + 10] = hz; a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = g + (z0 + z1) / 2; a[o + 15] = 1;
    });
    const b = this.trunks.instanceMatrix.array;
    this.stems.forEach(([x, y, t, lo, , , id], k) => { const c = clamp(Math.floor((S.half - y) / 2), 0, S.n - 1) * S.n + clamp(Math.floor((x + S.half) / 2), 0, S.n - 1), h = Math.max(S.zone[c] ? L : 0, E.has(id) ? S.raised(id) : 0), z = h > KEEP && t <= h ? 0 : Math.max(lo, h) + Math.min(1.5, t * .2), r = clamp(t * .02, .12, .42); b.set([r, 0, 0, 0, 0, r, 0, 0, 0, 0, z, 0, x, y, S.gnd[c], 1], 16 * k); });
    this.closeUp(); for (const m of [...this.puffs, this.trunks]) m.instanceMatrix.needsUpdate = true; this.dirty = true;
  }

  closeUp() {                                         // the leaves next to your eyes are drawn finer
    const F = this.closest; F.count = 0; if (this.view === 'above') return; const o = this.aim().p, L = []; this.fineAt = o;
    this.leaf.forEach((p, k) => { const d = (p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2; if (d < 290) L.push([d, k]); }); L.sort((a, b) => a[0] - b[0]).splice(1100);
    L.forEach(([, k], i) => { const far = k >= this.split, m = this.puffs[+far], q = far ? k - this.split : k, a = m.instanceMatrix.array; F.instanceMatrix.array.set(a.subarray(16 * q, 16 * q + 16), 16 * i); F.instanceColor.array.set(m.instanceColor.array.subarray(3 * q, 3 * q + 3), 3 * i); a[16 * q] = a[16 * q + 1] = a[16 * q + 4] = a[16 * q + 5] = a[16 * q + 10] = 0; });
    F.count = L.length; F.instanceMatrix.needsUpdate = F.instanceColor.needsUpdate = true;
  }

  glass() {
    const { win } = this.S, M = this.panes = new T.InstancedMesh(new T.PlaneGeometry(1.45, 1.5), new T.MeshBasicMaterial({ side: 2 }), Math.max(win.n, 1)), a = M.instanceMatrix.array, p = new Float32Array(win.n * 3);
    for (let i = 0; i < win.n; i++) { const nx = win.nx[i], ny = win.ny[i], x = win.x[i] - .43 * nx, y = win.y[i] - .43 * ny; a.set([-ny, nx, 0, 0, 0, 0, 1, 0, nx, ny, 0, 0, x, y, win.z[i], 1], 16 * i); p.set([x + .3 * nx, y + .3 * ny, win.z[i]], 3 * i); M.setColorAt(i, DARK); }
    if (!win.n) M.setColorAt(0, DARK); M.count = win.n; M.frustumCulled = false; this.world.add(M); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(win.n * 3), 3));
    this.glow = new T.Points(g, new T.PointsMaterial({ size: 7, map: this.spot, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false })); this.glow.frustumCulled = false; this.glow.renderOrder = 4; this.world.add(this.glow);
    this.light = new Float32Array(win.n); this.state = new Uint8Array(win.n); this.goal = this.state; this.fresh = this.lighting = true;
  }

  // ---------------------------------------------------------------- what changes
  setStates(states) { this.goal = states.slice(); this.lighting = this.dirty = true; this.rays(); }
  rays() {                                            // from every window that sees you
    const w = this.S.win, p = [], c = [], h = this.me.z + (this.lamp ? .4 : 1.5); if (this.view === 'above') for (let i = 0; i < w.n; i++) if (this.goal[i] === (this.hidden ? 1 : 2)) { p.push(w.x[i], w.y[i], w.z[i], this.me.x, this.me.y, h); c.push(...(this.hidden ? [.26, .62, .42, .14, .34, .23] : [.6, .43, .18, .27, .18, .08])); }
    this.lines.geometry.dispose(); this.lines.geometry = new T.LineSegmentsGeometry(); this.none = !p.length; if (p.length) { this.lines.geometry.setPositions(p); this.lines.geometry.setColors(c); } this.dirty = true;
  }
  setMe(x, y, z, yaw) { this.me = { x, y, z, yaw }; this.dirty = true; }
  setLift(anim = true) { if (!anim || this.calm) { this.liftNow = this.S.lift; this.grow(); } else this.lifting = true; this.dirty = true; }
  choose(ids) {                                       // colors the plants picked by hand
    const S = this.S, set = new Set(ids), c = new T.Color(0xe9f7a0).multiplyScalar(1.5), P = [...set].flatMap(id => { const n = S.data.trees.length, q = id <= n ? S.data.trees[id - 1] : S.data.hedges[id - n - 1]; return [q[0], q[1], this.height(q[0], q[1]) + (id <= n ? q[2] + 1 : 1.6)]; }); this.picked = set.size; this.pins.geometry.dispose(); this.pins.geometry = new T.BufferGeometry(); this.pins.geometry.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    for (const m of this.puffs) { m.instanceColor.array.set(m.tints); m.instanceColor.needsUpdate = true; }
    if (set.size) this.leaf.forEach((p, k) => { if (set.has(p[7])) { const far = k >= this.split; c.toArray(this.puffs[+far].instanceColor.array, 3 * (far ? k - this.split : k)); } }); this.dirty = true;
  }
  setMarks(list) {                                    // steps along the walk: x, y, z and a value from 0 to 1
    const g = this.marks.geometry, lo = new T.Color(0x35536e), c = new T.Color(); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(m => [m[0], m[1], m[2] + .4]), 3)); g.setAttribute('color', new T.Float32BufferAttribute(list.flatMap(m => c.copy(lo).lerp(LIT, m[3]).toArray()), 3)); this.marks.visible = !!list.length; this.dirty = true;
  }
  setView(v, w = -1) { this.view = v; this.eye = w; const a = this.S?.win; if (v === 'window') { const n = Math.atan2(a.ny[w], a.nx[w]), t = Math.atan2(this.me.y - a.y[w], this.me.x - a.x[w]), d = Math.atan2(Math.sin(t - n), Math.cos(t - n)), l = Math.hypot(this.me.x - a.x[w], this.me.y - a.y[w]); this.look = { yaw: n + clamp(d, -.75, .75), pitch: clamp(Math.atan2(this.me.z + 1.5 - a.z[w], l) * 57.3 * .6, -28, 4) }; } else this.look = { yaw: this.me.yaw, pitch: 5 }; this.rays(); this.grow(); this.at = null; this.dirty = true; }
  drag(dx, dy) { if (this.view === 'above') this.yaw += dx * .006; else { this.look.yaw += dx * .0045; this.look.pitch = clamp(this.look.pitch + dy * .22, -50, 60); } this.dirty = true; }

  // ---------------------------------------------------------------- camera and frames
  aim() {
    const { me } = this, wide = this.cam.aspect, rad = Math.PI / 180;
    if (this.view === 'above') { const p = 47 * rad, d = (wide > 1.1 ? 150 : 150 * Math.min(1.35, 1.05 / wide)) * this.zoom, y = this.yaw, c = [me.x, me.y, me.z], down = wide > 1.1 ? -7 : 0; return { p: [c[0] - Math.cos(y) * Math.cos(p) * d, c[1] - Math.sin(y) * Math.cos(p) * d, c[2] + Math.sin(p) * d + down], t: [c[0], c[1], c[2] + down], fov: 32, near: d * .97, far: d * 2.15 }; }
    const a = this.S.win, w = this.eye, l = this.look, cp = Math.cos(l.pitch * rad), o = this.view === 'eyes' ? [me.x, me.y, me.z + 1.55] : [a.x[w] + a.nx[w] * .15, a.y[w] + a.ny[w] * .15, a.z[w]];
    return { p: o, t: [o[0] + Math.cos(l.yaw) * cp * 20, o[1] + Math.sin(l.yaw) * cp * 20, o[2] + Math.sin(l.pitch * rad) * 20], fov: wide > 1.1 ? 62 : 80, near: 45, far: 230 };
  }

  frame(t) {
    const took = (t - this.last) / 1000 || .016, dt = Math.min(.15, took); this.last = t; if (!this.S) return;
    if (this.lifting) { const d = this.S.lift - this.liftNow, s = dt * 10; this.liftNow = Math.abs(d) < s ? this.S.lift : this.liftNow + Math.sign(d) * s; if (this.liftNow === this.S.lift) this.lifting = false; this.grow(); }
    if (this.lighting) this.lamps(this.calm ? 1 : dt * 7);
    const g = this.aim(); if (this.view === 'above' ? this.closest.count : Math.hypot(g.p[0] - this.fineAt[0], g.p[1] - this.fineAt[1]) > 2.5) this.grow(); const c = this.at ??= structuredClone(g), k = this.calm ? 1 : 1 - Math.exp(-dt * 5.5); let far = 0;
    for (const q of ['p', 't']) for (let i = 0; i < 3; i++) { const d = g[q][i] - c[q][i]; far = Math.max(far, Math.abs(d)); c[q][i] += d * k; } for (const q of ['fov', 'near', 'far']) { far = Math.max(far, Math.abs(g[q] - c[q]) / 5); c[q] += (g[q] - c[q]) * k; }
    if (far > .01) this.dirty = true; if (!this.dirty) return void (this.drew = false); this.dirty = far > .01 || !!this.lifting || !!this.lighting;
    this.cam.position.set(...c.p); this.cam.lookAt(...c.t); if (Math.abs(this.cam.fov - c.fov) > .01) { this.cam.fov = c.fov; this.cam.updateProjectionMatrix(); } this.scene.fog.near = c.near; this.scene.fog.far = c.far; this.sky.position.copy(this.cam.position);
    const up = this.view === 'above', s = up ? 2.1 : 1, lamp = this.lamp; this.you.position.set(this.me.x, this.me.y, this.me.z); this.you.rotation.z = lamp ? this.me.yaw : 0; this.figure.forEach((f, i) => { f.scale.setScalar(s); f.position.z = (i ? 1.55 : .72) * s; f.visible = this.view !== 'eyes' && !lamp; f.material.depthTest = !up; }); this.ring.visible = up && !lamp; this.post.visible = lamp; this.pool.visible = this.view !== 'eyes' || lamp; this.pool.scale.setScalar(lamp ? 27 : 14); this.pool.material.opacity = lamp ? .85 : .32; this.pool.material.depthTest = !up;
    this.glow.material.depthTest = !up; this.glow.material.size = up ? 7 : 4.2; this.lines.visible = up && !this.none; this.pins.visible = !!this.picked && up; this.gl.render(this.scene, this.cam); if (this.drew) this.pace(took); this.drew = true;
  }

  pace(took) {                                        // fewer pixels on slow machines, sooner if every frame is very slow
    if (this.fixed) return; this.took.push(took); const n = this.took.length, very = n >= 5 && Math.min(...this.took) > .11; if (n < 30 && !very) return;
    const m = this.took.sort((a, b) => a - b)[n >> 1], now = this.gl.getPixelRatio(); this.took = [];
    if (m > .045 && now > .5) this.gl.setPixelRatio(Math.max(.5, now * (very ? .6 : .75)));
  }

  lamps(step) {
    const { light, state, goal, panes, glow } = this, pc = panes.instanceColor.array, gc = glow.geometry.attributes.color.array, c = new T.Color(); let busy = false;
    for (let i = 0; i < light.length; i++) {
      if (state[i] !== goal[i]) { light[i] -= step * 1.6; if (light[i] <= 0 || !state[i]) { state[i] = goal[i]; light[i] = 0; } busy = true; } else if (state[i] && light[i] < 1) { light[i] = Math.min(1, light[i] + step); busy = true; } else if (!this.fresh) continue;
      const to = state[i] === 2 ? LIT : state[i] === 1 ? HID : DARK, l = light[i]; c.copy(DARK).multiplyScalar(this.dark ? .45 : 1).lerp(to, state[i] ? l : 0).toArray(pc, 3 * i); c.copy(BLACK).lerp(to, state[i] ? l * (state[i] === 2 ? .95 : .34) : 0).toArray(gc, 3 * i);
    }
    this.fresh = false; panes.instanceColor.needsUpdate = glow.geometry.attributes.color.needsUpdate = true; this.lighting = busy; this.dirty = true;
  }

  pick(px, py) {                                      // what lies under a point of the canvas: a window, a plant, or a spot on the ground
    const r = this.canvas.getBoundingClientRect(), v = new T.Vector3(), S = this.S, w = S.win, o = this.cam.position; let best = -1, near = 15, hit = null;
    v.set((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2, .5).unproject(this.cam).sub(o).normalize(); const d = v.clone();
    for (let t = 1; t < 500 && !hit; t += .5) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, c = Math.floor((x + S.half) / 2), q = Math.floor((S.half - y) / 2); if (c < 0 || q < 0 || c >= S.n || q >= S.n) { if (z < 0) break; continue; } const i = q * S.n + c, h = z - S.gnd[i]; if (h <= Math.max(S.now0.top[i], 0) && (h >= S.now.base[i] || h <= 0)) hit = { t, x, y, i, h }; }
    for (const i of S.near) { v.set(w.x[i], w.y[i], w.z[i]); const far = v.distanceTo(o), ahead = (o.x - v.x) * w.nx[i] + (o.y - v.y) * w.ny[i] > 0; v.project(this.cam); if (v.z > 1) continue; const e = Math.hypot((v.x + 1) / 2 * r.width + r.left - px, (1 - v.y) / 2 * r.height + r.top - py) - (this.goal[i] ? 5 : 0); if (e < near && i !== this.eye && (this.goal[i] || (ahead && (!hit || hit.t > far - 3)))) { near = e; best = i; } }
    return { window: best, plant: hit && hit.h > .3 ? S.tree[hit.i] : 0, ground: hit && [hit.x, hit.y] };
  }
}
