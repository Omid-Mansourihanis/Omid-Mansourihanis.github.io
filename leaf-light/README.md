# Leaf light

When the sun reaches a window through a tree, it throws a moving shadow of leaves into the room. This page asks when that happens, for the windows of 700 residential buildings next to Stanford. Pick a building, step into a room on one of its floors, and move the sun through the year.

These are preliminary results, not peer reviewed.

![A violet room with sunlight and leaf shadows on the floor, next to a calendar of the sun at the window](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/leaf-light/**

Everything runs in the browser from the files in this folder. There is no server, no key and no library. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. The drawing of the room needs WebGL 2; the calendar and the numbers work without it. Add `#b<building>-<floor>` to the address to open one room, for example `#b541-1`. Building numbers are those of [Window NVP](../window-nvp/).

## Results in short

Hours of leaf light a year, 63,196 window positions in 700 buildings (East Palo Alto, Menlo Park, Palo Alto, Redwood City):

| Windows | Median hours a year |
|---|---|
| All | 140 |
| Floor 1, 2, 3, 4 and higher | 211, 162, 104, 29 |
| Facing north, east, south, west | 49, 207, 337, 159 |

- 87% of the variation lies between windows of the same building.
- In 93% of the buildings one window gets less than 50 hours a year and another more than 300.
- In subsidized and senior buildings 33% of the windows get less than 50 hours, in the comparison buildings 25% (mean share per building; difference 8 points, 95% interval 3 to 12, whole census tracts resampled). This says where, not why.

## How it was computed

| Step | Setting |
|---|---|
| Windows | the positions of Window NVP: every 4 m along the walls, on every floor |
| Lines to the sun | every 20 minutes, every tenth day of the year, sun at least 5 degrees up |
| Leaf light | the line passes at most 10 m of foliage, the nearest of it within 40 m, and nothing solid |
| Weather | each hour is weighted by how often the sun is out at that time of the year, ten years of NASA POWER data |
| Room | one window per floor, the one closest to the average view of its floor |

## Read with care

- This is geometry from a laser scan, not light measured in rooms. Blinds, curtains, glass and balconies are not in it.
- Real window positions are unknown. The room, the chair and the shape of the leaves are invented.
- The limits of 10 m and 40 m are a choice. With half of both the median falls to about half, with double of both it grows by about 40%.
- If all trees dropped their leaves from December to March, the median window would get 104 hours instead of 140. With a second weather source, Open-Meteo, the count was about 45% higher.
- The digital shadow on the page is a sketch of an idea that the Billington Lab at Stanford has tested ([Altaf and Billington, 2025](https://doi.org/10.1177/00139165251347579)), not their prototype.
- Comparison buildings are matched on city, floors, distance and size only.

## Files

| File | Contents |
|---|---|
| `data/buildings.json` | 700 buildings: number `id`, group `g` (t subsidized or senior, c comparison), city `c`, windows on the north, east, south and west side `n`, hours of leaf light by floor and window `h`, the window with a room on each floor `t` |
| `data/rooms.json` | 1,598 rooms: `k` building and floor, `az` facing, `h` hours a year, `l` what the sun meets at each of the 1,230 moments, `v` the view, 41 x 25 cells |
| `data/sun.json` | the 1,230 moments: day, minute, height and direction of the sun, share of the time the sun is out, wind (m/s) |
| `js/room.js` | draws the room, the leaves and the digital shadow in WebGL 2 |
| `js/app.js` | the calendar, the front of the building and the chart |

The script that counted the hours from the laser scans is not in this folder yet. The results by floor, side, building and group above can be recomputed from `data/buildings.json`.

## Credits and licenses

Buildings: © OpenStreetMap contributors, ODbL 1.0. Laser scans: USGS 3D Elevation Program, public domain. Housing lists: U.S. Department of Housing and Urban Development. Weather: NASA Langley Research Center, POWER Project. Font: Alegreya Sans, SIL Open Font License 1.1 (`fonts/OFL.txt`). Nature View Potential is indoor research by Eva Bianchi and Sarah Billington at Stanford.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University, 2026.
