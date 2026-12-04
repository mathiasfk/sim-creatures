import { decide, founderGenome, inheritGenome, INPUTS, MUTATION_RATE, phenotype, populationFounderGenome, random, REFERENCE_GENOME, SOCIAL_GENOME } from "./network.mjs";
import { DEFAULT_SEED } from "./seed.mjs";
export { decide, INPUTS } from "./network.mjs";

export const DT = 1 / 24;
export const TERRAIN = {
  g: { name: "Grama", walk: true, grows: true, color: "#a7bd76" },
  ".": { name: "Terra", walk: true, grows: false, color: "#c7b585" },
  "~": {
    name: "Água",
    walk: false,
    grows: false,
    water: true,
    blocksVision: true,
    color: "#83b8b4",
  },
};
export const NAMES = [
  "Amora",
  "Anil",
  "Íris",
  "Sol",
  "Folha",
  "Pitanga",
  "Lila",
  "Caju",
  "Nilo",
  "Oliva",
  "Rosa",
  "Brisa",
];
export const SCENARIOS = {
  vale: "Vale das Amoras",
  river: "Duas Margens",
  food: "Busca por alimento",
  water: "Água na margem",
  rest: "Hora do descanso",
  trail: "Na pista do rastro",
  reproduction: "Dois pais",
  bodies: "Cadáver próximo",
  social: "Rastro com impulso alto",
  "social-recovery": "Rastro durante recuperação",
};
export const VISION = 3.25,
  HEARING = 3.8,
  SMELL = 7,
  RADIUS = 0.46;
const TAU = 2 * Math.PI,
  clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function tile(w, x, y) {
  return w.map[Math.floor(y)]?.[Math.floor(x)];
}
export function index(w, x, y) {
  return Math.floor(y) * w.width + Math.floor(x);
}
function point(c, angle, r) {
  return { x: c.x + Math.cos(angle) * r, y: c.y + Math.sin(angle) * r };
}
function distanceToTile(x, y, column, row) {
  return Math.hypot(
    x - clamp(x, column, column + 1),
    y - clamp(y, row, row + 1),
  );
}
export function fits(w, x, y) {
  for (let row = Math.floor(y - RADIUS); row <= Math.floor(y + RADIUS); row++) {
    for (
      let column = Math.floor(x - RADIUS);
      column <= Math.floor(x + RADIUS);
      column++
    ) {
      if (
        !TERRAIN[tile(w, column, row)]?.walk &&
        distanceToTile(x, y, column, row) < RADIUS
      )
        return false;
    }
  }
  return true;
}
export function nearWater(w, c) {
  for (let y = Math.floor(c.y - 1); y <= Math.floor(c.y + 1); y++)
    for (let x = Math.floor(c.x - 1); x <= Math.floor(c.x + 1); x++) {
      if (
        TERRAIN[tile(w, x, y)]?.water &&
        distanceToTile(c.x, c.y, x, y) <= 0.82
      )
        return true;
    }
  return false;
}
const inside = (w, x, y) => x >= 0 && y >= 0 && x < w.width && y < w.height;
const foodReach = (f, c) => f.ready && dist(f, c) < 0.65;
const available = (f, c) => f.reservedBy === null || f.reservedBy === c.id;
function foodAt(w, c) {
  return w.food.some((f) => foodReach(f, c) && available(f, c));
}
function odors(w, p, id, foodNearby) {
  let food = 0,
    trail = 0;
  for (const f of foodNearby)
    if (f.ready) food += f.portion * Math.max(0, 1 - dist(p, f) / SMELL) ** 2;
  for (let y = Math.floor(p.y - 2); y <= Math.floor(p.y + 2); y++)
    for (let x = Math.floor(p.x - 2); x <= Math.floor(p.x + 2); x++) {
      if (!inside(w, x, y)) continue;
      const deposits = w.trails.get(index(w, x, y));
      if (!deposits) continue;
      const weight = Math.max(
        0,
        1 - Math.hypot(p.x - x - 0.5, p.y - y - 0.5) / 2,
      );
      for (const [owner, { tick }] of deposits)
        if (owner !== id)
          trail += weight * Math.max(0, 1 - ((w.tick - tick) * DT) / 18);
    }
  return { food: clamp(food), trail: clamp(trail / 2) };
}
function ray(w, c, offset, foodNearby, creaturesNearby, bodiesNearby) {
  const angle = c.angle + offset;
  const found = { Grama: 0, Terra: 0, Água: 0, Comida: 0, Criatura: 0 };
  let end = c, body = 0;
  for (let r = 0.28; r <= VISION; r += 0.18) {
    const p = point(c, angle, r),
      t = tile(w, p.x, p.y);
    if (!t) break;
    end = p;
    const v = 1 - r / (VISION + 0.1),
      name = TERRAIN[t].name;
    found[name] = Math.max(found[name], v);
    if (foodNearby.some((f) => f.ready && (f.x - p.x) ** 2 + (f.y - p.y) ** 2 < 0.38 ** 2))
      found.Comida = Math.max(found.Comida, v);
    if (creaturesNearby.some((a) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 < RADIUS ** 2))
      found.Criatura = Math.max(found.Criatura, v);
    if (TERRAIN[t].blocksVision) break;
    if (bodiesNearby.some((a) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 < RADIUS ** 2))
      body = Math.max(body, v);
  }
  return { end, found, body };
}
const CELL_SIZE = 4;
const spatialKey = (p) => Math.floor(p.x / CELL_SIZE) + "," + Math.floor(p.y / CELL_SIZE);
function addToCell(cells, item, key = spatialKey(item)) {
  const bucket = cells.get(key);
  if (bucket) bucket.push(item);
  else cells.set(key, [item]);
}
function removeFromCell(cells, item, key = spatialKey(item)) {
  const bucket = cells.get(key);
  bucket.splice(bucket.indexOf(item), 1);
  if (!bucket.length) cells.delete(key);
}
function spatialIndex(items) {
  const cells = new Map();
  for (const item of items) addToCell(cells, item);
  return cells;
}
function around(cells, p, radius) {
  const results = [];
  for (let y = Math.floor((p.y - radius) / CELL_SIZE); y <= Math.floor((p.y + radius) / CELL_SIZE); y++)
    for (let x = Math.floor((p.x - radius) / CELL_SIZE); x <= Math.floor((p.x + radius) / CELL_SIZE); x++) {
      const bucket = cells.get(x + "," + y);
      if (bucket) results.push(...bucket);
    }
  return results;
}
export const WASTE_LIFETIME = 40;
export const WASTE_RANGE = 3.5;
export const WASTE_DAMAGE_RANGE = 0.85;
export const WASTE_DAMAGE = 0.055;
export const BOWEL_MIN = 0.24;
export const BODY_LIFETIME = 40;
export const BODY_SCENT_RANGE = 3.5;
export const BODY_DAMAGE_RANGE = 1.3;
export const BODY_DAMAGE = 0.07;

