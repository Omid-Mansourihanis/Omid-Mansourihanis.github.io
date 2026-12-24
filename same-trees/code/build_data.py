"""Turns the results of BOG_01_same_trees.ipynb into the small files behind the page.

python build_data.py <folder 01_same_trees> <folder data of the page>

layers.png   red: what a tree on pavement is worth, depression ever diagnosed; green: the same, at risk in screening;
             blue: adults per hectare where people live. 20 m pixels, 0 = nothing there.
green.webp   NDVI, 20 m pixels.
trees.bin    where every tree stands in each plan, in meters east and south of the corner of the grid (16 bit). Tree i is the
             same tree in all plans: each planted tree is paired with a corner so that the trees travel as little as possible.
page.json    the numbers of the notebook's tables, the scale of the pictures, the outlines of the localities.
"""
import json
import sys
import time

import numpy as np
import pandas as pd
from matplotlib.path import Path
from PIL import Image
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist

SRC, OUT = sys.argv[1].rstrip('/'), sys.argv[2].rstrip('/')
tab = lambda name: pd.read_csv(f'{SRC}/tables/{name}.csv')
web = lambda name: json.load(open(f'{SRC}/web/{name}'))
META, SPOTS, FELL = web('meta.json'), web('plans.json'), web('felled_and_planted.json')
X0, Y1, CELL = META['x0'], META['y1'], META['cell']


def utm(lon, lat):
    """UTM zone 18 north (Krueger's series), good to a few centimeters here."""
    a, f = 6378137.0, 1 / 298.257223563
    n = f / (2 - f)
    big = a / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64)
    al = [n / 2 - 2 * n ** 2 / 3 + 5 * n ** 3 / 16, 13 * n ** 2 / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240]
    lo, la = np.radians(np.asarray(lon) + 75.0), np.radians(np.asarray(lat))
    s = 2 * np.sqrt(n) / (1 + n)
    t = np.sinh(np.arctanh(np.sin(la)) - s * np.arctanh(s * np.sin(la)))
    xi, et = np.arctan2(t, np.cos(lo)), np.arctanh(np.sin(lo) / np.sqrt(1 + t * t))
    k = range(3)
    return (500000 + 0.9996 * big * (et + sum(al[j] * np.cos(2 * (j + 1) * xi) * np.sinh(2 * (j + 1) * et) for j in k)),
            0.9996 * big * (xi + sum(al[j] * np.sin(2 * (j + 1) * xi) * np.cosh(2 * (j + 1) * et) for j in k)))


def spot(ll):
    """Meters east and south of the corner of the grid."""
    x, y = utm(*np.array(ll, float).T)
    return np.c_[x - X0, Y1 - y]


# ---------- pictures
gray = {k: np.asarray(Image.open(f"{SRC}/web/{v['file']}"))[..., 0] for k, v in META['layers'].items()}
v_d, v_r = gray['cases_per_1000_trees_diagnosed'], gray['cases_per_1000_trees_at risk']
Image.fromarray(np.dstack([v_d, v_r, gray['adults_per_hectare']])).save(f'{OUT}/layers.png', optimize=True)
Image.fromarray(gray['ndvi']).save(f'{OUT}/green.webp', quality=72, method=6)
top = {k: v['top'] for k, v in META['layers'].items()}
real = {k: np.where(a > 0, (a.astype(float) - 1) / 254 * top[k], 0) for k, a in gray.items()}

# ---------- adults within 300 m, from the two maps of value: each is a sum over the same people with other weights
RR = {'diagnosed': 0.9381, 'at risk': 0.9422}
P = {'diagnosed': np.array([8.64, 10.27, 12.06, 14.32]) / 100, 'at risk': np.array([21.69, 18.87, 13.90, 12.46]) / 100}
yy, xx = np.mgrid[-30:31, -30:31]
n_px = int((xx ** 2 + yy ** 2 <= 30 ** 2).sum())                                 # 10 m pixels within 300 m
per = {m: 1000 * META['green_per_tree_m2'] / 100 / n_px * -10 * np.log(RR[m]) for m in RR}
share = np.linalg.lstsq(np.c_[P['diagnosed'], P['at risk']], np.ones(4), rcond=None)[0]
print('adults from the two maps, by estrato (1 = exact):', (np.c_[P['diagnosed'], P['at risk']] @ share).round(3))
ADULT = [share[0] / per['diagnosed'], share[1] / per['at risk']]
reach = ADULT[0] * real['cases_per_1000_trees_diagnosed'] + ADULT[1] * real['cases_per_1000_trees_at risk']
print(f'adults within 300 m: highest {reach.max():,.0f}; mean over all trees as planted '
      f"{np.mean([reach[int(s / CELL), int(e / CELL)] for e, s in spot(SPOTS['as planted'])]):,.0f}")
