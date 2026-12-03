import test from "node:test";
import assert from "node:assert/strict";
import { WorldHistory } from "../src/world-stats.mjs";

test("O histórico conta os vivos e apenas as porções maduras e livres", () => {
  const world = {
    tick: 0,
    creatures: [{ id: 4 }, { id: 7 }],
    food: [
      { ready: true, reservedBy: null, portion: 1 },
      { ready: true, reservedBy: null, portion: 0.4 },
      { ready: true, reservedBy: 7, portion: 0.6 },
      { ready: false, reservedBy: null, portion: 0 },
    ],
  };
  const history = new WorldHistory(world, 24);
  assert.equal(history.at("population", 0), 2);
  assert.equal(history.at("food", 0), 1.4);

  world.tick = 1;
  world.food[2].reservedBy = null;
  world.creatures.push({ id: 9 });
  history.record(world);
  assert.equal(history.at("population", 1), 3);
  assert.equal(history.at("food", 1), 2);

  world.tick = 11;
  world.creatures = [];
  world.food[0].reservedBy = 4;
  history.record(world, true);
  assert.equal(history.at("population", 10), 3);
  assert.equal(history.at("population", 11), 0);
  assert.equal(history.at("food", 11), 1);
  const revision = history.revision;
  history.record(world);
  assert.equal(history.revision, revision);

  world.tick = 24;
  history.record(world);
  assert.deepEqual(history.series.population.map(({ tick }) => tick), [0, 1, 11]);
  assert.deepEqual(history.series.food.map(({ tick }) => tick), [0, 1, 11, 24]);
  const fresh = new WorldHistory({ ...world, tick: 0 }, 24);
  assert.deepEqual(fresh.series.population, [{ tick: 0, value: 0 }]);
});

test("O histórico de uma execução longa preserva início, extremos e dados recentes em espaço limitado", () => {
  const world = { tick: 0, creatures: [{ id: 4 }], food: [], events: [] };
  const history = new WorldHistory(world, 24);
  for (let tick = 1; tick <= 10000; tick++) {
    world.tick = tick;
    world.creatures = Array(tick === 500 ? 100 : tick % 4);
    if (tick === 501 || tick === 502) world.events.push({ type: "death", tick, cause: "Fome" });
    history.record(world);
  }
  assert.ok(history.series.population.length <= 4096);
  assert.ok(history.compressedThrough > 0);
  assert.equal(history.at("population", 0), 1);
  assert.equal(history.at("population", 500), 100);
  assert.equal(history.at("population", 9999), 3);
  assert.equal(history.at("population", 10000), 0);
  assert.deepEqual(history.deathsAt(500), []);
  assert.deepEqual(history.deathsAt(501), [["Fome", 1]]);
  assert.deepEqual(history.deathsAt(10000), [["Fome", 2]]);
});

test("As causas contam cada morte até o passo selecionado, mesmo sem mudança na população", () => {
  const world = { tick: 0, creatures: [{ id: 4 }, { id: 7 }], food: [], events: [] };
  const history = new WorldHistory(world, 24);
  world.tick = 5;
  world.events.push({ type: "birth", tick: 5 }, { type: "death", tick: 5, cause: "Sede" });
  history.record(world);
  history.record(world, true);
  assert.equal(history.series.population.length, 1);
  assert.deepEqual(history.deathsAt(4), []);
  assert.deepEqual(history.deathsAt(5), [["Sede", 1]]);

  world.tick = 12;
  world.events.push(
    { type: "waste", tick: 8 },
    { type: "death", tick: 10, cause: "Exposição a corpos" },
    { type: "death", tick: 10, cause: "Exposição a corpos" },
    { type: "death", tick: 12, cause: "Sede" },
  );
  history.record(world);
  assert.deepEqual(history.deathsAt(9), [["Sede", 1]]);
  assert.deepEqual(history.deathsAt(10), [["Sede", 1], ["Exposição a corpos", 2]]);
  assert.deepEqual(history.deathsAt(12), [["Sede", 2], ["Exposição a corpos", 2]]);
  assert.deepEqual(new WorldHistory({ ...world, tick: 0, events: [] }, 24).deathsAt(0), []);
});
