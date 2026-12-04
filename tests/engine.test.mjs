import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BOWEL_MIN,
  BODY_DAMAGE,
  BODY_DAMAGE_RANGE,
  BODY_LIFETIME,
  BODY_SCENT_RANGE,
  bodyFreshness,
  createWorld,
  defaultInitialPopulation,
  MAX_INITIAL_POPULATION,
  decide,
  dist,
  DT,
  fits,
  FRUIT_LIFETIME,
  HEARING,
  MATE_COST,
  MATE_HUNGER_LIMIT,
  recoverySeconds,
  riverBank,
  reproductiveBlocker,
  reproductiveReady,
  RADIUS,
  sense,
  stage,
  step,
  VISION,
  WASTE_DAMAGE,
  WASTE_DAMAGE_RANGE,
  WASTE_LIFETIME,
} from "../src/engine.mjs";
import {
  founderGenome,
  GENOME_VERSION,
  HIDDEN,
  INPUTS,
  LOCUS_COUNT,
  LOCI,
  migrateGenome,
  OUTPUTS,
  REFERENCE_GENOME,
  inheritGenome,
  phenotype,
} from "../src/network.mjs";
const data = JSON.parse(
  readFileSync(new URL("../data/world.json", import.meta.url)),
);
function run(w, steps) {
  for (let i = 0; i < steps; i++) step(w);
}
test("O cenário principal mantém 12 corpos em terra e reproduz as mesmas decisões após reset", () => {
  const a = createWorld(data),
    b = createWorld(data);
  assert.equal(a.creatures.length, 12);
  for (let t = 0; t < 140; t++) {
    step(a);
    step(b);
    for (const c of a.creatures) assert.ok(fits(a, c.x, c.y));
  }
  assert.deepEqual(a, b);
});
test("O corpo circular respeita a quina e as bordas externas", () => {
  const w = { map: ["gg", "g~"] };
  assert.equal(fits(w, 1 - RADIUS * 0.9, 1 - RADIUS * 0.36), false);
  assert.equal(fits(w, -0.1, 0.5), false);
});
test("Bebe na margem por 1,5 s, com recuperação em andamento e movimento travado", () => {
  const w = createWorld(data, "water");
  const [c] = w.creatures;
  assert.equal(c.last.sensors.input["Água na margem"], 0);
  assert.ok(c.last.sensors.input["Água C"] > 0);
  run(w, 26);
  assert.equal(c.last.action, "Continuar");
  step(w);
  assert.equal(c.last.action, "Beber");
  assert.equal(c.last.activity.status, "started");
  const atShore = { x: c.x, y: c.y };
  const before = c.thirst;
  run(w, 18);
  assert.equal(c.last.activity.progress, 0.5);
  assert.equal(c.last.activity.status, "active");
  assert.ok(c.thirst < before);
  assert.equal(dist(c, atShore), 0);
  run(w, 18);
  assert.equal(c.last.activity.status, "completed");
  assert.equal(c.last.result, "Bebeu na margem");
  step(w);
  assert.ok(c.speed > 0);
});
test("O odor orienta fora da visão e desaparece quando a fruta é consumida", () => {
  const w = createWorld(data, "food");
  const [c] = w.creatures;
  const [fruit] = w.food;
  const input = c.last.sensors.input;
  assert.ok(dist(c, fruit) > VISION);
  assert.equal(input["Comida E"] + input["Comida C"] + input["Comida D"], 0);
  assert.ok(input["Odor D"] > input["Odor E"]);
  assert.ok(c.last.brain.turn > decide({ ...input, "Odor D": 0, "Odor E": 0 }).turn);
  run(w, 73);
  assert.equal(c.last.activity.status, "started");
  assert.equal(fruit.reservedBy, c.id);
  assert.equal(fruit.portion, 1);
  run(w, 24);
  assert.equal(c.last.activity.progress, 0.5);
  assert.ok(Math.abs(fruit.portion - 0.5) < 1e-12);
  assert.ok(sense(w, c).input["Odor D"] > 0);
  run(w, 24);
  assert.equal(c.last.result, "Alimento consumido");
  assert.equal(fruit.ready, false);
  const dormant = sense(w, c).input;
  assert.equal(dormant["Odor E"] + dormant["Odor D"], 0);
  w.creatures = [];
  run(w, Math.round(24 / DT) - 1);
  assert.equal(fruit.ready, false);
  step(w);
  assert.equal(fruit.ready, true);
  assert.equal(fruit.portion, 1);
});
test("Fruta não colhida some dos sensores ao vencer e volta a crescer após 24 s", () => {
  const w = createWorld(data, "food");
  const [c] = w.creatures;
  const [fruit] = w.food;
  Object.assign(c, { x: fruit.x - 0.5, y: fruit.y, angle: 0 });
  w.creatures = [];
  run(w, FRUIT_LIFETIME / DT - 1);
  const signals = () => {
    const { input } = sense(w, c);
    return [input["Comida próxima"], input["Comida C"], input["Odor D"]];
  };
  assert.ok(signals().every((value) => value > 0));
  step(w);
  assert.deepEqual(signals(), [0, 0, 0]);
  assert.equal(fruit.portion, 0);
  run(w, 24 / DT - 1);
  assert.equal(fruit.ready, false);
  step(w);
  assert.ok(signals().every((value) => value > 0));
  assert.equal(fruit.portion, 1);
  assert.equal(fruit.expireAt, w.tick + FRUIT_LIFETIME / DT);
});

