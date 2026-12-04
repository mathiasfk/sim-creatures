import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createWorld, step } from "../src/engine.mjs";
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
