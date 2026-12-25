/* The view through the windshield. Real building outlines stand up as flat walls and are painted from far to near;
   a tree of the walls gives the order, so no graphics card and no library is needed.
   Heights are real in Cambridge only. Windows, colors, street widths and lines are drawn, not measured. */
(function () {
  'use strict';
  const LA = window.LA, EYEH = 1.2, NEAR = 0.6, REACH = 330;
  const HAZE = [226, 235, 237], SUN = [-0.62, -0.785], LONG = 1.15;          // direction to the sun, length of a shadow for each metre of height
  const WALLS = [[168, 160, 148], [214, 203, 180], [160, 173, 178], [176, 101, 80], [160, 86, 68], [194, 160, 124], [192, 189, 180], [148, 84, 70], [168, 180, 184]];
  const WIDTH = [15, 14, 13, 11.5, 9.4, 6.5];
  const mix = (a, b, t) => a + (b - a) * t;
  const rgb = (c, m, t) => 'rgb(' + (mix(c[0] * m, HAZE[0], t) | 0) + ',' + (mix(c[1] * m, HAZE[1], t) | 0) + ',' + (mix(c[2] * m, HAZE[2], t) | 0) + ')';
  const ccw = P => { let s = 0; for (let k = 0, n = P.length; k < n; k += 2) { const e = (k + 2) % n; s += P[k] * P[e + 1] - P[e] * P[k + 1]; } return s > 0; };
  const turned = P => { const q = []; for (let k = P.length - 2; k >= 0; k -= 2) q.push(P[k], P[k + 1]); return q; };
  const quad = (a, b, c, d, e, f, g, h) => { const q = [a, b, c, d, e, f, g, h]; return ccw(q) ? q : turned(q); };
  LA.WIDTH = WIDTH;

  /* order of the walls: a tree that splits the plan along walls */
  function tree(W) {
    if (!W.length) return null;
    let best = null, low = 1e9;
    for (let k = 0; k < Math.min(7, W.length); k++) {
      const c = W[(k * 7919 + W.length * 31) % W.length]; let f = 0, b = 0, s = 0;
      for (let q = 0; q < W.length; q += 1 + (W.length >> 7)) { const w = W[q], x = w.ax * c.nx + w.ay * c.ny - c.d, y = w.bx * c.nx + w.by * c.ny - c.d; if (x > .03 && y < -.03 || x < -.03 && y > .03) s++; else if (x + y > 0) f++; else b++; }
      const z = Math.abs(f - b) + 5 * s; if (z < low) { low = z; best = c; }
    }
    const c = best, same = [], F = [], B = [];
    for (const w of W) {
      const x = w.ax * c.nx + w.ay * c.ny - c.d, y = w.bx * c.nx + w.by * c.ny - c.d;
      if (Math.abs(x) <= .03 && Math.abs(y) <= .03) same.push(w);
      else if (x >= -.03 && y >= -.03) F.push(w); else if (x <= .03 && y <= .03) B.push(w);
      else {
        const t = x / (x - y), mx = mix(w.ax, w.bx, t), my = mix(w.ay, w.by, t), cut = mix(w.from, w.to, t);
        const p = Object.assign({}, w, { bx: mx, by: my, to: cut }), q = Object.assign({}, w, { ax: mx, ay: my, from: cut });
        (x > 0 ? F : B).push(p); (x > 0 ? B : F).push(q);
      }
    }
    return { nx: c.nx, ny: c.ny, d: c.d, same, front: tree(F), back: tree(B) };
  }

  LA.Scene = class {
    constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d', { alpha: false }); this.size(); }
    size() {
      const r = this.c.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2) * (this.coarse || 1);
      this.W = Math.max(280, r.width); this.H = Math.max(200, r.height); this.d = d;
      this.c.width = Math.round(this.W * d); this.c.height = Math.round(this.H * d);
    }

    /* fewer pixels on a slow computer */
    ease() { if (this.d > .7) { this.coarse = (this.coarse || 1) * .7; this.size(); } }

    /* C: the corner of app.js; near: buildings and streets around it, in metres around the junction */
    load(C, near) {
      this.C = C; const W = [], shade = [];
      for (const b of near.B) {
        if (b.style === 9) continue;
        let P = b.P, x = 0, y = 0; const n = P.length; for (let k = 0; k < n; k += 2) { x += P[k]; y += P[k + 1]; } x /= n / 2; y /= n / 2;
        const far = Math.hypot(x, y); if (far > REACH) continue;
        if (!ccw(P)) P = turned(P);
        const sx = -SUN[0] * b.h * LONG, sy = -SUN[1] * b.h * LONG, seed = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        for (let k = 0; k < n; k += 2) {
          const e = (k + 2) % n, ax = P[k], ay = P[k + 1], bx = P[e], by = P[e + 1], L = Math.hypot(bx - ax, by - ay); if (L < .05) continue;
          const nx = (by - ay) / L, ny = (ax - bx) / L, s = nx * SUN[0] + ny * SUN[1];
          W.push({ ax, ay, bx, by, nx, ny, d: ax * nx + ay * ny, L, from: 0, to: L, h: b.h, style: b.style, light: s > 0 ? .8 + .26 * s : .62 + .06 * s, sun: s > 0, seed });
          if (far < 150 && s < 0) shade.push(quad(ax, ay, bx, by, bx + sx, by + sy, ax + sx, ay + sy));
        }
        if (far < 150) { const q = new Float32Array(n); for (let k = 0; k < n; k += 2) { q[k] = P[k] + sx; q[k + 1] = P[k + 1] + sy; } shade.push(q); }
      }
      this.walls = W; this.tree = tree(W); this.shade = shade;
      this.streets(near.S, W); this.zone();
    }

    streets(S, W) {
      const walk = [], road = [], line = [], count = new Map(), key = (x, y) => Math.round(x * 5) + ',' + Math.round(y * 5);
      S = S.filter(s => { for (let k = 0; k < s.P.length; k += 2) if (Math.hypot(s.P[k], s.P[k + 1]) < REACH) return true; return false; });
      for (const { P } of S) for (let k = 0; k < P.length; k += 2) { const q = key(P[k], P[k + 1]); count.set(q, (count.get(q) || 0) + (k && k + 2 < P.length ? 2 : 1)); }
      for (const s of S) {
        const P = s.P, n = P.length; let half = WIDTH[s.c] / 2 * (s.one && s.c > 2 ? .74 : 1);
        // narrow where the buildings leave less room
        const room = [];
        for (let k = 2; k < n; k += 2) {
          const dx = P[k] - P[k - 2], dy = P[k + 1] - P[k - 1], L = Math.hypot(dx, dy); if (L < 1) continue;
          for (let t = Math.min(6, L / 2); t < L; t += 12) {
            const x = P[k - 2] + dx * t / L, y = P[k - 1] + dy * t / L; if (Math.hypot(x, y) > 140) continue;
            let r = 14; for (const side of [1, -1]) { const ex = -dy / L * 14 * side, ey = dx / L * 14 * side; for (const w of W) { if (Math.abs(w.ax - x) > 60 || Math.abs(w.ay - y) > 60) continue; const wx = w.bx - w.ax, wy = w.by - w.ay, den = ex * wy - ey * wx; if (Math.abs(den) < 1e-9) continue; const qx = w.ax - x, qy = w.ay - y, a = (qx * wy - qy * wx) / den, b = (qx * ey - qy * ex) / den; if (a > 0 && a < 1 && b >= 0 && b <= 1) r = Math.min(r, a * 14); } }
            room.push(r);
          }
        }
        if (room.length) { room.sort((a, b) => a - b); half = Math.max(2.3, Math.min(half, room[room.length >> 2] - 1.1)); }
        s.half = half;
        const strip = (to, h, shift, cut) => {
          for (let k = 2; k < n; k += 2) {
            let ax = P[k - 2], ay = P[k - 1], bx = P[k], by = P[k + 1]; const L = Math.hypot(bx - ax, by - ay); if (L < .01) continue;
            const dx = (bx - ax) / L, dy = (by - ay) / L; let a = 0, b = L;
            if (cut) { if (count.get(key(ax, ay)) > 2) a = cut; if (count.get(key(bx, by)) > 2) b = L - cut; if (b - a < 1) continue; }
            bx = ax + dx * b; by = ay + dy * b; ax += dx * a; ay += dy * a; ax -= dy * shift; bx -= dy * shift; ay += dx * shift; by += dx * shift;
            to.push(quad(ax - dy * h, ay + dx * h, bx - dy * h, by + dx * h, bx + dy * h, by - dx * h, ax + dy * h, ay - dx * h));
            if (!cut) { const o = []; for (let q = 0; q < 10; q++) o.push(bx + h * Math.cos(q * .6283), by + h * Math.sin(q * .6283)); to.push(o); }
          }
        };
        strip(walk, half + 2.5, 0, 0); strip(road, half, 0, 0);
        if (!s.one && s.c < 5 && half > 2.9) { strip(line, .055, .11, 9); strip(line, .055, -.11, 9); }
      }
      this.walk = walk; this.road = road; this.line = line;
    }

    /* the red part of the lane: from where the other comes into view to the last point at which the driver can still react */
    zone() {
      const C = this.C, small = this.W < 560, F = small ? .8 : Math.min(.66, this.H * 1.25 / this.W), half = Math.atan(.5 / F); let side = 0;
      for (const t of [Math.min(C.T, 7), 1.5]) { const e = LA.place(C.A, C.sa + LA.EYE + C.v * t, C.u[0], C.u[1], C.oa), o = LA.place(C.X, C.sc + C.w * t, C.u[2], C.u[3], C.oc), dx = o[0] - e[0], dy = o[1] - e[1]; side = Math.max(side, Math.atan2(Math.abs(dx * e[3] - dy * e[2]), dx * e[2] + dy * e[3])); }
      this.turn = Math.max(small ? .2 : .17, Math.min(.75, side - half * .8)) * (C.left ? 1 : -1); this.F = F * this.W;
      const out = [], v = C.v, a = C.sa + v * C.need, b = C.sa + v * C.T; this.red = out;
      if (b - a < .15) return;
      const step = Math.max(1.2, (b - a) / 40); let last = null;
      for (let s = a; ; s += step) {
        const e = Math.min(s, b), p = LA.place(C.A, e, C.u[0], C.u[1], C.oa), q = [p[0] - p[3] * 1.35, p[1] + p[2] * 1.35, p[0] + p[3] * 1.35, p[1] - p[2] * 1.35];
        if (last) out.push(quad(last[0], last[1], q[0], q[1], q[2], q[3], last[2], last[3])); last = q; if (e >= b) break;
      }
    }

    /* adds a polygon on the ground to the path */
    ground(P) {
      const { ex, ey, hx, hy, F, cx, cy } = this, n = P.length, g = this.g; let pf = 0, pr = 0, first = true, any = false;
      let f = (P[n - 2] - ex) * hx + (P[n - 1] - ey) * hy, r = (P[n - 2] - ex) * hy - (P[n - 1] - ey) * hx; pf = f; pr = r;
      const put = (a, b) => { const x = cx + F * b / a, y = cy + F * EYEH / a; if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y); any = true; };
      for (let k = 0; k < n; k += 2) {
        f = (P[k] - ex) * hx + (P[k + 1] - ey) * hy; r = (P[k] - ex) * hy - (P[k + 1] - ey) * hx;
        if ((f > NEAR) !== (pf > NEAR)) { const t = (NEAR - pf) / (f - pf); put(NEAR, pr + (r - pr) * t); }
        if (f > NEAR) put(f, r); pf = f; pr = r;
      }
      if (any) g.closePath();
    }
    fill(list, style) { const g = this.g; g.beginPath(); for (const P of list) this.ground(P); g.fillStyle = style; g.fill(); }

    wall(w) {
      const { ex, ey, hx, hy, F, cx, cy, g } = this;
      if ((ex - w.ax) * w.nx + (ey - w.ay) * w.ny <= 0) return;
      let fa = (w.ax - ex) * hx + (w.ay - ey) * hy, fb = (w.bx - ex) * hx + (w.by - ey) * hy; if (fa < NEAR && fb < NEAR) return;
      let ra = (w.ax - ex) * hy - (w.ay - ey) * hx, rb = (w.bx - ex) * hy - (w.by - ey) * hx, s0 = w.from, s1 = w.to;
      if (fa < NEAR) { const t = (NEAR - fa) / (fb - fa); ra += (rb - ra) * t; s0 += (s1 - s0) * t; fa = NEAR; }
      if (fb < NEAR) { const t = (NEAR - fb) / (fa - fb); rb += (ra - rb) * t; s1 += (s0 - s1) * t; fb = NEAR; }
      const ka = F / fa, kb = F / fb, xa = cx + ra * ka, xb = cx + rb * kb; if (Math.max(xa, xb) < 0 || Math.min(xa, xb) > this.W) return;
      const dist = (fa + fb) / 2, t = 1 - Math.exp(-dist / 260), col = WALLS[w.style] || WALLS[0], m = w.light * (.94 + .12 * w.seed), h = w.h, o = xa < xb ? .35 : -.35;
      g.fillStyle = rgb(col, m, t); g.beginPath(); g.moveTo(xa - o, cy + EYEH * ka); g.lineTo(xa - o, cy - (h - EYEH) * ka); g.lineTo(xb + o, cy - (h - EYEH) * kb); g.lineTo(xb + o, cy + EYEH * kb); g.fill();
      const k = Math.max(ka, kb), wide = Math.abs(xb - xa); if (wide < 5 || k * 3 < 4 || !w.style) return;
      const L = s1 - s0, at = s => { const q = (s - s0) / L, f = fa + (fb - fa) * q; return [cx + (ra + (rb - ra) * q) * F / f, F / f]; };
      const band = (z0, z1, style) => { g.fillStyle = style; g.beginPath(); g.moveTo(xa - o, cy - (z0 - EYEH) * ka); g.lineTo(xa - o, cy - (z1 - EYEH) * ka); g.lineTo(xb + o, cy - (z1 - EYEH) * kb); g.lineTo(xb + o, cy - (z0 - EYEH) * kb); g.fill(); };
      const brick = w.style === 3 || w.style === 4 || w.style === 5 || w.style === 7, big = w.style > 5;
      if (k > 7) { band(0, .55, rgb(col, m * .72, t)); band(h - .45, h, rgb(brick ? [214, 205, 190] : col, m * (brick ? .92 : 1.1), t)); }
      const floors = Math.max(1, Math.round((h - .5) / (big ? 3.7 : 3.05))), fh = (h - .5) / floors, full = w.L;
      const glass = rgb(w.sun ? [92, 116, 132] : [70, 88, 102], 1, t), pale = rgb(w.sun ? [150, 176, 188] : [104, 126, 140], 1, t);
      if (big) {
        for (let q = 0; q < floors; q++) band(q * fh + (q ? 1.05 : .75), q * fh + fh - .45, glass);
        if (k * 1.7 > 7) {                                                    // posts between the panes
          g.fillStyle = rgb(col, m * .96, t); g.beginPath(); const p = 1.75, first = Math.ceil((s0 - .4) / p) * p + .4;
          for (let s = first; s < s1; s += p) { const [x0, k0] = at(Math.max(s0, s)), [x1, k1] = at(Math.min(s1, s + .28)); if (x0 < -20 && x1 < -20 || x0 > this.W + 20 && x1 > this.W + 20) continue; g.moveTo(x0, cy + EYEH * k0); g.lineTo(x0, cy - (h - .5 - EYEH) * k0); g.lineTo(x1, cy - (h - .5 - EYEH) * k1); g.lineTo(x1, cy + EYEH * k1); }
          g.fill();
        }
        return;
      }
      const pitch = w.style > 3 ? 2.95 : 2.65, ww = w.style > 3 ? 1.2 : 1, edge = .75, cols = Math.floor((full - 2 * edge + pitch - ww) / pitch); if (cols < 1) return;
      const pad = (full - cols * pitch + pitch - ww) / 2, trim = k > 15, panes = [[], []], shop = w.style > 3 && w.seed > .45 && full > 9;
      for (let c = 0; c < cols; c++) {
        const s = pad + c * pitch; if (s < s0 || s + ww > s1) continue; const [x0, k0] = at(s), [x1, k1] = at(s + ww); if (x0 < -20 && x1 < -20 || x0 > this.W + 20 && x1 > this.W + 20) continue;
        for (let q = 0; q < floors; q++) { if (shop && !q) continue; const z0 = q * fh + (q ? .95 : 1.15), z1 = Math.min(z0 + 1.6, (q + 1) * fh - .25); panes[(c * 7 + q * 3 + (w.seed * 50 | 0)) % 5 ? 0 : 1].push([x0, x1, k0, k1, z0, z1]); }
      }
      const put = (list, grow, style) => {
        g.fillStyle = style; g.beginPath();
        for (const [x0, x1, k0, k1, z0, z1] of list) { const e = x0 < x1 ? grow : -grow, a = z0 - grow, b = z1 + grow; g.moveTo(x0 - e * k0, cy - (a - EYEH) * k0); g.lineTo(x0 - e * k0, cy - (b - EYEH) * k0); g.lineTo(x1 + e * k1, cy - (b - EYEH) * k1); g.lineTo(x1 + e * k1, cy - (a - EYEH) * k1); }
        g.fill();
      };
      if (shop) { band(.5, 2.75, glass); band(2.75, 3.1, rgb([58, 70, 74], 1, t)); }
      if (trim) { const all = panes[0].concat(panes[1]); put(all, .12, rgb(brick ? [205, 194, 178] : [240, 238, 230], w.sun ? 1 : .78, t)); }
      put(panes[0], 0, glass); put(panes[1], 0, pale);
    }

    paint(node, sp) {
      if (!node) { if (sp.length) { sp.sort((a, b) => b.f - a.f); for (const s of sp) s.draw(); } return; }
      const on = node.nx * this.ex + node.ny * this.ey - node.d > 0; let f = sp, b = sp;
      if (sp.length) { f = []; b = []; for (const s of sp) (node.nx * s.x + node.ny * s.y - node.d > 0 ? f : b).push(s); }
      this.paint(on ? node.back : node.front, on ? b : f); for (const w of node.same) this.wall(w); this.paint(on ? node.front : node.back, on ? f : b);
    }

    /* the one who crosses, in the size and place of the picture. ghost: 0 to 1, how strongly it shows through the buildings */
    other(p, moved, ghost) {
      const { ex, ey, hx, hy, F, cx, cy, g, C } = this, f = (p[0] - ex) * hx + (p[1] - ey) * hy, r = (p[0] - ex) * hy - (p[1] - ey) * hx; if (f < .9) return null;
      const k = F / f, X = cx + r * k, Y = cy + EYEH * k, dr = p[2] * hy - p[3] * hx, view = Math.hypot(f, r), side = Math.abs(p[2] * (p[1] - ey) - p[3] * (p[0] - ex)) / view, way = dr >= 0 ? 1 : -1;
      const draw = () => {
        g.save(); if (ghost) g.globalAlpha = ghost;
        if (C.kind === 4) this.car(p, ghost); else { g.translate(X, Y); g.scale(k * way * Math.max(.45, side), k); this.rider(moved, ghost); }
        g.restore();
      };
      return { x: p[0], y: p[1], f, draw, X, Y, k };
    }
    rider(moved, ghost) {
      const g = this.g, line = (w, c, ...p) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]); g.stroke(); };
      const dark = ghost ? '#fff' : '#1c2226', coat = ghost ? '#fff' : '#ffcf00', leg = ghost ? '#fff' : '#27415c', skin = ghost ? '#fff' : '#b98362'; g.lineCap = g.lineJoin = 'round';
      const a = moved * 1.15, foot = q => [-.04 + .17 * Math.cos(q), -.3 + .17 * Math.sin(q)], hip = [-.22, -.98];
      const limb = (q, c) => { const [x, y] = foot(q), dx = x - hip[0], dy = y - hip[1], d = Math.min(.87, Math.hypot(dx, dy)), t = .44, s = .45, m = (t * t - s * s + d * d) / (2 * d), h = Math.sqrt(Math.max(0, t * t - m * m)); line(.13, c, hip[0], hip[1], hip[0] + dx / d * m + dy / d * h, hip[1] + dy / d * m - dx / d * h, x, y); line(.09, dark, x - .03, y + .03, x + .12, y + .03); };
      limb(a + Math.PI, ghost ? '#fff' : '#1c2f44');
      for (const x of [-.53, .53]) { g.lineWidth = .055; g.strokeStyle = dark; g.beginPath(); g.arc(x, -.34, .32, 0, 7); g.stroke(); g.lineWidth = .012; g.beginPath(); for (let q = 0; q < 3; q++) { const e = moved / .34 + q * 1.047; g.moveTo(x + .3 * Math.cos(e), -.34 + .3 * Math.sin(e)); g.lineTo(x - .3 * Math.cos(e), -.34 - .3 * Math.sin(e)); } g.stroke(); }
      const bar = ghost ? '#fff' : this.C.kind === 3 ? '#0b6b53' : '#c9d3d6'; line(this.C.kind === 3 ? .1 : .045, bar, -.04, -.3, .36, -.8); line(.045, bar, -.53, -.34, -.04, -.3, -.2, -.86, .37, -.84); line(.045, bar, -.53, -.34, -.18, -.8); line(.045, bar, .53, -.34, .38, -.96); line(.04, dark, .3, -1.02, .44, -1.02); line(.07, dark, -.32, -.9, -.12, -.9);
      limb(a, leg); line(.27, coat, -.18, -1.08, .08, -1.4); line(.1, coat, .1, -1.42, .24, -1.16, .42, -1.05); line(.09, skin, .13, -1.5, .16, -1.6);
      g.fillStyle = skin; g.beginPath(); g.arc(.19, -1.64, .105, 0, 7); g.fill(); g.fillStyle = ghost ? '#fff' : '#f4f6f6'; g.beginPath(); g.ellipse(.17, -1.69, .15, .1, -.12, Math.PI, 2 * Math.PI); g.fill();
    }
    car(p, ghost) {
      const { ex, ey, hx, hy, F, cx, cy, g } = this, dx = p[2], dy = p[3], P = (a, b, z) => { const x = p[0] + dx * a - dy * b - ex, y = p[1] + dy * a + dx * b - ey, f = Math.max(.3, x * hx + y * hy); return [cx + F * (x * hy - y * hx) / f, cy - F * (z - EYEH) / f]; };
      const face = (q, c) => { let s = 0; for (let k = 0; k < q.length; k++) { const a = q[k], b = q[(k + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } if (s >= 0) return; g.fillStyle = ghost ? '#fff' : c; g.beginPath(); q.forEach((a, k) => k ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1])); g.fill(); };
      const box = (x0, x1, t0, t1, w, u, z0, z1, side, ends, top) => {
        face([P(x0, w, z0), P(x1, w, z0), P(t1, u, z1), P(t0, u, z1)].reverse(), side); face([P(x0, -w, z0), P(x1, -w, z0), P(t1, -u, z1), P(t0, -u, z1)], side);
        face([P(x1, w, z0), P(x1, -w, z0), P(t1, -u, z1), P(t1, u, z1)].reverse(), ends); face([P(x0, w, z0), P(x0, -w, z0), P(t0, -u, z1), P(t0, u, z1)], ends); face([P(t0, u, z1), P(t1, u, z1), P(t1, -u, z1), P(t0, -u, z1)].reverse(), top);
      };
      const L = 2.2, near = (ey - p[1]) * dx - (ex - p[0]) * dy > 0 ? 1 : -1, wheels = b => { g.fillStyle = ghost ? '#fff' : '#1c2226'; for (const a of [-1.35, 1.35]) { g.beginPath(); for (let q = 0; q < 12; q++) { const [x, y] = P(a + .33 * Math.cos(q * .5236), b, .33 + .33 * Math.sin(q * .5236)); q ? g.lineTo(x, y) : g.moveTo(x, y); } g.fill(); } };
      wheels(-.85 * near); box(-L, L, -L, L, .9, .9, .28, .92, '#f0b800', '#c99a00', '#ffd23a'); wheels(.91 * near);
      box(-1.75, 1.0, -1.25, .3, .84, .68, .92, 1.46, '#33444e', '#4a5f6a', '#ffd23a');
    }

    /* c: clock in seconds, 0 when the other reaches the point; dist: metres of the bumper to the point; mph: speed shown on the dashboard */
    draw(c, dist, mph, opt) {
      const C = this.C, g = this.g; if (!C) return; opt = opt || {};
      const W = this.W, H = this.H, small = W < 560, e = LA.place(C.A, C.sa + LA.EYE + dist, C.u[0], C.u[1], C.oa), o = LA.place(C.X, C.sc - C.w * c, C.u[2], C.u[3], C.oc);
      // the head turns a little toward the side the other comes from
      const turn = this.turn, hx = e[2] * Math.cos(turn) - e[3] * Math.sin(turn), hy = e[2] * Math.sin(turn) + e[3] * Math.cos(turn);
      this.ex = e[0]; this.ey = e[1]; this.hx = hx; this.hy = hy; this.cx = W / 2; this.cy = H * (small ? .54 : .55);
      const { F, cx, cy } = this; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.globalAlpha = 1;
      let q = g.createLinearGradient(0, 0, 0, cy); q.addColorStop(0, '#a9cfe2'); q.addColorStop(1, rgb(HAZE, 1, 0)); g.fillStyle = q; g.fillRect(0, 0, W, cy + 1);
      const down = (near, far) => { const z = g.createLinearGradient(0, cy, 0, cy + F * EYEH / 16); z.addColorStop(0, far); z.addColorStop(1, near); return z; };
      g.fillStyle = down('#bfc4ae', '#d9e0da'); g.fillRect(0, cy, W, H - cy);
      this.fill(this.walk, down('#d8d7cf', '#dfe5e4')); this.fill(this.road, down('#5d646a', '#c3cdd0')); this.fill(this.line, down('#f1c232', '#dcd9c0'));
      if (this.red.length) this.fill(this.red, 'rgba(214,32,42,.88)');
      this.fill(this.shade, 'rgba(34,46,74,.3)');
      const m = LA.place(C.A, C.sa, C.u[0], C.u[1], C.oa), ring = r => { const z = []; for (let k = 0; k < 28; k++) z.push(m[0] + r * Math.cos(k * .2244), m[1] + r * Math.sin(k * .2244)); return z; };
      g.beginPath(); this.ground(ring(1.25)); this.ground(turned(ring(.95))); g.fillStyle = '#fff'; g.fill();                // where the two paths cross
      const s = this.other(o, -C.w * c, 0); this.paint(this.tree, s ? [s] : []);
      const at = s && { X: s.X, Y: s.Y, k: s.k };
      if (s && opt.ghost && C.T < -c - .02) { this.other(o, -C.w * c, .5).draw(); }
      this.hood(mph, turn, small); return at;
    }

    hood(mph, turn, small) {
      const { g, W, H, F, cx, cy } = this, x = cx + F * Math.tan(turn), y = cy + F * .25, dash = Math.min(H - (small ? 30 : 46), y + F * .13), r = F * (small ? .3 : .34);
      let q = g.createLinearGradient(0, y - 8, 0, dash); q.addColorStop(0, '#6b757c'); q.addColorStop(.25, '#4a5359'); q.addColorStop(1, '#363d42'); g.fillStyle = q;
      g.beginPath(); g.moveTo(x - F * 1.5, H); g.lineTo(x - F * .78, y + F * .1); g.quadraticCurveTo(x - F * .6, y + 2, x - F * .2, y - 1); g.lineTo(x + F * .75, y); g.quadraticCurveTo(x + F * 1.15, y + 4, x + F * 1.36, y + F * .1); g.lineTo(x + F * 2.2, H); g.fill();
      g.fillStyle = '#20252a'; g.beginPath(); g.moveTo(-9, H + 9); g.lineTo(-9, dash + 12); g.quadraticCurveTo(x - r * 1.3, dash + 8, x - r * .85, dash - 9); g.quadraticCurveTo(x, dash - 24, x + r * .85, dash - 9); g.quadraticCurveTo(x + r * 1.3, dash + 8, W + 9, dash + 6); g.lineTo(W + 9, H + 9); g.fill();
      g.strokeStyle = '#0e1113'; g.lineWidth = small ? 9 : 14; g.beginPath(); g.arc(x, dash + r * .86, r, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, dash + r * .86, r + (small ? 3 : 5), Math.PI * 1.12, Math.PI * 1.88); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.font = '700 ' + (small ? 19 : 27) + 'px Overpass, sans-serif'; g.fillText(Math.round(mph), x, dash + (small ? 13 : 18)); g.font = '400 ' + (small ? 10 : 13) + 'px Overpass, sans-serif'; g.fillStyle = '#b9c3c8'; g.fillText('mph', x, dash + (small ? 24 : 33));
    }
  };
})();
