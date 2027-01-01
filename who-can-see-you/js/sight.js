// Who can see whom on one street. The same lines and rules as in the study, on the same surface of 2 m cells.
// Heights are metres; x runs to the right, y up on the plan, z up. No drawing in this file.
const OTHER = 0, PAVING = 1, LAWN = 2, HEDGE = 3, CROWN = 4, BUILDING = 5, ROOFCROWN = 6, WATER = 7, HANGING = 8;
export const KIND = { OTHER, PAVING, LAWN, HEDGE, CROWN, BUILDING, ROOFCROWN, WATER, HANGING };
export const FT = 0.3048, KEEP = 3 * FT;
const NONE = -1e6;                                   // no free space under it: solid from the ground

const bytes = s => typeof s === 'string' ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : s;        // places picked on the map come as arrays already
const metres = s => s instanceof Float32Array ? s : Float32Array.from(bytes(s), v => v === 255 ? NONE : v <= 200 ? v / 10 : 20 + (v - 200) / 2);

export class Street {
  constructor(data, page) {
    this.data = data; this.page = page; this.n = data.n; this.half = data.n;                    // cells of 2 m: half the width in metres = n
    const c = bytes(data.cls);
    this.zone = c.map(v => v >> 4); this.gnd = data.gnd instanceof Float32Array ? data.gnd : Float32Array.from(bytes(data.gnd), v => v / 10);
    this.tree = data.tree instanceof Uint16Array ? data.tree : new Uint16Array(bytes(data.tree).buffer);
    this.now0 = { top: metres(data.top), base: metres(data.base), cls: c.map(v => v & 15) };     // as it is today
    if (typeof data.win !== 'string') this.win = data.win; else this.windows(new Int16Array(bytes(data.win).buffer));
    const m = this.win.n;
    this.rays = Float32Array.from(new Int16Array(bytes(page.rays).buffer), v => v / 30000);
    this.lift = 0; this.edits = new Set(); this.now = this.now0; this.views = new Map();
    this.cosFar = Math.cos(page.angle * Math.PI / 180); this.inSight = new Uint8Array(m); this.near = data.seen;
  }

  windows(w) {
    const m = w.length / 6, data = this.data, a = this.win = { n: m };
    for (const k of ['x', 'y', 'z', 'nx', 'ny']) a[k] = new Float32Array(m);
    a.house = new Int16Array(m); a.floor = new Uint8Array(m); a.home = new Uint8Array(m);
    for (let i = 0; i < m; i++) {
      const [x, y, z, az, b, f] = w.subarray(6 * i, 6 * i + 6), t = az / 1800 * Math.PI;
      a.x[i] = x / 10; a.y[i] = y / 10; a.z[i] = z / 10; a.nx[i] = Math.sin(t); a.ny[i] = Math.cos(t); a.house[i] = b; a.floor[i] = f; a.home[i] = b < 0 ? 0 : data.houses[b].home;
    }
  }

  findNear() {                                        // windows that only leaves, or nothing, keep from seeing a spot of the walk
    const a = this.win, near = []; for (let w = 0; w < a.n; w++) for (const [x, y, z] of this.data.spots) { const dx = x - a.x[w], dy = y - a.y[w], d = Math.hypot(dx, dy); if (d <= this.page.far && dx * a.nx[w] + dy * a.ny[w] >= this.cosFar * d && this.line(w, x, y, z, this.now0)) { near.push(w); break; } } this.near = near;
  }

  // Height from which a single raised tree carries its leaves: 20 feet, less if the tree is small. A picked hedge is cut to 3 feet: nothing green above that.
  raised(id) { const t = this.data.trees[id - 1]; return t ? Math.min(20 * FT, Math.max(8 * FT, .6 * t[2])) : 99; }

  // Other plants: nothing green between 3 feet and `lift` metres near the street, and single plants of your choice raised or cut.
  change(lift, edits = this.edits) {
    this.lift = lift; this.edits = edits; this.now = this.surface(lift, edits);
  }
  surface(lift, edits) {
    if (!lift && !edits.size) return this.now0;                     // edits: a set of plant numbers
    const o = this.now0, top = o.top.slice(), base = o.base.slice(), cls = o.cls.slice();
    for (let i = 0; i < top.length; i++) {
      const k = cls[i];
      if (k !== HEDGE && k !== CROWN) continue;
      const id = this.tree[i], h = Math.max(this.zone[i] ? lift : 0, id && edits.has(id) ? this.raised(id) : 0);
      if (!h || top[i] <= KEEP) continue;
      if (top[i] <= h) { top[i] = KEEP; base[i] = NONE; cls[i] = HEDGE; }
      else if (base[i] < h) { base[i] = h; cls[i] = CROWN; }
    }
    return { top, base, cls };
  }

