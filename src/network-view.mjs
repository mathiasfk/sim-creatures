import { decide, HIDDEN_NODES, INPUT_NODES, LOCI, OUTPUT_NODES, WEIGHT_LIMIT } from "./network.mjs";

const columns = [
  { label: "Inputs", nodes: INPUT_NODES, x: 168, spacing: 18 },
  { label: "Hidden · tanh", nodes: HIDDEN_NODES, x: 348, spacing: 38 },
  { label: "Outputs · linear", nodes: OUTPUT_NODES, x: 530, spacing: 59 },
];
const WIDTH = 710;
const HEIGHT = Math.max(700, 52 + (INPUT_NODES.length - 1) * columns[0].spacing);
const points = new Map(columns.flatMap(({ nodes, x, spacing }, layer) =>
  nodes.map((node, index) => [node.id, { ...node, x, y: HEIGHT / 2 + 12 + (index - (nodes.length - 1) / 2) * spacing, layer }]),
));
const allNodes = [...points.values()];
const connections = LOCI.filter(({ sourceId }) => sourceId !== null);
const glow = (value) => Math.abs(value) / (0.65 + Math.abs(value));
const weightColor = (weight) => weight > 0 ? "#3d865f" : weight < 0 ? "#b45236" : "#889480";
const fmt = (value) => (value >= 0 ? "+" : "−") + Math.abs(value).toFixed(3);

function edgeMarkup({ id, sourceId, targetId }) {
  const a = points.get(sourceId), b = points.get(targetId);
  return `<path data-locus="${id}" d="M${a.x} ${a.y} C${a.x + 65} ${a.y} ${b.x - 65} ${b.y} ${b.x} ${b.y}"/>`;
}
function nodeMarkup({ id, name, x, y, layer }, label) {
  const align = layer === 0 ? "end" : "start";
  return `<g class="graph-node" data-node="${id}" role="button" tabindex="0" aria-label="${label(name)}" aria-pressed="false">
    <circle class="node-hit" cx="${x}" cy="${y}" r="9" fill="transparent"/>
    <circle class="node-halo" cx="${x}" cy="${y}" r="8"/>
    <circle class="node-core" cx="${x}" cy="${y}" r="4.4"/>
    <text class="node-label" x="${x + (layer === 0 ? -12 : 12)}" y="${y + 4}" text-anchor="${align}" aria-hidden="true">${label(name)}</text>
  </g>`;
}
function fillSelect(select, nodes, label) {
  for (const { id, name } of nodes) select.add(new Option(label(name), id));
}

