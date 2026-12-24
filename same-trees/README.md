# Same trees, other corners

An interactive map of Bogotá with one yellow dot for each of the 13,336 trees and shrubs that the city has planted since 2021. Move them to better corners of the same localities, plant trees of your own, and see what a model of urban nature and mental health makes of it. Below the map: who gains, how the answer changes with the guesses behind the model, what it costs to spread the trees, how much room there is, and what the felled trees take away.

These are preliminary results of a model, not peer reviewed. They say how many cases of depression would be prevented if greener surroundings prevent depression in Bogotá as they seem to elsewhere. Nobody has shown that yet.

![A map of Bogotá in shades of plum with thousands of yellow dots, one for every planted tree](preview.jpg)

## Live page

**https://omid-mansourihanis.github.io/same-trees/**

Everything runs in the browser from the files in this folder. There is no server, no API key, no library and no map service. To try it locally, serve this folder with any static server (for example `python -m http.server`) and open `http://localhost:8000`.

## Results in short

| Question | Answer |
|---|---|
| What may the 13,336 trees do, once grown? | Prevent 205 cases of depression (64 to 358) with the map of people ever diagnosed, 266 (83 to 466) with the map of people at risk in a screening. |
| And at better corners of the same localities? | 1,048 (327 to 1,833) and 1,544 (481 to 2,703), so 5.1 and 5.8 times as many. |
| How much of that rests on one guess? | A good part. Many of the city's trees stand on green ground, where a satellite hardly sees a new tree. If a tree on grass counted in full, it would be 2.2 and 2.4 times. |
| Corner or locality? | The corner. Over 24 versions of the model, better corners explain 74% to 96% of what could be gained. The rule was written before the first run. |
| What does it cost to choose for estrato 1 and 2, the poorest? | 9% of the cases of the best plan (ever diagnosed) or 1% (at risk). |
| Are two new trees enough for one felled? | For the place alone, yes in 2025 for the whole city and most localities. Size and time are not counted. |

Intervals are 95% and come from the effect size of the study behind the model. They leave out the other guesses.

## How the page counts

The numbers of the plans and all charts come from the tables of the notebook. InVEST 3.21.0 itself repeated six plans and agreed within 0.4%.

The trees you plant are weighed by the page, from pictures with 20 m pixels. Done this way, the better plans come within about 2% of the notebook and the trees as planted 19% too high, because many of those stand on green ground, where a coarse picture is too kind.

Tree *i* is the same tree in every plan. Each planted tree is paired with a corner so that the trees travel as little as possible. This is a drawing and changes no result.

## Read with care

- The effect comes from studies that observed people elsewhere. It may have other causes, and it may be weaker or stronger in Bogotá.
- Depression is known by estrato and not by block.
- The city plants for other reasons too: river banks, shade, habitat, replacement. 28% of its spots are not on a mapped sidewalk, median or park.
- Room for a tree is judged from maps, without pipes, cables, driveways or shop fronts. For trees that you plant, the page does not check it at all.
- The size of the felled trees is unknown, and the list of felled trees may have gaps. Some planted records are shrubs.

## Files

| File | Contents |
|---|---|
| `data/safe_plan_corners.csv` | 13,336 corners that do well in all 24 versions of the model: position, kind of ground, locality, sector, share of people in estrato 1 and 2, greenness within 300 m, cases per 1,000 trees |
| `data/plans.csv`, `data/worlds_24.csv`, `data/felled_and_planted.csv` | The plans, the 24 versions, and felled against planted by locality |
| `data/findings.txt` | The notebook's own summary of the run of 24 December 2026 |
| `data/layers.png` | 20 m pixels, UTM zone 18 north. Red and green: cases per 1,000 trees on pavement (ever diagnosed, at risk). Blue: adults per hectare where people live |
| `data/green.webp`, `data/trees.bin`, `data/page.json` | Greenness, the place of every tree in every plan, and the numbers behind the charts |
| `code/build_data.py` | Turns the notebook's results into the files of this page |
| `notebook/BOG_01_same_trees.ipynb` | The notebook that made the results, for Google Colab, without any key |

Sources and licenses are in [LICENSES.txt](LICENSES.txt).
