# One address, many windows

Health studies often describe a home with one number for everything inside a circle around it. This page asks how much such a circle knows about the view from a window. Pick a building, move from the 500 m circle to the nearest street, the building, its side and the window, and watch one number split into many.

These are preliminary results, not peer reviewed.

![A building with its windows colored by the trees seen from each side](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/one-address/**

Everything runs in the browser from the files in this folder. There is no server, no key, no library and no map service. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. Add `#b=<building>&step=<0 to 4>` to the address to open one building at one step. Building numbers are the page numbers of [Window NVP](../window-nvp/).

## Results in short

Share of the variance in trees seen that each measure catches, over 61,658 window positions in 667 buildings (East Palo Alto, Menlo Park, Palo Alto, Redwood City):

| Measure | Share caught | 95% interval | Average error at a window (points of 100) |
|---|---|---|---|
| Greenery of the streets within 500 m | 4.5% | 1.2 to 7.8 | 16.4 |
| Greenery of the nearest street | 5.4% | 2.9 to 7.9 | 16.3 |
| The building | 27% | 24 to 29 | 14.0 |
| The side of the building | 52% | 48 to 55 | 10.7 |

- Other circles do no better: 250 m 4.5%, 1,000 m 3.4%, satellite greenness (NDVI) within 500 m 4.3%.
- For the average view of a whole side, the circle catches 8.6% (2.3 to 15.0).
- In the median building the best side sees 22 points of 100 more trees than the worst side, and the best window 67 points more than the worst window.
- A measure that catches a share s of the view needs about 1/s times as many people to find the same weak link: about 22 times for the circle and one window, about 12 times for the circle and a whole side.

## How it was computed

| Step | Setting |
|---|---|
| Trees seen | share of 2,000 lines of sight from a window position that first meet trees, shrubs or water (lawns left out), from the Window NVP data |
| Weights | every building counts the same, and so does every window inside it |
| Circle | average estimated greenery over a point every 10 m of the streets within 500 m, from the Street NVP data |
| Circle and nearest street | variance explained by a straight line on their greenery |
| Building and side | variance between group averages; the four sides are turned to the main direction of the building's walls |
| Intervals | 4,000 redraws of the 42 census tracts |
| Left out | 33 of 700 buildings with less than 2 km of mapped streets within 500 m |

## Checks

- With the windows of each building shuffled, the four sides still catch 32%: 27% from the building and 5% by chance.
- With measured street photos in place of the estimates (409 buildings with at least three photos within 500 m) the circle catches 3.1%; the estimates catch 4.3% in the same buildings.
- Lawns included: circle 5.5%, nearest street 6.8%, building 28%, side 53%. First floor only: 4.5%, 4.9%, 26%, 54%.
- Inside single cities the circle catches 0% (Redwood City, East Palo Alto), 1% (Menlo Park) and 7% (Palo Alto).
- The page computes the shares again in the browser; they equal the script's to four decimals. At the study sizes that the page calls "needed", 77 to 80 of 100 simulated studies find the link, and 2.5 of 100 find one that is not there, as expected for one side of a 5% test.

## Read with care

- The page is only about the view. For walking, heat or air a circle may be the right measure.
- Places differ little in these four cities, which is hard on the circle. The slider "Difference between places" moves the circles apart and keeps the windows inside each neighborhood as they are. That is a thought experiment; the spread across the country was not measured.
- Real window positions are unknown: every 4 m of wall counts, blank or glazed. Levels are probably too high (see Window NVP).
- The buildings are 167 subsidized or senior housing buildings and 500 residential buildings nearby chosen to resemble them.
- The studies on the page are simulated. No person's address or health is in the data.

## Files

| File | Contents |
|---|---|
| `code/one_address.py` | makes everything in `data/` from `../window-nvp/data` and `../street-nvp/data`; numpy, pandas and scipy, about ten seconds |
| `data/shares.csv` | share caught by each measure with its interval; the rows `*_of_side` are for the average view of a whole side |
| `data/buildings.csv` | one row per building: windows, greenery of the circle and the nearest street, trees seen on average, least and most |
| `data/buildings.json`, `data/streets.json`, `data/views.json`, `data/results.json` | the page's own copies: outlines and windows, streets, stored views (two lines of sight to a letter), numbers of the text |
| `js/` | `scene.js` draws in WebGL 2, `study.js` holds the numbers and the simulated studies, `charts.js` and `app.js` do the rest |

## Credits and licenses

Buildings and streets: © OpenStreetMap contributors, ODbL 1.0; `data/buildings.json` and `data/streets.json` are derived from OpenStreetMap and are available under the ODbL. Laser scans: USGS 3D Elevation Program, public domain. Greenness: contains modified Copernicus Sentinel data. Street photos behind the street estimates: Mapillary contributors, CC BY-SA 4.0. Housing lists: U.S. Department of Housing and Urban Development. Fonts: Rokkitt and Hanken Grotesk, SIL Open Font License 1.1 (`fonts/OFL.txt`). `js/earcut.js`: Mapbox, ISC License. Nature View Potential comes from indoor research by Eva Bianchi and Sarah Billington at Stanford.

Omid Mansourihanis, PhD candidate in GIScience, Texas Tech University, 2026.
