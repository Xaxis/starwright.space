/**
 * Muscle and fat grown as meat, for the cell kind's animal acts. Muscle cells (myoblasts) grow
 * drawn out and lined up in rows, with rows of round fat cells among them filling with lipid.
 *
 * fuse: the rows of myoblasts fuse into myotubes, each one long cell with its nuclei in a line,
 * and as they mature the bands of their sarcomeres show. The tissue beyond is the same.
 *
 * fibres: the cells grow in rows along the outside of fine hollow fibres, the way a hollow fibre
 * bioreactor feeds a thick tissue with no scaffold: medium runs down the inside of each fibre and
 * its nutrients pass out through the porous wall to the cells. Beyond the first cell, the whole
 * bundle of fibres is coated as the tissue spreads.
 *
 * Units: as the cell kind's, a cell about 2.5 across, some 6 micrometres to the unit. A fibre is
 * 50 across, 300 micrometres, within the range made for cell culture. Every part is a pure function
 * of progress and the clock.
 */
import type * as THREE from "three";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import type { ActParts, ActRig } from "./cellacts.ts";
import { glowPoints, lin, ramp } from "./common.ts";

export type TissueAct = "fuse" | "fibres";

/** A colony cell's place: position, turn about x and y, size, sort key, its own stretch, and
 * whether it is a fat cell (round) rather than muscle (drawn out along x). */
export interface TissueSpot {
  p: [number, number, number];
  yaw: number;
  tilt: number;
  s: number;
  d: number;
  k: [number, number, number];
  fat: boolean;
  row: number;
}

/** A hollow fibre's radius, and the radius the centres of the cells on it sit at. */
export const FIBRE_R = 25;
const ON_FIBRE = FIBRE_R + 0.75;
/** Muscle cells along a row, and the widths of muscle and fat rows across. */
const MUSCLE_DX = 4.1;
const FAT_DX = 2.6;
const MUSCLE_W = 1.8;
const FAT_W = 2.6;
const isFat = (j: number) => ((Math.abs(j) % 4) + 4) % 4 === 2;

/**
 * Where the cells sit: rows along x, one fat row in four, nearest the first cell first. On a fibre
 * the rows wrap round its top, each cell turned to stand on the curved wall; the middle is left
 * for the first cell and its daughters.
 */
