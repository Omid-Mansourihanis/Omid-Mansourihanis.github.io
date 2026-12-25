"""Packs the result files of the notebook into the small files that the page reads.

    python pack_for_page.py <web folder of the results zip> <BASEMAP_Buildings.geojson> <output folder>

The second file is the building layer of the City of Cambridge (github.com/cambridgegis/cambridgegis_data, Basemap/Buildings);
only the heights are taken from it. Needs numpy, shapely and pyproj. All lengths are metres in the Massachusetts state plane
(EPSG:26986), counted from (X0, Y0) and stored in steps of 0.1 m.
"""
import collections, glob, json, math, os, shutil, struct, sys

import numpy as np
import shapely
from pyproj import Transformer

WEB, CITY, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2], sys.argv[3].rstrip('/')
X0, Y0, KM = 220000.0, 880000.0, 1000.0
RECORD = '<iiHHHBBhhhh25sIIBBH'                                # one meeting, 61 bytes, see js/core.js
to_m = Transformer.from_crs(4326, 26986, always_xy=True).transform
metres = lambda lonlat: np.column_stack(to_m(*np.array(lonlat).T))
q = lambda v: int(round(v * 10))

a = json.load(open(WEB + 'approaches.json'))
R, names = a['rows'], a['streets']
shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT + '/km')

# ---- meetings of the free approaches: corners.bin ----
M = sorted((m for f in sorted(glob.glob(WEB + 'corners/*.json')) for m in json.load(open(f)) if m[4]), key=lambda m: (m[0], m[1]))
used = sorted({n for m in M for n in (R[m[0]][3], m[2])})
appr = sorted({m[0] for m in M})
name_no, appr_no = {n: i for i, n in enumerate(used)}, {n: i for i, n in enumerate(appr)}
rec, pts, off = bytearray(), bytearray(), 0
for m in M:
    r, A, C = R[m[0]], metres(m[8]), metres(m[9])
    o = A[0]
    flags = m[1] | (m[5] << 1) | (m[6] << 2) | (m[3] << 3) | (r[5] << 5)
    rec += struct.pack(RECORD, q(o[0] - X0), q(o[1] - Y0), appr_no[m[0]], name_no[r[3]], name_no[m[2]], flags, min(r[8], 255),
                       *[int(round(z * 10000)) for z in m[7]], bytes(m[10]), m[11], off, len(A), len(C), 0)
    for x, y in np.vstack([A, C]):
        pts += struct.pack('<hh', q(x - o[0]), q(y - o[1]))
        off += 1
open(OUT + '/corners.bin', 'wb').write(struct.pack('<IIII', len(M), len(appr), struct.calcsize(RECORD), off) + rec + pts)
print(len(M), 'meetings,', len(appr), 'approaches,', off, 'points')

# ---- buildings and streets of the map tiles ----
B, S = {}, {}
for f in glob.glob(WEB + 'tiles/*_*.json'):
    d = json.load(open(f))
    for i, c in d['b']:
        B['w', i] = [c]
    for i, rr in d['m']:
        B['r', i] = rr
    for w in d['r']:
        S[w[0]] = w
rings = [r for v in B.values() for r in v]
owner = [k for k, v in enumerate(B.values()) for _ in v]
flat = metres([p for r in rings for p in r])
RX = np.split(flat, np.cumsum([len(r) for r in rings])[:-1])

# ---- heights: from the city's map in Cambridge, elsewhere a plausible one from the area. They are only for the picture ----
poly = [shapely.Polygon(r) if len(r) > 3 else shapely.Polygon() for r in RX]
area = np.abs([p.area for p in poly])
u = np.random.default_rng(3).random(len(RX))
h = np.where(area < 60, 3.2, np.where(area < 260, 8.5 + 2.5 * u, np.where(area < 900, 9.5 + 5 * u, np.where(area < 2500, 11 + 9 * u, 13 + 16 * u))))
city = [f for f in json.load(open(CITY))['features'] if f['geometry'] and f['properties'].get('TYPE') == 'BLDG' and isinstance(f['properties'].get('TOP_GL'), (int, float))]
shapes = shapely.transform([shapely.geometry.shape(f['geometry']) for f in city], lambda c: np.column_stack(to_m(c[:, 0], c[:, 1])))
middle = shapely.points([p.representative_point().coords[0] if not p.is_empty and p.is_valid else r.mean(0) for p, r in zip(poly, RX)])
for i, j in shapely.STRtree(shapes).query(middle, predicate='within').T:
    h[i] = max(2.8, city[j]['properties']['TOP_GL'] * 0.3048)                     # feet above the ground

