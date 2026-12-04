import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createWorld, DT, step } from "../src/engine.mjs";
import { createPlayback } from "../src/playback.mjs";

const data = JSON.parse(readFileSync(new URL("../data/world.json", import.meta.url)));

test("1×, 2× e 3× executam 24, 48 e 72 passos por segundo, sem alterar o estado", () => {
  const expected = createWorld(data);
  for (const speed of [1, 2, 3]) {
    const world = createWorld(data);
    const playback = createPlayback(DT, () => 0);
    for (let frame = 0; frame <= 60; frame++)
      playback.frame((frame * 1000) / 60, speed, () => step(world));
    assert.equal(world.tick, 24 * speed);
    for (let tick = 0; tick < 24; tick++) step(expected);
    assert.deepEqual(world, expected);
  }
});

test("Uma pausa ou troca de velocidade não recupera o tempo descartado", () => {
  const playback = createPlayback(DT, () => 0);
  let steps = 0;
  const advance = () => steps++;
  playback.frame(0, 3, advance);
  playback.frame(14, 3, advance);
  assert.equal(steps, 1);
  playback.reset();
  playback.frame(2000, 2, advance);
  assert.equal(steps, 1);
  playback.frame(2050, 2, advance);
  assert.equal(steps, 3);
});

test("Uma travada limita o trabalho por frame sem saltar passos", () => {
  let time = 0;
  let steps = 0;
  const playback = createPlayback(DT, () => time);
  const advance = () => { steps++; time += 5; };
  playback.frame(0, 3, advance);
  playback.frame(10_000, 3, advance);
  assert.equal(steps, 2);
  for (let frame = 0; frame < 20; frame++) playback.frame(10_000, 3, advance);
  assert.equal(steps, 18);
});
