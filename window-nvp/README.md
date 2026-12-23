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
| `data/window_nvp_floors.csv` | one row per building floor (1,598 rows): `building_id` (page number), `property` (anonymous number, subsidized buildings only), `group`, `matched_to_building_id`, `city`, `GEOID` (census tract), `floors`, `floor`, `height` (m), `area_m2`, `lidar_year`, `n_points`, the shares `nvp`, `nvp_canopy`, `nvp_frustum`, `nvp_near`, `sky`, `nvp_with_sky`, `water`, `building`, `ground`, `other` (means over the floor's window points), and `nvp_g` (crown bases observed only) |
| `data/buildings.json` | 700 buildings: page `id`, group `g` (t subsidized or senior, c comparison), `city`, floors `fl`, height `h`, footprint `a` (m²), centroid, LiDAR year `yr`, values by floor (`nvp`, `can`, `fru`, `sky`, `near`, `gnd`, `bld`, `wat`) and matched buildings `m` |
| `data/walls.json` | 23,350 window positions: building `b`, position, facing `az` (degrees from north), wall width `w` (m), values by floor in percent |
| `data/views.json` | for one window per building floor (the one closest to the floor's mean), what each ray reaches, as digits in the order of `classes`, with each ray's angle `h` (left or right of straight out) and elevation `el` |
| `data/footprints.json` | OpenStreetMap footprints of the measured buildings, with the height of their top floor |
| `data/stats.json` | numbers behind the tiles, charts and checks |
| `figures/qa_<id>.png` | ten buildings checked by eye: the LiDAR surface around them and the rays of one window |
| `notebook/StreetNVP_06_window_nvp.ipynb` | the Colab notebook that made the data |
| `notebook/correct_heights.py` | leaves out the floors above the real roof |

## Design and results in short

- **Housing:** 45 properties from HUD's LIHTC database (30), HUD multifamily assisted properties (19) and HUD Section 202 (10); some are on more than one list; 17 serve elderly residents. 175 buildings within 60 m of the property points.
- **Comparison buildings:** 525, three per subsidized building: residential, same city, at most one floor more or less by the first height estimate (407 of them still are with the corrected heights), within 1.5 km, at least 60 m from any listed property, footprint between half and twice as large where possible. Random with a fixed seed.
- **Medians:** window NVP of building floors 0.41 for subsidized and senior buildings and 0.45 for comparison buildings.
- **Regression** (city and floor held fixed, errors clustered by census tract, 44 tracts): -0.041 (95% interval -0.074 to -0.008); with footprint area and height also held fixed -0.032 (-0.065 to +0.002); with only the pairs within one floor -0.035 (-0.068 to -0.003).
- **Paired:** each subsidized floor minus the mean of its comparison buildings on the same floor, median -0.023 (95% interval -0.057 to +0.010, resampling properties; 415 floors).
- **By floor** (difference in medians, resampling tracts): floor 1 -0.046 (-0.083 to -0.019); floor 2 -0.034 (-0.078 to +0.005); floor 3 -0.025 (-0.098 to +0.064); floor 4+ -0.059 (-0.115 to +0.044); all floors -0.042 (-0.076 to -0.006).
- **Street check:** at 150 Street NVP panoramas, LiDAR street NVP against photo street NVP (vegetation only since 23 December 2026): version 1 Spearman 0.68, median 0.70; observed crown bases only Spearman 0.67, median 0.67; version 2 Spearman 0.76, median 0.47 (photos: median 0.24).

## Building heights

Height is the median of the smooth roof cells inside the footprint that are not vegetation, or the lower quartile of the raised cells where a crown hides nearly the whole roof; floors are height divided by 3 m, rounded. Until December 23, 2026 the page used the 95th percentile of the surface, so tree crowns over roofs counted as roof and 470 of the 700 buildings had floors that do not exist (2,548 building floors then, 1,598 now). `notebook/correct_heights.py` leaves those floors out; it needs the roof heights from the [station zoning notebook](../zoning-nvp/notebook/). The values of the remaining floors did not change. The regression gap was -0.045 (-0.071 to -0.020) before. The ten pictures in `figures/` date from before the correction: their dots average all floors measured then, and in buildings 58, 464 and 608 the window shown is on a second floor that is not there.

## Read with care

- Window positions are unknown, so every wall counts, blank or glazed.
- At street level the LiDAR finds more nature than photos at the same points (median 0.47 against 0.24), though it ranks the places much like the photos (Spearman 0.76): window NVP levels are likely too high in the same way.
- The surface has one height per 2 m cell. Rays pass under tree crowns but not under eaves or balconies, and do not see through leaves.
- The comparison buildings are matched on city, floors, distance and footprint only; a difference describes these buildings and does not show a cause.
- Indoors, about 20% nature view gave the strongest restorative response in simulated conference rooms; nothing here shows that this applies to window NVP measured from outside.
- Property names and addresses are left out on purpose: building ids are page numbers.

## Credits

Buildings: © OpenStreetMap contributors, ODbL. LiDAR: USGS 3D Elevation Program, public domain. Housing: U.S. Department of Housing and Urban Development. Greenness: contains modified Copernicus Sentinel data 2023, through Microsoft Planetary Computer. Tracts: U.S. Census Bureau. Street check: Mapillary panoramas, CC BY-SA 4.0. Map: MapLibre GL JS and OpenFreeMap.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University.
