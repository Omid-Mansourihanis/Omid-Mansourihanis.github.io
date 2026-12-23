# What taller housing by the train does to the view of trees

A scenario tool and study of California's SB 79 around five Caltrain stations in Redwood City, Menlo Park and Palo Alto. SB 79 allows six to nine floors there. How much nature would people nearby still see from their windows, and what protects that view: a lower building, or the trees on its lot?

These are preliminary results, not peer reviewed.

## Live page

**https://omid-mansourihanis.github.io/zoning-nvp/**

The page has two parts. The 3D block at the top is made up: you choose the height, the trees, the distance to the station and the window, and 2,000 view rays are cast again in the browser. The rest shows the results for the real cities, as totals by station and group.

Everything runs in the browser from the files in `data/`. There is no server and no API key. The page uses the copy of three.js in `sari-zoning-3d/vendor`, so to try it locally, serve the root of this repository (for example `python3 -m http.server`) and open `http://localhost:8000/zoning-nvp/`.

## Results

Rays of 100 per window. Homes picked at random with a new building within 30 m, a random quarter of the eligible lots rebuilt, 20 draws. In brackets: 95% intervals.

| New buildings | Change in nature | Change in sky |
|---|---|---|
| full height, trees removed | -2.9 (-4.3 to -1.6) | -1.3 (-2.0 to -0.6) |
| full height, trees kept | -1.8 (-3.0 to -0.6) | -1.6 (-2.3 to -0.9) |
| half height, trees removed | -2.9 (-4.3 to -1.6) | -0.2 (-0.8 to +0.3) |
| half height, trees kept | -1.8 (-3.0 to -0.6) | -0.7 (-1.2 to -0.2) |

- **Keeping the trees** gives back 1.1 of the 2.9 rays of nature (0.5 to 2.1).
- **Halving the height** gives back 1.1 of the 1.3 rays of sky (0.7 to 1.5) and almost no nature (0.03).
- **Windows that look straight at a new building** lose 10.3 rays of nature (4.9 to 16.7). Keeping the trees gives back 2.7 of them (0.7 to 6.4).
- **All homes picked at random** in the zones or within 200 m of them lose 0.71 rays of nature on average (0.31 to 1.09).
- **In the new buildings**, with the trees kept, 39 to 43 of 100 rays reach nature on the first three floors and 32 on floor 6.

These numbers come from version 2 of the notebook (December 23, 2026). The first run, online for a few hours, read building heights from the top of the LiDAR surface, so tree crowns over roofs counted as roof. Version 2 reads the height of the roof itself. The loss of nature near a new building stayed about the same (-2.9 instead of -3.0), halving the height now gives back 0.03 of it instead of 0.17, and 509 lots that had been left out as already tall came in.

## Method

| Step | Setting |
|---|---|
| Zones | SB 79 zones of the Metropolitan Transportation Commission: 95 ft within 200 ft of a station, 75 ft within a quarter mile, 65 ft within half a mile; no half-mile zone in Menlo Park; at San Antonio only the Palo Alto side |
| Lots | parcels of Santa Clara and San Mateo counties, zoned for housing, mixed use or commerce, 600 m² to 2 ha; without subsidized housing, existing apartments or condominiums, buildings that stand on two lots, and buildings already as tall as the half-height one |
| New building | one per lot on half of it, 10 ft from the street and the rear, 4 ft from the sides. Full height: 9, 7 or 6 floors. Half height: 5, 4 or 3 floors |
| Trees | removed: every tree on the lot goes and leaves bare ground. Kept: crowns outside the new building and 2 m around it stay |
| Rays | 2,000 per window position over a 2 m LiDAR surface, as on the [Window NVP](../window-nvp/) page |
| Homes | 300 residential buildings picked at random in or near the zones, plus the subsidized, senior and comparison buildings of the Window NVP study there. Floors: height of the roof without tree crowns, divided by 3 m. A home whose own lot is rebuilt is left out of that draw |
| Lots rebuilt | a random quarter of the eligible lots, 20 draws, and all of them as an upper bound |
| Intervals | combine the draws of lots with a resampling of census tracts |

## Files

| File | Contents |
|---|---|
| `data/change_by_scenario.csv` | mean change against today by share of lots rebuilt, scenario, measure (`nvp`, `nvp_canopy`, `sky` as shares of 1), group and subset, with 95% intervals (`ci_low`, `ci_high`), `n` (mean number of buildings per draw; building floors in the rows for a floor), census tracts, and the range over the draws |
| `data/effects_height_and_trees.csv` | what halving the height or keeping the trees changes, in the same layout |
| `data/new_buildings_by_floor.csv` | medians and quartiles over lots for each floor of the new buildings |
| `data/lots_by_station.csv` | why lots were left out, by station |
| `data/stats.json`, `data/zones.json` | numbers and zones behind the page |
| `js/rays.js`, `js/block-model.js` | the ray casting and the made-up block |
| `notebook/StreetNVP_07_zoning_scenarios.ipynb` | the Colab notebook (version 2); it needs the surface built by the [Window NVP notebook](../window-nvp/notebook/) |

No lot, address or single building is listed anywhere, so that no owner or tenant reads the scenario as a plan for their home. Groups of fewer than five buildings are left out.

## Checks

- A small scene with a known answer: rays match the exact geometry within 0.007 in all four scenarios.
- Before anything is built, the surface gives the window NVP of the earlier study again: 27,756 window positions, all identical.
- After all scenarios, the surface was back to its first state, value by value.
- The rays of the page's 3D block match a separate calculation in Python for all 90 combinations of window, floor, distance and scenario.

## Read with care

- This is a scenario and not a forecast. Lots are drawn at random, and every lot gets one building of a simple shape.
- State rules as written. Local exceptions in Menlo Park and Palo Alto are left out, and rules may have changed since December 2026.
- "Trees removed" is a worst case, because nothing new is planted. "Trees kept" is a best case, because a crown stays even where its trunk would have to go.
- LiDAR from April 2020 (Palo Alto, Menlo Park) and late 2023 (Redwood City); zoning map from 2021 to 2023.
- Window NVP levels from this surface are probably too high. Differences between scenarios are safer than levels.
- Indoors, about 20% nature view was the most restorative in simulated conference rooms. Nothing here shows that this holds for these windows.

## Credits

SB 79 zones: Metropolitan Transportation Commission. Parcels: Santa Clara County and San Mateo County. Zoning: California Statewide Zoning (North). LiDAR: USGS 3D Elevation Program, public domain. Buildings: © OpenStreetMap contributors, ODbL. Housing: U.S. Department of Housing and Urban Development. Lawns: contains modified Copernicus Sentinel data 2023. Tracts: U.S. Census Bureau. Map: MapLibre GL JS and OpenFreeMap. 3D: three.js. Nature View Potential: Eva Bianchi and Sarah Billington, Stanford.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University.
