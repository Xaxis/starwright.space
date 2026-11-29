import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "../components/scene");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith(".ts") ? [p] : [];
  });
}

// GLSL ES leaves pow(x, y) undefined for x < 0 and sqrt(x) for x < 0. ANGLE on Windows compiles
// them to HLSL, which returns NaN, and bloom spreads one NaN pixel into a black or white block. A
// base that is non-negative in exact maths can still round just below zero (0.5 + 0.5 * sin, a
// dot of unit vectors, noise), so each base starts with a function that cannot be negative.
const SAFE = /^(max|clamp|abs|fract|smoothstep|exp|exp2|length)\(/;

test("every shader pow() and sqrt() base cannot be negative", () => {
  const bad: string[] = [];
  for (const file of sources(ROOT)) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        // Doc comments name the functions in prose.
        if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
        for (const m of line.matchAll(/(?<![\w.])(pow|sqrt)\(\s*/g)) {
          const rest = line.slice((m.index ?? 0) + m[0].length);
          if (!SAFE.test(rest))
            bad.push(`${relative(ROOT, file)}:${i + 1} ${m[1]}(${rest.slice(0, 48)}`);
        }
      });
  }
  assert.deepEqual(
    bad,
    [],
    `wrap each base in max(..., 0.0) or clamp(...); a square is x * x:\n${bad.join("\n")}`,
  );
});
