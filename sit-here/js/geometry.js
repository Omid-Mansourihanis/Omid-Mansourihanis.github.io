// Geometry on the outlines around one seat. The seat is at (0, 0), x east, y north, in metres.

const EYE_HEIGHT = 1.2;     // eye of a seated person, metres above the ground

function insideRings(rings, x, y) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i + 1] > y !== r[j + 1] > y &&
          x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
    }
  }
  return inside;
}

// distances at which a line from the seat in direction (dx, dy) crosses the walls
function wallDistances(rings, dx, dy) {
  const distances = [];
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], ay = r[j + 1], bx = r[i], by = r[i + 1];
      const sideA = dx * ay - dy * ax, sideB = dx * by - dy * bx;
      if (sideA > 0 === sideB > 0) continue;
      const f = sideA / (sideA - sideB);
      const d = (ax + f * (bx - ax)) * dx + (ay + f * (by - ay)) * dy;
      if (d > 0.05 && d < 84) distances.push(d);
    }
  }
  return distances.sort(function (a, b) { return a - b; });
}

// height of the tree crown at a point, 0 if there is none
function crownHeight(street, x, y) {
  const col = Math.floor((x + 40.5 - street.offsetX) / 2);
  const row = Math.floor((40.5 + street.offsetY - y) / 2);
  if (col < 0 || row < 0 || col > 39 || row > 39) return 0;
  return street.crown[row * 40 + col];
}

// leaves start at 35% of the height and at least 2.4 m above the ground
function crownBase(height) {
  return Math.min(Math.max(2.4, 0.35 * height), height - 0.5);
}

// The first thing between the eye and one direction of the sky.
// azimuth: from true north. Returns {code, distance, isNear}; code 0 means open sky.
function firstObstacle(street, seat, azimuth, elevation) {
  const gridAz = toRad(azimuth - seat.conv);
  const dx = Math.sin(gridAz), dy = Math.cos(gridAz);
  const slope = Math.tan(toRad(elevation));
  let distance = Infinity, code = SUN;

  for (const solid of street.solids) {
    const d = wallDistances(solid.rings, dx, dy);
    if (!d.length) continue;
    if (solid.isDeck) {
      // elevated tracks: a slab about 2.5 m thick with open space below
      const bottom = Math.max(solid.height - 2.5, 3.5);
      const ends = insideRings(solid.rings, 0, 0) ? [0].concat(d) : d;
      for (let i = 0; i + 1 < ends.length; i += 2) {
        const from = Math.max(ends[i], (bottom - EYE_HEIGHT) / slope);
        const to = Math.min(ends[i + 1], (solid.height - EYE_HEIGHT) / slope);
        if (from <= to && from < distance) { distance = from; code = TRACKS; }
      }
    } else if (EYE_HEIGHT + slope * d[0] <= solid.height && d[0] < distance) {
      distance = d[0];
      code = BUILDING;
    }
  }

  // buildings further than 41 m: only their skyline is stored, for each degree
  const deg = ((Math.round(azimuth) % 360) + 360) % 360;
  if (code === SUN) {
    const top = street.skyline[deg] / 2;
    if (top > 0 && elevation <= top) { code = BUILDING; distance = street.skyline[360 + deg] * 2; }
  }
  if (code !== SUN) return { code: code, distance: distance, isNear: distance < 41 };

  // trees, in steps of half a metre along the line
  for (let r = 0.5; r < 57; r += 0.5) {
    const h = crownHeight(street, dx * r, dy * r);
    const z = EYE_HEIGHT + slope * r;
    if (h && z <= h && z >= crownBase(h)) return { code: TREE, distance: r, isNear: true };
  }
  const treeTop = street.skyline[720 + deg] / 2;
  if (treeTop > 0 && elevation <= treeTop) {
    return { code: TREE, distance: street.skyline[1080 + deg] * 2, isNear: false };
  }
  return { code: SUN, distance: 0, isNear: false };
}
