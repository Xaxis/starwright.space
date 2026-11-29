/**
 * A machine that builds copies of itself. The story opens on the seed building its first copy:
 * parts it makes itself stream across in the record's colour, and the share it cannot yet make
 * (one minus closure) arrives from outside in cold blue. Then every copy builds a copy, generation
 * after generation, 2^g of them, and the camera pulls back as the population explodes.
 *
 * The colony grows outward from the seed like a culture on a plate: each generation's copies go up
 * in order from the inside out, so a lit construction front sweeps outward, each copy fed by its
 * nearest finished neighbour, and the links between them draw the colony's family tree.
 *
 * Params: unit (cube, arm, cell or fab), generations (1 to 12), closure (0 to 1), world (fab only:
 * the Moon, or a desert on Earth) and motif, what the lineage shows besides copying:
 *   key     each new copy stands finished but dark until its key flies in from the register
 *   term    each branch of the family tree is lit only while its licence is valid; licences run
 *           out in turn, the branch dims until it is renewed, and flares as it is
 *   coupon  each copy, once lit, sends a stream of its output home, gold, so the stream thickens
 *           with every doubling
 *   container  (cube) each copy is a shipping container on a rural site; the first opens out into
 *           its workshop, its sides folding down into decks, and the next takes shape beside it
 *   bench   (fab, on the Moon) the story opens in a lab on Earth, on the one-tonne bench loop
 *           casting its own frames and then the ten-tonne loop beside it; over the pilot beat the
 *           lab gives way to the Moon, where the seed lands and the colony spreads
 */

import type * as THREE from "three";
import { rng } from "../lib/particles.ts";
import { makeFlow, makeGlows, makeLinks } from "../lib/systems/glow.ts";
import { growMaterial, makeClock, makeCrowd, type Part } from "../lib/systems/grow.ts";
import {
  clamp01,
  crowd,
  grouped,
  mix,
  orbitView,
  ramp,
  storyBeats,
  viewDistance,
} from "../lib/systems/kit.ts";
import { lightFromSky, makeGroundSky, makeSkyEarth, SKIES } from "../lib/systems/sky.ts";
import { makeTerrain, type TerrainName } from "../lib/systems/terrain.ts";
import { makeLooks, shapes } from "../lib/systems/units.ts";
import type { Kind, View } from "../types.ts";

type UnitName = "cube" | "arm" | "cell" | "fab";

interface Replica {
  parts: Part[];
  /** Footprint and height, metres; the lattice step. */
  size: [number, number, number];
  step: number;
  terrain: TerrainName;
  sky: string;
  lights: { at: [number, number, number]; colour: string }[];
}

