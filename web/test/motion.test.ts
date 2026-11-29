import assert from "node:assert/strict";
import { test } from "node:test";
import { createPacer, damp, glide, REST } from "../components/scene/motion.ts";

test("the camera spring eases in, settles and never overshoots", () => {
  let x = 0;
  let v = 0;
  const path: number[] = [];
  for (let i = 0; i < 180; i++) {
    [x, v] = damp(x, 1, v, 1 / 60);
    path.push(x);
  }
  // Eases in: the first frame moves far less than a plain exponential follow (about 0.04).
  assert.ok((path[0] ?? 1) < 0.01, `first step ${path[0]}`);
  assert.ok(
    path.every((p) => p <= 1 + 1e-9),
    "overshot the goal",
  );
  assert.ok(
    path.every((p, i) => i === 0 || p >= (path[i - 1] ?? 0) - 1e-12),
    "moved backward",
  );
  assert.ok(x > 0.999, `still ${x} after three seconds`);
  // Half way in well under a second.
  const half = path.findIndex((p) => p >= 0.5) / 60;
  assert.ok(half > 0.15 && half < 0.8, `half way at ${half} s`);
});

test("the camera spring stays stable on a slow frame", () => {
  let x = 0;
  let v = 0;
  for (let i = 0; i < 20; i++) {
    [x, v] = damp(x, 1, v, 0.1);
    assert.ok(x >= 0 && x <= 1 + 1e-9, `left the range: ${x}`);
  }
  assert.ok(x > 0.99);
});

test("a glide runs 0 to 1, smoothly, with no jump at either ramp", () => {
  for (const r of [0, 0.1, 0.3, 0.5]) {
    assert.equal(glide(0, r), 0);
    assert.ok(Math.abs(glide(1, r) - 1) < 1e-12);
    let last = 0;
    for (let i = 1; i <= 1000; i++) {
      const g = glide(i / 1000, r);
      assert.ok(g >= last, `r ${r}: went back at ${i / 1000}`);
      assert.ok(g - last < 0.0025, `r ${r}: jumped at ${i / 1000}`);
      last = g;
    }
  }
  // Starts from rest: the first thousandth moves far less than constant speed would.
  assert.ok(glide(0.001, 0.3) < 0.0001);
});

/** Plays a story at 60 frames a second and records how it moved. */
function play(stops: number[], duration: number, from = 0) {
  const pacer = createPacer(
    () => stops,
    () => duration,
  );
  let p = from;
  let t = 0;
  const trace: { t: number; p: number }[] = [];
  for (let i = 0; i < 60 * 600; i++) {
    const r = pacer.step(p, 1 / 60);
    t += 1 / 60;
    assert.ok(r.progress >= p - 1e-12, `went back at ${t}`);
    p = r.progress;
    trace.push({ t, p });
    if (r.done) return { trace, end: t };
  }
  throw new Error("never finished");
}

test("playing rests on every beat, then finishes in about the story's duration", () => {
  const stops = [0, 0.25, 0.5, 0.75, 1];
  const { trace, end } = play(stops, 40);
  assert.ok(Math.abs(end - 40) < 1, `took ${end} s`);
  for (const s of [0.25, 0.5, 0.75]) {
    const held = trace.filter((x) => Math.abs(x.p - s) < 1e-9);
    const seconds = held.length / 60;
    assert.ok(Math.abs(seconds - REST) < 0.1, `rested ${seconds} s at ${s}`);
  }
  assert.equal(trace[trace.length - 1]?.p, 1);
});

test("playing from between beats goes to the next beat first", () => {
  const { trace } = play([0, 0.25, 0.5, 0.75, 1], 40, 0.3);
  const firstRest = trace.find((x, i) => i > 0 && x.p === trace[i - 1]?.p);
  assert.equal(firstRest?.p, 0.5);
});

test("a story with no beats glides straight through", () => {
  const { end } = play([], 20);
  assert.ok(Math.abs(end - 20) < 0.1, `took ${end} s`);
});

test("rests never squeeze the travel below most of the story", () => {
  // Thirty beats in ten seconds would leave no time to move: travel keeps 0.6 of the duration.
  const stops = Array.from({ length: 31 }, (_, i) => i / 30);
  const { end } = play(stops, 10);
  assert.ok(end > 6 + 29 * REST - 1, `took ${end} s`);
});
