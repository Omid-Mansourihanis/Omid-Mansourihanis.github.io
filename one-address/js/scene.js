// Draws one building, its windows and the streets around it in WebGL 2. No library. Units are metres: x east, y north, z up.
import earcut from './earcut.js?v=2026-12-23';

export const STOPS = [[0, [240, 243, 226]], [.25, [199, 222, 160]], [.5, [121, 181, 98]], [.75, [45, 124, 74]], [1, [8, 66, 46]]];
export function ramp(t) { t = Math.max(0, Math.min(1, t)); let i = 0; while (i < STOPS.length - 2 && t > STOPS[i + 1][0]) i++; const [a, A] = STOPS[i], [b, B] = STOPS[i + 1], k = (t - a) / (b - a); return A.map((v, j) => v + (B[j] - v) * k); }
export const css = c => `rgb(${c.map(v => Math.round(v)).join(',')})`;
export const CLASSES = [[126, 134, 156], [22, 104, 62], [160, 203, 112], [58, 124, 188], [126, 134, 156], [206, 188, 156], [246, 250, 254], [198, 208, 222]];   // other, trees, lawn, water, building, ground, sky, beyond 600 m
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), FOV = 28 * Math.PI / 180;

const GL_RAMP = `vec3 ramp(float t){t=clamp(t,0.,1.);${STOPS.slice(0, -1).map(([a, A], i) => { const [b, B] = STOPS[i + 1], f = v => `vec3(${v.map(x => (x / 255).toFixed(4)).join(',')})`; return `if(t<=${b.toFixed(2)})return mix(${f(A)},${f(B)},(t-${a.toFixed(2)})/${(b - a).toFixed(2)});`; }).join('')}return vec3(${STOPS.at(-1)[1].map(x => (x / 255).toFixed(4)).join(',')});}`;
const V = '#version 300 es\nprecision highp float;uniform mat4 M;', F = '#version 300 es\nprecision highp float;out vec4 o;';
const SRC = {
  solid: [V + 'in vec3 p;in vec3 c;out vec3 k;void main(){k=c;gl_Position=M*vec4(p,1.);}', F + 'in vec3 k;void main(){o=vec4(k,1.);}'],
  pane: [V + `in vec3 p;in vec2 u;in vec3 v;uniform float T;out vec2 q;out float t;flat out float id;void main(){q=u;id=v.z;float d=clamp(T*1.6-fract(v.z*.61803)*.6,0.,1.);t=mix(v.x,v.y,d*d*(3.-2.*d));gl_Position=M*vec4(p,1.);}`,
    F + GL_RAMP + `in vec2 q;in float t;flat in float id;uniform float sel;uniform float hov;void main(){vec3 c=ramp(t);vec2 w=fwidth(q);float px=1./max(max(w.x,w.y),1e-4);vec2 e=min(q,1.-q);float s=step(abs(id-sel),.1),h=step(abs(id-hov),.1);
      float th=mix(.05,.13,max(s,h));float f=1.-min(smoothstep(th,th+w.x*1.5,e.x),smoothstep(th*1.3,th*1.3+w.y*1.5,e.y));float m=(1.-smoothstep(.016,.016+w.x*1.5,abs(q.x-.5)))*(1.-max(s,h));
      vec3 ink=mix(vec3(.30,.38,.55),s>.5?vec3(.72,.10,.17):vec3(.086,.149,.302),max(s,h));float a=max(f,m*.8)*mix(clamp((px-7.)/14.,0.,.85),1.,max(s,h));o=vec4(mix(c,ink,a),1.);}`],
  street: [V + 'in vec4 a;in vec2 s;in vec4 c;uniform vec4 W;uniform float H;out vec4 k;void main(){vec2 d=normalize(a.zw-a.xy+1e-5);vec2 b=mix(a.xy,a.zw,s.y);vec4 q=M*vec4(b,0.,1.);float m=q.w*W.x/H;float w=(max(W.y,W.z*m)+W.w*m)*.5;b+=vec2(-d.y,d.x)*s.x*w+d*(s.y*2.-1.)*w;k=c;gl_Position=M*vec4(b,0.,1.);}', F + 'in vec4 k;uniform float A;void main(){o=vec4(k.rgb,k.a*A);}'],
  disc: [V + 'in vec2 p;uniform float R;uniform float Y;out vec2 u;void main(){u=p*.5+.5;float c=cos(Y),s=sin(Y);vec2 q=vec2(-c*p.x-s*p.y,s*p.x-c*p.y);gl_Position=M*vec4(q*R,0.,1.);}', F + 'in vec2 u;uniform sampler2D S;void main(){o=texture(S,vec2(u.x,1.-u.y));}'],
  ray: [V + 'in vec3 p;in vec4 c;uniform vec3 O;uniform float L;uniform float Z;out vec4 k;void main(){k=c;gl_Position=M*vec4(O+p*L,1.);gl_PointSize=Z;}', F + 'in vec4 k;uniform float dot_;void main(){if(dot_>.5){vec2 q=gl_PointCoord-.5;float r=length(q);if(r>.5)discard;o=vec4(k.rgb,smoothstep(.5,.36,r));}else o=vec4(k.rgb,k.a);}'],
};

