/* Draws the room, pixel by pixel, with plain arithmetic: no graphics card is needed. Runs in a worker, or in the page
   where a worker is not allowed.
   Directions are in the frame of the wall: x to the right when you look out, y out of the window, z up. Meters.
   How the shadow is made:
   - a point in the room is in the sun if the line from it to the sun leaves through the window;
   - that line crosses the foliage at the distance taken from the laser scan, and passes a random pattern of leaves
     that lets exp(-0.4 x meters of foliage) of the light through;
   - the sun is a disc half a degree wide, so every edge is blurred over 0.9% of its distance.
   Three steps, so that little is done twice: geometry (when the size changes), light (when the sun moves), and
   wind (every picture: only sunlit points, the trees in the window and the digital shadow). */
'use strict';
const Draw = (() => {
const W = 2.35, H = 2.62, X0 = -1.86, X1 = .66, Z0 = .56, Z1 = 2.26, MX = .5*(X0+X1), REVEAL = .2, WARM = [1, .90, .43], COOL = [.735, .725, .90];
const EYE = [.10, -4.9, 1.56], PX = 1024, TAU = 6.2831853, DISC = 13;
/* a chair of six boxes: middle and half size */
const BC = [[1.14,-1.86,.43], [1.41,-1.86,.72], [.90,-2.09,.195], [.90,-1.63,.195], [1.415,-2.09,.195], [1.415,-1.63,.195]];
const BH = [[.29,.28,.035], [.022,.27,.30], [.019,.019,.195], [.019,.019,.195], [.019,.019,.195], [.019,.019,.195]];
const NONE = 0, SURFACE = 1, SIDE = 2, BAR = 3, GLASS = 4;

const clamp = (x, a, b) => x < a ? a : x > b ? b : x, mix = (a, b, f) => a + (b-a)*f, frac = x => x - Math.floor(x);
const step = (a, b, x) => { const t = clamp((x-a)/(b-a), 0, 1); return t*t*(3-2*t); };
const hash = (x, y) => frac(Math.sin(x*127.1 + y*311.7)*43758.5453);
const LATTICE = new Float32Array(65536), GRAIN = new Float32Array(65536);
for (let i = 0; i < 65536; i++){ LATTICE[i] = hash(i & 255, i >> 8); GRAIN[i] = hash((i & 255) + .37, (i >> 8) + 300.7) - .5; }
function noise(x, y){ const i = Math.floor(x), j = Math.floor(y); let a = x-i, b = y-j; a = a*a*(3-2*a); b = b*b*(3-2*b); const i0 = i & 255, i1 = (i+1) & 255, j0 = (j & 255) << 8, j1 = ((j+1) & 255) << 8;
  const p = LATTICE[j0+i0], q = LATTICE[j1+i0]; return p + (LATTICE[j0+i1]-p)*a + (q + (LATTICE[j1+i1]-q)*a - p - (LATTICE[j0+i1]-p)*a)*b; }
/* 1 - exp(-1.5 x) from a table */
const TOP = 10, TN = 8192, FILM = new Float32Array(TN+2); for (let i = 0; i < TN+2; i++) FILM[i] = 1 - Math.exp(-1.5*i*TOP/TN);
const film = x => { const k = x*(TN/TOP); if (k >= TN) return 1; const i = k | 0; return FILM[i] + (FILM[i+1]-FILM[i])*(k-i); };

/* ---- the leaf pattern: eight densities, each with smaller and smaller copies ---- */
let levels = [], mixed = new Map(), mixedAt = -1, treeMap = null, outA = null, outB = null;
const halve = (a, n) => { const m = n >> 1, b = new Float32Array(m*m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++){ const i = 2*y*n + 2*x; b[y*m+x] = (a[i] + a[i+1] + a[i+n] + a[i+n+1])/4; } return b; };
function pyramid(a){ const f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i]/255; const p = [f]; for (let n = PX; n > 8; n >>= 1) p.push(halve(p.at(-1), n)); return p; }
function pattern(lev, m){ const k = Math.min(6, Math.floor(lev)), f = clamp(lev-k, 0, 1), a = levels[k][m], b = levels[k+1][m], c = new Float32Array(a.length); for (let i = 0; i < c.length; i++) c[i] = a[i] + (b[i]-a[i])*f; return c; }
function leafMap(lev, m){ const at = Math.round(lev*64)/64; if (at !== mixedAt){ mixed.clear(); mixedAt = at; } if (!mixed.has(m)) mixed.set(m, pattern(at, m)); return mixed.get(m); }
/* u, v in tiles */
function sample(a, n, u, v){ const x = u*n - .5, y = v*n - .5, i = Math.floor(x), j = Math.floor(y), f = x-i, g = y-j, q = n-1, i0 = i & q, i1 = (i+1) & q, j0 = (j & q)*n, j1 = ((j+1) & q)*n;
  const p = a[j0+i0] + (a[j0+i1]-a[j0+i0])*f; return p + (a[j1+i0] + (a[j1+i1]-a[j1+i0])*f - p)*g; }
/* the same, for places in cells of a map of 2^k cells: the inner loop */
function read(a, x, y, q, k){ const i = Math.floor(x), j = Math.floor(y), f = x-i, g = y-j, j0 = (j & q) << k, j1 = ((j+1) & q) << k, i0 = i & q, i1 = (i+1) & q, p = a[j0+i0], r = a[j1+i0], s = p + (a[j0+i1]-p)*f; return s + (r + (a[j1+i1]-r)*f - s)*g; }
/* 13 points of the sun's disc, in the three directions in which the pattern is laid */
const TURN = new Float64Array(6*DISC); for (let i = 0; i < DISC; i++){ const a = i*2.39996, w = Math.sqrt((i+.5)/DISC), x = w*Math.cos(a), y = w*Math.sin(a); TURN.set([x, y, (.80*x - .60*y)*1.13, (.60*x + .80*y)*1.13, (.28*x + .96*y)*.91, (.28*y - .96*x)*.91], 6*i); }

/* ---- geometry: what every pixel shows. Kept for the two sizes in use, still and moving ---- */
const scenes = new Map(); let views = null, viewNo = 0;
let side = 0; /* the side of the box that the last call of box() met */
function box(ox, oy, oz, dx, dy, dz, c, h){ const mx = 1/dx, my = 1/dy, mz = 1/dz, ax = -mx*(ox-c[0]), ay = -my*(oy-c[1]), az = -mz*(oz-c[2]), kx = Math.abs(mx)*h[0], ky = Math.abs(my)*h[1], kz = Math.abs(mz)*h[2];
  const a = ax-kx, b = ay-ky, e = az-kz, near = a > b ? (a > e ? a : e) : (b > e ? b : e), p = ax+kx, q = ay+ky, u = az+kz, far = p < q ? (p < u ? p : u) : (q < u ? q : u); if (near > far || far < 0) return -1e9; side = near === a ? 0 : near === b ? 1 : 2; return near; }
const ALL = [[1.16, -1.86, .511], [.285, .285, .511]]; /* the whole chair */
function geometry(w, h, shift){
  const key = `${w}x${h}x${shift}`; let g = scenes.get(key); if (g){ scenes.delete(key); scenes.set(key, g); return g; }
  const N = w*h, a = w/h, fov = a > 1.05 ? 1.17 : 1.17 + (1.05-a)*.42;
  g = {w, h, kind: new Uint8Array(N), P: new Float32Array(3*N), n: new Float32Array(3*N), alb: new Float32Array(3*N), sky: new Float32Array(N), ao: new Float32Array(N), uv: new Float32Array(2*N), base: new Float32Array(3*N), glass: [], wall: [], view: -1, px: new Uint8ClampedArray(4*N).fill(255)};
  for (let j = 0, i = 0; j < h; j++) for (let l = 0; l < w; l++, i++){
    const fx = (l + .5 - .5*w)/h + shift*a, fy = (h - j - .5 - .5*h)/h; let dx = fx*fov, dy = 1, dz = (fy - .115)*fov; const q = 1/Math.hypot(dx, dy, dz); dx *= q; dy *= q; dz *= q; if (Math.abs(dx) < 1e-5) dx = 1e-5; if (Math.abs(dz) < 1e-5) dz = 1e-5;
    const tx = ((dx > 0 ? W : -W) - EYE[0])/dx, tz = ((dz > 0 ? H : 0) - EYE[2])/dz, ty = -EYE[1]/dy; let t = Math.min(tx, tz, ty), nx = 0, ny = 0, nz = 0, hit = -1; if (t === ty) ny = -1; else if (t === tx) nx = dx > 0 ? -1 : 1; else nz = dz > 0 ? -1 : 1;
    if (box(EYE[0], EYE[1], EYE[2], dx, dy, dz, ALL[0], ALL[1]) > 0) for (let k = 0; k < 6; k++){ const b = box(EYE[0], EYE[1], EYE[2], dx, dy, dz, BC[k], BH[k]); if (b > 0 && b < t){ t = b; hit = k; nx = side === 0 ? (dx > 0 ? -1 : 1) : 0; ny = side === 1 ? -1 : 0; nz = side === 2 ? (dz > 0 ? -1 : 1) : 0; } }
    let x = EYE[0] + dx*t, y = EYE[1] + dy*t, z = EYE[2] + dz*t, kind = SURFACE, cr = .86, cg = .85, cb = .90, ao = 1, off = .002;
    if (hit >= 0){ cg = .34; cb = .24; ao = hit < 2 ? 1 : .8; }
    else if (ny < 0 && x > X0 && x < X1 && z > Z0 && z < Z1){
      const gx = x + dx*REVEAL/dy, gz = z + dz*REVEAL/dy;
      if (gx < X0 || gx > X1 || gz < Z0 || gz > Z1){ const u = gx < X0 ? (X0-x)/dx : gx > X1 ? (X1-x)/dx : 1e9, v = gz < Z0 ? (Z0-z)/dz : gz > Z1 ? (Z1-z)/dz : 1e9, m = Math.min(u, v); nx = u < v ? (dx > 0 ? -1 : 1) : 0; ny = 0; nz = u < v ? 0 : dz > 0 ? -1 : 1; x += dx*m; y += dy*m - .02; z += dz*m; off = .01; kind = SIDE; }
      else if (gx < X0+.05 || gx > X1-.05 || gz < Z0+.05 || gz > Z1-.05 || Math.abs(gx-MX) < .022 || Math.abs(gz-1.737) < .017) kind = BAR;
      else { kind = GLASS; g.uv[2*i] = (gx-X0-.05)/(X1-X0-.1); g.uv[2*i+1] = 1 - (gz-Z0-.05)/(Z1-Z0-.1); g.glass.push(i); } }
    else {
      if (nz > 0){ const k = x/.19, id = Math.floor(k), f = k-id, tone = LATTICE[(id & 255) + 768], s = mix(.72, 1, step(0, .035, Math.min(f, 1-f)))*(.96 + .08*noise(x*30, y*2.2 + id*7)); cr = mix(.62, .71, tone)*s; cg = mix(.55, .64, tone)*s; cb = mix(.60, .67, tone)*s; const u = (x-1.16)/.42, v = (y+1.86)/.42; ao = 1 - .45*Math.exp(-(u*u + v*v)*1.4); }
      else if (nz < 0){ cr = .90; cg = .89; cb = .95; } else if (z < .085){ cr = .95; cg = .94; cb = .98; }
      const corner = Math.min(W - Math.abs(x) + (nx ? 9 : 0), ny < 0 ? 9 : -y, H - z + (nz < 0 ? 9 : 0), z + (nz > 0 ? 9 : 0)); ao *= mix(.86, 1, step(0, .7, corner)); if (ny < 0) g.wall.push(i); }
    x += nx*off; y += ny*off; z += nz*off; const lx = MX-x, ly = -y, lz = 1.5-z, d2 = lx*lx + ly*ly + lz*lz, r = 1/Math.sqrt(d2), o = 3*i;
    g.kind[i] = kind; g.P[o] = x; g.P[o+1] = y; g.P[o+2] = z; g.n[o] = nx; g.n[o+1] = ny; g.n[o+2] = nz; g.alb[o] = cr; g.alb[o+1] = cg; g.alb[o+2] = cb; g.ao[i] = ao; g.sky[i] = Math.max((nx*lx + ny*ly + nz*lz)*r, 0)*Math.max(ly*r, 0)*4.28/(d2 + 1.6)*(nz < 0 ? .5 : 1); }
  g.wall = g.wall.filter(i => Math.abs(g.P[3*i] - 1.53) < .72 && Math.abs(g.P[3*i+2] - 1.62) < .80);
  g.lit = new Int32Array(N); g.litF = new Float32Array(4*N); g.nLit = 0;
  scenes.set(key, g); while (scenes.size > 4) scenes.delete(scenes.keys().next().value); return g; }

/* ---- what the window sees, from the lines of sight of the Window NVP page: a cell map of 41 columns ----
   classes: 1 trees, 2 low plants, 3 water, 4 building, 5 ground, 6 sky, 7 far, 0 other */
function look(g){ const w = 41, h = views.length/w, at = (c, x, y) => { x = clamp(x*w - .5, 0, w-1); y = clamp(y*h - .5, 0, h-1); const i = Math.min(w-2, Math.floor(x)), j = Math.min(h-2, Math.floor(y)), f = x-i, q = y-j, v = (a, b) => c.includes(views[b*w+a]) ? 1 : 0; return mix(mix(v(i, j), v(i+1, j), f), mix(v(i, j+1), v(i+1, j+1), f), q); };
  g.out = new Float32Array(3*g.glass.length); g.trees = [];
  g.glass.forEach((i, k) => { const u = g.uv[2*i], v = g.uv[2*i+1], a = u*41, b = v*25, x = u + ((noise(a*1.1, b*1.1) - .5)*1.2 + (noise(a*4, b*4) - .5)*.5)/41, y = v + ((noise(a*1.1 + 9, b*1.1 + 9) - .5)*1.2 + (noise(a*4 + 5, b*4 + 5) - .5)*.5)/25;
    const tree = at('1', x, y), wall = at('4', x, y), low = at('2350', x, y), sky = Math.max(0, 1-tree-wall-low), m = Math.max(tree, wall, low, sky), el = 1-v; let c;
    if (m === sky) c = [mix(.93, .66, el), mix(.94, .76, el), mix(.99, .97, el)]; else if (m === tree){ g.trees.push(k); c = [0, 0, 0]; }
    else if (m === wall){ const f = (frac(u*13) >= .5 ? .35 : 0) + .3; c = [mix(.62, .72, f), mix(.60, .70, f), mix(.70, .78, f)]; } else { const f = noise(u*30, v*30); c = [mix(.70, .62, f), mix(.66, .66, f), mix(.62, .50, f)]; } g.out.set(c, 3*k); });
  for (const k of ['toss', 'cu', 'su', 'cv', 'sv']) g[k] = new Float32Array(g.trees.length); g.trees.forEach((k, q) => { const i = g.glass[k]; const u = g.uv[2*i], v = g.uv[2*i+1]; g.toss[q] = .2*noise(u*9, v*6); g.cu[q] = Math.cos(u*9); g.su[q] = Math.sin(u*9); g.cv[q] = Math.cos(v*7); g.sv[q] = Math.sin(v*7); }); g.view = viewNo; }

const edge = (x, a, b, w) => step(a-w, a+w, x)*(1 - step(b-w, b+w, x));
/* one pixel: linear color to film to bytes */
function put(px, i, r, g, b){ const top = Math.max(r, g, b), k = .42*film(top)/Math.max(top, 1e-4), n = GRAIN[(i*7919) & 65535], o = 4*i; px[o] = 255*(.58*film(r) + r*k) + n; px[o+1] = 255*(.58*film(g) + g*k) + n; px[o+2] = 255*(.58*film(b) + b*k) + n; }

/* ---- light: everything that does not move in the wind ---- */
function light(g, s){
  const {w, h, kind, P, n, alb, sky, ao, base, px, lit, litF} = g, [sx, sy, sz] = s.sun, day = mix(.26, 1, s.day), on = s.sunOn >= .003 && sy >= .02, [bx, by, bz] = s.patch, bp = s.patchPower, el = Math.hypot(sx, sy) || 1, ex = sy/el, ey = -sx/el, fx = ey*sz, fy = -ex*sz, fz = ex*sy - ey*sx; let m = 0;
  for (let i = 0, N = w*h; i < N; i++){ const k = kind[i]; if (k === GLASS) continue; const o = 3*i; let r, q, b, f = 0;
    if (k === BAR){ const d = mix(.25, 1, s.day); r = .95*d; q = .94*d; b = .97*d; }
    else { const x = P[o], y = P[o+1], z = P[o+2], nx = n[o], ny = n[o+1], nz = n[o+2];
      if (k === SIDE){ const d = mix(.3, 1.25, s.day); r = .90*COOL[0]*d; q = .89*COOL[1]*d; b = .94*COOL[2]*d; f = 1.6; }
      else { const ux = bx-x, uy = by-y, uz = bz-z, b2 = ux*ux + uy*uy + uz*uz, bn = bp ? bp*(.35 + .65*Math.max((nx*ux + ny*uy + nz*uz)/Math.sqrt(b2), 0))/(b2 + 1.3)*ao[i] : 0, c = (.98 + 1.15*sky[i])*day*ao[i]; r = alb[o]*(COOL[0]*c + WARM[0]*bn); q = alb[o+1]*(COOL[1]*c + WARM[1]*bn); b = alb[o+2]*(COOL[2]*c + WARM[2]*bn); f = 3.7; }
      const inc = nx*sx + ny*sy + nz*sz;
      if (on && inc > 0){ const t = -y/sy, qx = x + sx*t, qz = z + sz*t, e = .002 + t*.0047;
        if (t >= 0 && qx > X0-e && qx < X1+e && qz > Z0-e && qz < Z1+e){ const v = REVEAL/sy, ox = qx + sx*v, oz = qz + sz*v, hx = qx + .5*sx*v, hz = qz + .5*sz*v;
          let l = edge(qx, X0, X1, e)*edge(qz, Z0, Z1, e)*edge(ox, X0+.05, X1-.05, e)*edge(oz, Z0+.05, Z1-.05, e);
          if (l > .004) l *= (1 - edge(hx, MX-.022, MX+.022, e))*(1 - edge(hz, 1.72, 1.755, e));
          if (l > .004 && x > -1.6 && y < -1.2){ let free = 0; const turn = TAU*(GRAIN[(i*7919) & 65535] + .5); for (let c = 0; c < 4; c++){ const a = c*2.4 + turn, d = .0045*Math.sqrt((c+.5)*.25), ca = d*Math.cos(a), sa = d*Math.sin(a); let vx = sx + ca*ex + sa*fx, vy = sy + ca*ey + sa*fy, vz = sz + sa*fz, blocked = false; if (!vx) vx = 1e-6; if (!vz) vz = 1e-6;
              for (let u = 0; u < 6; u++) if (box(x + vx*.004, y + vy*.004, z + vz*.004, vx, vy, vz, BC[u], BH[u]) > 0){ blocked = true; break; } if (!blocked) free += .25; } l *= free; }
          if (l > .004){ const p = f*inc*l*s.sunOn; base[o] = r; base[o+1] = q; base[o+2] = b; const d = t + s.dist, vx = qx + sx*s.dist, vy = sy*s.dist, vz = qz + sz*s.dist; lit[m] = i; litF[4*m] = p; litF[4*m+1] = vx*ex + vy*ey + sx*3; litF[4*m+2] = vz*1.02; litF[4*m+3] = d*.0047; m++; continue; } } } }
    base[o] = r; base[o+1] = q; base[o+2] = b; put(px, i, r, q, b); }
  g.nLit = m; let small = 1; for (let k = 0; k < m; k++) if (litF[4*k+3] < small) small = litF[4*k+3];
  g.mip = clamp(Math.floor(Math.log2(Math.max(small*2.1/Math.sqrt(DISC)*256, 1)) + .3), 0, 6);
  /* the still part of the view */
  if (g.view !== viewNo) look(g); const d = mix(.34, 1.75, s.day); g.glass.forEach((i, k) => put(px, i, g.out[3*k]*d, g.out[3*k+1]*d, g.out[3*k+2]*d)); }

/* ---- wind: the points that change from picture to picture ---- */
function wind(g, s, fresh){
  const {P, n, kind, alb, base, px, lit, litF, uv} = g, t = s.time, wd = s.wind, sin = Math.sin;
  if (g.nLit){ const mask = s.leafMix > .003, m = g.mip, N = PX >> m, map = mask ? leafMap(s.leaf, m) : null, M = N-1, m2 = 10-m, q = N*.25, wx = (sin(t*.83) + .5*sin(t*1.9 + 1.3) + .25*sin(t*3.7))*.018*wd, wy = (.5*sin(t*1.1 + .7) + .3*sin(t*2.6))*.018*wd;
    for (let k = 0; k < g.nLit; k++){ const i = lit[k], o = 3*i; let f = litF[4*k];
      if (mask){ const r = litF[4*k+3]; let a = litF[4*k+1], b = litF[4*k+2], sum = 0; if (wd){ const na = noise(a*3.1 + t*.9, b*3.1 + t*.9), nb = noise(a*3.1 - t*.8 + 7, b*3.1 - t*.8 + 7); a += .02*wd*(na-.5); b += .02*wd*(nb-.5); }
        const u1 = (a + wx)*q - .5, v1 = (b + wy)*q - .5, u2 = ((.80*a - .60*b)*1.13 + wx*.6 + 1.7)*q - .5, v2 = ((.60*a + .80*b)*1.13 + wy*.6 + 1.7)*q - .5, u3 = ((.28*a + .96*b)*.91 - wx*.8 + 3.1)*q - .5, v3 = ((.28*b - .96*a)*.91 - wy*.8 + 3.1)*q - .5, z = r*q;
        for (let j = 0; j < 6*DISC; j += 6) sum += read(map, u1 + z*TURN[j], v1 + z*TURN[j+1], M, m2)*read(map, u2 + z*TURN[j+2], v2 + z*TURN[j+3], M, m2)*read(map, u3 + z*TURN[j+4], v3 + z*TURN[j+5], M, m2);
        f *= 1 - s.leafMix + s.leafMix*sum/DISC; }
      const side = kind[i] === SIDE; put(px, i, base[o] + (side ? .90 : alb[o])*WARM[0]*f, base[o+1] + (side ? .89 : alb[o+1])*WARM[1]*f, base[o+2] + (side ? .94 : alb[o+2])*WARM[2]*f); } }
  /* the trees outside hardly move: a third of them in every picture */
  const d = mix(.34, 1.75, s.day), all = fresh || !wd, turn = g.turn = ((g.turn || 0) + 1)%3, trees = g.trees, sa = sin(t*.9), ca = Math.cos(t*.9), sb = sin(t*1.3), cb = Math.cos(t*1.3);
  for (let c = all ? 0 : turn; c < trees.length; c += all ? 1 : 3){ const k = trees[c], i = g.glass[k], u = uv[2*i], v = uv[2*i+1], x = u*1.5 + .004*wd*(sa*g.cu[c] + ca*g.su[c]), y = v + .004*wd*(sb*g.cv[c] + cb*g.sv[c]), q = step(.12, .72, .5*sample(outA, PX >> 2, x*.55, y*.55) + .3*sample(outB, PX >> 1, x*1.15 + .37, y*1.15 + .37) + g.toss[c])*(1 - .28*v); put(px, i, mix(.10, .55, q)*d, mix(.27, .72, q)*d, mix(.17, .33, q)*d); }
  /* the digital shadow: a projected patch on the wall beside the window with the shadow of a small tree */
  if (s.digital > .003 || g.shown){ const {a, w, h} = treeMap; for (const i of g.wall){ const o = 3*i, qx = P[o] - 1.53, qz = P[o+2] - 1.62, l = 1 - step(.88, 1, Math.max(Math.abs(qx)/.72, Math.abs(qz)/.80)); if (l <= 0) continue;
      const up = qz/1.6 + .5, bend = (sin(t*.9) + .45*sin(t*2.1 + 1))*.022*wd*up*up; let zx = qx - bend, zz = qz; if (wd){ zx -= wd*up*(.016*(noise(qx*5 + t*.9, qz*5 + t*.9) - .5) + .006*(noise(qx*17 + t*2.3, qz*17 + t*2.3) - .5)); zz -= wd*up*(.016*(noise(qx*5 - t*.8 + 7, qz*5 - t*.8 + 7) - .5) + .006*(noise(qx*17 - t*2.1 + 3, qz*17 - t*2.1 + 3) - .5)); }
      const x = clamp((zx/1.44 + .5)*w - .5, 0, w-1.001), y = clamp((.5 - zz/1.6)*h - .5, 0, h-1.001), c = x | 0, e = y | 0, p = x-c, q = y-e, k = e*w + c, v = mix(mix(a[k], a[k+1], p), mix(a[k+w], a[k+w+1], p), q)*.92*l*s.digital; put(px, i, base[o] + v, base[o+1] + .95*v, base[o+2] + .80*v); } }
  g.shown = s.digital > .003; }

let lastKey = '';
return {
  /* leaves: eight maps of 1024 x 1024 bytes; tree: [bytes, width, height] */
  setup({leaves, tree}){ levels = leaves.map(pyramid); outA = pattern(3.6, 2); outB = pattern(2.6, 1);
    const [b, w, h] = tree, a = new Float32Array((w >> 1)*(h >> 1)); for (let y = 0; y < h >> 1; y++) for (let x = 0; x < w >> 1; x++){ const i = 2*y*w + 2*x; a[y*(w >> 1) + x] = (b[i] + b[i+1] + b[i+w] + b[i+w+1])/1020; } treeMap = {a, w: w >> 1, h: h >> 1}; },
  view(s){ views = s; viewNo++; },
  frame(s){ const t0 = performance.now(), g = geometry(s.w, s.h, s.shift), key = JSON.stringify([s.w, s.h, s.shift, viewNo, s.sun, s.sunOn, s.dist, s.day, s.patch, s.patchPower]), t1 = performance.now(), fresh = key !== lastKey; if (fresh){ light(g, s); lastKey = key; } const t2 = performance.now(); wind(g, s, fresh); return {w: s.w, h: s.h, px: g.px, fresh, moving: s.moving, geometry: t1-t0, light: t2-t1, wind: performance.now()-t2}; }};
})();
if (typeof document === 'undefined') self.onmessage = ({data: m}) => { if (m.setup) Draw.setup(m.setup); if (m.view) Draw.view(m.view); if (m.frame){ const r = Draw.frame(m.frame); r.px = r.px.slice(); self.postMessage(r, [r.px.buffer]); } };
