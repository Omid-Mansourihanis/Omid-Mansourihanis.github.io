/* The map: Chicago in a parallel (axonometric) view, drawn with plain WebGL 2.
   Every block carries the color of its level. Buildings stand up only inside the line.
   Units are feet in Illinois State Plane East, as in core.js. */
(function (root) {
'use strict';
const C = root.Core, clamp = (v, a, b) => v < a ? a : v > b ? b : v, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const SHADOW = [.52, .44]; // how far a shadow reaches east and north for each foot of height

/* ---------- shaders ---------- */
const PROJ = `
uniform vec2 uC, uD; uniform vec4 uR; uniform vec3 uS;
vec4 proj(vec3 p){ vec2 q = p.xy-uC; float a = dot(q,uR.xy), b = dot(q,uR.zw); return vec4(a*uS.x, b*uS.y+p.z*uS.z, b*uD.x-p.z*uD.y, 1.); }`;
// one texel per block: level now, level before, inside now, inside before
const TONE = `
uniform sampler2D uB; uniform vec3 uPal[8], uPaper; uniform float uT, uDim;
vec4 info(float b){ int i = int(b+.5); return texelFetch(uB, ivec2(i&255, i>>8), 0)*255.; }
vec3 hue(vec4 s){ return mix(uPal[int(s.g+.5)], uPal[int(s.r+.5)], uT); }
float on(vec4 s){ return mix(s.a, s.b, uT)/255.; }`;
const FRAG = `flat in vec4 vC; out vec4 o; void main(){ o = vC; }`;
const SHADERS = {
  plate: [PROJ + TONE + `layout(location=0) in vec2 aP; layout(location=1) in float aB; flat out vec4 vC;
void main(){ vec4 s = info(aB); vec3 c = hue(s); vC = vec4(s.r > 6.5 ? c : mix(mix(uPaper,c,uDim),c,on(s)),1.); gl_Position = proj(vec3(aP,0.)); }`, FRAG],
  flat: [PROJ + `layout(location=0) in vec2 aP; uniform vec4 uInk; flat out vec4 vC; void main(){ vC = uInk; gl_Position = proj(vec3(aP,0.)); }`, FRAG],
  line: [PROJ + `layout(location=0) in vec4 aS; layout(location=1) in vec2 aW; uniform vec4 uInk; uniform vec3 uWide; flat out vec4 vC; // uWide: scale of the width, narrowest half width in feet, class limit
void main(){ vec2 d = aS.zw-aS.xy; float l = max(length(d),.001); d /= l; vec2 n = vec2(-d.y,d.x); float h = max(aW.x*.5*uWide.x, uWide.y); int i = gl_VertexID; vec2 p = (i < 2 ? aS.xy-d*h : aS.zw+d*h) + n*h*((i&1)==0 ? 1. : -1.);
  vC = uInk; gl_Position = aW.y > uWide.z ? vec4(2.,2.,2.,1.) : proj(vec3(p,0.)); }`, FRAG],
  build: [PROJ + TONE + `layout(location=0) in vec2 aP; layout(location=1) in vec2 aZ; layout(location=2) in vec4 aN; uniform vec2 uO; uniform float uG; flat out vec4 vC;
void main(){ vec4 s = info(aZ.y); if (s.b < 128.) { gl_Position = vec4(2.,2.,2.,1.); vC = vec4(0.); return; }
  vec3 c = hue(s), w = vec3(1.); float lit = max(dot(aN.xy, vec2(-.6,-.8)), 0.); w = vec3(.80,.89,1.);
  c = aN.z > .5 ? mix(c, w, .24) : mix(c, w, .04+.34*lit)*(.68+.32*lit); vC = vec4(c,1.); gl_Position = proj(vec3(aP*1.5+uO, aZ.x*uG)); }`, FRAG],
  shade: [PROJ + TONE + `layout(location=0) in vec2 aP; layout(location=1) in vec2 aZ; uniform vec2 uO, uSun; uniform float uG; uniform vec4 uInk; flat out vec4 vC;
void main(){ vec4 s = info(aZ.y); vC = uInk; gl_Position = s.b < 128. ? vec4(2.,2.,2.,1.) : proj(vec3(aP*1.5+uO+uSun*aZ.x*uG, 0.)); }`, FRAG],
  pick: [PROJ + TONE + `layout(location=0) in vec2 aP; layout(location=1) in vec2 aZ; uniform vec2 uO; uniform float uG; flat out vec4 vC;
void main(){ vec4 s = info(aZ.y); int b = int(aZ.y+.5); vC = vec4(float(b&255)/255., float(b>>8)/255., 0., 1.); gl_Position = s.b < 128. ? vec4(2.,2.,2.,1.) : proj(vec3(aP*1.5+uO, aZ.x*uG)); }`, FRAG],
  edge: [PROJ + TONE + `layout(location=0) in vec2 aP; layout(location=1) in vec2 aZ; uniform vec2 uO; uniform float uG, uInk; flat out vec4 vC;
void main(){ vec4 s = info(aZ.y); vC = vec4(hue(s)*.42, uInk); gl_Position = s.b < 128. ? vec4(2.,2.,2.,1.) : proj(vec3(aP*1.5+uO, aZ.x*uG)); gl_Position.z -= .00002; }`, FRAG]
};

/* ---------- shapes ---------- */
function flatten(G, loop) { const o = []; for (const [a, d] of loop) { const s = G.off[a], e = G.off[a + 1] - 1; for (let k = 0; k < e - s; k++) { const i = d > 0 ? s + k : e - k; o.push(G.xy[2 * i], G.xy[2 * i + 1]); } } return o; }
const areaOf = p => { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return s / 2; };
function triangles(rings) { // outside rings with their holes, as one mesh
  const xy = [], ix = [], rs = rings.filter(r => r.length > 5).map(r => ({ r, a: Math.abs(areaOf(r)), holes: [] })).sort((p, q) => q.a - p.a), outer = [];
  for (const r of rs) { const o = outer.find(o => C.inRing(o.r, r.r[0], r.r[1])); if (o) o.holes.push(r.r); else outer.push(r); }
  for (const o of outer) { const at = xy.length / 2, f = o.r.slice(), h = []; for (const q of o.holes) { h.push(f.length / 2); for (const v of q) f.push(v); } for (const i of root.earcut(f, h.length ? h : null, 2)) ix.push(at + i); for (const v of f) xy.push(v); }
  return { xy, ix };
}
class Mesh { // 12 bytes a corner: x y in steps of 1.5 feet, height in feet, block, wall direction, roof or wall
  constructor(n) { this.cap = n; this.n = 0; this.room(new ArrayBuffer(n * 12)); this.f = []; this.e = []; }
  room(b) { this.ab = b; this.i16 = new Int16Array(b); this.u16 = new Uint16Array(b); this.i8 = new Int8Array(b); }
  v(x, y, z, b, nx, ny, k) { if (this.n === this.cap) { const o = new Uint8Array(this.ab); this.cap *= 2; this.room(new ArrayBuffer(this.cap * 12)); new Uint8Array(this.ab).set(o); } const a = this.n * 6, c = this.n * 12; this.i16[a] = x; this.i16[a + 1] = y; this.u16[a + 2] = z; this.u16[a + 3] = b; this.i8[c + 8] = Math.round(nx * 127); this.i8[c + 9] = Math.round(ny * 127); this.i8[c + 10] = k * 127; return this.n++; }
}
async function buildings(j) { // one cell of 8,000 feet
  const [Z, A, B, F, X, Y] = C.streams(await C.unpack(j.d), j.lens), M = new Mesh(j.n * 30 + 64); let b = 0, sx = 0, sy = 0;
  for (let k = 0; k < j.nb; k++) { b += Z.u(); for (let c = Z.u(); c > 0; c--) {
    const h = A.u(), rs = []; let more = 1; while (more) { const w = B.u(), n = w >> 1; more = w & 1; sx += F.z(); sy += F.z(); let x = sx, y = sy; const p = [x, y]; for (let i = 1; i < n; i++) { x += X.z(); y += Y.z(); p.push(x, y); } rs.push(p); }
    for (const p of rs) for (let i = 0, q = p.length - 2; i < p.length; q = i, i += 2) { const dx = p[i] - p[q], dy = p[i + 1] - p[q + 1], l = Math.hypot(dx, dy); if (!l) continue; const nx = dy / l, ny = -dx / l, s = M.v(p[q], p[q + 1], 0, b, nx, ny, 0), t = M.v(p[i], p[i + 1], 0, b, nx, ny, 0), u = M.v(p[i], p[i + 1], h, b, nx, ny, 0), v = M.v(p[q], p[q + 1], h, b, nx, ny, 0); M.f.push(s, t, u, s, u, v); M.e.push(v, u, t, u); }
    const f = [], hs = []; for (const p of rs) { if (f.length) hs.push(f.length / 2); for (const v of p) f.push(v); } const at = M.n; for (let i = 0; i < f.length; i += 2) M.v(f[i], f[i + 1], h, b, 0, 0, 1); for (const i of root.earcut(f, hs.length ? hs : null, 2)) M.f.push(at + i);
  } }
  return M;
}

/* ---------- the map ---------- */
function create(canvas, G, paint) {
  const gl = canvas.getContext('webgl2', { antialias: true, stencil: true, alpha: false }); if (!gl) return null;
  const P = {}; for (const k in SHADERS) {
    const p = gl.createProgram(); SHADERS[k].forEach((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, '#version 300 es\nprecision highp float; precision highp int;\n' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(k + ': ' + gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } P[k] = { p, u };
  }
  const buf = (data, to) => { const b = gl.createBuffer(); gl.bindBuffer(to || gl.ARRAY_BUFFER, b); gl.bufferData(to || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const vao = f => { const v = gl.createVertexArray(); gl.bindVertexArray(v); f(); gl.bindVertexArray(null); return v; };
  const at = (i, n, type, stride, off, norm, each) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, !!norm, stride, off); if (each) gl.vertexAttribDivisor(i, each); };
  const sheet = rings => { const t = triangles(rings); return { n: t.ix.length, v: vao(() => { buf(Float32Array.from(t.xy)); at(0, 2, gl.FLOAT, 0, 0); buf(Uint32Array.from(t.ix), gl.ELEMENT_ARRAY_BUFFER); }) }; };
  const strokes = l => { const f = new Float32Array(l.length * 6); l.forEach((s, i) => f.set(s, i * 6)); return { n: l.length, v: vao(() => { buf(f); at(0, 4, gl.FLOAT, 24, 0, false, 1); at(1, 2, gl.FLOAT, 24, 16, false, 1); }) }; };
  const drop = o => { if (o) gl.deleteVertexArray(o.v); };

  /* the ground */
  const ringOf = []; const ring = b => ringOf[b] || (ringOf[b] = C.rings(G, b).map(l => flatten(G, l)));
  const pos = [], ids = [], ix = []; for (let b = 0; b < G.n; b++) { const t = triangles(ring(b)), a = ids.length; for (const v of t.xy) pos.push(v); for (let i = t.xy.length / 2; i > 0; i--) ids.push(b); for (const i of t.ix) ix.push(a + i); }
  const plates = { n: ix.length, v: vao(() => { buf(Float32Array.from(pos)); at(0, 2, gl.FLOAT, 0, 0); buf(Uint16Array.from(ids)); at(1, 1, gl.UNSIGNED_SHORT, 0, 0); buf(Uint32Array.from(ix), gl.ELEMENT_ARRAY_BUFFER); }) };
  const lake = sheet(G.lake.map(r => Array.from(r)));
  const roads = [], rivers = [], rails = []; // [x0 y0 x1 y1, width in feet, class]
  for (let i = 0; i < G.m; i++) { const k = G.kind[i], c = G.cls[G.nm[i]], to = k === 1 ? rivers : k === 3 ? rails : roads; if (k === 4 || (k !== 1 && paint.wet(G.A[i]) && (G.B[i] < 0 || paint.wet(G.B[i])))) continue; const w = k === 1 ? 190 : k === 3 ? 60 : k === 2 ? 16 : c <= 2 ? 84 : c === 3 ? 74 : 58, z = k === 2 ? 9 : k === 5 ? 1 : k === 0 ? Math.min(c, 6) : 1; for (let q = G.off[i] + 1; q < G.off[i + 1]; q++) to.push([G.xy[2 * q - 2], G.xy[2 * q - 1], G.xy[2 * q], G.xy[2 * q + 1], w, z]); }
  const road = strokes(roads), river = strokes(rivers), rail = strokes(rails); let rim = null;

  /* state */
  const H = Math.ceil(G.n / 256), state = new Uint8Array(256 * H * 4), tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, state);
  const cells = new Map(), V = { x: 57000, y: 69000, s: .005, az: 0, tilt: 0 }, E = { view: V, cells, grow: 1, turn: 1, dim: 1, mark: 5, ring, W: 0, H: 0, dpr: 1 };
  const pal = new Float32Array(paint.levels.flatMap(rgb)), paper = rgb(paint.paper), ink = (h, a) => [...rgb(h), a];
  E.levels = (f, inside) => { for (let b = 0; b < G.n; b++) { const i = 4 * b; state[i + 1] = state[i]; state[i + 3] = state[i + 2]; state[i] = f(b); state[i + 2] = inside && inside[b] ? 255 : 0; } gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, H, gl.RGBA, gl.UNSIGNED_BYTE, state); };
  E.line = loops => { drop(rim); rim = null; if (!loops) return; const l = []; for (const p of loops) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) l.push([p[j], p[j + 1], p[i], p[i + 1], 0, 0]); rim = strokes(l); };
  E.addCell = async (k, j) => { if (cells.has(k)) return; cells.set(k, null); const M = await buildings(j); const b = buf(new Uint8Array(M.ab, 0, M.n * 12)); const f = [], wire = () => { gl.bindBuffer(gl.ARRAY_BUFFER, b); at(0, 2, gl.SHORT, 12, 0); at(1, 2, gl.UNSIGNED_SHORT, 12, 4); at(2, 4, gl.BYTE, 12, 8, true); }; cells.set(k, { b, x: j.x, y: j.y, n: M.f.length, f, v: vao(() => { wire(); f.push(buf(Uint32Array.from(M.f), gl.ELEMENT_ARRAY_BUFFER)); }), m: M.e.length, e: vao(() => { wire(); f.push(buf(Uint32Array.from(M.e), gl.ELEMENT_ARRAY_BUFFER)); }) }); };

  E.dropCell = k => { const c = cells.get(k); if (!c) return; cells.delete(k); gl.deleteVertexArray(c.v); gl.deleteVertexArray(c.e); gl.deleteBuffer(c.b); c.f.forEach(b => gl.deleteBuffer(b)); };

  /* from the ground to the screen and back */
  const axes = v => { const c = Math.cos(v.az), s = Math.sin(v.az); return [c, -s, s, c]; };
  E.toScreen = (x, y, z) => { const [a, b, c, d] = axes(V), dx = x - V.x, dy = y - V.y; return [E.W / 2 + (dx * a + dy * b) * V.s, E.H / 2 - ((dx * c + dy * d) * Math.cos(V.tilt) + (z || 0) * Math.sin(V.tilt)) * V.s]; };
  E.toGround = (px, py) => { const [a, b, c, d] = axes(V), p = (px - E.W / 2) / V.s, q = (E.H / 2 - py) / V.s / Math.cos(V.tilt); return [V.x + p * a + q * c, V.y + p * b + q * d]; };
  E.fit = (loops, az, tilt, pad) => { // the view that shows these rings; pad: top, right, bottom, left in pixels
    const [a, b, c, d] = axes({ az }), k = Math.cos(tilt); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of loops) for (let i = 0; i < p.length; i += 2) { const u = p[i] * a + p[i + 1] * b, v = (p[i] * c + p[i + 1] * d) * k; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    const w = Math.max(60, E.W - pad[1] - pad[3]), h = Math.max(60, E.H - pad[0] - pad[2]), s = Math.min(w / (x1 - x0), h / (y1 - y0), .6), u = (x0 + x1) / 2 + (pad[1] - pad[3]) / 2 / s, v = ((y0 + y1) / 2 + (pad[0] - pad[2]) / 2 / s) / k; return { x: u * a + v * c, y: u * b + v * d, s, az, tilt };
  };
  E.resize = () => { const r = canvas.getBoundingClientRect(); E.W = Math.round(r.width); E.H = Math.round(r.height); E.dpr = Math.min(2, root.devicePixelRatio || 1); canvas.width = Math.round(E.W * E.dpr); canvas.height = Math.round(E.H * E.dpr); };

  /* one picture */
  const use = k => {
    const c = Math.cos(V.tilt), s = Math.sin(V.tilt), R = 90000; const { p, u } = P[k]; gl.useProgram(p); gl.uniform2f(u.uC, V.x, V.y); gl.uniform4f(u.uR, ...axes(V)); gl.uniform3f(u.uS, 2 * V.s / E.W, 2 * V.s / E.H * c, 2 * V.s / E.H * s); gl.uniform2f(u.uD, s / R, c / R); if (u.uB) { gl.uniform1i(u.uB, 0); gl.uniform3fv(u.uPal, pal); gl.uniform1f(u.uT, E.turn); if (u.uDim) { gl.uniform1f(u.uDim, E.dim); gl.uniform3f(u.uPaper, ...paper); } } return u;
  };
  let near = []; // the cells of buildings in this picture
  const mesh = (k, f, n) => { const u = use(k); f(u); if (u.uG) gl.uniform1f(u.uG, E.grow); for (const q of near) { gl.uniform2f(u.uO, q.x, q.y); gl.bindVertexArray(n ? q.e : q.v); gl.drawElements(n ? gl.LINES : gl.TRIANGLES, n ? q.m : q.n, gl.UNSIGNED_INT, 0); } };
  const spot = gl.createFramebuffer(), dot = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, spot); [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT]].forEach(([f, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, f, 1, 1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  E.pick = (x, y) => { // the block whose building is under this point: a picture of one pixel, painted with block numbers
    if (!near.length || E.grow < 1) return -1; gl.bindFramebuffer(gl.FRAMEBUFFER, spot); gl.viewport(-Math.floor(x), -Math.floor(E.H - y), E.W, E.H); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.bindTexture(gl.TEXTURE_2D, tex); mesh('pick', () => { });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return dot[2] ? -1 : dot[0] + 256 * dot[1];
  };
  E.draw = () => {
    if (!E.W) return; gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...rgb(paint.beyond), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    let u = use('flat'); gl.uniform4f(u.uInk, ...ink(paint.water, 1)); gl.bindVertexArray(lake.v); gl.drawElements(gl.TRIANGLES, lake.n, gl.UNSIGNED_INT, 0);
    u = use('plate'); gl.bindVertexArray(plates.v); gl.drawElements(gl.TRIANGLES, plates.n, gl.UNSIGNED_INT, 0);
    u = use('line'); const seg = (o, color, a, wide, least, cls) => { if (!o || a <= .01) return; gl.uniform4f(u.uInk, ...ink(color, a)); gl.uniform3f(u.uWide, wide, least / V.s, cls); gl.bindVertexArray(o.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.n); };
    const up = (a, b) => clamp((V.s - a) / (b - a), 0, 1);
    seg(river, paint.water, 1, 1, .5, 9); seg(rail, paint.paper, up(.008, .03) * .8, 1, .2, 9);
    seg(road, paint.paper, up(.007, .016), 1, .28, 2); seg(road, paint.paper, up(.016, .045), 1, .25, 7); seg(road, paint.paper, up(.05, .11) * .85, 1, .2, 9);
    near = []; if (E.grow > 0) for (const q of cells.values()) if (q && (!E.want || E.want.has(q))) { const [x, y] = E.toScreen(q.x + 4000, q.y + 4000), r = 6200 * V.s + 400 * V.s; if (x > -r && y > -r && x < E.W + r && y < E.H + r) near.push(q); }
    if (near.length) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); mesh('shade', u => { gl.uniform2f(u.uSun, ...SHADOW); gl.uniform4f(u.uInk, .04, .09, .2, .24); }); gl.disable(gl.STENCIL_TEST); }
    u = use('line'); if (rim) { seg(rim, '#ffffff', .95, 0, E.mark / 2 + 2, 9); seg(rim, paint.mark, 1, 0, E.mark / 2, 9); }
    if (near.length) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); mesh('build', () => { }); const e = up(.1, .32) * .55; if (e > .02) mesh('edge', u => gl.uniform1f(u.uInk, e), true); gl.disable(gl.DEPTH_TEST); }
    gl.bindVertexArray(null);
  };
  return E;
}
root.Atlas = { create, flatten: (G, l) => flatten(G, l) };
})(typeof globalThis !== 'undefined' ? globalThis : window);