export function wasteFreshness(w, deposit) {
  return clamp(1 - (w.tick - deposit.tick) * DT / WASTE_LIFETIME);
}
export function bodyFreshness(w, body) {
  return clamp(1 - (w.tick - body.tick) * DT / BODY_LIFETIME);
}
function bodySignal(w, point, bodies, range) {
  let total = 0;
  for (const body of bodies) {
    if (body.tick >= w.tick) continue;
    total += bodyFreshness(w, body) * Math.max(0, 1 - dist(point, body) / range);
    if (total >= 1) return 1;
  }
  return total;
}
function wasteAt(w, point, deposits, range, ownId = null) {
  let total = 0;
  for (const deposit of deposits) {
    if (deposit.tick >= w.tick || deposit.owner === ownId) continue;
    total += wasteFreshness(w, deposit) * Math.max(0, 1 - dist(point, deposit) / range);
  }
  return clamp(total);
}
export function sense(w, c, foodNearby = w.food, creaturesNearby = w.creatures,
  wasteNearby = w.waste, bodiesNearby = w.bodies) {
  const probes = [-0.85, 0, 0.85].map((a) => point(c, c.angle + a, 1));
  const samples = probes.map((p) => odors(w, p, c.id, foodNearby));
  const ears = [0, 0];
  for (const other of creaturesNearby) {
    if (other.id === c.id) continue;
    const d = dist(c, other);
    if (d >= HEARING) continue;
    const side = Math.sin(Math.atan2(other.y - c.y, other.x - c.x) - c.angle);
    const amplitude = (other.speed / 1.8) * (1 - d / HEARING);
    ears[0] += (amplitude * (1 - side)) / 2;
    ears[1] += (amplitude * (1 + side)) / 2;
  }
  const foodsVisible = foodNearby.filter((f) => f.ready && dist(f, c) < VISION + 0.38);
  const creaturesVisible = creaturesNearby.filter((other) => other.id !== c.id && dist(other, c) < VISION + RADIUS);
  const bodiesVisible = bodiesNearby.filter((body) => body.tick < w.tick &&
    bodyFreshness(w, body) > 0 && dist(body, c) < VISION + RADIUS);
  const rays = [-0.57, 0, 0.57].map((a) => ray(w, c, a, foodsVisible, creaturesVisible, bodiesVisible));
  let closest = Infinity;
  const ready = reproductiveReady(w, c);
  if (ready) {
    for (const other of creaturesNearby) {
      const distance = dist(c, other);
      if (other.id !== c.id && distance < Math.min(closest, PARTNER_RANGE) &&
          reproductiveReady(w, other) && clearPath(w, c, other)) closest = distance;
    }
  }
  const values = [
    c.hunger,
    c.thirst,
    c.sleep,
    Number(!!foodAt(w, c)),
    Number(nearWater(w, c)),
    samples[0].food,
    samples[2].food,
    ...samples.map((s) => s.trail),
    ...ears.map((v) => clamp(v)),
    ...rays.flatMap((r) => Object.values(r.found)),
    Math.sin(w.tick * DT * 0.7 + c.id * 2),
    c.health,
    Number(ready),
    Math.max(0, 1 - closest / PARTNER_RANGE),
    c.bowel,
    ...probes.map((p) => wasteAt(w, p, wasteNearby, WASTE_RANGE)),
    c.reproductiveDrive,
    recoverySeconds(w, c) / (COOLDOWN * DT),
    ...probes.map((p) => bodySignal(w, p, bodiesNearby, BODY_SCENT_RANGE)),
    ...rays.map((r) => r.body),
  ];
  return {
    input: Object.fromEntries(INPUTS.map((n, i) => [n, values[i]])),
    probes,
    rays,
    origin: { x: c.x, y: c.y, angle: c.angle },
  };
}

