# Read a neighborhood

Every census block of Chicago in five levels, from light to dark blue, on seven urban design qualities. Pick one of the 77 community areas or draw a line around any place. The buildings inside the line stand up as a plain model, and the page gives the place one overall index, its rank in the city, and seven small maps side by side.

These are preliminary results, not peer reviewed. The index behind them is in a manuscript under review, written with Ali Soltani.

![Hyde Park inside an orange line, its blocks colored from light to dark blue by level. Beside it, the overall index: level 4 of 5](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/read-a-neighborhood/**

Everything runs in the browser from the files in this folder. There is no server, no API key and no map service. The page needs WebGL 2 and shows a still picture without it. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. The address follows the place on screen, for example `#hyde-park` or `#chicago`.

## Results in short

Average score of the blocks in each area, its level, and its rank among the 77 community areas:

| Area | Overall score | Level | Rank | Highest on | Lowest on |
|---|---|---|---|---|---|
| Bridgeport | 50.6 | 5 | 1 | richness (1st) | legibility (46th) |
| Logan Square | 49.8 | 5 | 6 | visual appropriateness (1st) | robustness (45th) |
| Hyde Park | 49.0 | 4 | 22 | permeability, visual appropriateness (2nd) | personalization (58th) |
| Kenwood | 47.2 | 3 | 38 | robustness (9th) | personalization (60th) |
| Woodlawn | 46.0 | 2 | 52 | legibility (16th) | personalization (69th) |
| Loop | 43.7 | 1 | 69 | legibility (1st) | personalization (77th) |

## How it is read

| Step | Setting |
|---|---|
| Scores | seven qualities per census block, 0 to 100, after *Responsive Environments* (Bentley, Alcock, Murrain, McGlynn and Smith, 1985) |
| Blocks that count | 35,628. Left out are blocks that are at least half park and blocks where buildings cover less than 3 percent of the land; a switch puts them back |
| Level of a block | five equal groups of the blocks that count; level 5 is the highest fifth |
| Overall | the mean of the seven qualities, each with the same weight; Variety can be left out |
| Index of a place | the mean of its blocks |
| Level of a place | how many of the 77 community areas it scores higher than, in five equal steps |
| Drawing | the line moves to the nearest street block edges |

What each quality counts, as in the manuscript:

| Quality | Counts |
|---|---|
| Permeability | block area, perimeter and compactness, intersection and street density, building coverage |
| Variety | mix of housing types, incomes, and race and Hispanic origin; settlement class |
| Legibility | building height, block compactness, distance to the nearest school and hospital |
| Robustness | mix of building ages and housing types, number of buildings, owner and renter households |
| Visual appropriateness | block compactness (two measures), buildings of one age, median building size |
| Richness | building height, coverage, mean size and density of buildings, mix of housing types |
| Personalization | density and number of buildings, mix of housing types, share of owners |

## Read with care

- A higher level does not mean a better neighborhood. The index counts what open data can show about blocks, not how people feel there.
- The community areas are close together: their overall averages run from 41.9 to 50.6 out of 100. Neighbors in the ranking can differ by a tenth of a point.
- Variety does not measure mixed use. No national source records land use for every block.
- Housing, income and building age are published by census block group, so blocks of one group share those values.
- Some inputs serve more than one quality. The mix of housing types is in four of the seven.
- Building outlines are from 2015 and blocks from 2020. Heights are the number of stories times about 12 feet. About 15 percent of the buildings over 700 square feet have no story count and take one from similar buildings nearby.
- Twelve blocks of O'Hare lie in DuPage County and have no score.

## Data in this folder

| File | Contents |
|---|---|
| `data/scores.json` | Seven scores per block in two bytes each: the high bytes of all, then the low bytes (65535 for none), with the lowest and highest value of each quality |
| `data/chicago.json` | The borders of 38,816 census blocks with their streets, the community areas, and per block the share of park, the buildings, their coverage, stories and age |
| `data/c_*.json` | Building outlines with heights, in cells of 8,000 feet |

`chicago.json` and the `c_*.json` files are those of [Lift a neighborhood](../lift-a-neighborhood/). `scores.json` is finer than there: with one byte a score, up to 8 percent of the blocks fell into the level next to their own. The number streams are compressed with deflate and written in base64. Coordinates are in feet, Illinois State Plane East (EPSG:3435), counted from 1091000, 1813500.

## Code

| File | What it does |
|---|---|
| `core.js` | Reads the data and moves a drawing to the streets; the same file as in [Draw a neighborhood](../draw-a-neighborhood/) and Lift a neighborhood |
| `map.js` | Draws the map and the model in plain WebGL 2, only when something changes |
| `app.js` | The page: levels, areas, small maps, drawing, the panel |
| `earcut.js` | Triangles for the polygons (Mapbox) |
| `fonts.css` | Big Shoulders and Libre Franklin, built in |

Blue is for scores only. The line is orange, never red, and levels are numbers, never letters: red lines and letter grades already mean something on a map of Chicago neighborhoods.

## Sources and licences

- Census blocks and community areas: U.S. Census Bureau (2020) and City of Chicago, through [cmapgeo](https://github.com/CMAP-REPOS/cmapgeo), Copyright (c) 2023 Chicago Metropolitan Agency for Planning, MIT License.
- Building footprints and street center lines: [City of Chicago](https://github.com/Chicago), Copyright (c) 2013 City of Chicago, MIT License.
- Zoning (for parks): City of Chicago, through [Chicago Cityscape](https://github.com/ChicagoCityscape/gis-data), CC0.
- earcut: Copyright (c) 2016 Mapbox, ISC License.
- Fonts: Big Shoulders and Libre Franklin, SIL Open Font License 1.1.

The full licence texts are in `LICENSES.txt`.
