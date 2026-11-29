/**
 * What the first cell is shown doing, for records whose subject is one act rather than a cell
 * living and dividing: an aged cell restored, as a therapy reaches its debris or in brief pulses of
 * reprogramming; a cell struck by fast particles, its DNA breaks repaired and the damage mopped up;
 * microbes on a grain of rock drawing metal out of it into the water; and carboxysome shells
 * closing inside a chloroplast as it fixes carbon faster. Grown muscle and fat (fuse, fibres) are
 * in tissue.ts, since they reshape the colony itself. Each part follows the cell as it divides
 * (inside(), from the cell's own GLSL) and is a pure function of progress and the clock.
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { interior } from "./cells.ts";
import { type Bin, glowPoints, LIGHT, lin, onSphere, ramp, rng, solid } from "./common.ts";

export type CellAct =
  | "restore"
  | "reprogram"
  | "repair"
  | "leach"
  | "assemble"
  | "shells"
  | "fuse"
  | "fibres";
export const CELL_ACTS: CellAct[] = [
  "restore",
  "reprogram",
  "repair",
  "leach",
  "assemble",
  "shells",
  "fuse",
  "fibres",
];
/** The cell type each act belongs to; on any other type the act is not drawn. */
export const ACT_TYPE: Record<CellAct, "animal" | "microbe" | "plant"> = {
  restore: "animal",
  reprogram: "animal",
  repair: "animal",
  leach: "microbe",
  assemble: "microbe",
  shells: "plant",
  fuse: "animal",
  fibres: "animal",
};

export interface ActRig {
  ctx: KindContext;
  bin: Bin;
  hero: THREE.Group;
  scene: THREE.Scene;
  /** The cell's shared uniforms and their GLSL declarations (CELL_FUNCS included). */
  cellU: Record<string, THREE.IUniform>;
  cellDecl: string;
  shape: number;
  glow: number;
}

export interface ActParts {
  update(time: number, p: number, pixels: number): void;
}

const V3 = (a: number[], i: number) => [a[i * 3] ?? 0, a[i * 3 + 1] ?? 0, a[i * 3 + 2] ?? 0];

// --- Ageing undone ------------------------------------------------------------------------------------

/** Reprogramming comes in three brief pulses, each stepping the cell back a little, and stops short
 * of the beginning: the cell keeps what it is. */
const PULSES: [number, number][] = [
  [0.03, 0.09],
  [0.11, 0.17],
  [0.19, 0.25],
];

/** How old the cell looks, 1 aged to 0 young. A therapy works through it steadily; reprogramming
 * steps it back pulse by pulse, partway. */
export function ageOf(act: CellAct | undefined, p: number): number {
  if (act === "restore") return 1 - ramp(p, 0.05, 0.24);
  if (act === "reprogram") return 1 - PULSES.reduce((s, [a, b]) => s + 0.3 * ramp(p, a, b), 0);
  return 0;
}

/** How strongly a reprogramming pulse is acting now, 0 to 1. */
function pulseOf(p: number): number {
  return PULSES.reduce(
    (s, [a, b]) => Math.max(s, ramp(p, a, a + 0.015) * (1 - ramp(p, b - 0.015, b))),
    0,
  );
}

/**
 * The marks of age in an animal cell: amber clumps of lipofuscin in its cytoplasm and red foci of
 * DNA damage in its nucleus, each clearing as the cell's age falls past it. A therapy's molecules
 * travel in from outside to each clump as it goes; reprogramming lights the nucleus with each pulse.
 */
