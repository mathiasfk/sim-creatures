import { createWorld, defaultInitialPopulation, MAX_INITIAL_POPULATION, stage, step, SCENARIOS, DT, MATE_COST, MATE_HUNGER_LIMIT, recoverySeconds, reproductiveBlocker, riverBank } from "./engine.mjs";
import { WorldView, drawCreature } from "./render.mjs";
import { NetworkView } from "./network-view.mjs";
import { GeneticsView } from "./genetics-view.mjs";
import { WorldHistory, WorldStatsView } from "./world-stats.mjs";
import { createPlayback } from "./playback.mjs";
import { DEFAULT_SEED, parseSeed, randomSeed } from "./seed.mjs";
const $ = (s) => document.querySelector(s);
const paths = {
  close: "M6 6l12 12 M18 6L6 18",
  stats: "M4 4v16h16 M8 15l4-5 4 2 4-6",
  scan: "M8 3H3v5 M16 3h5v5 M21 16v5h-5 M8 21H3v-5 M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  target:
    "M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0",
  fit: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  pause: "M8 5v14 M16 5v14",
  play: "M7 4l12 8-12 8z",
  "fast-forward": "M5 6l6 6-6 6 M13 6l6 6-6 6",
  step: "M5 5l10 7-10 7z M19 5v14",
  reset: "M4 5v5h5 M4 10a8 8 0 1 1 1 7",
  shuffle: "M3 6h2.5c2.25 0 3.6 1.15 4.7 2.75 M13.8 15.25c1.1 1.6 2.45 2.75 4.7 2.75H21 M17.5 14.5 21 18l-3.5 3.5 M3 18h2.5c6.5 0 6.5-12 13-12H21 M17.5 2.5 21 6l-3.5 3.5",
  rays: "M3 18l16-13 M3 18l18-5 M3 18l17 2",
  trail: "M3 17q4-9 9-6t9-7",
  hunger: "M4 17c0-7 3-11 15-12 0 10-4 14-12 13 M4 21l11-12",
  thirst: "M12 3s-7 8-7 12a7 7 0 1 0 14 0c0-4-7-12-7-12z",
  sleep: "M17 4a8 8 0 1 0 3 13A9 9 0 0 1 17 4z",
  bowel: "M6 19h12a3 3 0 0 0 0-6 3 3 0 0 0-2-5c0-2-1-3-3-4 0 2-2 3-4 4a3 3 0 0 0-2 5 3 3 0 0 0-1 6z",
  health: "M12 20C7 16 3 13 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 4-4 7-9 11z",
};
const scenarioLabels = {
  vale: "Blackberry Valley",
  river: "River Crossing",
  food: "Searching for Food",
  water: "Water at the Shore",
  rest: "Time to Rest",
  trail: "Following a Scent Trail",
  reproduction: "Two Parents",
  bodies: "Corpse Nearby",
  social: "Social Trail · High Drive",
  "social-recovery": "Social Trail · Recovery",
};
const engineLabels = {
  Fome: "Hunger",
  "Necessidade intestinal": "Bowel pressure",
  "Pressão intestinal": "Bowel pressure",
  "Exposição a resíduos": "Waste exposure",
  "Exposição a corpos": "Body exposure",
  "Impulso reprodutivo": "Reproductive drive",
  "Recuperação reprodutiva": "Mating recovery",
  "Fazer cocô": "Poop",
  "Fazendo cocô": "Pooping",
  "Evacuação concluída": "Finished pooping",
  "Evacuação interrompida": "Pooping interrupted",
  Sede: "Thirst",
  Sono: "Sleepiness",
  "Comida próxima": "Food in reach",
  "Água na margem": "At the shore",
  Oscilação: "Oscillation",
  Saúde: "Health",
  "Prontidão reprodutiva": "Reproductive readiness",
  "Proximidade de parceiro": "Partner proximity",
  Giro: "Turn",
  Velocidade: "Speed",
  Comer: "Eat",
  Beber: "Drink",
  Descansar: "Rest",
  Acasalar: "Mate",
  Continuar: "Keep moving",
  Aguardando: "Waiting",
  Adulto: "Adult",
  Jovem: "Juvenile",
  Morto: "Deceased",
  Velhice: "Old age",
  "Privação de sono": "Sleep deprivation",
  "Saúde esgotada": "Loss of health",
  "Pronto para o primeiro passo": "Ready for the first step",
  "Alimento consumido": "Finished eating",
  "Alimentação interrompida": "Eating interrupted",
  "Bebeu na margem": "Finished drinking at the shore",
  "Bebida interrompida": "Drinking interrupted",
  "Descanso concluído": "Finished resting",
  "Filhote nasceu": "One offspring born",
  "Acasalamento interrompido": "Mating interrupted",
  "Acasalamento interrompido por fome": "Mating interrupted by hunger",
  "Sem lugar para o filhote": "No safe space for offspring",
  Comendo: "Eating",
  Bebendo: "Drinking",
  Dormindo: "Sleeping",
  Acasalando: "Mating",
  "Em movimento": "Moving",
  Parado: "Stationary",
  "Passagem bloqueada": "Path blocked",
  "Outra criatura no caminho": "Blocked by another creature",
};
const reproductionStatus = {
  death: "Deceased",
  juvenile: "Juvenile",
  activity: "Busy",
  recovery: "Recovering",
  health: "Health below 78%",
  hunger: `Hunger at or above ${Math.round(MATE_HUNGER_LIMIT * 100)}%`,
  needs: "Critical thirst or sleepiness",
};
const sensorLabels = {
  Odor: ["Food scent", "Food scent"],
  Rastro: ["Trail", "Scent trail"],
  Resíduo: ["Waste", "Waste scent"],
  "Odor de cadáver": ["Corpse scent", "Corpse scent"],
  Som: ["Sound", "Footsteps"],
  Grama: ["Grass", "Vision · grass"],
  Terra: ["Dirt", "Vision · dirt"],
  Água: ["Water", "Vision · water"],
  Comida: ["Food", "Vision · food"],
  Criatura: ["Creature", "Vision · creature"],
  Cadáver: ["Corpse", "Vision · corpse"],
};
const directionLabels = { E: "L", C: "C", F: "F", D: "R" };
function engineLabel(name) {
  if (Object.hasOwn(engineLabels, name)) return engineLabels[name];
  const direction = name.slice(-1);
  const sensor = name.slice(0, -2);
  return sensorLabels[sensor]
    ? sensorLabels[sensor][0] + " " + directionLabels[direction]
    : name;
}
function icon(key) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[key] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
const loadMap = (name) => fetch(`./data/${name}.json`).then((r) => {
  if (!r.ok) throw Error(`Could not load the ${name} map`);
  return r.json();
});
const [map, riverMap] = await Promise.all([loadMap("world"), loadMap("river")]);
let w,
  history,
  selected = null,
  playing = true,
  speed = 1,
  seed = DEFAULT_SEED,
  founderMode = "standard",
  initialPopulations = {},
  tab = "status",
  networkView = null,
  geneticsView = null,
  populationKey = "",
  displayedTick = -1;
