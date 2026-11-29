/**
 * Compiles every shader every record's scene would compile, without a browser. Each scene is built
 * in Node and handed to a real three.js WebGLRenderer over a stand-in WebGL 2 context, so three.js
 * assembles each program exactly as it would on a page (its prefixes, its chunks, every
 * onBeforeCompile patch). The stand-in keeps each source instead of compiling it, and glslang, the
 * Khronos reference compiler, compiles them as GLSL ES 3.00. A program that fails here fails on
 * every browser, and the page loses that material with only a console error to show for it.
 *
 * glslang comes from `tools/glslang.sh`, or GLSLANG, or the PATH; without it the test is skipped.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import * as THREE from "three";
import { build, cases, noop } from "./lib/records.ts";

function glslang(): string | undefined {
  const cached = join(import.meta.dirname, "../node_modules/.cache/glslang/bin/glslang");
  for (const c of [process.env.GLSLANG, cached, "glslang"]) {
    if (!c) continue;
    try {
      execFileSync(c, ["--version"], { stdio: "ignore" });
      return c;
    } catch {}
  }
  return undefined;
}

const VERTEX = 0x8b31;
const FRAGMENT = 0x8b30;

/** Just enough of a WebGL 2 context for three.js to set up and build programs. */
function standIn(keep: (type: number, source: string) => void) {
  const names = new Map<string, number>();
  const constant = (k: string) => {
    if (k === "VERTEX_SHADER") return VERTEX;
    if (k === "FRAGMENT_SHADER") return FRAGMENT;
    if (!names.has(k)) names.set(k, 0x10000 + names.size);
    return names.get(k) as number;
  };
  const nameOf = (n: number) => [...names].find(([, v]) => v === n)?.[0] ?? "";
  const canvas = {
    width: 480,
    height: 300,
    style: {},
    addEventListener: noop,
    removeEventListener: noop,
  };
  const methods: Record<string, (...a: never[]) => unknown> = {
    getParameter: (p: number) => {
      const k = nameOf(p);
      if (k === "VERSION") return "WebGL 2.0";
      if (k === "SHADING_LANGUAGE_VERSION") return "WebGL GLSL ES 3.00";
      if (k === "SCISSOR_BOX" || k === "VIEWPORT") return new Int32Array([0, 0, 480, 300]);
      if (k.endsWith("_SIZE")) return 4096;
      if (k.startsWith("MAX_")) return k.includes("UNIFORM") ? 1024 : 16;
      return 0;
    },
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: false }),
    getExtension: () => null,
    getSupportedExtensions: () => [],
    isContextLost: () => false,
    createShader: (type: number) => ({ type }),
    shaderSource: (s: { type: number }, src: string) => keep(s.type, src),
    getShaderParameter: () => true,
    getProgramParameter: (_p: unknown, k: number) => (nameOf(k).startsWith("ACTIVE_") ? 0 : true),
    getShaderInfoLog: () => "",
    getProgramInfoLog: () => "",
    getAttribLocation: () => -1,
    checkFramebufferStatus: () => constant("FRAMEBUFFER_COMPLETE"),
  };
  const gl: Record<string | symbol, unknown> = new Proxy(
    {},
    {
      get: (_t, k) => {
        if (typeof k !== "string") return undefined;
        if (k === "canvas") return canvas;
        if (k === "drawingBufferWidth") return 480;
        if (k === "drawingBufferHeight") return 300;
        if (k in methods) return methods[k];
        if (/^[A-Z0-9_]+$/.test(k)) return constant(k);
        return k.startsWith("create") ? () => ({}) : noop;
      },
    },
  );
  return { gl, canvas };
}

test("every record's shaders compile as GLSL ES 3.00", async (t) => {
  const compiler = glslang();
  if (!compiler) {
    t.skip("glslang not found: run tools/glslang.sh");
    return;
  }
  const sources = new Map<string, { type: number; source: string; from: string }>();
  let from = "";
  const { gl, canvas } = standIn((type, source) => {
    const key = createHash("sha1").update(`${type}${source}`).digest("hex");
    if (!sources.has(key)) sources.set(key, { type, source, from });
  });
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas as unknown as HTMLCanvasElement,
    context: gl as unknown as WebGL2RenderingContext,
  });
  const thrown: string[] = [];
  for (const c of cases) {
    for (const detail of [0.3, 1]) {
      from = `${c.id} @${detail}`;
      try {
        const { world, scene, camera } = await build(c, detail, renderer);
        for (const p of [0, 0.5, 1]) {
          world.update(1, 1 / 60, p);
          // Compile what is hidden at this point too: it shows at another.
          const hidden: THREE.Object3D[] = [];
          scene.traverse((o) => {
            if (!o.visible) {
              hidden.push(o);
              o.visible = true;
            }
          });
          renderer.compile(scene, camera);
          for (const o of hidden) o.visible = false;
        }
        world.dispose();
      } catch (e) {
        thrown.push(`${from} throws: ${String(e).split("\n")[0]}`);
      }
    }
  }
  renderer.dispose();

  const dir = mkdtempSync(join(tmpdir(), "glsl-"));
  const failed: string[] = [];
  try {
    let i = 0;
    for (const { type, source, from } of sources.values()) {
      const stage = type === VERTEX ? "vert" : "frag";
      const file = join(dir, `${i++}.${stage}`);
      // glslang 16 predeclares a function named average in every profile, though GLSL ES 3.00 has
      // none, so three.js's own average() reads as a redeclaration. Renaming it changes nothing else.
      writeFileSync(file, source.replace(/\baverage\b/g, "averageOf"));
      const r = spawnSync(compiler, ["-S", stage, file], { encoding: "utf8" });
      if (r.status !== 0) {
        const errors = `${r.stdout}${r.stderr}`
          .split("\n")
          .filter((l) => l.startsWith("ERROR:") && !l.includes("compilation terminated"))
          .slice(0, 3);
        const lines = source.split("\n");
        const at = errors.map((e) => {
          const n = Number(/^ERROR: \d+:(\d+):/.exec(e)?.[1]);
          return `${e.trim()}\n      ${(lines[n - 1] ?? "").trim()}`;
        });
        failed.push(`${from} (${stage}):\n    ${at.join("\n    ")}`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (thrown.length || failed.length)
    throw new Error(
      `\n${[...thrown, ...failed].join("\n")}\n(${sources.size} distinct shaders compiled)`,
    );
  t.diagnostic(`${sources.size} distinct shaders compiled`);
});
