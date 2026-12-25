# Leaf light

When the sun reaches a window through a tree, it throws a moving shadow of leaves into the room. This page asks when that happens, for the windows of 700 residential buildings next to Stanford. Pick a building, step into a room on one of its floors, and move the sun through the year.

These are preliminary results, not peer reviewed.

![A violet room with sunlight and leaf shadows on the floor, next to a calendar of the sun at the window](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/leaf-light/**

Everything runs in the browser from the files in this folder. There is no server, no key and no library. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. The room is drawn by the processor, not by the graphics card, so the page also works on computers with a weak one. Add `#b<building>-<floor>` to the address to open one room, for example `#b541-1`. Building numbers are those of [Window NVP](../window-nvp/).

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
| Lines to the sun | every 20 minutes, every tenth day of the year, sun at least 5 degrees up and 10 degrees off the plane of the glass |
| Leaf light | the line passes at most 10 m of foliage, the nearest of it within 40 m, and nothing solid |
| Weather | each hour is weighted by how often the sun is out at that time of the year, ten years of NASA POWER data |
| Room | one window per floor, the one closest to the average view of its floor |

## Checks

- Rays through made-up trees and buildings gave the exact answer for 99.3% of the sun positions.
- For 2,548 windows, the hours with a tree first in line with the sun were counted a second way, from the view rays of Window NVP: median 503 hours against 506, rank correlation 1.000.
- Every fifth day instead of every tenth changes the typical window by 4 hours a year, and nine of ten windows by at most 13.
- The medians, shares and the interval under Results in short were counted again from `data/buildings.json` and the census tracts of Window NVP, and agree.
- The notebook, run on 25 December 2026, gives the numbers of the page from the rays themselves. Two sides differ a little: south 335 hours instead of 337, west 160 instead of 159. Some walls face exactly between two sides, and in 35 buildings the data file of the page and a count from the rounded wall directions put such windows on different sides. All other numbers agree within one hour or one percentage point.
- With 400,000 redraws of the census tracts instead of 2,000, the interval is 2.8 to 12.5 points.

The first three were run on all window positions of the notebook, see below.

## Read with care

- This is geometry from a laser scan, not light measured in rooms. Blinds, curtains, glass and balconies are not in it.
- Real window positions are unknown. The room, the chair and the shape of the leaves are invented.
- The limits of 10 m and 40 m are a choice. With half of both the median falls to about half, with double of both it grows by about 40%.
- If all trees dropped their leaves from December to March, the median window would get 104 hours instead of 140. With a second weather source, Open-Meteo, the count was about 46% higher.
- The digital shadow on the page is a sketch of an idea that the Billington Lab at Stanford has tested ([Altaf and Billington, 2025](https://doi.org/10.1177/00139165251347579)), not their prototype.
- Comparison buildings are matched on city, floors, distance and size only.

## Files

| File | Contents |
|---|---|
| `data/buildings.json` | 700 buildings: number `id`, group `g` (t subsidized or senior, c comparison), city `c`, windows on the north, east, south and west side `n`, hours of leaf light by floor and window `h`, the window with a room on each floor `t` |
| `data/rooms.json` | 1,598 rooms: `k` building and floor, `az` facing, `h` hours a year, `l` what the sun meets at each of the 1,230 moments, `v` the view, 41 x 25 cells |
| `data/sun.json` | the 1,230 moments: day, minute, height and direction of the sun, share of the time the sun is out, wind (m/s) |
| `js/draw.js` | draws the room, the leaves and the digital shadow, pixel by pixel, in a worker |
| `js/room.js` | the leaf patterns, the movement of the sun, and the size of the picture for the speed of the computer |
| `js/app.js` | the calendar, the front of the building and the chart |

## Notebook

`notebook/StreetNVP_08_leaf_light.ipynb` counted the hours, in Google Colab. It needs the Google Drive folder that the [Window NVP notebook](../window-nvp/notebook/) writes.

Its steps 1 to 10 use all 92,584 window positions of the first version of Window NVP, in which tree crowns over a roof had counted as roof and added floors that do not exist. Their median is 118 hours. Step 11 keeps the 63,196 positions below the real roofs, as the page does, and puts every number of the page next to its own count. The 23,350 windows on first floors are in both, with the same median (211 hours) and quartiles.

The step that packs the results into the files in `data/` is not in the notebook.

## Credits and licenses

Buildings: © OpenStreetMap contributors, ODbL 1.0. Laser scans: USGS 3D Elevation Program, public domain. Housing lists: U.S. Department of Housing and Urban Development. Weather: NASA Langley Research Center, POWER Project. Font: Alegreya Sans, SIL Open Font License 1.1 (`fonts/OFL.txt`). Nature View Potential is indoor research by Eva Bianchi and Sarah Billington at Stanford.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University, 2026.
