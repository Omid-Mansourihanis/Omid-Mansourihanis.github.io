"""Turns the web layers of the notebook (web/*.json, web/*.png and tables/*.csv inside its zip) into the files of this page.
usage: python build_data.py <folder with the unpacked zip> <data folder of the page>
Needs numpy, scipy, shapely, pyproj, rasterio, pandas and pillow. Omid Mansourihanis, 2026. MIT licence."""
import base64
import gzip, json, math, os, sys
import numpy as np, pandas as pd, shapely
from PIL import Image
from pyproj import Transformer
from rasterio import features
from rasterio.transform import from_origin
from scipy import ndimage
from shapely.geometry import Polygon, shape

SRC, OUT = sys.argv[1], sys.argv[2]
FT, SQFT = 0.3048, 0.3048 ** 2
T = Transformer.from_crs('EPSG:4326', 'EPSG:32610', always_xy=True)
# city list of 14 December 2026; assumed: the list gives no number of floors. Order: the page's own
INFO = [
    dict(id='charlotte', name='Charlotte Dr', full='Charlotte Dr (5601 Great Oaks)', permit='PD26-007', sqft=444436, floors=3, assumed=True, mw='',
         note='The lot is the campus block with the one building that is to be replaced. The number of floors is assumed.'),
    dict(id='embedded', name='Embedded Way', full='865 Embedded Way', permit='SP26-020', sqft=152676, floors=2, mw='18 MW'),
    dict(id='disk', name='Disk Dr', full='5087 Disk Dr, Alviso', permit='H26-005', sqft=482790, floors=2, assumed=True, mw='250 MW',
         note='A research facility. Up to three buildings are planned, here they are one block. The number of floors is assumed.'),
    dict(id='silver', name='Silver Creek Valley Rd', full='5977 Silver Creek Valley Rd', permit='SP26-016', sqft=516000, floors=3, mw='99 MW'),
    dict(id='orchard', name='Orchard Pkwy', full='2549 Orchard Pkwy', permit='CP23-008', sqft=630000, floors=4, mw='97.8 MW', note='Two buildings are planned, here they are one block.'),
    dict(id='charcot', name='Charcot Ave', full='326 Charcot Ave', permit='SP26-026', sqft=514000, floors=3, mw='99 MW'),
    dict(id='trimble', name='Trimble Rd', full='350 to 370 W Trimble Rd', permit='CP23-013, PD25-012', sqft=414204, floors=3, assumed=True, mw='',
         note='Two buildings are planned, here they are one block. The number of floors is assumed.'),
    dict(id='alviso', name='Alviso-Milpitas Rd', full='1657 Alviso-Milpitas Rd', permit='CP23-016', sqft=397205, floors=1, mw='99 MW', note='Approved before the new rules and being built. Two buildings are planned, here they are one block.')]