const view = new WorldView($("#world"));
const statsDialog = $("#world-stats");
const statsView = new WorldStatsView(statsDialog, engineLabel);
const playback = createPlayback(DT);
const speedButton = $("#speed");
const seedDialog = $("#seed-dialog");
const seedInput = $("#seed-input");
const seedError = $("#seed-error");
const founderExperiment = $("#founder-experiment");
const founderSelect = $("#founder-mode");
const populationInput = $("#initial-population");
const populationError = $("#population-error");
const populationMinus = $("#population-minus");
const populationPlus = $("#population-plus");
populationError.textContent = `Enter a whole number from 1 to ${MAX_INITIAL_POPULATION}.`;
function dataForScenario(scenario) {
  return scenario === "river" ? riverMap : map;
}
const founderHints = {
  standard: "The original hand-tuned network with small seeded variations.",
  hybrid: "Keeps the original drives and replaces about 30% of the weights feeding steering circuits.",
  random: "Random weights throughout. The founders may not survive long enough to reproduce.",
};
const scenarioSelect = $("#scenario"),
  individual = $("#individual"),
  details = $("#details"),
  inspector = $("#inspector"),
  canvas = $("#world");
for (const id of Object.keys(SCENARIOS))
  scenarioSelect.add(new Option(scenarioLabels[id], id));
