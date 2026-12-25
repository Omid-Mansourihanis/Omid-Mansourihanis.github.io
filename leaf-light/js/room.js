/* The room: one fragment shader draws a room with a window, the sun, and the shadow of leaves.
   Directions are in the frame of the wall: x to the right when you look out, y out of the window, z up. Meters.
   How the shadow is made:
   - a point in the room is in the sun if the line from it to the sun leaves through the window;
   - that line crosses the foliage at the distance taken from the laser scan, and passes a random pattern of leaves
     that lets exp(-0.4 x meters of foliage) of the light through;
   - the sun is a disc half a degree wide, so every edge is blurred over 0.9% of its distance. */
'use strict';
const Room = (() => {
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 uRes; uniform float uTime, uSunOn, uLeafMix, uLeaf, uDist, uWind, uDay, uDigital, uFov, uShift;
uniform vec3 uSun, uPatch; uniform float uPatchPower;
uniform sampler2D uA, uB, uView, uTree;
out vec4 col;
const float W = 2.35, H = 2.62, WX0 = -1.86, WX1 = .66, WZ0 = .56, WZ1 = 2.26, REVEAL = .2;
const vec3 WARM = vec3(1., .90, .43), COOL = vec3(.735, .725, .90);

float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }

/* ---- furniture: a chair of six boxes ---- */
const int NB = 6;
const vec3 BC[NB] = vec3[NB](vec3(1.14,-1.86,.43), vec3(1.41,-1.86,.72), vec3(.90,-2.09,.195), vec3(.90,-1.63,.195), vec3(1.415,-2.09,.195), vec3(1.415,-1.63,.195));
const vec3 BH[NB] = vec3[NB](vec3(.29,.28,.035), vec3(.022,.27,.30), vec3(.019,.019,.195), vec3(.019,.019,.195), vec3(.019,.019,.195), vec3(.019,.019,.195));
float box(vec3 o, vec3 d, vec3 c, vec3 h, out vec3 n){
  vec3 m = 1./d, k = abs(m)*h, a = -m*(o-c), t1 = a-k, t2 = a+k;
  float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z);
  if (tn > tf || tf < 0.) return -1.;
  n = -sign(d)*step(t1.yzx, t1.xyz)*step(t1.zxy, t1.xyz); return tn; }

/* ---- leaves: share of the light that passes, for a disc of radius r (m) at the point q (m) of the foliage ---- */
float openness(vec2 q, float lod, float lev){
  vec4 a = textureLod(uA, q, lod), b = textureLod(uB, q, lod);
  float i = floor(lev), f = lev - i;
  float v[8] = float[8](a.r, a.g, a.b, a.a, b.r, b.g, b.b, b.a);
  int k = int(clamp(i, 0., 6.)); return mix(v[k], v[k+1], clamp(lev - float(k), 0., 1.)); }
float leaves(vec2 q, float r, float lev, float wind){
  float t = uTime, s = 0.; const int N = 13;
  vec2 sw = vec2(sin(t*.83) + .5*sin(t*1.9+1.3) + .25*sin(t*3.7), .5*sin(t*1.1+.7) + .3*sin(t*2.6)) * .018 * wind;
  q += .010*wind*vec2(noise(q*3.1 + t*.9) - .5, noise(q*3.1 - t*.8 + 7.) - .5) * 2.;
  float lod = clamp(log2(max(r*2.1/sqrt(float(N)) * 256., 1.)), 0., 8.);
  for (int i = 0; i < N; i++){
    float a = float(i)*2.39996 , w = sqrt((float(i)+.5)/float(N)); vec2 o = r*w*vec2(cos(a), sin(a)), z = q + o;
    s += openness((z + sw)*.25, lod, lev) * openness((mat2(.80,.60,-.60,.80)*z*1.13 + sw*.6 + 1.7)*.25, lod, lev) * openness((mat2(.28,-.96,.96,.28)*z*.91 - sw*.8 + 3.1)*.25, lod, lev);
  }
  return s/float(N); }