os.makedirs(OUT, exist_ok=True)
index = []
for m in INFO:
    f = f'{SRC}/web/{m["id"]}.json'
    if not os.path.exists(f):
        print('not in the zip, left out:', m['full'])
        continue
    j = json.load(open(f))
    S = j['surface']
    im = np.asarray(Image.open(f'{SRC}/web/{m["id"]}.png').convert('RGB'))
    up, low, kind = im[..., 0].copy(), im[..., 1].copy(), (im[..., 2] // 32).astype(np.uint8)
    H, W = up.shape
    x0, y1, res = S['x0'], S['y1'], S['res']
    utm = lambda ring: np.column_stack(T.transform(*np.asarray(ring, float).T[:2]))
    lot = utm(j['lot'])
    cx, cy = (round(float(v)) for v in Polygon(lot).centroid.coords[0])
    loc = lambda p: np.round((np.asarray(p) - (cx, cy)) * 10).astype(int)[:-1].ravel().tolist()       # decimetres, no closing point
    tf = from_origin(x0, y1, res, res)

    def rect(ring):
        r = np.asarray(Polygon(utm(ring)).minimum_rotated_rectangle.exterior.coords)[:4]
        a, b = r[1] - r[0], r[2] - r[1]
        if np.hypot(*a) < np.hypot(*b):
            a, b = b, a
        c = r.mean(0) - (cx, cy)
        return [round(float(v), 2) for v in (*c, np.hypot(*a), np.hypot(*b), math.atan2(a[1], a[0]))]
    homes = [h for h in j['homes'] if h['ft'] > 0]                                    # what stands on the lot goes
    ci = [j['cases'].index(c) for c in ('plain block', 'grown row', 'half the height', 'far side')]
    rings = [utm(h['p']) for h in homes]
    hid = features.rasterize([(Polygon(r), i + 1) for i, r in enumerate(rings)], out_shape=(H, W), transform=tf, dtype='int32')
    grown = ndimage.binary_dilation(hid > 0, iterations=1)
    lotm = features.rasterize([(Polygon(lot), 1)], out_shape=(H, W), transform=tf, dtype='uint8') > 0
    # other buildings, from the surface: raised roof cells that are no home
    b = (kind == 3) & ~grown
    b = ndimage.binary_opening(b, iterations=1)
    lab, n = ndimage.label(b)
    size = ndimage.sum(b, lab, range(1, n + 1)) if n else []
    med = ndimage.median(up, lab, range(1, n + 1)) if n else []
    others = []
    for g, v in features.shapes(lab.astype('int32'), mask=b, transform=tf):
        k = int(v) - 1
        if size[k] < 25 or med[k] < 5:
            continue
        p = shape(g).simplify(2.2)
        if p.is_empty or p.geom_type != 'Polygon':
            continue
        o = np.asarray(p.exterior.coords)
        if len(o) > 3:
            others.append([int(round(med[k] * 5)), int(lotm[lab == k + 1].mean() > 0.5), loc(o)])
    # trees: tops of the crown surface, each with the crown cells nearest to it
    crown = (kind == 2) & (up >= 5)
    sm = ndimage.gaussian_filter(np.where(crown, up, 0).astype(float), 0.8)
    top = crown & (sm == ndimage.maximum_filter(sm, size=5)) & (sm > 2)
    tl, nt = ndimage.label(top)
    rc = np.array(ndimage.center_of_mass(top, tl, range(1, nt + 1))) if nt else np.zeros((0, 2))
    ri = np.round(rc).astype(int)
    seed = np.zeros((H, W), 'int32')
    seed[ri[:, 0], ri[:, 1]] = np.arange(1, nt + 1)
    d, ix = ndimage.distance_transform_edt(seed == 0, return_indices=True)
    own = np.where(crown & (d < 5), seed[ix[0], ix[1]], 0)
    cells = np.bincount(own.ravel(), minlength=nt + 1)[1:]
    peak = ndimage.maximum(up, own, range(1, nt + 1)) if nt else []
    base = ndimage.median(low, own, range(1, nt + 1)) if nt else []
    trees = []
    for k in range(nt):
        if cells[k] < 1:
            continue
        x, y = x0 + (rc[k, 1] + .5) * res - cx, y1 - (rc[k, 0] + .5) * res - cy
        trees += [int(round(x * 2)), int(round(y * 2)), int(peak[k]), int(base[k]), int(round(10 * min(max(math.sqrt(cells[k] * res * res / math.pi), 1.2), 6.5))), int(lotm[ri[k, 0], ri[k, 1]])]
    out = {**{k: v for k, v in m.items() if k != 'id'}, 'id': m['id'], 'lot': loc(lot), 'block': rect(j['block']), 'far': rect(j['block_far']), 'height': round(m['floors'] * 27 * FT, 2),
           'grid': [x0 - cx, y1 - cy, res, W, H], 'ground': [j['ground']['step_m'], j['ground']['w'], j['ground']['h'], j['ground']['dm']],
           'homes': [[loc(r), int(round(h['h'] * 10)), h['f'], h['ft'], h['n'], int(Polygon(r).area <= 250 and h['f'] <= 3), [h['s'][i] for i in ci], h['q'][ci[0]]] for h, r in zip(homes, rings)],
           'others': others, 'trees': trees}
    json.dump(out, open(f'{OUT}/{m["id"]}.json', 'w'), separators=(',', ':'))
    raw = gzip.compress(np.concatenate([up.ravel(), low.ravel(), kind.ravel()]).tobytes(), 9, mtime=0)
    json.dump({'gzip': base64.b64encode(raw).decode()}, open(f'{OUT}/{m["id"]}-surface.json', 'w'))
    see = sum(h['n'] * h['s'][ci[0]] for h in homes)
    inn = sum(h['n'] * h['s'][ci[0]] for h in homes if h['ft'] <= 1500)
    old = sum(h['n'] * h['s'][ci[0]] for h in homes if h['ft'] <= 1000)
    index.append({**m, 'people': round(sum(h['n'] for h in homes)), 'see': round(see, 1), 'letter': round(inn, 1), 'between': round(inn - old, 1)})
    print(f'{m["full"]}: {len(homes)} homes, {len(others)} other buildings, {len(trees) // 6} trees, {os.path.getsize(f"{OUT}/{m["id"]}.json") / 1e3:.0f} KB + {len(raw) / 1e3:.0f} KB; see {see:.0f}, in the letter {inn:.0f}')

# the numbers behind the charts, over the projects of this page only
ids = [m['id'] for m in index]
W_ = pd.read_csv(f'{SRC}/tables/who_sees_it.csv')
who = W_[W_.id.isin(ids)]; who.to_csv(f'{OUT}/who_sees_it.csv', index=False)
BANDS = ['inside 1,000 ft', '1,000 to 1,500 ft', 'beyond 1,500 ft']
cases = {c: [round(float(v), 1) for v in g[BANDS].sum()] for c, g in who.groupby('case', sort=False)}
ring = np.zeros((33, 2))                                  # people and people who would see it, by 100 ft
for i in ids:
    for h in json.load(open(f'{OUT}/{i}.json'))['homes']:
        ring[min(math.ceil(h[3] / 100) - 1, 32)] += (h[4], h[4] * h[6][0])
name = dict(zip(W_.project, W_.id))
rank = pd.read_csv(f'{SRC}/tables/lots_compared.csv')
rank = [[name[r[1]], round(float(r[2]), 1), round(float(r[3]), 3)] for r in rank.itertuples() if name.get(r[1]) in ids]
lots = [v[3] for v in json.load(open(f'{SRC}/web/industrial_lots.json'))]
chk = pd.read_csv(f'{SRC}/tables/checks.csv')
share = lambda v: round(v[2] / max(sum(v), 1e-9), 3)
if set(W_.id) <= set(ids):
    checks = [[r[1], round(float(r[2])), round(float(r[3]), 3)] for r in chk.itertuples()]
else:                                                     # a zip with more projects than the page: what can be added up again
    checks = [[c, round(sum(cases[c])), share(cases[c])] for c in ('plain block', '25% lower', '25% taller', 'trees see-through')]
json.dump({'projects': index, 'cases': cases, 'by100ft': ring.round(1).tolist(), 'rank': rank, 'lots': lots, 'checks': checks},
          open(f'{OUT}/summary.json', 'w'), separators=(',', ':'))
v = cases['plain block']
print(f'{sum(v):.0f} people see a block; {v[0] / sum(v):.0%} inside 1,000 ft, {(v[0] + v[1]) / sum(v):.0%} inside 1,500 ft; {len(lots)} industrial lots')
