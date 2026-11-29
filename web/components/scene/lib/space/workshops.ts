/**
 * Work done in orbit, for the orbit kind's motifs: each a set piece the story opens close on in
 * place of its first unit. Each is built about 1 across in its own frame (+y away from the Earth,
 * +x along the orbit) and grows along the story's progress, so it reads with time frozen too.
 *
 * - assembly: a lattice growing strut by strut from one corner, robots at its front joining each
 *   new strut, a spark where it is welded;
 * - film: a film line, a drum of film unrolling a bright ribbon along a boom to a cutter, the cut
 *   lengths folded into hexagonal collectors that gather in a row beside it;
 * - shop: a machine shop taking in lunar metal and glass, its lathe sparking, racks of bearings and
 *   mirrors filling, and the finished parts streaming away;
 * - factory: a free-flying factory with a capsule at its nose, which leaves for Earth with the
 *   products and is replaced by the next (the kind draws the capsules' fall through the air);
 * - dock: a tanker coming in to a depot and filling a lander docked across from it, which then
 *   leaves for the Moon;
 * - fill: three depots, each with a gauge that steps up as each quarter's contracts come due and
 *   a delivery arrives;
 * - shuttle: a depot with one tug leaving for the Moon as another comes back from it;
 * - trade: a depot taking propellant from a lunar tanker and selling it on to a ship that leaves
 *   for another orbit;
 * - traffic: two crossing tracks, a satellite and a fragment passing close where they cross, a
 *   warning lit as they near, other tracks filling the sky round them;
 * - capture: a tug closing on a dead, tumbling satellite, its arm taking hold, then dragging it
 *   down toward the air;
 * - crosslinks: a satellite in a laser mesh, its beams to its neighbours drawn out one by one, then
 *   theirs to each other, then a beam down toward a ground station.
 *
 * "toward" is the Moon's direction in the workshop's frame, for craft that leave for it.
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { rng } from "../particles.ts";
import {
  type Bag,
  growable,
  type Materials,
  makeCollector,
  makeDepot,
  type Shapes,
} from "./craft.ts";
import { grower, mix, ramp } from "./kit.ts";
import { makeDots, makeFlow } from "./points.ts";
import { makeRibbons } from "./ribbons.ts";

export type WorkshopMotif =
  | "assembly"
  | "film"
  | "shop"
  | "factory"
  | "dock"
  | "fill"
  | "shuttle"
  | "trade"
  | "traffic"
  | "capture"
  | "crosslinks";
/** Every orbit motif; permits keeps the first unit and changes the debris instead. */
export type OrbitMotif = WorkshopMotif | "permits";
export const ORBIT_MOTIFS: readonly OrbitMotif[] = [
  "assembly",
  "film",
  "shop",
  "factory",
  "dock",
  "fill",
  "shuttle",
  "trade",
  "traffic",
  "capture",
  "permits",
  "crosslinks",
];
export const hasWorkshop = (m: OrbitMotif | "none"): m is WorkshopMotif =>
  m !== "none" && m !== "permits";

export interface Workshop {
  group: THREE.Group;
  update(time: number, p: number, pixel: number): void;
  dispose(): void;
}

interface Env {
  ctx: KindContext;
  s: Shapes;
  m: Materials;
  bag: Bag;
  /** The Moon's direction in the workshop's frame (a unit vector). */
  toward: THREE.Vector3;
}

export function makeWorkshop(motif: WorkshopMotif, env: Env): Workshop {
  return BUILDS[motif](env);
}

/** A mesh with a position, scale and rotation, in one call. */
function part(
  T: typeof THREE,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const x = new T.Mesh(geo, mat);
  x.position.set(...pos);
  x.scale.set(...scale);
  x.rotation.set(...rot);
  return x;
}

/** A tanker or tug: a hull along +x, spherical tanks along it, an engine bell at its back. */
function makeShip(T: typeof THREE, s: Shapes, m: Materials, len: number, tanks: number) {
  const g = new T.Group();
  g.add(part(T, s.cyl, m.hull, [0, 0, 0], [len * 0.16, len, len * 0.16], [0, 0, Math.PI / 2]));
  for (let i = 0; i < tanks; i++) {
    const x = tanks > 1 ? (-0.28 + (i / (tanks - 1)) * 0.56) * len : 0;
    g.add(part(T, s.ball, m.tank, [x, 0, 0], [len * 0.3, len * 0.3, len * 0.3]));
  }
  g.add(
    part(
      T,
      s.cone,
      m.dark,
      [-len * 0.58, 0, 0],
      [len * 0.2, len * 0.16, len * 0.2],
      [0, 0, -Math.PI / 2],
    ),
  );
  g.add(part(T, s.box, m.panel, [len * 0.1, 0, 0], [len * 0.25, 0.004, len * 1.1]));
  return g;
}

/** A lander standing up +y: a squat body on four splayed legs, two tanks, its engine below. */
function makeLander(T: typeof THREE, s: Shapes, m: Materials, size: number) {
  const g = new T.Group();
  g.add(part(T, s.cyl, m.hull, [0, 0.2 * size, 0], [0.42 * size, 0.32 * size, 0.42 * size]));
  g.add(part(T, s.cone, m.hull, [0, 0.45 * size, 0], [0.3 * size, 0.18 * size, 0.3 * size]));
  for (const x of [-1, 1])
    g.add(
      part(
        T,
        s.ball,
        m.tank,
        [x * 0.3 * size, 0.18 * size, 0],
        [0.2 * size, 0.2 * size, 0.2 * size],
      ),
    );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = part(
      T,
      s.box,
      m.dark,
      [Math.cos(a) * 0.3 * size, -0.02 * size, Math.sin(a) * 0.3 * size],
      [0.03 * size, 0.36 * size, 0.03 * size],
    );
    leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(leg);
  }
  g.add(
    part(T, s.cone, m.dark, [0, 0, 0], [0.16 * size, 0.12 * size, 0.16 * size], [Math.PI, 0, 0]),
  );
  return g;
}

