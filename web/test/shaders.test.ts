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

// Words GLSL ES 3.00 keeps for itself (section 3.8 of the spec, and the ES 1.00 storage words three.js
// redefines). A shader that names a variable or parameter with one fails to compile, and three.js
// reports that only as a console error: the scene loses the material, and no unit test sees it.
const RESERVED = new Set(
  `attribute varying coherent volatile restrict readonly writeonly resource atomic_uint
  noperspective patch sample subroutine common partition active asm class union enum typedef
  template this goto inline noinline public static extern external interface long short double
  half fixed unsigned superp input output filter sizeof cast namespace using in out inout uniform
  buffer shared const flat smooth layout centroid invariant precision lowp mediump highp struct
  discard switch case default`.split(/\s+/),
);
const TYPES = "(?:float|int|uint|bool|[biu]?vec[234]|mat[234](?:x[234])?)";

test("no shader names a variable or parameter with a reserved word", () => {
  const bad: string[] = [];
  const decl = new RegExp(`\\b${TYPES}\\s+([A-Za-z_]\\w*)\\s*(?=[=;,)\\[])`, "g");
  for (const file of sources(ROOT)) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
        for (const m of line.matchAll(decl)) {
          const name = m[1] ?? "";
          if (RESERVED.has(name)) bad.push(`${relative(ROOT, file)}:${i + 1} ${m[0].trim()}`);
        }
      });
  }
  assert.deepEqual(bad, [], `rename these:\n${bad.join("\n")}`);
});