function ageing(rig: ActRig, act: "restore" | "reprogram"): ActParts {
  const { ctx, bin, hero, cellU, cellDecl, shape } = rig;
  const rand = rng(211);
  const uAge = { value: 1 };
  const uPulse = { value: 0 };
  const nG = 64;
  const nF = 18;
  // Per point: where it sits, where it comes from (therapy only), and (kind, threshold).
  const P: number[] = [];
  const F: number[] = [];
  const K: number[] = [];
  for (let i = 0; i < nG; i++) {
    const c = interior(shape, rand, 0.5, 0.85);
    const t = 0.05 + 0.9 * rand();
    P.push(...c);
    F.push(0, 0, 0);
    K.push(0, t);
    if (act === "restore") {
      const [x, y, z] = onSphere(rand);
      P.push(...c);
      F.push(x * 2.4, y * 2.4, z * 2.4);
      K.push(2, t);
    }
  }
  for (let i = 0; i < nF; i++) {
    const [x, y, z] = onSphere(rand);
    const r = 0.3 * Math.cbrt(rand());
    P.push(0.05 + x * r, 0.05 + y * r, z * r);
    F.push(0, 0, 0);
    K.push(1, 0.05 + 0.9 * rand());
  }
  if (act === "reprogram")
    for (let i = 0; i < 160; i++) {
      const [x, y, z] = onSphere(rand);
      const r = 0.36 * Math.cbrt(rand());
      P.push(0.05 + x * r, 0.05 + y * r, z * r);
      F.push(0, 0, 0);
      K.push(3, 0);
    }
  const pts = glowPoints(ctx, bin, {
    count: 0,
    seed: 213,
    colour: "#d9a040",
    size: 0.09,
    maxPx: 14,
    additive: true,
    attributes: {
      aP: { array: new Float32Array(P), size: 3 },
      aF: { array: new Float32Array(F), size: 3 },
      aK: { array: new Float32Array(K), size: 2 },
    },
    uniforms: { ...cellU, uAge, uPulse },
    decl: `${cellDecl}\nattribute vec3 aP; attribute vec3 aF; attribute vec2 aK; uniform float uAge; uniform float uPulse;`,
    body: /* glsl */ `
      float kind = aK.x;
      float t = aK.y;
      // Each mark clears as the cell's age falls past its own threshold.
      float here = smoothstep(t - 0.04, t + 0.04, uAge);
      vec3 c = aP + 0.015 * sin(uTime * 1.3 + aSeed.xyz * 30.0);
      if (kind < 0.5) {
        // Lipofuscin: dull amber clumps that do not move with the stream.
        alpha = here * (0.35 + 0.25 * aSeed.w) * uFade;
        size = 0.8 + 0.6 * aSeed.z;
      } else if (kind < 1.5) {
        // A focus of DNA damage in the nucleus, pulsing red.
        col = vec3(1.0, 0.28, 0.2);
        alpha = here * (0.55 + 0.25 * sin(uTime * 3.0 + aSeed.x * 20.0)) * uFade;
        size = 0.55;
      } else if (kind < 2.5) {
        // The therapy's molecule, arriving from outside just as its clump goes.
        float k = smoothstep(t + 0.25, t, uAge);
        c += aF * (1.0 - k);
        col = cAccent * 1.2;
        alpha = smoothstep(0.0, 0.15, k) * smoothstep(t - 0.05, t + 0.01, uAge) * uFade;
        size = 0.45;
      } else {
        // The reprogramming factors, lighting the nucleus while a pulse lasts.
        col = cAccent;
        alpha = uPulse * (0.25 + 0.35 * aSeed.w) * uFade;
        size = 0.35;
      }
      pos = inside(c, uSplit, 0.0);`,
  });
  hero.add(pts.points);
  return {
    update(time, p, pixels) {
      uAge.value = ageOf(act, p);
      uPulse.value = act === "reprogram" ? pulseOf(p) : 0;
      pts.update(time, p, pixels);
    },
  };
}

// --- Particle strikes repaired --------------------------------------------------------------------------

/**
 * Fast particles cross the cell one after another, each a brief bright track. Where a track crosses
 * the nucleus it leaves breaks in the DNA, red foci that repair proteins gather on and close; along
 * it, reactive molecules spread and are mopped up. The regimen's scavengers fill the cell from the
 * start, and each later break is repaired faster than the one before.
 */