test("Frutas já maduras no vale começam em idades diferentes, reproduzíveis pela seed", () => {
  const w = createWorld(data, "vale", { seed: 17 });
  const times = w.food.map((fruit) => fruit.expireAt * DT);
  assert.deepEqual(w.food, createWorld(data, "vale", { seed: 17 }).food);
  assert.ok(times.every((time) => time >= FRUIT_LIFETIME / 2 && time <= FRUIT_LIFETIME));
  assert.ok(new Set(times).size > 1);
  w.creatures = [];
  const end = (FRUIT_LIFETIME + 24) / DT;
  for (let tick = 0; tick < end; tick++) {
    step(w);
    assert.ok(w.food.some((fruit) => fruit.ready));
  }
});
test("Descansar bloqueia movimento e termina com sono baixo após o mínimo", () => {
  const w = createWorld(data, "rest");
  const [c] = w.creatures;
  step(w);
  assert.equal(c.last.action, "Descansar");
  assert.equal(c.last.activity.status, "started");
  const before = c.sleep;
  run(w, 72);
  assert.equal(c.last.activity.status, "active");
  assert.equal(c.speed, 0);
  assert.ok(c.sleep < before);
  run(w, 56);
  assert.ok(c.last.activity.progress > 0.98 && c.last.activity.progress < 1);
  step(w);
  assert.equal(c.last.activity.status, "completed");
  assert.ok(c.sleep <= 0.18);
  step(w);
  assert.equal(c.last.action, "Continuar");
});
test("Um rastro alheio guia a criatura antes de qualquer contato visual ou auditivo", () => {
  const trail = createWorld(data, "trail"),
    control = createWorld(data, "trail");
  control.trails.clear();
  for (let t = 0; t < 75; t++) {
    step(trail);
    step(control);
    const { input } = trail.creatures[0].last.sensors;
    assert.ok(dist(...trail.creatures) > Math.max(VISION, HEARING));
    for (const k of [
      "Som E",
      "Som D",
      "Criatura E",
      "Criatura C",
      "Criatura D",
    ])
      assert.equal(input[k], 0);
  }
  const a = trail.creatures[0],
    b = control.creatures[0];
  assert.ok(Math.abs(a.y - 8.5) < 0.25);
  assert.ok(Math.abs(b.y - 8.5) > 2);
  assert.ok(a.x > 17);
});
test("Os sensores ignoram rastros próprios e rastros antigos expiram", () => {
  const w = createWorld(data, "trail"),
    c = w.creatures[0];
  for (const owners of w.trails.values()) {
    owners.clear();
    owners.set(c.id, { tick: 0, color: c.color });
  }
  for (const key of ["Rastro E", "Rastro F", "Rastro D"])
    assert.equal(sense(w, c).input[key], 0);
  w.creatures = [];
  run(w, Math.round(18 / DT));
  assert.equal(w.trails.size, 0);
});
test("A audição depende da velocidade da outra criatura e da distância", () => {
  const w = createWorld(data, "trail"),
    [a, b] = w.creatures;
  Object.assign(b, { x: a.x, y: a.y + 2, speed: 1.8 });
  const near = sense(w, a).input;
  assert.ok(near["Som D"] > near["Som E"]);
  b.speed = 0.9;
  assert.equal(sense(w, a).input["Som D"], near["Som D"] / 2);
  b.y += HEARING;
  assert.equal(sense(w, a).input["Som D"], 0);
});
test("Fruta disputada é reservada por distância e, em empate, pelo menor ID", () => {
  for (const offset of [0, 0.2]) {
    const w = createWorld(data, "food");
    const [a] = w.creatures;
    const [fruit] = w.food;
    Object.assign(a, { x: fruit.x + offset, y: fruit.y });
    const b = { ...a, id: 7, x: fruit.x };
    w.creatures = [b, a];
    step(w);
    assert.deepEqual(w.creatures.map((c) => c.last.proposal), ["Comer", "Comer"]);
    const winner = offset ? b : a;
    const loser = offset ? a : b;
    assert.equal(fruit.reservedBy, winner.id);
    assert.equal(winner.last.activity.status, "started");
    assert.equal(loser.last.action, "Continuar");
    assert.equal(loser.activity, null);
  }
});

test("Morte em atividade libera a fruta e preserva a porção restante e o rastro", () => {
  const w = createWorld(data, "food");
  run(w, 97);
  const [c] = w.creatures;
  const [fruit] = w.food;
  const before = fruit.portion;
  c.birthTick = -Math.ceil(c.lifespan / DT);
  step(w);
  assert.equal(c.last.tick, w.tick);
  assert.equal(c.last.activity.status, "interrupted");
  assert.equal(c.death.cause, "Velhice");
  assert.equal(w.creatures.length, 0);
  assert.equal(fruit.portion, before);
  assert.equal(fruit.reservedBy, null);
  assert.ok(fruit.ready);
  const deposits = [...w.trails.values()].flatMap((owners) => [...owners.values()]);
  assert.ok(deposits.length > 0 && deposits.every((trace) => trace.color === c.color));
  run(w, Math.round(18 / DT));
  assert.equal(w.trails.size, 0);
});

test("Necessidades drenam saúde no nível crítico e a recuperação ocorre após o cuidado", () => {
  for (const [key, cause] of [["hunger", "Fome"], ["thirst", "Sede"], ["sleep", "Privação de sono"]]) {
    const w = createWorld(data, "water");
    const [c] = w.creatures;
    Object.assign(c, { thirst: 0.2, [key]: 1, health: 0.0001 });
    step(w);
    assert.equal(c.death.cause, cause);
    assert.equal(c.health, 0);
  }
  const w = createWorld(data, "water");
  const [c] = w.creatures;
  run(w, 27);
  Object.assign(c, { thirst: 0.73, health: 0.000001 });
  step(w);
  assert.ok(c.health > 0 && c.thirst < 0.72);
  Object.assign(c, { thirst: 0.28, hunger: 0.26, sleep: 0.25 });
  const before = c.health;
  step(w);
  assert.ok(c.health > before && c.health < before + 0.001);
});

test("Rede densa tem loci para todo viés e aresta e permite recalcular um contrafactual", () => {
  const [c] = createWorld(data, "food").creatures;
  const original = c.last.sensors.input;
  const actual = c.last.brain;
  const altered = decide({ ...original, "Odor D": 0 }, c.genome);
  assert.notEqual(actual.turn, altered.turn);
  assert.ok(original["Odor D"] > 0);
  assert.equal(c.genome.loci.length, LOCUS_COUNT);
  assert.deepEqual(actual.middle.map((n) => n.name), HIDDEN);
  assert.deepEqual(actual.out.map((n) => n.name), OUTPUTS);
  assert.ok(actual.middle.every((n) => n.terms.length === INPUTS.length && n.value === Math.tanh(n.sum)));
  assert.ok(actual.out.every((n) => n.terms.length === HIDDEN.length && n.value === n.sum));
  for (const n of [...actual.middle, ...actual.out])
    assert.equal(n.sum, n.terms.reduce((v, t) => v + t.value, n.bias));
});