const num = (v) => v.toFixed(2);
const bankLabel = (bank) => bank === "west" ? "West bank" : bank === "east" ? "East bank" : "Passage";
const specimen = (id) => "#" + String(id + 1).padStart(2, "0");
const rows = (entries) =>
  '<dl class="data-list">' +
  entries.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("") +
  "</dl>";
function updatePlay() {
  const live = $("#live");
  live.classList.toggle("paused", !playing);
  live.textContent = playing ? "Running" : "Paused";
  const label = playing ? "Pause" : "Play";
  for (const button of [$("#toggle"), $("#inspector-toggle"), $("#stats-toggle")]) {
    if (!button) continue;
    button.innerHTML = icon(playing ? "pause" : "play") + `<span class="control-label">${label}</span>`;
    button.setAttribute("aria-label", label);
    button.title = label;
  }
}
function setFollow(on) {
  view.follow = on;
  $("#follow").setAttribute("aria-pressed", String(on));
}
function refreshProfile() {
  const g = $("#portrait").getContext("2d");
  g.clearRect(0, 0, 60, 60);
  $("#follow").disabled = !selected || !!selected.death;
  $("#specimen").textContent = selected ? "SPECIMEN " + specimen(selected.id) : "CREATURE";
  if (selected) drawCreature(g, selected, 30, 30, 15, -0.4);
}
function syncPopulation() {
  const key = w.creatures.map((c) => c.id).join(",");
  if (key === populationKey) return;
  populationKey = key;
  if (selected?.death) setFollow(false);
  if (!selected) selected = w.creatures[0] ?? null;
  const options = w.creatures.map((c) => new Option(c.name, c.id));
  if (selected?.death) options.unshift(new Option(selected.name + " (deceased)", selected.id));
  if (!options.length) options.push(new Option("No creatures", ""));
  individual.replaceChildren(...options);
  individual.value = selected ? String(selected.id) : "";
  individual.disabled = !selected;
  $("#population").textContent =
    w.creatures.length + " living creature" + (w.creatures.length === 1 ? "" : "s");
  refreshProfile();
}
function selectCreature(id) {
  const next = w.creatures.find((c) => c.id === id);
  if (!next) return;
  const wasDeceased = selected?.death;
  selected = next;
  if (wasDeceased) {
    populationKey = null;
    syncPopulation();
  }
  individual.value = String(id);
  refreshProfile();
  drawDetails();
}
function reset() {
  const scenario = scenarioSelect.value;
  w = createWorld(dataForScenario(scenario), scenario, {
    seed, founderMode, initialPopulation: initialPopulations[scenario],
  });
  $("#seed-value").textContent = String(seed);
  $("#river-summary").hidden = !w.river;
  history = new WorldHistory(w, Math.round(1 / DT));
  selected = null;
  populationKey = null;
  syncPopulation();
  view.reset(w);
  setFollow(false);
  playback.reset();
  playing = w.scenario === "vale" || w.scenario === "river";
  displayedTick = -1;
  updatePlay();
  if (["trail", "social", "social-recovery"].includes(w.scenario)) $("#trails").checked = true;
  drawDetails();
  statsView.update(history);
  draw();
}
function metric(name, key, val, color) {
  const pct = Math.round(val * 100);
  return (
    '<div class="metric"><label>' +
    icon(key) +
    name +
    '<span class="metricnum">' +
    pct +
    '%</span></label><div class="bar" role="meter" aria-label="' +
    name +
    '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    pct +
    '"><i style="width:' +
    pct +
    "%;background:" +
    color +
    '"></i></div></div>'
  );
}
const phase = { started: "Started", active: "In progress", completed: "Completed", interrupted: "Interrupted" };
function decision(frame) {
  const a = frame.activity;
  const activity = a ? `<div class="decision-progress"><label>${phase[a.status]} · ${Math.round(a.progress * 100)}%</label>
    <progress aria-label="Activity progress" value="${a.progress}" max="1"></progress></div>` : "";
  return `<div class="decision"><h3>Decision at step ${frame.tick}</h3><div class="decision-box">
    <small>PROPOSAL · ${engineLabel(frame.proposal)}</small><strong>${engineLabel(frame.action)}</strong>
    <span>${engineLabel(frame.result)}</span>${activity}</div></div>`;
}
const seconds = (value) => value.toFixed(1) + " s";
function drawDetails() {
  const t = Math.floor(w.tick * DT);
  $("#time").textContent =
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(t % 60).padStart(2, "0") +
    " · Step " +
    w.tick;
  if (w.river) $("#river-summary").textContent =
    `East bank: ${w.river.eastArrivals} arrivals · ${w.river.eastBirths} births`;
  if (!inspector.open) return;
  const c = selected;
  if (!c) {
    details.textContent = "No creature to inspect.";
    networkView = geneticsView = null;
    return;
  }
  const frame = c.last,
    inputs = frame.sensors.input;
  if (tab === "status") {
    const damage = c.death?.cause ?? c.damageCause;
    const [hungerCost, thirstCost, sleepCost] = ["hunger", "thirst", "sleep"].map((key) => Math.round(MATE_COST[key] * 100));
    const mateCosts = `+${hungerCost} hunger · +${thirstCost} thirst · +${sleepCost} sleepiness`;
    details.innerHTML =
      "<h3>Health and life cycle</h3>" +
      metric("Health", "health", c.health, "#568469") +
      rows([
        ["Stage", engineLabel(stage(c))],
        ["Age / lifespan", seconds(c.age) + " / " + seconds(c.lifespan)],
        ["Generation", c.generation],
        ["Parents", c.parents.length ? c.parents.map(specimen).join(" and ") : "Founder"],
        ...(c.riverJourney ? [
          ["Location", bankLabel(riverBank(w, c.x))],
          ["Born on", bankLabel(c.riverJourney.birthBank)],
          ["River crossings", c.riverJourney.crossings],
          ["First crossing", c.riverJourney.firstCrossingTick === null
            ? "None yet" : seconds(c.riverJourney.firstCrossingTick * DT)],
        ] : []),
        [c.death ? "Cause of death" : "Observed damage", damage ? engineLabel(damage) : "None this step"],
      ]) +
      "<h3>Needs</h3>" +
      metric("Hunger", "hunger", c.hunger, "#b89452") +
      metric("Thirst", "thirst", c.thirst, "#6e9fa9") +
      metric("Sleepiness", "sleep", c.sleep, "#9d88ab") +
      metric("Bowel pressure", "bowel", c.bowel, "#a47459") +
      "<h3>Reproduction</h3>" +
      rows([
        ["Readiness", reproductionStatus[reproductiveBlocker(w, c)] ?? "Ready"],
        ["Drive", Math.round(c.reproductiveDrive * 100) + "%"],
        ["Recovery remaining", seconds(recoverySeconds(w, c))],
        ...(frame.activity?.partner !== undefined ? [["Partner", specimen(frame.activity.partner)]] : []),
        ["Mating costs", mateCosts],
        ["Recovery after mating", seconds(MATE_COST.recovery)],
      ]) +
      decision(frame);
  }
  if (tab === "sensors") {
    details.innerHTML =
      "<h3>Readings at step " +
      frame.tick +
      '</h3><div class="subsection">Intensity by direction</div><table class="sensor-grid"><thead><tr><th>Channel</th><th>Left</th><th>Front</th><th>Right</th></tr></thead><tbody>' +
      Object.entries(sensorLabels)
        .map(
          ([key, [, channel]]) =>
            "<tr><td>" +
            channel +
            "</td>" +
            ["E", ["Rastro", "Resíduo", "Odor de cadáver"].includes(key) ? "F" : "C", "D"]
              .map(
                (k) =>
                  "<td>" +
                  (inputs[key + " " + k] === undefined
                    ? "—"
                    : num(inputs[key + " " + k])) +
                  "</td>",
              )
              .join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>" +
      rows([
        ["Food in reach", inputs["Comida próxima"] ? "Yes" : "No"],
        ["At the shore", inputs["Água na margem"] ? "Yes" : "No"],
        ["Health", num(inputs.Saúde)],
        ["Reproductive readiness", inputs["Prontidão reprodutiva"] ? "Yes" : "No"],
        ["Partner proximity", num(inputs["Proximidade de parceiro"])],
        ["Bowel pressure", num(inputs["Necessidade intestinal"])],
        ["Reproductive drive", num(inputs["Impulso reprodutivo"])],
        ["Mating recovery", num(inputs["Recuperação reprodutiva"])],
      ]) +
      decision(frame);
  }
  if (tab === "network") {
    if (!networkView) {
      details.innerHTML = '<div id="network"></div><div id="network-decision"></div>';
      networkView = new NetworkView($("#network"), engineLabel, (expanded) => {
        inspector.classList.toggle("network-expanded", expanded);
      });
    }
    networkView.update(frame, c.genome);
    $("#network-decision").innerHTML = decision(frame);
  }
  if (tab === "genetics") {
    if (!geneticsView) geneticsView = new GeneticsView(details, engineLabel);
    geneticsView.update(c.genome);
  }
}
function draw() {
  view.draw(w, selected, {
    sensors: $("#sensors").checked,
    trails: $("#trails").checked,
  });
  $("#scale").textContent =
    w.width +
    " × " +
    w.height +
    " tiles · " +
    Math.round((view.scale / view.fitScale) * 100) +
    "%";
}
function toggle() {
  playing = !playing;
  playback.reset();
  updatePlay();
  drawDetails();
}
function advance() {
  playing = false;
  playback.reset();
  step(w);
  history.record(w, true);
  syncPopulation();
  updatePlay();
  drawDetails();
  statsView.update(history);
  draw();
}
$("#toggle").onclick = $("#inspector-toggle").onclick = toggle;
speedButton.onclick = () => {
  speed = (speed % 3) + 1;
  const label = `${speed}×`;
  $("#speed-label").textContent = label;
  speedButton.setAttribute("aria-label", `Simulation speed: ${label}`);
  speedButton.title = `Simulation speed: ${label}. Switch to ${(speed % 3) + 1}×`;
  playback.reset();
};
document.addEventListener("visibilitychange", () => playback.reset());
$("#advance").onclick = $("#inspector-advance").onclick = advance;
$("#stats-toggle").onclick = toggle;
$("#stats-advance").onclick = advance;
$("#open-stats").onclick = () => {
  statsDialog.showModal();
  statsView.update(history, true);
};
$("#reset").onclick = reset;
$("#random-seed").onclick = () => {
  seed = randomSeed(seed);
  reset();
};
function clearSeedError() {
  seedError.hidden = true;
  seedInput.removeAttribute("aria-invalid");
}
function updateFounderChoice() {
  $("#founder-preset").textContent = founderSelect.selectedOptions[0].textContent;
  $("#founder-hint").textContent = founderHints[founderSelect.value];
}
function readInitialPopulation() {
  const value = parseSeed(populationInput.value);
  return value !== null && value >= 1 && value <= MAX_INITIAL_POPULATION ? value : null;
}
function updatePopulationButtons() {
  const value = readInitialPopulation();
  populationError.hidden = true;
  populationInput.removeAttribute("aria-invalid");
  populationMinus.disabled = value === null || value === 1;
  populationPlus.disabled = value === null || value === MAX_INITIAL_POPULATION;
}
function adjustPopulation(delta) {
  const value = readInitialPopulation();
  if (value === null || value + delta < 1 || value + delta > MAX_INITIAL_POPULATION) return;
  populationInput.value = String(value + delta);
  updatePopulationButtons();
}
populationInput.oninput = updatePopulationButtons;
populationMinus.onclick = () => adjustPopulation(-1);
populationPlus.onclick = () => adjustPopulation(1);
$("#edit-seed").onclick = () => {
  seedInput.value = String(seed);
  clearSeedError();
  const baseline = defaultInitialPopulation(dataForScenario(w.scenario), w.scenario);
  founderExperiment.hidden = baseline === null;
  if (baseline !== null) {
    populationInput.value = String(initialPopulations[w.scenario] ?? baseline);
    $("#population-hint").textContent = `Default: ${baseline}. Range: 1–${MAX_INITIAL_POPULATION}.`;
    updatePopulationButtons();
  }
  founderExperiment.open = false;
  founderSelect.value = founderMode;
  updateFounderChoice();
  seedDialog.showModal();
  seedInput.select();
};
founderSelect.onchange = updateFounderChoice;
$("#cancel-seed").onclick = () => seedDialog.close();
seedInput.oninput = clearSeedError;
$("#seed-form").onsubmit = (event) => {
  event.preventDefault();
  const next = parseSeed(seedInput.value);
  if (next === null) {
    seedError.hidden = false;
    seedInput.setAttribute("aria-invalid", "true");
    seedInput.focus();
    return;
  }
  if (!founderExperiment.hidden) {
    const population = readInitialPopulation();
    if (population === null) {
      founderExperiment.open = true;
      populationError.hidden = false;
      populationInput.setAttribute("aria-invalid", "true");
      populationInput.focus();
      return;
    }
    founderMode = founderSelect.value;
    initialPopulations[w.scenario] = population;
  }
  seed = next;
  seedDialog.close();
  reset();
};
scenarioSelect.onchange = reset;
individual.onchange = () => selectCreature(Number(individual.value));
$("#follow").onclick = () => {
  setFollow(!view.follow);
  draw();
};
$("#zoom-in").onclick = () => {
  view.zoomBy(1.25);
  draw();
};
$("#zoom-out").onclick = () => {
  view.zoomBy(0.8);
  draw();
};
$("#fit").onclick = () => {
  setFollow(false);
  view.fit(w);
  draw();
};
document.querySelectorAll("[data-tab]").forEach(
  (button) =>
    (button.onclick = () => {
      tab = button.dataset.tab;
      document
        .querySelectorAll("[data-tab]")
        .forEach((el) =>
          el.setAttribute("aria-selected", String(el === button)),
        );
      details.setAttribute("aria-labelledby", button.id);
      networkView = geneticsView = null;
      inspector.classList.remove("network-expanded");
      details.innerHTML = "";
      drawDetails();
    }),
);
function openInspector() {
  networkView?.setExpanded(false);
  inspector.showModal();
  drawDetails();
}
$("#open-inspector").onclick = openInspector;
inspector.onclick = (e) => {
  if (e.target !== inspector) return;
  const bounds = inspector.getBoundingClientRect();
  if (
    e.clientX < bounds.left || e.clientX >= bounds.right ||
    e.clientY < bounds.top || e.clientY >= bounds.bottom
  ) inspector.close();
};
const local = (e) => {
  const b = canvas.getBoundingClientRect();
  return [e.clientX - b.left, e.clientY - b.top];
};
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  const [x, y] = local(e);
  view.drag = { x, y, cx: view.cx, cy: view.cy, moved: false };
};
canvas.onpointermove = (e) => {
  const a = view.drag;
  if (!a) return;
  const [x, y] = local(e);
  if (!a.moved && Math.hypot(x - a.x, y - a.y) < 4) return;
  a.moved = true;
  setFollow(false);
  view.cx = a.cx - (x - a.x) / view.scale;
  view.cy = a.cy - (y - a.y) / view.scale;
  draw();
};
canvas.onpointerup = (e) => {
  if (view.drag && !view.drag.moved) {
    const c = view.hit(w, ...local(e));
    if (c) {
      canvas.focus();
      selectCreature(c.id);
      openInspector();
    }
  }
  view.drag = null;
  draw();
};
canvas.onpointercancel = () => (view.drag = null);
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    view.zoomBy(Math.exp(-e.deltaY * 0.0015), ...local(e));
    draw();
  },
  { passive: false },
);
canvas.onkeydown = (e) => {
  const dir = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[e.key];
  if (dir) {
    e.preventDefault();
    setFollow(false);
    view.cx += dir[0];
    view.cy += dir[1];
  } else if (e.key === " ") {
    e.preventDefault();
    toggle();
  }
  draw();
};
reset();
function loop(now) {
  if (playing && !document.hidden) {
    playback.frame(now, speed, () => {
      step(w);
      history.record(w);
    });
  }
  if (displayedTick !== w.tick) {
    syncPopulation();
    drawDetails();
    statsView.update(history);
    displayedTick = w.tick;
  }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
