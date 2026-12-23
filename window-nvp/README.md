# Window Nature View Potential: subsidized and senior housing next to Stanford

A 3D map of how much nature residents may see from the windows of subsidized and senior housing in East Palo Alto, Menlo Park, Palo Alto and Redwood City, compared floor by floor with nearby buildings. Click a building to see its window NVP by floor and the rays of one window on each floor.

These are preliminary results, not peer reviewed.

## Live page

**https://omid-mansourihanis.github.io/window-nvp/**

Everything runs in the browser from the files in `data/`. There is no server and no API key. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. Add `#b=<building id>` to the address to open one building.

## What window NVP is

Nature View Potential (NVP) comes from indoor research by Eva Bianchi and Sarah Billington at Stanford: rays are cast from a person's eyes, and NVP is the share that reach nature. Window NVP applies the same idea to the outside of buildings.

| Setting | Value |
|---|---|
| Window points | 0.5 m outside every wall, every 4 m along it, 1.5 m above each floor (floors of 3 m) |
| Rays | 2,000 per point, spread evenly (Fibonacci lattice) over the half-sphere facing away from the wall, from 60° below the horizon to straight up |
| Surface | 2 m grid from USGS 3DEP airborne LiDAR (Santa Clara County 2020, California Gaps 2023), rays in 1 m steps up to 600 m; rays can pass under tree crowns |
| Window NVP | share of rays that first meet vegetation (any height, lawns included) or water |
| Other measures | trees, shrubs and water only (no lawns); inside the window frustum (60° left or right, 30° up or down); nature within 30 m; sky share |

## Data in this folder

| File | Contents |
|---|---|
| `data/window_nvp_floors.csv` | one row per building floor (2,548 rows): `building_id` (page number), `property` (anonymous number, subsidized buildings only), `group`, `matched_to_building_id`, `city`, `GEOID` (census tract), `floors`, `floor`, `height` (m), `area_m2`, `lidar_year`, `n_points`, the shares `nvp`, `nvp_canopy`, `nvp_frustum`, `nvp_near`, `sky`, `nvp_with_sky`, `water`, `building`, `ground`, `other` (means over the floor's window points), and `nvp_g` (crown bases observed only) |
| `data/buildings.json` | 700 buildings: page `id`, group `g` (t subsidized or senior, c comparison), `city`, floors `fl`, height `h`, footprint `a` (m²), centroid, LiDAR year `yr`, values by floor (`nvp`, `can`, `fru`, `sky`, `near`, `gnd`, `bld`, `wat`) and matched buildings `m` |
| `data/walls.json` | 23,350 window positions: building `b`, position, facing `az` (degrees from north), wall width `w` (m), values by floor in percent |
| `data/views.json` | for one window per building floor (the one closest to the floor's mean), what each ray reaches, as digits in the order of `classes`, with each ray's angle `h` (left or right of straight out) and elevation `el` |
| `data/footprints.json` | OpenStreetMap footprints of the measured buildings, with the height of their top floor |
| `data/stats.json` | numbers behind the tiles, charts and checks |
| `figures/qa_<id>.png` | ten buildings checked by eye: the LiDAR surface around them and the rays of one window |
| `notebook/StreetNVP_06_window_nvp.ipynb` | the Colab notebook that made the data |

## Design and results in short

- **Housing:** 45 properties from HUD's LIHTC database (30), HUD multifamily assisted properties (19) and HUD Section 202 (10); some are on more than one list; 17 serve elderly residents. 175 buildings within 60 m of the property points.
- **Comparison buildings:** 525, three per subsidized building: residential, same city, at most one floor more or less, within 1.5 km, at least 60 m from any listed property, footprint between half and twice as large where possible. Random with a fixed seed.
- **Medians:** window NVP of building floors 0.43 for subsidized and senior buildings and 0.48 for comparison buildings.
- **Regression** (city and floor held fixed, errors clustered by census tract, 44 tracts): -0.045 (95% interval -0.071 to -0.020); with footprint area and height also held fixed -0.028 (-0.052 to -0.004).
- **Paired:** each subsidized floor minus the mean of its comparison buildings on the same floor, median -0.023 (95% interval -0.063 to +0.011, resampling properties; 633 floors).
- **By floor** (difference in medians, resampling tracts): floor 1 -0.046 (-0.083 to -0.019); floor 2 -0.040 (-0.081 to -0.003); floor 3 -0.058 (-0.115 to +0.010); floor 4+ -0.061 (-0.135 to +0.007); all floors -0.055 (-0.092 to -0.010).
- **Street check:** at 150 Street NVP panoramas, LiDAR street NVP against photo street NVP: version 1 Spearman 0.68, median 0.70; observed crown bases only Spearman 0.68, median 0.67; version 2 Spearman 0.76, median 0.47 (photos: median 0.24).

## Read with care

- **Correction, December 2026:** some buildings are too tall. Height was the 95th percentile of the LiDAR surface inside the footprint, so a tree crown over a roof counted as roof, and some houses got extra floors. The gap between the groups is the same on floors 1 and 2 alone (-0.046, 95% interval -0.074 to -0.019). It is -0.030 (-0.056 to -0.004) without the 63 comparison buildings that have four or more floors on a footprint under 250 m². A corrected version will follow.
- Window positions are unknown, so every wall counts, blank or glazed.
- At street level the LiDAR finds more nature than photos at the same points (median 0.47 against 0.24), though it ranks the places much like the photos (Spearman 0.76): window NVP levels are likely too high in the same way.
- The surface has one height per 2 m cell. Rays pass under tree crowns but not under eaves or balconies, and do not see through leaves.
- The comparison buildings are matched on city, floors, distance and footprint only; a difference describes these buildings and does not show a cause.
- Indoors, about 20% nature view gave the strongest restorative response in simulated conference rooms; nothing here shows that this applies to window NVP measured from outside.
- Property names and addresses are left out on purpose: building ids are page numbers.

## Credits

Buildings: © OpenStreetMap contributors, ODbL. LiDAR: USGS 3D Elevation Program, public domain. Housing: U.S. Department of Housing and Urban Development. Greenness: contains modified Copernicus Sentinel data 2023, through Microsoft Planetary Computer. Tracts: U.S. Census Bureau. Street check: Mapillary panoramas, CC BY-SA 4.0. Map: MapLibre GL JS and OpenFreeMap.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University.
