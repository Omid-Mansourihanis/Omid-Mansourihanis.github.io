"""One address, many windows: how much of the difference between windows does a coarser measure catch?

Reads the published data of two other folders of this website and writes the data of this page.
Run it from the folder one-address/ :   python code/one_address.py
In Colab, clone the website first, then run the same line in one-address/. It needs numpy, pandas and scipy.

What is measured: the trees, shrubs and other plants above lawn height (or water) that 2,000 lines of sight from a
window position reach first, in percent (column `can` of window-nvp/data/walls.json).
"""
import json, math, sys
from pathlib import Path
import numpy as np, pandas as pd
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parents[1]
WIN, STREET, OUT = HERE.parent / 'window-nvp/data', HERE.parent / 'street-nvp/data', HERE / 'data'
R, RADII, MIN_STREETS, DRAWS, SEED = 500, (250, 500, 1000), 2000, 4000, 20261223   # metres, metres, metres of street in the circle
LON0, LAT0 = -122.16, 37.45
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110990.0
OUT.mkdir(exist_ok=True)
load = lambda p: json.loads(Path(p).read_text())
walls, blds = load(WIN / 'walls.json'), {b['id']: b for b in load(WIN / 'buildings.json')}
tract = pd.read_csv(WIN / 'window_nvp_floors.csv').drop_duplicates('building_id').set_index('building_id').GEOID

# ---- one row per window: position along the wall x floor
pos = pd.DataFrame({k: walls[k] for k in ('b', 'lon', 'lat', 'az', 'w')})
pos['x'], pos['y'] = (pos.lon - LON0) * KX, (pos.lat - LAT0) * KY
def faces(g):
    """Four sides of a building, turned to the main direction of its own walls."""
    a = np.radians(g.az * 4)
    main = math.degrees(math.atan2((np.sin(a) * g.w).sum(), (np.cos(a) * g.w).sum())) / 4
    return pd.Series(np.floor(((g.az - main + 45) % 360) / 90).astype(int) % 4, index=g.index)
pos['side'] = pd.concat([faces(g) for _, g in pos.groupby('b')])
win = pd.DataFrame([(i, k, t, a) for i in range(walls['n']) for k, (t, a) in enumerate(zip(walls['can'][i], walls['nvp'][i]))], columns=['pos', 'floor', 'trees', 'nature'])
win = win.join(pos[['b', 'side']], on='pos')

# ---- greenery of the streets: a point every 10 m along every street
seg = [(f['properties'], (np.array(f['geometry']['coordinates']) - [LON0, LAT0]) * [KX, KY]) for f in load(STREET / 'streets.geojson')['features']]
P, sid = [], []
for j, (p, c) in enumerate(seg):
    d = np.hypot(*np.diff(c, axis=0).T); n = max(1, round(d.sum() / 10)); t = (np.arange(n) + .5) / n * d.sum(); s = np.r_[0, np.cumsum(d)]
    P.append(np.c_[np.interp(t, s, c[:, 0]), np.interp(t, s, c[:, 1])]); sid += [j] * n
P, sid = np.vstack(P), np.array(sid)
E, N = np.array([p['e'] for p, _ in seg])[sid], np.array([p['d'] for p, _ in seg])[sid]
tree = cKDTree(P)
bld = pd.DataFrame({'x': [(b['lon'] - LON0) * KX for b in blds.values()], 'y': [(b['lat'] - LAT0) * KY for b in blds.values()]}, index=list(blds))
for r in RADII:
    ix = tree.query_ball_point(bld[['x', 'y']].values, r)
    bld[f'len{r}'] = [10 * len(i) for i in ix]
    bld[f'street{r}'] = [E[i].mean() if i else np.nan for i in ix]
    bld[f'ndvi{r}'] = [N[i].mean() if i else np.nan for i in ix]
bld['near_m'], i0 = tree.query(bld[['x', 'y']].values)
bld['near_street'], bld['near_seg'] = E[i0], sid[i0]
pano = pd.DataFrame([q for q in load(STREET / 'points.json') if q['src'] == 'main'])
ix = cKDTree(np.c_[(pano.lon - LON0) * KX, (pano.lat - LAT0) * KY]).query_ball_point(bld[['x', 'y']].values, R)
bld['photos'], bld['photo500'] = [len(i) for i in ix], [pano.v.values[i].mean() if i else np.nan for i in ix]
bld['tract'], bld['city'] = tract, [b['city'] for b in blds.values()]
use = bld[bld[f'len{R}'] >= MIN_STREETS].copy()
win = win[win.b.isin(use.index)].copy()

