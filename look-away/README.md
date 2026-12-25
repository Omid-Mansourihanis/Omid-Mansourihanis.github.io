# How long can you look away?

Drive up to a real corner in Greater Boston, look away for a moment, and see whether the car still stops for a cyclist who comes from behind a building. For 11,843 approaches in Boston, Cambridge, Somerville and Brookline the page shows how long a glance can last before the buildings leave no time to stop.

These are preliminary results, not peer reviewed.

![View through a windshield toward a corner. A cyclist is hidden behind the building on the right, a short red part of the lane shows where the driver has to look up](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/look-away/**

Everything runs in the browser from the files in this folder. There is no server, no key and no library, and no graphics card is needed. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. Every corner has its own address, for example `#2972r`: the number of the approach in this version of the data, and `l` or `r` for the side the other road user comes from.

## Results in short

Approaches without a mapped signal, stop or yield sign for the driver, who can go straight on. Car at 25 mph, cyclist at 12 mph, 1.5 seconds to react, braking at 0.7 g:

| | Approaches | Median time for a glance | No time at all | A 2-second glance is too long | A 6-second glance is too long |
|---|---|---|---|---|---|
| All | 11,843 | 0.8 s | 21% | 78% | 94% |
| Boston | 8,401 | 0.8 s | 21% | 80% | 95% |
| Cambridge | 1,429 | 0.5 s | 31% | 82% | 95% |
| Somerville | 1,069 | 0.5 s | 25% | 86% | 96% |
| Brookline | 944 | 1.7 s | 6% | 55% | 88% |

| Who crosses (car at 25 mph) | No time at all | A 2-second glance is too long |
|---|---|---|
| Cyclist, 8 mph | 5% | 54% |
| Cyclist, 12 mph | 21% | 78% |
| Cyclist, 16 mph | 41% | 86% |
| E-bike, 20 mph | 56% | 89% |
| Car, 25 mph | 68% | 92% |

With the car at 20 mph instead of 25 and a cyclist at 12 mph, no time at all is left at 11% of the approaches, and a 2-second glance is too long at 71%. With reaction times from 1 to 2.5 seconds, softer braking or other places in the lane, the 78% lies between 70% and 87%.

2 seconds is the length of a single glance in the [US guideline for in-car screens](https://www.transportation.gov/briefing-room/us-dot-releases-guidelines-minimize-vehicle-distractions). 6 seconds is how long the [distraction warning required in the European Union](https://eur-lex.europa.eu/eli/reg_del/2023/2590/oj/eng) may wait at 20 to 50 km/h. Both were made for other purposes and serve only as yardsticks here.

## How it was computed

| Step | Setting |
|---|---|
| Streets, buildings, signals, signs | OpenStreetMap, data of 24 December 2026 |
| Pairs | every two streets that meet at 50 to 130 degrees, the driver on one, the other road user on the other |
| Time in view | both reach the same point at the same moment; going back from there, how long the line between them stays clear of buildings |
| Time to stop | reaction time + speed / (2 x braking) |
| Time for a glance | time in view minus time to stop, for the shortest time in view of the approach |
| Places | the driver's eyes 2.4 m behind the bumper; both 1.5 m right of the middle on two-way streets, in the middle on one-way streets |

## Checks

- At 450 made-up corners with a known answer the largest error was 0.0004 seconds.
- Cambridge was done a second time with the city's own map of buildings, signals and painted stop lines. A 2-second glance is too long at 81% of its approaches, no time at all is left at 29%. 3,509 pairs of streets are in both maps: 86% of the times in view agree within 0.5 seconds, rank correlation 0.94.
- Where OpenStreetMap shows nothing for the driver in Cambridge, the city's data has a painted stop line in 36% of the cases.
- Crash records (MassDOT, 2021 to 2025): at 30 junctions without a signal where police noted an obstructed view, the median time in view for two cars at 25 mph is 1.53 seconds, at 135 with only inattention noted 1.95 seconds. The difference could be chance (95% interval from -0.75 to +0.10 seconds, p = 0.053).
- 58 numbers of the notebook's tables were counted again with the code of the page and agree.
- 600 pairs of streets drawn at random were computed a second time with separately written code (`code/check_600_corners.py`): 590 agree within 0.1 seconds. The other 10 have 11 seconds of view or more and differ by up to 2.4 seconds, too far from the limits used here to change a result.
- 1,468 times in view were replayed from the packed files of the page: 1,458 differ by at most 0.05 seconds from the notebook, the others by up to 0.53.

## Read with care

- Only buildings block the view. Trees, parked cars, fences and hills are missing, so the real time is often shorter.
- The other road user keeps a steady speed and does not stop, even where a stop sign is on the map. People on foot are not included.
- Too late means that the car has not come to a stop before the point where the paths cross. It is not a crash risk.
- Outlines of buildings are real. Heights are real in Cambridge and invented in the other towns. Windows, colors, street widths and lane lines are drawn.
- The warning on the page is an idea, not a tested system. The one second is my choice.

## Files

| File | Contents |
|---|---|
| `data/corners.bin` | 14,331 pairs of streets at the 11,843 approaches: place, names, times in view for 5 car speeds and 5 crossing speeds, the lines of the two streets |
| `data/km/` | outlines of buildings and streets, one file for each square kilometer, loaded when needed |
| `data/roads.bin` | main streets, thinned, for the map of the whole area |
| `data/city.json` | street names, speeds, origin of the coordinates (Massachusetts state plane, EPSG:26986) |
| `js/core.js` | reads the files and does all the arithmetic |
| `js/scene.js` | the view through the windshield |
| `js/map.js` | the two maps |
| `js/app.js` | the drive, the settings and the chart |
| `code/pack_for_page.py` | turns the result files of the notebook into `data/` |
| `code/check_600_corners.py` | computes the times in view of 600 random pairs again from `data/`, with NumPy and Shapely |

## Notebook

`notebook/RAM_01_required_attention_boston.ipynb` does the whole count in Google Colab, in a few minutes and without a graphics card. It downloads all data itself. The copy here holds the output of the run of 25 December 2026.

## Credits and licenses

Buildings and streets: © OpenStreetMap contributors, ODbL 1.0. Building heights, second building map, signals and stop lines of Cambridge: City of Cambridge GIS, public domain. Crash records: Massachusetts Department of Transportation. Font: Overpass, SIL Open Font License 1.1 (`fonts/OFL.txt`).

"Required attention" is a term of Reimer, Angell, Noble, Mehler, Skrypchuk, Feit and Fitch: *From distraction to support: evolving perspectives on driver attention support and the case for a holistic, context-aware framework*, Transportation Research Part F 121, 2026, 103658, https://doi.org/10.1016/j.trf.2026.103658. This page is not their work and not connected with MIT.
