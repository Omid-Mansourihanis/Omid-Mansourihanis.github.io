# Draw a neighborhood

A map of Chicago that answers a drawn line. Draw the edge of a neighborhood, and the line turns thick where the census blocks on its two sides are designed differently and stays thin where they are alike.

These are preliminary results, not peer reviewed. The index behind them is in a manuscript under review, written with Ali Soltani.

![Hyde Park's buildings in black inside an orange line that is thick along the parks on the south and west and thin on the north](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/draw-a-neighborhood/**

Everything runs in the browser from the files in this folder. There is no server, no API key, no library and no map service. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. Copy link gives an address that opens with the same line drawn.

## Results in short

How the official community areas do against 200 lines of the same shape put down elsewhere in Chicago:

| Official line | Block design changes more than at |
|---|---|
| Woodlawn | 95 of 100 |
| Hyde Park | 91 of 100 |
| Lower West Side | 88 of 100 |
| Lincoln Park | 68 of 100 |
| Lincoln Square | 66 of 100 |
| Kenwood | 25 of 100 |
| Logan Square | 7 of 100 |

Hyde Park's line is thick along the Midway and Washington Park and thin along E Hyde Park Blvd, its border with Kenwood.

## How a line is read

| Step | Setting |
|---|---|
| Scores | seven qualities per census block, 0 to 100, after *Responsive Environments* (Bentley and others, 1985): permeability, variety, legibility, robustness, richness, visual appropriateness and personalization; 38,586 land blocks |
| Drawing | moved to the nearest street block edges, trading a little area for a short, clean line |
| Two sides | every 150 feet, the average of the blocks within 1,320 feet (a five-minute walk) inside and outside, nearer blocks counting more |
| Gap | the difference on each quality in standard deviations, then the root mean square of the seven |
| Thickness | the rank of that gap among 5,000 Chicago streets |
| Whole line | its mean rank against 200 lines of the same shape put down at random places in the city |
| The blocks' own line | the strongest closed edge within 1,000 feet of the drawn one, found with a minimum cut |

**Block groups.** Housing, income and building age are published by census block group, so some scores jump at block group borders. Ranked against all streets, those borders came out 15 to 21 points higher than other streets. On permeability and legibility, which hold no block group data, they came out between 2 points lower and 5 points higher. A street on such a border is therefore ranked only against other streets on such borders.

## Read with care

- The page says where the blocks change. It does not say where a neighborhood ends.
- Parks, rail yards and airports score low because the scores describe built fabric, so a park edge reads as thick. The panel says when a park is on one side.
- Variety is the mix of housing types, incomes, and race and Hispanic origin, plus the settlement class. No national source records land use for every block, so it does not measure mixed use. It can be left out.
- Scores are stored in 254 steps per quality, which moves a score by at most 0.2 points.
- The twelve blocks of Chicago that lie in DuPage County have no score.
- The buildings are from 2015 and the blocks from 2020. Building ages and heights are missing for some buildings.

## Data in this folder

| File | Contents |
|---|---|
| `data/scores.json` | Seven scores per block: lowest and highest value of each quality, and one byte per block and quality (255 for none) |
| `data/chicago.json` | The borders of 38,816 census blocks with their streets, the community areas, and per block the share of park, the buildings, their coverage, stories and age |
| `data/g_*.json` | About 813,000 building outlines in cells of 8,000 feet, four cells to a file |

The number streams are packed as variable-length integers, compressed with deflate and written in base64. `readCity` in `core.js` and `cell` in `app.js` read them. Coordinates are in feet, Illinois State Plane East (EPSG:3435), counted from 1091000, 1813500.

## Code

| File | What it does |
|---|---|
| `core.js` | Reads the data, moves a drawing to the streets, and does all the statistics. It also runs in Node |
| `app.js` | The map, the drawing, and the panel |
| `style.css`, `fonts.css` | The look; Big Shoulders and Libre Franklin are built in |

## Sources and licences

- Census blocks and community areas: U.S. Census Bureau (2020) and City of Chicago, through [cmapgeo](https://github.com/CMAP-REPOS/cmapgeo), Copyright (c) 2023 Chicago Metropolitan Agency for Planning, MIT License.
- Building footprints and street center lines: [City of Chicago](https://github.com/Chicago), Copyright (c) 2013 City of Chicago, MIT License.
- Neighborhood names, zoning (for parks) and stations: City of Chicago, through [Chicago Cityscape](https://github.com/ChicagoCityscape/gis-data), CC0.
- Fonts: Big Shoulders and Libre Franklin, SIL Open Font License 1.1.

The full licence texts are in `LICENSES.txt`.
