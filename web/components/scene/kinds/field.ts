/**
 * A field of one unit repeated: panels in a desert, tanks on a plain, condensers on a glacier,
 * towers in a city. The story starts close on the first unit with the second rising beside it,
 * then rows spread across the ground, block by block, the camera rising as they go until the whole
 * field shows to the horizon. Each copy glows in the record's colour while it goes up, parts arc
 * in to it from the road, and its lights come on once it is finished.
 *
 * Params: unit (what is repeated), count (how many at the end, up to 20,000), terrain, and four
 * that change the setting, each off unless set:
 *   sky: "grey"          the Sun dimmed for years: a low grey deck, flat dim light, failed crops
 *   sky: "night"         the field at night, lit only by its own lights
 *   replaces: "pasture"  on a plain, grazed pasture and its herds recede as the field spreads,
 *                        meadow growing back on the land behind them
 *   pour: true           each finished copy sends its product down a header along its row, on
 *                        to the road and back along the trunks toward the centre
 *   beside: "turbine"    a wind farm grows behind the field, its power running in along the
 *                        ground; tanks fill when gusts give the grid power to spare
 *   beside: "panel"      a solar field grows behind it; tanks fill by day and empty by night
 *   rock: true           crushed basalt: a dark strip under each panel's drip edge, or spread
 *                        over the plain's fields around other units, as the field spreads
 *   crews: true          a crew at each copy going up, a worker in high-visibility orange with
 *                        two apprentices in the record's colour
 *   replaces: "furnace"  blast furnaces and their smoke stand where the field will go, going cold
 *                        and coming down ahead of it; a fab is an electric smelter with a hydrogen
 *                        reduction tower at its end
 *   retrofit: true       every copy stands from the start, venting; the story fits each with
 *                        capture, its lights coming on and its plume clearing
 *   beside: "pans"       a desalination plant and a chain of evaporation pans behind the field,
 *                        the brine thickening pan to pan, each pan its mineral's colour
 *   lights: "batch"      each copy lit only while it runs a batch
 *   lights: "trays"      towers' grow lights come on tray by tray as each tray goes in
 *   lights: "piped"      sunlight piped down glowing light guides from a roof collector into
 *                        every tray of a tower; a city is shown by day, since it runs on the Sun
 *   pace: "doublings"    the field grows in doublings, each a quick burst and then a pause
 * Units are metres; the field sits on y = 0, panels facing +z, toward the low Sun.
 */

import type * as THREE from "three";
import { glowTexture } from "../lib/bodies.ts";
import { rng } from "../lib/particles.ts";
import { type Flow, makeFlow, makeGlows, makeLinks } from "../lib/systems/glow.ts";
import {
  type Crowd,
  canvasTexture,
  growMaterial,
  makeClock,
  makeCrowd,
} from "../lib/systems/grow.ts";
import {
  crowd,
  logMix,
  mix,
  orbitView,
  ramp,
  storyBeats,
  viewDistance,
} from "../lib/systems/kit.ts";
import { GREY_SKY, lightFromSky, makeGroundSky, makeSkyEarth, SKIES } from "../lib/systems/sky.ts";
import { makeTerrain, type TerrainName } from "../lib/systems/terrain.ts";
import { fieldUnit, makeLooks, shapes, type Unit, type UnitName } from "../lib/systems/units.ts";
import type { Kind, KindContext, View } from "../types.ts";

const UNITS: UnitName[] = [
  "panel",
  "mirror",
  "turbine",
  "greenhouse",
  "tank",
  "fab",
  "rack",
  "house",
  "tower",
  "well",
  "farm",
  "kelp",
];
const TERRAINS: TerrainName[] = ["desert", "sea", "plain", "ice", "regolith", "city"];

/** Each copy's place, and for rows its block (i, j) and row, which its cable follows. */
type Spot = {
  x: number;
  z: number;
  yaw: number;
  key: number;
  i?: number;
  j?: number;
  row?: number;
};

/**
 * Places for n copies of a unit in blocks along roads, block (0, 0) on the origin: blocks nearest
 * the centre first (jittered, so the field's edge is ragged), copies within a block from its middle
 * out. Not yet in build order: sort by key.
 */
function rowSpots(unit: Unit, n: number): Spot[] {
  const spots: Spot[] = [];
  const [bx, bz] = unit.block;
  const [sx, sz] = unit.spacing;
  const per = bx * bz;
  const W = bx * sx + unit.road;
  const D = bz * sz + unit.road;
  const blocks = Math.ceil(n / per);
  const side = Math.ceil(Math.sqrt(blocks)) + 3;
  const cand: { i: number; j: number; key: number }[] = [];
  for (let i = -side; i <= side; i++) {
    for (let j = -side; j <= side; j++) {
      const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      cand.push({ i, j, key: Math.hypot(i * W, j * D * 1.25) * (1 + 0.3 * (h - Math.floor(h))) });
    }
  }
  cand.sort((a, b) => a.key - b.key);
  const midC = (bx - 1) / 2;
  const midR = (bz - 1) / 2;
  const within: { c: number; r: number; k: number }[] = [];
  for (let r = 0; r < bz; r++)
    for (let c = 0; c < bx; c++)
      within.push({ c, r, k: Math.abs(r - midR) * bx * 2 + Math.abs(c - midC) });
  within.sort((a, b) => a.k - b.k);
  for (let b = 0; b < blocks; b++) {
    const blk = cand[b] as { i: number; j: number };
    for (let w = 0; w < per; w++) {
      const cell = within[w] as { c: number; r: number };
      spots.push({
        x: blk.i * W + (cell.c - midC) * sx,
        z: blk.j * D + (cell.r - midR) * sz,
        yaw: 0,
        // Neighbouring blocks go up together, as crews would build them.
        key: b + 2.5 * (w / per),
        i: blk.i,
        j: blk.j,
        row: b * bz + cell.r,
      });
    }
  }
  return spots;
}

/**
 * The wind over a farm beside the field, 0 to 1, in slow gusts and lulls about a minute apart, and
 * how far its rotors have turned by time t: the integral of a turning rate that follows the wind,
 * so the blades speed up in a gust without jumping.
 */
const wind = (t: number) => 0.6 + 0.24 * Math.sin(0.105 * t) + 0.14 * Math.sin(0.29 * t + 1.3);
const rotorTurn = (t: number) =>
  0.9 * t +
  0.75 *
    ((0.24 * (1 - Math.cos(0.105 * t))) / 0.105 +
      (0.14 * (Math.cos(1.3) - Math.cos(0.29 * t + 1.3))) / 0.29);

/** A source of smoke or gas, and when (on the field's build clock) it stops, dying away over fade. */
interface PuffSource {
  x: number;
  y: number;
  z: number;
  until: number;
  fade: number;
}

interface Puffs {
  mesh: THREE.InstancedMesh;
  update(time: number, clock: number): void;
  dispose(): void;
}

/**
 * Puffs rising from each source and drifting downwind, growing as they go and thinning away at the
 * top: lit, translucent balls placed each frame, a few for each source. A source dies away as the
 * build clock passes its time, its puffs shrinking to nothing.
 */
