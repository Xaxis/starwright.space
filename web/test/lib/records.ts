/**
 * Every stage, capability and invention scene as data hands it to a kind, and a way to build each
 * one in Node: the canvas and images are no-ops, and the machine stage's reflections (blurred on
 * the GPU) are a blank texture unless the caller brings a renderer.
 */
import assert from "node:assert/strict";
import { run, type SceneKind } from "@starwright/core";
import { loadData } from "@starwright/core/load";
import * as THREE from "three";
import { KINDS } from "../../components/scene/kinds/index.ts";
import type { KindWorld, Params } from "../../components/scene/types.ts";

// Canvas 2D (labels, glow sprites) and image loading, as no-ops.
export const noop = () => {};
const ctx2d = new Proxy(
  {},
  {
    get: (_t, k) =>
      k === "createLinearGradient" || k === "createRadialGradient" || k === "createPattern"
        ? () => ({ addColorStop: noop })
        : k === "getImageData"
          ? () => ({ data: new Uint8ClampedArray(4) })
          : k === "measureText"
            ? () => ({ width: 10 })
            : noop,
    set: () => true,
  },
);
const element = () => ({
  width: 64,
  height: 64,
  style: {},
  getContext: () => ctx2d,
  addEventListener: noop,
  removeEventListener: noop,
  setAttribute: noop,
});
(globalThis as { document?: unknown }).document = {
  createElement: element,
  createElementNS: element,
};

const data = loadData();
const model = run(data.constants, data.assumptions);
const value = (id: string) => {
  const q = model.q.get(id);
  if (!q) throw new Error(`no quantity ${id}`);
  return q.value;
};
const fill = (params: Record<string, unknown>): Params => {
  const out: Params = {};
  for (const [k, v] of Object.entries(params)) {
    const m = typeof v === "string" ? /^\{([a-z0-9-]+)\}$/.exec(v) : null;
    out[k] = m ? value(m[1] as string) : (v as Params[string]);
  }
  return out;
};
const beats = (n: number) => ({
  beats: Array.from({ length: n }, (_, i) => ({ title: `beat ${i}`, caption: "" })),
});

export interface Case {
  id: string;
  kind: SceneKind;
  params: Params;
  data: unknown;
}
export const cases: Case[] = [
  ...data.stages.map((s) =>
    s.scene.kind === "ladder"
      ? {
          id: `stage ${s.id}`,
          kind: s.scene.kind,
          params: {},
          data: { ...beats(data.stages.length), swarmAu: value("swarm-radius") },
        }
      : { id: `stage ${s.id}`, kind: s.scene.kind, params: fill(s.scene.params), data: beats(1) },
  ),
  ...data.capabilities.map((c) => ({
    id: c.id,
    kind: c.scene.kind,
    params: fill(c.scene.params),
    data: beats(3),
  })),
  ...data.inventions.map((i) => ({
    id: i.id,
    kind: i.scene.kind,
    params: fill(i.scene.params),
    data: beats(i.path.length),
  })),
];

// The machine stage blurs a studio room into reflections on the GPU.
class PMREMGenerator {
  fromScene() {
    const texture = new THREE.Texture();
    return { texture, dispose: () => texture.dispose() };
  }
  dispose() {}
}
const blankEnvironment = { ...THREE, PMREMGenerator } as unknown as typeof THREE;

const sizes = {
  getSize: (v: THREE.Vector2) => v.set(480, 300),
  getDrawingBufferSize: (v: THREE.Vector2) => v.set(480, 300),
  getPixelRatio: () => 1,
};

/** Builds a case's scene. A real renderer (over a stand-in context) makes real reflections. */
export async function build(c: Case, detail: number, renderer?: THREE.WebGLRenderer) {
  const load = KINDS[c.kind];
  assert.ok(load, `no kind ${c.kind}`);
  const kind = (await load()).default;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1.6, 0.01, 1e6);
  const world: KindWorld = kind({
    three: renderer ? THREE : blankEnvironment,
    scene,
    camera,
    renderer: renderer ?? (sizes as unknown as THREE.WebGLRenderer),
    params: c.params,
    colour: "#42c2a2",
    data: c.data,
    detail,
    redraw: noop,
  });
  return { world, scene, camera };
}