function repair(rig: ActRig): ActParts {
  const { ctx, bin, hero, cellU, cellDecl, shape } = rig;
  const rand = rng(223);
  const hits = [0.04, 0.1, 0.16, 0.22, 0.3];
  const takes = [0.11, 0.09, 0.07, 0.055, 0.045];
  const nucleus: [number, number, number] = [0.05, 0.05, 0];
  const P: number[] = [];
  const O: number[] = [];
  const Q: number[] = [];
  const add = (p: number[], o: number[], kind: number, t: number, d: number) => {
    P.push(...p);
    O.push(...o);
    Q.push(kind, t, d, rand());
  };
  hits.forEach((t, k) => {
    const d = takes[k] as number;
    const dir = onSphere(rand);
    const [ox, oy, oz] = onSphere(rand);
    const mid = [nucleus[0] + ox * 0.18, nucleus[1] + oy * 0.18, nucleus[2] + oz * 0.18] as const;
    const at = (u: number) => [mid[0] + dir[0] * u, mid[1] + dir[1] * u, mid[2] + dir[2] * u];
    for (let i = 0; i < 140; i++) add(at(-2.6 + (5.2 * i) / 139), [0, 0, 0], 0, t, d);
    // Breaks where the track runs through the nucleus (radius about 0.4).
    for (let i = 0; i < 3; i++) {
      const f = at((i - 1) * 0.22);
      add(f, [0, 0, 0], 1, t, d);
      for (let j = 0; j < 7; j++)
        add(
          f,
          onSphere(rand).map((x) => x * 0.35),
          2,
          t,
          d,
        );
    }
    // Reactive molecules along the track inside the cell, spreading as they are scavenged.
    for (let i = 0; i < 46; i++) {
      const u = (rand() - 0.5) * 1.8;
      const s = onSphere(rand);
      const along = s[0] * dir[0] + s[1] * dir[1] + s[2] * dir[2];
      add(at(u), [s[0] - along * dir[0], s[1] - along * dir[1], s[2] - along * dir[2]], 3, t, d);
    }
  });
  for (let i = 0; i < 320; i++) add(interior(shape, rand, 0.1, 0.9), [0, 0, 0], 4, 0, 0);
  const pts = glowPoints(ctx, bin, {
    count: 0,
    seed: 227,
    colour: "#ffffff",
    size: 0.06,
    maxPx: 12,
    attributes: {
      aP: { array: new Float32Array(P), size: 3 },
      aO: { array: new Float32Array(O), size: 3 },
      aQ: { array: new Float32Array(Q), size: 4 },
    },
    uniforms: cellU,
    decl: `${cellDecl}\nattribute vec3 aP; attribute vec3 aO; attribute vec4 aQ;`,
    body: /* glsl */ `
      float kind = aQ.x;
      float t = aQ.y;
      float d = aQ.z;
      float s = uProgress - t;
      vec3 c = aP;
      if (kind < 0.5) {
        // The track: a flash as the particle passes, fading over a few moments.
        alpha = smoothstep(0.0, 0.006, s) * (1.0 - smoothstep(0.012, 0.06, s)) * 0.8;
        col = vec3(0.85, 0.92, 1.0);
        size = 0.6;
      } else if (kind < 1.5) {
        // A break: red until it is repaired.
        alpha = smoothstep(0.0, 0.006, s) * (1.0 - smoothstep(d * 0.7, d, s)) * (0.75 + 0.25 * sin(uTime * 4.0 + aQ.w * 30.0));
        col = vec3(1.0, 0.25, 0.18);
        size = 1.3;
      } else if (kind < 2.5) {
        // Repair proteins gathering on the break, then leaving once it is closed.
        float k = smoothstep(0.0, d * 0.6, s);
        c += aO * (1.0 - k);
        alpha = k * (1.0 - smoothstep(d * 0.75, d, s)) * 0.8;
        col = cAccent * 1.2;
        size = 0.5;
      } else if (kind < 3.5) {
        // Reactive molecules spreading off the track until the scavengers take them.
        c += aO * (0.04 + 0.3 * smoothstep(0.0, d, s));
        alpha = smoothstep(0.0, 0.006, s) * (1.0 - smoothstep(d * 0.5, d * 1.1, s)) * 0.7;
        col = vec3(1.0, 0.62, 0.25);
        size = 0.4;
      } else {
        // The regimen's scavengers, through the whole cell.
        c += 0.04 * sin(uTime * 0.9 + aQ.w * 40.0 + vec3(0.0, 2.1, 4.2));
        alpha = smoothstep(0.02, 0.12, uProgress) * (0.15 + 0.2 * aQ.w);
        col = cAccent;
        size = 0.35;
      }
      alpha *= uFade;
      pos = inside(c, uSplit, 0.0);`,
  });
  hero.add(pts.points);
  return {
    update(time, p, pixels) {
      pts.update(time, p, pixels);
    },
  };
}

// --- Metal from a grain of rock ---------------------------------------------------------------------------

/** The grain the microbes live on: radius and centre, its top just under the first cell. */
export const GRAIN = { r: 60, top: -0.6 };