# ---- the share caught. Every building counts the same, and so does every window inside a building
def parts(col, w=win):
    """Per building: mean, variance inside it, and the part of that variance between its sides."""
    g = w.groupby('b')[col]; m, v = g.mean(), g.var(ddof=0)
    s = w.groupby(['b', 'side'])[col].agg(['mean', 'size']).reset_index(); s['m'], s['n'] = s.b.map(m), s.b.map(g.size())
    return pd.DataFrame({'m': m, 'inside': v, 'sides': ((s['mean'] - s.m) ** 2 * s['size'] / s.n).groupby(s.b).sum()})
LINES = [f'street{r}' for r in RADII] + [f'ndvi{r}' for r in RADII] + ['near_street']
def shares(t, lines=LINES):
    between = t.m.var(ddof=0); total = between + t.inside.mean()
    o = {c: np.corrcoef(t[c], t.m)[0, 1] ** 2 * between / total for c in lines}
    o['building'], o['side'] = between / total, (between + t.sides.mean()) / total
    side = between + t.sides.mean()                      # the same question for the mean view of a whole side
    o['circle_of_side'], o['street_of_side'], o['building_of_side'] = (o[k] * total / side for k in (f'street{R}', 'near_street', 'building'))
    return o
T = parts('trees').join(use)
est = shares(T)
rng = np.random.default_rng(SEED)
tr = T.tract.unique(); at = {t: np.flatnonzero(T.tract.values == t) for t in tr}
boot = pd.DataFrame([shares(T.iloc[np.concatenate([at[t] for t in rng.choice(tr, len(tr))])]) for _ in range(DRAWS)])
lo, hi = boot.quantile(.025), boot.quantile(.975)
table = pd.DataFrame({'share': est, 'ci_low': lo, 'ci_high': hi})

# ---- what each measure says about each window, and by how many points it is off
fit = {k: np.polyfit(T[c], T.m, 1) for k, c in (('circle', f'street{R}'), ('street', 'near_street'))}
say = pd.DataFrame({'trees': win.trees, 'circle': np.polyval(fit['circle'], win.b.map(T[f'street{R}'])), 'street': np.polyval(fit['street'], win.b.map(T.near_street)),
                    'building': win.groupby('b').trees.transform('mean'), 'side': win.groupby(['b', 'side']).trees.transform('mean')})
wt = 1 / win.groupby('b').b.transform('size'); wt /= wt.sum()
off = {k: float((wt * (say[k] - say.trees).abs()).sum()) for k in ('circle', 'street', 'building', 'side')}
sd = win.groupby(['b', 'side']).trees.mean().unstack(); gap = sd.max(axis=1) - sd.min(axis=1); rg = win.groupby('b').trees.agg(['min', 'max'])
shuffled = []
for _ in range(20):
    q = win.assign(trees=win.groupby('b').trees.transform(lambda s: rng.permutation(s.values))); shuffled.append(shares(parts('trees', q).join(use), [f'street{R}', 'near_street'])['side'])
ph = T[T.photos >= 3]; tot = ph.m.var(ddof=0) + ph.inside.mean(); c2 = lambda c: float(np.corrcoef(ph[c], ph.m)[0, 1] ** 2 * ph.m.var(ddof=0) / tot)
city = {c: {'buildings': int(len(t)), 'circle': shares(t)[f'street{R}'], 'building': shares(t)['building'], 'side': shares(t)['side']} for c, t in T.groupby('city')}
nat = shares(parts('nature').join(use)); g1 = shares(parts('trees', win[win.floor == 0]).join(use))
res = {'windows': len(win), 'buildings': len(T), 'tracts': len(tr), 'left_out': len(bld) - len(T), 'positions': int(win.pos.nunique()), 'mean': float((wt * win.trees).sum()),
       'shares': {k: [round(float(x), 5) for x in v] for k, v in zip(table.index, table.values)}, 'fit': {k: [float(x) for x in v] for k, v in fit.items()}, 'off': off,
       'side_gap_median': float(gap.median()), 'window_gap_median': float((rg['max'] - rg['min']).median()), 'side_share_if_shuffled': float(np.mean(shuffled)),
       'photos': {'buildings': int(len(ph)), 'photo_circle': c2('photo500'), 'estimate_circle': c2(f'street{R}')}, 'by_city': city,
       'with_lawns': {k: nat[k] for k in (f'street{R}', 'near_street', 'building', 'side')}, 'ground_floor': {k: g1[k] for k in (f'street{R}', 'near_street', 'building', 'side')}}