export function makeScene(canvas) {
  const gl = canvas.getContext('webgl2', {antialias: true, alpha: false, preserveDrawingBuffer: true}); if (!gl) return null;
  const P = {};
  for (const [n, [v, f]] of Object.entries(SRC)) {
    const p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(n + ' ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); });
    gl.linkProgram(p); const u = new Proxy({}, {get: (o, k) => o[k] ??= gl.getUniformLocation(p, k)}); P[n] = {p, u};
  }
  const mesh = {};
  function put(name, prog, attrs, usage = gl.STATIC_DRAW) {   // attrs: [name, size, Float32Array]
    const m = mesh[name] ??= {va: gl.createVertexArray(), b: {}}; gl.bindVertexArray(m.va);
    for (const [k, size, arr] of attrs) { m.b[k] ??= gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.b[k]); gl.bufferData(gl.ARRAY_BUFFER, arr, usage); const l = gl.getAttribLocation(P[prog].p, k); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); } }
    m.n = attrs[0][2].length / attrs[0][1]; gl.bindVertexArray(null);
  }
  const AIR = hex('#c5dbee'), WALL = hex('#fbfdff'), INK = hex('#16264d'), SUN = [-.45, -.62, .64], SHADOW = hex('#a9c3dc');
  const lit = (n, base) => { const k = .74 + .26 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) / .9; return base.map((v, i) => v * k + (1 - k) * [.35, .47, .72][i] * .55); };

  function prism(rings, top, base, P3, C3) {
    for (const r of rings) for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let n = [dy / l, -dx / l, 0]; if (r.cw) n = [-n[0], -n[1], 0]; const c = lit(n, base);
      P3.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], top, a[0], a[1], 0, b[0], b[1], top, a[0], a[1], top); for (let k = 0; k < 6; k++) C3.push(...c);
    }
    const flat = rings.flat(2), holes = []; let q = 0; rings.slice(0, -1).forEach(r => { q += r.length; holes.push(q); }); const roof = lit([0, 0, 1], base).map(v => v * .97);
    for (const i of earcut(flat, holes, 2)) { P3.push(flat[2 * i], flat[2 * i + 1], top); C3.push(...roof); }
  }
  const area = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const world = (b, o) => { const R = b.ring.map(r => { const t = r.map(([x, y]) => [x / 10 + b.x - o.x, y / 10 + b.y - o.y]); t.cw = area(t) < 0; return t; }); return R; };

  // the postmark: the 500 m circle with its lettering, as one picture on the ground
  const RT = 620, tex = gl.createTexture();
  function postmark() {
    const n = 2048, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), k = n / 2 / RT, m = n / 2; g.fillStyle = '#e4eef7'; g.beginPath(); g.arc(m, m, 500 * k, 0, 7); g.fill();
    g.strokeStyle = g.fillStyle = '#16264d'; g.lineWidth = 7; g.beginPath(); g.arc(m, m, 500 * k, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(m, m, 604 * k, 0, 7); g.stroke();
    g.font = '700 140px Rokkitt, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const r = 551 * k;
    for (const [words, up] of [['WITHIN 500 METERS', 1], ['OF ONE ADDRESS', -1]]) { const w = [...words].map(s => g.measureText(s).width + 26), sum = w.reduce((a, b) => a + b, 0); let a = -up * Math.PI / 2 - up * sum / 2 / r; [...words].forEach((s, i) => { const t = a + up * w[i] / 2 / r; g.save(); g.translate(m + Math.cos(t) * r, m + Math.sin(t) * r); g.rotate(t + up * Math.PI / 2); g.fillText(s, 0, 8); g.restore(); a += up * w[i] / r; }); }
    for (const x of [-1, 1]) { g.beginPath(); g.arc(m + x * r, m, 15, 0, 7); g.fill(); }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  postmark(); put('disc', 'disc', [['p', 2, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])]]);

  const S = {panes: [], sel: -1, hov: -1, T: 1, step: 0, streetsA: 1, burst: 0, near: null};
  const cam = {x: 0, y: 0, z: 0, d: 2600, yaw: .5, pitch: 1}, to = {...cam}; let view = {l: 0, r: 0, t: 0, b: 0}, M = null, eye = null;

  function setBuilding(b, all, streets) {
    const P3 = [], C3 = [], R = world(b, b), H = b.fl * 3 + .7; b.R = Math.max(...R.flat().map(p => Math.hypot(p[0], p[1]))); prism(R, H, WALL, P3, C3);
    for (const q of all) if (q !== b && Math.hypot(q.x - b.x, q.y - b.y) < 480) prism(world(q, b), q.fl * 3 + .7, hex('#d3e0ec'), P3, C3);
    put('solid', 'solid', [['p', 3, new Float32Array(P3)], ['c', 3, new Float32Array(C3)]]);
    const SP = [], SC = [], sh = (r, h) => { const k = .75 * h, ox = -SUN[0] * k, oy = -SUN[1] * k; r.forEach((a, i) => { const c = r[(i + 1) % r.length]; SP.push(a[0], a[1], 0, c[0], c[1], 0, c[0] + ox, c[1] + oy, 0, a[0], a[1], 0, c[0] + ox, c[1] + oy, 0, a[0] + ox, a[1] + oy, 0); }); const f = r.flat(); for (const i of earcut(f, [], 2)) SP.push(f[2 * i] + ox, f[2 * i + 1] + oy, 0); };
    for (const q of all) if (Math.hypot(q.x - b.x, q.y - b.y) < 480) sh(world(q, b)[0], q.fl * 3 + .7); for (let i = 0; i < SP.length / 3; i++) SC.push(...SHADOW); put('shadow', 'solid', [['p', 3, new Float32Array(SP)], ['c', 3, new Float32Array(SC)]]);
    // window panes, one per 4 m of wall and floor
    S.panes = []; b.px.forEach((x, j) => { const a = b.az[j] * Math.PI / 180, n = [Math.sin(a), Math.cos(a)], r = [-n[1], n[0]], cx = x / 10 - n[0] * .42, cy = b.py[j] / 10 - n[1] * .42, w = b.w[j] / 10 * .39; for (let f = 0; f < b.fl; f++) S.panes.push({j, f, c: [cx, cy, f * 3 + 1.75], n, r, w, h: 1.02}); });
    const pp = new Float32Array(S.panes.length * 18), uu = new Float32Array(S.panes.length * 12); S.val = new Float32Array(S.panes.length * 18);
    S.panes.forEach((q, i) => { [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([s, t], k) => { pp.set([q.c[0] + q.r[0] * q.w * s, q.c[1] + q.r[1] * q.w * s, q.c[2] + q.h * t], i * 18 + k * 3); uu.set([(s + 1) / 2, (t + 1) / 2], i * 12 + k * 2); S.val[i * 18 + k * 3 + 2] = i; }); });
    put('pane', 'pane', [['p', 3, pp], ['u', 2, uu], ['v', 3, S.val]], gl.DYNAMIC_DRAW); S.at = new Float32Array(S.panes.length);
    // streets
    const A = [], D = [], C = [], line = (x0, y0, x1, y1, c, al) => { for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { A.push(x0, y0, x1, y1); D.push(s, t); C.push(...c, al); } };
    streets.xy.forEach((s, i) => { const x = s[0] - b.x, y = s[1] - b.y; if (Math.hypot(x, y) > 1500) return; const c = ramp(streets.e[i] / .6).map(v => v / 255); for (let k = 0; k + 3 < s.length; k += 2) { const p = [s[k] - b.x, s[k + 1] - b.y, s[k + 2] - b.x, s[k + 3] - b.y], L = Math.hypot(p[2] - p[0], p[3] - p[1]), n = Math.max(1, Math.ceil(L / 25)); for (let m = 0; m < n; m++) { const u = m / n, v = (m + 1) / n, q = [p[0] + (p[2] - p[0]) * u, p[1] + (p[3] - p[1]) * u, p[0] + (p[2] - p[0]) * v, p[1] + (p[3] - p[1]) * v], d = Math.hypot((q[0] + q[2]) / 2, (q[1] + q[3]) / 2); if (d > 760) continue; const inC = d <= 500; line(...q, inC ? c : hex('#a5c0da'), inC ? 1 : Math.max(0, 1 - (d - 604) / 150) * (d < 604 ? 0 : .9)); } } });
    put('streets', 'street', [['a', 4, new Float32Array(A)], ['s', 2, new Float32Array(D)], ['c', 4, new Float32Array(C)]]);
    // the nearest street, and the way to it
    A.length = D.length = C.length = 0; const s = streets.xy[b.ns], c = ramp(streets.e[b.ns] / .6).map(v => v / 255); let best = [1e9]; for (let k = 0; k + 3 < s.length; k += 2) { const p = [s[k] - b.x, s[k + 1] - b.y, s[k + 2] - b.x, s[k + 3] - b.y], dx = p[2] - p[0], dy = p[3] - p[1], t = Math.max(0, Math.min(1, -(p[0] * dx + p[1] * dy) / (dx * dx + dy * dy || 1))), q = [p[0] + dx * t, p[1] + dy * t], d = Math.hypot(...q); if (d < best[0]) best = [d, q]; line(...p, INK, 1); }
    S.near = best[1]; put('nearEdge', 'street', [['a', 4, new Float32Array(A)], ['s', 2, new Float32Array(D)], ['c', 4, new Float32Array(C)]]); put('near', 'street', [['a', 4, new Float32Array(A)], ['s', 2, new Float32Array(D)], ['c', 4, new Float32Array(C.map((v, i) => i % 4 === 3 ? 1 : c[i % 4]))]]);
    S.edges = []; for (const q of all) if (Math.hypot(q.x - b.x, q.y - b.y) < 200) for (const r of world(q, b)) r.forEach((p, i) => S.edges.push([...p, ...r[(i + 1) % r.length], q === b ? 1e3 : q.fl * 3]));
    S.H = H; S.b = b;
  }
  function paint(values, instant) {   // values: 0..1 per pane; moves from what is shown now
    const V_ = S.val; for (let i = 0; i < values.length; i++) for (let k = 0; k < 6; k++) { V_[i * 18 + k * 3] = instant ? values[i] : S.at[i]; V_[i * 18 + k * 3 + 1] = values[i]; }
    S.at.set(values); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pane.b.v); gl.bufferData(gl.ARRAY_BUFFER, V_, gl.DYNAMIC_DRAW); S.T = instant ? 1 : 0;
  }
  function setRays(pane, h, el, cls) {   // the 2,000 lines of sight of one window
    if (!pane) { S.rays = null; return; } const A = Math.atan2(pane.n[0], pane.n[1]), n = h.length, p = new Float32Array(n * 6), c = new Float32Array(n * 8), q = new Float32Array(n * 3), k = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const a = A + h[i] * Math.PI / 180, e = el[i] * Math.PI / 180, d = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)], col = CLASSES[cls[i]].map(v => v / 255); p.set([0, 0, 0, ...d], i * 6); c.set([...col, 0, ...col, .55], i * 8); q.set(d, i * 3); k.set([...col, 1], i * 4); }
    put('ray', 'ray', [['p', 3, p], ['c', 4, c]]); put('dot', 'ray', [['p', 3, q], ['c', 4, k]]); S.rays = [pane.c[0] + pane.n[0] * .5, pane.c[1] + pane.n[1] * .5, pane.c[2]]; S.rayL = Math.min(5, pane.c[2] / .8);
  }

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  function size() { const r = canvas.getBoundingClientRect(), k = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } return [r.width, r.height, k]; }
  function matrix() {
    const [W, H] = size(), n = Math.max(.5, cam.d * .02), f = cam.d * 4 + 3000, t = 1 / Math.tan(FOV / 2), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const dir = [sy * cp, cy * cp, sp], e = [cam.x + dir[0] * cam.d, cam.y + dir[1] * cam.d, cam.z + dir[2] * cam.d], x = [-cy, sy, 0], y = [-sy * sp, -cy * sp, cp]; eye = e; const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const VW = new Float32Array([x[0], y[0], dir[0], 0, x[1], y[1], dir[1], 0, x[2], y[2], dir[2], 0, -d(x, e), -d(y, e), -d(dir, e), 1]), ox = (view.l - view.r) / W, oy = (view.b - view.t) / H;
    const PR = new Float32Array([t * H / W, 0, 0, 0, 0, t, 0, 0, -ox, -oy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); M = mul(PR, VW); return [W, H];
  }
  const fit = R => { const r = canvas.getBoundingClientRect(), w = Math.max(80, r.width - view.l - view.r), h = Math.max(80, r.height - view.t - view.b); return R / Math.tan(FOV / 2) * r.height / Math.min(w, h); };
  function use(n, blend) { const q = P[n]; gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.M, false, M); blend ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); return q.u; }
  const draw = (n, mode = gl.TRIANGLES) => { gl.bindVertexArray(mesh[n].va); gl.drawArrays(mode, 0, mesh[n].n); };
  function render() {
    if (!S.b || gl.isContextLost()) return; const [, H] = matrix(), k = canvas.height / H; gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...AIR, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST); let u = use('disc', true); gl.uniform1f(u.R, RT); gl.uniform1f(u.Y, cam.yaw); gl.bindTexture(gl.TEXTURE_2D, tex); draw('disc');
    u = use('street', true); gl.uniform1f(u.H, H); const mpp = 2 * Math.tan(FOV / 2); gl.uniform1f(u.A, 1); gl.uniform4f(u.W, mpp, 9, 2.1, 0); draw('streets');
    if (S.nearA > .01) { gl.uniform1f(u.A, S.nearA); gl.uniform4f(u.W, mpp, 9, 3.6, 6); draw('nearEdge'); gl.uniform4f(u.W, mpp, 9, 3.6, 0); draw('near'); }
    use('solid'); draw('shadow'); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); use('solid'); draw('solid');
    u = use('pane'); gl.uniform1f(u.T, S.T); gl.uniform1f(u.sel, S.sel); gl.uniform1f(u.hov, S.hov); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1); draw('pane'); gl.disable(gl.POLYGON_OFFSET_FILL);
    if (S.rays && S.burst > .01) { u = use('ray', true); gl.uniform3f(u.O, ...S.rays); gl.uniform1f(u.L, S.rayL * S.burst); gl.depthMask(false); gl.uniform1f(u.dot_, 0); draw('ray', gl.LINES); gl.depthMask(true); gl.uniform1f(u.dot_, 1); gl.uniform1f(u.Z, Math.max(2.2, Math.min(5, 2600 / cam.d / 20 * 3)) * k * Math.min(1, S.burst + .2)); draw('dot', gl.POINTS); gl.depthMask(true); }
    gl.bindVertexArray(null);
  }
  const open = (x, y, a, far) => { const dx = Math.sin(a) * far, dy = Math.cos(a) * far; return !S.edges.some(([p, q, r, s]) => { const ex = r - p, ey = s - q, k = dx * ey - dy * ex; if (Math.abs(k) < 1e-9) return false; const t = ((p - x) * ey - (q - y) * ex) / k, u = ((p - x) * dy - (q - y) * dx) / k; return t > 0 && t < 1 && u >= 0 && u <= 1; }); };   // nothing stands between a point and the viewer
  const project = p => { const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15], x = (M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w, y = (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w, r = canvas.getBoundingClientRect(); return [(x + 1) / 2 * r.width, (1 - y) / 2 * r.height, w]; };
  function pick(mx, my) {   // nearest pane under the pointer that faces the viewer and is not behind a wall of this building
    if (!M) return -1; let best = -1, bd = 1e9; S.panes.forEach((q, i) => { const e = [eye[0] - q.c[0], eye[1] - q.c[1]]; if (e[0] * q.n[0] + e[1] * q.n[1] <= 0) return; const a = project([q.c[0] - q.r[0] * q.w, q.c[1] - q.r[1] * q.w, q.c[2] - q.h]), b = project([q.c[0] + q.r[0] * q.w, q.c[1] + q.r[1] * q.w, q.c[2] - q.h]), c = project([q.c[0] + q.r[0] * q.w, q.c[1] + q.r[1] * q.w, q.c[2] + q.h]), d = project([q.c[0] - q.r[0] * q.w, q.c[1] - q.r[1] * q.w, q.c[2] + q.h]); let s = 0; const Q = [a, b, c, d]; for (let k = 0; k < 4; k++) { const u = Q[k], v = Q[(k + 1) % 4], z = (v[0] - u[0]) * (my - u[1]) - (v[1] - u[1]) * (mx - u[0]); s += Math.sign(z); } if (Math.abs(s) === 4 && a[2] < bd) { bd = a[2]; best = i; } }); return best;
  }
  return {gl, S, cam, to, open, setBuilding, paint, setRays, render, project, pick, fit, set view(v) { view = v; }, get view() { return view; }, get eye() { return eye; }, matrix, postmark};
}
