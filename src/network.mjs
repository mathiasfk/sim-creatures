const LEGACY_INPUTS = [
  "Fome",
  "Sede",
  "Sono",
  "Comida próxima",
  "Água na margem",
  "Odor E",
  "Odor D",
  "Rastro E",
  "Rastro F",
  "Rastro D",
  "Som E",
  "Som D",
  ...["E", "C", "D"].flatMap((direction) =>
    ["Grama", "Terra", "Água", "Comida", "Criatura"].map((label) => label + " " + direction),
  ),
  "Oscilação",
  "Saúde",
  "Prontidão reprodutiva",
  "Proximidade de parceiro",
];
const LEGACY_HIDDEN = Array.from({ length: 8 }, (_, i) => "H" + (i + 1));
const LEGACY_OUTPUTS = ["Giro", "Velocidade", "Comer", "Beber", "Descansar", "Acasalar", "Continuar"];
const legacyInputIds = [
  "hunger", "thirst", "sleep", "food-near", "shore", "food-scent-left", "food-scent-right",
  "trail-left", "trail-front", "trail-right", "sound-left", "sound-right",
  ...["left", "front", "right"].flatMap((direction) =>
    ["grass", "dirt", "water", "food", "creature"].map((kind) => `vision-${kind}-${direction}`),
  ),
  "oscillation", "health", "fertile", "partner-proximity",
];
const nodes = (names, ids, layer) => names.map((name, index) => Object.freeze({ id: `${layer}:${ids[index]}`, name }));
const legacyInputs = nodes(LEGACY_INPUTS, legacyInputIds, "input");
const legacyHiddenNodes = nodes(LEGACY_HIDDEN, LEGACY_HIDDEN.map((name) => name.toLowerCase()), "hidden");
const legacyOutputNodes = nodes(LEGACY_OUTPUTS, ["turn", "speed", "eat", "drink", "rest", "mate", "continue"], "output");
const newInputs = nodes(
  ["Necessidade intestinal", "Resíduo E", "Resíduo F", "Resíduo D", "Impulso reprodutivo", "Recuperação reprodutiva"],
  ["bowel", "waste-left", "waste-front", "waste-right", "reproductive-drive", "recovery"],
  "input",
);
const newHidden = ["H9", "H10", "H11", "H12", "H13", "H14"];
export const INPUT_NODES = Object.freeze([...legacyInputs, ...newInputs]);
export const HIDDEN_NODES = Object.freeze([...legacyHiddenNodes, ...nodes(newHidden, newHidden.map((name) => name.toLowerCase()), "hidden")]);
export const OUTPUT_NODES = Object.freeze([...legacyOutputNodes, ...nodes(["Fazer cocô"], ["defecate"], "output")]);
export const INPUTS = INPUT_NODES.map(({ name }) => name);
export const HIDDEN = HIDDEN_NODES.map(({ name }) => name);
export const OUTPUTS = OUTPUT_NODES.map(({ name }) => name);
export const GENOME_VERSION = 2;
const loci = (sources, targets) => targets.flatMap((target) => [null, ...sources].map((source) => {
  const sourceId = source?.id ?? null;
  return Object.freeze({ id: `${sourceId ?? "bias"}>${target.id}`, sourceId, targetId: target.id });
}));
const INPUT_LOCI = loci(INPUT_NODES, HIDDEN_NODES);
export const LOCI = Object.freeze([...INPUT_LOCI, ...loci(HIDDEN_NODES, OUTPUT_NODES)]);
const LEGACY_LOCI = [...loci(legacyInputs, legacyHiddenNodes), ...loci(legacyHiddenNodes, legacyOutputNodes)];
const locusIndex = new Map(LOCI.map(({ id }, index) => [id, index]));
const legacyPositions = LEGACY_LOCI.map(({ id }) => locusIndex.get(id));
export const LOCUS_COUNT = LOCI.length;
export function migrateGenome(genome) {
  if (genome.version === GENOME_VERSION && genome.loci.length === LOCUS_COUNT) return genome;
  if (genome.version !== 1 || genome.loci.length !== LEGACY_LOCI.length)
    throw new Error(`Unsupported genome schema (${genome.version}) or locus count (${genome.loci.length})`);
  const mapped = Array(LOCUS_COUNT).fill(0);
  legacyPositions.forEach((position, index) => { mapped[position] = genome.loci[index]; });
  return Object.freeze({ version: GENOME_VERSION, loci: Object.freeze(mapped) });
}
export const MUTATION_RATE = 0.01;
export const WEIGHT_LIMIT = 10;

