/* Lift a neighborhood: the model. Raw WebGL2, no library besides earcut for triangles.
   Units are feet, x east, y north, z up. Everything sent to the graphics card is measured from the point the camera looks at. */
(function (root) {
'use strict';
const PI = Math.PI, CS = 8000, PAD = 5;
const lin = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => Math.pow(v / 255, 2.2)); };
const mul3 = (c, k) => c.map(v => v * k);
const srgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255); };

/* ---------- the light ---------- */
const LOOK = {
  sunAz: 246, sunEl: 26, sun: mul3(lin('#ffcf90'), 4.6), skyL: mul3(lin('#a2a3cf'), 1.05), gnd: mul3(lin('#cf9b8e'), .62),
  hzW: '#ffe9cc', hzE: '#e2d8e8', zen: '#b3bcdf', exp: .6,
  wall: '#f6ecd9', roof: '#f1e6d3', pad: '#a99c9b', park: '#7b8a70', street: '#85798f', water: '#5f78a6', board: '#a3989a', tree: '#74845f',
  brass: '#d9a441', lay0: '#e6d8c8', lay1: '#b9a59c', floor: '#465080'
};

/* ---------- small matrix helpers, column by column ---------- */
function mulM(a, b) { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* ---------- shaders ---------- */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
`;
const PLACE = `
uniform sampler2D uB; uniform vec4 uCell, uLift, uFocus, uPlane; uniform float uGrow;
float up(vec2 p){ return uLift.x + dot(p-uPlane.zw, uPlane.xy); }
layout(location=0) in vec2 aP; layout(location=1) in uvec2 aZB; layout(location=2) in vec2 aN; layout(location=3) in uvec2 aK; layout(location=4) in uvec2 aHU;
vec4 state; float zown;
vec3 place(){
  vec2 p = uCell.xy + aP*uCell.z; state = texelFetch(uB, ivec2(int(aZB.y)&255, int(aZB.y)>>8), 0);
  float H = float(aHU.x), far = smoothstep(uFocus.z, uFocus.w, distance(p, uFocus.xy)), grow = mix((1.-far)*uGrow, 1., smoothstep(70., 100., H));
  if (aK.x > 1u) grow = 1.;
  if (uCell.w > .5) grow = 1.;
  zown = float(aZB.x)*grow;
  return vec3(p, zown + state.r*up(p) + state.g*uLift.y + state.b*uLift.z);
}`;
const AIR = `
uniform vec3 uEye, uSunD, uSunC, uSkyC, uGndC, uHzW, uHzE, uZen; uniform vec4 uHz; uniform float uExp, uRaw;
vec3 skyS(vec3 d){ float s = clamp(dot(normalize(d.xy+1e-6), normalize(uSunD.xy))*.5+.5, 0., 1.); vec3 h = mix(uHzE, uHzW, pow(s,1.3)); return mix(h, uZen, 1.-exp(-max(d.z,0.)*3.2)); } // as seen on screen
vec3 sky(vec3 d){ return pow(skyS(d), vec3(2.2))*1.9; }
vec3 air(vec3 c, vec3 P){ vec3 v = P-uEye; float L = length(v), t = 1.-exp(-pow(max(L-uHz.x,0.)*uHz.y, uHz.w)); return mix(c, skyS(vec3(v.xy,0.)), t*uHz.z); }
vec3 tone(vec3 c){ if (uRaw > 0.) return pow(clamp(c*uRaw,0.,1.), vec3(1./2.2)); c *= uExp; c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.), vec3(1./2.2)); }
`;
const LIGHT = AIR + `
uniform mat4 uSh; uniform vec4 uShK, uShR, uHtK; uniform vec3 uLr, uLu; uniform sampler2DShadow uShT; uniform sampler2D uShD, uHt;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec2 vogel(int i, float n, float a){ float r = sqrt((float(i)+.5)/n), t = float(i)*2.39996323+a; return r*vec2(cos(t),sin(t)); }
float shade(vec3 P, vec3 N){ // soft shadow: wider the farther the thing that casts it. The receiving surface is taken as a plane, so it never shades itself
  vec3 q = (uSh*vec4(P+N*uShK.w,1.)).xyz; vec2 e = abs(q.xy-.5)*2.; float edge = smoothstep(.9,1.,max(e.x,e.y)); if (edge >= 1. || q.z >= 1.) return 1.;
  float a = ign(gl_FragCoord.xy)*6.2832, zb = 0., nb = 0.; q.z -= uShR.z; vec2 g = clamp(vec2(dot(N,uLr),dot(N,uLu))/max(dot(N,uSunD),.08),-6.,6.)/uShK.z;
  for (int i=0;i<12;i++){ float f = (float(i)+.4)/12., r = uShR.x*f*f, t = float(i)*2.39996323+a; vec2 o = r*vec2(cos(t),sin(t)); float d = texture(uShD, q.xy+o*uShK.xy).r, D = q.z+dot(g,o)-d; if (D > 0. && D*uShK.z*.10 >= r-uShR.y*2.){ zb += D; nb += 1.; } } // only what is far enough away to blur this wide
  if (nb < .5) return 1.;
  float w = clamp(zb/nb*uShK.z*.10, uShR.y, uShR.x), s = 0.;
  for (int i=0;i<16;i++){ vec2 o = vogel(i,16.,a)*w; s += texture(uShT, vec3(q.xy+o*uShK.xy, q.z+dot(g,o))); }
  return mix(s/16., 1., edge);
}
float high(vec2 p, float r){ float v = textureLod(uHt, (p-uHtK.xy)*uHtK.z+.5, log2(max(r*uHtK.w,1.))).r; return v*v*1500.; }
float occl(vec2 p, float z, vec3 N){
  float t = 0.; vec4 w = vec4(.30,.32,.30,.24); float r = 16.;
  for (int i=0;i<4;i++){ t += clamp((high(p+N.xy*r*.95, r)-z)/r, 0., 1.7)*w[i]; r *= 2.4; }
  return exp(-t);
}
uniform vec4 uFarK; uniform sampler2D uFar, uLoad; uniform vec2 uView;
vec3 town(vec3 c, vec3 P, float f){ // the flat picture of the city: far away, and wherever the model is still missing
  f = max(f, 1.-texelFetch(uLoad, clamp(ivec2(floor((P.xy+uView)/8000.)), ivec2(0), ivec2(15,23)), 0).r); if (f <= 0.) return c;
  vec3 t = vec3(1.10,1.14,1.15)*pow(texture(uFar,vec2(0.,1.)+(P.xy-uFarK.xy)*uFarK.z*vec2(1.,-uFarK.w)).rgb,vec3(2.2))/.385 + vec3(.05,.048,.046)*min(1.,length(P-uEye)/30000.); // a little lighter, since from low down one also sees walls
  return mix(c, t, f); }