/** A dot light (a lamp, an engine's flame or a warning) at points set per frame. */
function lights(ctx: KindContext, n: number, colour: string, size: number) {
  return makeDots(ctx, {
    positions: new Float32Array(n * 3),
    born: new Float32Array(n).fill(-1),
    colour,
    colourB: "#ffffff",
    size,
    minPx: 2,
    maxPx: 12,
    gain: 2,
    twinkle: 0.3,
  });
}

/** Propellant moving along lines, pulses running from each line's first point to its last, each
 * line lit over its own share of the story. */
function transfer(
  ctx: KindContext,
  lines: { points: THREE.Vector3[]; born: number; dies: number }[],
  colour: string,
) {
  return makeRibbons(
    ctx,
    lines.map((l, i) => ({ ...l, seed: i * 0.31 })),
    { colour, pulse: "#ffffff", width: 1.8, pulses: 3, speed: 0.9, base: 0.35 },
  );
}

/** A ship's call at a port: in from far off, docked, then away again. */
interface Call {
  ship: THREE.Object3D;
  /** Where its centre sits while docked. */
  port: THREE.Vector3;
  /** Its nose's heading while docked (its own +x). */
  nose: THREE.Vector3;
  /** Where it comes in from (a unit vector from the port) and over what share of the story; a ship
   * with none starts the story docked. */
  from?: THREE.Vector3;
  arrive?: [number, number];
  /** Where it leaves for, and over what share of the story; a ship with none stays. */
  to?: THREE.Vector3;
  leave?: [number, number];
  /** How far its engine sits behind its centre. */
  tail: number;
}

/** How far out a call starts and ends: about the edge of the opening frame. */
const FAR = 1.6;

/**
 * Ships calling at a port, each a function of the story's progress alone: it coasts in nose first,
 * slowing to a stop at its port, its docking lamp blinking; when it leaves it turns to its heading
 * and burns, speeding up as it goes, and shrinks away once far off rather than vanishing.
 */
function makeCalls(ctx: KindContext, group: THREE.Group, calls: Call[]) {
  const T = ctx.three;
  const X = new T.Vector3(1, 0, 0);
  const heading = (v: THREE.Vector3) =>
    new T.Quaternion().setFromUnitVectors(X, v.clone().normalize());
  const rows = calls.map((c) => {
    group.add(c.ship);
    return {
      ...c,
      qIn: c.from ? heading(c.from.clone().negate()) : undefined,
      qDock: heading(c.nose),
      qOut: c.to ? heading(c.to) : undefined,
      show: grower(c.ship),
    };
  });
  const flames = lights(ctx, calls.length, "#ffc27a", 0.07);
  const lamps = lights(ctx, calls.length, ctx.colour, 0.035);
  group.add(flames.points, lamps.points);
  const at = new T.Vector3();
  return {
    update(time: number, p: number, px: number) {
      rows.forEach((c, i) => {
        const s = c.ship;
        s.position.copy(c.port);
        s.quaternion.copy(c.qDock);
        let shown = 1;
        let burn = 0;
        let lamp = 0;
        if (c.arrive && c.from && c.qIn) {
          const a = ramp(p, c.arrive[0], c.arrive[1]);
          s.position.addScaledVector(c.from, FAR * (1 - a) * (1 - a));
          s.quaternion.slerpQuaternions(c.qIn, c.qDock, ramp(a, 0.6, 1));
          shown = ramp(a, 0, 0.12);
          lamp = shown * (1 - ramp(a, 0.97, 1)) * (0.5 + 0.5 * Math.sin(time * 7 + i));
        }
        if (c.leave && c.to && c.qOut) {
          const l = ramp(p, c.leave[0], c.leave[1]);
          if (l > 0) {
            s.quaternion.slerpQuaternions(c.qDock, c.qOut, ramp(l, 0, 0.2));
            s.position.addScaledVector(c.to, FAR * ramp(l, 0.15, 1) ** 2);
            shown *= 1 - ramp(l, 0.75, 1);
            burn = ramp(l, 0.12, 0.22);
          }
        }
        c.show(shown);
        at.set(-c.tail, 0, 0).applyQuaternion(s.quaternion).add(s.position);
        flames.move(i, at.x, at.y, at.z);
        flames.setOn(i, burn * shown * (0.8 + 0.2 * Math.sin(time * 23 + i * 3)));
        at.set(c.tail, 0, 0).applyQuaternion(s.quaternion).add(s.position);
        lamps.move(i, at.x, at.y, at.z);
        lamps.setOn(i, lamp);
      });
      flames.update(time, px);
      lamps.update(time, px);
    },
    dispose() {
      flames.dispose();
      lamps.dispose();
    },
  };
}

/** A lander turned to lie along +x, its top (where it docks) as its nose. */
function landerAlongX(T: typeof THREE, s: Shapes, m: Materials, size: number) {
  const g = new T.Group();
  const l = makeLander(T, s, m, size);
  l.rotation.z = -Math.PI / 2;
  l.position.x = -0.2 * size;
  g.add(l);
  return g;
}

/** A depot standing up the frame's y, at a share of its size. */
function depotAt(ctx: KindContext, s: Shapes, m: Materials, x: number, y: number, size: number) {
  const d = makeDepot(ctx, s, m);
  d.position.set(x, y, 0);
  d.scale.setScalar(size);
  return d;
}