test("Acasalar requer intenção mútua e desempata três candidatos por ID", () => {
  const oneSided = createWorld(data, "reproduction");
  oneSided.creatures[1].genome = REFERENCE_GENOME;
  step(oneSided);
  assert.equal(oneSided.creatures[0].last.proposal, "Acasalar");
  assert.ok(oneSided.creatures.every((c) => c.activity === null));

  const w = createWorld(data, "reproduction");
  const [a, b] = w.creatures;
  b.x = a.x + 1;
  const c = { ...a, id: 2, x: a.x + 2 };
  w.creatures = [c, b, a];
  w.nextId = 3;
  step(w);
  assert.deepEqual(w.creatures.map((creature) => creature.last.proposal), Array(3).fill("Acasalar"));
  assert.equal(a.activity.partner, b.id);
  assert.equal(b.activity.partner, a.id);
  assert.equal(c.activity, null);
});

test("Os dois adultos precisam estar abaixo do limite de fome para começar", () => {
  const w = createWorld(data, "reproduction");
  const [a, b] = w.creatures;
  a.hunger = MATE_HUNGER_LIMIT;
  assert.equal(reproductiveBlocker(w, a), "hunger");
  assert.ok(reproductiveReady(w, b));
  step(w);
  assert.equal(a.last.sensors.input["Prontidão reprodutiva"], 0);
  assert.equal(b.last.sensors.input["Prontidão reprodutiva"], 1);
  assert.equal(b.last.sensors.input["Proximidade de parceiro"], 0);
  assert.ok(w.creatures.every((c) => c.activity === null));
});

test("Um genitor que atinge o limite de fome no último passo impede o parto sem pagar custos", () => {
  const w = createWorld(data, "reproduction");
  const [a, b] = w.creatures;
  run(w, 72);
  assert.equal(a.activity.kind, "Acasalar");
  assert.equal(b.activity.kind, "Acasalar");
  b.hunger = MATE_HUNGER_LIMIT - 0.0032 * DT / 2;
  const before = a.hunger;
  step(w);
  assert.ok(b.hunger >= MATE_HUNGER_LIMIT);
  for (const parent of [a, b]) {
    assert.equal(parent.last.result, "Acasalamento interrompido por fome");
    assert.equal(parent.last.activity.status, "interrupted");
    assert.equal(parent.fertileAt, 0);
  }
  assert.ok(Math.abs(a.hunger - before - 0.0032 * DT) < 1e-12);
  assert.equal(w.nextId, 2);
  assert.equal(w.events.filter((event) => event.type === "birth").length, 0);
});

test("A rota entre os parceiros respeita o raio do corpo na quina da água", () => {
  const w = createWorld(data, "reproduction");
  w.map = ["ggggg", "ggggg", "gg~gg", "ggggg", "ggggg"];
  w.width = w.height = 5;
  const [a, b] = w.creatures;
  Object.assign(a, { x: 2.5790593766, y: 1.2675702692 });
  Object.assign(b, { x: 1.4973685459, y: 1.7087857003 });
  assert.ok(w.creatures.every((c) => fits(w, c.x, c.y)));
  step(w);
  assert.ok(w.creatures.every((c) => c.activity === null));
  w.map[2] = "ggggg";
  step(w);
  assert.equal(a.activity.kind, "Acasalar");
  assert.equal(b.activity.kind, "Acasalar");
});

test("O parto é bilateral, gera um único jovem válido e o jovem age no passo seguinte", () => {
  const w = createWorld(data, "reproduction", { mutationRate: 0 });
  const parents = [...w.creatures];
  assert.ok(parents.every((c) => stage(c) === "Adulto"));
  step(w);
  assert.ok(parents.every((c) => c.last.activity.status === "started"));
  run(w, 36);
  assert.ok(parents.every((c) => c.last.activity.progress === 0.5 && c.speed === 0));
  run(w, 36);
  assert.ok(parents.every((c) => c.last.activity.status === "completed"));
  assert.equal(w.creatures.length, 3);
  const child = w.creatures[2];
  assert.ok(fits(w, child.x, child.y));
  assert.deepEqual(child.parents, [0, 1]);
  assert.equal(child.generation, 1);
  assert.equal(child.birthTick, 73);
  assert.equal(child.age, 0);
  assert.equal(stage(child), "Jovem");
  assert.equal(child.last.action, "Aguardando");
  assert.ok(parents.every((c) => c.fertileAt === w.tick + 720));
  assert.ok(parents.every((c) => recoverySeconds(w, c) === MATE_COST.recovery && c.reproductiveDrive === 0));
  assert.equal(recoverySeconds(w, child), 0);
  assert.equal(child.reproductiveDrive, 0);
  assert.ok(child.genome.loci.every((value, i) => parents.some((c) => c.genome.loci[i] === value)));
  assert.ok(parents.every((c) => c.hunger > child.hunger && c.thirst > child.thirst && c.sleep > child.sleep));
  step(w);
  assert.notEqual(child.last.action, "Aguardando");
  assert.equal(child.age, DT);
});

test("Morte do parceiro ou falta de espaço interrompe o parto sem custos", () => {
  for (const cause of ["death", "space"]) {
    const w = createWorld(data, "reproduction");
    const [a, b] = w.creatures;
    if (cause === "space") {
      w.map = ["g"];
      w.width = w.height = 1;
      Object.assign(a, { x: 0.48, y: 0.5 });
      Object.assign(b, { x: 0.52, y: 0.5 });
    }
    run(w, 72);
    assert.equal(a.activity.kind, "Acasalar");
    if (cause === "death") b.birthTick = -Math.ceil(b.lifespan / DT);
    step(w);
    assert.equal(a.last.activity.status, "interrupted");
    assert.equal(a.fertileAt, 0);
    assert.ok(a.hunger < 0.2);
    assert.equal(w.nextId, 2);
    assert.equal(w.events.filter((e) => e.type === "birth").length, 0);
    assert.equal(a.last.result, cause === "death" ? "Acasalamento interrompido" : "Sem lugar para o filhote");
  }
});

