// The map: one picture of the city, 13,336 trees that can travel, and a thin layer of lines and names on top.
const VS_CITY = `attribute vec2 q;uniform vec2 size,ex,sv,t,view;varying vec2 uv;void main(){vec2 w=q*size;vec2 p=w.x*ex+w.y*sv+t;uv=q;
gl_Position=vec4(p.x/view.x*2.-1.,1.-p.y/view.y*2.,0.,1.);}`;
const FS_CITY = `precision highp float;varying vec2 uv;uniform sampler2D layers,green;uniform vec4 show;uniform vec3 land,hill,lo,mid,hi,g0,g1;uniform vec2 px;
vec3 ramp(float v){return v<.5?mix(lo,mid,v*2.):mix(mid,hi,v*2.-1.);}
void main(){vec3 a=texture2D(layers,uv).rgb;float n=texture2D(green,uv).r;
 float edge=min(min(uv.x,1.-uv.x)*px.x,min(uv.y,1.-uv.y)*px.y);
 vec3 base=mix(land,hill,smoothstep(.25,.75,n)*smoothstep(0.,190.,edge));
 float worth=mix(a.r,a.g,show.w),lived=smoothstep(.004,.03,worth),block=smoothstep(.02,.12,a.b);
 vec3 value=ramp(clamp(worth*1.02,0.,1.));value=mix(value,value*.86,block);
 vec3 people=mix(vec3(land*.94),ramp(clamp(sqrt(a.b)*1.05,0.,1.)),block);
 vec3 leaf=mix(land,mix(g0,g1,clamp(n*1.15,0.,1.)),smoothstep(0.,190.,edge));
 vec3 c=mix(base,value,lived)*show.x+mix(base,people,max(lived*.6,block))*show.y+mix(leaf,leaf*.93,lived)*show.z;
 gl_FragColor=vec4(c,1.);}`;
const VS_TREE = `attribute vec2 a,b;attribute float r;uniform vec2 ex,sv,t,view;uniform float go,size,dpr;varying float s;
void main(){float k=clamp((go*1.55-r*.55),0.,1.);k=k*k*(3.-2.*k);vec2 d=b-a;vec2 w=mix(a,b,k)+vec2(-d.y,d.x)*sin(3.14159*k)*(r-.5)*.22;vec2 p=w.x*ex+w.y*sv+t;
s=size*dpr*(1.+.35*sin(3.14159*k));gl_Position=vec4(p.x/view.x*2.-1.,1.-p.y/view.y*2.,0.,1.);gl_PointSize=s;}`;
const FS_TREE = `precision mediump float;varying float s;uniform vec4 fill,ring;uniform float rim;void main(){float d=length(gl_PointCoord-.5)*s,R=s*.5;
float o=clamp(R-d,0.,1.);if(o<=0.)discard;float i=clamp(R-rim-d+.5,0.,1.);vec4 c=mix(ring,fill,i);gl_FragColor=vec4(c.rgb*c.a*o,c.a*o);}`;

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