const ticks = (seconds) => Math.round(seconds / DT);
const FOOD_DURATION = ticks(2);
export const FRUIT_LIFETIME = 120;
const FRUIT_REGROW_DURATION = ticks(24);
const DRINK_DURATION = ticks(1.5);
const SLEEP_MIN = ticks(3);
const SLEEP_MAX = ticks(12);
const SLEEP_TARGET = 0.18;
const SLEEP_GROWTH = 0.0038;
const SLEEP_RECOVERY = 0.15;
const MATE_DURATION = ticks(3);
const BOWEL_DURATION = ticks(1);
const BOWEL_RELIEF = 0.72;
const DIGESTION = 0.52;
const DRIVE_GROWTH = 1 / 24;
const DRIVE_NEUTRAL_HEALTH = 0.8;
export const MATE_HUNGER_LIMIT = 0.4;
export const MATE_COST = Object.freeze({ hunger: 0.32, thirst: 0.17, sleep: 0.12, recovery: 30 });
const COOLDOWN = ticks(MATE_COST.recovery);
const PARTNER_RANGE = 3.25;
const MATE_REACH = 1.35;
const CRITICAL = 0.72;
const NEEDS = [
  { key: "hunger", growth: 0.0032, damage: 0.022, cause: "Fome" },
  { key: "thirst", growth: 0.005, damage: 0.049, cause: "Sede" },
  { key: "sleep", growth: SLEEP_GROWTH, damage: 0.018, cause: "Privação de sono" },
  { key: "bowel", growth: 0.0022, damage: 0.035, cause: "Pressão intestinal" },
];

function deposit(w, c) {
  const key = index(w, c.x, c.y);
  if (!w.trails.has(key)) w.trails.set(key, new Map());
  w.trails.get(key).set(c.id, { tick: w.tick, color: c.color });
}

export function stage(c) {
  return c.death ? "Morto" : c.age >= c.lifespan * 0.15 ? "Adulto" : "Jovem";
}

export function recoverySeconds(w, c) {
  const tick = c.death?.tick ?? w.tick;
  return Number.isFinite(c.fertileAt) ? clamp((c.fertileAt - tick) * DT, 0, MATE_COST.recovery) : 0;
}

export function reproductiveBlocker(w, c) {
  const lifeStage = stage(c);
  if (lifeStage === "Morto") return "death";
  if (lifeStage !== "Adulto") return "juvenile";
  if (c.activity) return "activity";
  if (w.tick < c.fertileAt) return "recovery";
  if (c.health < 0.78) return "health";
  if (c.hunger >= MATE_HUNGER_LIMIT) return "hunger";
  if (c.thirst >= CRITICAL || c.sleep >= CRITICAL) return "needs";
  return null;
}
export function reproductiveReady(w, c) {
  return reproductiveBlocker(w, c) === null;
}

function intersectsTile(a, dx, dy, x, y) {
  let first = 0;
  let last = 1;
  for (const [origin, change, lower] of [[a.x, dx, x], [a.y, dy, y]]) {
    if (change === 0) {
      if (origin < lower || origin > lower + 1) return false;
      continue;
    }
    const enter = (lower - origin) / change;
    const exit = (lower + 1 - origin) / change;
    first = Math.max(first, Math.min(enter, exit));
    last = Math.min(last, Math.max(enter, exit));
    if (first > last) return false;
  }
  return true;
}
function clearPath(w, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return fits(w, a.x, a.y);
  for (let y = Math.floor(Math.min(a.y, b.y) - RADIUS); y <= Math.floor(Math.max(a.y, b.y) + RADIUS); y++) {
    for (let x = Math.floor(Math.min(a.x, b.x) - RADIUS); x <= Math.floor(Math.max(a.x, b.x) + RADIUS); x++) {
      if (TERRAIN[tile(w, x, y)]?.walk) continue;
      if (intersectsTile(a, dx, dy, x, y) ||
          distanceToTile(a.x, a.y, x, y) < RADIUS ||
          distanceToTile(b.x, b.y, x, y) < RADIUS) return false;
      // For disjoint shapes, the closest points touch a segment endpoint or a tile corner.
      for (const cx of [x, x + 1]) {
        for (const cy of [y, y + 1]) {
          const t = clamp(((cx - a.x) * dx + (cy - a.y) * dy) / lengthSquared);
          if ((cx - a.x - t * dx) ** 2 + (cy - a.y - t * dy) ** 2 < RADIUS ** 2) return false;
        }
      }
    }
  }
  return true;
}

export function riverBank(w, x) {
  if (!w.river) return null;
  const [westEdge, eastEdge] = w.river.channel;
  return x < westEdge ? "west" : x >= eastEdge ? "east" : null;
}

function recordCrossing(w, c) {
  if (!w.river) return;
  const bank = riverBank(w, c.x);
  const journey = c.riverJourney;
  if (!bank || bank === journey.lastBank) return;
  if (journey.lastBank) {
    journey.crossings++;
    journey.firstCrossingTick ??= w.tick;
    w.events.push({ type: "crossing", tick: w.tick, id: c.id, generation: c.generation, from: journey.lastBank, to: bank });
  }
  if (bank === "east" && !journey.reachedEast) {
    w.river.eastArrivals++;
    journey.reachedEast = true;
  }
  journey.lastBank = bank;
}