test("Herança usa aproximadamente metade de cada genitor e mutação pequena em cerca de 1% dos loci", () => {
  const parents = [0, 1].map((value) => ({ version: GENOME_VERSION, loci: Array(LOCUS_COUNT).fill(value) }));
  const inheritedRng = { state: 12 };
  const mutatedRng = { state: 12 };
  let fromSecond = 0;
  let mutated = 0;
  const samples = 64;
  for (let n = 0; n < samples; n++) {
    const original = inheritGenome(...parents, inheritedRng, 0);
    const adjusted = inheritGenome(...parents, mutatedRng);
    for (const [i, value] of original.loci.entries()) {
      assert.ok(value === 0 || value === 1);
      fromSecond += value;
      const delta = Math.abs(adjusted.loci[i] - value);
      if (delta) mutated++;
      assert.ok(delta <= 0.09 + Number.EPSILON);
    }
  }
  const count = samples * LOCUS_COUNT;
  assert.ok(fromSecond / count > 0.47 && fromSecond / count < 0.53);
  assert.ok(mutated / count > 0.007 && mutated / count < 0.013);
  assert.deepEqual(inheritedRng, mutatedRng);
});

test("Genomas individuais determinam aparência e longevidade e a reprodução mantém eventos determinísticos", () => {
  const w = createWorld(data, "reproduction");
  const repeat = createWorld(data, "reproduction");
  repeat.creatures.reverse();
  assert.notEqual(w.creatures[0].color, w.creatures[1].color);
  assert.notEqual(w.creatures[0].iris, w.creatures[1].iris);
  for (const c of w.creatures) {
    const looks = phenotype(c.genome);
    assert.equal(c.color, looks.color);
    assert.equal(c.iris, looks.iris);
    assert.equal(c.lifespan, looks.lifespan);
    assert.ok(c.lifespan >= 240 && c.lifespan <= 480);
  }
  run(w, 140);
  run(repeat, 140);
  for (const world of [w, repeat]) {
    const founder = world.creatures.find((c) => c.id === 0);
    founder.birthTick = -Math.ceil(founder.lifespan / DT);
    step(world);
    assert.deepEqual(world.events.map((e) => e.type), ["birth", "death"]);
  }
  assert.deepEqual(w.events, repeat.events);
  assert.deepEqual(w.creatures.map((c) => c.genome), repeat.creatures.map((c) => c.genome));
  assert.deepEqual(w, repeat);
});

test("O esquema atual mapeia um genoma v1 por locus, preserva o fenótipo e neutraliza os novos sinais", () => {
  const legacy = { version: 1, loci: Array(319).fill(0) };
  Object.assign(legacy.loci, { 0: 0.2, 1: 0.4, 2: -0.1, 256: 0.1, 257: 0.5,
    274: -10, 283: -9, 292: -8, 301: -5, 310: -7 });
  const migrated = migrateGenome(legacy);
  const values = new Map(LOCI.map(({ id }, index) => [id, migrated.loci[index]]));
  assert.equal(values.size, LOCUS_COUNT);
  assert.equal(values.get("bias>hidden:h1"), 0.2);
  assert.equal(values.get("input:hunger>hidden:h1"), 0.4);
  assert.equal(values.get("input:thirst>hidden:h1"), -0.1);
  assert.equal(values.get("hidden:h1>output:turn"), 0.5);
  assert.equal(values.get("input:bowel>hidden:h1"), 0);
  assert.equal(values.get("bias>output:defecate"), 0);
  assert.deepEqual(phenotype(migrated), {
    color: "hsl(15.0 42.0% 47.0%)", iris: "hsl(15.0 77.0% 37.0%)", lifespan: 479.99856320178833,
  });
  const inputs = { Fome: 0.8, Sede: 0.4, "Necessidade intestinal": 1, "Resíduo E": 1,
    "Resíduo F": 1, "Resíduo D": 1, "Impulso reprodutivo": 1, "Recuperação reprodutiva": 1 };
  const frame = decide(inputs, legacy);
  assert.equal(frame.middle[0].value, 0.4462436102487797);
  assert.deepEqual(frame.out.slice(0, 7).map(({ value }) => value), [0.3231218051243898, 0, -10, -9, -8, -5, -7]);
  assert.equal(frame.winner, "Acasalar");
  assert.equal(migrateGenome(migrated), migrated);
  const founders = [42, 17, 73].map((state) => founderGenome({ state }));
  const defecateBias = LOCI.findIndex(({ id }) => id === "bias>output:defecate");
  assert.equal(new Set(founders.map(({ loci }) => loci[defecateBias])).size, founders.length);
});

const stillGenome = { version: GENOME_VERSION, loci: LOCI.map(({ id }) => Number(id === "bias>output:continue")) };
const movingGenome = { version: GENOME_VERSION, loci: LOCI.map(({ id }) => Number(
  id === "bias>output:continue" || id === "bias>output:speed",
)) };
const eatGenome = { ...stillGenome, loci: LOCI.map(({ id }, i) =>
  id === "bias>output:eat" ? 2 : stillGenome.loci[i]) };
const mateGenome = { ...stillGenome, loci: LOCI.map(({ id }, i) =>
  id === "bias>output:mate" ? 2 : stillGenome.loci[i]) };
const riverData = JSON.parse(readFileSync(new URL("../data/river.json", import.meta.url)));

