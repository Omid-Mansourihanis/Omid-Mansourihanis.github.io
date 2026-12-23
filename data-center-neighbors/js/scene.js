/* Draws the land in WebGL 2: every dot is a person. The dots near a data center turn pink and rise, the closer the higher. */
import {G, P, scale} from './ground.js';
import earcut from './earcut.js';

const FOV = 26 * Math.PI / 180, HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
const color = n => { const h = getComputedStyle(document.documentElement).getPropertyValue(n).trim().slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };

const ZONE = `
uniform vec4 u_box;uniform float u_one,u_set;uniform sampler2D u_field;
float toBox(vec2 p){vec2 q=max(abs(p-u_box.xy)-u_box.z,0.);return length(q)*u_box.w;}
float toSet(vec2 uv){return any(greaterThan(abs(uv-.5),vec2(.5)))?1275.:texture(u_field,uv).r*1275.;}`;

const SRC = {
  ground: [`layout(location=0) in vec2 a;uniform mat4 u_m;uniform vec2 u_win;out vec2 p;void main(){p=a*u_win*2.4;gl_Position=u_m*vec4(p,0.,1.);}`,
    `in vec2 p;out vec4 o;uniform vec2 u_win,u_view,u_mask,u_mid;uniform float u_far;uniform sampler2D u_land;uniform vec3 u_deep,u_turf,u_town,u_park,u_water,u_zone;${ZONE}
    float zone(float d){return d<=250.?.62:d<=500.?.44:d<=1000.?.2:0.;}
    void main(){vec2 uv=vec2(p.x/u_win.x+.5,.5-p.y/u_win.y);vec4 l=texture(u_land,uv);float home=smoothstep(.35,.65,l.a);vec3 c=u_turf;
      c=mix(c,u_town,smoothstep(.10,.62,l.r)*.6);c=mix(c,u_park,l.b*.55*(1.-l.g));c=mix(u_deep,c,home);c=mix(c,u_water,smoothstep(.34,.72,l.g)*mix(.75,1.,home));
      vec2 e=min(uv,1.-uv)*u_win;float inn=smoothstep(0.,1600.,min(e.x,e.y));
      float x=gl_FragCoord.x/u_view.x*2.-1.,k=inn*smoothstep(u_mask.x,u_mask.y,x);k*=1.-smoothstep(u_far*.55,u_far,distance(p,u_mid));
      c=mix(u_deep,c,k);float z=max(zone(toBox(p))*u_one,zone(toSet(uv))*u_set);c=mix(c,u_zone,z*max(k,.25));o=vec4(c,1.);}`],
  dots: [`layout(location=0) in vec2 a;uniform mat4 u_m;uniform vec2 u_win,u_view,u_mask,u_mid;uniform float u_far,u_lit,u_rise,u_size,u_t,u_shake,u_w,u_base;uniform vec3 u_c0,u_c1,u_c2,u_c3;uniform sampler2D u_land;out vec4 v;out float v_s;out float v_e;${ZONE}
    float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
    void main(){vec2 p=vec2(a.x-.5,.5-a.y)*u_win;float db=toBox(p),ds=toSet(a);
      float nb=clamp(1.-db/1000.,0.,1.)*u_one,ns=clamp(1.-ds/1000.,0.,1.)*u_set,n=max(nb,ns),d=nb>=ns?db:ds;bool lit=n>0.;
      if(lit!=(u_lit>.5)){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
      float z=lit?u_rise*(.10+.90*n*n):0.;gl_Position=u_m*vec4(p,z,1.);float w=gl_Position.w,s=u_size*clamp(u_w/w,.35,1.7);
      vec3 c=u_c0;float al=u_base;
      if(lit){float on=nb>=ns?u_one:u_set;vec3 q=d<=250.?u_c3:d<=500.?u_c2:u_c1;c=mix(u_c0,q,on);al=mix(u_base,d<=500.?1.:.92,on);s*=mix(1.,d<=250.?1.8:d<=500.?1.62:1.3,on);
        float j=u_shake*n*n;gl_Position.xy+=vec2(sin(u_t*61.+hash(a)*40.),cos(u_t*53.+hash(a.yx)*40.))*j*w/u_view;}
      if(!lit)al*=smoothstep(.4,.6,textureLod(u_land,a,0.).a);float x=gl_Position.x/w;al*=smoothstep(u_mask.x,u_mask.y,x);al*=1.-smoothstep(u_far*.5,u_far*.95,distance(p,u_mid));
      if(s<1.4){al*=max(s/1.4,.3);s=1.4;}v=vec4(c,al);v_s=s;v_e=lit?clamp((s-4.)*.4,0.,.9):0.;gl_PointSize=s+1.;}`,
    `in vec4 v;in float v_s;in float v_e;out vec4 o;uniform vec3 u_edge;void main(){float r=length(gl_PointCoord-.5)*(v_s+1.),a=v_s<2.2?1.:clamp(v_s*.5-r+.5,0.,1.);if(v.a*a<.01)discard;float q=v_e>0.?clamp(r-(v_s*.5-v_e)+.5,0.,1.):0.;o=vec4(mix(v.rgb,u_edge,q*.6),v.a*a);}`],
  line: [`layout(location=0) in vec4 a;layout(location=1) in vec4 b;uniform mat4 u_m;uniform vec2 u_view,u_mask;uniform vec4 u_off;uniform float u_wide;out float v_l;out float v_k;out float v_e;
    void main(){vec4 p=u_m*vec4(a.xy*u_off.w+u_off.xy,a.z+u_off.z,1.),q=u_m*vec4(b.xy*u_off.w+u_off.xy,b.z+u_off.z,1.);float la=a.w,lb=b.w;
      if(p.w<1.&&q.w<1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      if(p.w<1.){float t=(1.-p.w)/(q.w-p.w);p=mix(p,q,t);la=mix(la,lb,t);}else if(q.w<1.){float t=(1.-q.w)/(p.w-q.w);q=mix(q,p,t);lb=mix(lb,la,t);}
      int i=gl_VertexID;float side=(i&1)==0?-1.:1.;bool end=i>1;vec4 c=end?q:p;vec2 d=(q.xy/q.w-p.xy/p.w)*u_view;d=length(d)>0.?normalize(d):vec2(1.,0.);float w=u_wide+1.;
      c.xy+=(vec2(-d.y,d.x)*side*w+d*(end?.4:-.4))/u_view*c.w;gl_Position=c;v_l=(end?lb:la)*u_off.w;v_e=side*w*.5;v_k=smoothstep(u_mask.x,u_mask.y,c.x/c.w);}`,
    `in float v_l;in float v_k;in float v_e;out vec4 o;uniform vec4 u_col;uniform vec2 u_dash;uniform float u_wide,u_upto;
    void main(){if(u_dash.x>0.&&mod(v_l,u_dash.x+u_dash.y)>u_dash.x)discard;if(v_l>u_upto)discard;o=vec4(u_col.rgb,u_col.a*v_k*clamp(u_wide*.5+.5-abs(v_e),0.,1.));}`],
  mesh: [`layout(location=0) in vec3 a;layout(location=1) in float tone;layout(location=2) in vec4 at;uniform mat4 u_m;uniform vec3 u_sun;uniform float u_flat;uniform vec2 u_mask;out float v_t;out float v_k;
    void main(){vec3 p=vec3(a.xy*at.w+at.xy,a.z*at.w+at.z);if(u_flat>.5)p=vec3(p.xy+p.z*u_sun.xy,.4);gl_Position=u_m*vec4(p,1.);v_t=tone;v_k=smoothstep(u_mask.x,u_mask.y,gl_Position.x/gl_Position.w);}`,
    `in float v_t;in float v_k;out vec4 o;uniform vec3 u_hi,u_lo;uniform vec4 u_shade;uniform float u_flat,u_al;void main(){if(v_k*u_al<.02)discard;o=u_flat>.5?vec4(u_shade.rgb,u_shade.a*v_k*u_al):vec4(mix(u_lo,u_hi,v_t),v_k*u_al);}`],
  dabs: [`layout(location=0) in vec2 a;layout(location=1) in vec4 b;uniform mat4 u_m;uniform vec4 u_from;uniform float u_half;uniform vec2 u_mask;out float v_g;out float v_a;
    void main(){float d=distance(b.xy,u_from.xy);float s=u_half*(b.z>.5?1.35:1.)*smoothstep(0.,120.,u_from.z-d);gl_Position=u_m*vec4(b.xy+a*s,.2,1.);v_g=b.z;v_a=b.w*smoothstep(u_mask.x,u_mask.y,gl_Position.x/gl_Position.w);}`,
    `in float v_g;in float v_a;out vec4 o;uniform vec3 u_hi,u_lo;uniform float u_al;void main(){o=vec4(mix(u_lo,u_hi,v_g),u_al*v_a*(v_g>.5?.95:.42));}`],
};

