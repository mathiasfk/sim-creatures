import { createWorld, step, SCENARIOS, DT } from "./engine.mjs";
import { WorldView, drawCreature } from "./render.mjs";
const $ = (s) => document.querySelector(s);
const paths = {
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16",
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
  if (!r.ok) throw Error("Não foi possível carregar o mapa");
  return r.json();
});
let w,
  selected = 0,
  playing = true,
  tab = "estado",
  accumulator = 0,
  previous = performance.now(),
  inspectedNode = "Giro",
  displayedTick = -1;
const view = new WorldView($("#world"));
const scenarioSelect = $("#scenario"),
  individual = $("#individual"),
  details = $("#details");
for (const [id, name] of Object.entries(SCENARIOS))
  scenarioSelect.add(new Option(name, id));
const num = (v) => v.toFixed(2).replace(".", ",");
const signed = (v) => (v > 0 ? "+" : "") + num(v);
const rows = (entries) =>
  '<dl class="data-list">' +
  entries.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("") +
  "</dl>";
function updatePlay() {
  const live = $("#live");
  live.classList.toggle("paused", !playing);
  live.innerHTML = "<i></i>" + (playing ? "Em execução" : "Pausado");
  $("#toggle").innerHTML =
    icon(playing ? "pause" : "play") + (playing ? "Pausar" : "Retomar");
}
function setFollow(on) {
  view.follow = on;
  $("#follow").setAttribute("aria-pressed", String(on));
}
function selectCreature(id) {
  selected = id;
  individual.value = String(id);
  const c = w.creatures[id];
  $("#specimen").textContent = "ESPÉCIME " + String(id + 1).padStart(2, "0");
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
  $("#map-name").textContent = SCENARIOS[w.scenario];
  $("#population").textContent =
    w.creatures.length + " criatura" + (w.creatures.length === 1 ? "" : "s");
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
    '<div class="decision"><h3>Última decisão</h3><div class="decision-box"><small>PASSO ' +
    frame.tick +
    "</small><strong>" +
    frame.action +
    "</strong><span>" +
    frame.result +
    "</span></div></div>"
  );
}
function networkDiagram(node) {
  const terms = [...node.terms, { source: "Viés", value: node.bias }];
  const height = Math.max(56, terms.length * 21 + 14);
  const center = height / 2;
  const largest = Math.max(1, ...terms.map((t) => Math.abs(t.value)));
  const connections = terms
    .map((t, i) => {
      const y = 13 + i * 21;
      const strength = Math.abs(t.value) / largest;
      const color =
        t.value > 0 ? "#4b8568" : t.value < 0 ? "#ac6851" : "#b1b8a6";
      return `<text x="3" y="${y + 3}">${t.source}</text><circle cx="110" cy="${y}" r="2.4" fill="${color}"/><path d="M112 ${y} C139 ${y} 150 ${center} 173 ${center}" fill="none" stroke="${color}" opacity="${0.4 + 0.6 * strength}" stroke-width="${1 + 2.5 * strength}"/>`;
    })
    .join("");
  return `<figure class="network-figure"><svg viewBox="0 0 282 ${height}" role="img" aria-label="Contribuições para ${node.name}. Valores detalhados abaixo.">${connections}<circle cx="175" cy="${center}" r="4" fill="#456149"/><text x="183" y="${center + 3}">${node.name}</text></svg><figcaption><span>+ positiva</span><span>− negativa</span><span>0 neutra</span></figcaption></figure>`;
}
function drawDetails() {
  const c = w.creatures[selected],
    frame = c.last,
    inputs = frame.sensors.input;
  if (tab === "estado") {
    details.innerHTML =
      "<h3>Necessidades</h3>" +
      metric("Fome", "hunger", c.hunger, "#b89452") +
      metric("Sede", "thirst", c.thirst, "#6e9fa9") +
      metric("Sono", "sleep", c.sleep, "#9d88ab") +
      decision(frame);
  }
  if (tab === "sensores") {
    details.innerHTML =
      "<h3>Leituras do passo " +
      frame.tick +
      '</h3><div class="subsection">Intensidade por direção</div><table class="sensor-grid"><thead><tr><th>Canal</th><th>Esq.</th><th>Frente</th><th>Dir.</th></tr></thead><tbody>' +
      [
        ["Odor", "Alimento"],
        ["Rastro", "Rastro"],
        ["Som", "Passos"],
        ["Grama", "Visão · grama"],
        ["Terra", "Visão · terra"],
        ["Água", "Visão · água"],
        ["Comida", "Visão · comida"],
        ["Criatura", "Visão · criatura"],
      ]
        .map(
          ([key, label]) =>
            "<tr><td>" +
            label +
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
        ["Alimento ao alcance", inputs["Comida próxima"] ? "Sim" : "Não"],
        ["Junto à margem", inputs["Água na margem"] ? "Sim" : "Não"],
      ]) +
      decision(frame);
  }
  if (tab === "rede") {
    const nodes = [...frame.brain.middle, ...frame.brain.out],
      node = nodes.find((n) => n.name === inspectedNode) || nodes[0];
    const values =
      "<h3>Ativações do passo " +
      frame.tick +
      '</h3><div class="subsection">Camada oculta · tanh</div>' +
      rows(frame.brain.middle.map((n) => [n.name, signed(n.value)])) +
      '<div class="subsection">Saídas lineares</div>' +
      rows(frame.brain.out.map((n) => [n.name, signed(n.value)])) +
      '<div class="subsection">Comandos normalizados</div>' +
      rows([
        ["Giro", signed(frame.brain.turn)],
        ["Velocidade", num(frame.brain.speed)],
      ]);
    if (!details.querySelector("#node")) {
      details.innerHTML =
        '<div id="activations"></div><h3>Contribuições assinadas</h3><select class="brain-select" id="node" aria-label="Neurônio inspecionado"></select><div id="contributions"></div><div id="network-decision"></div>';
      const select = $("#node");
      nodes.forEach((n) => select.add(new Option(n.name, n.name)));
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
        ["Viés", signed(node.bias)],
        ...node.terms.map((t) => [t.source, signed(t.value)]),
        ["Soma", signed(node.sum)],
        ["Ativação", signed(node.value)],
      ]);
    $("#network-decision").innerHTML = decision(frame);
  }
  const t = Math.floor(w.tick * DT);
  $("#time").textContent =
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(t % 60).padStart(2, "0") +
    " · Passo " +
    w.tick;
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
    Math.round(view.zoom * 100) +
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
  view.zoom = 1;
  view.cx = w.width / 2;
  view.cy = w.height / 2;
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
      details.innerHTML = "";
      drawDetails();
    }),
);
const canvas = $("#world");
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
    if (c) selectCreature(c.id);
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