test("O rio tem uma única passagem de terra, com fundadores a oeste e fruta nas duas margens", () => {
  const w = createWorld(riverData, "river");
  const [west, east] = riverData.channel;
  const passage = [];
  for (let y = 0; y < w.height; y++) {
    const strip = w.map[y].slice(west, east);
    if (strip === ".".repeat(east - west)) passage.push(y);
    else assert.equal(strip, "~".repeat(east - west));
    for (let x = west; x < east; x++)
      assert.equal(fits(w, x + 0.5, y + 0.5), passage.includes(y));
  }
  assert.equal(passage.length, 2);
  assert.equal(passage[1], passage[0] + 1);
  assert.equal(w.creatures.length, 12);
  assert.ok(w.creatures.every((c) => riverBank(w, c.x) === "west" && fits(w, c.x, c.y)));
  assert.deepEqual(new Set(w.food.map((fruit) => riverBank(w, fruit.x))), new Set(["west", "east"]));
  assert.deepEqual(w, createWorld(riverData, "river"));
});

test("Só registra a chegada do outro lado e identifica a prole nascida a leste", () => {
  const w = createWorld(riverData, "river");
  const [a, b] = w.creatures;
  const [west, east] = riverData.channel;
  const y = w.map.findIndex((row) => row[west] === ".");
  w.creatures = [a, b];
  for (const [i, parent] of w.creatures.entries())
    Object.assign(parent, { x: west - 0.5, y: y + i + 0.5, angle: 0, genome: movingGenome });
  for (let i = 0; i < 50 && a.x < west; i++) step(w);
  assert.equal(riverBank(w, a.x), null);
  assert.equal(w.river.eastArrivals, 0);
  assert.ok(w.events.every((event) => event.type !== "crossing"));
  for (let i = 0; i < 150 && a.x < east + 2; i++) step(w);
  assert.ok(a.x >= east + 2);
  assert.equal(w.river.eastArrivals, 2);
  for (const parent of [a, b]) {
    assert.equal(parent.riverJourney.crossings, 1);
    assert.ok(parent.riverJourney.firstCrossingTick > 0);
    Object.assign(parent, { genome: mateGenome, hunger: 0, thirst: 0, sleep: 0, reproductiveDrive: 1 });
  }
  run(w, 73);
  const [birth] = w.events.filter(({ type }) => type === "birth");
  const child = w.creatures.find((c) => c.id === birth.id);
  assert.deepEqual(birth.parents, [a.id, b.id]);
  assert.equal(birth.bank, "east");
  assert.equal(child.riverJourney.birthBank, "east");
  assert.equal(child.riverJourney.crossings, 0);
  assert.equal(w.river.eastBirths, 1);
  assert.equal(w.river.eastArrivals, 2);
});

function urgentCreature() {
  const w = createWorld(data, "rest");
  const [c] = w.creatures;
  Object.assign(c, { x: 12.5, y: 9.5, bowel: 1, sleep: 0.16 });
  return { w, c };
}

test("Uma refeição interrompida deixa a porção restante para outra criatura", () => {
  const w = createWorld(data, "food");
  run(w, 96);
  const [a] = w.creatures;
  const [fruit] = w.food;
  const portion = fruit.portion;
  const b = { ...a, id: w.nextId++, x: fruit.x, y: fruit.y, genome: eatGenome, activity: null };
  const hungerBefore = b.hunger;
  a.x -= 2;
  w.creatures.push(b);
  step(w);
  assert.equal(a.last.activity.status, "interrupted");
  assert.equal(fruit.portion, portion);
  run(w, 49);
  assert.equal(fruit.portion, 0);
  assert.ok(Math.abs(b.hunger - (hungerBefore + 50 * 0.0032 * DT - portion * 0.55)) < 1e-12);
});

test("Uma refeição em andamento pode terminar depois da validade da fruta", () => {
  const w = createWorld(data, "food");
  run(w, 97);
  const [c] = w.creatures;
  const [fruit] = w.food;
  fruit.expireAt = w.tick + 1;
  step(w);
  assert.equal(fruit.ready, true);
  assert.equal(fruit.reservedBy, c.id);
  run(w, 23);
  assert.equal(c.last.result, "Alimento consumido");
  assert.equal(fruit.ready, false);
  assert.equal(fruit.regrow, w.tick + 24 / DT);
});

test("Uma refeição interrompida não deixa fruta vencida para outra criatura", () => {
  const w = createWorld(data, "food");
  run(w, 97);
  const [a] = w.creatures;
  const [fruit] = w.food;
  fruit.expireAt = w.tick + 1;
  const b = { ...a, id: w.nextId++, x: fruit.x, y: fruit.y, genome: eatGenome, activity: null };
  a.x -= 2;
  w.creatures.push(b);
  step(w);
  assert.equal(a.last.activity.status, "interrupted");
  assert.equal(b.activity, null);
  assert.equal(fruit.ready, false);
  assert.equal(fruit.reservedBy, null);
  assert.equal(fruit.portion, 0);
});

test("Mesmo com fome inicial zero, os pais precisam comer antes de reproduzir de novo", () => {
  const w = createWorld(data, "reproduction");
  const parents = [...w.creatures];
  for (const parent of parents) Object.assign(parent, { genome: mateGenome, hunger: 0 });
  run(w, 73);
  assert.equal(w.events.filter((event) => event.type === "birth").length, 1);
  run(w, MATE_COST.recovery / DT);
  for (const parent of parents) {
    assert.equal(recoverySeconds(w, parent), 0);
    assert.equal(reproductiveBlocker(w, parent), "hunger");
  }
  assert.equal(w.events.filter((event) => event.type === "birth").length, 1);
});

test("O impulso responde de forma gradual à saúde e acasalar mantém as guardas de saúde existentes", () => {
  const driveChanges = [1, 0.9, 0.8, 0.7].map((health) => {
    const { w, c } = urgentCreature();
    Object.assign(c, { genome: stillGenome, health, bowel: 0.16, reproductiveDrive: 0.5 });
    step(w);
    return c.reproductiveDrive - 0.5;
  });
  assert.ok(driveChanges[0] > driveChanges[1] && driveChanges[1] > driveChanges[2]);
  assert.equal(driveChanges[2], 0);
  assert.ok(driveChanges[3] < 0);

  const w = createWorld(data, "reproduction");
  const [a, b] = w.creatures;
  a.health = 0.77;
  assert.equal(reproductiveBlocker(w, a), "health");
  for (const c of [a, b]) {
    c.health = 0.79;
    assert.ok(reproductiveReady(w, c));
  }
  run(w, 72);
  assert.equal(a.activity.kind, "Acasalar");
  a.health = 0.71;
  step(w);
  assert.equal(a.last.activity.status, "completed");
  assert.equal(w.events.filter((event) => event.type === "birth").length, 1);
});

