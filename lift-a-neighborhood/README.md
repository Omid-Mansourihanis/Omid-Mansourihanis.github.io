# Lift a neighborhood

A 3D model of Chicago. Pull a neighborhood up out of the city, like a piece of a wooden map puzzle, and see how tightly it is tied to the blocks around it. Threads run across its edge. A thread holds where the blocks on the two sides are alike and snaps where they differ.

These are preliminary results, not peer reviewed. The index behind them is in a manuscript under review, written with Ali Soltani.

![Hyde Park lifted out of a 3D model of Chicago. Threads to Kenwood, on the far side, are close together. Threads to Woodlawn, on the near side, are few](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/lift-a-neighborhood/**

Everything runs in the browser from the files in this folder. There is no server, no API key and no map service. The page needs WebGL 2 and shows a still picture without it. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. The address follows the piece on screen, so a copied link opens with the same one.

## Results in short

Official community areas against up to 200 pieces of the same shape cut elsewhere in Chicago:

| Piece | Easier to lift than | Threads that hold | Neighbor that holds it most |
|---|---|---|---|
| Loop | 98 of 100 | 17% | Near South Side, 16% |
| Woodlawn | 95 of 100 | 31% | South Shore, 43% |
| Hyde Park | 91 of 100 | 25% | Kenwood, 48% |
| Lower West Side | 88 of 100 | 32% | South Lawndale, 58% |
| Lincoln Park | 68 of 100 | 40% | Lake View, 55% |
| Lincoln Square | 66 of 100 | 45% | Albany Park, 74% |
| Kenwood | 25 of 100 | 55% | Oakland, 66% |
| Logan Square | 7 of 100 | 56% | Humboldt Park, 79% |

## How the edge is read

The statistics are those of [Draw a neighborhood](../draw-a-neighborhood/), with the same `core.js` and the same scores.

| Step | Setting |
|---|---|
| Scores | seven qualities per census block, 0 to 100, after *Responsive Environments* (Bentley and others, 1985) |
| Two sides | every 150 feet, the average of the blocks within 1,320 feet (a five-minute walk) inside and outside, nearer blocks counting more |
| Threads | up to 1,400 along the edge, the seven qualities in turn; none along water or the city limit |
| Breaking | the gap on that thread's own quality is ranked among 5,000 Chicago streets. The larger the gap, the sooner the thread snaps. Where the gap is smaller than at half of those streets, it never does |
| Whole piece | the mean rank of all seven qualities together, against up to 200 pieces of the same shape |
| Lean | the piece leans toward the side where more threads hold |
| Typical block | the street block closest to the average of its side of the edge |

Housing, income and building age are published by census block group, so a street on a block group border is ranked only against other streets on such borders.

## Read with care

- The page says where the blocks change. It does not say where a neighborhood ends, or that lifting out easily is good or bad.
- Parks, rail yards and airports score low because the scores describe built fabric, so a park edge lets go easily.
- Variety is the mix of housing types, incomes, and race and Hispanic origin, plus the settlement class. It does not measure mixed use. It can be left out.
- Building heights are the number of stories times about 12 feet. About 15 percent of the buildings over 700 square feet have no story count and take one from similar buildings nearby. Outlines are from 2015, blocks from 2020.
- Trees and lit windows are decoration. Six large cemeteries are drawn as green ground.
- For a typical block, the share built over and the floor area ratio count the land out to the middle of the streets.

## Data in this folder

| File | Contents |
|---|---|
| `data/scores.json` | Seven scores per block: lowest and highest value of each quality, and one byte per block and quality (255 for none) |
| `data/chicago.json` | The borders of 38,816 census blocks with their streets, the community areas, and per block the share of park, the buildings, their coverage, stories and age |
| `data/c_*.json` | Building outlines with heights, and the ground of every block after streets, alleys and water are cut out, in cells of 8,000 feet |
| `data/tall.json`, `data/water.json` | Buildings of eight stories and more for the skyline; rivers and lagoons |
| `data/floor.json` | Floor area ratio of every census block, in steps of 0.05 |
| `data/areas.json` | The comparison with pieces of the same shape, for the 77 community areas |
| `data/far.webp` | The whole model seen from above, used far from the camera |

The number streams are packed as variable-length integers, compressed with deflate and written in base64. Coordinates are in feet, Illinois State Plane East (EPSG:3435), counted from 1091000, 1813500.

## Code

| File | What it does |
|---|---|
| `core.js` | Reads the data and does the statistics. It also runs in Node |
| `piece.js` | Turns an area into a piece with threads, and names what lies across its edge. It also runs in Node |
| `engine.js` | Draws the model in plain WebGL 2: light, shadow, water, haze, threads |
| `app.js` | The page: pulling, cutting, the camera, the words |
| `earcut.js` | Triangles for the polygons (Mapbox) |
| `style.css`, `fonts.css` | The look; Federo and Alegreya Sans are built in |

## Sources and licences

- Census blocks and community areas: U.S. Census Bureau (2020) and City of Chicago, through [cmapgeo](https://github.com/CMAP-REPOS/cmapgeo), Copyright (c) 2023 Chicago Metropolitan Agency for Planning, MIT License.
- Building footprints and street center lines: [City of Chicago](https://github.com/Chicago), Copyright (c) 2013 City of Chicago, MIT License.
- Neighborhood names and zoning (for parks): City of Chicago, through [Chicago Cityscape](https://github.com/ChicagoCityscape/gis-data), CC0.
- Lakeshore: U.S. Census Bureau.
- earcut: Copyright (c) 2016 Mapbox, ISC License.
- Fonts: Federo and Alegreya Sans, SIL Open Font License 1.1.

The full licence texts are in `LICENSES.txt`.
