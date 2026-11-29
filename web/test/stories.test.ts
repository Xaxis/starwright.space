/**
 * Builds every record's scene in Node, with no WebGL, and walks its story from start to end. A
 * browser probe takes minutes a page; this takes seconds for all of them, so it catches what can be
 * caught without drawing: a kind that throws, a camera pose or a transform that is not a number, a
 * uniform that hands the shader NaN (which bloom spreads into a black block), and story state that
 * follows the clock instead of the story.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type * as THREE from "three";
import { build, cases } from "./lib/records.ts";

const finite = (xs: ArrayLike<number>) => {
  for (let i = 0; i < xs.length; i++) if (!Number.isFinite(xs[i])) return false;
  return true;
};
type Uniform = { value: unknown };
function uniformOk(v: unknown): boolean {
  if (typeof v === "number") return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(uniformOk);
  if (v && typeof v === "object") {
    if ("elements" in v) return finite((v as THREE.Matrix4).elements);
    if ("isVector2" in v || "isVector3" in v || "isVector4" in v || "isQuaternion" in v)
      return finite((v as THREE.Vector4).toArray());
    if ("isColor" in v) return finite((v as THREE.Color).toArray());
  }
  return true;
}

/** What is not a number in the scene: transforms, instance matrices and uniforms. */
function broken(scene: THREE.Scene): string[] {
  const out: string[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const name = o.name || o.type;
    if (!finite(o.matrixWorld.elements)) out.push(`${name} transform`);
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh && !finite(inst.instanceMatrix.array.subarray(0, inst.count * 16)))
      out.push(`${name} instances`);
    const mats = (o as THREE.Mesh).material;
    for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
      const u = (m as THREE.ShaderMaterial).uniforms as Record<string, Uniform> | undefined;
      for (const [k, v] of Object.entries(u ?? {}))
        if (!uniformOk(v.value)) out.push(`${name} uniform ${k}`);
    }
  });
  return out;
}

/** Everything the scene would draw: which objects show, where, the instances and the uniforms. */
function state(scene: THREE.Scene): string[] {
  scene.updateMatrixWorld(true);
  const n = (x: number) => (Math.abs(x) < 1e-9 ? "0" : x.toPrecision(4));
  const out: string[] = [];
  scene.traverse((o) => {
    let on = o.visible;
    for (let p = o.parent; on && p; p = p.parent) on = p.visible;
    // A part hidden by its material keeps whatever pose it last had; nobody sees it.
    const mats = (o as THREE.Mesh).material;
    const list = Array.isArray(mats) ? mats : mats ? [mats] : [];
    if (list.length && !list.some((m) => m.visible && !(m.transparent && m.opacity < 1e-4)))
      on = false;
    // So does one shrunk to nothing, the way parts wait before they grow in.
    if (on && o.matrixWorld.getMaxScaleOnAxis() < 2e-3) on = false;
    let row = `${o.name || o.type} ${on ? 1 : 0}`;
    if (on) {
      row += ` ${Array.from(o.matrixWorld.elements, n).join(" ")}`;
      const inst = o as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        let sum = 0;
        const a = inst.instanceMatrix.array;
        for (let k = 0; k < inst.count * 16; k++) sum += (a[k] ?? 0) * ((k % 7) + 1);
        row += ` n${inst.count} ${n(sum)}`;
      }
      for (const m of list) {
        const u = (m as THREE.ShaderMaterial).uniforms as Record<string, Uniform> | undefined;
        for (const [k, v] of Object.entries(u ?? {})) {
          const x = v.value as { toArray?: () => number[] } | number;
          if (typeof x === "number") row += ` ${k}=${n(x)}`;
          else if (x && typeof x.toArray === "function") row += ` ${k}=${x.toArray().map(n)}`;
        }
      }
    }
    out.push(row);
  });
  return out;
}

const STEPS = 20;

test("every record's scene builds and walks its story with no NaN", async () => {
  const bad: string[] = [];
  for (const c of cases) {
    for (const detail of [0.3, 1]) {
      try {
        const { world, scene } = await build(c, detail);
        for (let i = 0; i <= STEPS; i++) {
          const p = i / STEPS;
          world.update(1 + i * 0.4, 1 / 60, p);
          const v = world.pose?.(p) ?? world.view;
          if (!finite([...v.position, ...v.target, v.near, v.far]) || v.near <= 0 || v.far < v.near)
            bad.push(`${c.id} @${detail} pose at ${p}`);
          const b = broken(scene);
          if (b.length) {
            bad.push(`${c.id} @${detail} at ${p}: ${b.slice(0, 3).join(", ")}`);
            break;
          }
        }
        world.dispose();
      } catch (e) {
        bad.push(`${c.id} @${detail} throws: ${String(e).split("\n")[0]}`);
      }
    }
  }
  assert.deepEqual(bad, [], `\n${bad.join("\n")}`);
});

// Under reduced motion the engine holds the clock at 0 and draws only when the reader moves
// something, so a scene must be a function of its progress alone: scrubbing to a point shows what
// opening the page at that point shows. Anything eased with dt, or added up frame by frame, would
// stop part way when the frames stop, and differ with the path the reader took.
test("with the clock held, a scene depends only on its progress", async () => {
  const bad: string[] = [];
  for (const c of cases) {
    const walked = await build(c, 0.3);
    for (const p of [0, 0.15, 0.4, 0.6, 0.85, 1]) {
      for (let i = 0; i <= 12; i++)
        walked.world.update(0, 1 / 60, Math.min(1, (p + i / 12) % 1.0001));
      walked.world.update(0, 1 / 60, p);
      const fresh = await build(c, 0.3);
      fresh.world.update(0, 1 / 60, p);
      const a = state(fresh.scene);
      const b = state(walked.scene);
      const k = a.findIndex((r, i) => r !== b[i]);
      if (k >= 0 || a.length !== b.length)
        bad.push(
          `${c.id} at ${p}: ${(a[k] ?? "").split(" ").slice(0, 2).join(" ")} differs after scrubbing there`,
        );
      fresh.world.dispose();
    }
    walked.world.dispose();
  }
  assert.deepEqual(bad, [], `\n${bad.join("\n")}`);
});