  // The line from window w to the head of a person: 0 something solid is in between, 1 only leaves hide the person, 2 it is open.
  line(w, x, y, z, s = this.now) {
    const a = this.win, wx = a.x[w], wy = a.y[w], wz = a.z[w], nx = a.nx[w], ny = a.ny[w], ex = x - wx, ey = y - wy, ez = z - wz, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    const m = Math.max(2, Math.ceil(d / 0.5)), n = this.n, H = this.half, { top, base, cls } = s, gnd = this.gnd;
    let crown = 0, hedge = 0;
    for (let k = 1; k < m; k++) {
      const f = k / m, t = f * d;
      if (d - t < 1.5) break;
      const px = wx + ex * f, py = wy + ey * f, pz = wz + ez * f, c = Math.floor((px + H) / 2), r = Math.floor((H - py) / 2);
      if (c < 0 || r < 0 || c >= n || r >= n) return 0;
      const i = r * n + c, g = gnd[i], h = pz - g;
      if (h > top[i]) continue;
      const q = cls[i];
      if ((t < 4 || q === BUILDING) && (-H + (c + .5) * 2 - wx) * nx + (H - (r + .5) * 2 - wy) * ny + .5 < 2) continue;      // the window's own wall
      const b = base[i];
      if (q === ROOFCROWN) { if (h < b) return 0; crown += d / m; }
      else if (q === HEDGE || q === CROWN || q === LAWN || q === WATER) { if (h <= 0) return 0; if (b > NONE) { if (h < b) continue; crown += d / m; } else hedge += d / m; }
      else { if (b > NONE && q !== BUILDING && h > 0 && h < b) continue; return 0; }
    }
    return crown <= this.page.see[0] && hedge <= this.page.see[1] ? 2 : 1;
  }

  // State of every window for one person, and how many see the person, are hidden by leaves only, and saw the person before the change.
  // Taking leaves away never hides anyone, so what is open today stays open.
  look(x, y, z, out, homesOnly = false) {
    const a = this.win, far = this.page.far, still = this.now === this.now0;
    let see = 0, hid = 0, was = 0; out.fill(0);
    for (const w of this.near) {
      if (homesOnly && !a.home[w]) continue;
      const dx = x - a.x[w], dy = y - a.y[w], d = Math.hypot(dx, dy);
      if (d > far || dx * a.nx[w] + dy * a.ny[w] < this.cosFar * d) continue;
      let v = this.line(w, x, y, z, this.now0); if (v === 2) was++;
      if (v === 1 && !still) v = Math.max(1, this.line(w, x, y, z));
      out[w] = v; if (v === 2) see++; else if (v === 1) hid++;
    }
    return [see, hid, was];
  }

  // What window w looks at, over 500 rays: the share that ends in nature, and the tree in which each ray ends. A ray passes as much green as a line does.
  view(w, s = this.now, first = null) {
    const a = this.win, wx = a.x[w], wy = a.y[w], wz = a.z[w], nx = a.nx[w], ny = a.ny[w], R = this.rays, n = this.n, H = this.half, { top, base, cls } = s, gnd = this.gnd, [C, E] = this.page.see;
    let nature = 0;
    for (let j = 0, k = 0; j < R.length; j += 3, k++) {
      const dx = R[j] * nx + R[j + 1] * ny, dy = R[j] * ny - R[j + 1] * nx, dz = R[j + 2];
      let t = .25, crown = 0, hedge = 0, fine = false, half = false;                  // steps of 1 m, and of half a metre in the green
      if (first) first[k] = 0;
      while (t <= 160) {
        const px = wx + dx * t, py = wy + dy * t, pz = wz + dz * t, c = Math.floor((px + H) / 2), r = Math.floor((H - py) / 2);
        if (c < 0 || r < 0 || c >= n || r >= n || pz > 60) break;
        const i = r * n + c, h = pz - gnd[i], q = cls[i], b = base[i], up = h >= b;
        let green = false;
        if (h <= top[i] && (up || h <= 0 || q === ROOFCROWN) && !((t < 4 || (up ? q === BUILDING : q === ROOFCROWN)) && (-H + (c + .5) * 2 - wx) * nx + (H - (r + .5) * 2 - wy) * ny + .5 < 2)) {
          if (!up) break;                                                             // the ground, or a roof, under a crown
          if (q === LAWN || q === WATER || (q === HEDGE && top[i] < 1)) { nature++; break; }
          if (q !== HEDGE && q !== CROWN && q !== ROOFCROWN) break;
          green = true;
        }
        if (!green) { if (half) { half = false; t += .5; } else { fine = false; t += 1; } continue; }
        if (!fine) { fine = true; if (t > .5) { half = true; t -= .5; continue; } }    // look half a metre back once
        half = false; if (b > NONE) crown += .5; else hedge += .5;
        if (h <= 0 || crown > C || hedge > E) { nature++; if (first && q !== HEDGE) first[k] = this.tree[i]; break; }
        t += .5;
      }
    }
    return nature / (R.length / 3);
  }
}
