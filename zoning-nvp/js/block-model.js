// The made-up block: one lot that may be rebuilt, the houses around it, their trees, and the windows that look at it.
// The lot (18.3 x 42.2 m, 772 m2) is as large as the median eligible lot of the study (770 m2); setbacks, coverage and heights are
// those of the notebook. Everything else is invented. Metres; x along the street, y away from it (the street is y < 0).
import { windowRays, toWorld, cast, shares } from './rays.js';

export const LOT = { x0: 0, x1: 18.3, y0: 0, y1: 42.2 };
export const STREET = { y0: -17, y1: 0 };
const W = LOT.x1, D = LOT.y1, FRONT = 3.05, SIDE = 1.22, CLEAR = 2;
// SB 79 (Tier 1): height limit in feet and floors at full capacity; floors at half capacity, 3.3 m each
export const BANDS = {
  '200 ft': { ft: 95, full: 9, half: 5, label: 'Within 200 ft' },
  'quarter mile': { ft: 75, full: 7, half: 4, label: 'Quarter mile' },
  'half mile': { ft: 65, full: 6, half: 3, label: 'Half mile' },
};
export const SCEN = ['today', 'full_removed', 'full_kept', 'half_removed', 'half_kept'];

// half of the lot covered, at the front, after a 10 ft front and 4 ft side setbacks
const depth = 0.5 * W * D / (W - 2 * SIDE);
export const FOOTPRINT = { x0: SIDE, x1: W - SIDE, y0: FRONT, y1: FRONT + depth };
export function building(scen, band) {
  if (scen === 'today') return null;
  const b = BANDS[band], cap = scen.split('_')[0], floors = b[cap];
  return { ...FOOTPRINT, z0: 0, z1: cap === 'full' ? b.ft * 0.3048 : floors * 3.3, floors };
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const box = (x0, x1, y0, y1, h, extra = {}) => ({ x0, x1, y0, y1, z0: 0, z1: h, ...extra });
// a crown: centre, radius, top and base height -> ellipsoid
const tree = (x, y, r, top, base, extra = {}) => ({ x, y, r, z: (top + base) / 2, h: (top - base) / 2, top, base, ...extra });

// no tall tree between the camera and the lot (seen from the east and from the street)
const hides = t => (t.x > W && t.x < 66 && t.y > -30 && t.y < 64 && t.top > 1 + (t.y > 34 ? 0.16 : 0.34) * (t.x - 9))
  || (t.y < 0 && t.y > -52 && t.x > -20 && t.x < 32 && t.top > 1 + 0.36 * (8 - t.y))
  || (t.x > 52 && t.y > -45 && t.y < 75) || (t.y < -44 && t.x > -40 && t.x < 45)
  || (t.x > 8 && t.x < 21 && ((t.y > D && t.y < D + 15) || (t.y < STREET.y0 && t.y > STREET.y0 - 12)));

function makeBlock() {
  const rnd = mulberry(79), houses = [], trees = [], lawns = [];
  // the site today: a one-storey house and its trees
  const oldHouse = box(3.2, 14.6, 8, 21.5, 4.3, { site: true });
  const siteTrees = [tree(4.9, 36.2, 4.6, 12.5, 3.0), tree(13.4, 34.6, 4.0, 10.5, 2.6), tree(9.4, 40.2, 2.3, 7.0, 2.0),
    tree(1.9, 24.6, 3.7, 10.5, 2.6), tree(15.4, 3.6, 3.4, 9.0, 2.8), tree(15.9, 25.4, 3.2, 8.5, 2.6), tree(8.8, 26.4, 3.3, 8.8, 2.6)];
  for (const t of siteTrees) {
    const f = FOOTPRINT, dx = Math.max(f.x0 - t.x, 0, t.x - f.x1), dy = Math.max(f.y0 - t.y, 0, t.y - f.y1);
    t.site = true; t.fits = Math.hypot(dx, dy) >= CLEAR + 0.35 * t.r;       // clear of the new walls, but for a bit of the crown
  }
  // the three houses whose windows look at the lot
  const next = box(-14.9, -2.6, 8, 21, 6.6, { watch: 'next' });
  const behind = box(2.6, 15.6, D + 9, D + 21, 6.6, { watch: 'behind' });
  const across = box(3.4, 15.4, STREET.y0 - 19, STREET.y0 - 7, 6.6, { watch: 'across' });
  // rows of lots: on this side of the street, behind it, and across it
  const rows = [{ y0: 0, y1: D, face: 1 }, { y0: D, y1: 2 * D, face: -1 }, { y0: STREET.y0 - D, y1: STREET.y0, face: -1 },
    { y0: 2 * D + 17, y1: 3 * D + 17, face: 1 }, { y0: STREET.y0 - 2 * D, y1: STREET.y0 - D, face: 1 }];
  rows.forEach((row, ri) => {
    for (let i = -7; i <= 7; i++) {
      const x0 = i * W, site = ri === 0 && i === 0;
      const watch = ri === 0 && i === -1 ? next : ri === 1 && i === 0 ? behind : ri === 2 && i === 0 ? across : null;
      let h = watch;
      if (!site && !watch) {
        const w = 10.5 + rnd() * 3.5, d = 11 + rnd() * 5, two = rnd() < 0.42, gap = 1.6 + rnd() * (W - w - 3.2), back = 7 + rnd() * 2.5;
        const y0 = row.face > 0 ? row.y0 + back : row.y1 - back - d;
        h = box(x0 + gap, x0 + gap + w, y0, y0 + d, two ? 6.6 : 4.3);
      }
      if (h) houses.push(h);
      // yards: lawn in front of and behind the house, with a driveway
      const drive = x0 + W - 4.2;
      lawns.push({ x0: x0 + 0.6, x1: drive - 0.4, y0: row.y0 + 1.2, y1: row.y1 - 0.6 });
      if (site) continue;
      const k = 3 + Math.floor(rnd() * 3);
      for (let j = 0; j < k; j++) {
        const r = 2.6 + rnd() * 3.0, top = 5 + r * 1.9 + rnd() * 3, tx = x0 + r * 0.7 + rnd() * (W - 1.4 * r);
        const rear = rnd() < 0.72, ry = row.face > 0 ? (rear ? row.y1 - 2 - rnd() * 13 : row.y0 + 2.5 + rnd() * 3) : (rear ? row.y0 + 2 + rnd() * 13 : row.y1 - 2.5 - rnd() * 3);
        const t = tree(tx, ry, r, top, Math.max(2, 0.3 * top));
        const near = houses.some(q => t.x > q.x0 - 0.45 * r && t.x < q.x1 + 0.45 * r && t.y > q.y0 - 0.45 * r && t.y < q.y1 + 0.45 * r);
        const inWay = Math.hypot(t.x - W / 2, t.y - (D + 3)) < 5 || (watch && Math.abs(t.x - W / 2) < 5);       // keep the three views open
        if (!near && !inWay && !hides(t)) trees.push(t);
      }
    }
  });
  for (let i = -8; i <= 8; i++) {                                 // street trees, both kerbs; they stay
    const x = i * 13.5 + 5.2;
    const a = rnd(), b = rnd(), c = rnd(), d = rnd(), front = Math.abs(x - W / 2), far = Math.abs(x + 5 - W / 2);
    if (a < 0.8 && front > 16) trees.push(tree(x, -2.0, 2.7 + b * 0.8, 8 + b * 1.6, 3.0, { street: true }));
    if (c < 0.8 && far > 12) trees.push(tree(x + 5, STREET.y0 + 2.0, 2.6 + d * 0.8, 7.6 + d * 1.6, 2.8, { street: true }));
  }
  return { houses, oldHouse, trees, siteTrees, lawns };
}
export const BLOCK = makeBlock();

// ground that is lawn: inside a yard and not under a crown (the notebook counts the ground under a crown as bare)
const allTrees = [...BLOCK.trees, ...BLOCK.siteTrees];
export function isLawn(x, y) {
  if (!BLOCK.lawns.some(l => x > l.x0 && x < l.x1 && y > l.y0 && y < l.y1)) return false;
  return !allTrees.some(t => (x - t.x) ** 2 + (y - t.y) ** 2 < t.r * t.r);
}

export const WINDOWS = {
  next: { label: 'Next door', x: BLOCK.houses.find(h => h.watch === 'next').x1 + 0.5, y: 18.4, az: 90 },
  behind: { label: 'Behind', x: 9.2, y: D + 9 - 0.5, az: 180 },
  across: { label: 'Across', x: 9.4, y: STREET.y0 - 7 + 0.5, az: 0 },
};
export const eye = (win, floor) => [WINDOWS[win].x, WINDOWS[win].y, 1.5 + 3 * (floor - 1)];

export const RAYS = windowRays(2000, -60);
const cache = new Map();
/** Rays of a window over everything but the lot itself; done once per window and floor. */
export function setting(win, floor) {
  const key = win + floor;
  if (!cache.has(key)) {
    const o = eye(win, floor), dirs = toWorld(RAYS, WINDOWS[win].az), own = BLOCK.houses.find(h => h.watch === win);
    cache.set(key, { origin: o, dirs, rest: cast(o, dirs, BLOCK.houses.filter(h => h !== own), BLOCK.trees, isLawn) });
  }
  return cache.get(key);
}

/** What stands on the lot in a scenario. grow (0 to 1) is used while the picture changes. */
export function onLot(scen, band) {
  const b = building(scen, band);
  return { boxes: b ? [b] : [BLOCK.oldHouse], crowns: scen === 'today' ? BLOCK.siteTrees : scen.endsWith('kept') ? BLOCK.siteTrees.filter(t => t.fits) : [] };
}
export function look(win, floor, boxes, crowns) {
  const s = setting(win, floor);
  return { ...s, ...cast(s.origin, s.dirs, boxes, crowns, isLawn, s.rest) };
}
export function result(win, floor, scen, band) {
  const { boxes, crowns } = onLot(scen, band);
  return shares(look(win, floor, boxes, crowns).cls);
}