# the same count from the picture of adults per hectare, scaled to the right total
from scipy.signal import fftconvolve
a_ = real['adults_per_hectare'] * 0.04
a_ *= tab('people_by_locality').adults.sum() / a_.sum()
yy, xx = np.mgrid[-15:16, -15:16]
disc = fftconvolve(a_, (xx ** 2 + yy ** 2 <= 15 ** 2).astype(float), mode='same')
on = reach > 200
print(f'against the picture of adults: correlation {np.corrcoef(disc[on], reach[on])[0, 1]:.3f}, ratio {disc[on].sum() / reach[on].sum():.3f}')

# ---------- localities
LOC = web('localities.geojson')['features']
names = [f['properties']['name'] for f in LOC]
rings = []
for f in LOC:
    g = f['geometry']
    polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    rings.append([[spot(r).round().astype(int) for r in p] for p in polys])


def inside(q):
    out = np.full(len(q), -1)
    for n, polys in enumerate(rings):
        for p in polys:
            hit = Path(p[0]).contains_points(q)
            for hole in p[1:]:
                hit &= ~Path(hole).contains_points(q)
            out[hit] = n
    return out


r_, c_ = np.nonzero(gray['adults_per_hectare'])
at = inside(np.c_[c_ * CELL + 10, r_ * CELL + 10])
w_ = real['adults_per_hectare'][r_, c_]
label = [[float(np.average(c_[at == n] * CELL + 10, weights=w_[at == n])), float(np.average(r_[at == n] * CELL + 10, weights=w_[at == n]))]
         for n in range(len(names))]
def edge(v, q):
    k = np.argsort(v)
    return int(np.interp(q, np.cumsum(w_[k]) / w_.sum(), v[k]) * CELL)


box = [edge(c_, 5e-4) - 300, edge(r_, 5e-4) - 300, edge(c_, 1 - 1e-3) + 300, edge(r_, 1 - 5e-4) + 300]
print('where people live (m):', box, 'of', [real['ndvi'].shape[1] * CELL, real['ndvi'].shape[0] * CELL])

# ---------- the same tree in every plan
rng = np.random.default_rng(1)


def curve(p):
    """The order along a Hilbert curve."""
    q = ((p - p.min(0)) / (p.max(0) - p.min(0)).max() * 1023).astype(int)
    x, y, d, s = q[:, 0].copy(), q[:, 1].copy(), np.zeros(len(p), int), 512
    while s:
        rx, ry = ((x & s) > 0).astype(int), ((y & s) > 0).astype(int)
        d += s * s * ((3 * rx) ^ ry)
        flip = (ry == 0) & (rx == 1)
        x[flip], y[flip] = 1023 - x[flip], 1023 - y[flip]
        turn = ry == 0
        x[turn], y[turn] = y[turn], x[turn].copy()
        s //= 2
    return np.argsort(d, kind='stable')


def quick(a, b, rounds=6000):
    """Pairs with short moves: a first guess along the curve, then swaps that make two moves shorter."""
    pair = np.empty(len(a), int)
    pair[curve(a)] = curve(b)
    far = lambda i, j: np.hypot(*(a[i] - b[j]).T)
    for _ in range(rounds):
        s, h = rng.permutation(len(a)), len(a) // 2
        i, j = s[:h], s[h:2 * h]
        k = far(i, pair[i]) + far(j, pair[j]) - far(i, pair[j]) - far(j, pair[i]) > 1e-9
        i, j = i[k], j[k]
        pair[i], pair[j] = pair[j], pair[i].copy()
    return pair