const BUILDS: Record<WorkshopMotif, (env: Env) => Workshop> = {
  assembly({ ctx, s, m, bag }) {
    const T = ctx.three;
    const group = new T.Group();
    // Nodes on a grid; struts along every edge, ordered by distance from the first corner so the
    // lattice spreads out from it one strut at a time.
    const NX = 7;
    const NY = 3;
    const NZ = 4;
    const L = 0.15;
    const node = (i: number, j: number, k: number) =>
      new T.Vector3((i - (NX - 1) / 2) * L, (j - (NY - 1) / 2) * L, (k - (NZ - 1) / 2) * L);
    const struts: { a: THREE.Vector3; b: THREE.Vector3; dir: THREE.Vector3; d: number }[] = [];
    const corner = node(0, 0, 0);
    for (let i = 0; i < NX; i++)
      for (let j = 0; j < NY; j++)
        for (let k = 0; k < NZ; k++) {
          const a = node(i, j, k);
          const ends = [
            i + 1 < NX ? node(i + 1, j, k) : undefined,
            j + 1 < NY ? node(i, j + 1, k) : undefined,
            k + 1 < NZ ? node(i, j, k + 1) : undefined,
          ];
          for (const b of ends)
            if (b)
              struts.push({
                a,
                b,
                dir: b.clone().sub(a).normalize(),
                d: a.clone().add(b).multiplyScalar(0.5).distanceTo(corner),
              });
        }
    struts.sort((x, y) => x.d - y.d);
    const n = struts.length;
    const mesh = new T.InstancedMesh(s.box, m.hull, n);
    const mat4 = new T.Matrix4();
    const q = new T.Quaternion();
    const Y = new T.Vector3(0, 1, 0);
    struts.forEach(({ a, b, dir }, i) => {
      // Each strut's own y runs from its first node to its second, so it grows out from the first.
      q.setFromUnitVectors(Y, dir);
      mesh.setMatrixAt(
        i,
        mat4.compose(a.clone().add(b).multiplyScalar(0.5), q, new T.Vector3(0.012, L, 0.012)),
      );
    });
    group.add(mesh);
    bag.add({ dispose: () => mesh.dispose() });
    const strutGrow = growable(T, mesh, -0.5);
    // The robots: small boxes crawling along the struts just laid, each with a lamp, and a spark at
    // the end being joined.
    const BOTS = 5;
    const bots = new T.InstancedMesh(s.box, m.dark, BOTS);
    group.add(bots);
    bag.add({ dispose: () => bots.dispose() });
    const lights = makeDots(ctx, {
      positions: new Float32Array(BOTS * 2 * 3),
      born: new Float32Array(BOTS * 2).fill(-1),
      colour: ctx.colour,
      colourB: "#fff2d0",
      size: 0.03,
      minPx: 2,
      maxPx: 8,
      gain: 2,
      twinkle: 0.8,
    });
    group.add(lights.points);
    const at = new T.Vector3();
    const sz = new T.Vector3(0.045, 0.03, 0.03);
    return {
      group,
      update(time, p, px) {
        // A few struts at the start, the whole lattice by the time the camera pulls away.
        const laid = mix(6, n, ramp(p, 0, 0.32) ** 1.2);
        for (let i = 0; i < n; i++) strutGrow.set(i, ramp(laid - i, 0, 1));
        const working = 1 - ramp(laid, n - 0.5, n);
        for (let k = 0; k < BOTS; k++) {
          // Bot k works the strut k places behind the front, crawling along it as it goes.
          const i = Math.max(0, Math.min(n - 1, Math.floor(laid) - k * 3));
          const st = struts[i] as (typeof struts)[number];
          const u = 0.5 + 0.45 * Math.sin(time * (0.6 + k * 0.13) + k);
          at.copy(st.a).lerp(st.b, u * Math.min(1, ramp(laid - i, 0, 1)));
          q.setFromUnitVectors(Y, st.dir);
          bots.setMatrixAt(k, mat4.compose(at, q, sz));
          lights.move(k * 2, at.x, at.y + 0.02, at.z);
          lights.move(k * 2 + 1, st.b.x, st.b.y, st.b.z);
          lights.setOn(k * 2, working);
          lights.setOn(k * 2 + 1, working * (0.4 + 0.6 * Math.max(0, Math.sin(time * 9 + k * 2))));
        }
        bots.instanceMatrix.needsUpdate = true;
        lights.update(time, px);
      },
      dispose() {
        lights.dispose();
      },
    };
  },

  film({ ctx, s, m }) {
    const T = ctx.three;
    const group = new T.Group();
    // The boom along x, the drum of film at its back end, the cutter at its front.
    const L = 1.1;
    const x0 = -L / 2;
    const x1 = L / 2;
    group.add(part(T, s.box, m.dark, [0, -0.05, 0], [L, 0.02, 0.02]));
    group.add(part(T, s.cyl, m.hull, [x0, 0, 0], [0.16, 0.26, 0.16], [Math.PI / 2, 0, 0]));
    group.add(part(T, s.cyl, m.film, [x0, 0, 0], [0.13, 0.24, 0.13], [Math.PI / 2, 0, 0]));
    for (let i = 1; i < 5; i++)
      group.add(
        part(
          T,
          s.cyl,
          m.dark,
          [x0 + (i / 5) * L, -0.02, 0],
          [0.03, 0.26, 0.03],
          [Math.PI / 2, 0, 0],
        ),
      );
    // The ribbon: a strip of film running from the drum to the cutter, the film's travel shown by
    // light running along it.
    const strip = part(T, s.box, m.film, [0, 0, 0], [L, 0.003, 0.22]);
    group.add(strip);
    group.add(part(T, s.box, m.hull, [x1 + 0.03, 0, 0], [0.06, 0.06, 0.28]));
    const shine = makeRibbons(
      ctx,
      [-0.07, 0, 0.07].map((z, i) => ({
        points: [new T.Vector3(x0, 0.004, z), new T.Vector3(x1, 0.004, z)],
        seed: i * 0.3,
      })),
      { colour: "#ffe6a8", pulse: "#fffaf0", width: 1.2, pulses: 4, speed: 0.35, base: 0.25 },
    );
    group.add(shine.mesh);
    const spark = makeDots(ctx, {
      positions: [x1 + 0.03, 0.04, 0],
      born: [-1],
      colour: "#fff6e0",
      colourB: ctx.colour,
      size: 0.05,
      minPx: 3,
      maxPx: 10,
      gain: 2.2,
      twinkle: 0.9,
    });
    group.add(spark.points);
    // The cut lengths, folded: collectors gathering in a row beyond the cutter, each unfolding
    // from the cutter's edge.
    const ROW = 7;
    const made = Array.from({ length: ROW }, (_, i) => {
      const c = makeCollector(ctx, s, m);
      c.scale.setScalar(0.3);
      c.position.set(x1 + 0.25 + (i % 4) * 0.34, -0.12 - Math.floor(i / 4) * 0.34, 0.25);
      c.rotation.set(0.5, 0.3, 0);
      group.add(c);
      return grower(c);
    });
    return {
      group,
      update(time, p, px) {
        const nc = mix(1, ROW, ramp(p, 0.02, 0.32));
        made.forEach((g, i) => {
          g(ramp(nc - i, 0, 1));
        });
        shine.update(time);
        spark.update(time, px);
      },
      dispose() {
        shine.dispose();
        spark.dispose();
      },
    };
  },

  shop({ ctx, s, m, bag }) {
    const T = ctx.three;
    const group = new T.Group();
    // The shop: a pressurised module, a furnace behind it, the lathe's spindle out front.
    group.add(part(T, s.cyl, m.hull, [0, 0, 0], [0.26, 0.6, 0.26], [0, 0, Math.PI / 2]));
    group.add(part(T, s.ball, m.hull, [-0.32, 0, 0], [0.3, 0.3, 0.3]));
    group.add(part(T, s.cyl, m.dark, [0.42, 0, 0], [0.05, 0.28, 0.05], [0, 0, Math.PI / 2]));
    group.add(part(T, s.box, m.radiator, [0, 0.28, 0], [0.5, 0.004, 0.2]));
    for (const z of [-1, 1])
      group.add(part(T, s.box, m.panel, [0, 0, z * 0.42], [0.36, 0.004, 0.5]));
    const glowAt = new T.Vector3(0.58, 0, 0);
    const spark = makeDots(ctx, {
      positions: [glowAt.x, glowAt.y, glowAt.z, -0.32, 0, 0.16],
      born: [-1, -1],
      colour: "#fff2d0",
      colourB: "#ff9a4a",
      size: 0.06,
      minPx: 3,
      maxPx: 12,
      gain: 2.2,
      twinkle: 0.9,
    });
    group.add(spark.points);
    // Metal and glass in from the Moon: grey ingots and pale glass slugs arriving at the furnace.
    const feed = makeFlow(ctx, {
      count: 120,
      colour: "#b9c2cc",
      colourB: "#cfefff",
      size: 0.02,
      minPx: 1.6,
      maxPx: 5,
      rate: 0.05,
      width: 0.02,
      seed: 141,
      packets: 6,
      gain: 1.4,
    });
    feed.from.set(-1.9, 0.9, -0.6);
    feed.to.set(-0.4, 0.05, 0);
    feed.bend.set(0, 0.2, 0);
    feed.on.value = 1;
    group.add(feed.points);
    // The racks: bearings (polished balls) in a tray, and mirrors (gold discs) on a rack.
    const BALLS = 24;
    const balls = new T.InstancedMesh(s.ball, m.tank, BALLS);
    const MIRRORS = 10;
    const mirrors = new T.InstancedMesh(s.cyl, m.film, MIRRORS);
    const mat4 = new T.Matrix4();
    const q = new T.Quaternion();
    for (let i = 0; i < BALLS; i++)
      balls.setMatrixAt(
        i,
        mat4.compose(
          new T.Vector3(0.1 + (i % 6) * 0.07, -0.22, -0.12 + Math.floor(i / 6) * 0.07),
          q,
          new T.Vector3(0.05, 0.05, 0.05),
        ),
      );
    q.setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2);
    for (let i = 0; i < MIRRORS; i++)
      mirrors.setMatrixAt(
        i,
        mat4.compose(
          new T.Vector3(-0.18 + (i % 5) * 0.11, -0.3, 0.2 + Math.floor(i / 5) * 0.03),
          q,
          new T.Vector3(0.09, 0.008, 0.09),
        ),
      );
    group.add(balls, mirrors);
    bag.add({ dispose: () => balls.dispose() });
    bag.add({ dispose: () => mirrors.dispose() });
    const ballGrow = growable(T, balls);
    const mirrorGrow = growable(T, mirrors);
    // The finished parts going out to the tugs that carry them, glinting.
    const out = makeFlow(ctx, {
      count: 160,
      colour: "#f4f8ff",
      colourB: "#ffd98a",
      size: 0.015,
      minPx: 1.4,
      maxPx: 4,
      rate: 0.04,
      width: 0.03,
      seed: 142,
      packets: 8,
      gain: 1.3,
      glint: 3,
    });
    out.from.set(0.2, -0.3, 0.1);
    out.to.set(1.6, -1.2, 0.9);
    out.bend.set(0, -0.2, 0);
    group.add(out.points);
    return {
      group,
      update(time, p, px) {
        const nb = mix(2, BALLS, ramp(p, 0.02, 0.32));
        for (let i = 0; i < BALLS; i++) ballGrow.set(i, ramp(nb - i, 0, 1));
        const nm = MIRRORS * ramp(p, 0.06, 0.32);
        for (let i = 0; i < MIRRORS; i++) mirrorGrow.set(i, ramp(nm - i, 0, 1));
        out.on.value = ramp(p, 0.1, 0.25);
        for (const x of [spark, feed, out]) x.update(time, px);
      },
      dispose() {
        for (const x of [spark, feed, out]) x.dispose();
      },
    };
  },

  factory({ ctx, s, m }) {
    const T = ctx.three;
    const group = new T.Group();
    // A free flyer: two modules end to end, wings, a radiator, and the capsule port at its nose,
    // which faces the Earth.
    group.add(part(T, s.cyl, m.hull, [0, 0.1, 0], [0.2, 0.5, 0.2]));
    group.add(part(T, s.cyl, m.hull, [0, 0.45, 0], [0.16, 0.25, 0.16]));
    group.add(part(T, s.box, m.dark, [0, 0.2, 0], [1.3, 0.02, 0.02]));
    for (const x of [-0.45, 0.45])
      group.add(part(T, s.box, m.panel, [x, 0.2, 0], [0.36, 0.004, 0.32], [0, 0, 0]));
    group.add(part(T, s.box, m.radiator, [0, 0.42, 0.16], [0.18, 0.2, 0.004]));
    group.add(part(T, s.cyl, m.dark, [0, -0.17, 0], [0.12, 0.05, 0.12]));
    const windows = makeDots(ctx, {
      positions: [0.1, 0.1, 0.1, -0.1, 0.18, 0.1, 0.08, 0.45, 0.08],
      born: [-1, -1, -1],
      colour: "#ffe2a8",
      colourB: ctx.colour,
      size: 0.04,
      minPx: 2,
      maxPx: 8,
      gain: 1.8,
      twinkle: 0.3,
    });
    group.add(windows.points);
    // The capsule: a blunt cone, heat shield down. The first leaves early in the story, dropping
    // away toward the Earth, and the next is brought up to the port behind it.
    const capsule = () => {
      const c = new T.Group();
      c.add(part(T, s.cone, m.hull, [0, 0.06, 0], [0.16, 0.14, 0.16]));
      c.add(part(T, s.cyl, m.dark, [0, -0.02, 0], [0.17, 0.03, 0.17]));
      group.add(c);
      return c;
    };
    const first = capsule();
    const next = capsule();
    const nextGrow = grower(next);
    const port = new T.Vector3(0, -0.27, 0);
    return {
      group,
      update(time, p, px) {
        const go = ramp(p, 0.06, 0.24);
        first.position.set(port.x + 0.1 * go, port.y - 2.4 * go * go, port.z);
        first.rotation.z = 0.5 * go;
        // Far below by then, it shrinks away rather than vanishing.
        first.scale.setScalar(Math.max(1e-4, 1 - ramp(go, 0.8, 1)));
        nextGrow(ramp(p, 0.22, 0.32));
        next.position.set(port.x, port.y - 0.3 * (1 - ramp(p, 0.22, 0.32)), port.z);
        windows.update(time, px);
      },
      dispose() {
        windows.dispose();
      },
    };
  },
  dock({ ctx, s, m, toward }) {
    const T = ctx.three;
    const group = new T.Group();
    group.add(depotAt(ctx, s, m, 0, 0.12, 0.8));
    const calls = makeCalls(ctx, group, [
      // A tanker comes in along the orbit, fills the depot, and goes back for more.
      {
        ship: makeShip(T, s, m, 0.5, 3),
        port: new T.Vector3(0.44, 0.2, 0),
        nose: new T.Vector3(-1, 0, 0),
        from: new T.Vector3(1, 0.2, 0.15).normalize(),
        arrive: [0, 0.11],
        to: new T.Vector3(1, 0.35, -0.1).normalize(),
        leave: [0.34, 0.5],
        tail: 0.3,
      },
      // A lander waits across from it, fills from the depot, and leaves for the Moon.
      {
        ship: landerAlongX(T, s, m, 0.45),
        port: new T.Vector3(-0.37, 0.2, 0),
        nose: new T.Vector3(1, 0, 0),
        to: toward,
        leave: [0.26, 0.42],
        tail: 0.1,
      },
    ]);
    const V = (x: number, y: number, z = 0) => new T.Vector3(x, y, z);
    const flows = transfer(
      ctx,
      [
        {
          points: [V(0.19, 0.2, 0.01), V(0, 0.2, 0.01), V(0, -0.06, 0.01)],
          born: 0.11,
          dies: 0.22,
        },
        {
          points: [V(0, -0.06, -0.01), V(0, 0.2, -0.01), V(-0.2, 0.2, -0.01)],
          born: 0.17,
          dies: 0.27,
        },
      ],
      "#bfe6ff",
    );
    group.add(flows.mesh);
    return {
      group,
      update(time, p, px) {
        calls.update(time, p, px);
        flows.built.value = p;
        flows.update(time);
      },
      dispose() {
        calls.dispose();
        flows.dispose();
      },
    };
  },

  fill({ ctx, s, m, bag }) {
    const T = ctx.three;
    const group = new T.Group();
    // Three depots in a row, each with a gauge beside it that steps up as each quarter's contracts
    // come due and a tanker delivers them. The amounts differ by depot, as contracts do.
    const XS = [-0.44, 0, 0.44];
    const DUE = [0.06, 0.125, 0.19, 0.255];
    const SHARE = [
      [0.3, 0.2, 0.25, 0.25],
      [0.15, 0.35, 0.2, 0.3],
      [0.25, 0.3, 0.2, 0.2],
    ];
    const GH = 0.4;
    const level = bag.add(
      new T.MeshBasicMaterial({ color: new T.Color(ctx.colour).multiplyScalar(1.6) }),
    );
    const gauges = XS.map((x) => {
      group.add(depotAt(ctx, s, m, x, 0, 0.5));
      group.add(part(T, s.box, m.dark, [x + 0.14, -0.06, 0], [0.04, GH + 0.03, 0.012]));
      const bar = part(T, s.box, level, [x + 0.14, -0.06, 0.007], [0.026, GH, 0.004]);
      group.add(bar);
      return grower(bar, "y", -0.5);
    });
    // A lamp for each quarter, lit as it comes due.
    const quarters = lights(ctx, 4, ctx.colour, 0.04);
    DUE.forEach((_, q) => {
      quarters.move(q, -0.24 + q * 0.16, 0.36, 0.05);
    });
    group.add(quarters.points);
    // One tanker a quarter, in from behind along the orbit to a spot above the row, and on.
    const spot = new T.Vector3(0, 0.6, 0);
    const calls = makeCalls(
      ctx,
      group,
      DUE.map((due) => ({
        ship: makeShip(T, s, m, 0.42, 3),
        port: spot,
        nose: new T.Vector3(1, 0, 0),
        from: new T.Vector3(-1, 0.25, 0).normalize(),
        arrive: [due - 0.045, due - 0.005] as [number, number],
        to: new T.Vector3(1, 0.25, 0).normalize(),
        leave: [due + 0.025, due + 0.06] as [number, number],
        tail: 0.25,
      })),
    );
    const flows = transfer(
      ctx,
      DUE.flatMap((due) =>
        XS.map((x) => ({
          points: [
            new T.Vector3(0, 0.56, 0),
            new T.Vector3(x * 0.9, 0.3, 0.17),
            new T.Vector3(x, 0.05, 0.08),
          ],
          born: due,
          dies: due + 0.025,
        })),
      ),
      ctx.colour,
    );
    group.add(flows.mesh);
    return {
      group,
      update(time, p, px) {
        gauges.forEach((g, d) => {
          let k = 0.04;
          DUE.forEach((due, q) => {
            k += (SHARE[d]?.[q] ?? 0) * 0.92 * ramp(p, due, due + 0.025);
          });
          g(k);
        });
        DUE.forEach((due, q) => {
          quarters.setOn(q, ramp(p, due - 0.01, due + 0.01));
        });
        quarters.update(time, px);
        calls.update(time, p, px);
        flows.built.value = p;
        flows.update(time);
      },
      dispose() {
        quarters.dispose();
        calls.dispose();
        flows.dispose();
      },
    };
  },

  shuttle({ ctx, s, m, toward }) {
    const T = ctx.three;
    const group = new T.Group();
    group.add(depotAt(ctx, s, m, 0, 0.1, 0.8));
    const port = new T.Vector3(0.44, 0.18, 0);
    const west = new T.Vector3(-1, 0, 0);
    // One tug leaves full for the Moon; the next comes back from it with lunar oxygen and takes
    // its place at the port.
    const calls = makeCalls(ctx, group, [
      {
        ship: makeShip(T, s, m, 0.5, 2),
        port,
        nose: west,
        to: toward,
        leave: [0.05, 0.22],
        tail: 0.3,
      },
      {
        ship: makeShip(T, s, m, 0.5, 2),
        port,
        nose: west,
        from: toward
          .clone()
          .add(new T.Vector3(0, 0.6, 0))
          .normalize(),
        arrive: [0.14, 0.3],
        tail: 0.3,
      },
    ]);
    const V = (x: number, y: number, z = 0) => new T.Vector3(x, y, z);
    const flows = transfer(
      ctx,
      [
        { points: [V(0, -0.06), V(0, 0.18), V(0.19, 0.18)], born: -1, dies: 0.05 },
        { points: [V(0.19, 0.18), V(0, 0.18), V(0, -0.06)], born: 0.3, dies: 0.42 },
      ],
      "#bfe6ff",
    );
    // The lane out to the Moon, faint, the way both tugs go.
    const lane = makeRibbons(
      ctx,
      [0, 1].map((k) => ({
        points: [port.clone(), port.clone().addScaledVector(toward, 2.4)],
        seed: k * 0.5,
      })),
      { colour: "#9fc4ff", pulse: "#e8f2ff", width: 1, pulses: 2, speed: 0.25, base: 0.18 },
    );
    group.add(flows.mesh, lane.mesh);
    return {
      group,
      update(time, p, px) {
        calls.update(time, p, px);
        flows.built.value = p;
        flows.update(time);
        lane.update(time);
      },
      dispose() {
        calls.dispose();
        flows.dispose();
        lane.dispose();
      },
    };
  },

  trade({ ctx, s, m, toward }) {
    const T = ctx.three;
    const group = new T.Group();
    group.add(depotAt(ctx, s, m, 0, 0.1, 0.8));
    // A tanker in from the Moon sells its propellant to the depot; a ship docked across buys some
    // and leaves to climb to another orbit; the tanker goes back for more.
    const calls = makeCalls(ctx, group, [
      {
        ship: makeShip(T, s, m, 0.55, 3),
        port: new T.Vector3(0.46, 0.18, 0),
        nose: new T.Vector3(-1, 0, 0),
        from: toward
          .clone()
          .add(new T.Vector3(0, 0.5, 0))
          .normalize(),
        arrive: [0, 0.12],
        to: toward,
        leave: [0.33, 0.48],
        tail: 0.33,
      },
      {
        ship: makeShip(T, s, m, 0.36, 1),
        port: new T.Vector3(-0.36, 0.18, 0),
        nose: new T.Vector3(1, 0, 0),
        to: new T.Vector3(-0.55, 0.8, 0.2).normalize(),
        leave: [0.26, 0.42],
        tail: 0.22,
      },
    ]);
    const V = (x: number, y: number, z = 0) => new T.Vector3(x, y, z);
    const bought = transfer(
      ctx,
      [
        {
          points: [V(0.18, 0.18, 0.01), V(0, 0.18, 0.01), V(0, -0.06, 0.01)],
          born: 0.12,
          dies: 0.22,
        },
      ],
      "#bfe6ff",
    );
    const sold = transfer(
      ctx,
      [
        {
          points: [V(0, -0.06, -0.01), V(0, 0.18, -0.01), V(-0.18, 0.18, -0.01)],
          born: 0.17,
          dies: 0.27,
        },
      ],
      "#ffd59a",
    );
    group.add(bought.mesh, sold.mesh);
    return {
      group,
      update(time, p, px) {
        calls.update(time, p, px);
        for (const f of [bought, sold]) {
          f.built.value = p;
          f.update(time);
        }
      },
      dispose() {
        calls.dispose();
        bought.dispose();
        sold.dispose();
      },
    };
  },

  traffic({ ctx, s, m }) {
    const T = ctx.three;
    const group = new T.Group();
    // Two tracks that cross: a working satellite on one, a fragment on the other, due to pass close
    // where they cross. The satellite burns to raise its track and they pass clear; a warning burns
    // round the crossing as they near. Other tracks fill the sky behind.
    const dA = new T.Vector3(1, 0.08, -0.12).normalize();
    const dB = new T.Vector3(-0.75, 0.3, 0.55).normalize();
    const RAISE = 0.15;
    const line = (d: THREE.Vector3, lift: number) =>
      Array.from({ length: 19 }, (_, i) =>
        new T.Vector3(0, lift, 0).addScaledVector(d, -1.8 + i * 0.2),
      );
    const risky = makeRibbons(
      ctx,
      [
        { points: line(dA, 0), born: -1, dies: 0.12 },
        { points: line(dA, RAISE), born: 0.08 },
        { points: line(dB, 0), born: -1 },
      ],
      { colour: "#ff7a4a", pulse: "#ffe0c8", width: 1.4, pulses: 1, speed: 0.05, base: 0.4 },
    );
    const r = rng(23);
    const BG = 14;
    const bgDir: THREE.Vector3[] = [];
    const bgAt: THREE.Vector3[] = [];
    const others = makeRibbons(
      ctx,
      Array.from({ length: BG }, (_, i) => {
        const d = new T.Vector3(r() * 2 - 1, (r() * 2 - 1) * 0.4, (r() * 2 - 1) * 0.5).normalize();
        const at = new T.Vector3((r() * 2 - 1) * 0.8, (r() * 2 - 1) * 0.6, -0.25 - r() * 0.6);
        bgDir.push(d);
        bgAt.push(at);
        return {
          points: [at.clone().addScaledVector(d, -2), at.clone().addScaledVector(d, 2)],
          born: (i / BG) * 0.3,
          seed: r(),
        };
      }),
      { colour: "#ff9a6a", pulse: "#ffe0c8", width: 0.9, pulses: 1, speed: 0.02, base: 0.14 },
    );
    const warn = makeRibbons(
      ctx,
      [
        {
          points: Array.from({ length: 41 }, (_, k) => {
            const a = (k / 40) * Math.PI * 2;
            return new T.Vector3(Math.cos(a) * 0.16, Math.sin(a) * 0.16 + RAISE * 0.5, 0);
          }),
        },
      ],
      { colour: "#ff3a2a", pulse: "#ffffff", width: 2, pulses: 2, speed: 0.6, base: 0.7 },
    );
    group.add(risky.mesh, others.mesh, warn.mesh);
    // The satellite: a box with its two wings; the fragment: three shards turning.
    const sat = new T.Group();
    sat.add(part(T, s.box, m.hull, [0, 0, 0], [0.1, 0.08, 0.08]));
    for (const x of [-1, 1])
      sat.add(part(T, s.box, m.panel, [x * 0.17, 0, 0], [0.22, 0.004, 0.08]));
    sat.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), dA);
    const frag = new T.Group();
    for (let k = 0; k < 3; k++)
      frag.add(
        part(
          T,
          s.box,
          m.dark,
          [k * 0.04 - 0.04, (k % 2) * 0.03, 0],
          [0.05, 0.03, 0.02],
          [k, k * 2, 0],
        ),
      );
    group.add(sat, frag);
    // Lamps: the satellite's burn, then a dot on each background track's own object.
    const burn = lights(ctx, 1, "#ffc27a", 0.06);
    const dots = lights(ctx, BG, "#ffd0b0", 0.025);
    group.add(burn.points, dots.points);
    return {
      group,
      update(time, p, px) {
        // Both reach the crossing at 0.16; the satellite's burn, 0.06 to 0.1, lifts it clear.
        const u = -1.3 + 2.6 * ramp(p, 0, 0.32);
        const lift = RAISE * ramp(p, 0.06, 0.1);
        sat.position.copy(dA).multiplyScalar(u);
        sat.position.y += lift;
        frag.position.copy(dB).multiplyScalar(u * 0.9);
        frag.rotation.set(time * 1.3, time * 0.9, p * 6);
        const k = ramp(p, 0.055, 0.065) * (1 - ramp(p, 0.095, 0.105));
        burn.move(
          0,
          sat.position.x - dA.x * 0.07,
          sat.position.y - dA.y * 0.07,
          sat.position.z - dA.z * 0.07,
        );
        burn.setOn(0, k);
        burn.update(time, px);
        const near = sat.position.distanceTo(frag.position);
        warn.on.value = (1 - ramp(near, 0.25, 0.9)) * (0.65 + 0.35 * Math.sin(time * 8));
        warn.update(time);
        risky.built.value = p;
        risky.on.value = 0.6 + 0.4 * (1 - ramp(near, 0.25, 0.9));
        risky.update(time);
        others.built.value = p;
        others.update(time);
        for (let i = 0; i < BG; i++) {
          const d = bgDir[i] as THREE.Vector3;
          const a = bgAt[i] as THREE.Vector3;
          const t = ((i * 0.37 + p * 1.5) % 1) * 3.6 - 1.8;
          dots.move(i, a.x + d.x * t, a.y + d.y * t, a.z + d.z * t);
          // Each fades in and out at its track's ends, and shows once its track does.
          dots.setOn(
            i,
            Math.min(1, (1.8 - Math.abs(t)) * 4) * ramp(p, (i / BG) * 0.3, (i / BG) * 0.3 + 0.03),
          );
        }
        dots.update(time, px);
      },
      dispose() {
        for (const x of [risky, others, warn]) x.dispose();
        burn.dispose();
        dots.dispose();
      },
    };
  },

  capture({ ctx, s, m }) {
    const T = ctx.three;
    const group = new T.Group();
    // Everything that leaves together once caught rides in one group.
    const stack = new T.Group();
    group.add(stack);
    // A dead satellite, tumbling, one wing bent back.
    const dead = new T.Group();
    dead.add(part(T, s.box, m.dark, [0, 0, 0], [0.16, 0.12, 0.12]));
    dead.add(part(T, s.box, m.panel, [0.21, 0, 0], [0.26, 0.004, 0.11], [0.5, 0, 0]));
    dead.add(part(T, s.box, m.panel, [-0.18, 0.04, 0], [0.2, 0.004, 0.11], [-0.2, 0, 0.6]));
    dead.add(part(T, s.cyl, m.hull, [0, 0.09, 0], [0.03, 0.07, 0.03]));
    dead.position.set(-0.14, 0, 0);
    stack.add(dead);
    // The tug comes in and holds station beside it; its arm reaches out and takes hold.
    const calls = makeCalls(ctx, stack, [
      {
        ship: makeShip(T, s, m, 0.42, 2),
        port: new T.Vector3(0.34, 0, 0),
        nose: new T.Vector3(-1, 0, 0),
        from: new T.Vector3(1, 0.35, 0.2).normalize(),
        arrive: [0, 0.13],
        tail: 0.25,
      },
    ]);
    const tip = 0.13;
    const reach = 0.19;
    const arm = part(T, s.box, m.hull, [tip - reach / 2, 0, 0], [reach, 0.018, 0.018]);
    stack.add(arm);
    const armGrow = grower(arm, "x", 0.5);
    const lamps = lights(ctx, 1, ctx.colour, 0.04);
    stack.add(lamps.points);
    const flame = lights(ctx, 1, "#ffc27a", 0.09);
    flame.move(0, 0.6, 0, 0);
    stack.add(flame.points);
    return {
      group,
      update(time, p, px) {
        calls.update(time, p, px);
        const out = ramp(p, 0.12, 0.17);
        armGrow(out);
        const held = ramp(p, 0.17, 0.25);
        lamps.move(0, tip - reach * out, 0, 0);
        lamps.setOn(0, out * (held > 0 ? 1 : 0.5 + 0.5 * Math.sin(time * 7)));
        // Its tumble dies away once held: a wobble of shrinking size, so it rests where held.
        const amp = 0.55 * (1 - held);
        dead.rotation.set(
          amp * Math.sin(time * 0.7),
          amp * 0.6 * Math.sin(time * 0.53 + 1),
          0.3 + amp * 0.8 * Math.sin(time * 0.61 + 2),
        );
        // Then the tug burns against their motion, and the pair drops away toward the air.
        const k = ramp(p, 0.25, 0.42);
        stack.position.set(-0.25 * k * k, -1.5 * k * k, 0);
        stack.scale.setScalar(Math.max(1e-4, 1 - ramp(k, 0.8, 1)));
        flame.setOn(
          0,
          ramp(k, 0, 0.05) * (1 - ramp(k, 0.85, 1)) * (0.8 + 0.2 * Math.sin(time * 23)),
        );
        lamps.update(time, px);
        flame.update(time, px);
      },
      dispose() {
        calls.dispose();
        lamps.dispose();
        flame.dispose();
      },
    };
  },
  crosslinks({ ctx, s, m }) {
    const T = ctx.three;
    const group = new T.Group();
    const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
    // A satellite and its neighbours in the mesh: ahead of it and behind it on its own orbit, and
    // in the planes on either side, beyond it from the camera.
    const at = [
      V(0, 0, 0),
      V(0.95, 0.04, -0.1),
      V(-0.95, -0.04, 0.1),
      V(0.38, 0.06, -0.85),
      V(-0.42, -0.05, -0.8),
    ];
    for (const p of at) {
      const sat = new T.Group();
      sat.add(part(T, s.box, m.hull, [0, 0, 0], [0.1, 0.08, 0.08]));
      for (const x of [-1, 1])
        sat.add(part(T, s.box, m.panel, [x * 0.17, 0, 0], [0.22, 0.004, 0.08]));
      sat.add(part(T, s.ball, m.hull, [0, 0.06, 0], [0.04, 0.04, 0.04]));
      sat.position.copy(p);
      group.add(sat);
    }
    // Each beam is drawn out from the satellite that locks on to its partner: first the middle
    // one's, then the neighbours' to each other, then the beam down to the ground.
    const LINKS: [number, number, number][] = [
      [0, 1, 0.03],
      [0, 2, 0.08],
      [0, 3, 0.13],
      [0, 4, 0.18],
      [1, 3, 0.22],
      [2, 4, 0.26],
    ];
    // Sized for a unit in low orbit (0.018 Earth radii a unit at 1.07), the ground lies 3.9 below.
    const ground = V(0.15, -3.86, 0.3);
    const beams = [
      ...LINKS.map(([a, b, born]) => ({
        points: [at[a] as THREE.Vector3, at[b] as THREE.Vector3],
        born,
      })),
      { points: [at[0] as THREE.Vector3, ground], born: 0.3 },
    ].map(({ points, born }, i) => {
      const r = makeRibbons(ctx, [{ points, seed: i * 0.23 }], {
        colour: "#7ff0ff",
        pulse: ctx.colour,
        width: 1.5,
        pulses: 2,
        speed: 0.8,
        base: 0.55,
      });
      group.add(r.mesh);
      return { r, born };
    });
    // Each satellite's terminal lights when its first beam locks on.
    const first = at.map((_, i) =>
      i === 0 ? -1 : Math.min(...LINKS.filter(([a, b]) => a === i || b === i).map(([, , t]) => t)),
    );
    const lamps = lights(ctx, at.length, "#bff8ff", 0.04);
    at.forEach((p, i) => {
      lamps.move(i, p.x, p.y + 0.06, p.z);
    });
    group.add(lamps.points);
    return {
      group,
      update(time, p, px) {
        for (const { r, born } of beams) {
          r.reveal.value = 0.02 + ramp(p, born, born + 0.04);
          r.on.value = ramp(p, born - 0.005, born + 0.005);
          r.update(time);
        }
        first.forEach((t, i) => {
          lamps.setOn(i, ramp(p, t, t + 0.02));
        });
        lamps.update(time, px);
      },
      dispose() {
        for (const { r } of beams) r.dispose();
        lamps.dispose();
      },
    };
  },
};
