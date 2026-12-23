/* The picture: New York with one light for each bench, and the 40 m around one bench as a paper model under a real sun.
   WebGL2, no library. Metres on the map grid; everything is drawn relative to an origin near what is looked at. */
import {houses, leaves, benchMesh, sitterMesh, earcut, R, SIZE, PAINT} from './mesh.js';
import {street, ring, HALF} from './paint.js';
import {EYE} from './data.js';

/* ---------- small matrices, column by column ---------- */
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3]; return o; };
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function look(eye, f, up = [0, 0, 1]) {
  f = norm(f); let s = cross(f, up); s = Math.hypot(...s) < 1e-6 ? [1, 0, 0] : norm(s); const u = cross(s, f);
  return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]);
}
export function lens(fovy, aspect, n, f, sx = 0, sy = 0) { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
function invert(m) {
  const o = new Float64Array(16), a = Array.from(m), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[4 * c + r]) > Math.abs(a[4 * c + p])) p = r;
    for (let k = 0; k < 4; k++) { [a[4 * k + c], a[4 * k + p]] = [a[4 * k + p], a[4 * k + c]]; [I[4 * k + c], I[4 * k + p]] = [I[4 * k + p], I[4 * k + c]]; }
    const d = a[4 * c + c]; for (let k = 0; k < 4; k++) { a[4 * k + c] /= d; I[4 * k + c] /= d; }
    for (let r = 0; r < 4; r++) if (r !== c) { const q = a[4 * c + r]; for (let k = 0; k < 4; k++) { a[4 * k + r] -= q * a[4 * k + c]; I[4 * k + r] -= q * I[4 * k + c]; } } }
  return Float32Array.from(I, (v, i) => (o[i] = v, v));
}

/* ---------- shaders ---------- */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
layout(std140) uniform Scene { mat4 uVP, uL, uInv; vec4 uEye, uSun, uSunC, uSkyC, uBnc, uTop, uMid, uLow, uM, uV, uLeafA, uLeafB; vec4 uSeat[8]; };
`;                                                     // uM: time, dome, shadow on, texel. uV: width, height, seats, pixel ratio
const RISE = `float rise(float r, float g){ g=clamp(g*1.8-r/${R}.*.8,0.,1.); float q=g-1.; return g<=0.?0.:1.+2.1*q*q*q+1.1*q*q; }`;
const LIT = `uniform sampler2DShadow uSh;
vec3 dec(vec3 c){ return pow(c,vec3(2.2)); } vec3 enc(vec3 c){ return pow(clamp(c/(1.+max(c-.9,0.)*.6),0.,1.),vec3(.4545)); }
float shade(vec3 P, vec3 N){
  if(uM.z<.5) return 0.;
  vec4 q=uL*vec4(P+N*.09+uSun.xyz*.05,1.); vec3 c=q.xyz*.5+.5; if(min(c.x,c.y)<=.002||max(c.x,c.y)>=.998) return 1.;
  float s=0.,t=uM.w; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uSh,vec3(c.xy+vec2(i,j)*t*1.25,c.z))*float((2-abs(i))*(2-abs(j)));
  return s/16.;
}
float seats(vec3 P, float s){ for(int i=0;i<8;i++){ if(float(i)>=uV.z) break; float d=distance(P.xy,uSeat[i].xy); s=mix(s,uSeat[i].z,1.-smoothstep(1.35,2.1,d)); } return s; }
vec3 light(vec3 a, vec3 N, float sh, float ao){
  float d=max(dot(N,uSun.xyz),0.); if(N.z>.7) d=mix(d,1.,.45*(1.-smoothstep(0.,.8,uSun.z)));
  return a*(uSunC.rgb*d*sh+mix(uBnc.rgb,uSkyC.rgb,N.z*.5+.5)*ao);
}
`;
const FAR = `vec3 dome(vec3 d){ float e=max(d.z,0.); vec3 c=mix(uLow.rgb,uMid.rgb,smoothstep(0.,.34,e)); c=mix(c,uTop.rgb,smoothstep(.25,.95,e));
  float g=max(dot(d,uSun.xyz),0.), v=smoothstep(-.09,.05,uSun.z); return c+(vec3(1.,.86,.6)*pow(g,9.)*.22+vec3(1.,.95,.8)*pow(g,120.)*.5)*v*(1.-c*.5); }