const legacyHidden = [
  [0, { Fome: 1.1, "Comida próxima": 1.02 }],
  [0, { Sede: 1.1, "Água na margem": 1.02 }],
  [-0.25, { Sono: 1.5 }],
  [0, { "Odor E": 9, "Odor D": -9, "Comida E": 1.2, "Comida D": -1.2 }],
  [0, { "Rastro E": 5, "Rastro D": -5, "Som E": 0.45, "Som D": -0.45 }],
  [0, { "Água E": 1.1, "Água D": -1.1 }],
  [0, { Oscilação: 1, "Criatura D": 0.5, "Criatura E": -0.5, "Terra E": 0.04, "Terra D": -0.04 }],
  [0, { "Rastro F": 1.4, "Comida C": 0.35, "Grama C": 0.25, "Água C": -0.9 }],
];
const legacyOutputs = [
  [0, { H4: -1.45, H5: -1.35, H6: -0.32, H7: 0.22 }],
  [0.95, { H3: -0.25, H8: 0.3 }],
  [-1.9, { H1: 2.6 }],
  [-1.9, { H2: 2.65 }],
  [-0.95, { H3: 2.1 }],
  [-2, {}],
  [0.45, {}],
];
const encode = (rows, names) =>
  rows.flatMap(([bias, weights]) => [bias, ...names.map((name) => weights[name] ?? 0)]);
// The two tanh pairs react to directional differences most strongly near their state-dependent thresholds.
const wasteAndDrive = [
  [-0.4, { "Necessidade intestinal": 1.5 }],
  [0, { "Resíduo E": 5, "Resíduo D": -5 }],
  [-5.4, { "Rastro E": 4, "Rastro D": -4, "Som E": 0.7, "Som D": -0.7,
    "Criatura E": 0.3, "Criatura D": -0.3, "Impulso reprodutivo": 6 }],
  [-5.4, { "Rastro E": -4, "Rastro D": 4, "Som E": -0.7, "Som D": 0.7,
    "Criatura E": -0.3, "Criatura D": 0.3, "Impulso reprodutivo": 6 }],
  [-4.1, { "Rastro E": 4, "Rastro D": -4, "Som E": 0.7, "Som D": -0.7,
    "Criatura E": 0.3, "Criatura D": -0.3, "Recuperação reprodutiva": 4.1 }],
  [-4.1, { "Rastro E": -4, "Rastro D": 4, "Som E": -0.7, "Som D": 0.7,
    "Criatura E": -0.3, "Criatura D": 0.3, "Recuperação reprodutiva": 4.1 }],
];
const referenceOutputs = [...legacyOutputs, [-0.85, { H9: 2.2 }]];
export const REFERENCE_GENOME = Object.freeze({
  version: GENOME_VERSION,
  loci: Object.freeze([...encode([...legacyHidden, ...wasteAndDrive], INPUTS), ...encode(referenceOutputs, HIDDEN)]),
});
const steering = [0, { H4: -1.45, H6: -0.32, H7: 0.22, H10: 1.8, H11: -1.7, H12: 1.7, H13: 1.7, H14: -1.7 }];
const legacyFounderHidden = [...legacyHidden.slice(0, -1), [-0.7, {
  "Proximidade de parceiro": 1.3, "Prontidão reprodutiva": 0.7, Saúde: 0.15, "Rastro F": 0.1,
}]];
const legacyFounderOutputs = [legacyOutputs[0], [1.08, { H3: -0.25 }], ...legacyOutputs.slice(2, 5),
  [-0.42, { H8: 1.9 }], legacyOutputs[6]];
