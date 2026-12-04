import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createWorld, step } from "../src/engine.mjs";
import { founderGenome, INPUTS, LOCI, populationFounderGenome } from "../src/network.mjs";
import { DEFAULT_SEED, MAX_SEED, parseSeed, randomSeed } from "../src/seed.mjs";

test("A seed aceita inteiros decimais de 32 bits sem truncar a entrada", () => {
  for (const [input, expected] of [["0", 0], [" 0042 ", DEFAULT_SEED], ["4294967295", MAX_SEED]])
    assert.equal(parseSeed(input), expected);
  for (const input of ["", "-1", "4294967296", "1.2", "1e2", "0xff", "42x"])
    assert.equal(parseSeed(input), null);
});

test("Sortear uma seed nunca mantém o valor mostrado", () => {
  const numbers = [DEFAULT_SEED, MAX_SEED];
  assert.equal(randomSeed(DEFAULT_SEED, (buffer) => { buffer[0] = numbers.shift(); }), MAX_SEED);
});

test("A seed escolhida reproduz a rodada após reset sem afetar o mapa", () => {
  const map = JSON.parse(readFileSync(new URL("../data/world.json", import.meta.url)));
  const first = createWorld(map, "vale", { seed: 123 });
  const reset = createWorld(map, "vale", { seed: 123 });
  const other = createWorld(map, "vale", { seed: 124 });
  assert.equal(first.map, other.map);
  assert.notDeepEqual(first.creatures[0].genome, other.creatures[0].genome);
  for (let i = 0; i < 100; i++) {
    step(first);
    step(reset);
  }
  assert.deepEqual(first, reset);
});

test("Fundadores padrão são idênticos aos anteriores; híbridos preservam os pesos de ação", () => {
  const original = { state: 99 }, standard = { state: 99 }, hybrid = { state: 99 };
  for (let founder = 0; founder < 12; founder++) {
    const base = populationFounderGenome(standard);
    const variant = populationFounderGenome(hybrid, "hybrid");
    assert.deepEqual(base, founderGenome(original));
    assert.notDeepEqual(variant, base);
    for (const [i, { targetId, sourceId }] of LOCI.entries()) {
      if (!sourceId || (targetId.startsWith("output:") && targetId !== "output:turn") ||
          ["hidden:h1", "hidden:h2", "hidden:h3", "hidden:h8", "hidden:h9"].includes(targetId))
        assert.equal(variant.loci[i], base.loci[i]);
    }
  }
  assert.deepEqual(standard, hybrid);
});

test("Do zero é reproduzível e não copia os pesos grandes do modelo", () => {
  const mode = "random";
  const first = populationFounderGenome({ state: 42 }, mode);
  assert.deepEqual(first, populationFounderGenome({ state: 42 }, mode));
  assert.notDeepEqual(first, populationFounderGenome({ state: 43 }, mode));
  assert.ok(first.loci.every(Number.isFinite));
  const index = LOCI.findIndex(({ id }) => id === "input:food-scent-left>hidden:h4");
  assert.ok(founderGenome({ state: 42 }).loci[index] > 8);
  assert.ok(Math.abs(first.loci[index]) <= Math.sqrt(3 / INPUTS.length));
});

test("O modo muda os genomas sem sortear novamente ambiente ou necessidades iniciais", () => {
  const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}.json`, import.meta.url)));
  for (const [scenario, data] of [["vale", read("world")], ["river", read("river")]]) {
    const run = (founderMode) => createWorld(data, scenario, { seed: 123, founderMode });
    const standard = run("standard");
    const setup = (w) => w.creatures.map(({ x, y, angle, hunger, thirst, sleep }) => [x, y, angle, hunger, thirst, sleep]);
    for (const mode of ["hybrid", "random"]) {
      const w = run(mode);
      assert.deepEqual(w, run(mode));
      assert.equal(w.map, standard.map);
      assert.deepEqual(w.food, standard.food);
      assert.deepEqual(setup(w), setup(standard));
      assert.notDeepEqual(w.creatures[0].genome, standard.creatures[0].genome);
    }
  }
  const map = read("world");
  assert.deepEqual(
    createWorld(map, "reproduction", { founderMode: "random" }),
    createWorld(map, "reproduction"),
  );
});
