// One real place: the surface of 2 m cells, and who can be seen from a window on any floor. The same rules as in the study.
// Metres; x east, y north, z up. The window is at the origin of (ahead, side): ahead of the wall, and to the right when facing out.
export const KIND = { OTHER: 0, PAVING: 1, LAWN: 2, HEDGE: 3, CROWN: 4, BUILDING: 5, ROOFCROWN: 6, WATER: 7, HANGING: 8 };
export const ROOM = { stand: 1.5, sit: 1.2, back: 2, head: 2.1, wide: 1.8, floor: 3, known: 43, crown: 3, hedge: 1.5 };
const NONE = -1e6, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), metres = s => Float32Array.from(bytes(s), v => v === 255 ? NONE : v <= 200 ? v / 10 : 20 + (v - 200) / 2);

export class Place {
  constructor(data) {
    this.data = data; this.n = data.n; this.half = data.n; this.cls = bytes(data.cls); this.top = metres(data.top); this.base = metres(data.base);
    this.gnd = Float32Array.from(new Uint16Array(bytes(data.gnd).buffer), v => v / 10); this.tree = new Uint16Array(bytes(data.tree).buffer);
    const [x, y, z, az] = data.eye, t = az * Math.PI / 180; Object.assign(this, { x, y, z, nx: Math.sin(t), ny: Math.cos(t) });
    this.spots = data.spots.map(([a, b, c]) => ({ x: a, y: b, z: c, ...this.local(a, b) })); this.paths();
  }
  local(x, y) { const dx = x - this.x, dy = y - this.y; return { ahead: dx * this.nx + dy * this.ny, side: dx * this.ny - dy * this.nx }; }
  world(ahead, side) { return [this.x + ahead * this.nx + side * this.ny, this.y + ahead * this.ny - side * this.nx]; }
  cell(x, y) { const c = Math.min(this.n - 1, Math.max(0, Math.floor((x + this.half) / 2))), r = Math.min(this.n - 1, Math.max(0, Math.floor((this.half - y) / 2))); return r * this.n + c; }
  ground(x, y) { return this.gnd[this.cell(x, y)]; }

  paths() {                                           // the sidewalk on this side of the street and the one across
    const mid = this.data.mid, med = a => a.sort((p, q) => p - q)[a.length >> 1], near = this.spots.filter(s => Math.abs(s.side) < 32 && s.ahead > 2 && s.ahead < mid), far = this.spots.filter(s => Math.abs(s.side) < 32 && s.ahead > mid && s.ahead < 2 * mid + 6);
    this.walks = [near.length ? med(near.map(s => s.ahead)) : mid - 8, far.length ? med(far.map(s => s.ahead)) : mid + 8];
  }

  eye(floor, sit) { return [this.x, this.y, this.z + (sit ? ROOM.sit : ROOM.stand) + ROOM.floor * (floor - 1)]; }

  // What stops the line from an eye to the head of a person who stands at x, y, z: 'free', 'leaves' or 'solid'
  line([wx, wy, wz], x, y, z) {
    const ex = x - wx, ey = y - wy, ez = z + 1.5 - wz, d = Math.hypot(ex, ey, ez), m = Math.max(2, Math.ceil(d / .5)), ds = d / m, { n, half, top, base, cls, gnd } = this; let crown = 0, hedge = 0;
    for (let k = 1; k < m; k++) {
      const f = k / m, t = f * d; if (d - t < 1.5) break; const c = Math.floor((wx + ex * f + half) / 2), r = Math.floor((half - wy - ey * f) / 2); if (c < 0 || r < 0 || c >= n || r >= n) continue;
      const i = r * n + c, h = wz + ez * f - gnd[i], q = cls[i], under = base[i] > NONE; if (h > top[i]) continue;
      if (t < 4 && ((c + .5) * 2 - half - wx) * this.nx + (half - (r + .5) * 2 - wy) * this.ny + .5 < 2) continue;
      if (under && h < base[i]) { if (q === KIND.ROOFCROWN) return 'solid'; continue; }
      if (q === KIND.CROWN || q === KIND.ROOFCROWN) crown += ds; else if (q === KIND.HEDGE || q === KIND.LAWN) hedge += ds; else if (h > 0) return 'solid';
    }
    return crown > ROOM.crown || hedge > ROOM.hedge ? 'leaves' : 'free';
  }

  // Can a person at this point be seen? 'seen', or the reason why not
  sees(floor, sit, sill, x, y, z) {
    const E = this.eye(floor, sit), { ahead, side } = this.local(x, y), up = z + 1.5 - E[2], flat = Math.hypot(ahead, side);
    if (ahead < flat * Math.cos(75 * Math.PI / 180)) return 'aside';
    if (sit) { const a = ahead + ROOM.back; if (up / a < (sill - ROOM.sit) / ROOM.back) return 'below'; if (Math.abs(side) / a > ROOM.wide / 2 / ROOM.back) return 'aside'; if (up / a > (ROOM.head - ROOM.sit) / ROOM.back) return 'above'; }
    if (Math.hypot(flat, up) > ROOM.known) return 'far';
    const v = this.line(E, x, y, z); return v === 'free' ? 'seen' : v;
  }
  count(floor, sit, sill) { return this.spots.reduce((s, p) => s + (this.sees(floor, sit, sill, p.x, p.y, p.z) === 'seen'), 0); }
  // Share of the view, standing, or of the glass, from the chair
  share(what, floor, sit, sill) {
    const F = this.data.floors; if (!sit) return F[what === 'near' ? 'near' : 'green'][floor - 1];
    const rows = F[what === 'near' ? 'glassNear' : 'glassGreen'][floor - 1].filter((_, i) => (i + .5) / 30 * ROOM.head >= sill); return rows.reduce((a, b) => a + b, 0) / rows.length;
  }
}