export async function makeScene({gl: canvas, over, page, buffer, color, calm, base = 'data/'}) {
  const [W, H, CELL] = page.size, SIZE = [W * CELL, H * CELL], N = page.trees;
  const [layers, green] = await Promise.all([picture(base + 'layers.png'), picture(base + 'green.webp')]);
  const read = img => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(img, 0, 0); return x.getImageData(0, 0, W, H).data; };
  const L = read(layers), G = read(green);

  const g = canvas.getContext('webgl', {antialias: false, alpha: false, powerPreference: 'high-performance'});
  if (!g) throw new Error('no WebGL');
  const program = (vs, fs) => {
    const p = g.createProgram();
    for (const [k, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(k); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); }
    g.linkProgram(p); const u = {};
    for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); }
    const at = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_ATTRIBUTES); i++) { const n = g.getActiveAttrib(p, i).name; at[n] = g.getAttribLocation(p, n); }
    return {p, u, at};
  };
  const buf = data => { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW); return b; };
  let city, tree, quad, spots, cut, rand, tex;
  function setup() {
    city = program(VS_CITY, FS_CITY); tree = program(VS_TREE, FS_TREE);
    quad = buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    spots = page.order.map((_, k) => buf(new Uint16Array(buffer, k * N * 4, N * 2)));
    cut = buf(new Uint16Array(buffer, page.order.length * N * 4, page.felled * 2));
    const r = new Float32Array(N); let s = 7; for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; r[i] = s / 2147483647; } rand = buf(r);
    tex = [layers, green].map((img, i) => {
      const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t);
      g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, img);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
      return t;
    });
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  setup();
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setup(); draw(); });

  const x2 = over.getContext('2d');
  const S = {w: 0, h: 0, dpr: 1, k: .02, kfit: .02, tx: 0, ty: 0, east: true, from: 0, to: 0, go: 1, layer: 0, risk: 0, mix: [1, 0, 0], riskMix: 0, felled: false, probe: null, mine: [], names: true, pad: [0, 0, 0, 0]};

  // meters (east, south) to the screen and back. With east up, north is at the left.
  const axes = () => S.east ? {ex: [0, -S.k], sv: [S.k, 0]} : {ex: [S.k, 0], sv: [0, S.k]};
  const put = (e, s) => S.east ? [s * S.k + S.tx, -e * S.k + S.ty] : [e * S.k + S.tx, s * S.k + S.ty];
  const back = (x, y) => S.east ? [(S.ty - y) / S.k, (x - S.tx) / S.k] : [(x - S.tx) / S.k, (y - S.ty) / S.k];
  function frame(box) { // the view that shows a box of the ground
    const [e0, s0, e1, s1] = box, [pt, pr, pb, pl] = S.pad, w = S.w - pl - pr, h = S.h - pt - pb;
    const [bw, bh] = S.east ? [s1 - s0, e1 - e0] : [e1 - e0, s1 - s0], k = Math.min(w / bw, h / bh), cx = pl + w / 2, cy = pt + h / 2;
    const e = (e0 + e1) / 2, s = (s0 + s1) / 2;
    return S.east ? {k, tx: cx - s * k, ty: cy + e * k} : {k, tx: cx - e * k, ty: cy - s * k};
  }
  function keep() { // never lose the city
    S.k = Math.min(Math.max(S.k, S.kfit * .85), .5);
    const [x, y] = [S.w / 2, S.h / 2], [e, s] = back(x, y), [e0, s0, e1, s1] = page.box, ce = Math.min(Math.max(e, e0), e1), cs = Math.min(Math.max(s, s0), s1);
    if (ce !== e || cs !== s) { const [a, b] = put(ce, cs); S.tx += x - a; S.ty += y - b; }
  }
  function resize(w, h, pad, east) {
    const first = !S.w, was = first ? null : back(S.w / 2, S.h / 2), ratio = S.k / S.kfit, turned = east !== S.east;
    S.w = w; S.h = h; S.pad = pad; S.east = east; S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [canvas, over]) { c.width = Math.round(w * S.dpr); c.height = Math.round(h * S.dpr); }
    const f = frame(page.box); S.kfit = f.k;
    if (first || turned || ratio < 1.05) Object.assign(S, f);
    else { S.k = S.kfit * ratio; const [a, b] = put(...was); S.tx += w / 2 - a; S.ty += h / 2 - b; keep(); }
    draw();
  }

  let raf = 0; const moves = new Map();
  function run(name, ms, step, done) {
    const end = () => { step(1); moves.delete(name); done && done(); };
    if (calm() || !ms) { end(); draw(); return; }
    const t0 = performance.now(); moves.set(name, now => { const t = Math.min((now - t0) / ms, 1); if (t < 1) step(t); else end(); }); ask();
  }
  function ask() { if (!raf) raf = requestAnimationFrame(now => { raf = 0; for (const f of [...moves.values()]) f(now); draw(); if (moves.size) ask(); }); }

  function draw() {
    if (!S.w) return;
    const {ex, sv} = axes(), t = [S.tx, S.ty], view = [S.w, S.h];
    g.viewport(0, 0, canvas.width, canvas.height); g.clearColor(...color.land, 1); g.clear(g.COLOR_BUFFER_BIT);
    g.useProgram(city.p); g.bindBuffer(g.ARRAY_BUFFER, quad); g.enableVertexAttribArray(city.at.q); g.vertexAttribPointer(city.at.q, 2, g.FLOAT, false, 0, 0);
    const u = city.u; g.uniform2fv(u.size, SIZE); g.uniform2fv(u.ex, ex); g.uniform2fv(u.sv, sv); g.uniform2fv(u.t, t); g.uniform2fv(u.view, view); g.uniform2f(u.px, W, H);
    g.uniform1i(u.layers, 0); g.uniform1i(u.green, 1); g.uniform4f(u.show, ...S.mix, S.riskMix);
    for (const k of ['land', 'hill', 'lo', 'mid', 'hi', 'g0', 'g1']) g.uniform3fv(u[k], color[k]);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    const v = tree.u, near = Math.log2(S.k / S.kfit), size = Math.min(Math.max((S.east ? 4.4 : 3.6) * Math.min(1.25, S.w / 820 + .35), 3.9) + near * 1.9, 15);
    g.useProgram(tree.p); g.uniform2fv(v.ex, ex); g.uniform2fv(v.sv, sv); g.uniform2fv(v.t, t); g.uniform2fv(v.view, view); g.uniform1f(v.dpr, S.dpr);
    const dots = (a, b, n, go, fill, ring, grow = 0) => {
      for (const [name, bf] of [['a', a], ['b', b]]) { g.bindBuffer(g.ARRAY_BUFFER, bf); g.enableVertexAttribArray(tree.at[name]); g.vertexAttribPointer(tree.at[name], 2, g.UNSIGNED_SHORT, false, 0, 0); }
      g.bindBuffer(g.ARRAY_BUFFER, rand); g.enableVertexAttribArray(tree.at.r); g.vertexAttribPointer(tree.at.r, 1, g.FLOAT, false, 0, 0);
      g.uniform1f(v.go, go); g.uniform1f(v.size, size + grow); g.uniform1f(v.rim, Math.max(.6, size * .13) * S.dpr); g.uniform4f(v.fill, ...fill, 1); g.uniform4f(v.ring, ...ring); g.drawArrays(g.POINTS, 0, n);
    };
    if (S.felled) dots(cut, cut, page.felled, 1, color.cut, [1, 1, 1, .85], .4);
    dots(spots[S.from], spots[S.to], N, S.go, color.tree, [...color.ink, .9]);
    top();
  }

  function top() {
    const c = x2, d = S.dpr; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, S.w, S.h); c.lineJoin = 'round';
    c.beginPath();
    for (const loc of page.rings) for (const poly of loc) for (const r of poly) { for (let i = 0; i < r.length; i += 2) { const [x, y] = put(r[i], r[i + 1]); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); }
    c.strokeStyle = 'rgba(255,255,255,.62)'; c.lineWidth = 1.1; c.stroke();
    if (S.names) {
      c.textAlign = 'center'; c.textBaseline = 'middle'; const big = S.k > S.kfit * 1.8, f = S.w < 560 ? 12.5 : big ? 17 : 14; c.font = `650 ${f}px AncizarSans, Arial, sans-serif`;
      const used = [];
      for (const i of page.names.map((_, i) => i).sort((a, b) => page.weight[b] - page.weight[a])) {
        const [x, y] = put(...page.label[i]), w = c.measureText(page.names[i]).width / 2 + 3, h = f * .62;
        if (x + w < 0 || y + h < 0 || x - w > S.w || y - h > S.h || used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < u[3] + h)) continue;
        used.push([x, y, w, h]); c.lineWidth = 3.6; c.strokeStyle = S.layer === 2 ? 'rgba(24,46,28,.72)' : 'rgba(43,10,50,.72)'; c.strokeText(page.names[i], x, y); c.fillStyle = '#fff'; c.fillText(page.names[i], x, y);
      }
    }
    for (const m of S.mine) { const [x, y] = put(m.e, m.s), r = 6.5 + Math.max(0, Math.log2(S.k / S.kfit)); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3; c.strokeStyle = color.inkCss; c.stroke(); }
    if (S.probe) {
      const [x, y] = put(...S.probe), r = 300 * S.k; c.beginPath(); c.arc(x, y, Math.max(r, 5), 0, 7); c.lineWidth = 4; c.strokeStyle = 'rgba(43,10,50,.75)'; c.stroke(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
      c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fillStyle = '#fff'; c.fill();
    }
  }

  // what the pictures say about a spot
  const cell = (e, s) => { const i = Math.floor(e / CELL), j = Math.floor(s / CELL); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const real = (b, top) => b ? (b - 1) / 254 * top : 0;
  function weigh(e, s) {
    const n = cell(e, s); if (n < 0) return null;
    let sum = 0, wt = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const m = cell(e + i * CELL, s + j * CELL); if (m >= 0) { const w = i && j ? .6 : 1; sum += w * real(G[m * 4], page.tops[2]); wt += w; } }
    const d = real(L[n * 4], page.tops[0]), r = real(L[n * 4 + 1], page.tops[1]), ground = sum / wt, part = page.crown * Math.max(page.leaf - ground, 0) / page.bare;
    return {diagnosed: d * part, 'at risk': r * part, part, ground, adults: Math.max(0, page.adult[0] * d + page.adult[1] * r)};
  }
  const hit = (ring, e, s) => { let c = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if ((ring[i + 1] > s) !== (ring[j + 1] > s) && e < (ring[j] - ring[i]) * (s - ring[i + 1]) / (ring[j + 1] - ring[i + 1]) + ring[i]) c = !c; return c; };
  const where = (e, s) => { const i = page.rings.findIndex(l => l.some(p => hit(p[0], e, s) && !p.slice(1).some(h => hit(h, e, s)))); return i < 0 ? '' : page.names[i]; };

  return {
    S, put, back, draw, ask, resize, weigh, where, keep,
    plan(k, ms = 2600, done) { if (k === S.to && S.go >= 1) return; S.from = S.go < .5 ? S.from : S.to; S.to = k; S.go = 0; run('plan', ms, t => { S.go = t; }, () => { S.from = k; S.go = 1; done && done(); }); },
    show(layer) { const a = [...S.mix], b = [0, 1, 2].map(i => +(i === layer)); S.layer = layer; run('layer', 350, t => { S.mix = a.map((v, i) => v + (b[i] - v) * t); }); },
    risk(on) { const a = S.riskMix; run('risk', 450, t => { S.riskMix = a + (on - a) * ease(t); }); },
    fly(box, ms = 900) { const b = box ? frame(box) : frame(page.box), a = {k: S.k}, [e0, s0] = back(S.w / 2, S.h / 2); const save = {k: S.k, tx: S.tx, ty: S.ty}; Object.assign(S, b); const [e1, s1] = back(S.w / 2, S.h / 2); Object.assign(S, save);
      run('fly', ms, t => { const q = ease(t); S.k = a.k * (b.k / a.k) ** q; const e = e0 + (e1 - e0) * q, s = s0 + (s1 - s0) * q, [x, y] = put(e, s); S.tx += S.w / 2 - x; S.ty += S.h / 2 - y; }); },
    zoom(f, x = S.w / 2, y = S.h / 2, ms = 0) { const [e, s] = back(x, y), k0 = S.k, k1 = Math.min(Math.max(k0 * f, S.kfit * .85), .5); run('fly', ms, t => { S.k = k0 * (k1 / k0) ** t; const [a, b] = put(e, s); S.tx += x - a; S.ty += y - b; if (t === 1) keep(); }); },
    pan(dx, dy) { S.tx += dx; S.ty += dy; keep(); ask(); },
  };
}
export {hex};