float edge(float x, float a, float b, float w){ return smoothstep(a-w, a+w, x) * (1.-smoothstep(b-w, b+w, x)); }
/* sunlight that arrives at a point: window opening, bars, leaves */
float sunAt(vec3 P){
  if (uSunOn < .003 || uSun.y < .02) return 0.;
  float t = -P.y/uSun.y; if (t < 0.) return 0.;
  vec3 Q = P + uSun*t, O = P + uSun*(t + REVEAL/uSun.y), M = P + uSun*(t + .5*REVEAL/uSun.y);
  float w = .002 + t*.0047;
  float l = edge(Q.x, WX0, WX1, w) * edge(Q.z, WZ0, WZ1, w) * edge(O.x, WX0+.05, WX1-.05, w) * edge(O.z, WZ0+.05, WZ1-.05, w);
  if (l < .004) return 0.;
  float mx = .5*(WX0+WX1); l *= 1. - edge(M.x, mx-.022, mx+.022, w); l *= 1. - edge(M.z, 1.72, 1.755, w);
  vec3 n; if (P.x > -1.6 && P.y < -1.2){ float free = 0.; vec3 e1 = normalize(vec3(uSun.y, -uSun.x, 0.)), e2 = cross(uSun, e1);
    for (int k = 0; k < 4; k++){ float g = float(k)*2.4 + 6.283*hash(gl_FragCoord.xy), q = .0045*sqrt((float(k)+.5)*.25); vec3 s = normalize(uSun + q*(cos(g)*e1 + sin(g)*e2)); bool b = false;
      for (int i = 0; i < NB; i++) if (box(P + s*.004, s, BC[i], BH[i], n) > 0.){ b = true; break; } if (!b) free += .25; }
    l *= free; if (l < .004) return 0.; }
  if (uLeafMix > .003){
    vec3 F = Q + uSun*uDist; vec3 e = normalize(vec3(uSun.y, -uSun.x, 0.));
    vec2 q = vec2(dot(F, e) + uSun.x*3., F.z*1.02);
    l *= mix(1., leaves(q, (t + uDist)*.0047, uLeaf, uWind), uLeafMix);
  }
  return l*uSunOn; }

/* what the window sees, from the lines of sight of the Window NVP page */
vec3 outside(vec2 uv){
  vec2 px = vec2(41., 25.), q = uv + (vec2(noise(uv*px*1.1), noise(uv*px*1.1 + 9.)) - .5)/px*1.2 + (vec2(noise(uv*px*4.), noise(uv*px*4. + 5.)) - .5)/px*.5;
  vec4 k = texture(uView, q); float sky = max(0., 1. - k.r - k.g - k.b);
  float m = max(max(k.r, k.g), max(k.b, sky)); vec3 c;
  float el = 1. - uv.y;
  if (m == sky) c = mix(vec3(.93, .94, .99), vec3(.66, .76, .97), el);
  else if (m == k.r){ vec2 z = uv*vec2(1.5, 1.) + .004*uWind*vec2(sin(uTime*.9 + uv.x*9.), sin(uTime*1.3 + uv.y*7.)); float n = .5*openness(z*.55, 1.6, 3.6) + .3*openness(z*1.15 + .37, 1.2, 2.6) + .2*noise(uv*vec2(9., 6.)); c = mix(vec3(.10, .27, .17), vec3(.55, .72, .33), smoothstep(.12, .72, n)*(.72 + .28*el)); }
  else if (m == k.g) c = mix(vec3(.62, .60, .70), vec3(.72, .70, .78), step(.5, fract(uv.x*13.))*.35 + .3);
  else c = mix(vec3(.70, .66, .62), vec3(.62, .66, .50), noise(uv*30.));
  return c * mix(.34, 1.75, uDay); }