function creature(w, x, y, angle, genome, parents = []) {
  const id = w.nextId++;
  const appearance = phenotype(genome);
  const bank = riverBank(w, x);
  return {
    id, x, y, angle,
    name: NAMES[id % NAMES.length] + (id < NAMES.length ? "" : " " + (id + 1)),
    ...appearance,
    speed: 0,
    genome,
    health: 1,
    hunger: 0.16,
    thirst: 0.16,
    sleep: 0.16,
    bowel: 0.16,
    reproductiveDrive: parents.length ? 0 : clamp(appearance.lifespan * 0.05 * DRIVE_GROWTH),
    damageCause: null,
    birthTick: parents.length ? w.tick : w.tick - ticks(appearance.lifespan * 0.2),
    age: parents.length ? 0 : ticks(appearance.lifespan * 0.2) * DT,
    parents: parents.map((p) => p.id),
    generation: parents.length ? 1 + Math.max(...parents.map((p) => p.generation)) : 0,
    ...(w.river ? { riverJourney: {
      birthBank: bank, lastBank: bank, crossings: 0, firstCrossingTick: null, reachedEast: bank === "east",
    } } : {}),
    fertileAt: 0,
    activity: null,
    death: null,
    last: null,
  };
}
function addFood(w, x, y, initialLifetime = ticks(FRUIT_LIFETIME)) {
  if (
    TERRAIN[tile(w, x, y)]?.grows &&
    !w.food.some((f) => Math.floor(f.x) === x && Math.floor(f.y) === y)
  )
    w.food.push({
      id: w.food.length, x: x + 0.5, y: y + 0.5,
      ready: true, portion: 1, reservedBy: null, regrow: 0, expireAt: w.tick + initialLifetime,
    });
}
function waiting(w, c) {
  const sensors = sense(w, c);
  const brain = decide(sensors.input, c.genome);
  return {
    sensors, brain, proposal: brain.winner, action: "Aguardando",
    result: "Pronto para o primeiro passo", success: null, tick: w.tick, activity: null,
  };
}
const VALE_STARTS = [
  [20, 12], [31, 13], [11, 9], [23, 19], [6, 13], [16, 20],
  [25, 5], [38, 22], [10, 25], [5, 5], [32, 20], [17, 8],
];
export const MAX_INITIAL_POPULATION = 64;
const founderStarts = (data, scenario) =>
  scenario === "vale" ? VALE_STARTS : scenario === "river" ? data.starts : null;
export function defaultInitialPopulation(data, scenario) {
  return founderStarts(data, scenario)?.length ?? null;
}

function additionalStarts(w, starts) {
  const occupied = new Set(starts.map(([x, y]) => index(w, x, y)));
  const candidates = [];
  for (let y = 0; y < w.height; y++) {
    for (let x = 0; x < w.width; x++) {
      if ((w.river && riverBank(w, x + 0.5) !== "west") || occupied.has(index(w, x, y))) continue;
      if (fits(w, x + 0.5, y + 0.5)) candidates.push([x, y]);
    }
  }
  return candidates;
}