test("O contato não aprofunda sobreposições existentes e permite sair e contornar", () => {
  const w = createWorld(data, "reproduction");
  const [a, b] = w.creatures;
  Object.assign(a, { x: 11.5, y: 6.5, angle: 0, genome: movingGenome });
  Object.assign(b, { x: 12.2, y: 6.5, genome: stillGenome });
  const before = dist(a, b);
  step(w);
  assert.ok(dist(a, b) > before);
  assert.ok(Math.abs(a.y - b.y) > 0.07);
  a.angle = Math.PI;
  const afterSlide = dist(a, b);
  step(w);
  assert.ok(dist(a, b) > afterSlide + 0.07);

  Object.assign(a, { x: 11.05, y: 6.5, angle: 0 });
  Object.assign(b, { x: 12, y: 6.5, angle: Math.PI, genome: movingGenome });
  for (let i = 0; i < 30; i++) {
    step(w);
    assert.ok(dist(a, b) >= 2 * RADIUS - 1e-10);
    assert.ok(w.creatures.every((c) => fits(w, c.x, c.y)));
  }
  assert.ok(a.x > b.x);
});

test("O desvio não pisa na água e o contato permite chegar à margem", () => {
  const w = createWorld(data, "reproduction");
  w.map = ["ggggg", "ggggg", "~~~~~"];
  w.width = 5;
  w.height = 3;
  const [a, b] = w.creatures;
  Object.assign(a, { x: 1.5, y: 1.535, angle: 0, genome: movingGenome });
  Object.assign(b, { x: 2.43, y: 1.535, genome: stillGenome });
  step(w);
  assert.ok(a.y < 1.535);
  assert.ok(a.speed > 0);
  assert.ok(fits(w, a.x, a.y));
  assert.equal(sense(w, a).input["Água na margem"], 1);
});

test("Um movimento no passo do parto respeita o círculo do recém-nascido", () => {
  const control = createWorld(data, "reproduction");
  run(control, 73);
  const spot = control.creatures[2];
  const w = createWorld(data, "reproduction");
  run(w, 72);
  const mover = { ...w.creatures[0], id: w.nextId++, activity: null, genome: movingGenome,
    x: spot.x, y: spot.y + 2 * RADIUS + 0.03, angle: -Math.PI / 2 };
  w.creatures.push(mover);
  step(w);
  const child = w.creatures[3];
  assert.equal(child.x, spot.x);
  assert.equal(child.y, spot.y);
  assert.equal(child.last.action, "Aguardando");
  assert.ok(dist(mover, child) >= 2 * RADIUS - 1e-10);
  assert.ok(mover.speed > 0);
});

test("A urgência mínima limita a proposta genética e uma interrupção não dá alívio", () => {
  const { w, c } = urgentCreature();
  const loci = stillGenome.loci.slice();
  loci[LOCI.findIndex(({ id }) => id === "bias>output:defecate")] = 2;
  c.genome = { version: GENOME_VERSION, loci };
  c.bowel = BOWEL_MIN - 0.1;
  step(w);
  assert.equal(c.last.proposal, "Fazer cocô");
  assert.equal(c.last.action, "Continuar");
  c.bowel = BOWEL_MIN;
  step(w);
  assert.equal(c.last.activity.status, "started");
  c.bowel = BOWEL_MIN - 0.1;
  step(w);
  assert.equal(c.last.activity.status, "interrupted");
  assert.ok(c.bowel > BOWEL_MIN - 0.1);
  assert.equal(w.waste.length, 0);
});

test("O depósito só aparece ao concluir, afeta os outros no passo seguinte e expira após 30 s", () => {
  const { w, c } = urgentCreature();
  const near = { ...c, id: 2, genome: stillGenome, bowel: 0.2, x: c.x + 0.6 };
  const far = { ...near, id: 3, x: c.x + 1.6 };
  w.creatures.push(near, far);
  run(w, 24);
  assert.equal(c.last.activity.status, "active");
  assert.equal(c.last.action, "Fazer cocô");
  assert.equal(c.x, 12.5);
  assert.equal(c.speed, 0);
  assert.equal(c.bowel, 1);
  assert.equal(w.waste.length, 0);
  step(w);
  assert.equal(c.last.activity.status, "completed");
  assert.ok(c.bowel < 0.3);
  assert.deepEqual(w.waste, [{ x: c.x, y: c.y, tick: 25, owner: c.id }]);
  assert.equal(sense(w, near).input["Resíduo F"], 0);
  assert.equal(near.health, 1);
  step(w);
  assert.ok(near.health < 1);
  assert.equal(near.damageCause, "Exposição a resíduos");
  assert.equal(c.damageCause, null);
  assert.ok(far.last.sensors.input["Resíduo F"] > 0);
  assert.equal(far.health, 1);
  c.birthTick = -100_000;
  step(w);
  assert.ok(c.death);
  assert.equal(w.waste.length, 1);
  w.creatures = [];
  run(w, 25 + Math.round(WASTE_LIFETIME / DT) - w.tick - 1);
  assert.equal(w.waste.length, 1);
  step(w);
  assert.equal(w.waste.length, 0);
});

test("Pressão intestinal depende da porção e causa dano, e morte antes da conclusão não alivia nem deposita", () => {
  const meal = createWorld(data, "food");
  const [eater] = meal.creatures;
  run(meal, 73);
  const before = eater.bowel;
  run(meal, 24);
  assert.ok(eater.bowel - before > 0.26 && eater.bowel - before < 0.27);

  const { w, c } = urgentCreature();
  step(w);
  assert.equal(c.damageCause, "Pressão intestinal");
  assert.ok(c.health < 1);
  run(w, 23);
  c.health = 0.000001;
  step(w);
  assert.ok(c.death);
  assert.equal(c.last.activity.status, "interrupted");
  assert.equal(c.bowel, 1);
  assert.equal(w.waste.length, 0);
});