export function tissueSpots(act: TissueAct, n: number, rand: () => number): TissueSpot[] {
  const K = 16;
  // Row centres across, outward from row 0 under the first cell.
  const zs = new Map<number, number>([[0, 0]]);
  for (const dir of [1, -1])
    for (let j = dir; Math.abs(j) <= K; j += dir) {
      const prev = zs.get(j - dir) as number;
      const w0 = isFat(j - dir) ? FAT_W : MUSCLE_W;
      const w1 = isFat(j) ? FAT_W : MUSCLE_W;
      zs.set(j, prev + dir * (w0 + w1) * 0.5);
    }
  const out: TissueSpot[] = [];
  for (let j = -K; j <= K; j++) {
    const fat = isFat(j);
    const dx = fat ? FAT_DX : MUSCLE_DX;
    const z = zs.get(j) as number;
    for (let i = -K; i <= K; i++) {
      const x = (i + (Math.abs(j) % 2) * 0.5) * dx;
      const s = 0.95 + rand() * 0.1;
      let p: [number, number, number] = [x, (rand() - 0.5) * 0.15, z];
      let tilt = 0;
      if (act === "fibres") {
        const th = z / ON_FIBRE;
        p = [x, ON_FIBRE * Math.cos(th) - ON_FIBRE, ON_FIBRE * Math.sin(th)];
        tilt = th;
      }
      if (Math.hypot(p[0] * 0.6, p[1], p[2]) < 2.2) continue;
      out.push({
        p,
        yaw: 0,
        tilt,
        s,
        d: Math.hypot(...p) * (0.8 + 0.4 * rand()),
        k: fat ? [s * 0.95, s * 0.9, s * 0.95] : [s * 1.55, s * 0.55, s * 0.62],
        fat,
        row: j,
      });
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, n);
}

/** The first cell's stretch: a myoblast, drawn out along its row. */
export const MYOBLAST: [number, number, number] = [1.35, 0.8, 0.85];

const VORONOI = /* glsl */ `
vec3 voronoi(vec2 p) {
  vec2 g = floor(p);
  vec2 f = fract(p);
  float d1 = 9.0;
  float d2 = 9.0;
  float id = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec3 h = hash33(vec3(g + o, 7.0));
      vec2 r = o + 0.2 + 0.6 * h.xy - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = h.z; }
      else if (d < d2) d2 = d;
    }
  float s1 = sqrt(max(d1, 0.0));
  return vec3(s1, sqrt(max(d2, 0.0)) - s1, id);
}`;

export interface TissueColony {
  spots: TissueSpot[];
  born: number[];
  /** The colony's membranes, whose fourth instance value hides a cell once a myotube holds it. */
  cells: THREE.InstancedMesh;
  grow: { value: number };
  front: { value: number };
  fog: { value: number };
  mem: string;
  heart: string;
  /** How many cells the colony has in all, for when each is born. */
  total: number;
}

/** How far out from the first cell the colony is all there, from how far it has grown: each
 * generation doubles it, and the rows give a cell about 7.3 square units. */
function grownR(grow: number, total: number): number {
  const lg = Math.log2(total + 2);
  const i = 2 ** (grow * (lg - 1) + 1) - 2;
  return Math.sqrt((Math.max(0, i) * 7.3) / Math.PI);
}

export function makeTissue(rig: ActRig, act: TissueAct, o: TissueColony): ActParts {
  const { ctx, bin, scene } = rig;
  const accent = lin(ctx, ctx.colour);
  const parts: { update(time: number, p: number, pixels: number): void }[] = [];

  // Lipid filling each fat cell, a droplet that swells until it is most of the cell.
  const fats = o.spots.map((s, i) => ({ s, b: o.born[i] as number })).filter((x) => x.s.fat);
  const fatPos = new Float32Array(fats.length * 3);
  const fatBorn = new Float32Array(fats.length);
  fats.forEach((f, i) => {
    fatPos.set(f.s.p, i * 3);
    fatBorn[i] = f.b;
  });
  const uFill = { value: 0 };
  const lipid = glowPoints(ctx, bin, {
    count: 0,
    seed: 307,
    colour: "#ffd98a",
    size: 2.0,
    maxPx: 90,
    attributes: { aP: { array: fatPos, size: 3 }, aB: { array: fatBorn, size: 1 } },
    uniforms: { uGrow: o.grow, uFill, uFog: o.fog },
    decl: "attribute vec3 aP; attribute float aB; uniform float uGrow; uniform float uFill; uniform float uFog;",
    body: /* glsl */ `
      pos = aP;
      float on = smoothstep(aB, aB + 0.06, uGrow);
      size = 0.35 + 0.65 * uFill * on;
      alpha = on * (0.18 + 0.22 * uFill) * exp(-length(cameraPosition - aP) / uFog);`,
  });
  scene.add(lipid.points);
  parts.push({
    update(time, p, pixels) {
      uFill.value = ramp(p, 0.5, 0.92);
      lipid.update(time, p, pixels);
    },
  });

  if (act === "fuse") parts.push(myotubes(rig, o, accent));
  else parts.push(fibres(rig, o, accent));

  return {
    update(time, p, pixels) {
      for (const x of parts) x.update(time, p, pixels);
    },
  };
}

/**
 * Myotubes: each row of myoblasts fuses from the middle outward into one long cell, its nuclei
 * left in a line down it. A myotube is a capsule drawn out in the vertex shader (each half pushed
 * along its length), so it grows without stretching its rounded ends. As it covers a myoblast, that
 * cell's own membrane goes: one membrane now holds them all.
 */
function myotubes(rig: ActRig, o: TissueColony, accent: THREE.Color) {
  const { ctx, bin, scene } = rig;
  const T = ctx.three;
  const rows = new Map<number, { z: number; y: number; lo: number; hi: number; cells: number[] }>();
  o.spots.forEach((s, i) => {
    if (s.fat) return;
    const r = rows.get(s.row) ?? { z: s.p[2], y: 0, lo: 1e9, hi: -1e9, cells: [] };
    r.lo = Math.min(r.lo, s.p[0]);
    r.hi = Math.max(r.hi, s.p[0]);
    r.cells.push(i);
    rows.set(s.row, r);
  });
  const list = [...rows.values()];
  const geo = bin.add(new T.CapsuleGeometry(1, 1e-4, 6, 20, 1));
  geo.rotateZ(Math.PI / 2);
  const ig = bin.add(new T.InstancedBufferGeometry());
  ig.index = geo.index;
  ig.setAttribute("position", geo.getAttribute("position"));
  ig.setAttribute("normal", geo.getAttribute("normal"));
  const centre = new Float32Array(list.length * 3);
  const len = new Float32Array(list.length);
  const cA = new T.InstancedBufferAttribute(centre, 3);
  const lA = new T.InstancedBufferAttribute(len, 1);
  ig.setAttribute("aC", cA);
  ig.setAttribute("aLen", lA);
  ig.instanceCount = list.length;
  const u = {
    uStri: { value: 0 },
    uTime: { value: 0 },
    uFog: o.fog,
    cMem: { value: lin(ctx, o.mem) },
    cAccent: { value: accent },
    uGlow: { value: rig.glow },
  };
  const mat = bin.add(
    new T.ShaderMaterial({
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        attribute vec3 aC;
        attribute float aLen;
        varying vec3 vW;
        varying vec3 vN;
        varying float vX;
        varying float vOn;
        void main() {
          // The tube's radius is the myoblasts' (0.7 by 0.78); each half moves out along x.
          vec3 q = position * vec3(0.7, 0.68, 0.78);
          q.x += sign(position.x) * aLen;
          vX = q.x;
          vOn = smoothstep(0.0, 1.5, aLen);
          vec4 w = modelMatrix * vec4(aC + q * step(0.001, aLen), 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * (normal / vec3(0.7, 0.68, 0.78)));
          gl_Position = projectionMatrix * viewMatrix * w;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform float uStri;
        uniform float uTime;
        uniform float uFog;
        uniform float uGlow;
        uniform vec3 cMem;
        uniform vec3 cAccent;
        varying vec3 vW;
        varying vec3 vN;
        varying float vX;
        varying float vOn;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          float mu = abs(dot(normalize(vN), V));
          float rim = pow(clamp(1.0 - mu, 0.0, 1.0), 2.6);
          // Sarcomeres: bands across the fibre some 2.5 micrometres apart, faded out where they
          // would be finer than a pixel.
          float px = fwidth(vX);
          float band = smoothstep(0.25, 0.0, abs(fract(vX / 0.42) - 0.5) - 0.15);
          band = mix(band, 0.5, smoothstep(0.08, 0.3, px));
          vec3 c = cMem * (0.07 + 0.85 * rim) * (1.0 + 1.4 * uStri * band) + cAccent * uGlow * 0.08 * rim;
          c *= exp(-length(cameraPosition - vW) / uFog) * vOn;
          gl_FragColor = vec4(c, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  );
  const tubes = new T.Mesh(ig, mat);
  tubes.frustumCulled = false;
  scene.add(tubes);
  const cellAttr = o.cells.geometry.getAttribute("aCell") as THREE.InstancedBufferAttribute;
  const edge = Math.max(...o.spots.map((s) => Math.hypot(s.p[0], s.p[2]))) + 2;
  return {
    update(time: number, p: number) {
      // Fusion follows the colony out, a little behind the edge where it is whole.
      // Once the colony is whole, the last rows fuse out to its edge.
      const behind = grownR(Math.max(0, o.grow.value - 0.12), o.total);
      const reach = ramp(p, 0.5, 0.62) * Math.max(behind, edge * ramp(p, 0.8, 0.95));
      list.forEach((r, k) => {
        const half = Math.sqrt(Math.max(0, reach * reach - r.z * r.z));
        const lo = Math.max(-half, r.lo - 1.9);
        const hi = Math.min(half, r.hi + 1.9);
        const L = Math.max(0, (hi - lo) / 2 - 0.7);
        centre.set([(lo + hi) / 2, r.y, r.z], k * 3);
        len[k] = hi > lo ? L : 0;
        for (const i of r.cells) {
          const x = (o.spots[i] as TissueSpot).p[0];
          // Gone once the tube reaches past both its ends.
          const inside = Math.min(x - 1.9 - lo, hi - x - 1.9);
          cellAttr.setW(i, 1 - ramp(inside, -0.5, 1));
        }
      });
      cA.needsUpdate = true;
      lA.needsUpdate = true;
      cellAttr.needsUpdate = true;
      u.uStri.value = ramp(p, 0.7, 0.92);
      u.uTime.value = time;
    },
  };
}

/**
 * A bundle of hollow fibres along x, the first cell's under it. Medium runs down each fibre; near
 * the cells its nutrients pass out through the wall. The walls are drawn faint and porous, and the
 * tissue coats them from the middle out as the colony and then the mat would spread.
 */
function fibres(rig: ActRig, o: TissueColony, accent: THREE.Color) {
  const { ctx, bin, scene } = rig;
  const T = ctx.three;
  const D = 2 * FIBRE_R + 14;
  const LEN = 900;
  const axes: [number, number][] = [];
  for (let k = -4; k <= 4; k++) axes.push([-ON_FIBRE, k * D]);
  for (let k = -4; k < 4; k++) axes.push([-ON_FIBRE - D * 0.866, (k + 0.5) * D]);
  const geo = bin.add(new T.CylinderGeometry(FIBRE_R, FIBRE_R, LEN, 96, 1, true));
  geo.rotateZ(Math.PI / 2);
  const ig = bin.add(new T.InstancedBufferGeometry());
  ig.index = geo.index;
  ig.setAttribute("position", geo.getAttribute("position"));
  ig.setAttribute("normal", geo.getAttribute("normal"));
  ig.setAttribute("aAxis", new T.InstancedBufferAttribute(new Float32Array(axes.flat()), 2));
  ig.instanceCount = axes.length;
  const u = {
    uFront: o.front,
    uFog: o.fog,
    uTime: { value: 0 },
    uGlow: { value: rig.glow },
    cWall: { value: lin(ctx, "#bfe6f0") },
    cCoat: { value: lin(ctx, o.mem) },
    cHeart: { value: lin(ctx, o.heart) },
    cFat: { value: lin(ctx, "#ffd98a") },
    cAccent: { value: accent },
  };
  const wall = new T.Mesh(
    ig,
    bin.add(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          attribute vec2 aAxis;
          varying vec3 vW;
          varying vec3 vN;
          varying vec2 vA;
          void main() {
            vec4 w = modelMatrix * vec4(position + vec3(0.0, aAxis), 1.0);
            vW = w.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            vA = aAxis;
            gl_Position = projectionMatrix * viewMatrix * w;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          ${NOISE}
          ${VORONOI}
          uniform float uFront;
          uniform float uFog;
          uniform float uTime;
          uniform float uGlow;
          uniform vec3 cWall;
          uniform vec3 cCoat;
          uniform vec3 cHeart;
          uniform vec3 cFat;
          uniform vec3 cAccent;
          varying vec3 vW;
          varying vec3 vN;
          varying vec2 vA;
          void main() {
            vec3 V = normalize(cameraPosition - vW);
            float mu = abs(dot(normalize(vN), V));
            float rim = pow(clamp(1.0 - mu, 0.0, 1.0), 3.0);
            // Where on the wall: along the fibre, and around it as a distance.
            float around = atan(vW.z - vA.y, vW.y - vA.x) * ${FIBRE_R.toFixed(1)};
            vec2 q = vec2(vW.x, around);
            float px = max(fwidth(q.x), 1e-3);
            float fine = 1.0 - smoothstep(0.15, 0.6, px);
            float pore = step(0.8, hash13(vec3(floor(q * 1.6), 3.0))) * fine;
            vec3 c = cWall * (0.035 + 0.45 * rim) * (1.0 + 1.5 * pore);
            // The tissue on it, as far as it has spread: rows along the fibre, one fat in four.
            float r = length(vW.xz);
            float front = uFront * (0.85 + 0.3 * vnoise(vec3(vW.xz * 0.02, 1.0)));
            float coat = smoothstep(front, front - 3.0, r);
            float row = floor((around + 0.9) / 2.0);
            float fat = 1.0 - step(0.5, abs(mod(row, 4.0) - 2.0));
            vec3 m = voronoi(q * mix(vec2(1.0 / 4.1, 1.0 / 1.9), vec2(1.0 / 2.6), fat));
            float body = smoothstep(0.02, 0.12, m.y);
            float nuc = smoothstep(0.3, 0.2, m.x);
            vec3 cell = mix(cCoat * (0.18 + 0.3 * body) + cHeart * nuc * 0.5, cFat * (0.12 + 0.3 * body), fat);
            cell = mix(cell, mix(cCoat * 0.3, cFat * 0.25, 0.25), smoothstep(0.3, 1.2, px));
            c += cell * coat;
            c += cAccent * (0.1 + 0.4 * uGlow) * exp(-abs(r - front) / 2.5) * coat;
            c *= smoothstep(450.0, 320.0, abs(vW.x));
            c *= exp(-length(cameraPosition - vW) / uFog);
            gl_FragColor = vec4(c, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  wall.frustumCulled = false;
  wall.renderOrder = -1;
  scene.add(wall);

  // Medium down every fibre, and densest in the one under the first cell, where it is seen close.
  const N = ctx.detail < 0.5 ? 1400 : 3000;
  const F = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    // The first fibre listed at k = 0, under the first cell.
    const near = i < N * 0.4;
    const a = axes[near ? 4 : i % axes.length] as [number, number];
    F.set([a[0], a[1], near ? 1 : 0, 0], i * 4);
  }
  const uFlow = { value: 0 };
  const flow = glowPoints(ctx, bin, {
    count: 0,
    seed: 311,
    colour: "#9fe8ff",
    size: 0.5,
    maxPx: 5,
    attributes: { aF: { array: F, size: 4 } },
    uniforms: { uFlow, uFog: o.fog },
    decl: "attribute vec4 aF; uniform float uFlow; uniform float uFog;",
    body: /* glsl */ `
      float span = aF.z > 0.5 ? 80.0 : 800.0;
      float x = (fract(aSeed.x + uTime * (aF.z > 0.5 ? 0.012 : 0.0015) * (0.7 + 0.6 * aSeed2.x)) - 0.5) * span;
      float a = aSeed.y * 6.2832;
      float r = sqrt(max(aSeed.z, 0.0)) * ${(FIBRE_R * 0.85).toFixed(1)};
      pos = vec3(x, aF.x + cos(a) * r, aF.y + sin(a) * r);
      alpha = uFlow * (0.25 + 0.25 * aSeed2.y) * smoothstep(0.5 * span, 0.4 * span, abs(x)) * exp(-length(cameraPosition - pos) / uFog);`,
  });
  scene.add(flow.points);

  // Nutrients leaving the fibre under the cells: out through the wall and up into them.
  const M = ctx.detail < 0.5 ? 300 : 700;
  const uFeed = { value: 0 };
  const feed = glowPoints(ctx, bin, {
    count: M,
    seed: 313,
    colour: "#c8fff0",
    size: 0.22,
    maxPx: 6,
    uniforms: { uFeed, uFog: o.fog, cAccent: { value: accent } },
    decl: "uniform float uFeed; uniform float uFog; uniform vec3 cAccent;",
    body: /* glsl */ `
      float t = fract(aSeed.x + uTime * (0.08 + 0.06 * aSeed2.x));
      float x = (aSeed.y - 0.5) * 36.0;
      float th = (aSeed.z - 0.5) * 0.9;
      float r = mix(${(FIBRE_R * 0.75).toFixed(1)}, ${(ON_FIBRE + 0.2).toFixed(2)}, t);
      pos = vec3(x, -${ON_FIBRE.toFixed(2)} + cos(th) * r, sin(th) * r);
      col = mix(cColour, cAccent, 0.4 * t);
      alpha = uFeed * smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.8, t) * 0.6 * exp(-length(cameraPosition - pos) / uFog);`,
  });
  scene.add(feed.points);
  return {
    update(time: number, p: number, pixels: number) {
      u.uTime.value = time;
      uFlow.value = 0.4 + 0.6 * ramp(p, 0.02, 0.2);
      uFeed.value = ramp(p, 0.06, 0.24);
      flow.update(time, p, pixels);
      feed.update(time, p, pixels);
    },
  };
}
