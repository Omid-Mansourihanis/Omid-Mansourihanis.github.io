# Street Nature View Potential: four cities next to Stanford

An interactive map of how much nature people can see from the street in East Palo Alto, Menlo Park, Palo Alto and Redwood City. Click a measured panorama to see its 4,000 view rays, coloured by what each ray reaches.

These are preliminary results, not peer reviewed.

## Live page

**https://omid-mansourihanis.github.io/street-nvp/**

Everything runs in the browser from the files in `data/`. There is no server and no API key. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`; opening `index.html` from disk will not work, because browsers block ES modules on `file://` pages. Add `#p=<panorama id>` to the address to open one panorama directly.

## What street NVP is

Nature View Potential (NVP) comes from indoor research by Eva Bianchi and Sarah Billington at Stanford: rays are cast from a person's eyes, and NVP is the share that reach nature. Street NVP applies the same idea outdoors.

| Setting | Value |
|---|---|
| Panoramas | 360° Mapillary images within 12 m of a street segment's midpoint, 2019 or later, levelled with each camera's computed rotation |
| Rays | 4,000, spread evenly over the sphere (Fibonacci lattice) |
| Rays left out | more than 50° below the horizon (camera rig and the road under it) |
| Labels | SegFormer-B5 fine-tuned on ADE20K, grouped into vegetation, water, sky, building, vehicle, ground, person and other |
| Street NVP | share of the remaining rays that reach vegetation |
| Water | rays labelled water do not count as nature: in these images the label sits almost only on dark car hoods, the road beside the rider's helmet and patches of sky |
| Near nature | share of rays that reach vegetation within 30 m (uncalibrated Depth Anything V2 distances) |
| Seasons | summer May to October; winter December to March |

## Data in this folder

| File | Contents |
|---|---|
| `data/streets.geojson` | 6,595 street segments (OpenStreetMap drive network, primary to living street) with `e`: estimated street NVP, `d`: Sentinel-2 NDVI within 50 m, `i`: income third (0 lower, 1 middle, 2 upper, -1 no value), `k`: 0 arterial, 1 local, `c`: city (0 East Palo Alto, 1 Menlo Park, 2 Palo Alto, 3 Redwood City), `n`: street name |
| `data/points.json` | 1,045 measured panoramas: `p` Mapillary id, `src` main (the 567 summer segments of the main sample), pair (a winter panorama of a main-sample street), repeat (a second summer panorama of one) or new (a new winter segment), `w` 1 for winter, `v` street NVP, `nr` near nature, `sky` sky share, `wl` share of rays labelled water (not counted), `mo` and `yr` capture month and year; `v3`, `vw` and `v2` give the main-sample, winter and second-summer values of the same street where they exist |
| `data/rays.json` | for each panorama, the group of each of the 4,000 rays (digits in the order of `groups`), with each ray's elevation `el` and azimuth `az` in degrees |
| `data/stats.json` | numbers behind the charts |

## Design and results in short

- **Main sample:** up to 100 segments in each of 6 groups (3 income thirds x arterial or local street), at least 150 m apart, measured with summer panoramas: 567 segments.
- **Income thirds:** census tracts of the four cities split into thirds by median household income (ACS 2019 to 2023, table B19013); the lower third is tracts up to $139,295.
- **Summer:** weighted median street NVP 0.20 in the lower third and 0.33 in the upper third. With city, street class, month and year held fixed the gap is -0.091 (95% interval -0.135 to -0.047); with NDVI added it disappears (-0.003).
- **Winter:** 116 notebook segments re-measured with winter panoramas, plus 220 new winter segments (101 in East Palo Alto). East Palo Alto median 0.138 against 0.246 for upper-income streets in the other three cities.
- **Repeatability:** two summer panoramas of the same street from different capture runs: Spearman 0.92, median absolute difference 0.022 (142 streets).
- **Estimate for every segment:** a linear model of street NVP on NDVI within 20 m and 50 m and street class, fitted on the 567 summer segments (R² 0.73; mean error 0.04 to 0.07 when one city is left out of the fit).

## Correction, 23 December 2026

The first version also counted rays labelled water as nature. SegFormer gives that label to about 3% of the nature rays here, almost never on real water: 93% of those rays point more than 30° above or below the horizon, at car hoods, the road beside the rider's helmet and the sky. Street NVP now counts vegetation only.

| | Before | Now |
|---|---|---|
| Summer median, lower / middle / upper third | 0.207 / 0.235 / 0.341 | 0.197 / 0.223 / 0.328 |
| Lower against upper third, city, street class, month and year held fixed | -0.094 (-0.138 to -0.049) | -0.091 (-0.135 to -0.047) |
| The same with NDVI added | -0.005 (-0.028 to +0.019) | -0.003 (-0.027 to +0.020) |
| Winter median, East Palo Alto / upper third of the other cities | 0.142 / 0.259 | 0.138 / 0.246 |
| Same streets, summer / winter median | 0.264 / 0.187 | 0.263 / 0.166 |

The estimate for every street was refitted on the corrected values. The share of pixels above NDVI 0.3 was dropped from that model, because its values were not stored for all streets; it had almost no weight (street estimates of the old model differ by 0.003 at most without it).

## Credits and licences

- Panoramas: Mapillary contributors, CC BY-SA 4.0. `photos/` holds small levelled copies (640 x 320, north in the middle), shared under the same licence.
- Streets: © OpenStreetMap contributors, ODbL 1.0. `data/streets.geojson` is derived from OpenStreetMap and is available under the ODbL.
- Income and tract boundaries: U.S. Census Bureau.
- Greenness: contains modified Copernicus Sentinel data 2024, accessed through Microsoft Planetary Computer.
- Models: SegFormer (NVIDIA), Depth Anything V2.
- Map: MapLibre GL JS and OpenFreeMap (OpenMapTiles, OpenStreetMap).

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University.
