import assert from "node:assert/strict";
import { test } from "node:test";
import { flashesIn } from "../../tools/lib/flashes.ts";

test("a two-step glint that floods the frame and goes is a flash", () => {
  // machine film act, round 4: frame mean 0.06, 0.42, 0.55, back to 0.03
  const means = [0.05, 0.06, 0.06, 0.42, 0.55, 0.03, 0.04, 0.05];
  assert.deepEqual(flashesIn(means, 40), [{ at: 0.075, by: 0.49 }]);
});

test("a one-frame dip is a flash, reported as negative", () => {
  assert.deepEqual(flashesIn([0.3, 0.31, 0.1, 0.3, 0.3], 4), [{ at: 0.5, by: -0.2 }]);
});

test("a steady change, a lasting step and a slow swell are not flashes", () => {
  const ramp = Array.from({ length: 41 }, (_, i) => i / 40);
  const step = [0.1, 0.1, 0.1, 0.6, 0.6, 0.6, 0.6];
  const swell = [0.1, 0.15, 0.2, 0.25, 0.3, 0.25, 0.2, 0.15, 0.1];
  assert.deepEqual(flashesIn(ramp, 40), []);
  assert.deepEqual(flashesIn(step, 6), []);
  assert.deepEqual(flashesIn(swell, 8), []);
});