test("O dano por resíduo é limitado quando vários depósitos se sobrepõem", () => {
  const { w, c } = urgentCreature();
  Object.assign(c, { genome: stillGenome, bowel: 0.17 });
  w.waste = Array.from({ length: 100 }, () => ({ x: c.x, y: c.y, tick: 0, owner: 991 }));
  step(w);
  assert.ok(Math.abs(c.health - (1 - WASTE_DAMAGE * DT)) < 1e-12);
  assert.equal(c.damageCause, "Exposição a resíduos");
});

test("O corpo aparece na morte, expõe no passo seguinte e se decompõe com o tempo", () => {
  const { w, c } = urgentCreature();
  Object.assign(c, { genome: stillGenome, bowel: 0.16, birthTick: -100_000 });
  for (const offset of [0.3, 0.9, BODY_DAMAGE_RANGE + 0.01])
    w.creatures.push({ ...c, id: w.nextId++, birthTick: -1200, x: c.x + offset });
  const [, near, mid, far] = w.creatures;
  step(w);
  assert.equal(c.death.cause, "Velhice");
  const [body] = w.bodies;
  assert.deepEqual(body, { x: c.x, y: c.y, angle: c.angle, tick: 1 });
  assert.equal(bodyFreshness(w, body), 1);
  assert.ok(w.creatures.every((creature) => creature.health === 1));
  step(w);
  assert.ok(near.health < mid.health && mid.health < far.health);
  assert.equal(far.health, 1);
  assert.equal(near.damageCause, "Exposição a corpos");
  assert.equal(far.damageCause, null);
  const firstLoss = 1 - near.health;
  const healthAfterFirstLoss = near.health;
  step(w);
  assert.ok(healthAfterFirstLoss - near.health < firstLoss);

  w.creatures = [];
  run(w, BODY_LIFETIME / DT - 3);
  assert.equal(w.bodies.length, 1);
  assert.ok(bodyFreshness(w, body) > 0);
  step(w);
  assert.equal(bodyFreshness(w, body), 0);
  assert.equal(w.bodies.length, 0);
});

test("O dano por corpos sobrepostos tem teto independente do resíduo e registra a causa da morte", () => {
  const { w, c } = urgentCreature();
  Object.assign(c, { genome: stillGenome, bowel: 0.16 });
  w.bodies = Array.from({ length: 100 }, () => ({ x: c.x, y: c.y, angle: 0, tick: 0 }));
  w.waste = Array.from({ length: 100 }, () => ({ x: c.x, y: c.y, tick: 0, owner: 991 }));
  step(w);
  assert.ok(Math.abs(c.health - (1 - (BODY_DAMAGE + WASTE_DAMAGE) * DT)) < 1e-12);
  assert.equal(c.damageCause, "Exposição a corpos");
  c.health = 0.001;
  step(w);
  assert.equal(c.death.cause, "Exposição a corpos");
  assert.equal(w.events.at(-1), c.death);
  assert.equal(w.bodies.length, 101);
});

test("Após os custos de acasalamento, a recuperação decresce e o impulso volta gradualmente", () => {
  const w = createWorld(data, "reproduction");
  const [parent] = w.creatures;
  run(w, 72);
  const before = { hunger: parent.hunger, thirst: parent.thirst, sleep: parent.sleep };
  step(w);
  for (const [key, growth] of [["hunger", 0.0032], ["thirst", 0.005], ["sleep", 0.0038]])
    assert.ok(Math.abs(parent[key] - before[key] - MATE_COST[key] - growth * DT) < 1e-12);
  assert.equal(recoverySeconds(w, parent), 30);
  assert.equal(parent.reproductiveDrive, 0);
  run(w, 719);
  assert.ok(recoverySeconds(w, parent) > 0);
  assert.equal(parent.reproductiveDrive, 0);
  step(w);
  assert.equal(recoverySeconds(w, parent), 0);
  const emerging = parent.reproductiveDrive;
  assert.ok(emerging > 0 && emerging < 0.01);
  run(w, 24);
  assert.ok(parent.reproductiveDrive > emerging);
});

test("O mesmo genoma e rastro produzem percursos de aproximação e afastamento em estados diferentes", () => {
  const high = createWorld(data, "social");
  const recovery = createWorld(data, "social-recovery");
  const clear = createWorld(data, "social");
  clear.trails.clear();
  assert.equal(high.creatures[0].genome, recovery.creatures[0].genome);
  assert.deepEqual(high.trails, recovery.trails);
  for (const w of [high, recovery, clear]) run(w, 72);
  const [attracted, repelled, control] = [high, recovery, clear].map((w) => w.creatures[0]);
  assert.ok(attracted.x - 12.5 > 4);
  assert.ok(Math.abs(attracted.y - 8.5) < 0.1);
  assert.ok(repelled.y - 9.8 > 4);
  assert.ok(control.y - 9.8 > 1);
});

test("Variantes desviam de um depósito, e inverter apenas o locus de giro leva ao dano na mesma rota", () => {
  const site = { x: 14.8, y: 9.15, tick: 0, owner: 991 };
  const turn = LOCI.findIndex(({ id }) => id === "hidden:h10>output:turn");
  for (const state of [42, 17, 73]) {
    const normal = founderGenome({ state });
    for (const inverted of [false, true]) {
      const w = createWorld(data, "social");
      const [c] = w.creatures;
      const genome = { ...normal, loci: [...normal.loci] };
      if (inverted) genome.loci[turn] *= -1;
      w.trails.clear();
      w.waste.push(site);
      Object.assign(c, { x: 12.5, y: 9.5, genome, reproductiveDrive: 0 });
      let minimum = dist(c, site);
      for (let i = 0; i < 48; i++) {
        step(w);
        minimum = Math.min(minimum, dist(c, site));
      }
      assert.equal(minimum < WASTE_DAMAGE_RANGE, inverted);
      assert.equal(c.health < 1, inverted);
    }
  }
});


