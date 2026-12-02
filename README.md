# Biota · Creature Observatory

Biota runs entirely in the browser. Creatures move continuously across a fixed map rendered with Canvas 2D, and each creature has its own feedforward neural network. The default scenario, **Blackberry Valley**, starts with 12 creatures.

## GitHub Pages

Open the simulator at [mathiasfk.github.io/sim-creatures](https://mathiasfk.github.io/sim-creatures/).

The **GitHub Pages** workflow publishes `main` to the site root on every push. The publishing source under **Settings → Pages** is **GitHub Actions**.

Each pull request opened against `main` from a branch in this repository gets a preview at `https://mathiasfk.github.io/sim-creatures/previews/pr-N/`, where `N` is the pull request number. Pushes to the branch update the preview. After the pull request is merged or closed, the next deployment removes its preview and link. Find the links in the workflow run summary or in the [preview index](https://mathiasfk.github.io/sim-creatures/previews/).

## Run locally

From the repository root, start a static file server with Python 3.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open the [local simulator](http://127.0.0.1:8765) in a modern browser. The project uses native JavaScript modules and loads the map over HTTP.

## Map and controls

The map fills the browser window below the header. Use the **Scenario** selector to switch scenarios. **Pause** and **Play** control playback at 24 steps per second. **Step** pauses and advances exactly one step. **Reset** recreates the current scenario with the same seed. Blackberry Valley starts running, and the other scenarios start paused.

Drag to pan. Use the mouse wheel or the **+** and **−** buttons to zoom. **Fit map** brings the entire map into view. With the map focused, the arrow keys pan and Space pauses or resumes playback.

## Inspect a creature

Click a creature on the map or open **Inspector** in the header and choose a creature from the list. The inspector opens as a modal over the map. Close it with **Esc**, the close button, or a click outside it. **Follow creature** keeps the camera centered on the selected creature.

- **Status** shows hunger, thirst, and sleepiness after the creature acts, along with its last decision and the result.
- **Sensors** shows the readings used to choose the action. These include vision by ray, food scent at the left and right probes, trail scent ahead and on both sides, and hearing on both sides. With **Creature sensors** enabled, a dashed circle marks hearing range, lines show vision rays, and purple dots mark scent samples.
- **Neural network** shows eight hidden neuron activations, six outputs, and the normalized commands. Select a neuron to inspect each connection's contribution and the bias. In the diagram, color indicates the sign and line thickness indicates magnitude.
- **Scent trails**, under **Map layers**, highlights tiles that creatures crossed. The color identifies the creature that left the trail, and the highlight fades over 18 seconds.

## Reproducible scenarios

| Scenario | What to watch |
| --- | --- |
| Blackberry Valley | Twelve creatures share water, fruit, and trails. |
| Searching for Food | Amora starts six tiles from the fruit, beyond visual range. Scent guides her turn. She eats at step 73, reducing her hunger and stopping the fruit's scent. |
| Water at the Shore | The center vision ray detects water before Amora is close enough to drink. She approaches the shore and drinks at step 27. |
| Time to Rest | Amora starts at 96% sleepiness. She stops to rest, recovers, and starts moving again. |
| Following a Scent Trail | Anil leaves a trail that ends at his location. Amora approaches the trail while Anil is beyond her visual and hearing range. The scent trail layer starts enabled. |

## Terrain and decisions

`data/world.json` defines the 44 × 30 tile map. Creatures can cross grass (`g`) and dirt (`.`). Food grows on grass. Water (`~`) blocks movement, and creatures can drink at the shore. The simulation tracks food availability, regrowth, and scent deposits separately from terrain. Food regrows 24 seconds after consumption.

In `src/engine.mjs`, every creature samples the same world state before acting. The network uses hand-tuned weights and a tanh hidden layer. It produces turn and speed commands and scores four actions: eat, drink, rest, and keep moving. The engine executes the highest-scoring action and records the result in the same step. If two creatures try to eat the same fruit, the first consumes it and the second records a failed attempt. Creatures ignore their own scent trails and footsteps.

The renderer in `src/render.mjs` builds a static terrain image. The `terrainArt` function receives a tile's type, position, and four neighbors, so a tileset can replace the procedural artwork. The interface and controls are in `src/app.mjs`.

## Run tests

With Node.js 18 or later, run the test suite from the repository root.

```sh
node --test tests/*.test.mjs
```

The tests cover the four behavior scenarios, scent trail readings and expiration, hearing at different speeds and distances, food regrowth, corner and boundary collisions, competing attempts to eat the same fruit, and deterministic resets. The trail test compares two runs that differ only in whether Anil's initial scent deposits are present.
