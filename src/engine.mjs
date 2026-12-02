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
export const COLORS = [
  "#d78255",
  "#6495bf",
  "#b07eb4",
  "#d1ac45",
  "#76a189",
  "#cc7380",
  "#9e88b6",
  "#bf945e",
  "#699eac",
  "#9baa5f",
  "#c88498",
  "#7396b1",
];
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
  food: "Busca por alimento",
  water: "Água na margem",
  rest: "Hora do descanso",
  trail: "Na pista do rastro",
};
export const VISION = 3.25,
  HEARING = 3.8,
  SMELL = 7,
  RADIUS = 0.46;
const TAU = 2 * Math.PI,
  clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function generator(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const rayNames = ["E", "C", "D"];
export const INPUTS = [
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
  ...rayNames.flatMap((n) =>
    ["Grama", "Terra", "Água", "Comida", "Criatura"].map((k) => k + " " + n),
  ),
  "Oscilação",
];
// Cada linha especifica um neurônio denso, com pesos não listados iguais a zero.
const hidden = [
  ["Apetite", 0, { Fome: 1.1, "Comida próxima": 1.02 }],
  ["Hidratação", 0, { Sede: 1.1, "Água na margem": 1.02 }],
  ["Fadiga", -0.25, { Sono: 1.5 }],
  [
    "Comida à esquerda",
    0,
    { "Odor E": 9, "Odor D": -9, "Comida E": 1.2, "Comida D": -1.2 },
  ],
  [
    "Pista à esquerda",
    0,
    { "Rastro E": 5, "Rastro D": -5, "Som E": 0.45, "Som D": -0.45 },
  ],
  ["Água à esquerda", 0, { "Água E": 1.1, "Água D": -1.1 }],
  [
    "Exploração",
    0,
    {
      Oscilação: 1,
      "Criatura D": 0.5,
      "Criatura E": -0.5,
      "Terra E": 0.04,
      "Terra D": -0.04,
    },
  ],
  [
    "Caminho à frente",
    0,
    { "Rastro F": 1.4, "Comida C": 0.35, "Grama C": 0.25, "Água C": -0.9 },
  ],
];
const outputs = [
  [
    "Giro",
    0,
    {
      "Comida à esquerda": -1.45,
      "Pista à esquerda": -1.35,
      "Água à esquerda": -0.32,
      Exploração: 0.22,
    },
  ],
  ["Velocidade", 0.95, { Fadiga: -0.25, "Caminho à frente": 0.3 }],
  ["Comer", -1.9, { Apetite: 2.6 }],
  ["Beber", -1.9, { Hidratação: 2.65 }],
  ["Descansar", -0.95, { Fadiga: 2.1 }],
  ["Continuar", 0.45, {}],
];
function layer(defs, inputs, activate) {
  return defs.map(([name, bias, weights]) => {
    const terms = Object.entries(weights).map(([source, weight]) => ({
      source,
      weight,
      value: weight * inputs[source],
    }));
    const sum = terms.reduce((a, b) => a + b.value, bias);
    return { name, bias, terms, sum, value: activate(sum) };
  });
}
export function decide(input) {
  const middle = layer(hidden, input, Math.tanh);
  const out = layer(
    outputs,
    Object.fromEntries(middle.map((n) => [n.name, n.value])),
    (x) => x,
  );
  const winner = out.slice(2).reduce((a, b) => (a.value >= b.value ? a : b));
  return {
    middle,
    out,
    winner: winner.name,
    turn: Math.tanh(out[0].value),
    speed: clamp(out[1].value),
  };
}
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
function foodAt(w, c) {
  return w.food.find((f) => f.ready && dist(f, c) < 0.65);
}
function odors(w, p, id) {
  let food = 0,
    trail = 0;
  for (const f of w.food)
    if (f.ready) food += Math.max(0, 1 - dist(p, f) / SMELL) ** 2;
  for (let y = Math.floor(p.y - 2); y <= Math.floor(p.y + 2); y++)
    for (let x = Math.floor(p.x - 2); x <= Math.floor(p.x + 2); x++) {
      if (!inside(w, x, y)) continue;
      const deposits = w.trails.get(index(w, x, y));
      if (!deposits) continue;
      const weight = Math.max(
        0,
        1 - Math.hypot(p.x - x - 0.5, p.y - y - 0.5) / 2,
      );
      for (const [owner, t] of deposits)
        if (owner !== id)
          trail += weight * Math.max(0, 1 - ((w.tick - t) * DT) / 18);
    }
  return { food: clamp(food), trail: clamp(trail / 2) };
}
function ray(w, c, offset) {
  const angle = c.angle + offset;
  const found = { Grama: 0, Terra: 0, Água: 0, Comida: 0, Criatura: 0 };
  let end = c;
  for (let r = 0.28; r <= VISION; r += 0.18) {
    const p = point(c, angle, r),
      t = tile(w, p.x, p.y);
    if (!t) break;
    end = p;
    const v = 1 - r / (VISION + 0.1),
      name = TERRAIN[t].name;
    found[name] = Math.max(found[name], v);
    if (w.food.some((f) => f.ready && dist(f, p) < 0.38))
      found.Comida = Math.max(found.Comida, v);
    if (w.creatures.some((a) => a.id !== c.id && dist(a, p) < RADIUS))
      found.Criatura = Math.max(found.Criatura, v);
    if (TERRAIN[t].blocksVision) break;
  }
  return { end, found };
}
export function sense(w, c) {
  const probes = [-0.85, 0, 0.85].map((a) => point(c, c.angle + a, 1));
  const samples = probes.map((p) => odors(w, p, c.id));
  const ears = [0, 0];
  for (const other of w.creatures) {
    if (other.id === c.id) continue;
    const d = dist(c, other);
    if (d >= HEARING) continue;
    const side = Math.sin(Math.atan2(other.y - c.y, other.x - c.x) - c.angle);
    const amplitude = (other.speed / 1.8) * (1 - d / HEARING);
    ears[0] += (amplitude * (1 - side)) / 2;
    ears[1] += (amplitude * (1 + side)) / 2;
  }
  const rays = [-0.57, 0, 0.57].map((a) => ray(w, c, a));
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
  ];
  return {
    input: Object.fromEntries(INPUTS.map((n, i) => [n, values[i]])),
    probes,
    rays,
    origin: { x: c.x, y: c.y, angle: c.angle },
  };
}
function deposit(w, c) {
  const key = index(w, c.x, c.y);
  if (!w.trails.has(key)) w.trails.set(key, new Map());
  w.trails.get(key).set(c.id, w.tick);
}
function creature(id, x, y, angle, rng) {
  return {
    id,
    x,
    y,
    angle,
    speed: 0,
    hunger: 0.25 + rng() * 0.42,
    thirst: 0.22 + rng() * 0.44,
    sleep: 0.12 + rng() * 0.4,
    name: NAMES[id],
    color: COLORS[id],
    last: null,
  };
}
function addFood(w, x, y) {
  if (
    TERRAIN[tile(w, x, y)]?.grows &&
    !w.food.some((f) => Math.floor(f.x) === x && Math.floor(f.y) === y)
  )
    w.food.push({ x: x + 0.5, y: y + 0.5, ready: true, regrow: 0 });
}
export function createWorld(data, scenario = "vale") {
  const map = data.tiles,
    rng = generator(42);
  const w = {
    map,
    width: map[0].length,
    height: map.length,
    tick: 0,
    scenario,
    creatures: [],
    food: [],
    trails: new Map(),
  };
  if (scenario === "vale") {
    const starts = [
      [20, 12],
      [31, 13],
      [11, 9],
      [23, 19],
      [6, 13],
      [16, 20],
      [25, 5],
      [38, 22],
      [10, 25],
      [5, 5],
      [32, 20],
      [17, 8],
    ];
    starts.forEach(([x, y], i) =>
      w.creatures.push(creature(i, x + 0.5, y + 0.5, rng() * TAU, rng)),
    );
    for (let i = 0; i < 58; i++)
      addFood(w, Math.floor(rng() * w.width), Math.floor(rng() * w.height));
  } else {
    const c = creature(0, 10.5, 6.5, 0, rng);
    w.creatures.push(c);
    Object.assign(c, { hunger: 0.16, thirst: 0.16, sleep: 0.16 });
    if (scenario === "food") {
      Object.assign(c, { y: 9.5, angle: -0.55, hunger: 0.87 });
      addFood(w, 16, 9);
    }
    if (scenario === "water")
      Object.assign(c, { x: 23.5, y: 7.5, thirst: 0.88 });
    if (scenario === "rest") c.sleep = 0.96;
    if (scenario === "trail") {
      const other = creature(1, 12.5, 8.5, 0, rng);
      other.sleep = 1;
      w.creatures.push(other);
      for (let x = 12; x <= 24; x++) {
        other.x = x + 0.5;
        deposit(w, other);
        w.trails.get(index(w, other.x, other.y)).set(1, (x - 24) * 12);
      }
      Object.assign(c, { x: 12.5, y: 9.5, angle: 0 });
    }
  }
  for (const c of w.creatures) {
    const sensors = sense(w, c);
    c.last = {
      sensors,
      brain: decide(sensors.input),
      action: "Aguardando",
      result: "Pronto para o primeiro passo",
      success: null,
      tick: 0,
    };
  }
  return w;
}
function act(w, c, brain) {
  let result = "",
    success = true;
  const action = brain.winner;
  const old = { x: c.x, y: c.y };
  if (action === "Comer") {
    const f = foodAt(w, c);
    if (f && c.hunger > 0.12) {
      f.ready = false;
      f.regrow = w.tick + Math.round(24 / DT);
      c.hunger = clamp(c.hunger - 0.55);
      result = "Alimento consumido";
    } else {
      success = false;
      result = f ? "Fome já saciada" : "Sem alimento ao alcance";
    }
  }
  if (action === "Beber") {
    if (nearWater(w, c) && c.thirst > 0.12) {
      c.thirst = clamp(c.thirst - 0.55);
      result = "Bebeu na margem";
    } else {
      success = false;
      result = nearWater(w, c) ? "Sede já saciada" : "Longe da margem";
    }
  }
  if (action === "Descansar") {
    c.sleep = clamp(c.sleep - 0.09 * DT);
    result = "Recuperando energia";
  }
  if (action === "Continuar") {
    c.angle += brain.turn * 2.75 * DT;
    const dest = point(c, c.angle, brain.speed * 1.8 * DT);
    if (fits(w, dest.x, dest.y)) {
      c.x = dest.x;
      c.y = dest.y;
      result = "Em movimento";
    } else {
      c.angle += 1.25;
      success = false;
      result = "Passagem bloqueada";
    }
  }
  c.speed = dist(old, c) / DT;
  if (index(w, old.x, old.y) !== index(w, c.x, c.y)) deposit(w, c);
  if (c.speed > 0 && w.tick === 1) deposit(w, c);
  return { action, result, success };
}
export function step(w) {
  w.tick++;
  for (const f of w.food) if (!f.ready && w.tick >= f.regrow) f.ready = true;
  for (const [key, owners] of w.trails) {
    for (const [id, t] of owners)
      if ((w.tick - t) * DT >= 18) owners.delete(id);
    if (!owners.size) w.trails.delete(key);
  }
  for (const c of w.creatures) {
    c.hunger = clamp(c.hunger + 0.0032 * DT);
    c.thirst = clamp(c.thirst + 0.005 * DT);
    c.sleep = clamp(c.sleep + 0.0038 * DT);
  }
  const frames = w.creatures.map((c) => {
    const sensors = sense(w, c);
    return { sensors, brain: decide(sensors.input) };
  });
  w.creatures.forEach((c, i) => {
    const f = frames[i];
    c.last = { ...f, ...act(w, c, f.brain), tick: w.tick };
  });
}
