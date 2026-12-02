import { HIDDEN_NODES, INPUT_NODES, LOCI, migrateGenome, OUTPUT_NODES, WEIGHT_LIMIT } from "./network.mjs";

const locusKey = (source, target) => `${source?.id ?? "bias"}>${target.id}`;
const locusIndices = new Map(LOCI.map(({ id }, index) => [id, index]));
const fmt = (value) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(3)}`;

export class GeneticsView {
  constructor(root, label) {
    this.root = root;
    this.label = label;
  }

  update(genome) {
    if (this.genome === genome) return;
    this.genome = genome;
    this.loci = migrateGenome(genome).loci;
    this.root.innerHTML = `
      <p class="genetics-scale" aria-label="Fixed gene scale from minus ${WEIGHT_LIMIT} to plus ${WEIGHT_LIMIT}">
        <span>−${WEIGHT_LIMIT}</span><span class="genetics-scale-colors" aria-hidden="true"></span><span>0</span>
        <span class="genetics-scale-colors positive" aria-hidden="true"></span><span>+${WEIGHT_LIMIT}</span>
      </p>`;
    this.stage("Input → hidden", INPUT_NODES, HIDDEN_NODES);
    this.stage("Hidden → output", HIDDEN_NODES, OUTPUT_NODES);
  }

  stage(title, sources, destinations) {
    const section = document.createElement("section");
    section.className = "genetics-stage";
    section.innerHTML = `<h3>${title}</h3><output aria-live="off">Select a cell for its gene value.</output>`;
    const reading = section.querySelector("output");
    section.append(this.matrix(sources, destinations, title, reading));
    section.append(this.matrix(destinations, [null], `${title} biases`, reading));
    this.root.append(section);
  }

  matrix(columns, rows, title, reading) {
    const wrap = document.createElement("div");
    wrap.className = "gene-matrix-scroll";
    const bias = rows[0] === null;
    const table = document.createElement("table");
    table.className = bias ? "gene-matrix bias-matrix" : "gene-matrix";
    table.setAttribute("aria-label", title);
    table.innerHTML = `<thead><tr><th scope="col">${bias ? "Destination" : "Destination ↓"}</th>${columns.map((node) =>
      `<th scope="col" data-node="${node.id}"><span>${this.label(node.name)}</span></th>`,
    ).join("")}</tr></thead><tbody></tbody>`;
    const buttons = [];
    for (const [y, row] of rows.entries()) {
      const tr = table.tBodies[0].insertRow();
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = row ? this.label(row.name) : "Bias";
      if (row) heading.dataset.node = row.id;
      tr.append(heading);
      buttons.push(columns.map((column, x) => {
        const source = bias ? null : column;
        const destination = bias ? column : row;
        const key = locusKey(source, destination);
        const value = this.loci[locusIndices.get(key)];
        const button = document.createElement("button");
        const description = `${source ? this.label(source.name) : "Bias"} → ${this.label(destination.name)} ${fmt(value)}`;
        button.type = "button";
        button.tabIndex = x === 0 && y === 0 ? 0 : -1;
        button.dataset.locus = key;
        if (source) button.dataset.source = source.id;
        button.dataset.destination = destination.id;
        button.setAttribute("aria-label", description);
        button.title = description;
        button.style.setProperty("--gene-intensity", Math.abs(value) / WEIGHT_LIMIT);
        button.className = value < 0 ? "negative" : value > 0 ? "positive" : "neutral";
        const show = () => { reading.textContent = description; };
        button.onpointerenter = button.onclick = show;
        button.onfocus = () => {
          const previous = table.querySelector("button[tabindex='0']");
          if (previous) previous.tabIndex = -1;
          button.tabIndex = 0;
          show();
        };
        button.onkeydown = (event) => {
          const direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
          if (!direction) return;
          event.preventDefault();
          buttons[y + direction[1]]?.[x + direction[0]]?.focus();
        };
        tr.insertCell().append(button);
        return button;
      }));
    }
    wrap.append(table);
    return wrap;
  }
}