const replicator: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera, renderer } = ctx;
  const unitName: UnitName = (["cube", "arm", "cell", "fab"] as const).includes(
    ctx.params.unit as UnitName,
  )
    ? (ctx.params.unit as UnitName)
    : "fab";
  const G = Math.max(1, Math.min(12, Math.round(Number(ctx.params.generations ?? 8)) || 8));
  const closure = Math.max(0, Math.min(1, Number(ctx.params.closure ?? 0.9)));
  const desert = unitName === "fab" && ctx.params.world === "desert";
  const motif = (["key", "term", "coupon", "container", "bench"] as const).find(
    (m) => m === ctx.params.motif,
  );
  const container = motif === "container" && unitName === "cube";
  const bench = motif === "bench" && unitName === "fab" && !desert;
  const N = 2 ** G;
  const rand = rng(31 + G);
  const s = shapes(T);
  const clock = makeClock(ctx);
  const accent = ctx.colour;

  // --- The unit -------------------------------------------------------------------------------
  const P = (geo: Part["geo"], look: string): Part => ({ geo, look });
  const spin = { pivot: [0, 0, 0] as [number, number, number], axis: "y" as const, speed: 0.45 };
  /** Machines are printed layer by layer; cells swell and divide. */
  const mode = unitName === "cell" ? ("pop" as const) : ("print" as const);
  const height = container ? 2.7 : { fab: 9.7, cube: 2, arm: 2.7, cell: 1.45 }[unitName];
  // Licences drive each copy's lights from the kind, so every look follows its copy's power.
  const how = { grow: mode, height, power: motif === "key" || motif === "term" };
  const extra: Record<string, InstanceType<typeof T.MeshStandardMaterial>> = {
    melt: growMaterial(ctx, clock, {
      ...how,
      colour: "#301008",
      emissive: "#ff6a1a",
      emissiveIntensity: 3.5,
      lights: true,
      flicker: 0.3,
    }),
    armBody: growMaterial(ctx, clock, {
      ...how,
      colour: "#c9ccd2",
      roughness: 0.35,
      metalness: 0.6,
      spin,
    }),
    armJoint: growMaterial(ctx, clock, {
      ...how,
      colour: "#202020",
      emissive: accent,
      emissiveIntensity: 3,
      lights: true,
      spin,
    }),
    membrane: growMaterial(ctx, clock, {
      grow: "pop",
      colour: "#7fe0c4",
      roughness: 0.25,
      metalness: 0,
      emissive: "#2fb894",
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
    slit: growMaterial(ctx, clock, {
      ...how,
      colour: "#151515",
      emissive: accent,
      emissiveIntensity: 1.6,
      lights: true,
      flicker: 0.2,
    }),
    nucleus: growMaterial(ctx, clock, {
      grow: "pop",
      colour: "#202020",
      emissive: accent,
      emissiveIntensity: 1.3,
      lights: true,
      flicker: 0.2,
    }),
  };
  // A container's steel, painted in the record's colour, dulled by weather.
  const paintColour = new T.Color(accent).lerp(new T.Color("#5a5048"), 0.35).getStyle();
  if (container)
    extra.paint = growMaterial(ctx, clock, {
      ...how,
      colour: paintColour,
      roughness: 0.55,
      metalness: 0.35,
    });
  /** A container's long side: a ribbed steel wall, lying in x and y from its foot at y = 0. */
  const sideWall = () => {
    const ribs = [s.box(5.9, 2.36, 0.05, 0, 1.18, 0)];
    for (let k = -5; k <= 5; k++) ribs.push(s.box(0.12, 2.3, 0.09, k * 0.53, 1.18, 0));
    return s.merge(ribs);
  };
  let def: Replica;
  if (container) {
    // A twenty-foot shipping container, closed: ribbed sides, cast corners, the doors at one end
    // with their locking bars, and a lamp over them.
    const corners: THREE.BufferGeometry[] = [];
    for (const x of [-2.97, 2.97])
      for (const z of [-1.16, 1.16])
        for (const y of [0.07, 2.52]) corners.push(s.box(0.18, 0.15, 0.18, x, y, z));
    const sides = [sideWall(), sideWall()];
    (sides[0] as THREE.BufferGeometry).translate(0, 0.12, 1.2);
    (sides[1] as THREE.BufferGeometry).translate(0, 0.12, -1.2);
    def = {
      parts: [
        P(
          s.merge([
            ...sides,
            s.box(6.06, 0.12, 2.44, 0, 2.53, 0),
            s.box(0.08, 2.4, 2.4, -2.99, 1.3, 0),
            s.box(0.08, 2.4, 2.4, 2.99, 1.3, 0),
          ]),
          "paint",
        ),
        P(
          s.merge([
            ...corners,
            s.box(6.06, 0.14, 2.44, 0, 0.07, 0),
            ...[-0.85, -0.35, 0.35, 0.85].map((z) => s.box(0.06, 2.3, 0.05, 3.05, 1.3, z)),
          ]),
          "dark",
        ),
        P(s.box(0.12, 0.08, 0.3, 3.08, 2.42, 0), "slit"),
        P(s.decal(7.4, 3.6), "shadow"),
      ],
      size: [6.1, 2.5, 2.6],
      step: 8.5,
      terrain: "plain",
      sky: "plain",
      lights: [{ at: [3.12, 2.42, 0], colour: accent }],
    };
  } else if (unitName === "fab") {
    // A seed factory of cast basalt, roofed and winged in the panels it makes, its melt glowing. In
    // a desert it is built of the pale sand it melts.
    def = {
      parts: [
        P(s.box(12, 4.5, 9, 0, 2.25, 0), desert ? "white" : "basalt"),
        P(
          s.merge([
            s.box(12.4, 0.2, 9.4, 0, 4.6, 0),
            s.box(8, 0.1, 5, -10.5, 1.7, 0, 0.42),
            s.box(8, 0.1, 5, 10.5, 1.7, 0, 0.42),
          ]),
          "glass",
        ),
        P(
          s.merge([
            s.cyl(1.6, 2.1, 4.5, 3, 2.25, 6.3, 12),
            s.box(0.3, 1.4, 0.3, -10.5, 0.7, 0),
            s.box(0.3, 1.4, 0.3, 10.5, 0.7, 0),
          ]),
          "dark",
        ),
        P(s.cyl(0.25, 0.25, 9, -4.5, 4.5, -3.4, 8), "frame"),
        P(s.ball(0.9, 3, 3.1, 8.1, 10), "melt"),
        P(s.ball(0.45, -4.5, 9.2, -3.4, 8), "glow"),
        P(s.decal(30, 13), "shadow"),
      ],
      size: [29, 9, 9.5],
      step: 34,
      terrain: desert ? "desert" : "regolith",
      sky: desert ? "desert" : "regolith",
      lights: [
        { at: [-4.5, 9.2, -3.4], colour: accent },
        { at: [3, 3.1, 8.2], colour: "#ff7a2a" },
      ],
    };
  } else if (unitName === "cube") {
    const e = 0.94;
    const edges = [];
    for (const x of [-e, e]) for (const z of [-e, e]) edges.push(s.box(0.12, 2, 0.12, x, 1, z));
    for (const y of [0.06, 1.94]) {
      for (const z of [-e, e]) edges.push(s.box(2, 0.12, 0.12, 0, y, z));
      for (const x of [-e, e]) edges.push(s.box(0.12, 0.12, 2, x, y, 0));
    }
    def = {
      parts: [
        P(s.merge(edges), "frame"),
        P(s.box(1.82, 1.82, 1.82, 0, 1, 0), "dark"),
        P(
          s.merge([
            s.box(1.2, 0.1, 1.86, 0, 1.35, 0),
            s.box(1.86, 0.1, 1.2, 0, 1.35, 0),
            s.box(0.7, 0.04, 0.7, 0, 1.93, 0),
          ]),
          "slit",
        ),
        P(s.decal(2.8, 2.8), "shadow"),
      ],
      size: [2, 2, 2],
      step: 3,
      terrain: "floor",
      sky: "void",
      lights: [{ at: [0, 2.0, 0], colour: accent }],
    };
  } else if (unitName === "arm") {
    const upper = s.box(0.3, 1.8, 0.3, 0, 0.9, 0);
    upper.rotateX(0.55);
    upper.translate(0, 1.05, 0);
    const fore = s.box(0.24, 1.5, 0.24, 0, 0.75, 0);
    fore.rotateX(2.1);
    fore.translate(0, 1.05 + 1.8 * Math.cos(0.55), 1.8 * Math.sin(0.55));
    def = {
      parts: [
        P(s.cyl(0.7, 0.9, 0.5, 0, 0.25, 0, 16), "dark"),
        P(s.merge([s.cyl(0.42, 0.5, 0.55, 0, 0.78, 0, 12), upper, fore]), "armBody"),
        P(
          s.merge([
            s.ball(0.26, 0, 1.05, 0, 10),
            s.ball(0.22, 0, 1.05 + 1.8 * Math.cos(0.55), 1.8 * Math.sin(0.55), 10),
            s.ball(
              0.16,
              0,
              1.05 + 1.8 * Math.cos(0.55) - 1.5 * Math.cos(Math.PI - 2.1),
              1.8 * Math.sin(0.55) + 1.5 * Math.sin(Math.PI - 2.1),
              8,
            ),
          ]),
          "armJoint",
        ),
        P(s.decal(2.6, 2.6), "shadow"),
      ],
      size: [1.8, 2.6, 2.6],
      step: 4.6,
      terrain: "floor",
      sky: "void",
      lights: [{ at: [0, 1.05, 0], colour: accent }],
    };
  } else {
    def = {
      parts: [
        P(s.ball(0.7, 0, 0.72, 0, 36), "membrane"),
        P(s.ball(0.27, 0.1, 0.74, 0.06, 24), "nucleus"),
      ],
      size: [1.4, 1.4, 1.4],
      step: 1.5,
      terrain: "floor",
      sky: "medium",
      lights: [{ at: [0.1, 0.74, 0.06], colour: accent }],
    };
  }
  const looks = makeLooks(ctx, clock, how);
  const allLooks = { ...looks.looks, ...extra };
  const big = Math.max(...def.size);

  // --- The colony: sites on a hex lattice, nearest the seed first, in a ragged organic outline.
  // Each generation's copies go up in order outward, so the colony spreads as a disc with a lit
  // construction front, and each copy is supplied by its nearest finished neighbour.
  const sites: { x: number; z: number; r: number }[] = [];
  const L = Math.ceil(Math.sqrt(N) * 0.8) + 4;
  const ph = [rand(), rand(), rand(), rand()].map((x) => x * Math.PI * 2);
  const outline = (a: number) =>
    1 +
    0.16 * Math.sin(2 * a + (ph[0] as number)) +
    0.1 * Math.sin(3 * a + (ph[1] as number)) +
    0.07 * Math.sin(5 * a + (ph[2] as number));
  const loose = unitName === "cell" ? 0.18 : 0;
  for (let j = -L; j <= L; j++) {
    for (let i = -L; i <= L; i++) {
      const x = (i + (j & 1) * 0.5 + (rand() - 0.5) * loose) * def.step;
      const z = (j * 0.866 + (rand() - 0.5) * loose) * def.step;
      const r = Math.hypot(x, z);
      sites.push({ x, z, r: r / outline(Math.atan2(z, x)) + rand() * def.step * 0.7 });
    }
  }
  sites.sort((a, b) => a.r - b.r);
  const pos = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    const site = sites[k] as { x: number; z: number };
    pos[k * 3] = site.x;
    pos[k * 3 + 2] = site.z;
  }
  const genOf = (k: number) => (k === 0 ? 0 : Math.floor(Math.log2(k)) + 1);
  /** When each copy starts going up, on the clock in generations, and how long it takes. */
  const BUILD = 0.42;
  // Bench: the story follows the record's path, six phases, one beat each (0, 0.2, ..., 1). The
  // one-tonne loop casts its frames (bench) and the ten-tonne loop stands beside it (prototype).
  // On the way to the pilot beat the lab gives way to the Moon (FADE) as the seed lands and stands
  // up (LANDED), so the pilot beat shows the seed alone on the Moon. Ten doublings on, the first
  // plant is a thousand times the seed (PLANT), as its beat says; the last two beats turn the
  // finished plant under a rising camera.
  const FADE: [number, number] = [0.26, 0.38];
  const LANDED: [number, number] = [0.32, 0.4];
  const PLANT = 0.6;
  // The camera cannot keep up with ten doublings in one beat without leaping, so on the Moon it
  // frames the colony on a gentler clock of its own: the copies spread out past the frame's edges
  // and the pull-back goes on revealing them to the end.
  const benchCamera = (p: number) => {
    const t = clamp01((p - 0.32) / 0.68);
    return mix(-2 + BUILD + 0.08, G + 0.3, (1 - (1 - t) ** 1.2) * ramp(t, 0, 0.2));
  };
  const benchClock = (p: number) =>
    p < LANDED[1]
      ? mix(-2, -2 + BUILD + 0.08, ramp(p, LANDED[0], LANDED[1]))
      : p < PLANT
        ? mix(-2 + BUILD + 0.08, G, ramp(p, LANDED[1], PLANT))
        : mix(G, G + 0.3, ramp(p, PLANT, 1));
  const start = new Float32Array(N);
  start[0] = -2;
  for (let k = 1; k < N; k++) {
    const g = genOf(k);
    const half = 2 ** (g - 1);
    start[k] = g - 1 + 0.55 * ((k - half) / half);
  }
  // Under a key, a finished copy waits this long (in generations) for its key before it lights,
  // and only a lit copy can build.
  const WAIT = motif === "key" ? 0.22 : 0;
  // Each copy's supplier: the nearest copy already working when it starts.
  const supplier = new Int32Array(N);
  const cellSize = def.step * 1.5;
  const buckets = new Map<string, number[]>();
  const key = (x: number, z: number) => `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`;
  const built = (j: number) => (start[j] as number) + (j === 0 ? 1 : BUILD);
  const finish = (j: number) => built(j) + (j === 0 ? 0 : WAIT);
  buckets.set(key(0, 0), [0]);
  for (let k = 1; k < N; k++) {
    const x = pos[k * 3] as number;
    const z = pos[k * 3 + 2] as number;
    const cx = Math.floor(x / cellSize);
    const cz = Math.floor(z / cellSize);
    let best = -1;
    let bestD = Number.POSITIVE_INFINITY;
    for (let ring = 1; ring <= 4 && best < 0; ring++) {
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          for (const j of buckets.get(`${cx + dx},${cz + dz}`) ?? []) {
            if (finish(j) > (start[k] as number) + 0.02) continue;
            const d = Math.hypot((pos[j * 3] as number) - x, (pos[j * 3 + 2] as number) - z);
            if (d < bestD) {
              bestD = d;
              best = j;
            }
          }
        }
      }
    }
    supplier[k] = Math.max(0, best);
    const kk = key(x, z);
    const list = buckets.get(kk);
    if (list) list.push(k);
    else buckets.set(kk, [k]);
  }
  const matrices = new Float32Array(N * 16);
  const grow = new Float32Array(N * 2);
  const seed = new Float32Array(N);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const one = new T.Vector3(1, 1, 1);
  const upY = new T.Vector3(0, 1, 0);
  for (let k = 0; k < N; k++) {
    // Cells turn as they like; machines stand square to the lattice.
    const yaw = unitName === "cell" ? rand() * Math.PI * 2 : 0;
    q.setFromAxisAngle(upY, yaw);
    m.compose(v.set(pos[k * 3] as number, 0, pos[k * 3 + 2] as number), q, one);
    m.toArray(matrices, k * 16);
    grow[k * 2] = start[k] as number;
    grow[k * 2 + 1] = k === 0 ? 1 : BUILD;
    seed[k] = rand();
  }
  const frame = crowd(pos);
  const final = frame(N);
  /**
   * The story's clock in generations: the seed's first copy under way at 0, all built and lit at 1
   * (the last copy's lights are full a fifth of a generation after it is finished, or after its
   * key arrives).
   */
  const gens = (p: number) => (bench ? benchClock(p) : mix(0.18, G + 0.3 + WAIT * 1.3, p));

  // --- Sky and ground ----------------------------------------------------------------------------
  const preset = SKIES[def.sky] ?? (SKIES.void as (typeof SKIES)["void"]);
  const sky = makeGroundSky(ctx, preset);
  scene.add(sky.mesh);
  const light = lightFromSky(ctx, sky);
  const reach = final.radius * 2.2 + big * 2;
  const ground = makeTerrain(ctx, def.terrain, sky, reach);
  scene.add(ground.mesh);
  const azStart = 0.95;
  const azEnd = 1.95;
  const viewAz = azStart + Math.PI;
  const skyEarth =
    unitName === "fab" && !desert ? makeSkyEarth(ctx, sky, viewAz + 0.28, 0.1) : undefined;
  if (skyEarth) scene.add(skyEarth.group);

  // --- The bench (motif bench): the loop's first two phases, in a lab on Earth ------------------
  // A one-tonne loop on a bench: a furnace fed with lunar simulant from its hopper, a mould, and
  // two arms, one ladling melt from the furnace into the mould and one stacking each cast frame at
  // the bench's end, ten in turn. Then the ten-tonne loop rises beside it,
  // a gantry of cast frames over a bigger furnace and casting line, with the small chip fab it
  // builds. Over FADE the lab's floor, sky and light give way to the Moon's and the rigs fade out.
  // Everything is set from progress alone.
  const lab = (() => {
    if (!bench) return undefined;
    const voidSky = SKIES.void as typeof sky.preset;
    const labSky = makeGroundSky(ctx, voidSky);
    const floor = makeTerrain(ctx, "floor", labSky, 40, { fade: true });
    scene.add(floor.mesh);
    // The sky's colours and the light, lab and Moon, for the cross-fade.
    const skyMat = sky.mesh.material as THREE.ShaderMaterial;
    // Every one of these uniforms is set by makeGroundSky.
    const uni = (u: string) => skyMat.uniforms[u] as { value: unknown };
    const keys = [
      ["cZenith", "zenith"],
      ["cSunward", "sunward"],
      ["cAnti", "anti"],
      ["cBelt", "belt"],
      ["cGround", "ground"],
      ["cSun", "sun"],
    ] as const;
    const skyLab = keys.map(([, k]) => new T.Color(voidSky[k]));
    const skyMoon = keys.map(([u]) => (uni(u).value as THREE.Color).clone());
    const nums = [
      ["uGlow", voidSky.glow],
      ["uStars", voidSky.stars],
      ["uClouds", voidSky.clouds],
    ] as const;
    const numMoon = nums.map(([u]) => uni(u).value as number);
    const hor = new T.Color(voidSky.anti).lerp(new T.Color(voidSky.sunward), 0.35);
    const sunLab = new T.Color(voidSky.sun);
    const sunMoon = light.sun.color.clone();
    const sunI = [voidSky.light, light.sun.intensity];
    const fillLab = new T.Color(voidSky.zenith).lerp(hor, 0.6);
    const fillMoon = light.fill.color.clone();
    const fillGroundLab = new T.Color(voidSky.ground);
    const fillGroundMoon = light.fill.groundColor.clone();
    const fillI = [voidSky.fill * 0.6, light.fill.intensity];
    const fogLab = new T.Color(voidSky.anti).lerp(new T.Color(voidSky.sunward), 0.15);
    const fogMoon = light.fog.color.clone();

    const mat = (o: ConstructorParameters<typeof T.MeshStandardMaterial>[0]) =>
      new T.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2, ...o, transparent: true });
    const steel = mat({ color: "#9aa1ab", roughness: 0.4, metalness: 0.7 });
    const dark = mat({ color: "#2a2c31", metalness: 0.4 });
    const basalt = mat({ color: "#3b3836", roughness: 0.85, metalness: 0.1 });
    const simulant = mat({ color: "#8d8880", roughness: 0.95, metalness: 0 });
    const white = mat({ color: "#e6e8ec", roughness: 0.5, metalness: 0.1 });
    const melt = mat({ color: "#301008", emissive: "#ff6a1a", emissiveIntensity: 3 });
    const mould = mat({ color: "#2a1a14", emissive: "#ff6a1a", emissiveIntensity: 0 });
    const band = mat({ color: "#202020", emissive: accent, emissiveIntensity: 1.6 });
    const mats = [steel, dark, basalt, simulant, white, melt, mould, band];
    const geos: THREE.BufferGeometry[] = [];
    const group = new T.Group();
    scene.add(group);
    const add = (geo: THREE.BufferGeometry, m: InstanceType<typeof T.MeshStandardMaterial>) => {
      geos.push(geo);
      const mesh = new T.Mesh(geo, m);
      group.add(mesh);
      return mesh;
    };

    // The one-tonne loop on its bench.
    const legs: THREE.BufferGeometry[] = [];
    for (const x of [-0.95, 1.35])
      for (const z of [-0.42, 0.42]) legs.push(s.box(0.08, 0.86, 0.08, x, 0.43, z));
    add(s.merge([s.box(2.6, 0.08, 1, 0.2, 0.9, 0), ...legs]), steel);
    add(
      s.merge([
        s.box(0.7, 0.8, 0.7, -0.75, 1.34, 0),
        s.cyl(0.14, 0.18, 0.16, 1.15, 1.02, -0.3, 12),
        s.cyl(0.08, 0.1, 0.16, -0.25, 1.02, 0.38, 12),
      ]),
      dark,
    );
    add(
      s.merge([s.cyl(0.32, 0.12, 0.5, -0.75, 2.0, 0, 12), s.box(0.5, 0.4, 0.4, -1.7, 0.2, 0.45)]),
      simulant,
    );
    add(s.box(0.26, 0.16, 0.04, -0.75, 1.18, 0.37), melt);
    add(s.box(0.7, 0.05, 0.5, 0.3, 0.965, 0), mould);
    // Each arm turns about its post (local x is its reach) and reaches out to length.
    const armGeo = s.merge([s.box(1, 0.07, 0.07, 0.5, 0, 0), s.box(0.06, 0.18, 0.06, 1, -0.09, 0)]);
    geos.push(armGeo);
    const arm = (x: number, z: number) => {
      const a = new T.Mesh(armGeo, steel);
      a.position.set(x, 1.14, z);
      group.add(a);
      return a;
    };
    const stacker = arm(1.15, -0.3);
    const ladler = arm(-0.25, 0.38);
    const MOULD: [number, number, number] = [0.3, 0.99, 0];
    const STACK: [number, number] = [1.0, 0.25];
    const TAP: [number, number] = [-0.75, 0.45];
    const aim = (a: THREE.Mesh, x: number, z: number) => [
      Math.atan2(-(z - a.position.z), x - a.position.x),
      Math.hypot(x - a.position.x, z - a.position.z),
    ];
    const [toMould = 0, rMould = 1] = aim(stacker, MOULD[0], MOULD[2]);
    const [toStack = 0, rStack = 1] = aim(stacker, STACK[0], STACK[1]);
    const [ladleMould = 0, rLadleMould = 1] = aim(ladler, MOULD[0], MOULD[2]);
    const [ladleTap = 0, rLadleTap = 1] = aim(ladler, TAP[0], TAP[1]);
    // The frames it casts: ten on the stack, and the one in the mould or in the arm's grip.
    const FRAMES = 10;
    const frameGeo = s.merge([
      s.box(0.6, 0.04, 0.05, 0, 0.02, 0.2),
      s.box(0.6, 0.04, 0.05, 0, 0.02, -0.2),
      s.box(0.05, 0.04, 0.45, 0.275, 0.02, 0),
      s.box(0.05, 0.04, 0.45, -0.275, 0.02, 0),
    ]);
    geos.push(frameGeo);
    const frames = new T.InstancedMesh(frameGeo, basalt, FRAMES + 1);
    group.add(frames);

    // The ten-tonne loop beside it: each part rises from the floor over its own window.
    const posts: THREE.BufferGeometry[] = [];
    for (const x of [-9, -3])
      for (const z of [-3.5, -0.5]) posts.push(s.box(0.25, 3.2, 0.25, x, 1.6, z));
    const rising: [InstanceType<typeof T.Mesh>, number, number][] = [
      [
        add(
          s.merge([
            ...posts,
            s.box(6.25, 0.25, 0.25, -6, 3.1, -3.5),
            s.box(6.25, 0.25, 0.25, -6, 3.1, -0.5),
            s.box(0.25, 0.25, 3.25, -9, 3.1, -2),
            s.box(0.25, 0.25, 3.25, -3, 3.1, -2),
          ]),
          basalt,
        ),
        0.1,
        0.15,
      ],
      [add(s.box(1.6, 2.2, 1.6, -7.7, 1.1, -2), dark), 0.12, 0.17],
      [add(s.box(0.5, 0.3, 0.05, -7.7, 1.3, -1.18), melt), 0.12, 0.17],
      [add(s.box(3, 0.9, 1.2, -5, 0.45, -2), steel), 0.13, 0.18],
      [add(s.box(2.6, 2.4, 2.2, -6, 1.2, 1.4), white), 0.14, 0.19],
      [add(s.box(2.64, 0.22, 2.24, -6, 1.9, 1.4), band), 0.14, 0.19],
    ];
    const fm = new T.Matrix4();
    const fq = new T.Quaternion();
    const fv = new T.Vector3();
    const fs = new T.Vector3();
    return {
      /** The lab's camera: close on the bench, then back to take in the bigger loop. */
      view(p: number): { target: [number, number, number]; d: number } {
        const w = ramp(p, 0.06, 0.2);
        return {
          target: [mix(0.2, -3.2, w), mix(0.95, 1, w), mix(0, -0.6, w)],
          d: 5.2 * (18 / 5.2) ** ramp(p, 0, 0.22),
        };
      },
      /** How far the camera has gone over from the lab to the Moon. */
      blend(p: number) {
        return ramp(p, 0.22, 0.5);
      },
      update(time: number, p: number, camera: THREE.Camera) {
        const t = ramp(p, FADE[0], FADE[1]);
        keys.forEach(([u], i) => {
          (uni(u).value as THREE.Color)
            .copy(skyLab[i] as THREE.Color)
            .lerp(skyMoon[i] as THREE.Color, t);
        });
        nums.forEach(([u, v], i) => {
          uni(u).value = mix(v, numMoon[i] as number, t);
        });
        light.sun.color.copy(sunLab).lerp(sunMoon, t);
        light.sun.intensity = mix(sunI[0] as number, sunI[1] as number, t);
        light.fill.color.copy(fillLab).lerp(fillMoon, t);
        light.fill.groundColor.copy(fillGroundLab).lerp(fillGroundMoon, t);
        light.fill.intensity = mix(fillI[0] as number, fillI[1] as number, t);
        light.fog.color.copy(fogLab).lerp(fogMoon, t);
        floor.fade(1 - t);
        floor.update(time, camera);
        ground.mesh.visible = t > 0.001;
        if (skyEarth) skyEarth.group.visible = t > 0.5;
        for (const m of mats) m.opacity = 1 - t;
        group.visible = t < 0.999;
        // Casting, one frame a cycle: the ladling arm pours melt into the mould, which glows and
        // cools as the frame sets, and goes back to the furnace's tap for more; the stacking arm
        // lifts the frame onto the stack and comes back. Every motion ends where the next cycle's
        // begins, so the cycles run on without a jump.
        const cast = FRAMES * clamp01((p - 0.02) / 0.11);
        const n = Math.floor(cast);
        const f = cast - n;
        const pouring = n < FRAMES;
        mould.emissiveIntensity = pouring ? 2.6 * ramp(f, 0, 0.08) * (1 - ramp(f, 0.15, 0.6)) : 0;
        const ladle = pouring ? ramp(f, 0.2, 0.35) - ramp(f, 0.85, 1) : 0;
        ladler.rotation.y = mix(ladleMould, ladleTap, ladle);
        ladler.scale.x = mix(rLadleMould, rLadleTap, ladle);
        const swing = pouring ? ramp(f, 0.6, 0.8) - ramp(f, 0.92, 1) : 0;
        const turn = mix(toMould, toStack, swing);
        const reach = mix(rMould, rStack, swing);
        stacker.rotation.y = turn;
        stacker.scale.x = reach;
        const placed = (i: number) => cast - i >= 0.8;
        for (let i = 0; i < FRAMES; i++) {
          const k = placed(i) ? 1 : 1e-3;
          fs.set(k, k, k);
          fm.compose(fv.set(STACK[0], 0.94 + 0.045 * i, STACK[1]), fq, fs);
          frames.setMatrixAt(i, fm);
        }
        // The frame being made: it sets in the mould, then rides the stacking arm's grip on an arc
        // to the top of the stack, where the stack's own frame takes its place.
        const held = pouring && f >= 0.04 && !placed(n);
        const k = held ? ramp(f, 0.04, 0.12) : 1e-3;
        const ride = ramp(f, 0.6, 0.8);
        fs.set(Math.max(1e-3, k), Math.max(1e-3, k), Math.max(1e-3, k));
        fv.set(
          stacker.position.x + reach * Math.cos(turn),
          mix(MOULD[1] - 0.025, 0.94 + 0.045 * n, ride) + 0.15 * Math.sin(Math.PI * ride),
          stacker.position.z - reach * Math.sin(turn),
        );
        frames.setMatrixAt(FRAMES, fm.compose(fv, fq, fs));
        frames.instanceMatrix.needsUpdate = true;
        for (const [mesh, a, b] of rising) mesh.scale.y = Math.max(1e-3, ramp(p, a, b));
      },
      dispose() {
        labSky.dispose();
        floor.dispose();
        for (const g of geos) g.dispose();
        for (const m of mats) m.dispose();
      },
    };
  })();

  // --- The copies, their lights and their family tree --------------------------------------------
  // Each copy's power: what its licence lets its lights show (1 when there is no licence).
  const power = new Float32Array(N).fill(1);
  // The first container is drawn on its own, so its sides can open; the crowd leaves it out.
  const crowdMatrices = matrices.slice();
  if (container) new T.Matrix4().makeScale(0, 0, 0).toArray(crowdMatrices, 0);
  const copies = makeCrowd(
    ctx,
    def.parts,
    allLooks,
    crowdMatrices,
    grow,
    seed,
    undefined,
    how.power ? power : undefined,
  );
  scene.add(copies.group);

  // The first container opening: its long sides swing down on their feet into decks, and the
  // workshop inside lights up: a bench with a lathe, shelves of kit, a generator, a lamp overhead.
  const opening = (() => {
    if (!container) return undefined;
    const group = new T.Group();
    group.position.set(pos[0] as number, 0, pos[2] as number);
    const paint = new T.MeshStandardMaterial({
      color: paintColour,
      roughness: 0.55,
      metalness: 0.35,
    });
    const dark = new T.MeshStandardMaterial({ color: "#24272e", roughness: 0.6, metalness: 0.4 });
    const steel = new T.MeshStandardMaterial({ color: "#9aa1ab", roughness: 0.4, metalness: 0.7 });
    const kit = new T.MeshStandardMaterial({
      color: "#202020",
      emissive: accent,
      emissiveIntensity: 0,
    });
    const lamp = new T.MeshStandardMaterial({
      color: "#303030",
      emissive: "#ffe2b0",
      emissiveIntensity: 0,
    });
    const shell = s.merge([
      s.box(6.06, 0.12, 2.44, 0, 2.53, 0),
      s.box(0.08, 2.4, 2.4, -2.99, 1.3, 0),
      s.box(0.08, 2.4, 2.4, 2.99, 1.3, 0),
    ]);
    const base = s.merge([
      s.box(6.06, 0.14, 2.44, 0, 0.07, 0),
      ...[-2.97, 2.97].flatMap((x) => [-1.16, 1.16].map((z) => s.box(0.16, 2.59, 0.16, x, 1.3, z))),
    ]);
    const bench = s.merge([
      s.box(2.4, 0.08, 0.7, -1.2, 0.95, -0.75),
      s.box(0.08, 0.8, 0.6, -2.3, 0.55, -0.75),
      s.box(0.08, 0.8, 0.6, -0.1, 0.55, -0.75),
      s.box(1, 0.9, 0.8, 1.3, 0.59, 0.65),
    ]);
    const lathe = s.merge([
      s.cyl(0.12, 0.12, 0.9, -1.4, 1.15, -0.75, 10, false, Math.PI / 2),
      s.box(0.3, 0.35, 0.3, -1.95, 1.17, -0.75),
      s.box(0.4, 1.9, 1.8, 2.6, 1.1, 0),
    ]);
    const boxes: THREE.BufferGeometry[] = [];
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 3; k++)
        boxes.push(s.box(0.3, 0.32, 0.45, 2.55, 0.45 + row * 0.6, -0.6 + k * 0.6));
    const kitGeo = s.merge(boxes);
    const lampGeo = s.box(4, 0.05, 0.14, 0, 2.44, 0);
    const geos = [shell, base, bench, lathe, kitGeo, lampGeo];
    group.add(
      new T.Mesh(shell, paint),
      new T.Mesh(base, dark),
      new T.Mesh(bench, steel),
      new T.Mesh(lathe, dark),
      new T.Mesh(kitGeo, kit),
      new T.Mesh(lampGeo, lamp),
    );
    const sides: InstanceType<typeof T.Group>[] = [];
    for (const side of [1, -1]) {
      const hinge = new T.Group();
      hinge.position.set(0, 0.14, side * 1.2);
      const wall = sideWall();
      geos.push(wall);
      hinge.add(new T.Mesh(wall, paint));
      group.add(hinge);
      sides.push(hinge);
    }
    scene.add(group);
    return {
      update(p: number) {
        // Open over the story's first beat, the lights inside coming on as it does.
        const open = ramp(p, 0.02, 0.14);
        for (const [k, hinge] of sides.entries()) hinge.rotation.x = (k ? -1 : 1) * open * 1.53;
        kit.emissiveIntensity = 1.4 * ramp(p, 0.06, 0.16);
        lamp.emissiveIntensity = 2.5 * ramp(p, 0.05, 0.12);
      },
      dispose() {
        for (const g of geos) g.dispose();
        for (const mat of [paint, dark, steel, kit, lamp]) mat.dispose();
      },
    };
  })();
  const nl = def.lights.length;
  const lp = new Float32Array(N * nl * 3);
  const lg = new Float32Array(N * nl * 2);
  const lc = new Float32Array(N * nl * 3);
  const col = new T.Color();
  for (let k = 0; k < N; k++) {
    m.fromArray(matrices, k * 16);
    def.lights.forEach((l, j) => {
      const i = k * nl + j;
      v.set(...l.at).applyMatrix4(m);
      lp.set([v.x, v.y, v.z], i * 3);
      lg.set([grow[k * 2] as number, grow[k * 2 + 1] as number], i * 2);
      col.set(l.colour).multiplyScalar(1.2);
      lc.set([col.r, col.g, col.b], i * 3);
    });
  }
  const lcBase = lc.slice();
  const glows = makeGlows(ctx, clock, {
    position: lp,
    grow: lg,
    colour: lc,
    size: big * 0.14,
    min: 1.8,
    max: 22,
    twinkle: 0.3,
    // A cell's glow sits inside its own membrane: softer, or the close view blows out.
    gain: unitName === "cell" ? 0.8 : 1.8,
  });
  scene.add(glows.points);

  const tree = {
    from: new Float32Array((N - 1) * 3),
    to: new Float32Array((N - 1) * 3),
    link: new Float32Array((N - 1) * 3),
    born: new Float32Array((N - 1) * 2),
  };
  for (let k = 1; k < N; k++) {
    const pk = supplier[k] as number;
    tree.from.set([pos[pk * 3] as number, 0.08, pos[pk * 3 + 2] as number], (k - 1) * 3);
    tree.to.set([pos[k * 3] as number, 0.08, pos[k * 3 + 2] as number], (k - 1) * 3);
    tree.link.set([def.step * 0.12, rand(), 0.7], (k - 1) * 3);
    tree.born.set([start[k] as number, BUILD * 0.6], (k - 1) * 2);
  }
  const accentCol = new T.Color(accent);
  const lineage = makeLinks(
    ctx,
    { ...tree, segments: new Uint8Array(N - 1).fill(6) },
    {
      line: accentCol.clone().multiplyScalar(0.55),
      pulse: accentCol.clone().multiplyScalar(1.3),
      pulses: 0.8,
      speed: 0.3,
      gain: 0.85,
    },
  );
  scene.add(lineage.lines);

  // --- Parts in flight: made in place (accent) from the parent, imported (blue) from outside ------
  const srcDir =
    unitName === "fab"
      ? new T.Vector3(
          Math.cos(0.1) * Math.cos(viewAz + 0.28),
          Math.sin(0.1),
          Math.cos(0.1) * Math.sin(viewAz + 0.28),
        )
      : new T.Vector3(Math.cos(viewAz + 0.7), 0.45, Math.sin(viewAz + 0.7)).normalize();
  const srcDist = final.radius * 3 + big * 12;
  const src = new T.Vector3(final.centre[0], 0, final.centre[2]).addScaledVector(srcDir, srcDist);
  const budget = Math.round(1600 * ctx.detail) + 200;
  const importSize = big * 0.11;
  const flows = {
    from: [] as number[],
    to: [] as number[],
    flow: [] as number[],
    window: [] as number[],
    colour: [] as number[],
  };
  const local = new T.Color(accent).multiplyScalar(1.5);
  const imported = new T.Color("#7fc0ff").multiplyScalar(1.8);
  const h = def.size[2];
  for (let k = 1; k < N; k++) {
    const g = genOf(k);
    const pk = supplier[k] as number;
    const per = Math.max(2, Math.min(48, Math.round(budget / 2 ** (g - 1))));
    const cx = pos[k * 3] as number;
    const cz = pos[k * 3 + 2] as number;
    const px = pos[pk * 3] as number;
    const pz = pos[pk * 3 + 2] as number;
    const dist = Math.hypot(cx - px, cz - pz);
    for (let j = 0; j < per; j++) {
      const out = rand() < 1 - closure;
      const jx = (rand() - 0.5) * def.size[0] * 0.5;
      const jz = (rand() - 0.5) * def.size[1] * 0.5;
      if (out) {
        flows.from.push(
          src.x + (rand() - 0.5) * big * 2,
          src.y + (rand() - 0.5) * big,
          src.z + (rand() - 0.5) * big * 2,
        );
        flows.flow.push(srcDist * 0.12, rand(), 0.6 + rand() * 0.6, importSize);
        flows.colour.push(imported.r, imported.g, imported.b);
      } else {
        flows.from.push(px + jx, h * 0.6, pz + jz);
        flows.flow.push(dist * 0.3 + h, rand(), 0.7 + rand() * 0.8, big * 0.05);
        flows.colour.push(local.r, local.g, local.b);
      }
      flows.to.push(cx + jx * 0.6, h * 0.35, cz + jz * 0.6);
      flows.window.push((start[k] as number) - 0.03, (start[k] as number) + BUILD * 0.9);
    }
  }
  const parts = makeFlow(
    ctx,
    {
      from: new Float32Array(flows.from),
      to: new Float32Array(flows.to),
      flow: new Float32Array(flows.flow),
      window: new Float32Array(flows.window),
      colour: new Float32Array(flows.colour),
    },
    { rate: unitName === "cell" ? 0.25 : 0.35, min: 1.4, max: 14 },
  );
  scene.add(parts.points);

  // Keys: each flies in from the register, the way the imports come, over exactly the time its
  // copy waits, so the copy lights as its key lands. Their flight runs on the story's clock, not
  // the scene's, so scrubbing moves them.
  let keys: ReturnType<typeof makeFlow> | undefined;
  if (motif === "key") {
    const kf = {
      from: [] as number[],
      to: [] as number[],
      flow: [] as number[],
      win: [] as number[],
    };
    for (let k = 1; k < N; k++) {
      const b = built(k);
      kf.from.push(
        src.x + (rand() - 0.5) * big * 2,
        src.y + (rand() - 0.5) * big,
        src.z + (rand() - 0.5) * big * 2,
      );
      kf.to.push(pos[k * 3] as number, h * 1.05, pos[k * 3 + 2] as number);
      // s = phase + clock / WAIT: 0 as the copy is finished, 1 as its wait ends.
      kf.flow.push(srcDist * 0.1, (((-b / WAIT) % 1) + 1) % 1, 1 / WAIT, big * 0.09);
      kf.win.push(b - 0.01, b + WAIT + 0.01);
    }
    const gold = new T.Color("#ffe6a0").multiplyScalar(2);
    const kc = new Float32Array(N - 1 > 0 ? (N - 1) * 3 : 0);
    for (let k = 0; k < N - 1; k++) kc.set([gold.r, gold.g, gold.b], k * 3);
    keys = makeFlow(
      ctx,
      {
        from: new Float32Array(kf.from),
        to: new Float32Array(kf.to),
        flow: new Float32Array(kf.flow),
        window: new Float32Array(kf.win),
        colour: kc,
      },
      { rate: 1, min: 2, max: 16, fade: 0.02 },
    );
    scene.add(keys.points);
  }

  // The coupon: once a copy is lit, a thin stream of gold leaves it for home, where the imports
  // come from, so the stream to the bond's holders thickens with every doubling.
  let coupon: ReturnType<typeof makeFlow> | undefined;
  if (motif === "coupon") {
    const cf = {
      from: [] as number[],
      to: [] as number[],
      flow: [] as number[],
      win: [] as number[],
    };
    const beads = Math.round(1400 * ctx.detail) + 200;
    const per = Math.max(1, Math.round(beads / N));
    const every = Math.max(1, Math.ceil(N / beads));
    const home = src.clone().addScaledVector(srcDir, -srcDist * 0.1);
    for (let k = 0; k < N; k += every) {
      for (let j = 0; j < per; j++) {
        cf.from.push(pos[k * 3] as number, h * 1.1, pos[k * 3 + 2] as number);
        cf.to.push(
          home.x + (rand() - 0.5) * big * 3,
          home.y + (rand() - 0.5) * big,
          home.z + (rand() - 0.5) * big * 3,
        );
        cf.flow.push(srcDist * 0.15, rand(), 0.7 + rand() * 0.6, big * 0.05);
        cf.win.push(k ? (start[k] as number) + BUILD : -2, 1e3);
      }
    }
    const nb = cf.win.length / 2;
    const gold = new T.Color("#f3c463").multiplyScalar(1.6);
    const cc = new Float32Array(nb * 3);
    for (let k = 0; k < nb; k++) cc.set([gold.r, gold.g, gold.b], k * 3);
    coupon = makeFlow(
      ctx,
      {
        from: new Float32Array(cf.from),
        to: new Float32Array(cf.to),
        flow: new Float32Array(cf.flow),
        window: new Float32Array(cf.win),
        colour: cc,
      },
      { rate: 0.07, min: 1.2, max: 10, fade: 0.25 },
    );
    scene.add(coupon.points);
  }

  // A term: each branch of the tree (the copies descended from one of the first eight) holds one
  // licence. Licences run out in turn; a lapsed branch dims until it is renewed, then flares.
  const B = Math.min(8, N);
  const branch = new Uint8Array(N);
  for (let k = 0; k < N; k++) branch[k] = k < B ? k : (branch[supplier[k] as number] as number);
  // A licence runs about two generations of the story, so which branches are lapsed is a matter of
  // where the story is, not of the clock: scrubbed or paused, the tree shows the same licences.
  // Slow enough that each lapse and renewal spans more than a step of a scrubbed story.
  const TERMS = Math.min(0.5, 3 / G);

  // Cells live in a culture: motes of nutrient drift through it.
  const motes =
    unitName === "cell"
      ? (() => {
          const nm = Math.round(2500 * ctx.detail);
          const mp = new Float32Array(nm * 3);
          const R = final.radius * 2.5 + 6;
          for (let i = 0; i < nm; i++)
            mp.set([(rand() - 0.5) * 2 * R, rand() * R * 0.35, (rand() - 0.5) * 2 * R], i * 3);
          return makeGlows(ctx, clock, {
            position: mp,
            grow: new Float32Array(nm * 2).fill(-1).map((x, i) => (i % 2 ? 0.5 : x)),
            colour: new T.Color("#5fd8c8").multiplyScalar(0.5),
            size: 0.15,
            min: 1,
            max: 6,
            twinkle: 0.6,
          });
        })()
      : undefined;
  if (motes) scene.add(motes.points);

  // --- The camera: on the seed and its first copy, pulling back as the colony doubles -----------
  // How far k copies spread if they filled a disc of lattice sites (root mean square). The order of
  // sites is jittered, so the colony's own spread jumps as each early copy joins; the camera widens
  // by this smooth measure while the colony is small and by its real outline once it is large.
  const disc = (k: number) => def.step * 0.371 * Math.sqrt(k);
  const pose = (p: number): View => {
    // The seed and the copies under way: smooth in progress, so the pull-back never kinks.
    const k = Math.min(N, 1 + 2 ** (bench ? benchCamera(p) : gens(p)));
    const c = frame(k);
    const spread = mix(disc(k), c.radius, ramp(Math.log2(k), 3, 6));
    const R = Math.max(def.step * 0.6, spread * 1.4 + big * 0.35);
    const d = Math.max(big * 2.2, R * 2.3);
    const el = mix(unitName === "fab" ? 0.17 : 0.3, 0.78, ramp(p, 0, 1) ** 0.7);
    const az = mix(azStart, azEnd, ramp(p, 0, 1));
    let target: [number, number, number] = [
      c.centre[0],
      h * 0.4 * (1 - ramp(p, 0, 0.4)),
      c.centre[2],
    ];
    let dist = d;
    if (lab) {
      // From the lab's framing to the Moon's, in distance by ratio so the pull-back is even.
      const b = lab.blend(p);
      const l = lab.view(p);
      target = [0, 1, 2].map((j) => mix(l.target[j] as number, target[j] as number, b)) as [
        number,
        number,
        number,
      ];
      dist = Math.exp(mix(Math.log(l.d), Math.log(d), b));
    }
    const view = orbitView([target[0], 0, target[2]], dist, az, el, 0.2, 5);
    view.target = target;
    return view;
  };

  const beats = storyBeats(ctx).map((b) => {
    const gc = gens(b.at);
    // In the lab, before the seed stands on the Moon, there is nothing there to count.
    if (gc < -2 + BUILD) return { ...b, meter: b.meter ?? b.title };
    const done = 2 ** Math.min(G, Math.floor(Math.max(0, gc)));
    const gen = Math.min(G, Math.floor(Math.max(0, gc)) + 1);
    return {
      ...b,
      meter: `${b.meter ?? b.title} · gen ${gen} · ${grouped(done)} ${done === 1 ? "unit" : "units"}`,
    };
  });

  const size = new T.Vector2();
  return {
    view: pose(0),
    beats,
    pose,
    update(time, _dt, p) {
      renderer.getSize(size);
      const px = size.y * renderer.getPixelRatio();
      const gc = gens(p);
      if (motif === "key" || motif === "term") {
        for (let k = 0; k < N; k++) {
          let w: number;
          if (motif === "key") {
            const at = built(k) + WAIT;
            const on = ramp(gc, at, at + 0.1);
            w = on + 0.8 * on * (1 - ramp(gc, at + 0.1, at + 0.4));
          } else {
            const u = (((gc * TERMS + ((branch[k] as number) + 0.5) / B) % 1) + 1) % 1;
            // Lit, fading a little as the term runs; lapsed and dim; renewed, with a flare that
            // settles. The flare peaks as one term ends and the next begins, so the cycle is
            // continuous across the wrap.
            const lit = 1 - (0.15 * Math.min(u, 0.62)) / 0.62;
            const held = mix(lit, 0.18, ramp(u, 0.62, 0.72));
            w = mix(held, 1.9, ramp(u, 0.9, 1)) + 0.9 * (1 - ramp(u, 0, 0.12));
          }
          power[k] = w;
          for (let j = 0; j < nl; j++) {
            const i = (k * nl + j) * 3;
            lc[i] = (lcBase[i] as number) * w;
            lc[i + 1] = (lcBase[i + 1] as number) * w;
            lc[i + 2] = (lcBase[i + 2] as number) * w;
          }
        }
        if (copies.power) copies.power.needsUpdate = true;
        const lcAttr = glows.points.geometry.getAttribute("aColour");
        lcAttr.needsUpdate = true;
      }
      if (keys) {
        keys.uniforms.uClock.value = gc;
        keys.update(gc, px);
      }
      if (coupon) {
        coupon.uniforms.uClock.value = gc;
        coupon.update(time, px);
      }
      clock.uBuilt.value = gc;
      clock.uTime.value = time;
      opening?.update(p);
      lineage.uniforms.uClock.value = gc;
      parts.uniforms.uClock.value = gc;
      sky.update(camera, time);
      light.update(viewDistance(camera));
      ground.update(time, camera);
      // After the light, so the lab's floor reads this frame's fog.
      lab?.update(time, p, camera);
      skyEarth?.update(time, camera);
      glows.update(px);
      motes?.update(px);
      lineage.update(time);
      parts.update(time, px);
    },
    dispose() {
      sky.dispose();
      light.dispose();
      ground.dispose();
      skyEarth?.dispose();
      copies.dispose();
      for (const part of def.parts) part.geo.dispose();
      looks.dispose();
      for (const mat of Object.values(extra)) mat.dispose();
      glows.dispose();
      motes?.dispose();
      lineage.dispose();
      parts.dispose();
      keys?.dispose();
      coupon?.dispose();
      opening?.dispose();
      lab?.dispose();
    },
  };
};

export default replicator;
