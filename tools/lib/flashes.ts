/** Pure measures for tools/motion.ts, kept apart so they can be tested without a browser. */

const r3 = (x: number) => Number(x.toFixed(3));
/**
 * Spikes and dips in a story's brightness that last at most three steps: every frame of the run
 * stands more than 0.08 above (or below) both frames just outside it. Each is reported once, at its
 * first step, with its extreme's distance from the nearer of those two frames (negative for a dip).
 */
export function flashesIn(means: number[], steps: number): { at: number; by: number }[] {
  const out: { at: number; by: number }[] = [];
  let until = -1;
  for (let i = 1; i < means.length - 1; i++) {
    if (i <= until) continue;
    for (let len = 1; len <= 3 && i + len < means.length; len++) {
      const run = means.slice(i, i + len);
      const before = means[i - 1] ?? 0;
      const after = means[i + len] ?? 0;
      const high = Math.max(before, after);
      const low = Math.min(before, after);
      const spike = Math.min(...run) - high > 0.08;
      const dip = low - Math.max(...run) > 0.08;
      if (spike || dip) {
        const by = spike ? Math.max(...run) - high : Math.min(...run) - low;
        out.push({ at: r3(i / steps), by: r3(by) });
        until = i + len - 1;
        break;
      }
    }
  }
  return out;
}