const legacyFounderLoci = [...encode(legacyFounderHidden, LEGACY_INPUTS), ...encode(legacyFounderOutputs, LEGACY_HIDDEN)];
const founderLoci = [
  ...encode([...legacyFounderHidden.slice(0, -1), [-0.85, {
    ...legacyFounderHidden.at(-1)[1], "Impulso reprodutivo": 0.25,
  }], ...wasteAndDrive], INPUTS),
  ...encode([steering, ...legacyFounderOutputs.slice(1), referenceOutputs.at(-1)], HIDDEN),
];
export const SOCIAL_GENOME = Object.freeze({ version: GENOME_VERSION, loci: Object.freeze(founderLoci) });

export function random(rng) {
  rng.state = (Math.imul(1664525, rng.state) + 1013904223) >>> 0;
  return rng.state / 4294967296;
}
export function founderGenome(rng, fertile = true) {
  return {
    version: GENOME_VERSION,
    loci: (fertile ? founderLoci : REFERENCE_GENOME.loci).map((value) => value + (random(rng) - 0.5) * 0.1),
  };
}
export function inheritGenome(a, b, rng, rate = MUTATION_RATE) {
  a = migrateGenome(a);
  b = migrateGenome(b);
  return {
    version: GENOME_VERSION,
    loci: a.loci.map((value, i) => {
      const inherited = random(rng) < 0.5 ? value : b.loci[i];
      const mutate = random(rng) < rate;
      const offset = random(rng);
      return mutate
        ? Math.max(-WEIGHT_LIMIT, Math.min(WEIGHT_LIMIT, inherited + (offset - 0.5) * 0.18))
        : inherited;
    }),
  };
}

// Keep the appearance projection in the original locus order across schema versions.
function projection(genome, channel) {
  let sum = 0;
  for (let i = 0; i < legacyPositions.length; i++) {
    const baseline = legacyFounderLoci[i];
    const gene = (genome.loci[legacyPositions[i]] - baseline) / (1 + Math.abs(baseline));
    sum += gene * Math.sin((i + 1) * channel * 1.61803398875);
  }
  return 0.5 + 0.5 * Math.tanh(sum / 0.23);
}
export function phenotype(genome) {
  genome = migrateGenome(genome);
  const hsl = (h, s, l) => `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`;
  return {
    color: hsl(15 + 300 * projection(genome, 2), 42 + 18 * projection(genome, 3), 47 + 11 * projection(genome, 4)),
    iris: hsl(15 + 320 * projection(genome, 5), 55 + 22 * projection(genome, 6), 23 + 14 * projection(genome, 7)),
    lifespan: 240 + 240 * projection(genome, 8),
  };
}

function layer(names, sources, values, loci, offset, activate) {
  const stride = sources.length + 1;
  return names.map((name, i) => {
    const start = offset + stride * i;
    const bias = loci[start];
    let sum = bias;
    for (let j = 0; j < sources.length; j++) sum += loci[start + j + 1] * values[j];
    return {
      name, bias, sum, value: activate(sum),
      get terms() {
        return sources.map((source, j) => {
          const weight = loci[start + j + 1];
          return { source, weight, value: weight * values[j] };
        });
      },
    };
  });
}
const wasteOutputStart = INPUT_LOCI.length + (HIDDEN.length + 1) * legacyOutputNodes.length;

export function decide(input, genome = REFERENCE_GENOME) {
  genome = migrateGenome(genome);
  const values = INPUTS.map((name) => input[name] ?? 0);
  const middle = layer(HIDDEN, INPUTS, values, genome.loci, 0, Math.tanh);
  const out = layer(OUTPUTS, HIDDEN, middle.map((node) => node.value), genome.loci, INPUT_LOCI.length, (value) => value);
  // The added action must stay unavailable to migrated genomes until its row acquires a nonzero locus.
  let firstExpressed = wasteOutputStart;
  while (firstExpressed < LOCUS_COUNT && !genome.loci[firstExpressed]) firstExpressed++;
  const actions = out.slice(2, firstExpressed === LOCUS_COUNT ? -1 : undefined);
  const winner = actions.reduce((a, b) => a.value >= b.value ? a : b);
  return {
    middle,
    out,
    actions,
    winner: winner.name,
    turn: Math.tanh(out[0].value),
    speed: Math.max(0, Math.min(1, out[1].value)),
  };
}
