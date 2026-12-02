import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { createWorld, dist, DT, stage, step } from "../src/engine.mjs";
import { founderGenome, LOCI, phenotype } from "../src/network.mjs";

const data = JSON.parse(readFileSync(new URL("../data/world.json", import.meta.url)));
const [, , modeOrDuration, ...seedArgs] = process.argv;
const cohortsOnly = modeOrDuration === "--cohorts";
const socialOnly = modeOrDuration === "--social";
const duration = Number(cohortsOnly || socialOnly ? 600 : modeOrDuration ?? 600);
const seeds = seedArgs.length ? seedArgs.map(Number) : [42, 17, 73];
if (!Number.isFinite(duration) || duration <= 0 || !seeds.every(Number.isInteger))
  throw Error("Usage: node scripts/calibrate.mjs [seconds | --cohorts | --social] [seed ...]");

function compareCohorts(seed) {
  const source = createWorld(data, "vale", { seed });
  const founders = source.creatures.map((c) => c.genome);
  const descendants = new Map();
  while (source.creatures.length && source.tick < Math.round(duration / DT) &&
         descendants.size < founders.length) {
    step(source);
    for (const c of source.creatures) {
      if (c.generation >= 2 && descendants.size < founders.length)
        descendants.set(c.id, c.genome);
    }
  }
  if (descendants.size !== founders.length) {
    console.log(JSON.stringify({ seed, availableDescendants: descendants.size, required: founders.length }));
    return;
  }
  for (const [cohort, genomes] of [["founders", founders], ["descendants", [...descendants.values()]]]) {
    let survivors = 0;
    const ages = [];
    for (const rotation of [0, 4, 8]) {
      const w = createWorld(data, "vale", { seed });
      for (const [i, c] of w.creatures.entries()) {
        const genome = genomes[(i + rotation) % genomes.length];
        Object.assign(c, phenotype(genome), { genome, age: 72, birthTick: -Math.round(72 / DT), fertileAt: Infinity });
      }
      while (w.creatures.length && w.tick < Math.round(120 / DT)) step(w);
      survivors += w.creatures.length;
      ages.push(...w.events.filter((e) => e.type === "death").map((e) => e.age - 72));
    }
    console.log(JSON.stringify({
      seed, cohort, started: genomes.length * 3, survivors,
      meanAmongDeathsSeconds: ages.length ? Number((ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1)) : null,
    }));
  }
}

function compareSocialRoutes() {
  const site = { x: 14.8, y: 8.55, tick: 0, owner: 991 };
  for (const mode of ["high drive", "recovering", "high drive, no trail", "high drive, waste on trail"]) {
    const w = createWorld(data, mode === "recovering" ? "social-recovery" : "social");
    if (mode === "high drive, no trail") w.trails.clear();
    if (mode === "high drive, waste on trail") w.waste.push(site);
    const [c] = w.creatures;
    const trajectory = [[c.x, c.y]];
    let first;
    let closest = dist(c, site);
    for (let tick = 1; tick <= 72; tick++) {
      step(w);
      if (tick === 1) first = c.last.brain.turn;
      if (tick % 24 === 0) trajectory.push([c.x, c.y]);
      closest = Math.min(closest, dist(c, site));
    }
    console.log(JSON.stringify({ mode, firstTurn: rounded(first), closestToWasteSite: rounded(closest),
      health: Number(c.health.toFixed(5)), trajectory: trajectory.map((p) => p.map(rounded)) }));
  }
}

const rounded = (value) => Number(value.toFixed(3));
function compareWasteRoutes(seed) {
  const variant = founderGenome({ state: seed });
  const turnLocus = LOCI.findIndex(({ id }) => id === "hidden:h10>output:turn");
  const site = { x: 14.8, y: 9.15, tick: 0, owner: 991 };
  for (const [mode, polluted, weight] of [["clean route", false, 1], ["waste", true, 1],
    ["waste, weight zeroed", true, 0], ["waste, weight inverted", true, -1]]) {
    const w = createWorld(data, "social", { seed });
    const [c] = w.creatures;
    const genome = { ...variant, loci: [...variant.loci] };
    genome.loci[turnLocus] *= weight;
    w.trails.clear();
    Object.assign(c, { x: 12.5, y: 9.5, genome, reproductiveDrive: 0 });
    if (polluted) w.waste.push(site);
    let closest = dist(c, site);
    let exposureTicks = 0;
    const trajectory = [[c.x, c.y]];
    for (let tick = 1; tick <= 48; tick++) {
      step(w);
      closest = Math.min(closest, dist(c, site));
      exposureTicks += Number(c.damageCause === "Exposição a resíduos");
      if (tick % 24 === 0) trajectory.push([c.x, c.y]);
    }
    console.log(JSON.stringify({ seed, mode, closest: rounded(closest), exposureTicks,
      health: Number(c.health.toFixed(5)), trajectory: trajectory.map((p) => p.map(rounded)) }));
  }
}

if (socialOnly) compareSocialRoutes();
for (const seed of seeds) {
  if (socialOnly) {
    compareWasteRoutes(seed);
    continue;
  }
  if (cohortsOnly) {
    compareCohorts(seed);
    continue;
  }
  for (const mutationRate of [0.01, 0]) {
    const w = createWorld(data, "vale", { seed, mutationRate });
    const mature = new Set();
    const timings = [];
    let peak = w.creatures.length;
    while (w.creatures.length && w.tick < Math.round(duration / DT)) {
      const before = performance.now();
      step(w);
      timings.push({ population: w.creatures.length, ms: performance.now() - before });
      peak = Math.max(peak, w.creatures.length);
      for (const c of w.creatures) if (c.generation && stage(c) === "Adulto") mature.add(c.id);
    }
    const births = w.events.filter((event) => event.type === "birth");
    const deaths = w.events.filter((event) => event.type === "death");
    const causes = {};
    for (const event of deaths) causes[event.cause] = (causes[event.cause] ?? 0) + 1;
    const nearPeak = timings.filter((timing) => timing.population >= peak * 0.9).map(({ ms }) => ms).sort((a, b) => a - b);
    const recordedMs = timings.reduce((sum, { ms }) => sum + ms, 0);
    console.log(JSON.stringify({
      seed, mutationRate,
      births: births.length, wastesDeposited: w.events.filter((event) => event.type === "waste").length, alive: w.creatures.length, peak,
      generation: births.reduce((max, event) => Math.max(max, event.generation), 0),
      matured: mature.size,
      extinctAtSeconds: w.creatures.length ? null : Number((w.tick * DT).toFixed(2)),
      causes,
      meanDeathAgeSeconds: deaths.length
        ? Number((deaths.reduce((sum, event) => sum + event.age, 0) / deaths.length).toFixed(1))
        : null,
      stepsPerSecond: Math.round(1000 * timings.length / recordedMs),
      p95MsNearPeak: Number((nearPeak[Math.floor((nearPeak.length - 1) * 0.95)] ?? 0).toFixed(2)),
    }));
  }
}