export function createWorld(data, scenario = "vale", {
  seed = DEFAULT_SEED, mutationRate = MUTATION_RATE, founderMode = "standard", initialPopulation,
} = {}) {
  const map = data.tiles;
  const setup = { state: seed >>> 0 };
  const genetics = { state: (seed ^ 0x8d4f68b1) >>> 0 };
  const w = {
    map,
    width: map[0].length,
    height: map.length,
    tick: 0,
    scenario,
    nextId: 0,
    genetics: { state: (seed ^ 0xa46f6319) >>> 0 },
    mutationRate,
    creatures: [],
    food: [],
    events: [],
    trails: new Map(),
    waste: [],
    bodies: [],
  };
  const starts = founderStarts(data, scenario);
  if (starts) {
    const count = initialPopulation ?? starts.length;
    if (!Number.isInteger(count) || count < 1 || count > MAX_INITIAL_POPULATION)
      throw new RangeError(`Initial population must be between 1 and ${MAX_INITIAL_POPULATION}.`);
    if (scenario === "river") w.river = { channel: data.channel, eastArrivals: 0, eastBirths: 0 };
    function spawn([x, y], rng) {
      const angle = random(rng) * TAU;
      const hunger = 0.25 + random(rng) * 0.42;
      const thirst = 0.22 + random(rng) * 0.44;
      const sleep = 0.12 + random(rng) * 0.4;
      const c = creature(w, x + 0.5, y + 0.5, angle, populationFounderGenome(genetics, founderMode));
      Object.assign(c, { hunger, thirst, sleep });
      w.creatures.push(c);
    }
    for (const [i, start] of starts.entries()) {
      if (i < count) spawn(start, setup);
      // Burn the four baseline draws for omitted founders so Vale's fruit stays identical.
      else for (let j = 0; j < 4; j++) random(setup);
    }
    if (count > starts.length) {
      const placement = { state: (seed ^ 0x5da53019) >>> 0 };
      const conditions = { state: (seed ^ 0x6f19ac43) >>> 0 };
      const candidates = additionalStarts(w, starts);
      if (candidates.length < count - starts.length)
        throw new RangeError("Not enough land for the initial population.");
      // Drawing without replacement keeps every larger population a superset at reset.
      for (let i = starts.length; i < count; i++) {
        const pick = Math.floor(random(placement) * candidates.length);
        const start = candidates[pick];
        candidates[pick] = candidates[candidates.length - 1];
        candidates.pop();
        spawn(start, conditions);
      }
    }
    // Stagger initially ripe fruit without changing the seeded placement or genotypes.
    const ripeness = { state: (seed ^ 0x17c6d8e5) >>> 0 };
    const initialLifetime = () => ticks(FRUIT_LIFETIME / 2 + random(ripeness) * FRUIT_LIFETIME / 2);
    if (scenario === "river") {
      for (const [x, y] of data.food) addFood(w, x, y, initialLifetime());
    } else {
      for (let i = 0; i < 58; i++) {
        const lifetime = initialLifetime();
        addFood(w, Math.floor(random(setup) * w.width), Math.floor(random(setup) * w.height), lifetime);
      }
    }
  } else {
    const social = scenario === "social" || scenario === "social-recovery";
    const genome = scenario === "reproduction" ? founderGenome(genetics) : social ? SOCIAL_GENOME : REFERENCE_GENOME;
    const c = creature(w, 10.5, 6.5, 0, genome);
    w.creatures.push(c);
    if (scenario === "food") {
      Object.assign(c, { y: 9.5, angle: -0.55, hunger: 0.87 });
      addFood(w, 16, 9);
    }
    if (scenario === "water")
      Object.assign(c, { x: 23.5, y: 7.5, thirst: 0.88 });
    if (scenario === "rest") c.sleep = 0.96;
    if (scenario === "bodies")
      w.bodies.push({ x: 12.5, y: 5.25, angle: 0, tick: -1 });
    if (scenario === "trail") {
      const other = creature(w, 12.5, 8.5, 0, founderGenome(genetics, false));
      other.sleep = 1;
      w.creatures.push(other);
      for (let x = 12; x <= 24; x++) {
        other.x = x + 0.5;
        deposit(w, other);
        w.trails.get(index(w, other.x, other.y)).get(other.id).tick = (x - 24) * 12;
      }
      Object.assign(c, { x: 12.5, y: 9.5, angle: 0 });
    }
    if (social) {
      const recovering = scenario === "social-recovery";
      Object.assign(c, { x: 12.5, y: 9.8, reproductiveDrive: recovering ? 0 : 0.96 });
      if (recovering) c.fertileAt = COOLDOWN;
      for (let x = 12; x <= 24; x++) {
        const marker = { x: x + 0.5, y: 8.5, id: -1, color: "#a56b91" };
        deposit(w, marker);
      }
    }
    if (scenario === "reproduction") {
      const partner = creature(w, 11.65, 6.5, Math.PI, founderGenome(genetics));
      w.creatures.push(partner);
    }
  }
  for (const c of w.creatures) c.last = waiting(w, c);
  return w;
}

function updateNeeds(w, c) {
  c.age = (w.tick - c.birthTick) * DT;
  for (const { key, growth } of NEEDS) c[key] = clamp(c[key] + growth * DT);
  if (stage(c) === "Adulto" && !recoverySeconds(w, c)) {
    const healthFactor = (c.health - DRIVE_NEUTRAL_HEALTH) / (1 - DRIVE_NEUTRAL_HEALTH);
    c.reproductiveDrive = clamp(c.reproductiveDrive + DRIVE_GROWTH * healthFactor * DT);
  }
}
function updateHealth(w, c, wasteNearby, bodiesNearby) {
  if (c.age >= c.lifespan) {
    c.damageCause = "Velhice";
    return c.damageCause;
  }
  const exposure = wasteAt(w, c, wasteNearby, WASTE_DAMAGE_RANGE, c.id);
  let largest = exposure * WASTE_DAMAGE;
  const bodyDamage = bodySignal(w, c, bodiesNearby, BODY_DAMAGE_RANGE) * BODY_DAMAGE;
  let damage = largest + bodyDamage;
  let cause = largest ? "Exposição a resíduos" : null;
  if (bodyDamage > largest) {
    largest = bodyDamage;
    cause = "Exposição a corpos";
  }
  for (const { key, damage: rate, cause: name } of NEEDS) {
    const loss = rate * (Math.max(0, c[key] - CRITICAL) / (1 - CRITICAL)) ** 2;
    damage += loss;
    if (loss > largest) {
      largest = loss;
      cause = name;
    }
  }
  const healing = !damage && NEEDS.every(({ key }) => c[key] <= 0.4) ? 0.012 : 0;
  c.damageCause = cause;
  c.health = clamp(c.health + (healing - damage) * DT);
  return c.health <= 0 ? cause ?? "Saúde esgotada" : undefined;
}

function outcome(action, result, success = true, activity = null) {
  return { action, result, success, activity };
}

function startFruitRegrowth(w, f) {
  f.ready = false;
  f.portion = 0;
  f.reservedBy = null;
  f.regrow = w.tick + FRUIT_REGROW_DURATION;
}

