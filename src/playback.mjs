const MAX_FRAME_GAP_MS = 250;
const FRAME_WORK_BUDGET_MS = 8;

export function createPlayback(stepSeconds, now = () => performance.now()) {
  const stepMs = stepSeconds * 1000;
  let previousFrame;
  let pendingMs = 0;

  return {
    reset() {
      previousFrame = undefined;
      pendingMs = 0;
    },
    frame(timestamp, speed, advance) {
      const elapsedMs = previousFrame === undefined ? 0 : Math.max(0, timestamp - previousFrame);
      previousFrame = timestamp;
      // Bound the backlog. Under load the clock can lag, but no world step is skipped.
      const backlogLimit = MAX_FRAME_GAP_MS * speed;
      pendingMs = Math.min(backlogLimit, pendingMs + elapsedMs * speed);
      if (pendingMs + 1e-7 < stepMs) return;
      const start = now();
      do {
        advance();
        pendingMs = Math.max(0, pendingMs - stepMs);
      } while (pendingMs + 1e-7 >= stepMs && now() - start < FRAME_WORK_BUDGET_MS);
    },
  };
}
