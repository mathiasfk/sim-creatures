import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createWorld,
  decide,
  dist,
  DT,
  fits,
  HEARING,
  RADIUS,
  sense,
  step,
  VISION,
} from "../src/engine.mjs";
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
test("Bebe na margem, reduz a sede e volta a andar", () => {
  const w = createWorld(data, "water"),
    c = w.creatures[0],
    before = c.thirst;
  assert.equal(c.last.sensors.input["Água na margem"], 0);
  assert.ok(c.last.sensors.input["Água C"] > 0);
  while (w.tick < 90 && c.last.action !== "Beber") step(w);
  assert.equal(c.last.action, "Beber");
  assert.ok(c.last.success && c.thirst < before);
  run(w, 5);
  assert.ok(c.speed > 0);
});
test("O odor orienta o giro fora da visão; a fruta consumida perde o odor até rebrotar", () => {
  const w = createWorld(data, "food"),
    c = w.creatures[0];
  const input = c.last.sensors.input;
  assert.ok(dist(c, w.food[0]) > VISION);
  assert.equal(input["Comida E"] + input["Comida C"] + input["Comida D"], 0);
  assert.ok(input["Odor D"] > input["Odor E"]);
  assert.ok(
    c.last.brain.turn > decide({ ...input, "Odor D": 0, "Odor E": 0 }).turn,
  );
  while (w.tick < 120 && w.food[0].ready) step(w);
  assert.equal(c.last.result, "Alimento consumido");
  assert.equal(w.food[0].ready, false);
  const dormant = sense(w, c).input;
  assert.equal(dormant["Odor E"] + dormant["Odor D"], 0);
  w.creatures = [];
  run(w, Math.round(24 / DT) - 1);
  assert.equal(w.food[0].ready, false);
  step(w);
  assert.equal(w.food[0].ready, true);
});
test("Descansar reduz sono e a criatura retoma a exploração", () => {
  const w = createWorld(data, "rest"),
    c = w.creatures[0],
    before = c.sleep;
  step(w);
  assert.equal(c.last.action, "Descansar");
  assert.equal(c.speed, 0);
  assert.ok(c.sleep < before);
  run(w, 150);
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
    owners.set(c.id, 0);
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
test("Duas decisões simultâneas de comer validam disponibilidade no momento da ação", () => {
  const w = createWorld(data, "food"),
    c = w.creatures[0];
  Object.assign(c, { x: w.food[0].x, y: w.food[0].y });
  w.creatures.push({ ...c, id: 1 });
  step(w);
  assert.deepEqual(
    w.creatures.map((c) => c.last.action),
    ["Comer", "Comer"],
  );
  assert.deepEqual(
    w.creatures.map((c) => c.last.success),
    [true, false],
  );
  assert.equal(w.creatures[1].last.result, "Sem alimento ao alcance");
  for (const c of w.creatures) {
    assert.equal(c.last.tick, w.tick);
    for (const n of [...c.last.brain.middle, ...c.last.brain.out]) {
      assert.equal(
        n.sum,
        n.terms.reduce((v, t) => v + t.value, n.bias),
      );
    }
  }
});
