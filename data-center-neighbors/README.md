# Same megawatts, different neighbors

An interactive map of Northern Virginia with one dot for every person. Place a data center, drag it, or let the page look for an open lot nearby with fewer neighbors, and watch who lives next to it. Below the map: the same question for the whole country, for today's data centers and for the sites that a model from the Pacific Northwest National Laboratory (PNNL) places by 2035.

These are preliminary results, not peer reviewed. The counts say how many people live near a site. They do not say that anybody is harmed.

![A white data center on dark green land with 2,575 people within 500 meters drawn as pink dots](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/data-center-neighbors/**

Everything runs in the browser from the files in this folder. There is no server, no API key, no library and no map service. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`. The address keeps the place of the building, so it can be copied and sent.

## Results in short

| Question | Answer |
|---|---|
| Who lives near today's data centers? | About 820,000 people live within 500 m of at least one of 1,848 records in the PNNL atlas. Census blocks allow anything from 433,000 to 1.49 million. |
| Northern Virginia, 335 mapped buildings | 34,100 people within 500 m on real building outlines, 37,800 when spread evenly over census blocks. A building in Fairfax has on average 3.2 (outlines) to 3.5 (even) times the neighbors of one in Loudoun, 2.2 to 2.5 times without four buildings in Tysons. |
| 2035, 909 sites, close to today's markets | 379 people per site within 500 m. The cheapest places lower that by 37% (8% to 55%), a good lot within 2 km by 71% (64% to 79%). |
| Does the lot matter more than the region? | Not clear yet, by the rule written before the first run. The interval of the difference is above zero for the country with both ways of counting (14 to 65 and 6 to 54 points) and for Virginia with one (5 to 205). With the other it runs from -2 to 193. |
| How far does a site have to move? | With moves of up to 500 m the average falls from 379 to 200, with up to 2 km to 56, when each site takes the lot with the fewest neighbors. |

Intervals are 95% and come from drawing whole squares of 50 km, 2,000 times.

## How the page counts

| Step | Setting |
|---|---|
| People and homes | 2020 Census blocks, placed on real building outlines in Virginia (Microsoft) and stored on a grid of about 50 m |
| Distance | from the edge of the lot, 250, 500 and 1,000 m; a cell counts by the share of its 25 sample points inside |
| Open lot | at most 5% built up, one home, 5% water or wetland, 2% park, school or similar land, and no known data center |
| Good lot | tried every 100 m within 2 km; of the tenth with the fewest neighbors, the closest one |
| Area | the nine counties and cities of Northern Virginia; beyond their border only the nearest 1.5 km is counted |

Over PNNL's 69 sites for 2035 in this area the page's counts agree with the notebook's exact counts on building outlines (correlation 0.999, mean 0.5% lower). Over today's 335 buildings the page gives 243 people per building and the notebook 240.

## Read with care

- PNNL's sites for 2035 stand for regions, and PNNL advises against using single locations for local planning. The model keeps them within 0.8 km of developed land and does not count neighbors.
- The page cannot see zoning, owners, prices, grid capacity or slope, and it moves one site at a time. The notebook checks slope and gives every site a lot of its own. Over the 69 sites (578 people near each on average) the page's good lots have about 50 neighbors and the notebook's about 200. The findings and the button that moves all 69 use the notebook's lots.
- Neither tests the lots against PNNL's rules for flood risk, water service or fiber.
- The atlas comes from OpenStreetMap. It misses buildings, its sizes are outlines and not floor area, and it holds no megawatts. The title means the same building in another place.
- The counts are of residents. People who only work or study near a site are missing, and so are the people near the power plants behind the electricity.
- Nursing homes are missing because the federal server refused the request during the run.
- The dots are random inside squares of about 50 m. They are not addresses.

## Files

| File | Contents |
|---|---|
| `data/existing_sites.csv` | One row per data center of today: place, county code, outline in m2, people and homes within 250, 500 and 1,000 m. `people_inside_*` counts whole blocks only, `people_touched_*` every block touched: the lowest and the highest answer the blocks allow. `people_500_outlines` and `homes_500_outlines`: the 335 buildings of Northern Virginia counted on real building outlines, as on the map |
| `data/sites_2035.csv` | PNNL's sites in all 20 futures (4 growth levels, 5 settings; `rule` 0 is the cheapest places, 100 today's markets) with people and homes within 250 and 500 m |
| `data/good_lots.csv` | High growth sites as placed, on a good lot nearby and on the best lot nearby, with people within 500 m counted on built-up land, spread evenly, and on building outlines (Virginia) |
| `data/findings.txt` | The notebook's own summary of the run |
| `data/ground.json` | The grid of Northern Virginia: people, homes, built-up share, water and wetland, parks and similar land, data centers |
| `data/places.json` | Outlines of today's data centers, the 69 sites and their good lots, substations, power lines, public schools, county lines, place names |
| `data/country.json`, `data/results.json`, `data/sums.json` | The country map and the numbers behind the charts |
| `notebook/DC_01_neighbors.ipynb` | The notebook that made the counts, for Google Colab, without any key |
| `js/` | `ground.js` counts and searches, `scene.js` draws in WebGL 2, `app.js` runs the map, `charts.js` and `country.js` draw the rest |

Sources and licenses are in `LICENSES.txt`.

Omid Mansourihanis, Texas Tech University, 2026.