function makePuffs(
  ctx: KindContext,
  src: PuffSource[],
  o: {
    per: number;
    colour: string;
    opacity: number;
    rise: number;
    drift: number;
    size: number;
    life: number;
    wind: THREE.Vector3;
  },
): Puffs {
  const T = ctx.three;
  const count = src.length * o.per;
  const geo = new T.IcosahedronGeometry(1, 1);
  const mat = new T.MeshStandardMaterial({
    color: o.colour,
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: o.opacity,
    depthWrite: false,
  });
  const mesh = new T.InstancedMesh(geo, mat, Math.max(1, count));
  mesh.count = count;
  mesh.frustumCulled = false;
  const r = rng(91);
  const phase = Float32Array.from({ length: count }, () => r());
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const at = new T.Vector3();
  const sc = new T.Vector3();
  let lastTime = Number.NaN;
  let lastClock = Number.NaN;
  return {
    mesh,
    update(time, clock) {
      if (time === lastTime && clock === lastClock) return;
      lastTime = time;
      lastClock = clock;
      for (let i = 0; i < src.length; i++) {
        const sr = src[i] as PuffSource;
        const alive = 1 - ramp(clock, sr.until - sr.fade, sr.until);
        for (let j = 0; j < o.per; j++) {
          const k = i * o.per + j;
          const age = (((time / o.life + (phase[k] as number) + j / o.per) % 1) + 1) % 1;
          const env = ramp(age, 0, 0.15) * (1 - ramp(age, 0.65, 1));
          const size = o.size * (0.4 + 1.4 * age) * env * alive;
          at.set(
            sr.x + o.wind.x * o.drift * age,
            sr.y + o.rise * age,
            sr.z + o.wind.z * o.drift * age,
          );
          sc.setScalar(Math.max(size, 1e-4));
          m.compose(at, q, sc);
          mesh.setMatrixAt(k, m);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}

const field: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera, renderer } = ctx;
  const unitName = UNITS.includes(ctx.params.unit as UnitName)
    ? (ctx.params.unit as UnitName)
    : "panel";
  const terrainName = TERRAINS.includes(ctx.params.terrain as TerrainName)
    ? (ctx.params.terrain as TerrainName)
    : "desert";
  const count = Math.max(1, Math.min(20000, Math.round(Number(ctx.params.count ?? 2000)) || 2000));
  // A software renderer draws fewer copies; the field keeps its shape.
  const n = Math.max(1, Math.min(count, Math.round(20000 * ctx.detail)));
  const unit = fieldUnit(ctx, unitName, ctx.colour);
  const big = Math.max(...unit.size);
  const wet = terrainName === "sea";
  const grey = ctx.params.sky === "grey";
  const night = ctx.params.sky === "night";
  const pasture = ctx.params.replaces === "pasture" && terrainName === "plain";
  const pour = ctx.params.pour === true && unit.layout === "rows";
  const beside = ctx.params.beside === "turbine" && unitName !== "turbine";
  const solar = ctx.params.beside === "panel" && unitName !== "panel";
  const gauge = (beside || solar) && unitName === "tank";
  const rock = ctx.params.rock === true;
  // Rock on a panel field lies in strips where each row sheds its rain; around other units it is
  // spread over the plain's fields.
  const rockStrips = rock && unitName === "panel" && !wet;
  const rockFields = rock && !rockStrips && terrainName === "plain";
  const crews = ctx.params.crews === true;
  const furnace = ctx.params.replaces === "furnace" && terrainName !== "sea";
  const retrofit = ctx.params.retrofit === true;
  const pans = ctx.params.beside === "pans" && !wet;
  const batch = ctx.params.lights === "batch";
  const trays = ctx.params.lights === "trays" && unitName === "tower";
  const piped = ctx.params.lights === "piped" && unitName === "tower";
  const doublings = ctx.params.pace === "doublings";
  const s = shapes(T);
  if (furnace && unitName === "fab") {
    // Hydrogen in place of coke: at the end of each smelter hall, a shaft tower in its steel frame,
    // where hydrogen strips the oxygen from iron ore pellets, and a conveyor carrying the iron into
    // the hall to be melted. The print rises through the hall first and then up the tower.
    const TX = 36;
    const legs = [-4.5, 4.5].flatMap((dx) =>
      [-4.5, 4.5].map((dz) => s.box(0.5, 48, 0.5, TX + dx, 24, dz)),
    );
    const decks = [12, 24, 36].map((y) => s.box(10, 0.3, 10, TX, y, 0));
    unit.parts.push(
      {
        geo: s.merge([s.cyl(3, 3.4, 40, TX, 20, 0, 16), s.cyl(1, 3, 5, TX, 42.5, 0, 16)]),
        look: "white",
      },
      { geo: s.merge([...legs, ...decks, s.box(6, 0.8, 0.8, 30.5, 8, 0)]), look: "frame" },
    );
    unit.size[2] = 48;
  }
  const azStart = Math.PI / 2 - 0.55;
  const azEnd = Math.PI / 2 + 0.35;

  // --- Where each copy stands, in the order they are built ---------------------------------------
  const rand = rng(7 + n);
  const spots: Spot[] = [];
  if (unit.layout === "rings") {
    // Rings around a centre: heliostats around their tower, houses around the kit that powers them.
    const r0 = unitName === "mirror" ? Math.max(40, Math.sqrt(n) * 1.2) : 26;
    let ring = 0;
    while (spots.length < n) {
      const r = r0 + ring * unit.spacing[1];
      const around = Math.max(6, Math.floor((2 * Math.PI * r) / unit.spacing[0]));
      const start = Math.PI / 2 + ring * 0.37;
      for (let k = 0; k < around && spots.length < n; k++) {
        // Fill each ring from the front, both ways at once.
        const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
        const a = start + (step / around) * Math.PI * 2;
        spots.push({
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          yaw: unitName === "house" ? -a - Math.PI / 2 : 0,
          key: ring + Math.abs(step) / around,
        });
      }
      ring++;
    }
  } else for (const sp of rowSpots(unit, n)) spots.push(sp);
  spots.sort((a, b) => a.key - b.key);
  spots.length = n;

  const matrices = new Float32Array(n * 16);
  const aim = new Float32Array(n * 16);
  const grow = new Float32Array(n * 2);
  const seed = new Float32Array(n);
  const at = new Float32Array(n * 3);
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const one = new T.Vector3(1, 1, 1);
  const upY = new T.Vector3(0, 1, 0);
  let reach = 0;
  for (let i = 0; i < n; i++) {
    const sp = spots[i] as Spot;
    q.setFromAxisAngle(upY, sp.yaw);
    m.compose(v.set(sp.x, 0, sp.z), q, one);
    m.toArray(matrices, i * 16);
    grow[i * 2] = i / n;
    // The first copy goes up quickly, so it stands finished with its lights on at the start.
    grow[i * 2 + 1] = i ? (0.15 * i + 1) / n : 0.5 / n;
    seed[i] = rand();
    at[i * 3] = sp.x;
    at[i * 3 + 2] = sp.z;
    reach = Math.max(reach, Math.hypot(sp.x, sp.z));
  }
  const frame = crowd(at);
  /** When copy i is finished on the clock; the first stands finished from the start. */
  const done = (i: number) => (i ? (grow[i * 2] as number) + (grow[i * 2 + 1] as number) : -1);

  // Rows and blocks, for the cables and pipes that follow them: each row's copies in build order,
  // and each block's first copy. A block's trunk leaves from its corner on the road toward the
  // centre, to the next block in.
  const rows = new Map<number, number[]>();
  const blockFirst = new Map<string, number>();
  if (unit.layout === "rows") {
    for (let i = 0; i < n; i++) {
      const sp = spots[i] as Spot;
      const r = sp.row as number;
      const list = rows.get(r);
      if (list) list.push(i);
      else rows.set(r, [i]);
      const k = `${sp.i},${sp.j}`;
      if (!blockFirst.has(k)) blockFirst.set(k, i);
    }
  }
  const blockW = unit.block[0] * unit.spacing[0] + unit.road;
  const blockD = unit.block[1] * unit.spacing[1] + unit.road;
  const port = (a: number, b: number, y: number) => [
    a * blockW - blockW / 2,
    y,
    b * blockD - blockD / 2,
  ];
  const inward = (a: number, b: number) =>
    Math.abs(a) >= Math.abs(b) ? [a - Math.sign(a), b] : [a, b - Math.sign(b)];

  // Cables: one along each row from its middle out to both ends, drawn as the row goes up, and
  // trunks along the roads from each block back toward the centre; pulses run along them all.
  const cable = {
    from: [] as number[],
    to: [] as number[],
    link: [] as number[],
    born: [] as number[],
    segs: [] as number[],
  };
  const addCable = (
    a: number[],
    b: number[],
    start: number,
    length: number,
    weight: number,
    segs: number,
  ) => {
    cable.from.push(...a);
    cable.to.push(...b);
    cable.link.push(0, rand(), weight);
    cable.born.push(start, Math.max(length, 1e-4));
    cable.segs.push(segs);
  };
  const [cy, cz] = unit.cable;
  if (unit.layout === "rows") {
    const half = unit.spacing[0] * 0.5;
    for (const list of rows.values()) {
      const first = list[0] as number;
      const s0 = spots[first] as Spot;
      const xs = list.map((i) => (spots[i] as Spot).x);
      const lo = Math.min(...xs) - half * 0.8;
      const hi = Math.max(...xs) + half * 0.8;
      const start = grow[first * 2] as number;
      const end = Math.max(
        ...list.map((i) => (grow[i * 2] as number) + (grow[i * 2 + 1] as number)),
      );
      for (const x of [lo, hi])
        addCable([s0.x, cy, s0.z + cz], [x, cy, s0.z + cz], start, end - start, 0.55, 8);
    }
    for (const [k, i] of blockFirst) {
      const [bi, bj] = k.split(",").map(Number) as [number, number];
      if (bi === 0 && bj === 0) continue;
      const [pi, pj] = inward(bi, bj) as [number, number];
      addCable(
        port(bi, bj, 0.4),
        port(pi, pj, 0.4),
        grow[i * 2] as number,
        (grow[i * 2 + 1] as number) * 3,
        1,
        12,
      );
    }
  } else if (unitName === "house") {
    for (let i = 0; i < n; i++) {
      const sp = spots[i] as Spot;
      const end = (grow[i * 2] as number) + (grow[i * 2 + 1] as number);
      addCable(
        [0, 0.3, 0],
        [sp.x, 0.3, sp.z],
        end - (grow[i * 2 + 1] as number) * 0.8,
        (grow[i * 2 + 1] as number) * 0.8,
        0.8,
        10,
      );
    }
  }
  /**
   * Copies standing at progress p: at the start the first finished and the second rising beside
   * it; at the end the whole field with a margin, so the last copy's lights (full at 1.24 n on
   * this clock) are on in the final frame.
   */
  const standing = (p: number) => {
    if (!doublings) return 1.3 * Math.exp(p * Math.log(n));
    // In doublings: each doubling goes up in a burst over its first half, then creeps while the
    // next is readied. The clock still reaches 1.3 n at the end (within a few percent).
    const d = p * Math.log2(n);
    const f = d - Math.floor(d);
    return 1.3 * 2 ** (Math.floor(d) + 0.85 * ramp(f, 0, 0.55) + 0.15 * f);
  };

  // Pasture's front: a ring round the built area that widens with it, the land inside it freed
  // from grazing. It starts just past the first copy's site.
  const front = (k: number) => 2.5 * frame(k).radius + 50;

  // --- The wind farm beside the field -------------------------------------------------------------
  // About one turbine for every two copies, on the usual 320 by 260 metre wake spacing. That is a
  // share of what such plants draw, not all of it: they also take hydro, fission and geothermal
  // power over the grid, which the scene does not draw. The first stands behind the first copy and a little to one side of the opening view, far enough back
  // that its rotor clears the top of the frame; the farm spreads from it, kept clear of the field
  // and of the side the camera works from.
  const farmAt: number[] = [];
  let farmReach = 0;
  if (beside) {
    const M = Math.max(3, Math.round(n / 2));
    const look = azStart + Math.PI + 0.3;
    const ax = (at[0] as number) + Math.cos(look) * 650;
    const az = (at[2] as number) + Math.sin(look) * 650;
    const clear = reach + 350;
    const span = Math.ceil(Math.sqrt(M)) + 4;
    const cand: { x: number; z: number; key: number }[] = [];
    for (let j = -span; j <= span; j++) {
      for (let i = -span; i <= span; i++) {
        const x = ax + i * 320 + (j & 1 ? 160 : 0);
        const z = az - j * 260;
        if (Math.hypot(x, z) < clear || z > reach * 0.5) continue;
        const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
        cand.push({ x, z, key: Math.hypot(x - ax, z - az) * (1 + 0.25 * (h - Math.floor(h))) });
      }
    }
    cand.sort((a, b) => a.key - b.key);
    for (const c of cand.slice(0, M)) {
      farmAt.push(c.x, c.z);
      farmReach = Math.max(farmReach, Math.hypot(c.x, c.z));
    }
  }

  // --- The solar field beside the main one ---------------------------------------------------------
  // Up to forty panels for every copy, in the panel's own blocks, behind the field (the side away
  // from the camera), built in step with it: a factory town's land covered in what it makes, or
  // the solar field a store fills from.
  const panelUnit = solar ? fieldUnit(ctx, "panel", ctx.colour) : undefined;
  const patch: Spot[] = [];
  let patchReach = 0;
  if (panelUnit) {
    const M = Math.max(1, Math.min(Math.round(20000 * ctx.detail), n * 40));
    const raw = rowSpots(panelUnit, M).sort((a, b) => a.key - b.key);
    raw.length = M;
    let fieldMinZ = 0;
    for (let i = 0; i < n; i++) fieldMinZ = Math.min(fieldMinZ, at[i * 3 + 2] as number);
    let patchMaxZ = 0;
    for (const sp of raw) patchMaxZ = Math.max(patchMaxZ, sp.z);
    const oz = fieldMinZ - unit.size[1] - 40 - patchMaxZ;
    for (const sp of raw) {
      patch.push({ ...sp, z: sp.z + oz });
      patchReach = Math.max(patchReach, Math.hypot(sp.x, sp.z + oz));
    }
  }

  // --- The salt works beside the field -----------------------------------------------------------
  // A desalination plant and the chain of evaporation pans its brine runs through, behind the
  // field: each pan holds the brine a stage thicker than the last, and shows the colour salt works
  // do at that stage, from the sea's blue-green through the pale crust of gypsum and the pink of
  // salt-loving algae in the halite pans to the white of crystallising salt and the amber of the
  // bittern left with the magnesium and potassium.
  const PAN_COLOURS = ["#2f8f9a", "#78b49c", "#cdbf98", "#e39aa8", "#efebe2", "#a8783a"];
  const panAt: { x: number; z: number }[] = [];
  const PAN_W = Math.max(40, big * 7);
  const PAN_D = PAN_W * 0.62;
  let plantAt = { x: 0, z: 0 };
  let panReach = 0;
  if (pans) {
    let fieldMinZ = 0;
    for (let i = 0; i < n; i++) fieldMinZ = Math.min(fieldMinZ, at[i * 3 + 2] as number);
    const z0 = fieldMinZ - unit.size[1] - 30 - PAN_D / 2;
    // Two rows of three, the brine running along the near row and back along the far one.
    for (let k = 0; k < PAN_COLOURS.length; k++) {
      const row = k < 3 ? 0 : 1;
      const col = row ? 5 - k : k;
      panAt.push({ x: (col - 1) * (PAN_W + 8), z: z0 - row * (PAN_D + 8) });
    }
    plantAt = { x: -1 * (PAN_W + 8) - PAN_W * 0.5 - 40, z: z0 };
    for (const pa of [...panAt, plantAt])
      panReach = Math.max(panReach, Math.hypot(pa.x, pa.z) + PAN_W * 0.7);
  }

  // --- Sky, light, ground ------------------------------------------------------------------------
  // Piped daylight needs the Sun: a city whose farms run on it is shown by day, under the
  // temperate sky, not the city's night.
  const cityDay = piped && terrainName === "city";
  const preset = grey
    ? GREY_SKY
    : ((night ? SKIES.night : cityDay ? SKIES.plain : SKIES[terrainName]) ??
      (SKIES.desert as typeof GREY_SKY));
  const sky = makeGroundSky(ctx, preset);
  scene.add(sky.mesh);
  const light = lightFromSky(ctx, sky);
  // The ground stays level under everything that stands on it: the field, the herds out to the
  // pasture's last front, the wind farm.
  const flat = Math.max(
    reach * 1.15 + big * 3,
    pasture ? front(n) + 520 : 0,
    beside ? farmReach + 300 : 0,
    solar ? patchReach + 60 : 0,
    pans ? panReach + 60 : 0,
  );
  const ground = makeTerrain(ctx, terrainName, sky, flat, {
    pasture,
    rock: rockFields,
    wither: grey ? 1 : 0,
    day: cityDay,
  });
  scene.add(ground.mesh);
  const skyEarth =
    terrainName === "regolith" ? makeSkyEarth(ctx, sky, azStart + Math.PI + 0.25, 0.07) : undefined;
  if (skyEarth) scene.add(skyEarth.group);

  // --- The copies -------------------------------------------------------------------------------
  const clock = makeClock(ctx);
  // The farm's rotors turn on their own clock, and the tanks beside them fill on another.
  const rotor = { value: 0 };
  const fill = { value: 0 };
  const flatUnit = unitName === "panel" || unitName === "mirror" || unitName === "kelp";
  // Floating panels and kelp lines ride the swell; tanks and towers stand on the lagoon floor.
  const floats = wet && (unitName === "panel" || unitName === "kelp");
  // Retrofitted copies stand from the start and batch copies come and go: their lights follow a
  // power each copy is given every frame.
  const powered = retrofit || batch;
  const looks = makeLooks(ctx, clock, {
    bob: floats ? 0.18 : undefined,
    grow: flatUnit ? "pop" : "print",
    height: unit.size[2],
    fill: gauge ? { clock: fill, lo: 1, hi: 10.2, tide: solar } : undefined,
    power: powered,
  });
  const power = new Float32Array(n).fill(retrofit ? 0 : 1);
  // Towers' trays: grow lights in the magenta of red and blue LEDs, each tray lit as the print lays
  // it; or daylight from a collector on the roof, carried down light guides outside the walls.
  const trayLook = trays
    ? growMaterial(ctx, clock, {
        grow: "print",
        height: unit.size[2],
        colour: "#2a1024",
        emissive: "#ff4fd8",
        emissiveIntensity: 2.2,
        power: powered,
        roughness: 0.5,
        metalness: 0,
      })
    : piped
      ? growMaterial(ctx, clock, {
          grow: "print",
          height: unit.size[2],
          colour: "#3a3020",
          emissive: "#ffe2a8",
          emissiveIntensity: 2.4,
          lights: true,
          flicker: 0,
          power: powered,
          roughness: 0.5,
          metalness: 0,
        })
      : undefined;
  if (trayLook) {
    for (const part of unit.parts) if (part.look === "glow") part.look = "trays";
  }
  if (piped) {
    // The fan gives way to the collector: a glass dome on the roof, and four guides down the walls.
    unit.parts = unit.parts.filter((part) => part.look !== "fan");
    unit.parts.push(
      { geo: s.ball(4.2, 0, 47, 0, 14, true), look: "glass" },
      {
        geo: s.merge(
          [0, 1, 2, 3].map((k) =>
            s.cyl(
              0.38,
              0.38,
              44,
              Math.cos(k * 1.5708 + 0.785) * 5.7,
              24.5,
              Math.sin(k * 1.5708 + 0.785) * 5.7,
              8,
            ),
          ),
        ),
        look: "trays",
      },
    );
  }
  if (gauge) {
    // A sight glass down the front of each tank, to one side of its lamp, showing how full it is.
    const glass = new T.CylinderGeometry(4.05, 4.05, 9.2, 3, 1, true, -0.62, 0.3);
    glass.translate(0, 5.6, 0);
    unit.parts.push({ geo: glass, look: "gauge" });
  }
  // At night each finished copy's yard is floodlit: a soft pool of warm light on the ground around
  // it, added to whatever the ground shows, so the field reads as lit yards spreading over a dark
  // plain.
  const pool = night
    ? growMaterial(ctx, clock, {
        grow: flatUnit ? "pop" : "print",
        height: unit.size[2],
        colour: "#000000",
        emissive: "#ffc98a",
        emissiveMap: canvasTexture(ctx, 64, 64, (g) => {
          const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          r.addColorStop(0, "#ffffff");
          r.addColorStop(0.55, "#9a9a9a");
          r.addColorStop(1, "#000000");
          g.fillStyle = r;
          g.fillRect(0, 0, 64, 64);
        }),
        emissiveIntensity: 0.9,
        lights: true,
        flicker: 0,
        // A copy with no power, not yet fitted or between batches, lights no pool.
        power: powered,
        buildGlow: 0,
        transparent: true,
        depthWrite: false,
        roughness: 1,
        metalness: 0,
      })
    : undefined;
  if (pool) {
    pool.blending = T.AdditiveBlending;
    unit.parts.push({ geo: s.decal(unit.size[0] * 2.1, unit.size[1] * 2.8, 0.15), look: "pool" });
  }
  if (rockStrips) {
    // A strip of crushed basalt under each panel's lower edge, where the rain it sheds runs off.
    const strip = s.decal(unit.size[0] + 0.2, 0.9, 0.035);
    strip.translate(0, 0, 1.2);
    unit.parts.push({ geo: strip, look: "rock" });
  }
  const header = cz + 2;
  if (pour) {
    // A product header in front of each row, fed by a short spout from every copy.
    const wall = unit.size[1] / 2 - 0.2;
    unit.parts.push({
      geo: s.merge([
        s.box(unit.spacing[0], 0.32, 0.32, 0, 1, header),
        s.box(0.3, 0.3, header - wall, 0, 1, (header + wall) / 2),
      ]),
      look: "frame",
    });
  }
  const parts = unit.parts.filter((p) => !(wet && p.look === "shadow"));
  if (unitName === "mirror") {
    // Each heliostat turns its mirror to send the Sun's light to the receiver on the tower.
    const towerH = Math.max(40, reach * 0.22);
    const recv = new T.Vector3(0, towerH, 0);
    const pivot = new T.Vector3();
    const nrm = new T.Vector3();
    for (let i = 0; i < n; i++) {
      pivot.set(at[i * 3] as number, 3.6, at[i * 3 + 2] as number);
      nrm.copy(recv).sub(pivot).normalize().add(sky.sunDir).normalize();
      q.setFromUnitVectors(upY, nrm);
      m.compose(pivot, q, one);
      m.toArray(aim, i * 16);
    }
  }
  // Retrofitted copies all stand from the start; their fitting keeps the build's clock.
  const shapeGrow = retrofit ? grow.map((g, k) => (k % 2 ? g : -1)) : grow;
  const copies = makeCrowd(
    ctx,
    parts,
    { ...looks.looks, ...(pool ? { pool } : {}), ...(trayLook ? { trays: trayLook } : {}) },
    matrices,
    shapeGrow,
    seed,
    aim,
    powered ? power : undefined,
  );
  scene.add(copies.group);
  const accent = new T.Color(ctx.colour);
  const cables =
    cable.segs.length > 0
      ? makeLinks(
          ctx,
          {
            from: new Float32Array(cable.from),
            to: new Float32Array(cable.to),
            link: new Float32Array(cable.link),
            born: new Float32Array(cable.born),
            segments: cable.segs,
          },
          {
            line: accent.clone().multiplyScalar(0.5),
            pulse: accent.clone().multiplyScalar(1.4),
            pulses: 1,
            speed: 0.35,
            gain: 0.8,
          },
        )
      : undefined;
  if (cables) scene.add(cables.lines);

  // Crews: at each copy going up (every one of the first few, then a share), a worker in
  // high-visibility orange and two apprentices in the record's colour, standing at its front. They
  // arrive as the copy is begun and leave as it is finished, so the crowd at work grows with the
  // build front, and the workforce with the field.
  const crew: { crowds: Crowd[]; mats: { dispose(): void }[] } = { crowds: [], mats: [] };
  if (crews) {
    const budget = Math.round(1200 * ctx.detail) + 150;
    const early = Math.min(n, 30);
    const stride = Math.max(1, Math.ceil((n - early) / Math.max(1, budget / 3 - early)));
    const figures: [number[], number[]] = [[], []];
    const ahead = unit.size[1] / 2 + 1.1;
    for (let i = 1; i < n; i += i < early ? 1 : stride) {
      const sp = spots[i] as Spot;
      const g0 = grow[i * 2] as number;
      const gl = grow[i * 2 + 1] as number;
      for (const [ox, who] of [
        [0, 0],
        [-1.3, 1],
        [1.3, 1],
      ] as const) {
        figures[who].push(
          sp.x + ox + (rand() - 0.5) * 0.5,
          sp.z + ahead + (rand() - 0.5) * 0.6,
          Math.PI + (rand() - 0.5) * 0.8,
          g0 - gl * 0.05,
          gl * 1.05,
        );
      }
    }
    const legs = s.box(0.36, 0.85, 0.22, 0, 0.43, 0);
    const torso = s.box(0.48, 0.62, 0.28, 0, 1.16, 0);
    const hat = s.ball(0.14, 0, 1.62, 0, 8);
    const visit = { grow: "visit" as const, buildGlow: 0, roughness: 0.7, metalness: 0 };
    const trousers = growMaterial(ctx, clock, { ...visit, colour: "#2a3040" });
    const kit = [
      {
        vest: growMaterial(ctx, clock, {
          ...visit,
          colour: "#ff7a1a",
          emissive: "#ff6a10",
          emissiveIntensity: 0.4,
        }),
        hat: growMaterial(ctx, clock, { ...visit, colour: "#ffd23a" }),
      },
      {
        vest: growMaterial(ctx, clock, {
          ...visit,
          colour: ctx.colour,
          emissive: ctx.colour,
          emissiveIntensity: 0.4,
        }),
        hat: growMaterial(ctx, clock, { ...visit, colour: "#f4f4f0" }),
      },
    ];
    crew.mats.push(trousers, ...kit.flatMap((k) => [k.vest, k.hat]));
    for (const who of [0, 1] as const) {
      const f = figures[who];
      const count = f.length / 5;
      const fm = new Float32Array(count * 16);
      const fg = new Float32Array(count * 2);
      const fs = new Float32Array(count);
      for (let k = 0; k < count; k++) {
        q.setFromAxisAngle(upY, f[k * 5 + 2] as number);
        m.compose(v.set(f[k * 5] as number, 0, f[k * 5 + 1] as number), q, one);
        m.toArray(fm, k * 16);
        fg[k * 2] = f[k * 5 + 3] as number;
        fg[k * 2 + 1] = f[k * 5 + 4] as number;
        fs[k] = rand();
      }
      const looksFor = kit[who] as (typeof kit)[number];
      const people = makeCrowd(
        ctx,
        [
          { geo: legs, look: "legs" },
          { geo: torso, look: "vest" },
          { geo: hat, look: "hat" },
        ],
        { legs: trousers, vest: looksFor.vest, hat: looksFor.hat },
        fm,
        fg,
        fs,
      );
      scene.add(people.group);
      crew.crowds.push(people);
    }
    // makeCrowd keeps its own copies of the geometry.
    legs.dispose();
    torso.dispose();
    hat.dispose();
  }

  // The solar field's panels, popped out as they are made.
  let panels: { crowd: Crowd; looks: ReturnType<typeof makeLooks> } | undefined;
  if (panelUnit) {
    const M = patch.length;
    const pm = new Float32Array(M * 16);
    const pg = new Float32Array(M * 2);
    const ps = new Float32Array(M);
    for (let j = 0; j < M; j++) {
      const sp = patch[j] as Spot;
      m.makeTranslation(sp.x, 0, sp.z);
      m.toArray(pm, j * 16);
      const t = (j * n) / M;
      pg[j * 2] = j ? t / n : 0;
      pg[j * 2 + 1] = j ? (0.15 * t + 1) / n : 0.5 / n;
      ps[j] = rand();
    }
    const pLooks = makeLooks(ctx, clock, { grow: "pop", height: panelUnit.size[2] });
    const pCrowd = makeCrowd(ctx, panelUnit.parts, pLooks.looks, pm, pg, ps);
    scene.add(pCrowd.group);
    panels = { crowd: pCrowd, looks: pLooks };
  }

  // Deliveries: while a copy goes up, parts arc in to it from the road at its block's corner (in a
  // ring, from the centre it gathers round), so the build front is busy rather than copies simply
  // swelling. The first copies, seen close, get many; later ones a few, and only a share of them
  // when the field is large.
  const flows = {
    from: [] as number[],
    to: [] as number[],
    flow: [] as number[],
    win: [] as number[],
  };
  {
    const budget = Math.round(2400 * ctx.detail) + 300;
    const early = Math.min(n, 48);
    const perAt = (i: number) =>
      i < early ? Math.round(Math.min(16, Math.max(2, 18 / Math.sqrt(i + 1)))) : 2;
    let used = 0;
    for (let i = 0; i < early; i++) used += perAt(i);
    const stride = Math.max(1, Math.ceil(((n - early) * 2) / Math.max(1, budget - used)));
    const h = unit.size[2];
    for (let i = 1; i < n; i += i < early ? 1 : stride) {
      const sp = spots[i] as Spot;
      const fx = sp.i === undefined ? 0 : sp.i * blockW - blockW / 2;
      const fz = sp.j === undefined ? 0 : sp.j * blockD - blockD / 2;
      const dist = Math.hypot(sp.x - fx, sp.z - fz);
      const g0 = grow[i * 2] as number;
      const gl = grow[i * 2 + 1] as number;
      for (let k = perAt(i); k > 0; k--) {
        flows.from.push(fx + (rand() - 0.5) * big * 0.3, 0.6, fz + (rand() - 0.5) * big * 0.3);
        flows.to.push(
          sp.x + (rand() - 0.5) * unit.size[0] * 0.6,
          h * (0.25 + 0.5 * rand()),
          sp.z + (rand() - 0.5) * unit.size[1] * 0.6,
        );
        flows.flow.push(dist * 0.22 + h * 0.8, rand(), 0.7 + rand() * 0.6, big * 0.035);
        flows.win.push(g0, g0 + gl * 0.95);
      }
    }
  }
  const nf = flows.win.length / 2;
  const partCol = accent.clone().multiplyScalar(1.5);
  const flowCol = new Float32Array(nf * 3);
  for (let k = 0; k < nf; k++) flowCol.set([partCol.r, partCol.g, partCol.b], k * 3);
  const delivery = makeFlow(
    ctx,
    {
      from: new Float32Array(flows.from),
      to: new Float32Array(flows.to),
      flow: new Float32Array(flows.flow),
      window: new Float32Array(flows.win),
      colour: flowCol,
    },
    { rate: 0.3, min: 1.2, max: 12 },
  );
  scene.add(delivery.points);

  // Product: once a copy is finished, beads of what it makes run along its row's header to the
  // road, down the road to the block's corner and in along the trunks, so the streams thicken as
  // they gather. Mostly the cream of the protein, with the gold of its fat and the accent of the
  // rest of what the strain is built to make.
  let product: Flow | undefined;
  if (pour) {
    const pf = {
      from: [] as number[],
      to: [] as number[],
      flow: [] as number[],
      win: [] as number[],
    };
    const gap = 6 / Math.sqrt(ctx.detail);
    const speed = 1.5;
    const leg = (a: number[], b: number[], start: number) => {
      const len = Math.hypot(
        (b[0] as number) - (a[0] as number),
        (b[1] as number) - (a[1] as number),
        (b[2] as number) - (a[2] as number),
      );
      if (len < 0.5) return;
      const k = Math.max(2, Math.round(len / gap));
      for (let j = 0; j < k; j++) {
        pf.from.push(...a);
        pf.to.push(...b);
        pf.flow.push(0, (j + rand() * 0.5) / k, speed / len, big * 0.02);
        pf.win.push(start, 1e3);
      }
    };
    const top = 1.28;
    for (const list of rows.values()) {
      const s0 = spots[list[0] as number] as Spot;
      const lo = Math.min(...list.map((i) => (spots[i] as Spot).x)) - unit.spacing[0] / 2;
      const z = s0.z + header;
      for (const i of list) leg([(spots[i] as Spot).x, top, z], [lo, top, z], done(i));
      const start = Math.min(...list.map(done));
      const [px, , pz] = port(s0.i as number, s0.j as number, 0.6) as [number, number, number];
      leg([lo, top, z], [px, 0.6, z], start);
      leg([px, 0.6, z], [px, 0.6, pz], start);
    }
    for (const [k, i] of blockFirst) {
      const [bi, bj] = k.split(",").map(Number) as [number, number];
      if (bi === 0 && bj === 0) continue;
      const [pi, pj] = inward(bi, bj) as [number, number];
      leg(port(bi, bj, 0.6), port(pi, pj, 0.6), done(i));
    }
    const tints = [
      new T.Color("#f4e8cc").multiplyScalar(1.25),
      new T.Color("#f3c463").multiplyScalar(1.25),
      accent.clone().multiplyScalar(1.3),
    ];
    const beads = pf.win.length / 2;
    const col = new Float32Array(beads * 3);
    for (let k = 0; k < beads; k++) {
      const r = rand();
      const c = tints[r < 0.6 ? 0 : r < 0.85 ? 1 : 2] as InstanceType<typeof T.Color>;
      col.set([c.r, c.g, c.b], k * 3);
    }
    product = makeFlow(
      ctx,
      {
        from: new Float32Array(pf.from),
        to: new Float32Array(pf.to),
        flow: new Float32Array(pf.flow),
        window: new Float32Array(pf.win),
        colour: col,
      },
      { rate: 1, min: 1, max: 8, fade: 1.5 / n },
    );
    scene.add(product.points);
  }

  // Each copy's lights, as points that keep a few pixels at any distance.
  const lights = unit.lights;
  const lp = new Float32Array(n * lights.length * 3);
  const lg = new Float32Array(n * lights.length * 2);
  {
    let k = 0;
    for (let i = 0; i < n; i++) {
      m.fromArray(matrices, i * 16);
      for (const l of lights) {
        v.set(l[0], l[1], l[2]).applyMatrix4(m);
        lp.set([v.x, v.y, v.z], k * 3);
        lg[k * 2] = grow[i * 2] as number;
        lg[k * 2 + 1] = grow[i * 2 + 1] as number;
        k++;
      }
    }
  }
  const glows = makeGlows(ctx, clock, {
    position: lp,
    grow: lg,
    colour: new T.Color(unit.light).multiplyScalar(unitName === "turbine" ? 1.6 : 1.1),
    size: unitName === "turbine" ? 8 : unitName === "fab" ? 4 : unitName === "panel" ? 0.5 : 1.6,
    min: 1.6,
    max: 26,
    twinkle: unitName === "turbine" ? 0.9 : 0.35,
  });
  scene.add(glows.points);

  // The wind farm: turbines printed up alongside the copies, about one for every two, each with
  // its red light, and their power running in along the ground, turbine to turbine and from the
  // first to the field, its pulses quickening in a gust.
  let farm:
    | {
        crowd: Crowd;
        unit: ReturnType<typeof fieldUnit>;
        looks: ReturnType<typeof makeLooks>;
        glows: ReturnType<typeof makeGlows>;
        power: ReturnType<typeof makeLinks>;
      }
    | undefined;
  if (beside) {
    const tu = fieldUnit(ctx, "turbine", ctx.colour);
    const M = farmAt.length / 2;
    const tm = new Float32Array(M * 16);
    const tg = new Float32Array(M * 2);
    const ts = new Float32Array(M);
    const tl = new Float32Array(M * 3);
    const pf: number[] = [];
    const pt: number[] = [];
    const pl: number[] = [];
    const pb: number[] = [];
    const light0 = tu.lights[0] as [number, number, number];
    for (let j = 0; j < M; j++) {
      const x = farmAt[j * 2] as number;
      const z = farmAt[j * 2 + 1] as number;
      m.makeTranslation(x, 0, z);
      m.toArray(tm, j * 16);
      const t = (j * n) / M;
      tg[j * 2] = j ? t / n : 0;
      tg[j * 2 + 1] = j ? (0.15 * t + 1) / n : 0.5 / n;
      ts[j] = rand();
      tl.set([x + light0[0], light0[1], z + light0[2]], j * 3);
      // Each turbine's cable runs to the nearest one already standing; the first to the field.
      let tx = at[0] as number;
      let tz = at[2] as number;
      let best = Number.POSITIVE_INFINITY;
      for (let k = 0; k < j; k++) {
        const d = Math.hypot((farmAt[k * 2] as number) - x, (farmAt[k * 2 + 1] as number) - z);
        if (d < best) {
          best = d;
          tx = farmAt[k * 2] as number;
          tz = farmAt[k * 2 + 1] as number;
        }
      }
      pf.push(x, 0.3, z);
      pt.push(tx, 0.3, tz);
      pl.push(0, rand(), 0.8);
      pb.push((tg[j * 2] as number) + (tg[j * 2 + 1] as number), 2 / n);
    }
    const tLooks = makeLooks(ctx, clock, { grow: "print", height: tu.size[2], wind: rotor });
    const tCrowd = makeCrowd(ctx, tu.parts, tLooks.looks, tm, tg, ts);
    scene.add(tCrowd.group);
    const tGlows = makeGlows(ctx, clock, {
      position: tl,
      grow: tg,
      colour: new T.Color(tu.light).multiplyScalar(1.6),
      size: 8,
      min: 1.6,
      max: 26,
      twinkle: 0.9,
    });
    scene.add(tGlows.points);
    const gold = new T.Color("#f3c463");
    const power = makeLinks(
      ctx,
      {
        from: new Float32Array(pf),
        to: new Float32Array(pt),
        link: new Float32Array(pl),
        born: new Float32Array(pb),
        segments: new Uint8Array(M).fill(16),
      },
      {
        line: gold.clone().multiplyScalar(0.3),
        pulse: gold.clone().multiplyScalar(1.3),
        pulses: 1,
        speed: 0.12,
        gain: 0.7,
      },
    );
    scene.add(power.lines);
    farm = { crowd: tCrowd, unit: tu, looks: tLooks, glows: tGlows, power };
  }

  // The herds: cattle grazing in loose groups beyond pasture's front, keeping their places in the
  // herd as the front pushes them back, each wandering slowly as it grazes.
  const cows = pasture ? Math.round(150 + 350 * ctx.detail) : 0;
  const cowDir = new Float32Array(cows * 2);
  const cowOff = new Float32Array(cows * 2);
  const cowPh = new Float32Array(cows * 4);
  let herd: InstanceType<typeof T.InstancedMesh> | undefined;
  let herdMat: InstanceType<typeof T.MeshStandardMaterial> | undefined;
  if (pasture) {
    const herds = Math.max(4, Math.round(cows / 16));
    const angle: number[] = [];
    const out: number[] = [];
    for (let h = 0; h < herds; h++) {
      angle.push(rand() * Math.PI * 2);
      out.push(30 + 420 * rand() ** 1.5);
    }
    const coats = ["#4a3020", "#1c1816", "#6e3c22", "#9c7a56", "#d6d0c4"].map(
      (c) => new T.Color(c),
    );
    const cowGeo = s.merge([
      s.box(2.1, 0.9, 0.8, 0, 1.05, 0),
      // The head down in the grass.
      s.box(0.5, 0.42, 0.4, 1.3, 0.72, 0, 0, 0, -0.5),
      s.box(0.16, 0.65, 0.16, 0.8, 0.33, 0.28),
      s.box(0.16, 0.65, 0.16, 0.8, 0.33, -0.28),
      s.box(0.16, 0.65, 0.16, -0.8, 0.33, 0.28),
      s.box(0.16, 0.65, 0.16, -0.8, 0.33, -0.28),
    ]);
    herdMat = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, metalness: 0 });
    herd = new T.InstancedMesh(cowGeo, herdMat, cows);
    for (let i = 0; i < cows; i++) {
      const h = i % herds;
      const r = (out[h] as number) + (rand() - 0.5) * 36;
      const a = (angle[h] as number) + ((rand() - 0.5) * 60) / Math.max(60, r);
      cowDir[i * 2] = Math.cos(a);
      cowDir[i * 2 + 1] = Math.sin(a);
      cowOff[i * 2] = Math.max(20, r);
      cowOff[i * 2 + 1] = (rand() - 0.5) * 50;
      cowPh[i * 4] = rand() * 6.283;
      cowPh[i * 4 + 1] = rand() * 6.283;
      cowPh[i * 4 + 2] = 0.008 + 0.012 * rand();
      cowPh[i * 4 + 3] = rand() * 6.283;
      // Each herd mostly one breed, a few of another among them.
      herd.setColorAt(i, coats[(h * 2 + (rand() < 0.2 ? 1 : 0)) % coats.length] as typeof accent);
    }
    herd.frustumCulled = false;
    scene.add(herd);
  }

  // --- Smoke and gas -------------------------------------------------------------------------------
  // Retrofitted copies vent until they are fitted: methane is invisible, so it is drawn as the faint
  // plume a gas-imaging camera shows. Furnaces smoke until they go cold.
  const downwind = new T.Vector3(0.8, 0, -0.6).normalize();
  const plumes: Puffs[] = [];
  if (retrofit) {
    const budget = Math.round(2400 * ctx.detail) + 300;
    const per = Math.max(1, Math.min(4, Math.floor(budget / n)));
    // Every unfitted copy vents. A field larger than the budget draws its plumes from a share of
    // the copies, spread evenly, with the first ones (seen close) all included.
    const early = Math.min(n, 48);
    const stride = Math.max(1, Math.ceil(n / budget));
    const vent = unitName === "farm" ? [0, 10.4, 0] : [0, unit.size[2] * 0.9, 0];
    const src: PuffSource[] = [];
    for (let i = 0; i < n; i += i < early ? 1 : stride) {
      const g0 = grow[i * 2] as number;
      const gl = grow[i * 2 + 1] as number;
      src.push({
        x: (at[i * 3] as number) + (vent[0] as number),
        y: vent[1] as number,
        z: (at[i * 3 + 2] as number) + (vent[2] as number),
        until: g0 + gl,
        fade: gl * 0.8,
      });
    }
    plumes.push(
      makePuffs(ctx, src, {
        per,
        colour: "#c4ccd6",
        opacity: 0.2,
        rise: unit.size[2] * 1.6,
        drift: unit.size[0] * 1.2,
        size: unit.size[0] * 0.14,
        life: 9,
        wind: downwind,
      }),
    );
  }

  // --- Blast furnaces where the field will go ----------------------------------------------------
  // A few furnaces on sites the field will reach, each with its stoves, cast house and stack. Each
  // goes cold (its taphole dark, its smoke dying) as the field comes near, and is taken down before
  // the copies around it go up.
  const furnaces: {
    meshes: InstanceType<typeof T.InstancedMesh>[];
    mats: { dispose(): void }[];
    geos: { dispose(): void }[];
    at: { x: number; z: number; cold: number; down: number }[];
  } = { meshes: [], mats: [], geos: [], at: [] };
  if (furnace) {
    const per = unit.layout === "rows" ? unit.block[0] * unit.block[1] : 8;
    const F = Math.max(3, Math.min(14, Math.round(n / 18)));
    for (let f = 0; f < F; f++) {
      const i = Math.min(n - 1, Math.round(3 * per + (n - 3 * per) * ((f + 0.5) / F) ** 1.4));
      if (i < 3 * per) continue;
      const sp = spots[i] as Spot;
      // Cold a while before the front arrives, down before the first copy beside it rises.
      const down = Math.max(2, Math.min(i * 0.85, i - per * 1.5));
      furnaces.at.push({ x: sp.x, z: sp.z, cold: down * 0.75, down });
    }
    const rust = new T.MeshStandardMaterial({ color: "#5a3326", roughness: 0.8, metalness: 0.3 });
    const stoneGrey = new T.MeshStandardMaterial({
      color: "#7d7872",
      roughness: 0.85,
      metalness: 0.1,
    });
    const tap = new T.MeshStandardMaterial({
      color: "#2a1008",
      emissive: "#ff7a1a",
      emissiveIntensity: 3,
    });
    const rustGeo = s.merge([
      s.cyl(5, 7, 30, 0, 15, 0, 16),
      s.cyl(2.6, 5, 6, 0, 33, 0, 12),
      s.box(1.5, 12, 1.5, 4, 40, 0),
      s.box(13, 1.5, 1.5, -2.5, 46, 0),
      s.box(20, 10, 14, 0, 5, 14),
    ]);
    const stoveGeo = s.merge([
      ...[-10, 0, 10].flatMap((z) => [
        s.cyl(4, 4, 32, -17, 16, z, 14),
        s.ball(4, -17, 32, z, 10, true),
      ]),
      s.cyl(1.8, 2.4, 70, 14, 35, -8, 12),
    ]);
    const tapGeo = s.box(2.4, 1.6, 0.6, 0, 1.6, 21.2);
    furnaces.mats.push(rust, stoneGrey, tap);
    furnaces.geos.push(rustGeo, stoveGeo, tapGeo);
    for (const [geo, mat] of [
      [rustGeo, rust],
      [stoveGeo, stoneGrey],
      [tapGeo, tap],
    ] as const) {
      const mesh = new T.InstancedMesh(geo, mat, Math.max(1, furnaces.at.length));
      mesh.count = furnaces.at.length;
      mesh.frustumCulled = false;
      scene.add(mesh);
      furnaces.meshes.push(mesh);
    }
    plumes.push(
      makePuffs(
        ctx,
        furnaces.at.map((fa) => ({
          x: fa.x + 14,
          y: 70,
          z: fa.z - 8,
          until: fa.cold / n,
          fade: (fa.cold * 0.3) / n,
        })),
        {
          per: 10,
          colour: "#6b625a",
          opacity: 0.4,
          rise: 60,
          drift: 90,
          size: 5,
          life: 12,
          wind: downwind,
        },
      ),
    );
  }
  for (const pl of plumes) scene.add(pl.mesh);
  /** Sets each furnace's height: whole until it goes cold, then lowered to the ground. */
  const furnaceScale = new T.Vector3();
  const placeFurnaces = (k: number) => {
    for (let j = 0; j < furnaces.at.length; j++) {
      const fa = furnaces.at[j] as (typeof furnaces.at)[number];
      const h = 1 - ramp(k, fa.cold, fa.down);
      const lit = 1 - ramp(k, fa.cold * 0.8, fa.cold);
      // The meshes are the body, the stoves and the taphole, which also dims as it goes cold.
      for (let e = 0; e < furnaces.meshes.length; e++) {
        const mesh = furnaces.meshes[e] as (typeof furnaces.meshes)[number];
        const sc = e === 2 ? h * lit : h;
        furnaceScale.set(1, Math.max(1e-3, sc), 1);
        m.compose(v.set(fa.x, 0, fa.z), q.identity(), furnaceScale);
        if (sc < 1e-3) m.makeScale(0, 0, 0);
        mesh.setMatrixAt(j, m);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };

  // --- The salt works -----------------------------------------------------------------------------
  // The pans fill one after another early in the story, each from dry ground to its brine; the
  // brine runs from the plant along the chain and on to the settling tanks.
  const works: {
    water?: InstanceType<typeof T.InstancedMesh>;
    flow?: Flow;
    disposables: { dispose(): void }[];
  } = { disposables: [] };
  const dryGround = new T.Color("#b49c76");
  const panColour = PAN_COLOURS.map((c) => new T.Color(c));
  const panFill = (p: number, k: number) => ramp(p, 0.06 + 0.07 * k, 0.16 + 0.07 * k);
  if (pans) {
    const waterGeo = new T.PlaneGeometry(PAN_W - 3, PAN_D - 3);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new T.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.2,
      metalness: 0.05,
    });
    const water = new T.InstancedMesh(waterGeo, waterMat, panAt.length);
    water.frustumCulled = false;
    panAt.forEach((pa, k) => {
      m.makeTranslation(pa.x, 0.3, pa.z);
      water.setMatrixAt(k, m);
      water.setColorAt(k, dryGround);
    });
    scene.add(water);
    const bermGeo = s.merge(
      panAt.flatMap((pa) => [
        s.box(PAN_W, 0.9, 1.6, pa.x, 0.45, pa.z - PAN_D / 2),
        s.box(PAN_W, 0.9, 1.6, pa.x, 0.45, pa.z + PAN_D / 2),
        s.box(1.6, 0.9, PAN_D, pa.x - PAN_W / 2, 0.45, pa.z),
        s.box(1.6, 0.9, PAN_D, pa.x + PAN_W / 2, 0.45, pa.z),
      ]),
    );
    const bermMat = new T.MeshStandardMaterial({ color: "#9c8462", roughness: 0.95, metalness: 0 });
    scene.add(new T.Mesh(bermGeo, bermMat));
    // The plant: a long hall of membrane racks with its intake and brine outfall pipes.
    const L = PAN_W * 0.9;
    const plantGeo = s.merge([
      s.box(L, 9, L * 0.4, plantAt.x, 4.5, plantAt.z),
      s.box(L * 0.9, 1.2, L * 0.42, plantAt.x, 7, plantAt.z),
      s.cyl(
        2.2,
        2.2,
        L * 0.5,
        plantAt.x - L * 0.3,
        3,
        plantAt.z + L * 0.32,
        10,
        false,
        Math.PI / 2,
      ),
    ]);
    const plantMat = new T.MeshStandardMaterial({
      color: "#d9dde0",
      roughness: 0.6,
      metalness: 0.2,
    });
    const bandGeo = s.box(L + 0.3, 1, L * 0.4 + 0.3, plantAt.x, 5.6, plantAt.z);
    const bandMat = new T.MeshStandardMaterial({
      color: "#101418",
      emissive: ctx.colour,
      emissiveIntensity: 1.6,
    });
    scene.add(new T.Mesh(plantGeo, plantMat), new T.Mesh(bandGeo, bandMat));
    // The brine's path: out of the plant, through each pan in turn, and into the field.
    const path = [
      { x: plantAt.x + L / 2, z: plantAt.z },
      ...panAt,
      { x: 0, z: (at[2] as number) - unit.size[1] },
    ];
    const ff = {
      from: [] as number[],
      to: [] as number[],
      flow: [] as number[],
      win: [] as number[],
    };
    const col: number[] = [];
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k] as { x: number; z: number };
      const b = path[k + 1] as { x: number; z: number };
      const c = panColour[Math.min(panColour.length - 1, Math.max(0, k - 1))] as typeof dryGround;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const beads = Math.max(4, Math.round((len / 6) * Math.sqrt(ctx.detail)));
      const start = k ? 0.16 + 0.07 * (k - 1) : 0.06;
      for (let j = 0; j < beads; j++) {
        ff.from.push(a.x, 1.2, a.z);
        ff.to.push(b.x, 1.2, b.z);
        ff.flow.push(len * 0.03, (j + rand() * 0.5) / beads, 1, 1.2);
        ff.win.push(start, 9);
        col.push(c.r * 1.4, c.g * 1.4, c.b * 1.4);
      }
    }
    const brine = makeFlow(
      ctx,
      {
        from: new Float32Array(ff.from),
        to: new Float32Array(ff.to),
        flow: new Float32Array(ff.flow),
        window: new Float32Array(ff.win),
        colour: new Float32Array(col),
      },
      { rate: 0.04, min: 1.2, max: 10, fade: 0.05 },
    );
    scene.add(brine.points);
    works.water = water;
    works.flow = brine;
    works.disposables.push(
      waterGeo,
      waterMat,
      bermGeo,
      bermMat,
      plantGeo,
      plantMat,
      bandGeo,
      bandMat,
      brine,
    );
  }
  /** Fills the pans as the story reaches them. */
  const panTint = new T.Color();
  const fillPans = (p: number) => {
    if (!works.water) return;
    const c = panTint;
    panAt.forEach((pa, k) => {
      const f = panFill(p, k);
      c.copy(dryGround).lerp(panColour[k] as typeof dryGround, f);
      works.water?.setColorAt(k, c);
      m.makeTranslation(pa.x, 0.12 + 0.28 * f, pa.z);
      works.water?.setMatrixAt(k, m);
    });
    if (works.water.instanceColor) works.water.instanceColor.needsUpdate = true;
    works.water.instanceMatrix.needsUpdate = true;
  };

  // A batch copy's lamp follows its batch: the lights' base colours, scaled each frame.
  const lampBase = (glows.points.geometry.getAttribute("aColour").array as Float32Array).slice();

  // What a field gathers into: a tower whose receiver burns with the heliostats' light, or the
  // small power kit at the heart of a village.
  const extras: { geo: { dispose(): void }; mat: { dispose(): void } }[] = [];
  let receiver:
    | { mat: InstanceType<typeof T.MeshStandardMaterial>; sprite: InstanceType<typeof T.Sprite> }
    | undefined;
  let beams: ReturnType<typeof makeLinks> | undefined;
  let kitCore: InstanceType<typeof T.MeshStandardMaterial> | undefined;
  if (unitName === "mirror") {
    const towerH = Math.max(40, reach * 0.22);
    const towerGeo = s.merge([
      s.cyl(2.2, 4, towerH, 0, towerH / 2, 0, 16),
      s.cyl(4.6, 4.6, 1.2, 0, towerH - 6, 0, 16),
    ]);
    const towerMat = new T.MeshStandardMaterial({
      color: "#cfcac0",
      roughness: 0.6,
      metalness: 0.1,
    });
    scene.add(new T.Mesh(towerGeo, towerMat));
    const recvGeo = s.cyl(3.2, 3.2, 9, 0, towerH + 1, 0, 16);
    const recvMat = new T.MeshStandardMaterial({
      color: "#2a1a10",
      emissive: "#ffd28a",
      emissiveIntensity: 0,
    });
    scene.add(new T.Mesh(recvGeo, recvMat));
    const spriteMat = new T.SpriteMaterial({
      map: glowTexture(ctx),
      color: new T.Color("#ffcf7a").multiplyScalar(2),
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      fog: false,
    });
    const sprite = new T.Sprite(spriteMat);
    sprite.position.set(0, towerH + 1, 0);
    scene.add(sprite);
    receiver = { mat: recvMat, sprite };
    extras.push(
      { geo: towerGeo, mat: towerMat },
      { geo: recvGeo, mat: recvMat },
      { geo: { dispose() {} }, mat: spriteMat },
    );
    // A share of the mirrors' beams, drawn: light running in to the receiver.
    const shown = Math.min(n, Math.round(600 * ctx.detail) + 20);
    const from = new Float32Array(shown * 3);
    const to = new Float32Array(shown * 3);
    const link = new Float32Array(shown * 3);
    const born = new Float32Array(shown * 2);
    for (let k = 0; k < shown; k++) {
      const i = Math.floor((k / shown) * n);
      from.set([at[i * 3] as number, 3.7, at[i * 3 + 2] as number], k * 3);
      to.set([0, towerH + 1, 0], k * 3);
      link.set([0, rand(), 0.15], k * 3);
      born.set(
        [
          (grow[i * 2] as number) + (grow[i * 2 + 1] as number),
          (grow[i * 2 + 1] as number) * 0.6 + 0.002,
        ],
        k * 2,
      );
    }
    beams = makeLinks(
      ctx,
      { from, to, link, born, segments: new Uint8Array(shown).fill(6) },
      {
        line: new T.Color("#ffd9a0").multiplyScalar(0.25),
        pulse: new T.Color("#fff0c8"),
        pulses: 0.9,
        speed: 0.8,
        gain: 0.22,
      },
    );
    scene.add(beams.lines);
  }
  if (unitName === "house") {
    const kitGeo = s.merge([
      s.box(6, 2.6, 2.5, 0, 1.3, 0),
      s.box(0.2, 2.2, 0.2, -2, 1.1, 3.5),
      s.box(0.2, 2.2, 0.2, 2, 1.1, 3.5),
    ]);
    const kitMat = new T.MeshStandardMaterial({ color: "#d7d2c8", roughness: 0.5 });
    scene.add(new T.Mesh(kitGeo, kitMat));
    const panGeo = s.box(5, 0.06, 2.4, 0, 2.4, 3.5, 0.5);
    const panMat = new T.MeshStandardMaterial({
      color: "#14233f",
      roughness: 0.18,
      metalness: 0.75,
    });
    scene.add(new T.Mesh(panGeo, panMat));
    const coreGeo = s.box(5.4, 0.3, 0.05, 0, 1.7, 1.27);
    const coreMat = new T.MeshStandardMaterial({
      color: "#111",
      emissive: ctx.colour,
      emissiveIntensity: 4,
    });
    scene.add(new T.Mesh(coreGeo, coreMat));
    kitCore = coreMat;
    extras.push(
      { geo: kitGeo, mat: kitMat },
      { geo: panGeo, mat: panMat },
      { geo: coreGeo, mat: coreMat },
    );
  }

  // --- The camera: close on the first pair, rising until the whole field shows ----------------
  // Copies go up in pairs either side of a block's middle (or of a ring's front). The camera frames
  // whole pairs, blending from one to the next, so it widens steadily instead of swaying to each
  // side in turn; until the second copy is up it frames the pair, the first beside the second's site.
  const pairs = (k: number) => {
    const j = Math.max(1, Math.floor(k / 2));
    const t = ramp(k, 2 * j, 2 * j + 2);
    const a = frame(2 * j);
    const b = frame(2 * j + 2);
    return {
      x: mix(a.centre[0], b.centre[0], t),
      z: mix(a.centre[2], b.centre[2], t),
      radius: mix(a.radius, b.radius, t),
    };
  };
  // The framing, averaged over a window of progress. Early on the crowd widens in lurches (the
  // third and fourth copies start the next block across the road), and a camera that followed
  // each would pull back in one rush. Averaged over up to 0.12 either side, the pull-back is spread
  // over the steps around it; the window narrows to nothing at both ends, so the first and last
  // frames are exactly the crowd's.
  const TABLE = 240;
  const framed = Array.from({ length: TABLE + 1 }, (_, i) =>
    pairs(Math.min(n, standing(i / TABLE))),
  );
  const SPAN = 0.12;
  const TAPS = 16;
  // The engine asks for the pose every frame it draws, so the window is summed in place, into one
  // frame object the pose reuses.
  const smoothed = { x: 0, z: 0, radius: 0 };
  const smoothFrame = (p: number) => {
    const h = Math.max(0, Math.min(SPAN, p, 1 - p));
    const taps = h > 0 ? TAPS : 0;
    let x = 0;
    let z = 0;
    let radius = 0;
    let sum = 0;
    // A triangular window: the nearest steps count most.
    for (let k = -taps; k <= taps; k++) {
      const w = 1 - Math.abs(k) / (TAPS + 1);
      const f = Math.min(TABLE, Math.max(0, (p + (h * k) / TAPS) * TABLE));
      const i = Math.min(TABLE - 1, Math.floor(f));
      const a = framed[i] as ReturnType<typeof pairs>;
      const b = framed[i + 1] as ReturnType<typeof pairs>;
      const t = f - i;
      x += w * mix(a.x, b.x, t);
      z += w * mix(a.z, b.z, t);
      radius += w * mix(a.radius, b.radius, t);
      sum += w;
    }
    smoothed.x = x / sum;
    smoothed.z = z / sum;
    smoothed.radius = radius / sum;
    return smoothed;
  };
  // Beside a wind farm the camera stays lower, so the turbines behind the field stand whole in
  // the frame at the end rather than running out of its top.
  const elEnd = beside ? 0.36 : 0.6;
  // Beside a solar field the camera widens, late in the story, to take in the panels too: the
  // field and its panels together, in the order they go up.
  const aside: { x: number; z: number }[] = patch.length
    ? patch
    : panAt.flatMap((pa) => [
        { x: pa.x - PAN_W / 2, z: pa.z - PAN_D / 2 },
        { x: pa.x + PAN_W / 2, z: pa.z + PAN_D / 2 },
      ]);
  if (pans) aside.push(plantAt);
  const union = (() => {
    if (!aside.length) return undefined;
    const M = aside.length;
    const both = new Float32Array((n + M) * 3);
    let a = 0;
    let b = 0;
    for (let k = 0; k < n + M; k++) {
      const takeField = b >= M || (a < n && a / n <= b / M);
      if (takeField) {
        both[k * 3] = at[a * 3] as number;
        both[k * 3 + 2] = at[a * 3 + 2] as number;
        a++;
      } else {
        both[k * 3] = (aside[b] as { x: number }).x;
        both[k * 3 + 2] = (aside[b] as { z: number }).z;
        b++;
      }
    }
    return { frame: crowd(both), M };
  })();
  const pose = (p: number): View => {
    const c = smoothFrame(p);
    if (union) {
      const share = Math.min(1, standing(p) / n);
      const u = union.frame(Math.max(1, Math.min(n + union.M, share * (n + union.M))));
      const t = ramp(p, 0.3, 0.9);
      c.x = mix(c.x, u.centre[0], t);
      c.z = mix(c.z, u.centre[2], t);
      c.radius = mix(c.radius, u.radius, t);
    }
    const R = Math.max(big * 0.6, c.radius * 1.5 + big * 0.5);
    const d = Math.max(big * 2.4, R * 2.6);
    const el = mix(0.24, elEnd, ramp(p, 0, 0.95) ** 0.8);
    const az = mix(azStart, azEnd, ramp(p, 0, 1));
    // Look a little above the field, so the horizon and its sky show at the top.
    const lift = unit.size[2] * 0.4 * (1 - ramp(p, 0, 0.35)) + R * 0.32 * ramp(p, 0.1, 0.6);
    const view = orbitView([c.x, 0, c.z], d, az, el, 0.2, 5);
    view.target = [c.x, lift, c.z];
    return view;
  };

  const size = new T.Vector2();
  // The herds move only when the story or the clock does; the front is worked out once per story
  // position, not every frame.
  let lastP = Number.NaN;
  let lastTime = Number.NaN;
  let siteX = 0;
  let siteZ = 0;
  let siteR = 0;
  return {
    view: pose(0),
    beats: storyBeats(ctx),
    pose,
    update(time, _dt, p) {
      renderer.getSize(size);
      const px = size.y * renderer.getPixelRatio();
      clock.uBuilt.value = standing(p) / n;
      clock.uTime.value = time;
      sky.update(camera, time);
      light.update(viewDistance(camera));
      // On a glacier the story is the ice slowing: its crevasses close as the field fills.
      ground.update(time, camera, terrainName === "ice" ? ramp(standing(p) / n, 0.05, 1) : 0);
      skyEarth?.update(time, camera);
      glows.update(px);
      delivery.uniforms.uClock.value = standing(p) / n;
      delivery.update(time, px);
      if (product) {
        product.uniforms.uClock.value = standing(p) / n;
        product.update(time, px);
      }
      // The village's kit hums: its light breathes slowly while the houses draw on it.
      if (kitCore) kitCore.emissiveIntensity = 3.6 + 0.7 * Math.sin(time * 1.2);
      if (receiver) {
        const lit = Math.min(1, standing(p) / n);
        receiver.mat.emissiveIntensity = 1 + 7 * lit;
        receiver.sprite.scale.setScalar(20 + logMix(1, 3, lit) * 25 * lit);
        receiver.sprite.material.opacity = 0.3 + 0.7 * lit;
      }
      if (cables) {
        cables.uniforms.uClock.value = standing(p) / n;
        cables.update(time);
      }
      if (beams) {
        beams.uniforms.uClock.value = standing(p) / n;
        beams.update(time);
      }
      if (farm) {
        rotor.value = rotorTurn(time);
        // The tanks fill only when a gust gives the grid power to spare, and idle in a lull.
        const step = Number.isNaN(lastTime) ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
        fill.value += step * ramp(wind(time), 0.5, 0.85) * 0.035;
        farm.glows.update(px);
        farm.power.uniforms.uClock.value = standing(p) / n;
        farm.power.update(rotor.value);
      }
      if ((pasture || rockFields) && p !== lastP) {
        const k = Math.min(n, standing(p));
        const f = frame(k);
        siteX = f.centre[0];
        siteZ = f.centre[2];
        siteR = front(k);
        ground.site(siteX, siteZ, siteR);
      }
      // A store beside a solar field fills through the day and empties through the night, a day
      // passing every minute and a half.
      if (solar) fill.value = time / 90;
      const u = standing(p) / n;
      if (retrofit && p !== lastP) {
        // Each copy's capture comes on as it is fitted.
        for (let i = 0; i < n; i++) {
          const g0 = grow[i * 2] as number;
          const gl = grow[i * 2 + 1] as number;
          power[i] = ramp(u, g0 + gl * 0.6, g0 + gl * 1.4);
        }
        if (copies.power) copies.power.needsUpdate = true;
      }
      if (batch && time !== lastTime) {
        // Each copy runs its batches on its own cycle, lit while one runs and dark between.
        const aCol = glows.points.geometry.getAttribute("aColour");
        const lc = aCol.array as Float32Array;
        const per = lights.length;
        for (let i = 0; i < n; i++) {
          const ph = (((time / 26 + (seed[i] as number)) % 1) + 1) % 1;
          const w = 0.05 + 0.95 * ramp(ph, 0, 0.05) * (1 - ramp(ph, 0.62, 0.68));
          power[i] = w;
          for (let k = i * per; k < (i + 1) * per; k++)
            for (let c = 0; c < 3; c++) lc[k * 3 + c] = (lampBase[k * 3 + c] as number) * w;
        }
        if (copies.power) copies.power.needsUpdate = true;
        aCol.needsUpdate = true;
      }
      if (furnace && p !== lastP) placeFurnaces(standing(p));
      if (pans && p !== lastP) fillPans(p);
      if (works.flow) {
        works.flow.uniforms.uClock.value = p;
        works.flow.update(time, px);
      }
      for (const pl of plumes) pl.update(time, u);
      if (herd && (p !== lastP || time !== lastTime)) {
        for (let i = 0; i < cows; i++) {
          const c = cowDir[i * 2] as number;
          const sn = cowDir[i * 2 + 1] as number;
          const r = siteR + (cowOff[i * 2] as number);
          const t = cowOff[i * 2 + 1] as number;
          const w = cowPh[i * 4 + 2] as number;
          const a = cowPh[i * 4] as number;
          v.set(
            siteX + c * r - sn * t + Math.sin(time * w + a) * 4,
            0,
            siteZ + sn * r + c * t + Math.sin(time * w * 0.8 + (cowPh[i * 4 + 1] as number)) * 4,
          );
          q.setFromAxisAngle(
            upY,
            (cowPh[i * 4 + 3] as number) + 0.6 * Math.sin(time * w * 1.3 + a),
          );
          m.compose(v, q, one);
          herd.setMatrixAt(i, m);
        }
        herd.instanceMatrix.needsUpdate = true;
      }
      lastP = p;
      lastTime = time;
    },
    dispose() {
      sky.dispose();
      light.dispose();
      ground.dispose();
      skyEarth?.dispose();
      copies.dispose();
      for (const part of unit.parts) part.geo.dispose();
      looks.dispose();
      pool?.emissiveMap?.dispose();
      pool?.dispose();
      glows.dispose();
      delivery.dispose();
      product?.dispose();
      beams?.dispose();
      cables?.dispose();
      if (farm) {
        farm.crowd.dispose();
        for (const part of farm.unit.parts) part.geo.dispose();
        farm.looks.dispose();
        farm.glows.dispose();
        farm.power.dispose();
      }
      for (const c of crew.crowds) c.dispose();
      for (const pl of plumes) pl.dispose();
      for (const mesh of furnaces.meshes) mesh.dispose();
      for (const x of [...furnaces.mats, ...furnaces.geos, ...works.disposables]) x.dispose();
      works.water?.dispose();
      trayLook?.dispose();
      for (const mat of crew.mats) mat.dispose();
      if (panels) {
        panels.crowd.dispose();
        for (const part of panelUnit?.parts ?? []) part.geo.dispose();
        panels.looks.dispose();
      }
      if (herd) {
        herd.geometry.dispose();
        herdMat?.dispose();
        herd.dispose();
      }
      for (const e of extras) {
        e.geo.dispose();
        e.mat.dispose();
      }
    },
  };
};

export default field;