export class NetworkView {
  constructor(root, label, onExpand) {
    this.label = label;
    this.root = root;
    this.onExpand = onExpand;
    this.root.innerHTML = `
      <div class="network-controls">
        <button type="button" id="expand-graph" aria-pressed="false">Full graph</button>
        <button type="button" id="zoom-graph" aria-label="Zoom graph" title="Zoom graph">+</button>
        <button type="button" id="fit-graph">Fit graph</button>
        <label>Connections <select id="node"><option value="">All</option></select></label>
        <button type="button" id="clear-graph" disabled>Clear</button>
      </div>
      <figure class="network-figure">
        <div class="graph-viewport" tabindex="0" aria-label="Neural graph. Scroll or use arrow keys to navigate when enlarged.">
          <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="group" aria-label="Complete neural network">
            ${columns.map(({label, x}) => `<text class="graph-column" x="${x}" y="21" text-anchor="middle">${label}</text>`).join("")}
            <g class="graph-edges" fill="none" aria-hidden="true">${connections.map(edgeMarkup).join("")}</g>
            ${allNodes.map((node) => nodeMarkup(node, label)).join("")}
          </svg>
        </div>
        <figcaption><span>Positive weight</span><span>Negative weight</span><span>Width · |weight|</span><span>Glow · activity</span></figcaption>
        <output id="graph-reading" aria-live="off"></output>
      </figure>
      <details class="network-disclosure" id="numerical-details">
        <summary>Numerical details</summary>
        <div id="contributions"></div>
      </details>
      <details class="network-disclosure" id="counterfactual-details">
        <summary>What if one input were zero?</summary>
        <label>Input <select id="zero-input"><option value="">Choose an input</option></select></label>
        <div id="counterfactual" hidden></div>
      </details>`;
    this.select = root.querySelector("#node");
    this.compare = root.querySelector("#zero-input");
    this.numeric = root.querySelector("#numerical-details");
    this.whatIf = root.querySelector("#counterfactual-details");
    this.contributions = root.querySelector("#contributions");
    this.counterfactual = root.querySelector("#counterfactual");
    this.reading = root.querySelector("#graph-reading");
    this.edges = [...root.querySelectorAll(".graph-edges path")];
    this.nodes = [...root.querySelectorAll(".graph-node")];
    this.graph = root.querySelector("svg");
    this.viewport = root.querySelector(".graph-viewport");
    this.expand = root.querySelector("#expand-graph");
    this.clear = root.querySelector("#clear-graph");
    fillSelect(this.select, allNodes, label);
    fillSelect(this.compare, INPUT_NODES, label);
    this.select.onchange = this.compare.onchange = this.numeric.ontoggle = this.whatIf.ontoggle = () => this.render();
    this.clear.onclick = () => {
      this.select.value = "";
      this.select.focus();
      this.render();
    };
    const selectNode = (event) => {
      const item = event.target.closest("[data-node]");
      if (!item) return;
      this.select.value = this.select.value === item.dataset.node ? "" : item.dataset.node;
      this.render();
    };
    this.graph.onclick = selectNode;
    this.graph.onkeydown = (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      selectNode(event);
    };
    for (const item of this.nodes) {
      item.onpointerenter = () => { this.hovered = item.dataset.node; this.renderReading(); };
      item.onpointerleave = () => { this.hovered = null; this.renderReading(); };
      item.onfocus = () => { this.focused = item.dataset.node; this.renderReading(); };
      item.onblur = () => { this.focused = null; this.renderReading(); };
    }
    this.expand.onclick = () => this.setExpanded(!this.expanded);
    root.querySelector("#zoom-graph").onclick = () => {
      const width = Math.ceil(this.graph.getBoundingClientRect().width);
      this.zoomTo(Math.min(1600, Math.max(WIDTH, width * 1.3)));
    };
    root.querySelector("#fit-graph").onclick = () => this.fit();
    this.setExpanded(false);
  }

  zoomTo(width) {
    this.viewport.classList.add("is-zoomed");
    this.graph.style.minWidth = `${width}px`;
  }

  fit() {
    this.viewport.classList.remove("is-zoomed");
    this.graph.style.minWidth = "";
    this.viewport.scrollTo(0, 0);
  }

  setExpanded(expanded) {
    this.expanded = expanded;
    this.expand.setAttribute("aria-pressed", String(expanded));
    this.expand.textContent = expanded ? "Compact graph" : "Full graph";
    this.root.classList.toggle("all-labels", expanded);
    this.onExpand(expanded);
    this.fit();
    if (expanded && this.viewport.clientWidth < WIDTH) this.zoomTo(WIDTH);
  }

  update(frame, genome) {
    if (this.frame === frame && this.genome === genome) return;
    this.weightsDirty = this.genome !== genome;
    this.frame = frame;
    this.genome = genome;
    this.render();
  }

  renderReading() {
    if (!this.activations) return;
    const id = this.hovered || this.focused || this.select.value;
    const node = points.get(id);
    const text = node ? `${this.label(node.name)} ${fmt(this.activations.get(id))}` : "";
    if (this.reading.textContent !== text) this.reading.textContent = text;
  }