# ---- courtyards: outlines inside another outline of the same building ----
hole, groups = np.zeros(len(RX), bool), collections.defaultdict(list)
for i, k in enumerate(owner):
    groups[k].append(i)
for g in groups.values():
    if len(g) > 1:
        solid = {i: shapely.make_valid(poly[i]) for i in g}
        for i in g:
            hole[i] = not solid[i].is_empty and any(j != i and area[j] > area[i] and solid[j].contains(solid[i].representative_point()) for j in g)

# ---- one file for each square kilometre ----
CLASS = {'motorway': 0, 'trunk': 1, 'primary': 1, 'secondary': 2, 'tertiary': 3, 'unclassified': 4, 'residential': 4, 'living_street': 5}
kind = lambda t: CLASS.get(t.get('highway', '').replace('_link', ''), 4)
cell = lambda x, y: (int((x - X0) // KM), int((y - Y0) // KM))
cells = collections.defaultdict(lambda: [[], []])
for i, r in enumerate(RX):
    c = r[:-1] if np.allclose(r[0], r[-1]) else r
    if len(c) >= 3 and area[i] >= 4:
        cells[cell(*((c.min(0) + c.max(0)) / 2))][0].append((c, h[i], i, area[i], hole[i]))
for w in S.values():
    t = w[3]
    if t.get('tunnel', 'no') != 'no':
        continue
    c, one = metres(w[2]), int(t.get('oneway') in ('yes', 'true', '1', '-1') or t.get('junction') in ('roundabout', 'circular'))
    for k in {cell(x, y) for x, y in c}:
        cells[k][1].append((c, kind(t), one))
near = set()
for m in M:
    P = np.vstack([metres(m[8]), metres(m[9])])
    (i0, j0), (i1, j1) = cell(*(P.min(0) - 90)), cell(*(P.max(0) + 90))
    near |= {(i, j) for i in range(i0, i1 + 1) for j in range(j0, j1 + 1)}
kept, total = [], 0
for k in sorted(near):
    if k not in cells:
        continue
    bl, rd = cells[k]
    ox, oy = X0 + k[0] * KM, Y0 + k[1] * KM
    b = bytearray(struct.pack('<HH', len(bl), len(rd)))
    for c, hh, i, ar, ho in sorted(bl, key=lambda z: z[4]):
        style = 9 if ho else 0 if ar < 60 else 1 + int(u[i] * 3) if ar < 260 else 4 + int(u[i] * 2) if ar < 900 else 6 + int(u[i] * 2)
        b += struct.pack('<BBH', min(255, int(round(hh * 2))), style, len(c))
        for x, y in c:
            b += struct.pack('<hh', q(x - ox), q(y - oy))
    for c, cl, one in rd:
        b += struct.pack('<BBH', cl, one, len(c))
        for x, y in c:
            b += struct.pack('<hh', max(-32768, min(32767, q(x - ox))), max(-32768, min(32767, q(y - oy))))
    open(f'{OUT}/km/{k[0]}_{k[1]}.bin', 'wb').write(b)
    total += len(b)
    kept.append(f'{k[0]}_{k[1]}')
print(len(kept), 'cells,', round(total / 2**20, 1), 'MB')

# ---- main streets, thinned, for the map of the whole area (steps of 1 m): roads.bin ----
bx, by = to_m(np.array([R[k][0] for k in appr]), np.array([R[k][1] for k in appr]))
lo, hi, rb, nr = (bx.min() - 900, by.min() - 900), (bx.max() + 900, by.max() + 900), bytearray(), 0
for w in S.values():
    if kind(w[3]) > 3 or w[3].get('tunnel', 'no') != 'no' or len(w[2]) < 2:
        continue
    g = shapely.simplify(shapely.LineString(metres(w[2])), 7)
    if g.length < 12 or g.bounds[0] < lo[0] or g.bounds[2] > hi[0] or g.bounds[1] < lo[1] or g.bounds[3] > hi[1]:
        continue
    g = np.asarray(g.coords)
    rb += struct.pack('<BB', kind(w[3]), len(g))
    nr += 1
    for x, y in g:
        rb += struct.pack('<HH', int(round(x - X0)), int(round(y - Y0)))
open(OUT + '/roads.bin', 'wb').write(struct.pack('<I', nr) + rb)

json.dump({'osmDate': json.load(open(WEB + 'stats.json'))['osm_date'], 'x0': X0, 'y0': Y0, 'driver': a['driver_mph'], 'cross': a['cross_mph'], 'step': .05,
           'eye': a['eye_back_m'], 'lane': a['lane_offset_m'], 'towns': a['towns'], 'streets': [names[n] for n in used], 'km': kept},
          open(OUT + '/city.json', 'w'), separators=(',', ':'), ensure_ascii=False)