/* ---------- shapes ---------- */
function block(out, x0, y0, x1, y1, z0, z1, top = 1) {
  const f = (t, ...v) => { for (const i of [0, 1, 2, 0, 2, 3]) out.push(...v[i], t); };
  f(top, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  f(.52, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);        // south
  f(.34, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);        // east
  f(.78, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]);        // north
  f(.70, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);        // west
}
/* a site plan, for the eye only: long halls without windows, cooling units on the roof, a row of generators between them */
function hall(o, x, y, w, d, z = 17) {
  block(o, x - w / 2, y - d / 2, x + w / 2, y + d / 2, 0, z, .97);
  const n = Math.round(w / 17), m = Math.max(1, Math.round(d / 34));
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = x - w / 2 + (i + .5) * w / n, b = y - d / 2 + (j + .5) * d / m; block(o, a - 4.6, b - 9, a + 4.6, b + 9, z, z + 5, .86); }
}
function campus(side) {
  const o = [];
  if (side <= 160) { hall(o, 0, 14, 118, 66, 15); for (let i = 0; i < 8; i++) block(o, -54 + i * 14, -44, -44 + i * 14, -34, 0, 5, .9); return o; }
  const one = (x, y) => { hall(o, x, y + 72, 232, 84); hall(o, x, y - 72, 232, 84); for (let i = 0; i < 17; i++) block(o, x - 112 + i * 13.4, y - 7, x - 103 + i * 13.4, y + 7, 0, 5, .9); };
  if (side <= 320) one(0, 0); else for (const a of [-150, 150]) for (const b of [-150, 150]) one(a, b);
  return o;
}
function footprints() {
  const o = [];
  for (const d of P.now) for (const rings of d.rings) {
    const flat = [], holes = []; for (const r of rings) { if (flat.length) holes.push(flat.length / 2); flat.push(...r); }
    const t = earcut(flat, holes), z = 15; for (const i of t) o.push(flat[2 * i], flat[2 * i + 1], z, 1);
    for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const a = [r[j], r[j + 1]], b = [r[i], r[i + 1]], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1, s = r === rings[0] ? 1 : 1;
      const tone = .55 - .22 * (nx / l) * s + .18 * (ny / l) * s;                    // light from the northwest
      for (const q of [[a, 0], [b, 0], [b, z], [a, 0], [b, z], [a, z]]) o.push(...q[0], q[1], tone);
    }
  }
  return o;
}
export function segments(lines, z = 0) {                                             // [x,y,x,y,...] lists to pairs of points with the length so far
  const o = []; for (const a of lines) { let l = 0; for (let i = 2; i < a.length; i += 2) { const d = Math.hypot(a[i] - a[i - 2], a[i + 1] - a[i - 1]); o.push(a[i - 2], a[i - 1], z, l, a[i], a[i + 1], z, l += d); } }
  return new Float32Array(o);
}
/* everything within r of a square lot, as one closed line around 0, 0; world units */
export function ringLine(side, r) {
  const h = side / 2, a = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= 18; i++) { const t = (q + i / 18) * Math.PI / 2; a.push((q === 0 || q === 3 ? h : -h) + r * Math.cos(t), (q < 2 ? h : -h) + r * Math.sin(t)); }
  a.push(a[0], a[1]); return a;
}