function releaseFood(w, c) {
  const f = c.activity?.food;
  if (f?.reservedBy !== c.id) return;
  if (w.tick >= f.expireAt) startFruitRegrowth(w, f);
  else f.reservedBy = null;
}

function die(w, { c, sensors, brain }, cause, report) {
  const interrupted = c.activity ? reportActivity(c, "interrupted", cause, false) : report;
  c.last = {
    sensors, brain, proposal: brain.winner,
    ...outcome("Morto", cause, false, interrupted?.activity), tick: w.tick,
  };
  releaseFood(w, c);
  c.activity = null;
  c.speed = 0;
  c.death = { type: "death", tick: w.tick, id: c.id, cause, age: c.age, generation: c.generation };
  w.events.push(c.death);
  w.bodies.push({ x: c.x, y: c.y, angle: c.angle, tick: w.tick });
}

function advanceEnvironment(w) {
  w.waste = w.waste.filter((deposit) => wasteFreshness(w, deposit) > 0);
  w.bodies = w.bodies.filter((body) => bodyFreshness(w, body) > 0);
  for (const f of w.food) {
    if (f.ready && f.reservedBy === null && w.tick >= f.expireAt) {
      startFruitRegrowth(w, f);
    } else if (!f.ready && w.tick >= f.regrow) {
      f.ready = true;
      f.portion = 1;
      f.expireAt = w.tick + ticks(FRUIT_LIFETIME);
    }
  }
  for (const [key, owners] of w.trails) {
    for (const [id, { tick }] of owners)
      if (w.tick - tick >= ticks(18)) owners.delete(id);
    if (!owners.size) w.trails.delete(key);
  }
}
function choices(w, c, brain) {
  const permitted = {
    Comer: c.hunger > 0.12 && foodAt(w, c),
    Beber: c.thirst > 0.12 && nearWater(w, c),
    Descansar: c.sleep > 0.12,
    Acasalar: reproductiveReady(w, c),
    "Fazer cocô": c.bowel >= BOWEL_MIN,
    Continuar: true,
  };
  return brain.actions.filter((n) => permitted[n.name])
    .sort((a, b) => b.value - a.value).map((n) => n.name);
}
const BODY_DIAMETER = 2 * RADIUS;
const POSITION_EPSILON = 1e-10;
function travelBeforeContact(c, neighbors, angle, length) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (const other of neighbors) {
    const x = c.x - other.x;
    const y = c.y - other.y;
    const projected = x * dx + y * dy;
    if (projected >= -POSITION_EPSILON) continue;
    const clearance = x * x + y * y - BODY_DIAMETER ** 2;
    // A creature already touching or overlapping can only travel away or tangent.
    if (clearance <= POSITION_EPSILON) return 0;
    const discriminant = projected * projected - clearance;
    if (discriminant > 0) length = Math.min(length, -projected - Math.sqrt(discriminant));
  }
  return length;
}
function move(w, c, brain, cells) {
  const old = { x: c.x, y: c.y };
  c.angle += brain.turn * 2.75 * DT;
  const requested = brain.speed * 1.8 * DT;
  const reach = BODY_DIAMETER + requested;
  const neighbors = around(cells, c, reach).filter((other) =>
    other !== c && (other.x - c.x) ** 2 + (other.y - c.y) ** 2 <= reach ** 2);
  let length = travelBeforeContact(c, neighbors, c.angle, requested);
  const straight = point(c, c.angle, length);
  let dest = straight;
  const limited = length < requested - POSITION_EPSILON;
  if (limited) {
    let score = clearPath(w, c, straight) ? length * 1.15 : 0;
    const side = brain.turn < 0 || (brain.turn === 0 && w.tick % 2 === 0) ? -1 : 1;
    for (const offset of [Math.PI / 6, Math.PI / 3, Math.PI / 2]) {
      for (const sign of [side, -side]) {
        const angle = c.angle + offset * sign;
        const travel = travelBeforeContact(c, neighbors, angle, requested);
        const value = travel * (Math.cos(offset) + 0.15);
        if (value <= score + POSITION_EPSILON) continue;
        const alternative = point(c, angle, travel);
        if (!clearPath(w, c, alternative)) continue;
        dest = alternative;
        score = value;
      }
    }
    if (score === 0) return outcome("Continuar", "Outra criatura no caminho", false);
  }
  if (!fits(w, dest.x, dest.y)) {
    c.angle += 1.25;
    return outcome("Continuar", "Passagem bloqueada", false);
  }
  const oldCell = spatialKey(c);
  c.x = dest.x;
  c.y = dest.y;
  const newCell = spatialKey(c);
  if (newCell !== oldCell) {
    removeFromCell(cells, c, oldCell);
    addToCell(cells, c, newCell);
  }
  c.speed = dist(old, c) / DT;
  if (index(w, old.x, old.y) !== index(w, c.x, c.y) || (c.speed > 0 && w.tick === 1))
    deposit(w, c);
  return outcome("Continuar", c.speed > 0 ? "Em movimento" : "Parado");
}