vec3 mist(vec3 c, vec3 P){ if(uM.y<=0.) return c; vec3 q=P-uEye.xyz; float l=length(q); vec3 h=dome(normalize(vec3(q.xy,abs(q.z)*.2))); return mix(c,h,uM.y*smoothstep(22.,260.,l)*.86); }
`;
const SRC = {
  sky: [`out vec2 vQ; void main(){ vQ=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(vQ,1.,1.); }`,
    `in vec2 vQ; uniform vec4 uCity, uDeepA, uDeepB; out vec4 o; ${FAR}
    float hash(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
    void main(){ float t=vQ.y*.5+.5; vec3 c=mix(uLow.rgb,uMid.rgb,smoothstep(-.12,.52,t)); c=mix(c,uTop.rgb,smoothstep(.4,1.,t));
      c=mix(c,mix(uDeepB.rgb,uDeepA.rgb,smoothstep(0.,.9,t)),uCity.x);
      if(uM.y>0.){ vec4 f=uInv*vec4(vQ,.5,1.); vec3 d=normalize(f.xyz/f.w-uEye.xyz), s=dome(d);
        if(uSun.z<-.1&&d.z>.05){ vec3 k=floor(d*90.); float h=hash(k); vec3 u=fract(d*90.)-.5; s+=step(.986,h)*smoothstep(.22,.0,length(u))*smoothstep(-.1,-.25,uSun.z)*.8; } c=mix(c,s,uM.y); }
      o=vec4(c,1.); }`],
  solid: [`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aT;
    uniform vec4 uOff, uRot; out vec3 vP, vN; out vec4 vC; out vec2 vT; ${RISE}
    void main(){ vec3 p=aP, n=aN; if(uOff.w>.5){ mat2 m=mat2(uRot.x,uRot.y,-uRot.y,uRot.x); p*=uRot.z; p.xy=m*p.xy; n.xy=m*n.xy; p*=uOff.z; } else p.z*=rise(length(p.xy),uOff.z);
      vP=vec3(p.xy+uOff.xy,p.z); vN=n; vC=aC; vT=aT; gl_Position=uVP*vec4(vP,1.); }`,
    `in vec3 vP, vN; in vec4 vC; in vec2 vT; uniform vec4 uRot, uOff; out vec4 o; ${LIT}${FAR}
    void main(){ int k=int(vC.a*255.+.5); vec3 a=dec(vC.rgb), N=normalize(vN); float ao=1., pane=0.;
      vec3 glow=vec3(0.);
      if(k==1){ float H=floor(vC.r*255.+.5)+vC.g, L=vC.b*85.; a=vec3(.895,.895,.88); ao=mix(.7,1.,smoothstep(0.,12.,vP.z));
        /* openings, drawn for scale: shops at the foot, a window about every 3 m on every floor */
        float n=max(1.,floor((L+.4)/2.9)), sx=L/n, x=vT.x/sx, up=vT.y-4.2, m=max(1.,floor((H-4.6)/3.25)), sy=(H-4.6)/m, y=up/sy; vec2 c=vec2(floor(x),floor(y)), q=vec2((fract(x)-.5)*sx,(fract(y)-.52)*sy), f=fwidth(vT)*.75+.004; float w=0., id=fract(sin(dot(c+floor(vN.xy*37.),vec2(12.9898,78.233)))*43758.5453);
        if(H>7.&&up>0.&&y<m) w=(1.-smoothstep(.52-f.x,.52+f.x,abs(q.x)))*(1.-smoothstep(.86-f.y,.86+f.y,abs(q.y)));
        else if(vT.y<4.2&&H>4.8&&L>3.) w=.8*(1.-smoothstep(sx*.5-.24-f.x,sx*.5-.24+f.x,abs(q.x)))*smoothstep(.55-f.y,.55+f.y,vT.y)*(1.-smoothstep(3.2-f.y,3.2+f.y,vT.y));
        w*=1.-smoothstep(.45,1.3,max(f.x,f.y)); if(x<0.||x>n) w=0.;
        float on=step(id,mix(0.,.46,smoothstep(.07,-.09,uSun.z))); a*=1.-w*.34; glow=vec3(1.,.62,.25)*w*on*mix(.5,1.,fract(id*91.))*1.05;
        pane=w*uM.y*(1.-on*.8); ao*=1.+.24*uM.y; }
      if(k==3){ float s=(vT.x+vT.y)*.7071/1.1, f=fwidth(s), h=abs(fract(s)-.5)*2.; float l=1.-smoothstep(.2,.2+2.*f,h); a=mix(a,vec3(.03,.06,.2),mix(l,.2,smoothstep(.25,.6,f))*.75);
        o=vec4(enc(a*(uSkyC.rgb*1.15+uSunC.rgb*.5)),1.); return; }
      if(k==6){ float f=fwidth(vT.x), r=abs(fract(vT.x/1.7)-.5)*1.7, g=abs(fract(vT.y/6.5)-.5)*6.5, e=fwidth(vT.y); float rib=1.-smoothstep(.16-f,.16+f,r), gir=1.-smoothstep(.3-e,.3+e,g); a*=mix(.78,1.5,max(rib,gir)); ao=mix(.62,1.15,max(rib,gir)); }
      if(k==5){ o=vec4(vC.rgb*mix(.55,1.,uM.z),1.); return; }
      float s=k==4?uRot.w:shade(vP,N); vec3 c=light(a,N,s,ao)+glow; if(k==4) c+=a*.1; c=enc(c);
      /* from the seat the panes mirror the sky */
      if(pane>0.){ vec3 V=normalize(vP-uEye.xyz), M=reflect(V,N); c=mix(c,mix(vec3(.16,.22,.36)*(.35+uSkyC.b*1.4),dome(vec3(M.xy,abs(M.z))),.38+.5*pow(1.-abs(dot(V,N)),2.)),pane*.86); }
      o=vec4(mist(c,vP),1.); }`],
  flat: [`layout(location=0) in vec3 aP; layout(location=1) in vec2 aT; uniform vec4 uOff; out vec3 vP; out vec2 vT; void main(){ vP=vec3(aP.xy+uOff.xy,aP.z); vT=aT; gl_Position=uVP*vec4(vP,1.); }`,
    `in vec3 vP; in vec2 vT; uniform sampler2D uTex; uniform vec4 uOff, uPart; out vec4 o; ${LIT}${FAR}
    void main(){ vec3 N=vec3(0.,0.,1.), a; float r=distance(vP.xy,uOff.xy);
      if(uPart.x>1.5){ o=vec4(enc(uPart.yzw*(uSkyC.rgb*.8+uSunC.rgb*.42)),uOff.z); return; }
      a=dec(texture(uTex,vT).rgb); if(uPart.x<.5&&uM.y>0.) a=mix(a,vec3(.50,.51,.53),smoothstep(31.,40.,r)*uM.y);
      float s=seats(vP,shade(vP,N)); o=vec4(mist(enc(light(a,N,s,1.)),vP),uOff.z); }`],
  leaf: [`layout(location=0) in vec4 aI; uniform vec4 uOff, uLeaf; out vec3 vP, vN; out float vS; ${RISE}
    void main(){ vec2 q=gl_VertexID==0?vec2(0.,1.):gl_VertexID==1?vec2(-.52,.1):gl_VertexID==2?vec2(.52,.1):vec2(0.,-1.);
      float s=aI.w, h1=fract(s*157.31), h2=fract(s*911.7), h3=fract(s*3571.3), a=h1*6.283, b=acos(2.*h2-1.); vec3 n=vec3(sin(b)*cos(a),sin(b)*sin(a),cos(b));
      vec3 t=normalize(cross(n,abs(n.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.))), u=cross(n,t); float c=h3*6.283; vec3 T=t*cos(c)+u*sin(c), U=cross(n,T);
      float g=rise(length(aI.xy),uOff.z*1.35-.35), z=uLeaf.x*(.75+.5*h3)*step(fract(s*7919.),uLeaf.y)*g;
      vec3 p=aI.xyz; p.z*=mix(.6,1.,g); float w=uM.x*1.1+aI.x*.21+aI.y*.17; p.xy+=vec2(sin(w+s*4.),cos(w*.83+s*5.))*.045*uLeaf.z*p.z*.12;
      p+=(T*q.x+U*q.y)*z; vP=vec3(p.xy+uOff.xy,p.z); vN=n; vS=s; gl_Position=uVP*vec4(vP,1.); }`,
    `in vec3 vP, vN; in float vS; out vec4 o; ${LIT}${FAR}
    void main(){ vec3 N=normalize(vN), S=uSun.xyz, V=normalize(uEye.xyz-vP); float s=shade(vP,S), h=fract(vS*431.7); vec3 a=dec(mix(uLeafA.rgb,uLeafB.rgb,h));
      float d=abs(dot(N,S)), k=pow(max(dot(-V,S),0.),3.); vec3 c=a*(uSkyC.rgb*mix(.85,1.25,clamp(vP.z/14.,0.,1.))+uSunC.rgb*s*(.42+.62*d))+a*vec3(1.5,1.35,.35)*uSunC.rgb*s*k*1.1;
      o=vec4(mist(enc(c),vP),1.); }`],
  plain: [`layout(location=0) in vec2 aP; uniform vec4 uOff; void main(){ gl_Position=uVP*vec4(aP-uOff.xy,uOff.z,1.); }`, `uniform vec4 uCol; out vec4 o; void main(){ o=vec4(uCol.rgb,1.)*uCol.a; }`],
  blob: [`uniform vec4 uOff, uAt; out vec2 vQ; void main(){ vQ=vec2((gl_VertexID&1)==0?-1.:1.,gl_VertexID>1?1.:-1.); gl_Position=uVP*vec4(uOff.xy+vQ*uAt.x,uAt.y,1.); }`,
    `in vec2 vQ; uniform vec4 uCol, uAt; out vec4 o; void main(){ float k=1.-smoothstep(uAt.z,1.,length(vQ)); o=vec4(uCol.rgb,1.)*uCol.a*k*k; }`],
  line: [`layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC; uniform vec4 uOff; out vec4 vC; out vec2 vD; out float vW;
    void main(){ vec4 a=uVP*vec4(aA.xyz-uOff.xyz,1.), b=uVP*vec4(aB.xyz-uOff.xyz,1.); float e=.05; vC=vec4(aC.rgb*aC.a,aC.a); vD=vec2(0.); vW=0.;
      if(a.w<e&&b.w<e){ gl_Position=vec4(2.,2.,2.,1.); return; } if(a.w<e) a=mix(a,b,(e-a.w)/(b.w-a.w)); else if(b.w<e) b=mix(b,a,(e-b.w)/(a.w-b.w));
      vec2 p=a.xy/a.w*uV.xy*.5, q=b.xy/b.w*uV.xy*.5, d=q-p; float l=length(d); d=l<.001?vec2(1.,0.):d/l; float w=aA.w*uV.w*.5+.7; bool end=gl_VertexID>1; float s=(gl_VertexID&1)==0?-1.:1.;
      vec4 c=end?b:a; vec2 o=vec2(-d.y,d.x)*s*w+d*(end?1.:-1.)*min(w*.5,1.); c.xy+=o/uV.xy*2.*c.w; vD=vec2(aB.w>0.?(end?l:0.)/(aB.w*uV.w):0.,s*w); vW=aA.w*uV.w*.5; gl_Position=c; }`,
    `in vec4 vC; in vec2 vD; in float vW; out vec4 o; void main(){ float a=clamp(vW+.5-abs(vD.y),0.,1.); if(fract(vD.x)>.5) discard; o=vC*a; }`],
  stem: [`layout(location=0) in vec2 aP; layout(location=1) in float aH; layout(location=2) in vec4 aC; uniform vec4 uOff, uStem; out vec4 vC;
    void main(){ vec4 a=uVP*vec4(aP-uOff.xy,0.,1.), b=uVP*vec4(aP-uOff.xy,aH*uStem.x,1.); vec2 p=a.xy/a.w*uV.xy, q=b.xy/b.w*uV.xy, d=normalize(q-p+vec2(0.,1e-5)); bool top=gl_VertexID>1; float s=(gl_VertexID&1)==0?-1.:1.;
      vec4 c=top?b:a; c.xy+=vec2(-d.y,d.x)*s*uStem.y*uV.w/uV.xy*c.w; vC=vec4(aC.rgb,1.)*(top?uStem.z:uStem.z*.12); gl_Position=aH<-.5?vec4(2.):c; }`,
    `in vec4 vC; out vec4 o; void main(){ o=vC; }`],
  dot: [`layout(location=0) in vec2 aP; layout(location=1) in float aH; layout(location=2) in vec4 aC; layout(location=3) in float aS; uniform vec4 uOff, uStem; out vec2 vQ; out vec4 vC; flat out float vS; out float vR;
    void main(){ vec2 q=vec2((gl_VertexID&1)==0?-1.:1.,gl_VertexID>1?1.:-1.); vec4 c=uVP*vec4(aP-uOff.xy,aH*uStem.x,1.); float r=uStem.w*uV.w, k=aS<.5?3.2:1.5; vQ=q*k; vC=aC; vS=aS; vR=r; c.xy+=q*k*r/uV.xy*2.*c.w; gl_Position=aH<-.5?vec4(2.):c; }`,
    `in vec2 vQ; in vec4 vC; flat in float vS; in float vR; out vec4 o;
    void main(){ float d, p=1./vR; vec2 q=vQ; if(vS<.5) d=length(q)-1.; else if(vS<1.5) d=max(abs(q.x),abs(q.y))-.82; else if(vS<2.5) d=max(abs(q.x)*.866+q.y*.5,-q.y)-.62; else d=(abs(q.x)+abs(q.y))*.7071-.86;
      float a=clamp(.5-d/p*1.,0.,1.); vec3 c=vC.rgb; float rim=vS<.5?0.:clamp(1.-abs(d+p*.5)/(p*1.1),0.,1.)*.55; c=mix(c,vec3(1.),rim*smoothstep(2.,4.5,vR)); vec4 u=vec4(c,1.)*a;
      if(vS<.5){ float g=exp(-max(d,0.)*1.9)*(1.-smoothstep(1.5,2.2,d))*.5*vC.a; u.rgb+=vec3(1.,.78,.25)*g*(1.-a); u.a+=g*.72*(1.-a); } o=u; }`],
  glow: [`uniform vec4 uAt, uSize; out vec2 vQ; void main(){ vQ=vec2((gl_VertexID&1)==0?-1.:1.,gl_VertexID>1?1.:-1.); vec4 c=uVP*vec4(uAt.xyz,1.); c.xy+=vQ*uSize.x*uV.w/uV.xy*2.*c.w; if(uAt.w>.5) c.z=c.w*.99999; gl_Position=c; }`,
    `in vec2 vQ; uniform vec4 uSize, uCol; out vec4 o;
    void main(){ float r=length(vQ)*uSize.x, p=1.2, R=uSize.y; float a=clamp((R-r)/p+.5,0.,1.), h=0.; if(uSize.z>0.){ float x=max(r-R,0.)/max(uSize.x-R,1.); h=pow(1.-min(x,1.),3.2)*uSize.z; }
      if(uSize.w>0.){ float w=clamp((2.-abs(r-R))/p+.5,0.,1.), g=atan(vQ.y,vQ.x)/6.2832*uSize.w; o=vec4(uCol.rgb,1.)*w*step(.42,fract(g))*uCol.a; return; }
      o=(vec4(mix(uCol.rgb,vec3(1.),smoothstep(R,R*.2,r)*.55),1.)*a+vec4(uCol.rgb*h,h*.8)*(1.-a))*uCol.a; }`],
  card: [`layout(location=0) in vec3 aP; layout(location=1) in vec3 aK; uniform vec4 uOff; out vec3 vK; out vec3 vP; void main(){ vP=vec3(aP.xy+uOff.xy,aP.z); vK=aK; gl_Position=uVP*vec4(vP,1.); }`,
    `in vec3 vK; in vec3 vP; out vec4 o; ${LIT}${FAR}
    void main(){ bool tree=vK.x>.5; vec3 a=tree?dec(uLeafA.rgb)*.8:vec3(.70,.72,.78); vec3 c=enc(a*(uSkyC.rgb*1.05+uSunC.rgb*(tree?.25:.2)));
      vec3 h=dome(normalize(vec3(vP.xy-uEye.xy,18.))); c=mix(c,h,clamp(.22+vK.y/420.,.22,.72)); o=vec4(c,1.)*uM.y; }`],
  dSolid: [`layout(location=0) in vec3 aP; uniform vec4 uOff, uRot; ${RISE} void main(){ vec3 p=aP; if(uOff.w>.5){ p*=uRot.z*uOff.z; p.xy=mat2(uRot.x,uRot.y,-uRot.y,uRot.x)*p.xy; } else p.z*=rise(length(p.xy),uOff.z); gl_Position=uL*vec4(p.xy+uOff.xy,p.z,1.); }`, `void main(){}`],
  dLeaf: [null, `void main(){}`]
};
SRC.dLeaf[0] = SRC.leaf[0].replace('gl_Position=uVP*', 'gl_Position=uL*');

/* ---------- light and colour of the day, by the height of the sun in degrees ---------- */
const H = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const KEYS = [
  [-18, '#070b26', '#0c1238', '#171d4c', [0, 0, 0], [.022, .030, .085], [.012, .014, .034]],
  [-7, '#141a52', '#33307e', '#8e4d80', [0, 0, 0], [.070, .070, .165], [.050, .034, .052]],
  [-1, '#26398f', '#7c5fae', '#f58a6c', [.16, .06, .03], [.150, .150, .300], [.110, .070, .080]],
  [4, '#2a5db6', '#7d8ed2', '#ffba86', [.78, .38, .17], [.200, .215, .390], [.150, .110, .100]],
  [12, '#1f66c8', '#5f9ce3', '#f6dcbd', [.92, .62, .36], [.205, .265, .455], [.150, .135, .125]],
  [28, '#155fcb', '#418fe8', '#b5d9f4', [.88, .74, .54], [.200, .288, .480], [.145, .145, .145]],
  [75, '#1058c9', '#3484e4', '#93c8f3', [.85, .77, .61], [.200, .290, .470], [.150, .150, .150]]
].map(k => [k[0], H(k[1]), H(k[2]), H(k[3]), k[4], k[5], k[6]]);
export function weather(el) {
  let i = 0; while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], t = Math.max(0, Math.min(1, (el - a[0]) / (b[0] - a[0]))), m = k => a[k].map((v, j) => v + (b[k][j] - v) * t);
  return {top: m(1), mid: m(2), low: m(3), sun: m(4), sky: m(5), bounce: m(6)};
}
/* the map of the whole city keeps a deeper tone than the street: water above, water below, land, parks */
const CITY = [[-18, '#050a28', '#0a1340', '#16225c', '#14344f'], [-8, '#0d1650', '#1f2a78', '#2b3890', '#25507f'], [-1, '#1c2d84', '#6a4c9b', '#4a57b8', '#3a78a8'], [4, '#1c42a0', '#8c62a4', '#4b70cf', '#3f93b4'], [11, '#124aad', '#3f76c8', '#3b80df', '#3aa1bb'], [30, '#0e48a8', '#2a69bf', '#377fe0', '#36a3b8'], [75, '#0d46a6', '#2868bf', '#357ddf', '#35a2b6']].map(k => [k[0], ...k.slice(1).map(H)]);
export function water(el) { let i = 0; while (i < CITY.length - 2 && el > CITY[i + 1][0]) i++; const a = CITY[i], b = CITY[i + 1], t = Math.max(0, Math.min(1, (el - a[0]) / (b[0] - a[0]))); return [1, 2, 3, 4].map(k => a[k].map((v, j) => v + (b[k][j] - v) * t)); }
/* the trees through the year: two greens, and how many of the leaves are out */
const YEARLY = [[1, '#8d7f78', '#a79a8f', .16], [95, '#93887c', '#b0a58f', .16], [112, '#a9c65a', '#d3de83', .55], [135, '#58a94a', '#a5d162', .95], [170, '#2f8f4e', '#7cc25a', 1], [255, '#2f8a4a', '#82bf55', 1], [285, '#c99b2b', '#8fae45', .97], [305, '#d9772b', '#f0b534', .8], [325, '#a5683a', '#c79a55', .3], [340, '#8d7f78', '#a79a8f', .16], [366, '#8d7f78', '#a79a8f', .16]].map(k => [k[0], H(k[1]), H(k[2]), k[3]]);
export function foliage(d) { let i = 0; while (i < YEARLY.length - 2 && d > YEARLY[i + 1][0]) i++; const a = YEARLY[i], b = YEARLY[i + 1], t = Math.max(0, Math.min(1, (d - a[0]) / (b[0] - a[0]))); return {a: a[1].map((v, j) => v + (b[1][j] - v) * t), b: a[2].map((v, j) => v + (b[2][j] - v) * t), share: a[3] + (b[3] - a[3]) * t}; }

/* ---------- the renderer ---------- */
export class Scene {
  constructor(canvas, small) {
    const gl = this.gl = canvas.getContext('webgl2', {antialias: true, alpha: false, powerPreference: 'high-performance'}); if (!gl) throw Error('This browser has no WebGL2.');
    this.canvas = canvas; this.small = small; this.S = small ? 1536 : 2048; this.discs = new Map(); this.P = {}; this.block = new Float32Array(128); this.stale = true; this.shadowKey = '';
    for (const k in SRC) this.P[k] = this.program(...SRC[k]);
    this.ubo = gl.createBuffer(); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.block.byteLength, gl.DYNAMIC_DRAW);
    this.none = gl.createVertexArray();
    const t = this.depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.S, this.S);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.plate(); this.furniture();
    this.lineBuf = gl.createBuffer(); this.lineVao = this.vao([[this.lineBuf, 40, [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16], [2, 4, gl.UNSIGNED_BYTE, 32, true]], 1]]);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, HEAD + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h) + '\n' + s.slice(0, 300)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const b = gl.getUniformBlockIndex(p, 'Scene'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    gl.useProgram(p); if (u.uSh) gl.uniform1i(u.uSh, 1); if (u.uTex) gl.uniform1i(u.uTex, 0); return {p, u};
  }
  use(k) { const q = this.P[k]; this.gl.useProgram(q.p); return (n, ...v) => { const l = q.u[n]; if (l) this.gl.uniform4f(l, ...v); }; }
  vao(parts) { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [buf, stride, at, div] of parts) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (const [loc, n, type, off, nm] of at) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, !!nm, stride, off); if (div) gl.vertexAttribDivisor(loc, div); } } gl.bindVertexArray(null); return v; }
  buffer(data, use) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); return b; }
  solid(mesh) { const gl = this.gl, b = this.buffer(mesh.data()); return {b, n: mesh.n, v: this.vao([[b, SIZE, [[0, 3, gl.FLOAT, 0], [1, 3, gl.BYTE, 12, true], [2, 4, gl.UNSIGNED_BYTE, 16, true], [3, 2, gl.FLOAT, 20]]]])}; }
  texture(c, wrap) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  }
  /* the plate under a disc: the street, the ring around it, its edge */
  plate() {
    const N = 120, a = [], P = (r, i, z, u, v) => { const t = i / N * 2 * Math.PI; a.push(Math.sin(t) * r, Math.cos(t) * r, z, u, v); }, R1 = R + .25, R2 = 45.6, uv = (r, i) => { const t = i / N * 2 * Math.PI; return [(Math.sin(t) * r / HALF + 1) / 2, (1 - Math.cos(t) * r / HALF) / 2]; };
    for (let i = 0; i < N; i++) { a.push(0, 0, 0, .5, .5); P(R1, i + 1, 0, ...uv(R1, i + 1)); P(R1, i, 0, ...uv(R1, i)); }
    const n0 = 3 * N; for (let i = 0; i < N; i++) for (const [r, j, v] of [[R1, i, 0], [R1, i + 1, 0], [R2, i + 1, 1], [R1, i, 0], [R2, i + 1, 1], [R2, i, 1]]) P(r, j, 0, 1 - j / N, v);
    const n1 = 9 * N; for (let i = 0; i < N; i++) for (const [j, z] of [[i, 0], [i, -1.7], [i + 1, -1.7], [i, 0], [i + 1, -1.7], [i + 1, 0]]) P(R2, j, z, 0, 0);
    const n2 = 15 * N; for (let i = 0; i < N; i++) for (const [r, j] of [[R1, i], [R1, i + 1], [900, i + 1], [R1, i], [900, i + 1], [900, i]]) P(r, j, -.03, 0, 0);
    const n3 = 21 * N; for (let i = 0; i < N; i++) for (const [j, z] of [[i, 0], [i, -2.6], [i + 1, -2.6], [i, 0], [i + 1, -2.6], [i + 1, 0]]) P(R1, j, z, 0, 0);
    const b = this.buffer(new Float32Array(a)), gl = this.gl; this.plateVao = this.vao([[b, 20, [[0, 3, gl.FLOAT, 0], [1, 2, gl.FLOAT, 12]]]]); this.plateAt = [0, n0, n0, n1 - n0, n1, n2 - n1, n2, n3 - n2, n3, 6 * N];
  }
  furniture() { this.kit = {}; for (const k of ['flat', 'back', 'bar']) this.kit[k] = this.solid(benchMesh(k)); this.kit.sitter = this.solid(sitterMesh()); }

  /* ---------- the city ---------- */
  setLand(land) {
    const gl = this.gl, tri = k => { const o = []; for (const p of land) if (p.k === k) { const flat = p.r.flat(), holes = []; let c = 0; p.r.forEach((r, i) => { if (i) holes.push(c); c += r.length / 2; }); for (const i of earcut(flat, holes)) o.push(flat[2 * i], flat[2 * i + 1]); } const b = this.buffer(new Float32Array(o)); return {n: o.length / 2, v: this.vao([[b, 8, [[0, 2, gl.FLOAT, 0]]]])}; };
    this.land = tri('shore'); this.parks = tri('park');
    const seg = []; for (const p of land) for (const r of p.r) { const c = p.k === 'shore' ? [255, 255, 255, 150] : p.k === 'border' ? [255, 255, 255, 46] : null; if (!c) continue; const n = r.length / 2; for (let i = 0; i + 1 < n + (p.k === 'shore'); i++) { const j = (i + 1) % n; seg.push([r[2 * i], r[2 * i + 1], 0, r[2 * j], r[2 * j + 1], 0, c, p.k === 'shore' ? 1.1 : .8, 0]); } }
    this.shore = this.lines(seg);
  }
  pack(seg) { const n = seg.length, b = new ArrayBuffer(40 * n), f = new Float32Array(b), u = new Uint8Array(b); seg.forEach((s, i) => { f.set([s[0], s[1], s[2], s[7], s[3], s[4], s[5], s[8]], 10 * i); u.set(s[6], 40 * i + 32); }); return b; }
  lines(seg) { const gl = this.gl, b = this.buffer(this.pack(seg)); return {n: seg.length, v: this.vao([[b, 40, [[0, 4, gl.FLOAT, 0], [1, 4, gl.FLOAT, 16], [2, 4, gl.UNSIGNED_BYTE, 32, true]], 1]])}; }
  setSeats(seats) {
    const gl = this.gl, n = this.nSeats = seats.length, p = new Float32Array(2 * n); seats.forEach((s, i) => { p[2 * i] = s.x; p[2 * i + 1] = s.y; });
    const a = this.buffer(p); this.dyn = new ArrayBuffer(12 * n); this.dynF = new Float32Array(this.dyn); this.dynU = new Uint8Array(this.dyn); this.dynB = this.buffer(this.dyn, gl.DYNAMIC_DRAW);
    this.dotVao = this.vao([[a, 8, [[0, 2, gl.FLOAT, 0]], 1], [this.dynB, 12, [[1, 1, gl.FLOAT, 0], [2, 4, gl.UNSIGNED_BYTE, 4, true], [3, 1, gl.FLOAT, 8]], 1]]);
  }

  /* ---------- one disc ---------- */
  addDisc(i, seat, model, fine, yaw) {
    const old = this.discs.get(i); if (old && old.fine >= fine) return old; const gl = this.gl;
    const h = houses(model, !!fine), l = leaves(model, fine ? this.small ? 15000 : 34000 : 2600, i + 7), D = {i, x: seat.x, y: seat.y, fine, grow: old ? old.grow : 0, goal: 1, top: Math.max(h.top, l.top), model};
    D.solid = this.solid(h.mesh); D.leafBuf = this.buffer(l.data); D.nLeaf = l.n; D.leafSize = Math.min(.43 * Math.sqrt(38 / Math.max(l.k, 1)), 1.15); D.leafVao = this.vao([[D.leafBuf, 16, [[0, 4, gl.FLOAT, 0]], 1]]);
    D.tex = this.texture(street(model, seat, fine ? this.small ? 1024 : 2048 : 256, !!fine, yaw)); if (fine) { D.ring = this.texture(ring(seat, this.small ? 2048 : 4096, this.small ? 80 : 160), true); this.cards(D, seat, model.far); }
    if (old) this.drop(old); this.discs.set(i, D); this.stale = true; return D;
  }
  cards(D, seat, far) {                                 // what stands beyond the disc, as flat cut-outs at the measured distance
    const o = [], gl = this.gl, put = (a, e, d, k) => { const t = (a - seat.conv) * Math.PI / 180, x = Math.sin(t) * d, y = Math.cos(t) * d; return [x, y, e, k, d, a - seat.conv]; };
    for (const [off, k] of [[0, 0], [720, 1]]) for (let a = 0; a < 360; a++) { const e = far[off + a] / 2; if (!e) continue; const d = Math.max(far[off + 360 + a] * 2, 42), z = EYE + d * Math.tan(e * Math.PI / 180), lo = k ? z * .3 : 0;
      const A = put(a - .52, lo, d, k), B = put(a + .52, lo, d, k), C = put(a + .52, z, d, k), E = put(a - .52, z, d, k); o.push(...A, ...B, ...C, ...A, ...C, ...E); }
    D.cardBuf = this.buffer(new Float32Array(o)); D.nCard = o.length / 6; D.cardVao = this.vao([[D.cardBuf, 24, [[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12]]]]);
  }
  drop(D) { const gl = this.gl; for (const b of [D.solid.b, D.leafBuf, D.cardBuf]) if (b) gl.deleteBuffer(b); for (const v of [D.solid.v, D.leafVao, D.cardVao]) if (v) gl.deleteVertexArray(v); for (const t of [D.tex, D.ring]) if (t) gl.deleteTexture(t); if (this.discs.get(D.i) === D) this.discs.delete(D.i); this.stale = true; }

  /* ---------- drawing ---------- */
  shadow(v, sees) {
    const gl = this.gl, s = v.sun, E = v.reach, top = Math.max(12, ...sees.map(d => d.top)), r = norm(cross([0, 0, 1], s)), u = cross(s, r), c = v.mid, cr = c[0] * r[0] + c[1] * r[1], cu = c[0] * u[0] + c[1] * u[1], sz = s[2], cz = Math.sqrt(1 - sz * sz);
    const hw = E + 1, lo = cu - E * sz - 1, hi = cu + E * sz + top * cz + 1, hh = (hi - lo) / 2, my = (hi + lo) / 2, depth = 900 + E, cs = c[0] * s[0] + c[1] * s[1];
    const M = new Float32Array([r[0] / hw, u[0] / hh, -s[0] / depth, 0, r[1] / hw, u[1] / hh, -s[1] / depth, 0, r[2] / hw, u[2] / hh, -s[2] / depth, 0, -cr / hw, -my / hh, cs / depth, 1]);
    this.block.set(M, 16); this.texel = 1 / this.S; this.upload();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.S, this.S); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
    let U = this.use('dSolid');
    for (const d of sees) { U('uOff', d.x - v.O[0], d.y - v.O[1], d.grow, 0); gl.bindVertexArray(d.solid.v); gl.drawArrays(gl.TRIANGLES, 0, d.solid.n); if (d.nCard && d.i === v.focus && d.grow > .5) { U('uOff', d.x - v.O[0], d.y - v.O[1], 9, 0); gl.bindVertexArray(d.cardVao); gl.drawArrays(gl.TRIANGLES, 0, d.nCard); } }
    for (const b of v.benches) if (b.fine) this.bench(U, b, v);
    U = this.use('dLeaf'); for (const d of sees) { U('uOff', d.x - v.O[0], d.y - v.O[1], d.grow, 0); U('uLeaf', d.leafSize * 1.1, v.leaf.share, 0, 0); gl.bindVertexArray(d.leafVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.nLeaf); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  bench(U, b, v, lit = 1) { const gl = this.gl, a = b.turn; U('uOff', b.x - v.O[0], b.y - v.O[1], b.grow ?? 1, 1); U('uRot', Math.cos(a), Math.sin(a), b.scale, lit); gl.bindVertexArray(this.kit[b.kind].v); gl.drawArrays(gl.TRIANGLES, 0, this.kit[b.kind].n); if (b.sits) { gl.bindVertexArray(this.kit.sitter.v); gl.drawArrays(gl.TRIANGLES, 0, this.kit.sitter.n); } }
  upload() { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.block); }

  /* v: what to draw. See app.js for the fields. */
  frame(v) {
    const gl = this.gl, c = this.canvas, W = c.width, Hh = c.height, B = this.block, w = v.weather, L = v.leaf, up = v.el > -1;
    const near = v.near, far = v.far, view = look(v.eye, v.fwd), P = lens(v.fov, W / Hh, near, far, v.shift[0], v.shift[1]), VP = mul(P, view); this.VP = VP; this.W = W; this.H = Hh;
    const O = v.O, sees = [...this.discs.values()].filter(d => d.grow > .002 && Math.hypot(d.x - O[0] - v.mid[0], d.y - O[1] - v.mid[1]) < v.reach + 60);
    B.set(VP, 0); B.set(invert(VP), 32); B.set([...v.eye, 0, ...v.sun, v.el, ...w.sun, 0, ...w.sky, 0, ...w.bounce, 0, ...w.top, 1, ...w.mid, 1, ...w.low, 1, v.time, v.dome, up && sees.length ? 1 : 0, 1 / this.S, W, Hh, Math.min(v.benches.length, 8), v.dpr, ...L.a, 1, ...L.b, 1], 48);
    v.benches.slice(0, 8).forEach((b, i) => B.set([b.x - O[0], b.y - O[1], b.lit, 0], 96 + 4 * i));
    if (up && sees.length) { const key = [v.sun.map(x => x.toFixed(4)), O, v.mid.map(x => x.toFixed(1)), v.reach.toFixed(1), sees.map(d => d.i + ':' + d.grow.toFixed(3) + d.fine), L.share.toFixed(2), v.benches.map(b => [b.x, b.scale.toFixed(2), b.sits, (b.grow ?? 1).toFixed(2)])].join(); if (key !== this.shadowKey || this.stale) { this.shadowKey = key; this.stale = false; this.lightM = null; this.shadow(v, sees); this.lightM = B.slice(16, 32); } else if (this.lightM) B.set(this.lightM, 16); }
    this.upload(); gl.viewport(0, 0, W, Hh); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.depth); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
    let U = this.use('sky'); const sea = water(v.el); U('uCity', v.city, 0, 0, 0); U('uDeepA', ...sea[0], 1); U('uDeepB', ...sea[1], 1); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.land && v.landA > .003) {
      U = this.use('plain'); const m = sea[2]; gl.bindVertexArray(this.land.v); if (v.city > .3) for (let q = 7; q; q--) { U('uOff', O[0], O[1], -q * v.plate, 0); U('uCol', ...m.map((x, i) => x * [.36, .45, .62][i]), v.landA); gl.drawArrays(gl.TRIANGLES, 0, this.land.n); } U('uOff', O[0], O[1], 0, 0); U('uCol', ...m, v.landA); gl.drawArrays(gl.TRIANGLES, 0, this.land.n);
      U('uCol', ...sea[3], v.landA * .8); gl.bindVertexArray(this.parks.v); gl.drawArrays(gl.TRIANGLES, 0, this.parks.n);
      if (v.city > .3) { U = this.use('line'); U('uOff', O[0], O[1], 0, 0); gl.bindVertexArray(this.shore.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.shore.n); }
    }
    if (!(v.focus >= 0) && sees.length) {                       // the shade of the islands on the map
      const s = v.sun, q = Math.min(26, 9 / Math.max(s[2], .2)), l = Math.hypot(s[0], s[1]) || 1; U = this.use('blob'); gl.bindVertexArray(this.none); U('uAt', 74, -2.6, .3, 0); U('uCol', .02, .07, .30, 0);
      for (const d of sees) { U('uCol', .02, .07, .30, .62 * Math.min(1, d.grow * 2) * (up ? 1 : .55)); U('uOff', d.x - O[0] - s[0] / l * q, d.y - O[1] - s[1] / l * q, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    }
    if (sees.length) {
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      const at = this.plateAt; U = this.use('flat'); gl.disable(gl.CULL_FACE);
      if (v.dome > .02) { const d = this.discs.get(v.focus); if (d) { U('uOff', d.x - O[0], d.y - O[1], 1, 0); U('uPart', 2, .42, .43, .46); gl.bindVertexArray(this.plateVao); gl.drawArrays(gl.TRIANGLES, at[6], at[7]); } }
      for (const d of sees) { const g = Math.min(1, d.grow * 3); U('uOff', d.x - O[0], d.y - O[1], g, 0); gl.bindVertexArray(this.plateVao); U('uPart', 0, 0, 0, 0); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.drawArrays(gl.TRIANGLES, at[0], at[1]);
        if (v.dome < .98) { if (d.ring) { U('uOff', d.x - O[0], d.y - O[1], g * (1 - v.dome), 0); U('uPart', 1, 0, 0, 0); gl.bindTexture(gl.TEXTURE_2D, d.ring); gl.drawArrays(gl.TRIANGLES, at[2], at[3]); } if (d.fine) { U('uPart', 2, .75, .78, .86); gl.drawArrays(gl.TRIANGLES, at[4], at[5]); } else { U('uPart', 2, .8, .83, .9); gl.drawArrays(gl.TRIANGLES, at[8], at[9]); } } }
      gl.disable(gl.BLEND); U = this.use('solid'); for (const d of sees) { U('uOff', d.x - O[0], d.y - O[1], d.grow, 0); U('uRot', 1, 0, 1, 1); gl.bindVertexArray(d.solid.v); gl.drawArrays(gl.TRIANGLES, 0, d.solid.n); }
      for (const b of v.benches) this.bench(U, b, v, b.lit);
      U = this.use('leaf'); for (const d of sees) { U('uOff', d.x - O[0], d.y - O[1], d.grow, 0); U('uLeaf', d.leafSize, L.share, v.wind, 0); gl.bindVertexArray(d.leafVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.nLeaf); }
      gl.enable(gl.BLEND);
      const f = this.discs.get(v.focus); if (f && f.nCard && v.dome > 0) { gl.depthMask(true); U = this.use('card'); U('uOff', f.x - O[0], f.y - O[1], 0, 0); gl.bindVertexArray(f.cardVao); gl.drawArrays(gl.TRIANGLES, 0, f.nCard); }
      gl.depthMask(false);
    }
    if (v.sunAt) this.sunDisc(v);
    for (const set of v.lines) { if (!set.seg.length) continue; set.over ? gl.disable(gl.DEPTH_TEST) : gl.enable(gl.DEPTH_TEST); U = this.use('line'); U('uOff', 0, 0, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.bufferData(gl.ARRAY_BUFFER, this.pack(set.seg), gl.STREAM_DRAW); gl.bindVertexArray(this.lineVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, set.seg.length); }
    if (v.dots) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dyn); v.city > .5 ? gl.disable(gl.DEPTH_TEST) : gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(this.dotVao); if (v.stem[2] > .01) { U = this.use('stem'); U('uOff', O[0], O[1], 0, 0); U('uStem', ...v.stem); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nSeats); }
      U = this.use('dot'); U('uOff', O[0], O[1], 0, 0); U('uStem', ...v.stem); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nSeats);
    }
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
  }
  sunDisc(v) {
    const gl = this.gl, U = this.use('glow'), s = v.sunAt; gl.bindVertexArray(this.none);
    if (s.show > .01) { gl.enable(gl.DEPTH_TEST); U('uAt', ...s.p, 0); U('uSize', s.r * 5, s.r, .75, 0); U('uCol', ...s.col, s.show); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (s.hid > .01) { gl.disable(gl.DEPTH_TEST); U('uAt', ...s.p, 0); U('uSize', s.r * 1.35, s.r * 1.08, 0, 14); U('uCol', ...s.col, s.hid); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  }
  /* map point (relative to the origin) to css pixels; null when behind the eye */
  project(x, y, z, dpr) { const m = this.VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= .01) return null; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * this.W / dpr, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * this.H / dpr, w]; }
}
