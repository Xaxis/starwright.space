/**
 * What happens to a crystal beyond assembling, for records whose subject is one act on it: a row
 * of tips over a hydrogen-capped silicon surface, each lifting hydrogen atoms off in the same exact
 * pattern (etch), and a superconductor whose defects pin the magnetic flux lines threading it
 * (pin). Both are pure functions of progress and the clock, and fade with the atoms (show).
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Bin, glowPoints, LIGHT, mix, ramp, rng } from "./common.ts";
import type { Crystal } from "./crystals.ts";

export type LatticeAct = "fold" | "bind" | "etch" | "pin" | "spin" | "kite";
export const LATTICE_ACTS: LatticeAct[] = ["fold", "bind", "etch", "pin", "spin", "kite"];

export interface CrystalAct {
  group: THREE.Group;
  update(time: number, p: number, pixels: number, show: number): void;
}

/** The Si-H bond as a share of the Si-Si bond (1.48 over 2.35 angstroms). */
const SIH = 0.63;
/** When the tips write: after they settle over the surface, done before the camera pulls back. */
const WRITE: [number, number] = [0.06, 0.34];

/** A tip: a cone narrowing to its apex at the origin, its end lit by the accent. */
function tipMesh(ctx: KindContext, bin: Bin, accent: THREE.Color): THREE.Mesh {
  const T = ctx.three;
  const geo = bin.add(new T.ConeGeometry(0.7, 5, 24, 1, true));
  geo.rotateX(Math.PI);
  geo.translate(0, 2.5, 0);
  const mat = bin.add(
    new T.ShaderMaterial({
      vertexShader: `${VERT_HEAD}\nvarying vec3 vN; varying vec3 vW; varying float vY;\nvoid main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
      fragmentShader: `${FRAG_HEAD}\n${LIGHT}\nuniform vec3 cAccent; varying vec3 vN; varying vec3 vW; varying float vY;\nvoid main(){ vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 c = lit(vec3(0.35,0.37,0.42), N, normalize(cameraPosition - vW), cAccent * 0.8); c += cAccent * exp(-vY * 2.5) * 2.0; gl_FragColor = vec4(c, 1.0); ${FRAG_TAIL} }`,
      uniforms: { cAccent: { value: accent } },
      side: T.DoubleSide,
    }),
  );
  return new T.Mesh(geo, mat);
}

/**
 * Hydrogen-capped silicon written by a row of tips. Silicon has the diamond cubic structure, so
 * the crystal is the diamond lattice; each atom of its top layer carries one hydrogen. The tips sit
 * one lattice period apart, so every tip is over the same arrangement of atoms, and they move in
 * lockstep: each lifts the hydrogen off the same sites in the same order, and the bare silicon
 * left behind glows. The pattern is the same under every tip, to the atom.
 */
export function makeEtch(
  ctx: KindContext,
  bin: Bin,
  xtal: Crystal,
  accent: THREE.Color,
  dc: number,
): CrystalAct {
  const T = ctx.three;
  const g = new T.Group();
  const a = 4 / Math.sqrt(3);
  let topY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < xtal.n; i++) topY = Math.max(topY, xtal.site[i * 3 + 1] as number);
  const top: [number, number, number][] = [];
  for (let i = 0; i < xtal.n; i++) {
    const y = xtal.site[i * 3 + 1] as number;
    // A vacancy has no atom to cap.
    if (y > topY - 0.1 && xtal.info[i * 4 + 2] !== 1)
      top.push([xtal.site[i * 3] as number, y, xtal.site[i * 3 + 2] as number]);
  }
  const reach = Math.min(
    ...[0, 2].map((c) => Math.max(...top.map((s) => Math.abs(s[c] as number)))),
  );
  const bands = [-a, 0, a];
  const find = (x: number, z: number) =>
    top.findIndex((s) => Math.abs(s[0] - x) < 0.05 && Math.abs(s[2] - z) < 0.05);
  // The pattern, from the middle band: its sites in raster order, every third one left capped.
  // Only offsets every band has are kept, so the patterns match exactly.
  const local = top
    .filter((s) => s[0] >= -a / 2 && s[0] < a / 2 && Math.abs(s[2]) < reach - 0.3)
    .sort((p, q) => p[2] - q[2] || p[0] - q[0])
    .filter((_, i) => i % 3 !== 1)
    .filter((s) => bands.every((x) => find(s[0] + x, s[2]) >= 0));
  const n = local.length;
  const when = local.map((_, k) => WRITE[0] + ((WRITE[1] - WRITE[0]) * (k + 0.5)) / n);
  const removed = new Map<number, number>();
  for (const x of bands)
    local.forEach((s, k) => {
      removed.set(find(s[0] + x, s[2]), when[k] as number);
    });
  // Per site: where it is, and when its hydrogen goes (2: never). Hydrogens first, then glows.
  const P = new Float32Array(top.length * 2 * 3);
  const W = new Float32Array(top.length * 2 * 2);
  top.forEach((s, i) => {
    const t = removed.get(i) ?? 2;
    P.set(s, i * 3);
    W.set([0, t], i * 2);
    P.set(s, (top.length + i) * 3);
    W.set([1, t], (top.length + i) * 2);
  });
  const uShow = { value: 1 };
  const caps = glowPoints(ctx, bin, {
    count: 0,
    seed: 251,
    colour: "#e8f0ff",
    size: 0.5,
    maxPx: 14,
    attributes: { aP: { array: P, size: 3 }, aW: { array: W, size: 2 } },
    uniforms: { uShow, cAccent: { value: accent } },
    decl: "attribute vec3 aP; attribute vec2 aW; uniform float uShow; uniform vec3 cAccent;",
    body: /* glsl */ `
      float gone = smoothstep(aW.y, aW.y + 0.025, uProgress);
      if (aW.x < 0.5) {
        // The hydrogen, lifted up into the tip as it is taken.
        pos = aP + vec3(0.0, ${SIH.toFixed(2)} + gone * 1.1, 0.0);
        alpha = (1.0 - gone) * (0.75 + 0.1 * sin(uTime * 2.0 + aSeed.x * 30.0));
      } else {
        // The bare silicon left behind: a dangling bond, lit.
        pos = aP + vec3(0.0, 0.25, 0.0);
        col = cAccent * 1.3;
        alpha = gone * (0.6 + 0.25 * sin(uTime * 3.0 + aSeed.y * 30.0));
        size = 1.6;
      }
      alpha *= uShow;`,
  });
  g.add(caps.points);
  const proto = tipMesh(ctx, bin, accent);
  const tips = bands.map(() => {
    const m = proto.clone();
    g.add(m);
    return m;
  });
  const hover = topY + SIH + 0.55;
  return {
    group: g,
    update(time, p, pixels, show) {
      uShow.value = show;
      caps.update(time, p, pixels);
      // The tips glide from site to site of the pattern together, dipping at each as it is taken.
      const f = Math.max(0, Math.min(n - 1, ((p - WRITE[0]) / (WRITE[1] - WRITE[0])) * n - 0.5));
      const k0 = Math.floor(f);
      const k1 = Math.min(n - 1, k0 + 1);
      const s0 = local[k0];
      const s1 = local[k1];
      const fk = f - k0;
      const near = Math.min(f % 1, 1 - (f % 1));
      const dip = 0.25 * Math.exp(-(near * near) / 0.02);
      const settle = 1 - ramp(p, 0, WRITE[0]);
      const lift = ramp(p, WRITE[1], WRITE[1] + 0.12);
      tips.forEach((m, j) => {
        if (!s0 || !s1) return;
        m.position.set(
          mix(s0[0], s1[0], fk) + (bands[j] as number),
          hover - dip + settle * 3 + lift * lift * dc * 3 + 0.05 * Math.sin(time * 5 + j),
          mix(s0[2], s1[2], fk),
        );
        m.visible = lift < 0.999 && show > 0.01;
      });
    },
  };
}

/**
 * Magnetic flux threading a superconductor. As the crystal is finished the field comes down
 * through it in quantised lines; at first they sway, then each settles into a defect, where it is
 * pinned and holds still, with its ring of supercurrent circling it at the surface. Pinned flux is
 * what lets a superconductor hold a magnet (and a train) at a fixed height.
 */
export function makePin(
  ctx: KindContext,
  bin: Bin,
  xtal: Crystal,
  accent: THREE.Color,
): CrystalAct {
  const T = ctx.three;
  const g = new T.Group();
  const rand = rng(257);
  let top = Number.NEGATIVE_INFINITY;
  let bottom = Number.POSITIVE_INFINITY;
  for (let i = 0; i < xtal.n; i++) {
    top = Math.max(top, xtal.site[i * 3 + 1] as number);
    bottom = Math.min(bottom, xtal.site[i * 3 + 1] as number);
  }
  // Pinning sites: vacancies spread apart, one line each.
  const holes: [number, number][] = [];
  for (let i = 0; i < xtal.n; i++)
    if (xtal.info[i * 4 + 2] === 1)
      holes.push([xtal.site[i * 3] as number, xtal.site[i * 3 + 2] as number]);
  const pins: [number, number][] = [];
  while (pins.length < 6 && holes.length) {
    let best = 0;
    let bd = -1;
    holes.forEach((h, i) => {
      const d = pins.length
        ? Math.min(...pins.map((q) => Math.hypot(q[0] - h[0], q[1] - h[1])))
        : rand();
      if (d > bd) {
        bd = d;
        best = i;
      }
    });
    pins.push(holes.splice(best, 1)[0] as [number, number]);
  }
  const per = ctx.detail < 0.5 ? 120 : 200;
  const y0 = bottom - 6;
  const y1 = top + 6;
  const P = new Float32Array(pins.length * (per + 28) * 4);
  let k = 0;
  for (const [x, z] of pins) {
    // Where the line comes in, before it finds its defect.
    const sx = x + (rand() - 0.5) * 2.5;
    const sz = z + (rand() - 0.5) * 2.5;
    for (let j = 0; j < per + 28; j++) P.set([x, z, sx, sz], k++ * 4);
  }
  const A = new Float32Array(pins.length * (per + 28) * 2);
  k = 0;
  pins.forEach((_, i) => {
    for (let j = 0; j < per; j++) A.set([j / (per - 1), i], k++ * 2);
    for (let j = 0; j < 28; j++) A.set([-1 - j / 28, i], k++ * 2);
  });
  const uShow = { value: 1 };
  const uPin = { value: 0 };
  const uIn = { value: 0 };
  const lines = glowPoints(ctx, bin, {
    count: 0,
    seed: 263,
    colour: "#9fd0ff",
    size: 0.16,
    maxPx: 8,
    attributes: { aP: { array: P, size: 4 }, aA: { array: A, size: 2 } },
    uniforms: { uShow, uPin, uIn, cAccent: { value: accent } },
    decl: "attribute vec4 aP; attribute vec2 aA; uniform float uShow; uniform float uPin; uniform float uIn; uniform vec3 cAccent;",
    body: /* glsl */ `
      vec2 at = mix(aP.zw, aP.xy, uPin);
      if (aA.x >= 0.0) {
        float y = mix(${y1.toFixed(2)}, ${y0.toFixed(2)}, aA.x);
        // Inside the crystal a pinned line holds still; outside it flexes a little.
        float inside = smoothstep(${(top + 1).toFixed(2)}, ${(top - 0.5).toFixed(2)}, y) * smoothstep(${(bottom - 1).toFixed(2)}, ${(bottom + 0.5).toFixed(2)}, y);
        float sway = 0.45 * (1.0 - uPin * inside);
        vec2 w = vec2(sin(uTime * 0.8 + y * 0.35 + aA.y * 2.0), cos(uTime * 0.7 + y * 0.3 + aA.y * 3.0)) * sway;
        pos = vec3(at.x + w.x, y, at.y + w.y);
        // The field comes down from above.
        alpha = smoothstep(aA.x - 0.04, aA.x, uIn) * (0.55 + 0.25 * aSeed.x);
        col = mix(cColour, cColour * 1.4, inside);
      } else {
        // The ring of supercurrent round a pinned line, at the crystal's top face.
        float a = (-aA.x - 1.0) * 6.2832 + uTime * 2.0;
        pos = vec3(at.x + cos(a) * 0.6, ${(top + 0.6).toFixed(2)}, at.y + sin(a) * 0.6);
        col = cAccent * 1.2;
        alpha = uPin * uIn * 0.6;
        size = 0.7;
      }
      alpha *= uShow;`,
  });
  g.add(lines.points);
  return {
    group: g,
    update(time, p, pixels, show) {
      uShow.value = show;
      uIn.value = ramp(p, 0.16, 0.3);
      uPin.value = ramp(p, 0.28, 0.42);
      lines.update(time, p, pixels);
    },
  };
}