/** Where a point at distance r from the axis lies on the grain's top, and the surface's normal. */
export function onGrain(x: number, z: number): { y: number; n: [number, number, number] } {
  const R = GRAIN.r;
  const r2 = Math.min(x * x + z * z, R * R * 0.98);
  const h = Math.sqrt(R * R - r2);
  return { y: GRAIN.top - R + h, n: [x / R, h / R, z / R] };
}

/**
 * Grains of regolith, the first one under the colony and more around it in a heap. A biofilm coats
 * them out to the mat's spreading front, and metal leaves the rock under the microbes as ions
 * rising into the water, more as the colony covers more of the grain.
 */
function leach(
  rig: ActRig,
  o: { front: { value: number }; heart: string; fog: { value: number }; cover: { value: number } },
): ActParts {
  const { ctx, bin, scene, glow } = rig;
  const T = ctx.three;
  const rand = rng(229);
  const R = GRAIN.r;
  const grains: { c: [number, number, number]; r: number; bump: number }[] = [
    { c: [0, GRAIN.top - R, 0], r: R, bump: 0 },
  ];
  for (let i = 0; grains.length < 16 && i < 400; i++) {
    const a = rand() * Math.PI * 2;
    const d = 90 + 190 * Math.sqrt(rand());
    const r = 30 + 45 * rand();
    const c: [number, number, number] = [Math.cos(a) * d, GRAIN.top - R - r * 0.4, Math.sin(a) * d];
    if (grains.every((g) => Math.hypot(g.c[0] - c[0], g.c[2] - c[2]) > (g.r + r) * 0.85))
      grains.push({ c, r, bump: 0.08 });
  }
  const geo = bin.add(new T.IcosahedronGeometry(1, ctx.detail < 0.5 ? 4 : 5));
  const bump = new Float32Array(grains.map((g) => g.bump));
  geo.setAttribute("aBump", new T.InstancedBufferAttribute(bump, 1));
  const uniforms = {
    uFront: o.front,
    uFog: o.fog,
    uTime: { value: 0 },
    uGlow: { value: glow },
    cHeart: { value: lin(ctx, o.heart) },
    cAccent: { value: lin(ctx, ctx.colour) },
    cFog: { value: lin(ctx, "#03090c") },
  };
  const mesh = bin.add(
    new T.InstancedMesh(
      geo,
      bin.add(
        new T.ShaderMaterial({
          vertexShader: /* glsl */ `
            ${VERT_HEAD}
            ${NOISE}
            attribute float aBump;
            varying vec3 vW;
            varying vec3 vN;
            void main() {
              // Lumpy grains; the first one stays a smooth dome where the microbes lie on it.
              vec3 n = normalize(position);
              vec3 p = n * (1.0 + aBump * (vnoise(n * 3.0 + instanceMatrix[3].xyz * 0.01) - 0.5));
              vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
              vW = w.xyz;
              vN = normalize(mat3(modelMatrix * instanceMatrix) * n);
              gl_Position = projectionMatrix * viewMatrix * w;
              ${VERT_TAIL}
            }`,
          fragmentShader: /* glsl */ `
            ${FRAG_HEAD}
            ${NOISE}
            ${LIGHT}
            uniform float uFront;
            uniform float uFog;
            uniform float uTime;
            uniform float uGlow;
            uniform vec3 cHeart;
            uniform vec3 cAccent;
            uniform vec3 cFog;
            varying vec3 vW;
            varying vec3 vN;
            void main() {
              vec3 N = normalize(vN);
              vec3 V = normalize(cameraPosition - vW);
              // Regolith: grey-brown rock, speckled with brighter and darker minerals.
              float m = vnoise(vW * 0.35) * 0.6 + vnoise(vW * 2.1) * 0.4;
              vec3 rock = mix(vec3(0.16, 0.13, 0.11), vec3(0.32, 0.28, 0.24), m);
              vec3 c = lit(rock, N, V, vec3(0.05));
              // The biofilm, out to the spreading front: rods in slime, its edge glowing.
              float r = length(vW.xz);
              float front = uFront * (0.85 + 0.3 * vnoise(vec3(vW.xz * 0.02, 1.0)));
              float film = smoothstep(front, front - 3.0, r) * smoothstep(-0.3, 0.2, N.y);
              float rods = smoothstep(0.45, 0.7, vnoise(vec3(vW.x * 1.6, vW.y * 1.6, vW.z * 0.8)));
              vec3 f = cHeart * (0.12 + 0.3 * rods);
              c = mix(c, f, film * 0.85);
              c += cAccent * (0.1 + 0.4 * uGlow) * exp(-abs(r - front) / 2.5) * film;
              c = mix(c, cFog, 1.0 - exp(-length(cameraPosition - vW) / uFog));
              gl_FragColor = vec4(c, 1.0);
              ${FRAG_TAIL}
            }`,
          uniforms,
        }),
      ),
      grains.length,
    ),
  );
  const dummy = new T.Object3D();
  grains.forEach((g, i) => {
    dummy.position.set(...g.c);
    dummy.rotation.set(rand() * 6.28, rand() * 6.28, 0);
    dummy.scale.setScalar(g.r);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.renderOrder = -1;
  scene.add(mesh);
  // Metal ions leaving the rock under the colony and rising into the water.
  const n = ctx.detail < 0.5 ? 900 : 1800;
  const S = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const D = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = 26 * Math.sqrt(rand());
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const g = onGrain(x, z);
    S.set([x, g.y, z], i * 3);
    N.set(g.n, i * 3);
    D[i] = r;
  }
  const ions = glowPoints(ctx, bin, {
    count: 0,
    seed: 233,
    colour: "#ffd27a",
    size: 0.07,
    maxPx: 5,
    attributes: {
      aS: { array: S, size: 3 },
      aN: { array: N, size: 3 },
      aD: { array: new Float32Array(D), size: 1 },
    },
    uniforms: { uCover: o.cover },
    decl: "attribute vec3 aS; attribute vec3 aN; attribute float aD; uniform float uCover;",
    body: /* glsl */ `
      // Each ion leaves the rock, rises and drifts off, then another takes its place.
      float s = fract(aSeed.x + uTime * 0.07);
      vec3 drift = vec3(sin(uTime * 0.4 + aSeed.y * 20.0), 0.0, cos(uTime * 0.35 + aSeed.z * 20.0)) * s * 0.6;
      pos = aS + aN * (0.1 + s * 3.0) + drift;
      // Only under microbes: the first cell from the start, then wherever the colony has reached.
      float under = smoothstep(aD, aD - 1.5, uCover);
      alpha = under * smoothstep(0.0, 0.1, s) * (1.0 - s) * (0.45 + 0.4 * aSeed.w);`,
  });
  scene.add(ions.points);
  return {
    update(time, p, pixels) {
      uniforms.uTime.value = time;
      ions.update(time, p, pixels);
    },
  };
}

// --- Carboxysome shells in a chloroplast ----------------------------------------------------------------

/** Where the close-up chloroplast sits in the plant cell: just inside the wall facing the first view. */
export const CHLOROPLAST: [number, number, number] = [0.6, 0.41, 0.64];

/**
 * One chloroplast, drawn larger than the rest and held still for the close-up: its envelope, the
 * stacked thylakoids, and carboxysomes assembling in the stroma. Each shell is twenty protein facets
 * that drift in and close; a closed shell lights from inside (its Rubisco at work), carbon dioxide
 * streams into it and sugar out, so the flow grows as more of them close.
 */
function shells(rig: ActRig): ActParts {
  const { ctx, bin, hero, glow } = rig;
  const T = ctx.three;
  const rand = rng(239);
  const g = new T.Group();
  g.position.set(...CHLOROPLAST);
  hero.add(g);
  const E: [number, number, number] = [0.3, 0.11, 0.2];
  const uAsm = { value: 0 };
  const uFade = rig.cellU.uFade as THREE.IUniform;
  // The envelope: a double membrane, lit at its rim.
  const env = new T.Mesh(
    bin.add(new T.SphereGeometry(1, 48, 24)),
    bin.add(
      new T.ShaderMaterial({
        vertexShader: `${VERT_HEAD}\nvarying vec3 vW; varying vec3 vN;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
        fragmentShader: `${FRAG_HEAD}\nuniform vec3 cColour; uniform float uFade; varying vec3 vW; varying vec3 vN;\nvoid main(){ float mu = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(cColour * (0.03 + 0.5 * pow(clamp(1.0 - mu, 0.0, 1.0), 3.0)) * uFade, 1.0); ${FRAG_TAIL} }`,
        uniforms: { cColour: { value: lin(ctx, "#7fe08a") }, uFade },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    ),
  );
  env.scale.set(...E);
  g.add(env);
  // Grana: stacks of thylakoid discs.
  const grana: [number, number, number][] = [];
  for (let i = 0; grana.length < 7 && i < 200; i++) {
    const q: [number, number, number] = [
      (rand() - 0.5) * 1.4 * E[0],
      (rand() - 0.5) * 0.5 * E[1],
      (rand() - 0.5) * 1.2 * E[2],
    ];
    if ((q[0] / E[0]) ** 2 + (q[2] / E[2]) ** 2 > 0.55) continue;
    if (grana.every((o) => Math.hypot(o[0] - q[0], o[2] - q[2]) > 0.075)) grana.push(q);
  }
  const disc = bin.add(new T.CylinderGeometry(0.032, 0.032, 0.006, 20));
  const discs = bin.add(
    new T.InstancedMesh(
      disc,
      solid(ctx, bin, { colour: "#3fae55", rim: "#9fffb0", gloss: 0.3 }),
      grana.length * 5,
    ),
  );
  const dummy = new T.Object3D();
  grana.forEach((q, i) => {
    for (let k = 0; k < 5; k++) {
      dummy.position.set(q[0], q[1] + (k - 2) * 0.009, q[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      discs.setMatrixAt(i * 5 + k, dummy.matrix);
    }
  });
  g.add(discs);
  // Carboxysomes in the stroma between the grana.
  const centres: [number, number, number][] = [];
  for (let i = 0; centres.length < 8 && i < 400; i++) {
    const q: [number, number, number] = [
      (rand() - 0.5) * 1.5 * E[0],
      (rand() - 0.5) * 0.9 * E[1],
      (rand() - 0.5) * 1.4 * E[2],
    ];
    if ((q[0] / E[0]) ** 2 + (q[1] / E[1]) ** 2 + (q[2] / E[2]) ** 2 > 0.5) continue;
    if (grana.some((o) => Math.hypot(o[0] - q[0], o[2] - q[2]) < 0.05)) continue;
    if (centres.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) > 0.05))
      centres.push(q);
  }
  // A polyhedron is already one triangle per face, three corners each.
  const ico = new T.IcosahedronGeometry(1, 0);
  const ip = ico.getAttribute("position");
  const pos: number[] = [];
  const cen: number[] = [];
  const from: number[] = [];
  const born: number[] = [];
  const closeAt: number[] = [];
  centres.forEach((c, s) => {
    const r = 0.016 + 0.005 * rand();
    // The shells start one after another; each one's facets arrive over a short stretch.
    const start = (s / centres.length) * 0.7;
    const order = Array.from({ length: 20 }, (_, f) => f).sort(() => rand() - 0.5);
    for (let f = 0; f < 20; f++) {
      const a = V3(ip.array as unknown as number[], f * 3);
      const b = V3(ip.array as unknown as number[], f * 3 + 1);
      const d = V3(ip.array as unknown as number[], f * 3 + 2);
      const m = [0, 1, 2].map((k) => ((a[k] ?? 0) + (b[k] ?? 0) + (d[k] ?? 0)) / 3);
      const away = onSphere(rand);
      const bf = start + ((order.indexOf(f) + 1) / 20) * 0.22;
      for (const v of [a, b, d]) {
        pos.push(...[0, 1, 2].map((k) => ((v[k] ?? 0) - (m[k] ?? 0)) * r));
        cen.push(...[0, 1, 2].map((k) => (c[k] ?? 0) + (m[k] ?? 0) * r));
        from.push(away[0] * 0.05, away[1] * 0.05, away[2] * 0.05);
        born.push(bf);
        closeAt.push(start + 0.22);
      }
    }
  });
  ico.dispose();
  const fg = bin.add(new T.BufferGeometry());
  fg.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  fg.setAttribute("aC", new T.Float32BufferAttribute(cen, 3));
  fg.setAttribute("aFrom", new T.Float32BufferAttribute(from, 3));
  fg.setAttribute("aBorn", new T.Float32BufferAttribute(born, 1));
  fg.setAttribute("aClose", new T.Float32BufferAttribute(closeAt, 1));
  const shellU = {
    uAsm,
    uFade,
    uTime: { value: 0 },
    cShell: { value: lin(ctx, "#cfe9d4") },
    cAccent: { value: lin(ctx, ctx.colour) },
  };
  const facets = new T.Mesh(
    fg,
    bin.add(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          attribute vec3 aC;
          attribute vec3 aFrom;
          attribute float aBorn;
          attribute float aClose;
          uniform float uAsm;
          uniform float uTime;
          varying vec3 vW;
          varying float vClosed;
          varying float vIn;
          void main() {
            // A facet drifts in from the stroma and settles into its place in the shell.
            float k = smoothstep(aBorn - 0.12, aBorn, uAsm);
            vec3 wob = 0.006 * sin(uTime * 1.7 + aC * 400.0) * (1.0 - k);
            vec3 p = aC + aFrom * (1.0 - k) + wob + position * mix(0.6, 1.0, k);
            vIn = k;
            vClosed = smoothstep(aClose, aClose + 0.04, uAsm);
            vec4 w = modelMatrix * vec4(p, 1.0);
            vW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          ${LIGHT}
          uniform vec3 cShell;
          uniform vec3 cAccent;
          uniform float uFade;
          varying vec3 vW;
          varying float vClosed;
          varying float vIn;
          void main() {
            if (vIn < 0.02) discard;
            // Flat shading from the facet's own plane, so each protein plate reads.
            vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
            vec3 V = normalize(cameraPosition - vW);
            if (dot(N, V) < 0.0) N = -N;
            vec3 c = lit(cShell * 0.6, N, V, cAccent * 0.3) + cAccent * 0.25 * vClosed;
            gl_FragColor = vec4(c * uFade, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: shellU,
        side: T.DoubleSide,
      }),
    ),
  );
  facets.frustumCulled = false;
  g.add(facets);
  // Inside each closed shell, Rubisco at work; carbon dioxide streaming in, sugar leaving.
  const per = 70;
  const C = new Float32Array(centres.length * per * 3);
  const A = new Float32Array(centres.length * per * 2);
  centres.forEach((c, s) => {
    const start = (s / centres.length) * 0.7;
    for (let i = 0; i < per; i++) {
      C.set(c, (s * per + i) * 3);
      // Kind: 0 the glow inside, 1 carbon dioxide in, 2 sugar out.
      A.set([i < 6 ? 0 : i < 40 ? 1 : 2, start + 0.22], (s * per + i) * 2);
    }
  });
  const flux = glowPoints(ctx, bin, {
    count: 0,
    seed: 241,
    colour: "#9fd8ff",
    size: 0.012,
    maxPx: 10,
    attributes: { aC: { array: C, size: 3 }, aA: { array: A, size: 2 } },
    uniforms: { uAsm, uFade, uGlow: { value: glow }, cAccent: shellU.cAccent },
    decl: "attribute vec3 aC; attribute vec2 aA; uniform float uAsm; uniform float uFade; uniform float uGlow; uniform vec3 cAccent;",
    body: /* glsl */ `
      float closed = smoothstep(aA.y, aA.y + 0.04, uAsm);
      vec3 d = normalize(aSeed.xyz - 0.5 + 1e-3);
      float s = fract(aSeed.w + uTime * 0.25);
      if (aA.x < 0.5) {
        pos = aC + d * 0.006;
        col = cAccent * (1.0 + uGlow);
        alpha = closed * (0.5 + 0.3 * sin(uTime * 2.0 + aSeed.x * 10.0));
        size = 2.2;
      } else if (aA.x < 1.5) {
        pos = aC + d * mix(0.09, 0.012, s);
        alpha = closed * smoothstep(0.0, 0.2, s) * (1.0 - smoothstep(0.85, 1.0, s)) * 0.7;
      } else {
        pos = aC + d * mix(0.014, 0.1, s);
        col = vec3(1.0, 0.82, 0.4);
        alpha = closed * smoothstep(0.0, 0.15, s) * (1.0 - s) * 0.7;
      }
      alpha *= uFade;`,
  });
  g.add(flux.points);
  return {
    update(time, p, pixels) {
      uAsm.value = ramp(p, 0.03, 0.32);
      shellU.uTime.value = time;
      flux.update(time, p, pixels);
    },
  };
}

/** Builds the act's parts; the cell kind calls update every frame. leach needs the mat's front. */
export function makeCellAct(
  rig: ActRig,
  act: CellAct,
  o: { front: { value: number }; heart: string; fog: { value: number }; cover: { value: number } },
): ActParts | undefined {
  if (act === "restore" || act === "reprogram") return ageing(rig, act);
  if (act === "repair") return repair(rig);
  if (act === "leach") return leach(rig, o);
  if (act === "shells") return shells(rig);
  return undefined;
}
