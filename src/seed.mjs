export const DEFAULT_SEED = 42;
export const MAX_SEED = 0xffff_ffff;

export function parseSeed(text) {
  const trimmed = text.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= MAX_SEED ? value : null;
}

export function randomSeed(current, fill = (buffer) => crypto.getRandomValues(buffer)) {
  const buffer = new Uint32Array(1);
  do fill(buffer); while (buffer[0] === current);
  return buffer[0];
}