const activityText = {
  Comer: "Comendo", Beber: "Bebendo", Descansar: "Dormindo", Acasalar: "Acasalando", "Fazer cocô": "Fazendo cocô",
};
function reportActivity(c, status, result = activityText[c.activity.kind], success = true) {
  const { kind, elapsed, duration, partner } = c.activity;
  return outcome(kind, result, success, {
    status, elapsed, duration, partner,
    progress: status === "completed" ? 1 : Math.min(1, elapsed / duration),
  });
}
function startActivity(c, kind, duration, resource = {}) {
  c.activity = { kind, duration, elapsed: 0, ...resource };
  return reportActivity(c, "started");
}
function finishActivity(c, result, success = true) {
  const report = reportActivity(c, success ? "completed" : "interrupted", result, success);
  c.activity = null;
  return report;
}
function advanceSolo(w, c) {
  const a = c.activity;
  a.elapsed++;
  if (a.kind === "Comer") {
    const f = a.food;
    if (f.reservedBy !== c.id || !foodReach(f, c)) {
      releaseFood(w, c);
      return finishActivity(c, "Alimentação interrompida", false);
    }
    const remaining = a.serving * (1 - a.elapsed / a.duration);
    const portion = f.portion - remaining;
    c.hunger = clamp(c.hunger - portion * 0.55);
    c.bowel = clamp(c.bowel + portion * DIGESTION);
    f.portion = remaining;
    if (a.elapsed >= a.duration) {
      startFruitRegrowth(w, f);
      return finishActivity(c, "Alimento consumido");
    }
  } else if (a.kind === "Beber") {
    if (!nearWater(w, c)) return finishActivity(c, "Bebida interrompida", false);
    c.thirst = clamp(c.thirst - 0.55 / a.duration);
    if (a.elapsed >= a.duration) return finishActivity(c, "Bebeu na margem");
  } else if (a.kind === "Fazer cocô") {
    if (c.bowel < BOWEL_MIN) return finishActivity(c, "Evacuação interrompida", false);
    if (a.elapsed >= a.duration) {
      const deposit = { x: c.x, y: c.y, owner: c.id, tick: w.tick };
      w.waste.push(deposit);
      w.events.push({ type: "waste", ...deposit });
      c.bowel = clamp(c.bowel - BOWEL_RELIEF);
      return finishActivity(c, "Evacuação concluída");
    }
  } else {
    c.sleep = clamp(c.sleep - SLEEP_RECOVERY * DT);
    if (a.elapsed >= SLEEP_MAX || (a.elapsed >= SLEEP_MIN && c.sleep <= SLEEP_TARGET))
      return finishActivity(c, "Descanso concluído");
  }
  return reportActivity(c, "active");
}

function birthSpot(w, a, b, cells) {
  const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const direction = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
  for (const radius of [0, 0.75, 1.15, 1.55]) {
    const directions = radius ? 12 : 1;
    for (let i = 0; i < directions; i++) {
      const p = point(center, direction + i * TAU / directions, radius);
      if (fits(w, p.x, p.y) && clearPath(w, a, p) &&
          around(cells, p, BODY_DIAMETER).every((other) => dist(p, other) >= BODY_DIAMETER)) return p;
    }
  }
}
function advancePair(w, a, b, reports, newborns, cells) {
  if (!b || b.activity?.kind !== "Acasalar" || b.activity.partner !== a.id) {
    reports.set(a.id, finishActivity(a, "Acasalamento interrompido", false));
    return;
  }
  const finish = (message, success) => {
    for (const parent of [a, b]) reports.set(parent.id, finishActivity(parent, message, success));
  };
  if (dist(a, b) > MATE_REACH || !clearPath(w, a, b) ||
      a.health < 0.7 || b.health < 0.7) {
    finish("Acasalamento interrompido", false);
    return;
  }
  if (a.hunger >= MATE_HUNGER_LIMIT || b.hunger >= MATE_HUNGER_LIMIT) {
    finish("Acasalamento interrompido por fome", false);
    return;
  }
  a.activity.elapsed++;
  b.activity.elapsed++;
  if (a.activity.elapsed < MATE_DURATION) {
    for (const parent of [a, b]) reports.set(parent.id, reportActivity(parent, "active"));
    return;
  }
  const spot = birthSpot(w, a, b, cells);
  if (!spot) {
    finish("Sem lugar para o filhote", false);
    return;
  }
  const parents = [a, b].sort((p, q) => p.id - q.id);
  const genome = inheritGenome(parents[0].genome, parents[1].genome, w.genetics, w.mutationRate);
  const child = creature(w, spot.x, spot.y, random(w.genetics) * TAU, genome, parents);
  newborns.push(child);
  addToCell(cells, child);
  for (const parent of parents) {
    for (const key of ["hunger", "thirst", "sleep"]) parent[key] = clamp(parent[key] + MATE_COST[key]);
    parent.reproductiveDrive = 0;
    parent.fertileAt = w.tick + COOLDOWN;
  }
  const birth = { type: "birth", tick: w.tick, id: child.id, parents: child.parents, generation: child.generation };
  if (w.river) {
    birth.bank = child.riverJourney.birthBank;
    if (birth.bank === "east") w.river.eastBirths++;
  }
  w.events.push(birth);
  finish("Filhote nasceu", true);
}

function sleepDuration(c) {
  const firstStep = Math.min(1, c.sleep + SLEEP_GROWTH * DT) - SLEEP_RECOVERY * DT;
  const remaining = Math.ceil((firstStep - SLEEP_TARGET) / ((SLEEP_RECOVERY - SLEEP_GROWTH) * DT));
  return clamp(1 + remaining, SLEEP_MIN, SLEEP_MAX);
}

