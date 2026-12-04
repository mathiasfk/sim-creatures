# Biota · Creature Observatory

Biota runs entirely in the browser. Creatures move across a map rendered with Canvas 2D, respond to their senses through individual neural networks, and can have offspring. **Blackberry Valley** starts with 12 adults and the population changes as creatures are born and die.

## GitHub Pages

Open the simulator at [mathiasfk.github.io/sim-creatures](https://mathiasfk.github.io/sim-creatures/).

The **GitHub Pages** workflow publishes `main` to the site root on every push. The publishing source under **Settings → Pages** is **GitHub Actions**.

Each pull request opened against `main` from a branch in this repository gets a preview at `https://mathiasfk.github.io/sim-creatures/previews/pr-N/`, where `N` is the pull request number. Pushes to the branch update the preview. After the pull request is merged or closed, the next deployment removes its preview and link. The deployment adds or updates one preview comment in each published PR discussion. The deployment summary links to the [preview index](https://mathiasfk.github.io/sim-creatures/previews/).

**Pages preview signal** records pull request changes without checking out code or receiving repository permissions. The default-branch **GitHub Pages** workflow then queries GitHub for open same-repository PRs and exports their static files; it never runs PR code or reads artifacts from the signal. Forks do not get previews. To refresh manually, run **GitHub Pages** on `main` from the Actions tab.

## Run locally

From the repository root, start a static file server with Python 3.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open the [local simulator](http://127.0.0.1:8765) in a modern browser. The project uses native JavaScript modules and loads the map over HTTP.

## Map and controls

The map fills the browser window below the header. Use the **Scenario** selector to switch scenarios. **Pause** and **Play** control playback. Use **»** to cycle through **1×**, **2×**, and **3×** (24, 48, and 72 steps per real second). All speeds run the same simulation steps; on a busy device the clock can fall behind instead of skipping steps. **Step** pauses and advances exactly one step at any speed. **Reset** recreates the current scenario with the displayed seed (initially 42). The shuffle button starts a run with a new random seed; select the number next to it to enter a specific seed. Switching scenarios keeps the selected seed. In Blackberry Valley and River Crossing, open **Experiment** in the seed dialog to choose **Standard**, **Hybrid**, or **From scratch** founders. The same seed keeps the map, fruit and starting orientations and needs the same across modes. Hybrid resamples about 30% of the eligible steering weights; From scratch samples the whole network with weights scaled to the number of incoming connections. The shuffle button and Reset keep the chosen mode and the scenario’s chosen population. In **Experiment**, type an **Initial population** or adjust it with **−** and **+** (1–64). **Apply and reset** starts a new run with those settings. With the same seed and founder mode, the founders shared between counts retain their starting positions, genotypes and needs; fruit placement and ripeness are unchanged. River Crossing always starts all founders on the west bank. Guided scenarios use their usual founders. Blackberry Valley and River Crossing start running; the guided scenarios start paused.

Drag to pan. Use the mouse wheel or the **+** and **−** buttons to zoom. **Fit map** brings the entire map into view. With the map focused, the arrow keys pan and Space pauses or resumes playback.

## Inspect a creature

Click a creature on the map or choose one in **Inspector**. **Follow creature** centers the camera on the current selection. If that creature dies, the camera stops following and the inspector retains its final state. **Play**, **Pause**, and **Step** are also available inside the inspector.

- **Status** groups health and the life cycle, the four needs, reproduction, and the last decision. It shows the most severe source of damage observed in the step, the reason a creature cannot mate, the network's proposal, the action taken, and progress for timed activities.
- **Sensors** shows the inputs used in that decision, including intestinal pressure, reproductive readiness and drive, mating recovery, directional waste scent, and separate corpse vision and scent. **Creature sensors** draws the selected creature's hearing range, vision rays, and scent probes.
- **Network** opens on the complete graph of 68 nodes and 867 connections. Hover, focus, or tap a node to read its label and activation. **All** shows every connection. Choose a node in the graph or in **Connections** to highlight its links, and use **Clear** to restore the overview. Width represents absolute weight, color represents its sign, and glow follows contribution or activation magnitude. **Full graph** adds all labels. Use **+** to zoom, scroll or use arrow keys to move around the enlarged graph, and choose **Fit graph** to see the whole circuit again.
- **Numerical details** shows the selected node's signed weights, contributions, bias, sum, and activation. **What if one input were zero?** compares the outputs and commands from the same recorded decision with one sensor set to zero. It leaves the world state as recorded.
- **Genetics** shows the input-to-hidden and hidden-to-output weight matrices and separate bias strips. Both use the same fixed scale from −10 to +10. Hover, focus, or tap a cell for its source, destination, and exact weight. Arrow keys move between cells. The display uses the same node and locus IDs as the graph and stays fixed as the selected creature takes steps.
- **Scent trails** colors tile crossings by creature for 18 seconds. Waste deposits have their own map marker. Activity icons above each creature show eating, drinking, sleeping, mating, and pooping, with a progress ring for the current activity. The red blackberry markers shrink with the remaining portion.

## World statistics

Open **World statistics** from the toolbar. The population chart changes at births and deaths. The food chart sums ripe, unreserved portions, so a half portion counts as 0.5 blackberry. Move the cursor over either time chart, tap a point, or use the shared simulated-time slider to read the values for that step. The **Causes of death** bars show cumulative deaths up to the selected step, with each bar sized by its share of the total. The history starts at step zero, records even while the dialog is closed, and starts fresh on **Reset** or a scenario change. Older population and food samples are summarized when the history reaches its storage limit. Death counts remain exact at each selected step.

## Reproducible scenarios

| Scenario | What to watch |
| --- | --- |
| Blackberry Valley | Twelve adults begin with distinct seeded genomes. Watch the population, parent IDs, and generations change. |
| River Crossing | Twelve founders start on the west bank, with fruit on both sides and a single two-tile-wide land passage. The map counts first arrivals and births on the east bank. Inspector → Status shows birth bank, crossings, first crossing time, generation, and parents. |
| Searching for Food | Scent guides Amora from outside visual range. Eating starts at step 73, reaches 50% at 97, and finishes at 121. |
| Water at the Shore | The center ray detects water before Amora reaches the shore. Drinking starts at step 27, reaches 50% at 45, and finishes at 63. |
| Time to Rest | Amora starts at 96% sleepiness. Rest starts at step 1 and finishes at 130, when sleepiness reaches 18%. Amora moves again on step 131. |
| Following a Scent Trail | Amora follows Anil's trail while he is beyond sight and hearing range. At step 75 she is at approximately (17.83, 8.53), within 0.03 tiles of the trail's center line. |
| Corpse Nearby | A skeleton starts to the left of the observer. Open **Sensors** to compare the directional vision and scent readings, then step to watch the creature steer away. |
| Two Parents | Two well-fed adults start mating at step 1, reach 50% at 37, and produce one juvenile at 73. The juvenile first acts at step 74. |
| Social Trail · High Drive | Amora starts at (12.50, 9.80) with high drive. She approaches a trail at y = 8.50, reaching (17.40, 8.52) after three seconds. |
| Social Trail · Recovery | With the same genome, initial pose, and trail, Amora starts in mating recovery and moves away, reaching (13.09, 14.64) after three seconds. |

## Simulation rules

`data/world.json` defines the 44 × 30 map. Circular bodies cross grass and dirt, and can drink at the edge of water. The engine samples all creatures before applying that step's activities or movement. Living creatures keep at least 0.92 tiles between their centers where possible. Movement checks nearby live bodies, including newborns, and can shorten the proposed step or shift sideways on walkable ground. Creatures that start overlapped can move sideways or apart. Movement priority reverses each step. The network proposes an action, and the engine checks reach, availability, and any ongoing activity. For contested fruit, the nearest claimant wins, with lower IDs breaking ties. Eating takes two seconds, drinking takes one and a half, and sleeping lasts three to twelve seconds. Ripe fruit lasts 120 simulated seconds. In the valley, initially ripe fruit starts at staggered ages to avoid expiring all at once. Fruit that is eaten or expires regrows on the same tile after 24 seconds. An ongoing meal can finish after expiry; if interrupted, the uneaten portion only remains available if it has not expired.

Hunger, thirst, sleepiness, intestinal pressure, and health stay on a 0–1 scale. Pressure rises by 0.0022 per simulated second and by 0.52 per whole portion digested. Needs above 72% drain health quadratically. Health slowly recovers when all needs are at or below 40% and the creature is clear of damaging exposure. A creature dies when it reaches its genetic lifespan or runs out of health. The death record gives old age or the biggest source of damage in the final step.

Each death leaves a skeleton that fades over 40 simulated seconds. Starting on the following step, living creatures within 1.3 tiles take damage that falls linearly with both distance and time. Overlapping bodies share a cap of seven health points per second. Body exposure is tracked alongside waste exposure and other damage sources in the Inspector. Corpses have a separate visual channel on each of the three rays and cannot be seen through water. Three directional scent probes detect decay within 3.5 tiles of each probe, without line-of-sight filtering; the signal decreases with distance and age. Both channels start on the step after death and disappear when the corpse decomposes. Founders have initial avoidance weights, but movement still depends on the inherited network, not a fixed avoidance rule.

**Poop** is one of the neural network's action outputs. A creature can commit to the one-second action at or above 24% pressure. Completing it relieves up to 72 points of pressure and leaves one deposit. An interruption gives neither relief nor a deposit. The deposit persists if its owner dies. Its intensity falls with distance and over 40 simulated seconds. Left, front, and right waste sensors sample within 3.5 tiles of each probe. Damage affects other creatures within 0.85 tiles of the deposit and is capped at 5.5 health points per second across overlapping deposits. Deposits enter the sensory and damage calculations on the following step.

Creatures become adults at 15% of their genetic lifespan. To start mating, both adults need hunger below 40%, at least 78% health, and thirst and sleepiness below 72%. They must be free of activities and recovery, choose mating, and share a clear route within 1.35 tiles. Nearer pairs take priority, with IDs breaking ties. Mating takes three seconds. Both parents must keep hunger below 40% and health at or above 70% through birth, and the offspring needs a nearby spot on land with enough space.

Each successful birth raises both parents' hunger by 32 percentage points, thirst by 17, and sleepiness by 12, and starts a 30-second recovery. Even a parent with zero hunger at birth reaches at least 41.6% hunger by the end of recovery unless it eats during that time.

The network receives readiness, partner proximity, reproductive drive, and the fraction of recovery time remaining. Outside recovery, adult drive rises at up to 4.17 percentage points per simulated second at full health. The rate falls linearly with health, reaching zero at 80% and becoming negative below that. A successful birth resets drive. Genes can combine these states with trail, vision, and hearing inputs to change steering.

The version 3 genome stores 892 loci in a dense 43-to-17-to-8 network, with one locus for every weight and bias. The hidden layer uses tanh and the output layer is linear. Version 1 and version 2 genomes migrate by stable source and destination IDs. Added loci start at zero; the defecation action remains unavailable to migrated version 1 genomes until its output row gains a nonzero locus. Existing output values, decisions, colors, and lifespan are preserved. Skin color, iris color, and the four-to-eight-minute lifespan still come from the projection over the original locus set. Founders vary across the expanded genome. Offspring inherit each locus from either parent with equal probability. Mutation defaults to 1% per locus with offsets up to ±0.09. Terrain and scenario setup use a separate random stream from inheritance.

`src/engine.mjs` advances the world, `src/network.mjs` defines genomes and runs the neural network, and `src/render.mjs` draws the map. `src/network-view.mjs` and `src/genetics-view.mjs` present the circuit and genome. `src/world-stats.mjs` collects and displays world history.

## Social and waste calibration

```sh
node scripts/calibrate.mjs --social 42 17 73 11 101
```

The guided runs report coordinates once per second. The paired social scenarios start 1.30 tiles from the trail. After three seconds, high drive brings the creature within 0.02 tiles, while recovery takes it 6.14 tiles from the trail. With high drive and the trail removed, it ends 3.47 tiles from where that trail would have been. Placing waste directly on the high-drive route at (14.80, 8.55) leaves the creature 0.08 tiles from the deposit at its closest point and reduces health to 98.64%.

The waste assay places a deposit beside the initial route and repeats it with five seeded founder genomes. With their original H10-to-turn weight, all five pass 1.80–1.83 tiles away. Setting only that weight to zero brings every variant inside the damage radius, with 17–23 exposed steps. Reversing its sign brings them within 0.005–0.041 tiles of the deposit and results in 23 exposed steps per variant. The script reports trajectories, closest distances, and health for the clean route and all three waste conditions.

## Valley calibration

Run the matched-seed experiment with Node.js.

```sh
node scripts/calibrate.mjs 600 42 17 73
```

Each trial uses the same terrain, founder genomes, starting positions, needs, and initial fruit as its paired control. The control keeps recombination and changes the mutation rate to zero.

Before corpse perception was added, all three populations survived 10 simulated minutes with the default 1% mutation rate.

| Seed | Births | Alive at 10 min | Peak population | Deaths from body exposure |
| --- | ---: | ---: | ---: | ---: |
| 42 | 95 | 38 | 42 | 8 |
| 17 | 115 | 47 | 49 | 6 |
| 73 | 154 | 76 | 76 | 4 |

Seed 73 reached its peak at the end of the run. These runs measure the population over a fixed window. Long-term equilibrium remains undetermined.

### Historical mutation comparison

The ten-minute runs below used the earlier rules, before the stricter hunger limit, body separation, and exposure to bodies were added.

| Seed | Mutation | Births | Waste deposits | Matured offspring | Max generation | Alive at end / peak | Deaths by cause¹ | Mean age at death | Engine steps/s | p95 near peak |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| 42 | 1% | 284 | 389 | 218 | 13 | 213 / 213 | 40 / 0 / 0 / 0 / 0 / 43 | 196.3 s | 318 | 12.50 ms |
| 42 | 0% | 494 | 497 | 392 | 13 | 367 / 367 | 61 / 14 / 0 / 0 / 0 / 64 | 200.5 s | 222 | 23.22 ms |
| 17 | 1% | 248 | 404 | 199 | 12 | 172 / 172 | 57 / 4 / 0 / 0 / 0 / 27 | 198.5 s | 432 | 10.31 ms |
| 17 | 0% | 362 | 455 | 276 | 12 | 286 / 286 | 42 / 2 / 0 / 0 / 0 / 44 | 216.4 s | 253 | 18.27 ms |
| 73 | 1% | 283 | 466 | 228 | 12 | 205 / 205 | 44 / 7 / 0 / 0 / 1 / 38 | 204.8 s | 389 | 11.89 ms |
| 73 | 0% | 421 | 476 | 331 | 14 | 321 / 321 | 51 / 9 / 0 / 0 / 0 / 52 | 200.9 s | 265 | 19.80 ms |

¹ Thirst / hunger / sleep deprivation / bowel pressure / waste exposure / old age.

All six populations had births and waste deposits, and all survived to the end of the trial. The mutation runs produced fewer births than their matched controls over these ten minutes. The trial measures births over a fixed window. Long-term adaptation remains undetermined.

The engine was timed in Node.js 22.23.2 on arm64. The 95th percentile for engine steps at or above 90% of each run's peak population was at most 23.22 ms. A separate local Chrome run with the network open and 12 founders averaged 23.8 simulated steps/s. Browser rendering cost at larger populations was outside the engine measurement.

### Historical matched survival cohorts

```sh
node scripts/calibrate.mjs --cohorts 42 17 73
```

This assay also used the earlier rules. For each seed, the 12 founder genomes and the first 12 genomes born in generation 2 or later were placed into separate copies of the same map. Both groups started at age 72 seconds with matched positions, orientation, needs, and resources. Reproduction was disabled in both copies during the 120-second assay. Each group's 36 placements reuse its 12 genomes across three rotations of starting positions.

| Seed | Founder survivors / 36 | Descendant survivors / 36 | Mean time among founder deaths | Mean time among descendant deaths |
| --- | ---: | ---: | ---: | ---: |
| 42 | 26 | 24 | 90.7 s | 92.5 s |
| 17 | 21 | 26 | 98.3 s | 100.7 s |
| 73 | 27 | 28 | 91.0 s | 96.8 s |

The descendant cohorts had fewer survivors in seed 42 and more in seeds 17 and 73. The assay measures short-term survival with reproduction disabled. The mean time is calculated among creatures that died during the assay.

## Run tests

With Node.js 18 or later, run the test suite from the repository root.

```sh
node --test tests/*.test.mjs
```

The tests cover the guided scenarios, dense network calculations, stable genome migration, timed activities, fruit claims and regrowth, bounded exposure to waste and bodies, hunger limits for mating and birth, health-dependent drive, bilateral reproduction and recovery, body separation, deterministic inheritance and life events, and the statistics history.