  render() {
    if (!this.frame) return;
    const { frame, label } = this;
    const { brain, sensors: { input } } = frame;
    const id = this.select.value;
    const name = points.get(id)?.name;
    const neurons = [...brain.middle, ...brain.out];
    const selected = neurons.find((node) => node.name === name);
    const values = [...INPUT_NODES.map((node) => input[node.name]), ...neurons.map((node) => node.value)];
    this.activations = new Map(allNodes.map((node, i) => [node.id, values[i]]));
    const changedFilter = this.lastFilter !== id;
    this.lastFilter = id;
    this.clear.disabled = !id;
    let edgeIndex = 0;
    for (const node of neurons) {
      node.terms.forEach((term) => {
        const { sourceId, targetId } = connections[edgeIndex];
        const edge = this.edges[edgeIndex++];
        if (this.weightsDirty) {
          edge.style.stroke = weightColor(term.weight);
          edge.style.strokeWidth = term.weight === 0 ? 0.3 : 0.5 + 5 * Math.abs(term.weight) / WEIGHT_LIMIT;
        }
        const relevant = !id || id === sourceId || id === targetId;
        const opacity = term.weight === 0 ? 0.055 : 0.23 + 0.73 * glow(term.value);
        edge.style.opacity = relevant ? opacity : 0.025;
      });
    }
    this.weightsDirty = false;
    this.nodes.forEach((node, i) => {
      if (changedFilter) node.setAttribute("aria-pressed", String(allNodes[i].id === id));
      node.style.setProperty("--activity", glow(values[i]));
      node.style.setProperty("--node-color", values[i] < 0 ? "#b45236" : "#3d865f");
    });
    this.renderReading();
    if (this.numeric.open) {
      const heading = `<h3>${name ? label(name) + " at step " : "Step "}${frame.tick}</h3>`;
      this.contributions.innerHTML = selected
        ? heading + `<table class="sensor-grid graph-values"><thead><tr><th>Source</th><th>Weight</th><th>Contribution</th></tr></thead><tbody>
          ${selected.terms.map((t) => `<tr><td>${label(t.source)}</td><td>${fmt(t.weight)}</td><td>${fmt(t.value)}</td></tr>`).join("")}
          <tr><td>Bias</td><td>—</td><td>${fmt(selected.bias)}</td></tr>
          <tr><td>Sum</td><td>—</td><td>${fmt(selected.sum)}</td></tr>
          <tr><td>Activation</td><td>—</td><td>${fmt(selected.value)}</td></tr>
          </tbody></table>`
        : heading + (name ? `<p class="network-reading">Activation ${fmt(input[name])}</p>` : "");
      this.contributions.innerHTML += `<p class="network-reading">Turn command ${fmt(brain.turn)} · Speed command ${fmt(brain.speed)}</p>`;
    }
    if (!this.whatIf.open) return;
    const zero = points.get(this.compare.value)?.name;
    this.counterfactual.hidden = !zero;
    if (!zero) return;
    const altered = decide({ ...input, [zero]: 0 }, this.genome);
    const selectedComparison = selected && [...altered.middle, ...altered.out].find((node) => node.name === name);
    this.counterfactual.innerHTML = `<h3>With ${label(zero)} set to zero</h3>
      <table class="sensor-grid graph-values"><thead><tr><th>Output</th><th>Actual</th><th>What if</th></tr></thead><tbody>
      ${selectedComparison && HIDDEN_NODES.some((node) => node.id === id) ? `<tr><td>${label(name)}</td><td>${fmt(selected.value)}</td><td>${fmt(selectedComparison.value)}</td></tr>` : ""}
      ${brain.out.map((node, i) => `<tr><td>${label(node.name)}</td><td>${fmt(node.value)}</td><td>${fmt(altered.out[i].value)}</td></tr>`).join("")}
      <tr><td>Turn command</td><td>${fmt(brain.turn)}</td><td>${fmt(altered.turn)}</td></tr>
      <tr><td>Speed command</td><td>${fmt(brain.speed)}</td><td>${fmt(altered.speed)}</td></tr>
      <tr><td>Proposal</td><td>${label(brain.winner)}</td><td>${label(altered.winner)}</td></tr></tbody></table>`;
  }
}