def exact_by_locality(a, b):
    """The shortest total move, with every tree staying in its locality."""
    ca, cb, pair, ra, rb = inside(a), inside(b), np.full(len(a), -1), [], []
    for n in range(-1, len(names)):
        i, j = np.flatnonzero(ca == n), np.flatnonzero(cb == n)
        if len(i) and len(j):
            p, q = linear_sum_assignment(cdist(a[i], b[j]))
            pair[i[p]] = j[q]
            i, j = np.delete(i, p), np.delete(j, q)
        ra, rb = [*ra, *i], [*rb, *j]
    if ra:                                                                       # trees on a border line of two localities
        p, q = linear_sum_assignment(cdist(a[ra], b[rb]))
        pair[np.array(ra)[p]] = np.array(rb)[q]
    print(f'  {len(ra)} trees sit on a border of two localities')
    return pair


ORDER = ['as planted', 'least green first', 'better corners, same localities, diagnosed', 'better corners, same localities, at risk',
         'most cases, diagnosed', 'most cases, at risk']
base = spot(SPOTS['as planted'])
rows, move = [base], {}
for name in ORDER[1:]:
    t0, q = time.time(), spot(SPOTS[name])
    pair = exact_by_locality(base, q) if 'same localities' in name else quick(base, q)
    assert sorted(pair) == list(range(len(base)))
    d = np.hypot(*(base - q[pair]).T)
    move[name] = [round(float(d.mean())), round(float(np.median(d)))]
    rows.append(q[pair])
    print(f'{name}: mean move {d.mean() / 1000:.2f} km, median {np.median(d) / 1000:.2f} km ({time.time() - t0:.0f} s)')
cut = spot(FELL['felled'])
rows.append(cut)
np.concatenate(rows).round().clip(0, 65535).astype('<u2').tofile(f'{OUT}/trees.bin')

# ---------- can the page weigh a tree by itself? the plans again, from its own pictures
land = real['ndvi']
near = sum(np.roll(land, s, (0, 1)) * w for s, w in [((0, 0), 1), ((0, 1), 1), ((0, -1), 1), ((1, 0), 1), ((-1, 0), 1),
                                                    ((1, 1), .6), ((1, -1), .6), ((-1, 1), .6), ((-1, -1), .6)]) / 7.4
CROWN, LEAF = 50.7, 0.68
plans = tab('plans')
for m, v in (('diagnosed', real['cases_per_1000_trees_diagnosed']), ('at risk', real['cases_per_1000_trees_at risk'])):
    for k, name in enumerate(ORDER):
        if (', ' + m) in name or k < 2:
            i, j = (rows[k][:, 1] // CELL).astype(int), (rows[k][:, 0] // CELL).astype(int)
            got = (v[i, j] * CROWN * np.maximum(LEAF - near[i, j], 0) / META['green_per_tree_m2']).sum() / 1000
            true = plans.cases[(plans['map'] == m) & (plans.plan == name.replace(', ' + m, ''))].iloc[0]
            print(f'  {m}, {name}: page {got:,.0f}, notebook {true:,.0f} ({got / true - 1:+.1%})')

# ---------- numbers
clean = lambda d: json.loads(d.to_json(orient='records', double_precision=6))
led, view = tab('felled_and_planted'), tab('view_against_cases')
view = view.assign(step=(view.cases_lost * 200).round()).drop_duplicates(['map', 'step'])
json.dump(dict(
    size=[land.shape[1], land.shape[0], CELL], box=box, tops=[top[k] for k in META['layers']], adult=ADULT,
    crown=CROWN, leaf=LEAF, bare=META['green_per_tree_m2'], trees=len(base), felled=len(cut), order=ORDER, move=move,
    weight=[round(float(w_[at == n].sum())) for n in range(len(names))], names=names, label=[[round(v) for v in q] for q in label], rings=[[[r.ravel().tolist() for r in p] for p in q] for q in rings],
    plans=clean(plans), worlds=clean(tab('worlds_24')), cap=clean(tab('cap_per_square')), width=clean(tab('sidewalk_width')),
    carry=clean(tab('width_under_street_trees')), room=clean(tab('room_by_estrato')), ledger=clean(led),
    view=clean(view[view.cases_lost <= 0.16][['map', 'cases_lost', 'times_seen', 'people']]), seen=clean(tab('view')),
    one=clean(tab('green_per_tree')), change=clean(tab('one_change_at_a_time'))),
    open(f'{OUT}/page.json', 'w'), separators=(',', ':'), ensure_ascii=False)
