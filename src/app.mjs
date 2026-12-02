import { createWorld, step, SCENARIOS, DT } from "./engine.mjs";
import { WorldView, drawCreature } from "./render.mjs";
const $ = (s) => document.querySelector(s);
const paths = {
  close: "M6 6l12 12 M18 6L6 18",
  scan: "M8 3H3v5 M16 3h5v5 M21 16v5h-5 M8 21H3v-5 M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  target:
    "M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0",
  fit: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  pause: "M8 5v14 M16 5v14",
  play: "M7 4l12 8-12 8z",
  step: "M5 5l10 7-10 7z M19 5v14",
  reset: "M4 5v5h5 M4 10a8 8 0 1 1 1 7",
  rays: "M3 18l16-13 M3 18l18-5 M3 18l17 2",
  trail: "M3 17q4-9 9-6t9-7",
  hunger: "M4 17c0-7 3-11 15-12 0 10-4 14-12 13 M4 21l11-12",
  thirst: "M12 3s-7 8-7 12a7 7 0 1 0 14 0c0-4-7-12-7-12z",
  sleep: "M17 4a8 8 0 1 0 3 13A9 9 0 0 1 17 4z",
};
const scenarioLabels = {
  vale: "Blackberry Valley",
  food: "Searching for Food",
  water: "Water at the Shore",
  rest: "Time to Rest",
  trail: "Following a Scent Trail",
};
const engineLabels = {
  Fome: "Hunger",
  Sede: "Thirst",
  Sono: "Sleepiness",
  "Comida próxima": "Food in reach",
  "Água na margem": "At the shore",
  Oscilação: "Oscillation",
  Apetite: "Appetite",
  Hidratação: "Hydration",
  Fadiga: "Fatigue",
  "Comida à esquerda": "Food to the left",
  "Pista à esquerda": "Trail to the left",
  "Água à esquerda": "Water to the left",
  Exploração: "Exploration",
  "Caminho à frente": "Path ahead",
  Giro: "Turn",
  Velocidade: "Speed",
  Comer: "Eat",
  Beber: "Drink",
  Descansar: "Rest",
  Continuar: "Keep moving",
  Aguardando: "Waiting",
  "Pronto para o primeiro passo": "Ready for the first step",
  "Alimento consumido": "Ate food",
  "Fome já saciada": "Already full",
  "Sem alimento ao alcance": "No food in reach",
  "Bebeu na margem": "Drank at the shore",
  "Sede já saciada": "Already hydrated",
  "Longe da margem": "Too far from the shore",
  "Recuperando energia": "Recovering energy",
  "Em movimento": "Moving",
  "Passagem bloqueada": "Path blocked",
};
const sensorLabels = {
  Odor: ["Food scent", "Food scent"],
  Rastro: ["Trail", "Scent trail"],
  Som: ["Sound", "Footsteps"],
  Grama: ["Grass", "Vision · grass"],
  Terra: ["Dirt", "Vision · dirt"],
  Água: ["Water", "Vision · water"],
  Comida: ["Food", "Vision · food"],
  Criatura: ["Creature", "Vision · creature"],
};
const directionLabels = { E: "L", C: "C", F: "F", D: "R" };
function engineLabel(name) {
  if (Object.hasOwn(engineLabels, name)) return engineLabels[name];
  const [sensor, direction] = name.split(" ");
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
const map = await fetch("./data/world.json").then((r) => {
  if (!r.ok) throw Error("Could not load the map");
  return r.json();
});
let w,
  selected = 0,
  playing = true,
  tab = "status",
  accumulator = 0,
  previous = performance.now(),
  inspectedNode = "Giro",
  displayedTick = -1;
const view = new WorldView($("#world"));
const scenarioSelect = $("#scenario"),
  individual = $("#individual"),
  details = $("#details"),
  inspector = $("#inspector"),
  canvas = $("#world");
for (const id of Object.keys(SCENARIOS))
  scenarioSelect.add(new Option(scenarioLabels[id], id));
const num = (v) => v.toFixed(2);
const signed = (v) => (v > 0 ? "+" : "") + num(v);
const rows = (entries) =>
  '<dl class="data-list">' +
  entries.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("") +
  "</dl>";
function updatePlay() {
  const live = $("#live");
  live.classList.toggle("paused", !playing);
  live.textContent = playing ? "Running" : "Paused";
  $("#toggle").innerHTML =
    icon(playing ? "pause" : "play") + (playing ? "Pause" : "Play");
}
function setFollow(on) {
  view.follow = on;
  $("#follow").setAttribute("aria-pressed", String(on));
}
function selectCreature(id) {
  selected = id;
  individual.value = String(id);
  const c = w.creatures[id];
  $("#specimen").textContent = "SPECIMEN " + String(id + 1).padStart(2, "0");
  const g = $("#portrait").getContext("2d");
  g.clearRect(0, 0, 60, 60);
  drawCreature(g, c, 30, 30, 15, -0.4);
  drawDetails();
}
function reset() {
  w = createWorld(map, scenarioSelect.value);
  view.reset(w);
  setFollow(false);
  accumulator = 0;
  previous = performance.now();
  playing = w.scenario === "vale";
  updatePlay();
  $("#population").textContent =
    w.creatures.length + " creature" + (w.creatures.length === 1 ? "" : "s");
  individual.replaceChildren(
    ...w.creatures.map((c) => new Option(c.name, c.id)),
  );
  selectCreature(0);
  if (w.scenario === "trail") $("#trails").checked = true;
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
function decision(frame) {
  return (
    '<div class="decision"><h3>Last decision</h3><div class="decision-box"><small>STEP ' +
    frame.tick +
    "</small><strong>" +
    engineLabel(frame.action) +
    "</strong><span>" +
    engineLabel(frame.result) +
    "</span></div></div>"
  );
}
function networkDiagram(node) {
  const terms = [...node.terms, { source: "Bias", value: node.bias }];
  const height = Math.max(56, terms.length * 21 + 14);
  const center = height / 2;
  const largest = Math.max(1, ...terms.map((t) => Math.abs(t.value)));
  const connections = terms
    .map((t, i) => {
      const y = 13 + i * 21;
      const strength = Math.abs(t.value) / largest;
      const color =
        t.value > 0 ? "#4b8568" : t.value < 0 ? "#ac6851" : "#b1b8a6";
      return `<text x="3" y="${y + 3}">${engineLabel(t.source)}</text><circle cx="110" cy="${y}" r="2.4" fill="${color}"/><path d="M112 ${y} C139 ${y} 150 ${center} 173 ${center}" fill="none" stroke="${color}" opacity="${0.4 + 0.6 * strength}" stroke-width="${1 + 2.5 * strength}"/>`;
    })
    .join("");
  return `<figure class="network-figure"><svg viewBox="0 0 282 ${height}" role="img" aria-label="Contributions to ${engineLabel(node.name)}. Detailed values below.">${connections}<circle cx="175" cy="${center}" r="4" fill="#456149"/><text x="183" y="${center + 3}">${engineLabel(node.name)}</text></svg><figcaption><span>+ positive</span><span>− negative</span><span>0 neutral</span></figcaption></figure>`;
}
function drawDetails() {
  const t = Math.floor(w.tick * DT);
  $("#time").textContent =
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(t % 60).padStart(2, "0") +
    " · Step " +
    w.tick;
  if (!inspector.open) return;
  const c = w.creatures[selected],
    frame = c.last,
    inputs = frame.sensors.input;
  if (tab === "status") {
    details.innerHTML =
      "<h3>Needs</h3>" +
      metric("Hunger", "hunger", c.hunger, "#b89452") +
      metric("Thirst", "thirst", c.thirst, "#6e9fa9") +
      metric("Sleepiness", "sleep", c.sleep, "#9d88ab") +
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
            ["E", key === "Rastro" ? "F" : "C", "D"]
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
      ]) +
      decision(frame);
  }
  if (tab === "network") {
    const nodes = [...frame.brain.middle, ...frame.brain.out],
      node = nodes.find((n) => n.name === inspectedNode) || nodes[0];
    const values =
      "<h3>Activations at step " +
      frame.tick +
      '</h3><div class="subsection">Hidden layer · tanh</div>' +
      rows(frame.brain.middle.map((n) => [engineLabel(n.name), signed(n.value)])) +
      '<div class="subsection">Linear outputs</div>' +
      rows(frame.brain.out.map((n) => [engineLabel(n.name), signed(n.value)])) +
      '<div class="subsection">Normalized commands</div>' +
      rows([
        ["Turn", signed(frame.brain.turn)],
        ["Speed", num(frame.brain.speed)],
      ]);
    if (!details.querySelector("#node")) {
      details.innerHTML =
        '<div id="activations"></div><h3>Signed contributions</h3><select class="brain-select" id="node" aria-label="Neuron to inspect"></select><div id="contributions"></div><div id="network-decision"></div>';
      const select = $("#node");
      nodes.forEach((n) => select.add(new Option(engineLabel(n.name), n.name)));
      select.value = node.name;
      select.onchange = () => {
        inspectedNode = select.value;
        drawDetails();
      };
    }
    $("#activations").innerHTML = values;
    $("#contributions").innerHTML =
      networkDiagram(node) +
      rows([
        ["Bias", signed(node.bias)],
        ...node.terms.map((t) => [engineLabel(t.source), signed(t.value)]),
        ["Sum", signed(node.sum)],
        ["Activation", signed(node.value)],
      ]);
    $("#network-decision").innerHTML = decision(frame);
  }
}
function draw() {
  view.draw(w, w.creatures[selected], {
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
  accumulator = 0;
  previous = performance.now();
  updatePlay();
  drawDetails();
}
function advance() {
  playing = false;
  accumulator = 0;
  step(w);
  updatePlay();
  drawDetails();
  draw();
}
$("#toggle").onclick = toggle;
$("#advance").onclick = advance;
$("#reset").onclick = reset;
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
      details.innerHTML = "";
      drawDetails();
    }),
);
function openInspector() {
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
  const elapsed = Math.min(0.25, (now - previous) / 1000);
  previous = now;
  if (playing) {
    accumulator += elapsed;
    while (accumulator >= DT) {
      step(w);
      accumulator -= DT;
    }
  }
  draw();
  if (displayedTick !== w.tick) {
    drawDetails();
    displayedTick = w.tick;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
