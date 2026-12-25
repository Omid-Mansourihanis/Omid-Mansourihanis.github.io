# The letter and the view

San José mails a notice about a large energy project to everyone who lives within 1,500 feet of its lot. Before December 2026 the line was 1,000 feet. This page asks who would see the building from a window, and how many of them live beyond the line. Drag a planned data center across its lot, change its floors, plant trees, move the line, and stand at a neighbor's window.

These are preliminary results, not peer reviewed. No real designs were used: every project is one plain block with the floor area on the city's list.

![A cardboard model of a San José neighborhood around a planned data center, with the notice line in airmail stripes](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/letter-and-view/**

Everything runs in the browser from the files in this folder. There is no server, no key, no map service and no library except earcut. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. It needs WebGL 2. Add `?test` to reach the state of the page as `window.__app`.

## Results in short

People within 1 km who would see one of eight planned buildings from a window:

| | All eight projects | Without the lot on Charlotte Drive |
|---|---|---|
| People who would see a building | 1,780 | 820 |
| of them inside the old line, 1,000 ft | 63% | 29% |
| of them inside the new line, 1,500 ft | 82% | 67% |
| of them beyond the new line | 18% | 33% |

- The share beyond the line runs from 6% to 66% over the checks. The trees matter most.
- The trees that stand in these neighborhoods today hide the buildings from 79% of the people who would otherwise see one.
- Half the height cuts the number of viewers by 52%, a row of 40 foot trees along the lot by 9%, the far side of the same lot by 12%, the far side with the row by 29%.
- Four of the eight lots have fewer than ten people in view.

## How it was computed

| Step | Setting |
|---|---|
| Projects | the city's list of data centers and large energy projects, 14 December 2026; three downtown towers left out |
| Building | floor area divided by floors, 27 ft a floor, in the middle of the lot, 10 m from its edge at least |
| Ground, roofs, trees | airborne laser scan of April 2020, 2 m cells; lines of sight may pass under crowns |
| Windows | every 4 m along the walls of every home within 1 km, 1.5 m above each floor |
| A view | at least one square degree of the new walls, about five full moons |
| People | 2020 Census blocks, spread over the homes of each block by floor area |
| Houses and larger buildings | in a house one window with a view is enough; in a larger building the share of windows stands for the share of people |

The rules were written down before the first run. Against exact geometry the visible size was within 4% of the size of the open view.

## Read with care

- **The lot on Charlotte Drive** (permit PD26-007) holds 54% of all viewers. The city's parcel map still shows the whole campus. The lot is drawn as the campus block between the streets named in the news; it has the right size and holds one building, as in the city's description. Its number of floors is assumed (three): with two floors the page counts about 800 viewers around it, with four about 1,420.
- Every wall counts as if it had windows. Where houses nearly touch, the scan can miss the neighbor's wall. Around Embedded Way and Disk Drive this could concern up to 1 in 11 of the people counted.
- The page counts again in the browser on a coarser copy of the data. At the start its totals are within about 6% of the study's for the lots with many neighbors. Single homes can differ.
- The number of people in a single home is an estimate from its census block, not a record of anyone.
- Seeing a building is not harm, and the page is no advice for or against a project.
- The notice radius is in Section K of Council Policy 6-39. The text read here is the clerk's copy without the changes of 8 December 2026; the draft minutes list those changes and none of them touches the radius. The rule on appeals within 1,000 feet is quoted from the city's staff report of 6 November 2026.

## Files

| File | Contents |
|---|---|
| `notebook/SJ_01_letter_and_view.ipynb` | makes the counts; Google Colab, no key |
| `code/build_data.py` | turns the notebook's zip into `data/`; numpy, pandas, scipy, shapely, rasterio, pyproj and pillow |
| `data/who_sees_it.csv` | people in view by project, case and distance |
| `data/summary.json` | the numbers behind the charts |
| `data/<project>.json`, `data/<project>-surface.json` | the page's own copies: lot, homes, buildings and trees; the laser scan (gzip in base64) |
| `js/` | `core.js` counts who sees the building, `scene.js` draws in WebGL 2, `charts.js` and `app.js` do the rest |

## Credits and licenses

Buildings: © OpenStreetMap contributors, ODbL 1.0; the outlines in `data/` are derived from OpenStreetMap and are available under the ODbL. Lots, General Plan and project list: City of San José. Laser scan: USGS 3D Elevation Program, public domain. People: US Census Bureau, public domain. Greenness: contains modified Copernicus Sentinel data 2023. Fonts: Barlow and Barlow Condensed, SIL Open Font License 1.1 (`fonts/OFL.txt`). `js/earcut.js`: Mapbox, ISC License. The view from the outside of walls follows [Window NVP](../window-nvp/); Nature View Potential comes from indoor research by Eva Bianchi and Sarah Billington at Stanford.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University, 2026.
