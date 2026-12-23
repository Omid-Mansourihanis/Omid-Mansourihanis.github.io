# Sit here: sun and shade on New York's street benches

A 3D page about the benches that New York City's Department of Transportation (DOT) has put on its streets. The city map shows one light for each bench. Press a light to fly down to a paper model of its street, where the shadows move with the hour. Drag the sun, sit on the bench and look around, and read a receipt of its day.

These are preliminary results, not peer reviewed. Nobody has checked them on the street.

![A sign that says Sit here beside a 3D paper model of W 135 Street with the path of the sun above it](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/sit-here/**

Everything runs in the browser from the files in this folder. There is no server, no API key and no map service, and the 3D picture is drawn with plain WebGL 2. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. Add the number of a bench to the address to open it, for example `#SEAT-2025-0658`. A browser without WebGL 2 shows a still picture; the search, the receipts and the findings still work there.

## Results in short

At 2 PM on a clear 21 July, for 5,274 benches (634 leaning bars are counted apart):

| | Share of benches |
|---|---|
| Direct sun | 64% |
| Tree shade | 24% |
| Building shade | 10% |
| Under tracks or a road | 1% |

- **Trees:** without them, 88 of every 100 benches would be in direct sun at that hour.
- **Side of the street:** the median bench has 6.8 hours of direct sun between 10 AM and 6 PM on 21 July on the north side, 5.0 on the east side, 4.7 on the west side and 4.2 on the south side. Between 10 AM and 4 PM on 21 January it is 2.7 on the north side, 2.0 on the east and west sides and none on the south side.
- **Backs:** 55% of the benches with a back are in direct sun at 2 PM in July, against 72% of the backless ones. Most of the gap is tree shade.
- **Heat:** 56% of the benches are in direct sun in the ZIP areas with the lowest heat vulnerability and 68% in the areas with the highest. Without Manhattan the two shares are 64% and 68%, so the page makes no claim about heat and fairness.

## How a bench was measured

| Setting | Value |
|---|---|
| Seats | DOT's Seating Locations list, 5,909 rows downloaded on 23 December 2026; 5,908 measured, 1 left out. 111 points that lay inside a building footprint were moved out of it (median 1.6 m) |
| Surface | 1 m cells around each seat: building footprints with their roof heights, the 2021 land cover map (tree canopy, roads, paving), and airborne LiDAR for the ground, tree heights and elevated tracks and roads |
| Eye | 1.2 m above the ground, about the eye height of a seated person |
| Sky | what hides each degree of the sky, from azimuth 55 to 305 and from 5 to 74 degrees above the horizon; a sun lower than 5 degrees is not called |
| Tree crowns | start at 0.35 of the tree's height and at least 2.4 m above the ground (assumed) |
| View | 2,000 rays in all directions |

The page works out where the sun stands on any day and hour with NOAA's formulas, then looks up that degree of the sky for every bench.

## Checks

- The sun's position is within 0.02 degrees of [pvlib](https://pvlib-python.readthedocs.io/) on seven days of the year.
- On 21 January, 21 March and 21 July the page gives the same answer as rays sent straight at the sun every 10 minutes, for 98.9% to 99.4% of seats and times.
- On a made-up town with a known answer, sun or no sun was right for 98% of seats and times on 21 July.
- The shadows drawn in 3D give the measured answer at the seat for 96% of the hours. The lit or shaded bench, the sign and the receipt always show the measurement.
- Twelve benches drawn at random were looked up in Google Street View. Only four spots could be seen clearly in a recent photo: a bench stood at two of them, and none could be seen at the other two.

## Data in this folder

| File | Contents |
|---|---|
| `data/seats.json` | A row of column names, then one row per seat: `id`, `lat`, `lon`, `x` and `y` (metres east and north of 590000, 4506000 in UTM 18N, NAD83), `bench` (0 for a leaning bar), `type`, `addr`, `on`, `from`, `to`, `cd` (community district), `side` (of the street), `same` (share of eight points 3 m around with the same answer at 2 PM on 21 July, percent), `rail` (1 beside rail tracks at street level on the land cover map), `look` (direction from the road to the seat, degrees), `curb` (distance to the road, m), `jul` and `jan` (steps of 10 minutes in direct sun, 10 AM to 6 PM on 21 July and 10 AM to 4 PM on 21 January), `hvi` (heat vulnerability of the ZIP area, 1 low to 5 high, 0 unknown) and `v` (shares of the view in percent: sky, buildings, trees, tracks and road decks, road, paving, grass or soil) |
| `data/sky.json` | What hides each degree of the sky from each seat, in the order of `seats.json`: 251 azimuths by 72 elevations, 2 bits each (0 open sky, 1 building, 2 tree, 3 tracks or a road deck; the top two elevations are empty), compressed with gzip and written in base64 |
| `data/near/00.json` to `73.json` | The 40 m around each seat, 80 neighbouring seats to a file: outlines and heights of buildings and decks, the floor (road, paving, grass, soil), tree crowns, trunks, columns, and the skyline further away. `parse` in `js/data.js` reads them |
| `data/land.json` | Shores, large parks and community district borders, simplified |
| `still.jpg`, `preview.jpg` | The picture for browsers without WebGL 2, and the picture for link previews |

## Code

| File | What it does |
|---|---|
| `js/app.js` | The hour and the day, the camera, mouse and touch, the receipt |
| `js/scene.js` | The 3D picture: light, shadows, sky, lights of the city |
| `js/mesh.js`, `js/paint.js` | The paper model of one street, and the drawing on its floor and rim |
| `js/data.js` | Loads and unpacks the data; finds what stands between a seat and the sun |
| `js/sun.js` | The sun over New York |
| `js/chart.js` | The dots in "What the benches show" |
| `js/earcut.js` | Cuts outlines into triangles (Mapbox) |

## Read with care

- The sky is always clear. Sidewalk sheds, awnings, umbrellas, trucks and bus shelters are missing.
- Tree heights come mostly from LiDAR flown in 2013 and 2014, and a bare winter tree still counts as tree shade.
- Buildings are as high as the city's list says, or lower where the LiDAR sees a lower roof on a building from before the flight. Newer towers with a low base are still too bulky.
- Position matters: from eight points 3 m around a bench the answer at 2 PM stays the same for 56% of the benches, though the citywide share barely moves.
- The list gives the side of the street, not the way a bench faces, and it may hold benches that are gone or not placed yet: 1,295 have no installation date.
- 115 benches stand next to rail tracks that the model may have missed in part. Their receipts say so.
- Windows, leaves, trunks, the columns under tracks, the person and the way a bench faces are drawn for the eye. The data does not hold them.

## Credits and licenses

- Seats: Seating Locations, NYC DOT, through NYC Open Data ([esmy-s8q5](https://data.cityofnewyork.us/d/esmy-s8q5)). Building footprints: NYC Office of Technology and Innovation ([5zhs-2jue](https://data.cityofnewyork.us/d/5zhs-2jue)). Heat vulnerability and ZIP areas: NYC Department of Health ([4mhf-duep](https://data.cityofnewyork.us/d/4mhf-duep), [pri4-ifjk](https://data.cityofnewyork.us/d/pri4-ifjk)). City outlines: [NYC Health](https://github.com/nychealth/NYC_geography).
- Land cover of New York City 2021: The Nature Conservancy and University of Vermont Spatial Analysis Laboratory, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), from [Zenodo](https://zenodo.org/records/14053441). `sky.json`, the files in `near/` and the sun and view columns of `seats.json` are built on it and are shared under the same license.
- LiDAR: USGS 3D Elevation Program, public domain.
- Fonts: Overpass, SIL Open Font License (`fonts/OFL.txt`). Triangles: earcut 3.0.1, ISC License (in the file).

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University.