export function makeScene(canvas) {
  const gl = canvas.getContext('webgl2', {antialias: true, alpha: false, stencil: true, powerPreference: 'high-performance'});
  if (!gl) return null;
  const C = Object.fromEntries(['deep', 'turf', 'town', 'park', 'water', 'zone', 'near1', 'near2', 'near3', 'chalk', 'red', 'shade', 'hall-lo', 'hall-hi', 'old-lo', 'old-hi'].map(n => [n, color('--' + n)]));
  const S = {gl, C, w: 1, h: 1, dpr: 1, cam: {x: 0, y: 0, ppm: .25, pitch: .8, bear: -.3}, shift: [0, 0], mask: [-3, -2.9], box: {x: 0, y: 0, side: 300, z: 0, on: 1}, set: {on: 0, field: null, lots: null},
    rise: 70, shake: 0, t: 0, dabs: {n: 0, from: [0, 0, 0], al: 0}, link: null, path: null, pathTo: 1e9, dotsPer: 1, lines: {}, ghost: null, hover: null, onloss: null};
  const pr = {}, ub = {};
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, HEAD + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s) + src); return s; };
  for (const k in SRC) {
    const p = pr[k] = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, SRC[k][0])); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, SRC[k][1])); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = ub[k] = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  }
  const buf = (data, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
  const vao = set => { const v = gl.createVertexArray(); gl.bindVertexArray(v); set(); gl.bindVertexArray(null); return v; };
  const attr = (i, n, type, stride, off, div = 0, norm = false) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, stride, off); gl.vertexAttribDivisor(i, div); };
  const tex = (data, w, h, kind, mip) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (kind === 'rgba') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  };
  const quad = vao(() => { buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); attr(0, 2, gl.FLOAT, 0, 0); });
  const none = tex(new Uint8Array([255]), 1, 1);
  let land = null, field = none, dots = null, old = null, halls = {}, atOne, atMany, nMany = 0, dabV, dabB, multi;

  /* ---------- data to the graphics card ---------- */
  S.addLand = () => {
    const n = G.rows * G.cols, a = new Uint8Array(4 * n); for (let i = 0; i < n; i++) { a[4 * i] = G.built[i] * 2.55; a[4 * i + 1] = G.wet[i] * 2.55; a[4 * i + 2] = G.mark[i] * 255; a[4 * i + 3] = G.inside[i] * 255; }
    land = tex(a, G.cols, G.rows, 'rgba', true);
    S.lines.power = S.line(P.lines.map(l => l.a)); S.lines.county = S.line(P.counties.flatMap(c => c.rings));
    const f = new Float32Array(footprints()); atOne = buf(new Float32Array([0, 0, 0, 1]), gl.DYNAMIC_DRAW); const still = buf(new Float32Array([0, 0, 0, 1])); atMany = buf(new Float32Array(4 * 400), gl.DYNAMIC_DRAW);
    const mesh = (data, at) => ({n: data.length / 4, v: vao(() => { buf(data); attr(0, 3, gl.FLOAT, 16, 0); attr(1, 1, gl.FLOAT, 16, 12); gl.bindBuffer(gl.ARRAY_BUFFER, at); attr(2, 4, gl.FLOAT, 0, 0, 1); })});
    old = mesh(f, still); for (const s of [150, 300, 600]) halls[s] = mesh(new Float32Array(campus(s)), atOne); halls.many = mesh(new Float32Array(campus(300)), atMany);
    dabB = gl.createBuffer(); dabV = vao(() => { buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); attr(0, 2, gl.FLOAT, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, dabB); attr(1, 4, gl.FLOAT, 0, 0, 1); });
    multi = gl.getExtension('WEBGL_multi_draw');
  };
  S.addPeople = () => {
    const T = 64, tc = Math.ceil(G.cols / T), tr = Math.ceil(G.rows / T), cnt = new Uint16Array(G.people.length), start = new Uint32Array(tc * tr + 1); let s = 20261223;
    const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    for (let r = 0, i = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++, i++) if (G.people[i]) { const n = Math.floor(G.people[i] * G.unit + rnd()); cnt[i] = n; start[(r / T | 0) * tc + (c / T | 0) + 1] += n; }
    for (let i = 0; i < tc * tr; i++) start[i + 1] += start[i];
    const total = start[tc * tr], xy = new Uint16Array(2 * total), both = new Uint32Array(xy.buffer), put = start.slice(), kx = 65535 / G.cols, ky = 65535 / G.rows;
    for (let r = 0, i = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++, i++) for (let n = cnt[i], t = (r / T | 0) * tc + (c / T | 0); n--;) { const k = 2 * put[t]++; xy[k] = (c + rnd()) * kx; xy[k + 1] = (r + rnd()) * ky; }
    for (let t = 0; t < tc * tr; t++) for (let i = start[t + 1] - 1; i > start[t]; i--) { const j = start[t] + (rnd() * (i - start[t] + 1) | 0), q = both[i]; both[i] = both[j]; both[j] = q; }
    const tiles = []; for (let t = 0; t < tc * tr; t++) if (start[t + 1] > start[t]) { const c = t % tc, r = t / tc | 0; tiles.push({s: start[t], n: start[t + 1] - start[t], x0: c * T * G.s - G.W / 2, x1: (c + 1) * T * G.s - G.W / 2, y1: G.H / 2 - r * T * G.s, y0: G.H / 2 - (r + 1) * T * G.s, r, c, lit: false}); }
    dots = {total, tiles, v: vao(() => { buf(xy); attr(0, 2, gl.UNSIGNED_SHORT, 0, 0, 0, true); }), T}; S.people = total;
  };
  S.line = lines => { const a = lines instanceof Float32Array ? lines : segments(lines); const b = buf(a); return {b, n: a.length / 8, v: vao(() => { gl.bindBuffer(gl.ARRAY_BUFFER, b); attr(0, 4, gl.FLOAT, 32, 0, 1); attr(1, 4, gl.FLOAT, 32, 16, 1); })}; };
  S.freeLine = l => { if (l) { gl.deleteBuffer(l.b); gl.deleteVertexArray(l.v); } };
  S.setField = f => { if (field !== none) gl.deleteTexture(field); field = f ? tex(f, G.cols, G.rows) : none; S.set.field = f; for (const t of dots.tiles) { t.lit = false; if (f) for (let r = t.r * dots.T; r < Math.min((t.r + 1) * dots.T, G.rows) && !t.lit; r += 2) for (let c = t.c * dots.T; c < Math.min((t.c + 1) * dots.T, G.cols); c += 2) if (f[r * G.cols + c] <= 205) { t.lit = true; break; } } };
  S.setLots = list => { nMany = list ? list.length : 0; if (!nMany) return; const a = new Float32Array(4 * nMany); list.forEach((l, i) => a.set([l.x, l.y, l.z || 0, 1 / scale(l.y)], 4 * i)); gl.bindBuffer(gl.ARRAY_BUFFER, atMany); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); };
  S.setDabs = list => { S.dabs.n = list ? list.length : 0; if (!S.dabs.n) return; const a = new Float32Array(4 * list.length); list.forEach((l, i) => a.set([l.x, l.y, l.good ? 1 : 0, l.a ?? 1], 4 * i)); gl.bindBuffer(gl.ARRAY_BUFFER, dabB); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); };

  /* ---------- camera ---------- */
  S.resize = (w, h, dpr) => { S.w = w; S.h = h; S.dpr = dpr; const W = Math.round(w * dpr), H = Math.round(h * dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } };
  function look() {
    const {x, y, ppm, pitch, bear} = S.cam, D = S.h / (2 * Math.tan(FOV / 2) * ppm), sp = Math.sin(pitch), cp = Math.cos(pitch), sb = Math.sin(bear), cb = Math.cos(bear);
    const r = [cb, -sb, 0], u = [sb * cp, cb * cp, sp], k = [-sb * sp, -cb * sp, cp], e = [x + k[0] * D, y + k[1] * D, k[2] * D], f = 1 / Math.tan(FOV / 2), a = S.w / S.h, n = D * .12, fa = D * 9 + 3000, [sx, sy] = S.shift;
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], A = (n + fa) / (n - fa), B = 2 * n * fa / (n - fa), re = -dot(r, e), ue = -dot(u, e), ke = -dot(k, e), m = new Float32Array(16);
    for (let i = 0; i < 3; i++) { m[4 * i] = f / a * r[i] - sx * k[i]; m[4 * i + 1] = f * u[i] - sy * k[i]; m[4 * i + 2] = A * k[i]; m[4 * i + 3] = -k[i]; }
    m[12] = f / a * re - sx * ke; m[13] = f * ue - sy * ke; m[14] = A * ke + B; m[15] = -ke;
    S.view = {m, D, e, r, u, k, f, a}; return S.view;
  }
  S.look = look;
  S.project = (x, y, z = 0) => { const {m} = S.view, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * S.w, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 * S.h, w]; };
  S.under = (px, py) => {                                                             // the spot on the ground under a point of the screen
    const {e, r, u, k, f, a} = S.view, vx = (2 * px / S.w - 1 - S.shift[0]) * a / f, vy = (1 - 2 * py / S.h - S.shift[1]) / f, d = [0, 1, 2].map(i => r[i] * vx + u[i] * vy - k[i]);
    if (d[2] > -.02) return null; const t = -e[2] / d[2]; return [e[0] + d[0] * t, e[1] + d[1] * t];
  };

  /* ---------- one frame ---------- */
  const use = k => { gl.useProgram(pr[k]); return ub[k]; };
  const zone = u => { gl.uniform4f(u.u_box, S.box.x, S.box.y, S.box.side / 2 / scale(S.box.y), scale(S.box.y)); gl.uniform1f(u.u_one, S.box.on); gl.uniform1f(u.u_set, S.set.on); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, field); gl.uniform1i(u.u_field, 1); };
  function stroke(l, col, al, wide, {dash = [0, 0], off = [0, 0, 0, 1], upto = 1e9} = {}) {
    if (!l || !l.n || al <= 0) return; const u = ub.line; gl.uniform4f(u.u_col, ...col, al); gl.uniform1f(u.u_wide, wide * S.dpr); gl.uniform2f(u.u_dash, ...dash); gl.uniform4f(u.u_off, ...off); gl.uniform1f(u.u_upto, upto); gl.bindVertexArray(l.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n);
  }
  S.draw = () => {
    const {m, D} = look(), {cam, box, set} = S, W = canvas.width, H = canvas.height, far = Math.max(D * 2.1, 9000), one = 1 / scale(box.y);
    gl.viewport(0, 0, W, H); gl.clearColor(...C.deep, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    if (!land) return;
    let u = use('ground'); gl.uniformMatrix4fv(u.u_m, false, m); gl.uniform2f(u.u_win, G.W, G.H); gl.uniform2f(u.u_view, W, H); gl.uniform2f(u.u_mask, ...S.mask); gl.uniform2f(u.u_mid, cam.x, cam.y); gl.uniform1f(u.u_far, far);
    for (const k of ['deep', 'turf', 'town', 'park', 'water', 'zone']) gl.uniform3f(u['u_' + k], ...C[k]); zone(u); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, land); gl.uniform1i(u.u_land, 0); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    u = use('line'); gl.uniformMatrix4fv(u.u_m, false, m); gl.uniform2f(u.u_view, W, H); gl.uniform2f(u.u_mask, ...S.mask);
    const close = Math.min(1, Math.max(0, (cam.ppm - .012) / .03)), px = 1 / cam.ppm;
    stroke(S.lines.county, C.chalk, .34, 1.1, {dash: [7 * px, 5 * px]}); stroke(S.lines.power, C.red, .35 + .5 * close, .8 + .6 * close);
    if (box.on > .02) {
      const off = [box.x, box.y, 0, 1]; for (const [r, wide, al, dash] of [[1000, 1.3, .55, [9 * px, 6 * px]], [500, 2.4, 1, [0, 0]], [250, 1.6, .85, [9 * px, 5 * px]]]) stroke(S.lines['r' + r], C.near2, al * box.on, wide, {dash, off});
      if (S.link) stroke(S.link, C.red, box.on, 1.6, {dash: [4 * px, 4 * px]});
    }
    if (S.path) stroke(S.path, C.hallhi || C['hall-hi'], .95, 2.2, {dash: [10 * px, 6 * px], upto: S.pathTo});
    if (S.ghost) stroke(S.lines['lot' + box.side], C['hall-hi'], S.ghost.a ?? 1, 2, {off: [S.ghost.x, S.ghost.y, 0, 1 / scale(S.ghost.y)], dash: [6 * px, 4 * px]});
    if (S.hover) stroke(S.lines['lot' + (S.hover.side || box.side)], C['hall-hi'], 1, 2.4, {off: [S.hover.x, S.hover.y, 0, 1 / scale(S.hover.y)]});
    if (S.marks) for (const l of S.marks) stroke(S.lines.lot300, C['hall-hi'], S.marksOn ?? .9, 1.3, {off: [l.x, l.y, 0, 1 / scale(l.y)]});

    if (S.dabs.n && S.dabs.al > 0) { u = use('dabs'); gl.uniformMatrix4fv(u.u_m, false, m); gl.uniform4f(u.u_from, ...S.dabs.from, 0); gl.uniform1f(u.u_half, Math.max(19, 2.1 / cam.ppm)); gl.uniform2f(u.u_mask, ...S.mask); gl.uniform3f(u.u_hi, ...C['hall-hi']); gl.uniform3f(u.u_lo, ...C.chalk); gl.uniform1f(u.u_al, S.dabs.al); gl.bindVertexArray(dabV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, S.dabs.n); }

    gl.bindBuffer(gl.ARRAY_BUFFER, atOne); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([box.x, box.y, box.z, one]));
    u = use('mesh'); gl.uniformMatrix4fv(u.u_m, false, m); gl.uniform3f(u.u_sun, 1.15, -.75, 0); gl.uniform4f(u.u_shade, ...C.shade, .42); gl.uniform2f(u.u_mask, ...S.mask);
    const solid = [[old, 1, 'old', 1], [halls.many, nMany, 'hall', set.on * (S.marks ? 0 : 1)], [halls[box.side], 1, 'hall', box.on]];
    for (const flat of [1, 0]) {
      gl.uniform1f(u.u_flat, flat);
      if (flat) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); } else { gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); }
      for (const [q, n, c, al] of solid) if (n && al > .02) { gl.uniform3f(u.u_lo, ...C[c + '-lo']); gl.uniform3f(u.u_hi, ...C[c + '-hi']); gl.uniform1f(u.u_al, al); gl.bindVertexArray(q.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, n); }
    }
    if (dots) people(m, W, H, far, D); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
  };
  const first = [], many = [];
  function people(m, W, H, far, D) {
    const {cam, box, set} = S, corner = [[0, 0], [S.w, 0], [0, S.h], [S.w, S.h]].map(([a, b]) => S.under(a, b)); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of corner) if (c) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); } if (corner.some(c => !c)) { x0 = cam.x - far; x1 = cam.x + far; y0 = cam.y - far; y1 = cam.y + far; }
    x0 = Math.max(x0, cam.x - far); x1 = Math.min(x1, cam.x + far); y0 = Math.max(y0, cam.y - far); y1 = Math.min(y1, cam.y + far);
    const per = cam.ppm >= .1 ? 1 : cam.ppm >= .05 ? 4 : cam.ppm >= .022 ? 10 : cam.ppm >= .014 ? 25 : 50, u = use('dots'); S.dotsPer = per; let drawn = 0;
    gl.depthMask(false); gl.uniformMatrix4fv(u.u_m, false, m); gl.uniform2f(u.u_win, G.W, G.H); gl.uniform2f(u.u_view, W, H); gl.uniform2f(u.u_mask, ...S.mask); gl.uniform2f(u.u_mid, cam.x, cam.y); gl.uniform1f(u.u_far, far); gl.uniform1f(u.u_w, D);
    gl.uniform3f(u.u_c0, ...C.chalk); gl.uniform3f(u.u_edge, ...C.zone); gl.uniform1f(u.u_base, .62 - .2 * set.on); for (const i of [1, 2, 3]) gl.uniform3f(u['u_c' + i], ...C['near' + i]); gl.uniform1f(u.u_rise, S.rise * Math.min(1, .25 / cam.ppm) * Math.min(1, cam.ppm / .02)); gl.uniform1f(u.u_t, S.t); gl.uniform1f(u.u_shake, S.shake * S.dpr); zone(u); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, land); gl.uniform1i(u.u_land, 0); gl.bindVertexArray(dots.v);
    const size = Math.min(4.6, Math.max(1.15, 1.05 + cam.ppm * 7)) * S.dpr, reach = box.side + 1100;
    for (const lit of [0, 1]) {
      first.length = many.length = 0;
      for (const t of dots.tiles) {
        if (t.x1 < x0 || t.x0 > x1 || t.y1 < y0 || t.y0 > y1) continue;
        if (lit) { if (!(set.on > 0 && t.lit) && !(box.on > 0 && t.x1 > box.x - reach && t.x0 < box.x + reach && t.y1 > box.y - reach && t.y0 < box.y + reach)) continue; first.push(t.s); many.push(t.n); }
        else { first.push(t.s); many.push(Math.ceil(t.n / per)); }
      }
      if (!first.length) continue; gl.uniform1f(u.u_lit, lit); gl.uniform1f(u.u_size, size); for (const n of many) drawn += n;
      if (multi) multi.multiDrawArraysWEBGL(gl.POINTS, new Int32Array(first), 0, new Int32Array(many), 0, first.length); else for (let i = 0; i < first.length; i++) gl.drawArrays(gl.POINTS, first[i], many[i]);
    }
    S.drawn = drawn; gl.depthMask(true);
  }
  S.setSide = side => { for (const r of [250, 500, 1000]) { S.freeLine(S.lines['r' + r]); const k = scale(S.box.y); S.lines['r' + r] = S.line([ringLine(side / k, r / k)]); } S.box.side = side; };
  S.ready = () => { for (const s of [150, 300, 600]) S.lines['lot' + s] = S.line([ringLine(s, 0)]); S.setSide(S.box.side); };
  S.still = (type = 'image/jpeg', q = .9) => { S.draw(); return canvas.toDataURL(type, q); };
  return S;
}