test("Cadáver visível e cheiro de cadáver ocupam canais próprios e induzem desvio", () => {
  const w = createWorld(data, "bodies");
  const [c] = w.creatures;
  const clean = createWorld(data, "bodies");
  clean.bodies = [];
  const cleanReading = sense(clean, clean.creatures[0]).input;
  const { input } = c.last.sensors;
  assert.ok(input["Cadáver E"] > 0);
  assert.ok(input["Odor de cadáver E"] > input["Odor de cadáver D"]);
  for (const name of ["Criatura E", "Criatura C", "Criatura D", "Resíduo E", "Resíduo F", "Resíduo D"])
    assert.equal(input[name], cleanReading[name]);
  const expected = decide(input, c.genome);
  assert.ok(expected.turn > decide(cleanReading, c.genome).turn);
  const angle = c.angle;
  step(w);
  step(clean);
  assert.ok(c.angle - angle > clean.creatures[0].angle - angle);
});

test("Cheiro de cadáver não exige linha de visão e enfraquece até decompor", () => {
  const w = createWorld(data, "bodies");
  const [c] = w.creatures;
  w.map = Array(12).fill("ggggggggggg~gggggggg");
  Object.assign(w, { width: w.map[0].length, height: w.map.length });
  Object.assign(c, { x: 10.5, y: 6.5, angle: 0 });
  const body = { x: 12.5, y: 6.5, angle: 0, tick: 0 };
  w.bodies = [body];
  let input = sense(w, c).input;
  assert.equal(input["Odor de cadáver F"], 0);
  assert.equal(input["Cadáver C"], 0);
  w.tick = 1;
  input = sense(w, c).input;
  const fresh = input["Odor de cadáver F"];
  assert.ok(fresh > 0);
  assert.equal(input["Cadáver C"], 0);
  w.map = w.map.map((row) => row.replace("~", "g"));
  assert.ok(sense(w, c).input["Cadáver C"] > 0);
  body.x = c.x + Math.max(VISION + 0.5, BODY_SCENT_RANGE + 0.5);
  input = sense(w, c).input;
  assert.ok(input["Odor de cadáver F"] > 0);
  assert.equal(input["Cadáver C"], 0);
  w.tick = Math.round(BODY_LIFETIME / DT) / 2;
  const aged = sense(w, c).input["Odor de cadáver F"];
  assert.ok(aged > 0 && aged < input["Odor de cadáver F"]);
  body.x = 12.5;
  w.tick = Math.round(BODY_LIFETIME / DT);
  input = sense(w, c).input;
  assert.equal(input["Odor de cadáver F"], 0);
  assert.equal(input["Cadáver C"], 0);
});

test("Migração v2 mantém pesos antigos e não passa a reagir a cadáveres", () => {
  const legacy = { version: 2, loci: Array(652).fill(0) };
  // Layout v2: 14 linhas de 38 loci, depois 8 linhas de 15 loci.
  Object.assign(legacy.loci, { 0: 0.25, 1: 0.5, 532: 0.15, 533: -0.5, 547: 0.2, 637: -1 });
  const migrated = migrateGenome(legacy);
  const value = (id) => migrated.loci[LOCI.findIndex((locus) => locus.id === id)];
  assert.equal(value("input:hunger>hidden:h1"), 0.5);
  assert.equal(value("hidden:h1>output:turn"), -0.5);
  assert.equal(value("bias>output:defecate"), -1);
  assert.equal(value("input:vision-body-front>hidden:h1"), 0);
  assert.equal(value("hidden:h17>output:turn"), 0);
  const input = { Fome: 0.5 };
  const without = decide(input, legacy);
  assert.equal(without.turn, Math.tanh(0.15 - 0.5 * Math.tanh(0.5)));
  assert.equal(without.speed, 0.2);
  assert.ok(without.actions.some(({ name }) => name === "Fazer cocô"));
  const withBody = decide({ ...input, "Cadáver C": 1, "Odor de cadáver E": 1 }, migrated);
  assert.deepEqual(withBody.out.map(({ value }) => value), without.out.map(({ value }) => value));
});

test("A população inicial altera só a quantidade de fundadores, não as frutas nem os fundadores em comum", () => {
  for (const [scenario, map] of [["vale", data], ["river", riverData]]) {
    const baseline = defaultInitialPopulation(map, scenario);
    assert.equal(baseline, 12);
    for (const founderMode of ["standard", "hybrid", "random"]) {
      for (const seed of [42, 17]) {
        const options = { seed, founderMode };
        const normal = createWorld(map, scenario, options);
        assert.deepEqual(normal, createWorld(map, scenario, { ...options, initialPopulation: baseline }));
        const counts = [1, baseline, 24, MAX_INITIAL_POPULATION];
        const worlds = counts.map(initialPopulation => createWorld(map, scenario, { ...options, initialPopulation }));
        for (const [i, world] of worlds.entries()) {
          const count = counts[i];
          assert.equal(world.creatures.length, count);
          assert.deepEqual(world.food, normal.food);
          assert.deepEqual(world.genetics, normal.genetics);
          assert.equal(new Set(world.creatures.map(({ x, y }) => `${x},${y}`)).size, count);
          for (const c of world.creatures) {
            assert.ok(fits(world, c.x, c.y));
            if (scenario === "river") assert.equal(c.riverJourney.birthBank, "west");
          }
          if (!i) continue;
          // Sensor readings can change when extra founders are nearby, unlike their initial state.
          const initialState = ({ last, ...c }) => c;
          const previous = worlds[i - 1].creatures;
          assert.deepEqual(world.creatures.slice(0, previous.length).map(initialState), previous.map(initialState));
        }
      }
    }
  }
});

test("O limite da população inicial não altera os cenários guiados", () => {
  assert.equal(defaultInitialPopulation(data, "reproduction"), null);
  assert.deepEqual(
    createWorld(data, "reproduction", { initialPopulation: MAX_INITIAL_POPULATION }),
    createWorld(data, "reproduction"),
  );
  for (const initialPopulation of [0, 1.5, "12", NaN, MAX_INITIAL_POPULATION + 1])
    assert.throws(() => createWorld(data, "vale", { initialPopulation }), RangeError);
});