uniform vec4 uDim; vec3 hush(vec3 c, float k){ return c*mix(vec3(1.), vec3(.50,.55,.78), uDim.x*k); }
vec3 light(vec3 alb, vec3 P, vec3 N, float z, float sun){
  float nl = dot(N,uSunD), s = nl > 0. ? nl*shade(P,N)*sun : 0.;
  return alb*(uSunC*s + mix(uGndC,uSkyC,N.z*.5+.5)*occl(P.xy,z,N));
}
`;
const SRC = {
/* buildings, blocks, parks */
cell: [PLACE + `
uniform mat4 uVP; out vec3 vP; out vec3 vZ; flat out vec3 vN; flat out uvec2 vK; flat out vec4 vS;
void main(){ vec3 p = place(); vP = p; vZ = vec3(zown, float(aHU.x), float(aHU.y)); vK = aK; vS = state; vN = (aK.x==0u||aK.x==4u) ? vec3(aN,0.) : vec3(0.,0.,1.); gl_Position = uVP*vec4(p,1.); }`,
LIGHT + `
uniform vec3 uWall, uRoof, uPad, uPark; in vec3 vP; in vec3 vZ; flat in vec3 vN; flat in uvec2 vK; flat in vec4 vS; out vec4 o;
float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
void main(){
  float r = float(vK.y)/255.; vec3 N = normalize(vN), a, glow = vec3(0.); float sun = 1.;
  if (vK.x == 0u){
    a = uWall*(.93+.12*r); vec2 c = vec2(vZ.z/16., (vZ.x-1.)/12.), f = fwidth(c); float v = 1.-smoothstep(.22,.55,max(f.x,f.y));
    if (v > 0.){ vec2 g = fract(c), w = smoothstep(vec2(.24,.26)-f,vec2(.24,.26)+f,g)*(1.-smoothstep(vec2(.74,.80)-f,vec2(.74,.80)+f,g)); float m = w.x*w.y*v*step(0.,c.y)*step(c.y*12.+6.,vZ.y); float lit = step(.80, h2(floor(c)+float(vK.y)*7.+floor(vP.xy*0.)));
      a = mix(a, a*vec3(.42,.40,.50), m); glow = vec3(1.0,.62,.28)*m*lit*.9; }
  } else if (vK.x == 1u) a = uRoof*(.86+.22*r);
  else if (vK.x == 3u) a = uPark; else if (vK.x == 4u) a = uPad*.8; else a = uPad;
  float in_ = max(vS.r*(1.-uDim.y), max(vS.g, vS.b));
  vec3 c = hush(light(a, vP, N, vZ.x, sun) + glow, 1.-in_);
  o = vec4(air(tone(c),vP), 1.);
}`],
cellDepth: [PLACE + `uniform mat4 uSh2; void main(){ gl_Position = uSh2*vec4(place(),1.); }`, `out vec4 o; void main(){ o = vec4(1.); }`],
cellHigh: [PLACE + `uniform vec4 uHtK; out float vH; void main(){ vec3 p = place(); vH = zown; vec2 q = (p.xy-uHtK.xy)*uHtK.z*2.; gl_Position = vec4(q, 1.-2.*clamp(zown/1600.,0.,1.), 1.); }`, `in float vH; out vec4 o; void main(){ o = vec4(sqrt(clamp(vH,0.,1500.)/1500.)); }`],
/* the flat ground: board, streets, water. Drawn in order, without depth */
flat: [`layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uCell, uPlane; uniform float uZ; out vec3 vP; out vec2 vW; void main(){ vec2 p = uCell.xy+aP*uCell.z; vP = vec3(p,uZ+dot(p-uPlane.zw,uPlane.xy)); vW = aP*uCell.z; gl_Position = uVP*vec4(vP,1.); }`,
LIGHT + `
uniform vec3 uCol; uniform vec4 uFocus; uniform int uKind; uniform float uIn; in vec3 vP; in vec2 vW; out vec4 o;
vec2 rip(vec2 p){ vec2 g = vec2(0.); float a = .55, k = .011; mat2 m = mat2(.8,.6,-.6,.8); for (int i=0;i<4;i++){ p = m*p; g += a*cos(p.yx*k+vec2(1.3,2.1)*float(i)+sin(p*k*.73)*1.4); k *= 1.93; a *= .62; } return g; }
void main(){
  vec3 N = vec3(0.,0.,1.), c;
  if (uKind == 2){ // water
    vec3 V = normalize(vP-uEye); float L = length(vP-uEye); vec2 w = rip(vW)*(.055*exp(-L/26000.)+.004); N = normalize(vec3(-w,1.)); vec3 R = reflect(V,N); R.z = abs(R.z);
    float F = .03+.97*pow(1.-max(dot(-V,N),0.),4.); vec3 amb = uSkyC*occl(vP.xy,0.,vec3(0.,0.,1.)); float s = shade(vP,vec3(0.,0.,1.));
    c = uCol*(uSunC*uSunD.z*s+amb)*(1.-F) + sky(R)*F*.95; c += uSunC*pow(max(dot(R,uSunD),0.),90.)*s*.5;
  } else { c = light(uCol, vP, N, uZ0(), 1.); if (uKind == 1 && uFarK.w > 0.) c = town(c, vP, smoothstep(uFocus.z*.92,uFocus.w,distance(vP.xy,uFocus.xy)));}
  o = vec4(air(tone(hush(c,1.-uIn)),vP), 1.);
}`.replace('uZ0()', '0.')],
/* the sheet edge of the piece and of the hole it leaves */
slab: [`layout(location=0) in vec2 aP; layout(location=1) in vec2 aD; layout(location=2) in vec2 aN; uniform mat4 uVP; uniform vec4 uCell, uSlab, uPlane; out vec3 vP; out vec3 vQ; flat out vec3 vN;
void main(){ vec2 p = uCell.xy+aP; float z = uSlab.x - aD.y*uSlab.y + dot(p-uPlane.zw,uPlane.xy); vP = vec3(p,z); vQ = vec3(aD.x, aD.y*uSlab.y, aD.y); vN = uSlab.z > 0. ? vec3(aN*uSlab.z,0.) : vec3(aN*uSlab.z,0.); gl_Position = uVP*vec4(vP,1.); }`,
LIGHT + `
uniform vec4 uSlab; uniform vec3 uLay0, uLay1; in vec3 vP; in vec3 vQ; flat in vec3 vN; out vec4 o;
void main(){ vec3 N = normalize(vN); float n = 6., k = vQ.z*n, f = fwidth(k), i = floor(k), g = fract(k); vec3 a = mix(uLay0, uLay1, mod(i,2.))*(1.-.05*i);
  float ln = max(1.-smoothstep(0.,.10+f,g), smoothstep(.93-f,1.,g)); a *= 1.-.45*ln*(1.-smoothstep(.3,.9,f));
  float nl = max(dot(N,uSunD),0.), s = nl > 0. ? nl*shade(vP,N) : 0.; float in_ = uSlab.z < 0. ? 1. : 0.;
  float ao = in_ > .5 ? mix(1.,.30,smoothstep(0.,1.,vQ.z)) : mix(.9,.55,vQ.z);
  vec3 c = a*(uSunC*s + mix(uGndC,uSkyC,.5)*ao); o = vec4(air(tone(hush(c,in_)),vP), 1.); }`],
slabFlat: [`layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uCell, uSlab, uPlane; out vec3 vP; void main(){ vec2 p = uCell.xy+aP; vP = vec3(p, uSlab.x-uSlab.y+dot(p-uPlane.zw,uPlane.xy)); gl_Position = uVP*vec4(vP,1.); }`,
LIGHT + `
uniform vec4 uSlab, uTxt, uTxtR; uniform vec3 uCol; uniform sampler2D uTx; in vec3 vP; out vec4 o;
void main(){ vec3 c; if (uSlab.z > 0.){ c = light(uCol, vP, vec3(0.,0.,1.), 0., 1.); if (uFarK.w > 0.) c = town(c, vP, 0.); c = hush(c, uDim.y); }
  else { vec3 a = uCol; if (uTxt.w > 0.){ vec2 d = vP.xy-uTxt.xy, q = vec2(dot(d,uTxtR.xy), dot(d,uTxtR.zw)); q = q*uTxt.zw+.5; if (all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(1.)))) a = mix(a, vec3(.62,.56,.62), .62*texture(uTx,vec2(q.x,1.-q.y)).a); }
    float s = shade(vP, vec3(0.,0.,1.)); c = hush(a*(uSunC*uSunD.z*s + uSkyC*.70), 1.); }
  o = vec4(air(tone(c),vP), 1.); }`],
slabDepth: [`layout(location=0) in vec2 aP; layout(location=1) in vec2 aD; uniform mat4 uSh2; uniform vec4 uCell, uSlab, uPlane; void main(){ vec2 p = uCell.xy+aP; gl_Position = uSh2*vec4(p, uSlab.x-aD.y*uSlab.y+dot(p-uPlane.zw,uPlane.xy), 1.); }`, `out vec4 o; void main(){ o = vec4(1.); }`],
mask: [`layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uCell, uPlane; uniform float uZ; void main(){ vec2 p = uCell.xy+aP; gl_Position = uVP*vec4(p, uZ+dot(p-uPlane.zw,uPlane.xy), 1.); }`, `out vec4 o; void main(){ o = vec4(0.); }`],
/* threads: one instance each */
thread: [`
layout(location=0) in vec2 aT; layout(location=1) in vec4 aAB; layout(location=2) in vec4 aQ; // along, side | upper x y, lower x y | quality, breaking point, two random numbers
layout(location=3) in vec2 aE; // direction from the piece outward
uniform mat4 uVP; uniform vec4 uCell, uThr, uPx, uPlane; uniform float uZt, uWide, uOn[7]; uniform int uSide; uniform vec3 uSilk[7], uEye; out vec3 vC; out float vA; out vec3 vP; out float vT;
vec3 curve(float t){
  vec2 up = uCell.xy+aAB.xy, lo = uCell.xy+aAB.zw; float pull = uThr.x, h = uZt + dot(up-uPlane.zw,uPlane.xy), rnd = aQ.z, br = aQ.y, hem = uThr.z*uWide; lo += aE*uThr.z*(uWide-1.);
  vec3 A = vec3(up - aE*hem, h+7.), E = vec3(up + aE*3., h+6.), B = vec3(lo, 7.);
  float ta = clamp((pull-br)/.035, 0., 1.); ta = ta*ta*(3.-2.*ta); // 0 whole, 1 fully sprung back
  float arch = uThr.w*uWide*(1.-smoothstep(0.,.12,pull))*(.7+.6*rnd);
  if (t < .12) return mix(A, E, t/.12);
  bool upper = t < 2.; if (!upper) t -= 2.; // the lower ribbon carries 2 + t
  float s = (t-.12)/.88; float len = distance(E,B), slack = clamp((br-pull)/max(br,.05),0.,1.);
  vec3 P = mix(E, B, s); P.z += arch*4.*s*(1.-s); P.xy += aE*(4.*s*(1.-s))*min(len*.10*slack, 90.)*(.4+rnd);
  if (br > 1.5 || pull <= br) return P;
  float keep = min(.46, uThr.y*(.35+.65*aQ.w)/max(len,1.)), low = min(.40, uThr.y*(.25+.5*rnd)/max(len,1.)); // what is left on either side
  if (upper){ float u = s/.5, k = mix(.5, keep, ta); vec3 q = mix(E,B,u*k); vec3 hang = E+vec3(aE*(6.+14.*sin(u*3.+rnd*6.))*u, -u*k*len); return mix(q, hang, ta); }
  float u = (1.-s)/.5, k = mix(.5, low, ta); vec3 q = mix(B,E,u*k); float L = k*len; vec3 fall = B+vec3(aE*(L*(.35+.4*rnd)*u*u), L*.9*(u-.42*u*u)); return mix(q, fall, ta);
}
void main(){
  int k = int(aQ.x+.5), side = k/8-1; k -= (side+1)*8; float t = aT.x, on = uOn[k]*(uSide < 0 || uSide == side ? 1. : .10); vec3 p = curve(t), q = curve(t < 2. ? min(t+.01,.56) : min(t+.01,3.)), r = curve(t < 2. ? max(t-.01,0.) : max(t-.01,2.56));
  vec4 c = uVP*vec4(p,1.); vec4 a = uVP*vec4(r,1.), b = uVP*vec4(q,1.); vec2 d = (b.xy/b.w-a.xy/a.w)*uPx.xy; d = length(d) > 1e-5 ? normalize(d) : vec2(0.,1.);
  float w = uPx.z/c.w, W = max(w, uPx.w); vA = clamp(w/uPx.w,0.,1.); vA = mix(.72,1.,vA)*on; if (on < .02) W = 0.; W *= mix(.6,1.,on);
  c.xy += vec2(-d.y,d.x)*aT.y*W/uPx.xy*c.w; vC = uSilk[k]*(.86+.28*aQ.w); vP = p; vT = aT.y; gl_Position = c;
}`, AIR + `in vec3 vC; in float vA; in vec3 vP; in float vT; uniform vec3 uAmbT; out vec4 o; void main(){ float r = 1.-vT*vT; vec3 c = vC*(uAmbT + uSunC*(.16+.20*r)) + uSunC*.02*pow(r,6.); o = vec4(air(tone(c),vP), vA); }`],
/* trees, and the knob */
tree: [`layout(location=0) in vec3 aP; layout(location=1) in vec4 aI; layout(location=2) in float aB; uniform sampler2D uB; uniform mat4 uVP; uniform vec4 uCell, uLift, uFocus, uPlane, uDim; uniform float uGrow; out vec3 vP; out vec3 vN; out float vR; out float vZ; out float vI;
void main(){ vec4 s = texelFetch(uB, ivec2(int(aB)&255, int(aB)>>8), 0); vec2 c = uCell.xy+aI.xy; float g = uGrow*(1.-smoothstep(uFocus.z,uFocus.w,distance(c,uFocus.xy))); vec3 p = vec3(c,5.)+aP*vec3(aI.z,aI.z,aI.z*(.95+.5*aI.w))*g; p.z += aI.z*.85*g; vZ = p.z; p.z += s.r*(uLift.x+dot(c-uPlane.zw,uPlane.xy))+s.g*uLift.y+s.b*uLift.z; vI = max(s.r*(1.-uDim.y),max(s.g,s.b)); vP = p; vN = aP; vR = aI.w; gl_Position = uVP*vec4(p,1.); }`,
LIGHT + `uniform vec3 uTree; in vec3 vP; in float vI; in vec3 vN; in float vR; in float vZ; out vec4 o; void main(){ vec3 N = normalize(vN); vec3 c = uTree*(.82+.4*vR); float nl = dot(N,uSunD)*.72+.28, s = nl > 0. ? nl*mix(shade(vP,N),1.,.12) : 0.; c *= uSunC*s*.92 + mix(uGndC,uSkyC,N.z*.5+.5)*mix(.72,1.12,N.z*.5+.5); o = vec4(air(tone(hush(c,1.-vI)),vP),1.); }`],
treeDepth: [`layout(location=0) in vec3 aP; layout(location=1) in vec4 aI; layout(location=2) in float aB; uniform sampler2D uB; uniform mat4 uSh2; uniform vec4 uCell, uLift, uFocus, uPlane; uniform float uGrow;
void main(){ vec4 s = texelFetch(uB, ivec2(int(aB)&255, int(aB)>>8), 0); vec2 c = uCell.xy+aI.xy; float g = uGrow*(1.-smoothstep(uFocus.z,uFocus.w,distance(c,uFocus.xy))); vec3 p = vec3(c,5.)+aP*vec3(aI.z,aI.z,aI.z*(.95+.5*aI.w))*g; p.z += aI.z*.85*g+s.r*(uLift.x+dot(c-uPlane.zw,uPlane.xy))+s.g*uLift.y+s.b*uLift.z; gl_Position = uSh2*vec4(p,1.); }`, `out vec4 o; void main(){ o = vec4(1.); }`],
sky: [`layout(location=0) in vec2 aP; out vec2 vQ; void main(){ vQ = aP; gl_Position = vec4(aP,.9999,1.); }`, AIR + `uniform mat4 uInv; in vec2 vQ; out vec4 o; void main(){ vec4 a = uInv*vec4(vQ,1.,1.); vec3 d = normalize(a.xyz/a.w-uEye); o = vec4(skyS(d),1.); }`],
/* words lying on the ground or the lake */
decal: [`layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uCell, uTxt, uTxtR; uniform float uZ; out vec2 vQ; out vec3 vP; void main(){ vec2 q = aP*.5; vQ = vec2(aP.x*.5+.5, .5-aP.y*.5); vP = vec3(uTxt.xy + uTxtR.xy*q.x*uTxt.z + uTxtR.zw*q.y*uTxt.w, uZ); gl_Position = uVP*vec4(vP,1.); }`,
AIR + `uniform sampler2D uTx; uniform vec4 uInk; in vec2 vQ; in vec3 vP; out vec4 o; void main(){ float a = texture(uTx,vQ).a; vec3 v = vP-uEye; float t = exp(-pow(max(length(v)-uHz.x,0.)*uHz.y, uHz.w)); o = vec4(tone(uInk.rgb), a*uInk.a*t); }`],
seam: [`layout(location=0) in vec2 aP; layout(location=1) in vec2 aD; layout(location=2) in vec2 aN; uniform mat4 uVP; uniform vec4 uCell, uPlane; uniform float uZ, uW; out vec3 vP; void main(){ vec2 p = uCell.xy+aP+aN*(aD.y-.5)*uW; vP = vec3(p, uZ+dot(p-uPlane.zw,uPlane.xy)); gl_Position = uVP*vec4(vP,1.); }`,
AIR + `uniform vec4 uInk; in vec3 vP; out vec4 o; void main(){ o = vec4(air(tone(uInk.rgb),vP), uInk.a); }`],
knob: [`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP; uniform vec4 uAt; out vec3 vP; out vec3 vN; out float vH; void main(){ vP = uAt.xyz+aP*uAt.w; vN = aN; vH = aP.z; gl_Position = uVP*vec4(vP,1.); }`,
LIGHT + `uniform vec3 uMetal; in vec3 vP; in vec3 vN; in float vH; out vec4 o; void main(){ vec3 N = normalize(vN), V = normalize(vP-uEye), R = reflect(V,N); float nl = max(dot(N,uSunD),0.), s = nl > 0. ? shade(vP,N) : 0.;
  vec3 e = R.z > 0. ? sky(R)*.62 : mix(sky(vec3(R.xy,0.))*.62, vec3(.30,.22,.20), smoothstep(0.,.35,-R.z)); e *= mix(.45,1.,smoothstep(0.,120.,vH)); float f = pow(1.-max(dot(-V,N),0.),4.);
  vec3 c = mix(uMetal,vec3(1.),f*.5)*(e*1.25 + uSunC*nl*s*.20) + uSunC*pow(max(dot(R,uSunD),0.),60.)*s*1.3; o = vec4(air(tone(c),vP),1.); }`],
knobDepth: [`layout(location=0) in vec3 aP; uniform mat4 uSh2; uniform vec4 uAt; void main(){ gl_Position = uSh2*vec4(uAt.xyz+aP*uAt.w,1.); }`, `out vec4 o; void main(){ o = vec4(1.); }`],
post: [`layout(location=0) in vec2 aP; out vec2 vQ; void main(){ vQ = aP*.5+.5; gl_Position = vec4(aP,0.,1.); }`, `
uniform sampler2D uTx; uniform vec4 uPost, uTilt; in vec2 vQ; out vec4 o; // size, grain, time | focus line, half depth, strength
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
void main(){ float d = abs(vQ.y-uTilt.x)-uTilt.y; float r = max(d,0.)*uTilt.z; vec3 c;
  if (r < .4) c = texture(uTx,vQ).rgb; else { float a = ign(gl_FragCoord.xy)*6.2832; vec3 s = vec3(0.); float w = 0.; for (int i=0;i<18;i++){ float q = sqrt((float(i)+.5)/18.), t = float(i)*2.39996323+a; vec3 e = texture(uTx, vQ+q*vec2(cos(t),sin(t))*r/uPost.xy).rgb; float l = 1.+2.*dot(e,vec3(.33)); s += e*l; w += l; } c = s/w; }
  vec2 v = vQ-.5; c *= 1.-uPost.w*dot(v,v); c += (ign(gl_FragCoord.xy+17.)-.5)*uPost.z; o = vec4(c,1.); }`]
};

/* ---------- geometry of one cell ---------- */
class Mesh { // 16 bytes a corner: x y, height, block, normal, kind, random, building height, place along the wall
  constructor(n) { this.cap = n; this.n = 0; this.ab = new ArrayBuffer(n * 16); this.views(); this.ix = new Uint32Array(n * 2); this.m = 0; }
  views() { this.i16 = new Int16Array(this.ab); this.u16 = new Uint16Array(this.ab); this.i8 = new Int8Array(this.ab); this.u8 = new Uint8Array(this.ab); }
  v(x, y, z, b, nx, ny, k, r, h, u) {
    if (this.n === this.cap) { const o = new Uint8Array(this.ab); this.cap *= 2; this.ab = new ArrayBuffer(this.cap * 16); new Uint8Array(this.ab).set(o); this.views(); }
    const a = this.n * 8, c = this.n * 16; this.i16[a] = x; this.i16[a + 1] = y; this.u16[a + 2] = z; this.u16[a + 3] = b; this.i8[c + 8] = Math.round(nx * 127); this.i8[c + 9] = Math.round(ny * 127); this.u8[c + 10] = k; this.u8[c + 11] = r; this.u16[a + 6] = h; this.u16[a + 7] = u; return this.n++;
  }
  t(a, b, c) { if (this.m + 3 > this.ix.length) { const o = this.ix; this.ix = new Uint32Array(o.length * 2); this.ix.set(o); } this.ix[this.m++] = a; this.ix[this.m++] = b; this.ix[this.m++] = c; }
}
function solid(M, rs, h, z0, b, r, q, kw, kr) { // rings: outside counter-clockwise, holes clockwise
  for (const p of rs) { const n = p.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], l = Math.hypot(dx, dy); if (!l) continue; const nx = dy / l, ny = -dx / l, w = Math.min(4000, Math.max(1, Math.round(l * q / 15))) * 16;
      const a = M.v(p[j], p[j + 1], z0, b, nx, ny, kw, r, h, 0), c = M.v(p[i], p[i + 1], z0, b, nx, ny, kw, r, h, w), d = M.v(p[i], p[i + 1], h, b, nx, ny, kw, r, h, w), e = M.v(p[j], p[j + 1], h, b, nx, ny, kw, r, h, 0); M.t(a, c, d); M.t(a, d, e); } }
  const f = [], hs = []; for (const p of rs) { if (f.length) hs.push(f.length / 2); for (const v of p) f.push(v); }
  const at = M.n; for (let i = 0; i < f.length; i += 2) M.v(f[i], f[i + 1], h, b, 0, 0, kr, r, h, 0); const t = root.earcut(f, hs.length ? hs : null, 2); for (let i = 0; i < t.length; i += 3) M.t(at + t[i], at + t[i + 1], at + t[i + 2]);
}
async function cellMesh(j) {
  const u8 = await Core.unpack(j.d), [Z, A, B, C, X, Y, LZ, LB, LC, LX, LY, GZ, GB, GC, GX, GY] = Core.streams(u8, j.lens);
  const ring = (B, C, X, Y, s) => { const h = B.u(), n = h >> 1, p = new Array(n * 2); s.x += C.z(); s.y += C.z(); let x = s.x, y = s.y; p[0] = x; p[1] = y; for (let i = 1; i < n; i++) { x += X.z(); y += Y.z(); p[2 * i] = x; p[2 * i + 1] = y; } s.more = h & 1; return p; };
  const M = new Mesh(j.n * 34 + 64), P = new Mesh((j.nl + j.ng) * 60 + 64); let b = 0, s = { x: 0, y: 0 }; const trees = [], pads = new Map();
  for (let k = 0; k < j.nb; k++) { b += Z.u(); for (let c = Z.u(); c > 0; c--) { const h = A.u(), rs = []; do rs.push(ring(B, C, X, Y, s)); while (s.more); solid(M, rs, h, 0, b, (rs[0][0] * 73 ^ rs[0][1] * 151) & 255, 1.5, 0, 1); } }
  for (const [n, Z, B, C, X, Y, kind] of [[j.nl, LZ, LB, LC, LX, LY, 2], [j.ng, GZ, GB, GC, GX, GY, 3]]) { b = 0; s = { x: 0, y: 0 }; for (let k = 0; k < n; k++) { b += Z.u(); for (let c = Z.u(); c > 0; c--) { const rs = []; do rs.push(ring(B, C, X, Y, s)); while (s.more); solid(P, rs, PAD, 0, b, (rs[0][0] * 73 ^ rs[0][1] * 151) & 255, 1, 4, kind); if (kind === 3) plant(trees, rs, b); } } }
  return { M, P, trees, j };
}
/* trees are decoration: groves and clearings from a noise, only on park ground */
function hash(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t; }
function plant(out, rs, b) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const o = rs[0]; for (let i = 0; i < o.length; i += 2) { x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]); y0 = Math.min(y0, o[i + 1]); y1 = Math.max(y1, o[i + 1]); } const S = 58;
  for (let v = Math.floor(y0 / S); v <= y1 / S; v++) for (let u = Math.floor(x0 / S); u <= x1 / S; u++) { const r = hash(u + b, v), g = noise(u * .19 + b, v * .19) * .7 + noise(u * .5, v * .5 + b) * .3; if (g < .47 || r > .86) continue; const x = (u + .5 + (hash(u, v + 9) - .5) * .9) * S, y = (v + .5 + (hash(u + 5, v) - .5) * .9) * S; let c = true; for (const p of rs) if (Core.inRing(p, x, y) !== (p === o)) { c = false; break; } if (c) out.push(x, y, 13 + 14 * hash(u + 3, v + 7), hash(u + 1, v + 4), b); }
}

/* ---------- the renderer ---------- */
function create(canvas, opt) {
  opt = opt || {}; const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep }); if (!gl) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), L = Object.assign({}, LOOK), prog = {}, E = { gl, look: L, stats: {} };
  function program(name) {
    let p = prog[name]; if (p) return p; const [v, f] = SRC[name], sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, HEAD + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(o)); return o; };
    const id = gl.createProgram(); gl.attachShader(id, sh(gl.VERTEX_SHADER, v)); gl.attachShader(id, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(id); if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(id));
    p = { id, u: {} }; const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(id, i), k = a.name.replace('[0]', ''); p.u[k] = [gl.getUniformLocation(id, a.name), a.type]; } return prog[name] = p;
  }
  function set(p, k, v) { const u = p.u[k]; if (!u) return; const [l, t] = u; switch (t) { case gl.FLOAT: if (v.length) gl.uniform1fv(l, v); else gl.uniform1f(l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v instanceof Float32Array ? v : Float32Array.from(v)); break; default: gl.uniform1i(l, v); } }
  const buf = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
  const flat2 = (xy, ix) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = buf(gl.ARRAY_BUFFER, xy); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); let i = null; if (ix) i = buf(gl.ELEMENT_ARRAY_BUFFER, ix); gl.bindVertexArray(null); return { a, n: ix ? ix.length : xy.length / 2, ix: !!ix, b: [b, i] }; };
  const draw = (m, mode) => { gl.bindVertexArray(m.a); if (m.ix) gl.drawElements(mode ?? gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); else gl.drawArrays(mode ?? gl.TRIANGLES, 0, m.n); };
  const drop = m => { if (!m) return; gl.deleteVertexArray(m.a); for (const b of m.b || []) if (b) gl.deleteBuffer(b); };
  const quad = flat2(new Float32Array([-1, -1, 3, -1, -1, 3])), card = flat2(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]));

  /* textures */
  const tex = (w, h, inf, f, t, d, min, mag, wrap) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, inf, w, h, 0, f, t, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE); return x; };
  const state = new Uint8Array(256 * 256 * 4), stateT = tex(256, 256, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, state, gl.NEAREST, gl.NEAREST);
  E.state = state; E.pushState = () => { gl.bindTexture(gl.TEXTURE_2D, stateT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, state); E.dirty(); };
  const maxT = gl.getParameter(gl.MAX_TEXTURE_SIZE), SN = Math.min(opt.shadow || 4096, maxT), HN = Math.min(2048, SN);
  const shT = tex(SN, SN, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST, gl.NEAREST), shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const cmp = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.samplerParameteri(cmp, k, v);
  const htT = tex(HN, HN, gl.R8, gl.RED, gl.UNSIGNED_BYTE, null, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR), htF = gl.createFramebuffer(), htD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, htD); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, HN, HN); gl.bindFramebuffer(gl.FRAMEBUFFER, htF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, htT, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, htD); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let farT = null, farK = [0, 0, 0, 0]; const blank = tex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4), gl.NEAREST, gl.NEAREST);
  E.setFar = (img, x, y, wide, tall) => { farT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, farT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); farK = [x, y, 1 / wide, wide / tall]; E.dirty(); };
  const loadA = new Uint8Array(16 * 24), loadT = (gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1), tex(16, 24, gl.R8, gl.RED, gl.UNSIGNED_BYTE, loadA, gl.NEAREST, gl.NEAREST)); let loadKey = '';
  function mark() { let key = ''; loadA.fill(0); for (const [k, c] of cells) if (c) { const [u, v] = k.split('_').map(Number); loadA[v * 16 + u] = Math.round(255 * Math.min(1, c.grow * 1.6)); } key = loadA.join(); if (key === loadKey) return; loadKey = key; gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, loadT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 16, 24, gl.RED, gl.UNSIGNED_BYTE, loadA); gl.activeTexture(gl.TEXTURE6); }
  E.words = (cv) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
  E.freeWords = t => t && gl.deleteTexture(t);

  /* flat polygons: city, lake, rivers, the piece */
  const area2 = p => { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return s; };
  function sheet(rings) { // outside rings counter-clockwise, holes clockwise, in feet
    const outs = rings.filter(r => area2(r) > 0), holes = rings.filter(r => area2(r) <= 0), xy = [], ix = [];
    for (const o of outs) { const hs = holes.filter(h => Core.inRing(o, h[0], h[1])), f = [], hi = []; for (const v of o) f.push(v); for (const h of hs) { hi.push(f.length / 2); for (const v of h) f.push(v); } const at = xy.length / 2; for (const v of f) xy.push(v); for (const t of root.earcut(f, hi.length ? hi : null, 2)) ix.push(at + t); }
    return flat2(Float32Array.from(xy), Uint32Array.from(ix));
  }
  E.sheet = sheet; E.drop = drop;
  const outline = (G, flag) => Core.chain(G, Core.border(G, { flag })).map(l => { const p = []; for (const [a, d] of l) { const s = G.off[a], e = G.off[a + 1] - 1; for (let k = 0; k < e - s; k++) { const i = d > 0 ? s + k : e - k; p.push(G.xy[2 * i], G.xy[2 * i + 1]); } } return p; });
  E.outline = outline;
  let city, lake, rivers, board, G;
  E.setCity = g => { G = g; city = sheet(outline(G, new Uint8Array(G.n).fill(1))); lake = sheet(G.lake.map(p => { const a = Array.from(p); if (area2(a) < 0) { const r = []; for (let i = a.length - 2; i >= 0; i -= 2) r.push(a[i], a[i + 1]); return r; } return a; })); board = flat2(new Float32Array([-3e5, -3e5, 4e5, -3e5, 4e5, 4e5, -3e5, -3e5, 4e5, 4e5, -3e5, 4e5])); };
  E.setWater = async j => { const [Z, X] = Core.streams(await Core.unpack(j.d), j.lens), rs = []; let x = 0, y = 0; for (let k = 0; k < j.n; k++) { let more; do { const h = Z.u(), p = []; for (let i = h >> 1; i > 0; i--) { x += X.z(); y += X.z(); p.push(x * j.q, y * j.q); } rs.push(p); more = h & 1; } while (more); } rivers = sheet(rs); E.water = rs; E.dirty(); };

  /* cells of buildings */
  const cells = new Map();
  const vao16 = (M) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = buf(gl.ARRAY_BUFFER, new Uint8Array(M.ab, 0, M.n * 16)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.SHORT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_SHORT, 16, 4); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.BYTE, true, 16, 8); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_BYTE, 16, 10); gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 2, gl.UNSIGNED_SHORT, 16, 12); const i = buf(gl.ELEMENT_ARRAY_BUFFER, M.ix.subarray(0, M.m)); gl.bindVertexArray(null); return { a, n: M.m, ix: true, b: [b, i], v: M.n }; };
  const ball = (() => { // a low, round tree crown
    const t = (1 + Math.sqrt(5)) / 2; let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm), f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const f0 = f; if (!opt.small) { const m = new Map(), mid = (a, b) => { const k = a < b ? a * 99 + b : b * 99 + a; if (!m.has(k)) { m.set(k, v.length); v.push(norm([v[a][0] + v[b][0], v[a][1] + v[b][1], v[a][2] + v[b][2]])); } return m.get(k); }; f = f.flatMap(([a, b, c]) => { const x = mid(a, b), y = mid(b, c), z = mid(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
    return { v: buf(gl.ARRAY_BUFFER, Float32Array.from(v.flat())), i: buf(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from([...f0.flat(), ...f.flat()])), low: f0.length * 3, n: f.length * 3 }; // both a coarse and a fine crown
  })();
  function grove(list) { if (!list.length) return null; const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, ball.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); const b = buf(gl.ARRAY_BUFFER, Float32Array.from(list)); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(1, 1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(2, 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ball.i); gl.bindVertexArray(null); return { a, b: [b], n: list.length / 5 }; }
  E.addCell = async (key, j) => { if (cells.has(key)) return; cells.set(key, null); const m = await cellMesh(j); const c = { x: j.x, y: j.y, m: vao16(m.M), p: vao16(m.P), t: grove(m.trees), n: j.n, grow: 1 }; cells.set(key, c); E.dirty(); return c; };
  E.cells = cells; E.dropCell = key => { const c = cells.get(key); if (!c) return; drop(c.m); drop(c.p); drop(c.t); cells.delete(key); };
  let tall = null;
  E.setTall = async j => {
    const [A, B, C, X, Y] = Core.streams(await Core.unpack(j.d), j.lens), parts = []; let px = 0, py = 0;
    for (const [u, v, c] of j.cells) { const f = [], ix = []; for (let k = 0; k < c; k++) { const h = A.u(), n = B.u(), p = []; px += C.z(); py += C.z(); let x = px, y = py; p.push(x * j.q, y * j.q); for (let i = 1; i < n; i++) { x += X.z(); y += Y.z(); p.push(x * j.q, y * j.q); } const r = (px * 73 ^ py * 151) & 255; const add = (x, y, z, nx, ny, kd, w) => { f.push([x, y, z, nx, ny, kd, r, h, w]); return f.length - 1; };
        for (let i = 0, q = p.length - 2; i < p.length; q = i, i += 2) { const dx = p[i] - p[q], dy = p[i + 1] - p[q + 1], l = Math.hypot(dx, dy); if (!l) continue; const nx = dy / l, ny = -dx / l, w = Math.max(1, Math.round(l / 15)) * 16, a = add(p[q], p[q + 1], 0, nx, ny, 0, 0), b = add(p[i], p[i + 1], 0, nx, ny, 0, w), c = add(p[i], p[i + 1], h, nx, ny, 0, w), d = add(p[q], p[q + 1], h, nx, ny, 0, 0); ix.push(a, b, c, a, c, d); }
        const at = f.length; for (let i = 0; i < p.length; i += 2) add(p[i], p[i + 1], h, 0, 0, 1, 0); for (const t of root.earcut(p, null, 2)) ix.push(at + t); }
      const ab = new ArrayBuffer(f.length * 20), dv = new DataView(ab); f.forEach((e, i) => { const o = i * 20; dv.setFloat32(o, e[0], true); dv.setFloat32(o + 4, e[1], true); dv.setUint16(o + 8, e[2], true); dv.setUint16(o + 10, 65535, true); dv.setInt8(o + 12, Math.round(e[3] * 127)); dv.setInt8(o + 13, Math.round(e[4] * 127)); dv.setUint8(o + 14, e[5]); dv.setUint8(o + 15, e[6]); dv.setUint16(o + 16, e[7], true); dv.setUint16(o + 18, e[8], true); });
      const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = buf(gl.ARRAY_BUFFER, new Uint8Array(ab)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 2, gl.UNSIGNED_SHORT, 20, 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_BYTE, 20, 14); gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 2, gl.UNSIGNED_SHORT, 20, 16); const i = buf(gl.ELEMENT_ARRAY_BUFFER, Uint32Array.from(ix)); gl.bindVertexArray(null);
      parts.push({ a, n: ix.length, ix: true, b: [b, i], u, v, key: u + '_' + v }); }
    tall = parts; E.dirty();
  };

  /* the piece: its sheet, its edge, its threads */
  let piece = null, pair = [];
  function board3(rings) { // the top and the edge of a piece of board
    const v = [], ix = []; for (const p of rings) { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const dx = p[i] - p[j], dy = p[i + 1] - p[j + 1], l = Math.hypot(dx, dy); if (!l) continue; const nx = dy / l, ny = -dx / l, a = v.length / 6; v.push(p[j], p[j + 1], s, 1, nx, ny, p[i], p[i + 1], s + l, 1, nx, ny, p[i], p[i + 1], s + l, 0, nx, ny, p[j], p[j + 1], s, 0, nx, ny); ix.push(a, a + 1, a + 2, a, a + 2, a + 3); s += l; } }
    const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = buf(gl.ARRAY_BUFFER, Float32Array.from(v)); for (const k of [0, 1, 2]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 2, gl.FLOAT, false, 24, k * 8); } const i = buf(gl.ELEMENT_ARRAY_BUFFER, Uint32Array.from(ix)); gl.bindVertexArray(null); return { top: sheet(rings), side: { a, n: ix.length, ix: true, b: [b, i] } };
  }
  const threadsOf = t => {
    const N = opt.small ? 8 : 12, s = [], tr = []; for (const h of [0, 1]) for (let k = 0; k <= N + (h ? 0 : 1); k++) { const t = h ? 2.56 + .44 * k / N : k ? .12 + .44 * (k - 1) / N : 0, a = s.length / 2; s.push(t, -1, t, 1); if (k < N + (h ? 0 : 1)) tr.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const e = gl.createVertexArray(); gl.bindVertexArray(e); const sb = buf(gl.ARRAY_BUFFER, Float32Array.from(s)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const ib = buf(gl.ARRAY_BUFFER, t); for (const [k, c, at] of [[1, 4, 0], [2, 4, 16], [3, 2, 32]]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, c, gl.FLOAT, false, 40, at); gl.vertexAttribDivisor(k, 1); } const xb = buf(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(tr)); gl.bindVertexArray(null); return { a: e, b: [sb, ib, xb], tr: tr.length, n: t.length / 10 };
  };
  E.setPiece = o => { // o: { rings: [[x, y, ...]], threads: Float32Array of 10 a thread, thick, knob: [x, y, size] }
    if (piece) { drop(piece.top); drop(piece.side); drop(piece.thr); piece = null; } if (o) piece = Object.assign(board3(o.rings), { thr: o.threads && o.threads.length ? threadsOf(o.threads) : null, thick: o.thick, knob: o.knob }); E.dirty();
  };
  E.setPair = list => { for (const p of pair) { drop(p.top); drop(p.side); } pair = (list || []).map(o => Object.assign(board3(o.rings), { thick: o.thick })); E.dirty(); };
  const knob = (() => { // a small turned handle, as on the pieces of a wooden map puzzle
    const P = [[0, 0], [150, 0], [156, 8], [152, 20], [96, 34], [66, 58], [56, 96], [56, 138], [70, 176], [112, 206], [164, 226], [196, 252], [204, 282], [194, 312], [160, 336], [106, 350], [52, 356], [0, 357]], n = 36, v = [], f = [];
    P.forEach(([r, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1; for (let k = 0; k <= n; k++) { const t = k / n * 2 * PI, c = Math.cos(t), s = Math.sin(t); v.push(r * c, r * s, z, dz / l * c, dz / l * s, -dr / l); } });
    for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, b = a + n + 1; f.push(a, a + 1, b + 1, a, b + 1, b); }
    const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = buf(gl.ARRAY_BUFFER, Float32Array.from(v)); for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 24, k * 12); } const i = buf(gl.ELEMENT_ARRAY_BUFFER, Uint32Array.from(f)); gl.bindVertexArray(null); return { a, n: f.length, ix: true, b: [b, i] };
  })();

  /* ---------- camera ---------- */
  const view = E.view = { x: 0, y: 0, az: 0, pitch: 20, dist: 25000, fov: 27, sx: 0, sy: 0 }; // sx, sy: where the target sits on screen, from -1 to 1
  function camera(w, h) {
    const a = view.az * PI / 180, p = view.pitch * PI / 180, f = [Math.sin(a) * Math.cos(p), Math.cos(a) * Math.cos(p), -Math.sin(p)], r = [Math.cos(a), -Math.sin(a), 0], u = cross(r, f), eye = f.map(v => -v * view.dist), n = Math.max(20, view.dist * .04), far = 5e5;
    const V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1], k = 1 / Math.tan(view.fov * PI / 360), P = [k * h / w, 0, 0, 0, 0, k, 0, 0, -view.sx, -view.sy, (far + n) / (n - far), -1, 0, 0, 2 * far * n / (n - far), 0];
    return { VP: mulM(P, V), eye, f, r, u, k, w, h };
  }
  function invert(m) { const inv = new Float64Array(16), a = m; const s0 = a[0] * a[5] - a[4] * a[1], s1 = a[0] * a[6] - a[4] * a[2], s2 = a[0] * a[7] - a[4] * a[3], s3 = a[1] * a[6] - a[5] * a[2], s4 = a[1] * a[7] - a[5] * a[3], s5 = a[2] * a[7] - a[6] * a[3], c5 = a[10] * a[15] - a[14] * a[11], c4 = a[9] * a[15] - a[13] * a[11], c3 = a[9] * a[14] - a[13] * a[10], c2 = a[8] * a[15] - a[12] * a[11], c1 = a[8] * a[14] - a[12] * a[10], c0 = a[8] * a[13] - a[12] * a[9], d = 1 / (s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0);
    inv[0] = (a[5] * c5 - a[6] * c4 + a[7] * c3) * d; inv[1] = (-a[1] * c5 + a[2] * c4 - a[3] * c3) * d; inv[2] = (a[13] * s5 - a[14] * s4 + a[15] * s3) * d; inv[3] = (-a[9] * s5 + a[10] * s4 - a[11] * s3) * d; inv[4] = (-a[4] * c5 + a[6] * c2 - a[7] * c1) * d; inv[5] = (a[0] * c5 - a[2] * c2 + a[3] * c1) * d; inv[6] = (-a[12] * s5 + a[14] * s2 - a[15] * s1) * d; inv[7] = (a[8] * s5 - a[10] * s2 + a[11] * s1) * d; inv[8] = (a[4] * c4 - a[5] * c2 + a[7] * c0) * d; inv[9] = (-a[0] * c4 + a[1] * c2 - a[3] * c0) * d; inv[10] = (a[12] * s4 - a[13] * s2 + a[15] * s0) * d; inv[11] = (-a[8] * s4 + a[9] * s2 - a[11] * s0) * d; inv[12] = (-a[4] * c3 + a[5] * c1 - a[6] * c0) * d; inv[13] = (a[0] * c3 - a[1] * c1 + a[2] * c0) * d; inv[14] = (-a[12] * s3 + a[13] * s1 - a[14] * s0) * d; inv[15] = (a[8] * s3 - a[9] * s1 + a[10] * s0) * d; return inv; }
  E.ray = (nx, ny, z) => { // screen position from -1 to 1 to the point at height z, in feet
    const c = camera(canvas.width, canvas.height), d = [0, 1, 2].map(i => c.f[i] + c.r[i] * (nx - view.sx) * c.w / c.h / c.k + c.u[i] * (ny - view.sy) / c.k), t = ((z || 0) - c.eye[2]) / d[2]; return t > 0 && t < 40 * view.dist ? [view.x + c.eye[0] + d[0] * t, view.y + c.eye[1] + d[1] * t] : null; };
  E.project = (x, y, z) => { const m = camera(canvas.width, canvas.height).VP, X = x - view.x, Y = y - view.y, w = m[3] * X + m[7] * Y + m[11] * z + m[15]; return [(m[0] * X + m[4] * Y + m[8] * z + m[12]) / w, (m[1] * X + m[5] * Y + m[9] * z + m[13]) / w, w]; };

  /* ---------- drawing ---------- */
  let FB = null; const samples = Math.min(opt.samples ?? 4, gl.getParameter(gl.MAX_SAMPLES));
  function frame(w, h) { if (FB && FB.w === w && FB.h === h) return FB; if (FB) { gl.deleteFramebuffer(FB.f); gl.deleteFramebuffer(FB.g); gl.deleteRenderbuffer(FB.c); gl.deleteRenderbuffer(FB.d); gl.deleteTexture(FB.t); } const f = gl.createFramebuffer(), g = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH24_STENCIL8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, d);
    const t = tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, g); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return FB = { f, g, c, d, t, w, h }; }
  const S = E.scene = { lift: 0, pull: 0, rise: [0, 0], hush: 0, hushIn: 0, plane: [0, 0, 0, 0], side: -1, wide: 1, minpx: 1, handle: true, r0: opt.small ? 6500 : 9500, r1: opt.small ? 9000 : 13500, hem: 34, frays: 190, arch: 26, thread: 9, on: [1, 1, 1, 1, 1, 1, 1], silk: null, floor: null, decals: [], tilt: [.42, .26, 3] };
  let shadowFor = '', dirtyGeo = 1; E.dirty = () => { dirtyGeo++; E.need = true; };
  const sunD = () => { const a = L.sunAz * PI / 180, e = L.sunEl * PI / 180; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)]; };
  let SH = null;
  function region() { // the part of the city that gets shadows: a square in light space around what we look at, moved in steps
    if (E.bakeR) return { R: E.bakeR, cx: view.x, cy: view.y }; const R0 = Math.min(S.r1 * 1.05, Math.max(900, view.dist * (view.pitch > 40 ? .5 : .62))), st = Math.pow(2, Math.ceil(Math.log2(R0) * 2) / 2), R = Math.min(st, S.r1 * 1.08), a = view.az * PI / 180, g = R / 6, cx = Math.round((view.x + Math.sin(a) * R * .12) / g) * g, cy = Math.round((view.y + Math.cos(a) * R * .12) / g) * g; return { R, cx, cy };
  }
  const visible = (c, VP) => { const x0 = c.x - view.x - 700, y0 = c.y - view.y - 700, s = CS + 1400; let out = [0, 0, 0, 0]; for (let i = 0; i < 8; i++) { const X = x0 + (i & 1 ? s : 0), Y = y0 + (i & 2 ? s : 0), Z = i & 4 ? 1500 + S.lift : 0, x = VP[0] * X + VP[4] * Y + VP[8] * Z + VP[12], y = VP[1] * X + VP[5] * Y + VP[9] * Z + VP[13], w = VP[3] * X + VP[7] * Y + VP[11] * Z + VP[15]; if (x < -w) out[0]++; if (x > w) out[1]++; if (y < -w) out[2]++; if (y > w) out[3]++; } return !out.includes(8); };
  function drawCells(p, test, bare) { // bare: buildings only
    set(p, 'uB', 0); let n = 0;
    for (const c of cells.values()) { if (!c || (test && !test(c))) continue; const x = c.x - view.x, y = c.y - view.y; set(p, 'uGrow', c.grow); set(p, 'uCell', [x, y, 1.5, 0]); draw(c.m); if (!bare) { set(p, 'uCell', [x, y, 1, 0]); draw(c.p); } n += c.m.n + c.p.n; } return n;
  }
  function drawTall(p, test) { if (!tall) return; set(p, 'uGrow', 1); set(p, 'uCell', [-view.x, -view.y, 1, 1]); for (const t of tall) { if (cells.get(t.key)) continue; if (test && !test({ x: t.u * CS, y: t.v * CS })) continue; draw(t); } }
  function drawTrees(p, test, fine) { set(p, 'uB', 0); for (const c of cells.values()) { if (!c || !c.t || (test && !test(c))) continue; set(p, 'uGrow', c.grow); set(p, 'uCell', [c.x - view.x, c.y - view.y, 1, 0]); gl.bindVertexArray(c.t.a); if (fine) gl.drawElementsInstanced(gl.TRIANGLES, ball.n, gl.UNSIGNED_SHORT, ball.low * 2, c.t.n); else gl.drawElementsInstanced(gl.TRIANGLES, ball.low, gl.UNSIGNED_SHORT, 0, c.t.n); } }
  const units = [stateT, shT, shT, htT]; function bind(over) { for (let i = 0; i < 6; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, over && i > 0 && i < 4 ? null : units[i] || (i === 4 && farT) || blank); } gl.bindSampler(1, over ? null : cmp); gl.activeTexture(gl.TEXTURE6); }
  const five = t => { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, t); gl.activeTexture(gl.TEXTURE6); };
  const knobAt = () => { const [x, y, s] = piece.knob; return [x - view.x, y - view.y, E.height(x, y) + PAD - 2, s]; };
  function prepare() { // shadow map and height map, only when something in them changed
    const skip = E.lazy && SH && ++turn % 3, q = skip ? SH.q : region(), D = sunD(), lr = norm(cross([0, 0, 1], D)), lu = cross(D, lr), hx = q.R, hy = q.R * D[2] + 900 * Math.cos(L.sunEl * PI / 180), hz = q.R * 1.3 + 3500, cx = q.cx - view.x, cy = q.cy - view.y, c = [cx, cy, 0];
    const M = [lr[0] / hx, lu[0] / hy, -D[0] / hz, 0, lr[1] / hx, lu[1] / hy, -D[1] / hz, 0, lr[2] / hx, lu[2] / hy, -D[2] / hz, 0, -dot(lr, c) / hx, -dot(lu, c) / hy, dot(D, c) / hz, 1], B = [.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1], tx = 2 * hx / SN;
    SH = { M, lr, lu, uv: mulM(B, M), K: [.5 / hx, .5 / hy, 2 * hz, tx * .35 + .15], R: [Math.max(tx * 2, Math.min(220, q.R * .02)), tx * 1.1, (tx * .5 + .5) / (2 * hz)], H: [cx, cy, .5 / (q.R * 1.04), HN / (2 * q.R * 1.04)], q };
    if (skip) return; const flatKey = [q.R, q.cx, q.cy, dirtyGeo, S.r1, Math.round(view.x / 400), Math.round(view.y / 400)].join(), key = [flatKey, S.lift.toFixed(1), S.plane.map(v => v.toFixed(4)), S.rise.map(v => v.toFixed(1)), L.sunAz, L.sunEl, S.handle ? 1 : 0].join(); if (key === shadowFor) return; shadowFor = key;
    bind(true); gl.bindVertexArray(null); const near = c => Math.hypot(Math.max(0, Math.abs(c.x + CS / 2 - q.cx) - CS / 2), Math.max(0, Math.abs(c.y + CS / 2 - q.cy) - CS / 2)) < q.R * 1.45, lifts = [S.lift, S.rise[0], S.rise[1], 0], foc = [0, 0, S.r0, S.r1], here = [-view.x, -view.y, 1, 0], use = (n, u) => { const p = program(n); gl.useProgram(p.id); for (const k in u) set(p, k, u[k]); return p; };
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SN, SN); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.2, 2);
    let p = use('cellDepth', { uSh2: M, uLift: lifts, uFocus: foc, uPlane: plane() }); drawCells(p, near, true); drawTall(p, near); p = use('treeDepth', { uSh2: M, uLift: lifts, uFocus: foc, uPlane: plane() }); drawTrees(p, near);
    const cast = (o, z, pl) => { let p = use('slabDepth', { uSh2: M, uCell: here, uSlab: [z, o.thick, 1, 0], uPlane: pl }); draw(o.side); p = use('mask', { uVP: M, uCell: here, uPlane: pl, uZ: z - 1 }); draw(o.top); set(p, 'uZ', z - o.thick); draw(o.top); };
    if (piece && S.lift > 1) cast(piece, S.lift, plane()); pair.forEach((o, i) => { if (S.rise[i] > 1) cast(o, S.rise[i], NOPLANE); }); if (piece && piece.knob && S.handle) { use('knobDepth', { uSh2: M, uAt: knobAt() }); draw(knob); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if (flatKey !== highFor) { highFor = flatKey; gl.bindFramebuffer(gl.FRAMEBUFFER, htF); gl.viewport(0, 0, HN, HN); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); p = use('cellHigh', { uHtK: SH.H, uLift: [0, 0, 0, 0], uFocus: foc, uPlane: NOPLANE }); drawCells(p, near); drawTall(p, near); gl.bindTexture(gl.TEXTURE_2D, htT); gl.generateMipmap(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, null); }
  }
  let highFor = '', turn = 0;
  const col = k => lin(L[k]), NOPLANE = [0, 0, 0, 0], plane = () => [S.plane[0], S.plane[1], S.plane[2] - view.x, S.plane[3] - view.y];
  E.height = (x, y) => S.lift + (x - S.plane[2]) * S.plane[0] + (y - S.plane[3]) * S.plane[1];
  function common(name, c, u) {
    const p = program(name); gl.useProgram(p.id); const D = sunD(); set(p, 'uVP', c.VP); set(p, 'uEye', c.eye); set(p, 'uSunD', D); set(p, 'uSunC', L.sun); set(p, 'uSkyC', L.skyL); set(p, 'uGndC', L.gnd); set(p, 'uHzW', srgb(L.hzW)); set(p, 'uHzE', srgb(L.hzE)); set(p, 'uZen', srgb(L.zen)); set(p, 'uExp', L.exp); set(p, 'uRaw', S.raw || 0);
    set(p, 'uHz', L.haze || [view.dist * .92, 1 / (view.dist * 1.5 + 14000), .97, 1.25]); set(p, 'uSh', SH.uv); set(p, 'uShK', SH.K); set(p, 'uShR', [...SH.R, 0]); set(p, 'uLr', SH.lr); set(p, 'uLu', SH.lu); set(p, 'uHtK', SH.H); set(p, 'uB', 0); set(p, 'uShT', 1); set(p, 'uShD', 2); set(p, 'uHt', 3); set(p, 'uFar', 4); set(p, 'uTx', 5); set(p, 'uLoad', 7); set(p, 'uView', [view.x, view.y]); set(p, 'uFarK', NOPLANE);
    set(p, 'uFocus', [0, 0, S.r0, S.r1]); set(p, 'uLift', [S.lift, S.rise[0], S.rise[1], 0]); set(p, 'uDim', [S.hush, S.hushIn, 0, 0]); set(p, 'uPlane', NOPLANE); set(p, 'uGrow', 1); set(p, 'uIn', 0); set(p, 'uCell', [-view.x, -view.y, 1, 0]); for (const k in u) set(p, k, u[k]); return p;
  }
  E.draw = () => {
    const w = canvas.width, h = canvas.height, c = camera(w, h), fb = frame(w, h), pl = plane(), up = piece && S.lift > .5; let p; prepare(); bind(); mark(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, loadT); gl.activeTexture(gl.TEXTURE6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.f); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.stencilMask(255); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); common('sky', c, { uInv: invert(c.VP) }); draw(quad); gl.enable(gl.STENCIL_TEST);
    if (piece) { gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); gl.colorMask(false, false, false, false); common('mask', c, { uZ: 0 }); draw(piece.top); gl.colorMask(true, true, true, true); }
    /* ground, streets, water */
    gl.stencilFunc(gl.NOTEQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); p = common('flat', c, { uZ: 0, uFarK: [farK[0] - view.x, farK[1] - view.y, farK[2], farT ? farK[3] : 0], uKind: 0, uCol: col('board') }); if (board) draw(board); set(p, 'uKind', 1); set(p, 'uCol', col('street')); if (city) draw(city); set(p, 'uKind', 2); set(p, 'uCol', col('water')); if (lake) draw(lake); if (rivers) draw(rivers);
    for (const d of S.decals) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); five(d.t); common('decal', c, { uTxt: [d.x - view.x, d.y - view.y, d.w, d.h], uTxtR: d.r, uZ: 0, uInk: d.ink }); draw(card); gl.disable(gl.BLEND); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    /* the hole the piece leaves */
    if (up) {
      gl.stencilFunc(gl.EQUAL, 1, 255); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); common('slab', c, { uSlab: [0, piece.thick, -1, 0], uLay0: col('lay0'), uLay1: col('lay1') }); draw(piece.side); gl.disable(gl.CULL_FACE);
      const f = S.floor; if (f) five(f.t); common('slabFlat', c, { uSlab: [0, piece.thick, -1, 0], uCol: col('floor'), uTxt: f ? [f.x - view.x, f.y - view.y, 1 / f.w, 1 / f.h] : NOPLANE, uTxtR: f ? f.r : NOPLANE }); draw(piece.top);
    }
    /* the board of the piece, with its water */
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 4);
    if (piece) { gl.stencilFunc(gl.ALWAYS, 2, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); common('slabFlat', c, { uSlab: [S.lift, 0, 1, 0], uPlane: pl, uCol: col('street'), uFarK: [farK[0] - view.x, farK[1] - view.y, farK[2], farT ? farK[3] : 0] }); draw(piece.top); gl.stencilFunc(gl.EQUAL, 2, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.depthFunc(gl.ALWAYS); gl.depthMask(false); common('flat', c, { uZ: S.lift, uPlane: pl, uKind: 2, uIn: 1 - S.hushIn, uCol: col('water'), uFarK: NOPLANE }); if (rivers) draw(rivers); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); }
    gl.disable(gl.STENCIL_TEST);
    pair.forEach((o, i) => { if (S.rise[i] < .5) return; common('slabFlat', c, { uSlab: [.6, 0, -1, 0], uCol: mul3(col('floor'), .8), uTxt: NOPLANE }); draw(o.top); common('slabFlat', c, { uSlab: [S.rise[i], 0, 1, 0], uCol: col('street'), uDim: [S.hush, 0, 0, 0] }); draw(o.top); }); gl.disable(gl.POLYGON_OFFSET_FILL);
    const edge = (o, z, pn) => { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); common('slab', c, { uSlab: [z, o.thick, 1, 0], uPlane: pn, uLay0: col('lay0'), uLay1: col('lay1') }); draw(o.side); gl.disable(gl.CULL_FACE); common('slabFlat', c, { uSlab: [z, o.thick, -1, 0], uPlane: pn, uTxt: NOPLANE, uCol: mul3(col('lay1'), .5) }); draw(o.top); };
    if (up) edge(piece, S.lift, pl); pair.forEach((o, i) => { if (S.rise[i] > .5) edge(o, S.rise[i], NOPLANE); });
    /* the city */
    const seen = b => visible(b, c.VP); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); p = common('cell', c, { uPlane: pl, uWall: col('wall'), uRoof: col('roof'), uPad: col('pad'), uPark: col('park') }); E.stats.tris = drawCells(p, seen) / 3 | 0; drawTall(p, seen); p = common('tree', c, { uPlane: pl, uTree: col('tree') }); drawTrees(p, seen, view.dist < 13000);
    if (piece && piece.knob && S.handle) { common('knob', c, { uAt: knobAt(), uMetal: lin(L.brass) }); draw(knob); } gl.disable(gl.CULL_FACE);
    /* the cut, and the threads across it */
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (piece) { const px = 2 * view.dist / (c.k * h), a = Math.max(0, 1 - S.pull * 9); if (a > 0) { common('seam', c, { uZ: S.lift + PAD + .5, uPlane: pl, uW: Math.max(9, 1.6 * px), uInk: [...lin('#2c2340'), .8 * a * (S.seam ?? 1)] }); gl.depthMask(false); draw(piece.side); gl.depthMask(true); } }
    if (piece && piece.thr && S.silk) { common('thread', c, { uPlane: pl, uThr: [S.pull, S.frays, S.hem, S.arch], uZt: S.lift, uWide: S.wide, uPx: [w / 2, h / 2, S.thread * S.wide * c.k * h / 4, S.minpx], uOn: S.on, uSide: S.side, uSilk: S.silk.flat(), uAmbT: mul3(L.skyL, .85) }); gl.bindVertexArray(piece.thr.a); gl.drawElementsInstanced(gl.TRIANGLES, piece.thr.tr, gl.UNSIGNED_SHORT, 0, piece.thr.n); } gl.disable(gl.BLEND);
    /* onto the page */
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb.g); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); p = program('post'); gl.useProgram(p.id); five(fb.t); set(p, 'uTx', 5); set(p, 'uPost', [w, h, S.raw ? 0 : .016, S.raw ? 0 : .22]); set(p, 'uTilt', [S.tilt[0], S.tilt[1], S.tilt[2] * h / 100, 0]); draw(quad); five(blank); gl.bindSampler(1, null); E.need = false;
  };
  return E;
}
root.Engine = { create, LOOK, lin };
})(typeof window !== 'undefined' ? window : globalThis);