const rankPairs = (a, b) => a.distance - b.distance || a.first - b.first || a.second - b.second;
function pairCandidates(w, frames, cells) {
  const candidates = new Set(frames.filter((f) => reproductiveReady(w, f.c) && f.choices[0] === "Acasalar").map(({ c }) => c));
  const pairs = [];
  for (const a of candidates) {
    for (const b of around(cells, a, MATE_REACH)) {
      if (b.id <= a.id || !candidates.has(b)) continue;
      const distance = dist(a, b);
      if (distance <= MATE_REACH && clearPath(w, a, b))
        pairs.push({ a, b, distance, first: a.id, second: b.id });
    }
  }
  return pairs.sort(rankPairs);
}
function beginEating(frames, reports) {
  const claims = [];
  for (const f of frames) {
    if (reports.has(f.c.id) || f.choices.find((name) => name !== "Acasalar") !== "Comer") continue;
    for (const fruit of f.foodNearby) {
      if (foodReach(fruit, f.c) && available(fruit, f.c))
        claims.push({ c: f.c, fruit, distance: dist(fruit, f.c), first: f.c.id, second: fruit.id });
    }
  }
  for (const { c, fruit } of claims.sort(rankPairs)) {
    if (reports.has(c.id) || fruit.reservedBy !== null) continue;
    fruit.reservedBy = c.id;
    reports.set(c.id, startActivity(c, "Comer", FOOD_DURATION, { food: fruit, serving: fruit.portion }));
  }
}

export function step(w) {
  w.tick++;
  advanceEnvironment(w);
  for (const c of w.creatures) updateNeeds(w, c);
  const ordered = [...w.creatures].sort((a, b) => a.id - b.id);
  const creatureCells = spatialIndex(ordered);
  const foodCells = spatialIndex(w.food.filter((f) => f.ready));
  const wasteCells = spatialIndex(w.waste);
  const bodyCells = spatialIndex(w.bodies);
  const frames = ordered.map((c) => {
    const foodNearby = around(foodCells, c, SMELL + 1);
    const nearby = around(creatureCells, c, HEARING);
    const wasteNearby = around(wasteCells, c, WASTE_RANGE + 1);
    const bodiesNearby = around(bodyCells, c, Math.max(VISION + RADIUS, BODY_SCENT_RANGE + 1));
    const sensors = sense(w, c, foodNearby, nearby, wasteNearby, bodiesNearby);
    const brain = decide(sensors.input, c.genome);
    return { c, sensors, brain, foodNearby, wasteNearby, bodiesNearby, choices: choices(w, c, brain) };
  });
  const reports = new Map();
  for (const { c } of frames) {
    c.speed = 0;
    if (c.activity && !["Acasalar", "Fazer cocô"].includes(c.activity.kind) && c.age < c.lifespan) {
      reports.set(c.id, advanceSolo(w, c));
    }
  }
  const survivors = frames.filter((frame) => {
    const cause = updateHealth(w, frame.c, frame.wasteNearby, frame.bodiesNearby);
    if (!cause) return true;
    die(w, frame, cause, reports.get(frame.c.id));
    removeFromCell(creatureCells, frame.c);
    return false;
  });
  w.creatures = survivors.map((frame) => frame.c);
  // Intestinal relief and deposition require surviving the full activity.
  for (const { c } of survivors) {
    if (c.activity?.kind === "Fazer cocô") reports.set(c.id, advanceSolo(w, c));
  }
  const byId = new Map(w.creatures.map((c) => [c.id, c]));
  const pairs = pairCandidates(w, survivors.filter(({ c }) => !reports.has(c.id)), creatureCells);
  const newborns = [];
  for (const { c } of survivors) {
    if (c.activity?.kind === "Acasalar" && !reports.has(c.id))
      advancePair(w, c, byId.get(c.activity.partner), reports, newborns, creatureCells);
  }
  for (const { a, b } of pairs) {
    if (reports.has(a.id) || reports.has(b.id)) continue;
    reports.set(a.id, startActivity(a, "Acasalar", MATE_DURATION, { partner: b.id }));
    reports.set(b.id, startActivity(b, "Acasalar", MATE_DURATION, { partner: a.id }));
  }
  beginEating(survivors, reports);
  // Reverse movement priority each tick while keeping sensing and pairing order stable.
  for (const { c, sensors, brain, choices: allowed } of w.tick % 2 ? survivors : survivors.reverse()) {
    let report = reports.get(c.id);
    if (!report) {
      const action = allowed.find((name) => name !== "Acasalar" && name !== "Comer");
      if (action === "Beber") report = startActivity(c, action, DRINK_DURATION);
      else if (action === "Descansar") report = startActivity(c, action, sleepDuration(c));
      else if (action === "Fazer cocô") report = startActivity(c, action, BOWEL_DURATION);
      else report = move(w, c, brain, creatureCells);
    }
    recordCrossing(w, c);
    c.last = { sensors, brain, proposal: brain.winner, ...report, tick: w.tick };
  }
  w.creatures.push(...newborns);
  for (const child of newborns) child.last = waiting(w, child);
}
