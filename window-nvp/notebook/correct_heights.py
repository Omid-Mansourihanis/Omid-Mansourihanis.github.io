"""Window NVP with the roof heights of notebook 07 (version 2).

Notebook 06 took a building's height from the 95th percentile of the surface in its footprint, so tree crowns over a roof
counted as roof and some buildings got floors that do not exist. The surface and every window value stay as they were: this
script only replaces the heights and leaves out the floors above the real roof, in a copy of the results folder."""
import os
import shutil

import numpy as np
import pandas as pd


def correct(src, roofs, dst):
    os.makedirs(dst, exist_ok=True)
    H = pd.read_csv(roofs).set_index('bid')
    BF = pd.read_csv(f'{src}/window_nvp_floors.csv', dtype={'GEOID': str})
    if not BF.bid.isin(H.index).all():
        raise RuntimeError('a building has no roof height')
    new = np.minimum(H.floors.reindex(BF.bid).values, BF.floors.values).astype(int)
    info = {'floors_before': int(len(BF)), 'buildings_changed': int((BF.assign(n=new).drop_duplicates('bid').eval('n != floors')).sum())}
    BF['height'], BF['floors'] = H.roof.reindex(BF.bid).values.round(2), new
    BF = BF[BF.floor <= BF.floors]
    fl = BF.drop_duplicates('bid').set_index('bid').floors
    BF.to_csv(f'{dst}/window_nvp_floors.csv', index=False)
    WP = pd.read_csv(f'{src}/window_points_v2.csv')
    WP = WP[WP.floor <= fl.reindex(WP.bid).values]
    WP.to_csv(f'{dst}/window_points_v2.csv', index=False)
    z = np.load(f'{src}/window_views.npz')
    keep = z['rows'][:, 1] <= fl.reindex(z['rows'][:, 0].astype(int)).values
    np.savez_compressed(f'{dst}/window_views.npz', **{k: (z[k][keep] if k in ('rows', 'codes') else z[k]) for k in z.files})
    for f in ('properties.csv', 'validation_street.csv', 'findings.txt', 'footprints.geojson'):
        shutil.copy(f'{src}/{f}', f'{dst}/{f}')
    shutil.copytree(f'{src}/figures', f'{dst}/figures', dirs_exist_ok=True)
    info.update(floors_after=int(len(BF)), window_points=int(len(WP)))
    return info