(OUT / 'results.json').write_text(json.dumps(res))
table.round(4).rename_axis('measure').to_csv(OUT / 'shares.csv')
T.assign(windows=win.groupby('b').size(), trees_mean=T.m, trees_least=rg['min'], trees_most=rg['max'], side_gap=gap)[['city', 'windows', f'street{R}', f'ndvi{R}', 'near_street', 'near_m', 'trees_mean', 'trees_least', 'trees_most', 'side_gap']].round(3).rename_axis('building').to_csv(OUT / 'buildings.csv')

# ---- the page's own files: buildings with their windows, streets, and the stored views packed two rays to a letter
foot = {f['properties']['id']: f for f in load(WIN / 'footprints.json')['features']}
views = load(WIN / 'views.json'); A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
seen, packed = {}, []
for key, (lon, lat, az, share), r in zip(views['key'], views['w'], views['r']):
    b, fl = map(int, key.split('-'))
    if b not in use.index: continue
    g = pos[pos.b == b]; d = np.hypot(g.x - (lon - LON0) * KX, g.y - (lat - LAT0) * KY) + ((g.az - az + 180) % 360 - 180).abs() * .2
    seen.setdefault(b, {})[fl - 1] = [int(np.flatnonzero(g.index == d.idxmin())[0]), len(packed)]
    packed.append(''.join(A64[int(r[i]) * 8 + int(r[i + 1])] for i in range(0, len(r), 2)))
near_all = set(); items = []
for b in T.index:
    t, g = T.loc[b], pos[pos.b == b]
    rings = [[[round(float((lo_ - LON0) * KX - t.x) * 10), round(float((la - LAT0) * KY - t.y) * 10)] for lo_, la in ring[:-1]] for ring in foot[b]['geometry']['coordinates']] if foot[b]['geometry']['type'] == 'Polygon' else None
    if rings is None: rings = [[[round(float((lo_ - LON0) * KX - t.x) * 10), round(float((la - LAT0) * KY - t.y) * 10)] for lo_, la in ring[:-1]] for poly in foot[b]['geometry']['coordinates'] for ring in poly]
    items.append({'id': int(b), 'c': t.city, 'x': round(t.x, 1), 'y': round(t.y, 1), 'fl': blds[b]['fl'], 'top': foot[b]['properties'].get('top'), 'e': round(t[f'street{R}'], 4), 'n': round(t.near_street, 4), 'ns': int(t.near_seg), 'nm': round(t.near_m),
                  'ring': rings, 'px': [round(float(v - t.x) * 10) for v in g.x], 'py': [round(float(v - t.y) * 10) for v in g.y], 'az': g.az.tolist(), 'w': [round(v * 10) for v in g.w], 's': g.side.tolist(), 't': [walls['can'][i] for i in g.index], 'v': seen.get(b, {})})
    near_all.update(sid[tree.query_ball_point([t.x, t.y], R + 260)].tolist())
keep = sorted(near_all); new = {j: i for i, j in enumerate(keep)}
for it in items: it['ns'] = new[it['ns']]
dump = lambda n, o: (OUT / n).write_text(json.dumps(o, separators=(',', ':')))
dump('buildings.json', items)
dump('streets.json', {'e': [seg[j][0]['e'] for j in keep], 'k': [seg[j][0]['k'] for j in keep], 'xy': [[round(float(v)) for v in seg[j][1].ravel()] for j in keep]})
dump('views.json', {'classes': views['classes'], 'h': views['h'], 'el': views['el'], 'r': packed})
print(json.dumps(res, indent=1)); print(table.mul(100).round(1).to_string())