vec3 shade(vec3 P, vec3 n, vec3 alb, float ao){
  vec3 C = vec3(.5*(WX0+WX1), 0., 1.5), L = C - P; float d2 = dot(L, L); L /= sqrt(d2);
  float sky = max(dot(n, L), 0.)*max(L.y, 0.)*4.28/(d2 + 1.6);
  vec3 B = uPatch - P; float b2 = dot(B, B); float bounce = uPatchPower*(.35 + .65*max(dot(n, normalize(B)), 0.))/(b2 + 1.3);
  if (n.z < 0.) sky *= .5; vec3 e = COOL*(.98 + 1.15*sky)*mix(.26, 1., uDay)*ao + WARM*bounce*ao;
  float s = max(dot(n, uSun), 0.); if (s > 0.) e += WARM*3.7*s*sunAt(P);
  return alb*e; }

void main(){
  vec2 f = (gl_FragCoord.xy - .5*uRes)/uRes.y; f.x += uShift*uRes.x/uRes.y;
  vec3 o = vec3(.10, -4.9, 1.56), d = normalize(vec3(f.x*uFov, 1., (f.y - .115)*uFov));
  if (abs(d.x) < 1e-5) d.x = 1e-5; if (abs(d.z) < 1e-5) d.z = 1e-5;
  /* room planes */
  float tx = (d.x > 0. ? W - o.x : -W - o.x)/d.x, tz = (d.z > 0. ? H - o.z : -o.z)/d.z, ty = -o.y/d.y;
  float t = min(min(tx, tz), ty); vec3 n = t == ty ? vec3(0,-1,0) : t == tx ? vec3(-sign(d.x),0,0) : vec3(0,0,-sign(d.z));
  vec3 P = o + d*t, c; float ao = 1.; vec3 alb = vec3(.86, .85, .90);
  vec3 bn, hn; int hit = -1; for (int i = 0; i < NB; i++){ float b = box(o, d, BC[i], BH[i], bn); if (b > 0. && b < t){ t = b; hn = bn; hit = i; } }
  if (hit >= 0){ P = o + d*t; alb = vec3(.86, .34, .24); c = shade(P + hn*.002, hn, alb, hit < 2 ? 1. : .8); }
  else if (n.y < 0. && P.x > WX0 && P.x < WX1 && P.z > WZ0 && P.z < WZ1){
    /* the opening: reveal, frame, glass */
    vec3 G = P + d*(REVEAL/d.y);
    if (G.x < WX0 || G.x > WX1 || G.z < WZ0 || G.z > WZ1){
      float a = G.x < WX0 ? (WX0-P.x)/d.x : G.x > WX1 ? (WX1-P.x)/d.x : 1e9, b = G.z < WZ0 ? (WZ0-P.z)/d.z : G.z > WZ1 ? (WZ1-P.z)/d.z : 1e9;
      vec3 Rn = a < b ? vec3(-sign(d.x),0,0) : vec3(0,0,-sign(d.z)); vec3 R = P + d*min(a, b);
      float s = max(dot(Rn, uSun), 0.); c = vec3(.90,.89,.94)*(COOL*mix(.3, 1.25, uDay) + (s > 0. ? WARM*1.6*s*sunAt(vec3(R.xy - vec2(0,.02), R.z) + Rn*.01) : vec3(0)));
    } else {
      float mx = .5*(WX0+WX1); vec2 g = G.xz;
      bool bar = g.x < WX0+.05 || g.x > WX1-.05 || g.y < WZ0+.05 || g.y > WZ1-.05 || abs(g.x-mx) < .022 || abs(g.y-1.737) < .017;
      if (bar) c = vec3(.95,.94,.97)*mix(.25, 1.0, uDay);
      else c = outside(vec2((g.x-WX0-.05)/(WX1-WX0-.1), 1. - (g.y-WZ0-.05)/(WZ1-WZ0-.1)));
    }
  } else {
    if (n.z > 0.){ /* floor boards */
      float k = P.x/.19, id = floor(k), seam = smoothstep(.0, .035, min(fract(k), 1.-fract(k))); alb = mix(vec3(.62,.55,.60), vec3(.71,.64,.67), hash(vec2(id, 3.)))*mix(.72, 1., seam)*(.96 + .08*noise(vec2(P.x*30., P.y*2.2 + id*7.)));
      vec2 s = (P.xy - vec2(1.16,-1.86))/vec2(.42,.42); ao = 1. - .45*exp(-dot(s,s)*1.4); }
    else if (n.z < 0.) alb = vec3(.90, .89, .95);
    else if (P.z < .085) alb = vec3(.95,.94,.98);
    float corner = min(min(W-abs(P.x) + (abs(n.x) > .5 ? 9. : 0.), (n.y < 0. ? 9. : -P.y)), min(H-P.z + (n.z < 0. ? 9. : 0.), P.z + (n.z > 0. ? 9. : 0.)));
    ao *= mix(.86, 1., smoothstep(0., .7, corner));
    c = shade(P + n*.002, n, alb, ao);
    /* the digital shadow: a projected patch on the wall beside the window with the shadow of a small tree */
    if (n.y < 0. && uDigital > .003){
      vec2 q = vec2(P.x - 1.53, P.z - 1.62); float r = max(abs(q.x)/.72, abs(q.y)/.80); float light = 1. - smoothstep(.88, 1., r);
      if (light > 0.){
        float w = uWind, up = q.y/.80*.5 + .5, bend = (sin(uTime*.9) + .45*sin(uTime*2.1+1.))*.022*w*up*up;
        vec2 z = q - vec2(bend, 0.) - .016*w*up*(vec2(noise(q*5. + uTime*.9), noise(q*5. - uTime*.8 + 7.)) - .5) - .006*w*up*(vec2(noise(q*17. + uTime*2.3), noise(q*17. - uTime*2.1 + 3.)) - .5);
        c += vec3(1.,.95,.80)*.92*light*textureLod(uTree, vec2(z.x/.72*.5 + .5, .5 - z.y/.80*.5), .8).r*uDigital; }
    }
  }
  float top = max(c.r, max(c.g, c.b)); c = mix(1. - exp(-c*1.5), c*(1. - exp(-top*1.5))/max(top, 1e-4), .42); c += (hash(gl_FragCoord.xy + fract(uTime)) - .5)/255.;
  col = vec4(c, 1.); }`;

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

let gl, prog, U = {}, canvas, raf = 0, visible = true, still = false, t0 = 0, last = 0, clock = 0, tex = {}, ok = false;
const cur = {sunOn: 0, leafMix: 0, leaf: 3, dist: 10, wind: 1, day: 1, digital: 0, sun: [0, .7, .7]}, aim = {...cur, sun: [0, .7, .7]};

function init(cv){
  canvas = cv; gl = cv.getContext('webgl2', {antialias: false, alpha: false, preserveDrawingBuffer: false}); if (!gl) return false;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); }
  catch (e){ console.error(e); return false; }
  gl.useProgram(prog); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uRes','uTime','uSunOn','uLeafMix','uLeaf','uDist','uWind','uDay','uDigital','uFov','uShift','uSun','uPatch','uPatchPower','uA','uB','uView','uTree']) U[n] = gl.getUniformLocation(prog, n);
  const lv = leafLevels(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  [0, 1].forEach(j => { const m = new Uint8Array(PX*PX*4); for (let i = 0; i < PX*PX; i++) for (let k = 0; k < 4; k++) m[4*i+k] = lv[4*j+k][i];
    const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + j); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, PX, PX, 0, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); });
  gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1); gl.uniform1i(U.uView, 2); gl.uniform1i(U.uTree, 3);
  { const [m, w, h] = tree(), x = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, m); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v); }
  tex.view = gl.createTexture(); setView('6'.repeat(1025)); still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  new ResizeObserver(() => draw(true)).observe(cv); new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible) go(); }).observe(cv);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ok = false; cancelAnimationFrame(raf); }); cv.addEventListener('webglcontextrestored', () => location.reload());
  ok = true; go(); return true; }

/* classes of the lines of sight: 1 trees, 2 low plants, 3 water, 4 building, 5 ground, 6 sky, 7 far, 0 other */
function setView(s){ const w = 41, h = s.length/w, m = new Uint8Array(w*h*4); for (let i = 0; i < w*h; i++){ const k = s[i]; m[4*i] = k === '1' ? 255 : 0; m[4*i+1] = k === '4' ? 255 : 0; m[4*i+2] = '2350'.includes(k) ? 255 : 0; m[4*i+3] = 255; }
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.view); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, m);
  for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR],[gl.TEXTURE_MAG_FILTER, gl.LINEAR],[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v); go(); }

const level = L => { for (let i = 0; i < 7; i++) if (L <= LEVELS[i+1]) return i + Math.max(0, (L - LEVELS[i])/(LEVELS[i+1] - LEVELS[i])); return 7; };
/* where the middle of the window's light lands, for the light that bounces off the patch */
function patch(s){ const c = [-.6, 0, 1.41], W = 2.35; if (s[1] < .02) return [c, 0]; let t = c[2]/Math.max(s[2], .02); const tx = s[0] > 0 ? (c[0]+W)/s[0] : s[0] < 0 ? (c[0]-W)/s[0] : 1e9; t = Math.min(t, tx, 5/s[1]); return [[c[0]-s[0]*t, -s[1]*t, c[2]-s[2]*t], 1]; }

function draw(force){
  if (!ok) return; const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, r.width > 1100 ? 1.25 : 1.5)*scale, w = Math.max(2, Math.round(r.width*dpr)), h = Math.max(2, Math.round(r.height*dpr));
  if (canvas.width !== w || canvas.height !== h){ canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h); const a = w/h, [pc, pw] = patch(cur.sun), pass = cur.leafMix*Math.exp(-K*cur.leaf) + 1 - cur.leafMix;
  gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uTime, clock); gl.uniform1f(U.uSunOn, cur.sunOn); gl.uniform1f(U.uLeafMix, cur.leafMix); gl.uniform1f(U.uLeaf, level(cur.leaf)); gl.uniform1f(U.uDist, cur.dist);
  gl.uniform1f(U.uWind, still ? 0 : cur.wind); gl.uniform1f(U.uDay, cur.day); gl.uniform1f(U.uDigital, cur.digital); gl.uniform3fv(U.uSun, cur.sun); gl.uniform3fv(U.uPatch, pc); gl.uniform1f(U.uPatchPower, pw*cur.sunOn*pass*.62);
  gl.uniform1f(U.uFov, a > 1.05 ? 1.17 : 1.17 + (1.05 - a)*.42); gl.uniform1f(U.uShift, Room.shift || 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
function tick(ms){ raf = 0; if (!ok || !visible || document.hidden) return; const dt = Math.min(.1, (ms - last)/1000 || 0); last = ms; let moving = false;
  const e = still ? 1 : 1 - Math.exp(-dt*7); for (const k of ['sunOn','leafMix','leaf','dist','wind','day','digital']){ const d = aim[k] - cur[k]; if (Math.abs(d) > .002){ cur[k] += d*e; moving = true; } else cur[k] = aim[k]; }
  for (let i = 0; i < 3; i++){ const d = aim.sun[i] - cur.sun[i]; if (Math.abs(d) > .0004){ cur.sun[i] += d*(still ? 1 : 1 - Math.exp(-dt*12)); moving = true; } } const n = Math.hypot(...cur.sun) || 1; cur.sun = cur.sun.map(v => v/n);
  if (!still){ slow = dt > .045 ? slow + 1 : Math.max(0, slow - 1); if (slow > 12 && scale > .45){ scale *= .75; slow = 0; } }
  clock += dt; if (moving || !still || force1){ force1 = false; draw(); } if (moving || (!still && (cur.sunOn*cur.leafMix > .003 || cur.digital > .003))) raf = requestAnimationFrame(tick); }
let force1 = true, scale = 1, slow = 0; /* a slow graphics card gets a smaller picture */
function go(){ force1 = true; if (ok && !raf){ last = performance.now(); raf = requestAnimationFrame(tick); } }
return {init, setView, set(o){ Object.assign(aim, o); go(); }, jump(o){ Object.assign(aim, o); Object.assign(cur, o); cur.sun = [...aim.sun]; go(); }, freeze(t){ clock = t; still = true; go(); }, shift: 0};
})();
