/**
 * The six ways off a world, for the launch kind. Each builds into a root group whose origin is the
 * world's centre (radius 1), around a launch site, and returns the camera's shots (in the root's
 * frame) and a per-frame update. `cadence` (0 to 1) is how often they launch; `p` the story's
 * progress, from the first unit to the full system.
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import {
  type Bag,
  growable,
  type Materials,
  makeCollector,
  makeRocket,
  makeStation,
  type Shapes,
} from "./craft.ts";
import { makeDriver, type Payload } from "./driver.ts";
import { grow, grower, ll, mix, ramp, type Shot } from "./kit.ts";
import { makeDots, makeFlow } from "./points.ts";
import { headAt, makeRibbons, pointAlong } from "./ribbons.ts";
import { makeWorld } from "./rock.ts";

export type Method = "rocket" | "mass-driver" | "tether" | "elevator" | "loop" | "sail";
export type WorldName = "earth" | "moon" | "mercury" | "asteroid";

export interface LaunchEnv {
  ctx: KindContext;
  s: Shapes;
  m: Materials;
  bag: Bag;
  root: THREE.Group;
  /** The site's frame in the root: up, east, north. */
  n: THREE.Vector3;
  e: THREE.Vector3;
  north: THREE.Vector3;
  cadence: number;
  world: WorldName;
  /** The Sun's direction, in the root's frame. */
  sun: THREE.Vector3;
  /** Rockets only: each climbs on a beam from a field of antennas beside the pads, which heats
   * its hydrogen, with no oxidiser aboard. */
  beam?: boolean;
  /** Rockets only: interceptors climbing toward an incoming body far out, each hit walking its
   * predicted track a little further off the Earth. */
  target?: boolean;
  /** Rockets only: each booster flies back after staging and lands on its pad. */
  land?: boolean;
  /** Mass drivers only: what the driver throws. */
  payload?: Payload;
  /** The Earth's direction in the root's frame, from another world. */
  home?: THREE.Vector3;
}

export interface Rig {
  shots: Shot[];
  /** A turn the camera rides with, in the root's frame, when the subject itself travels (a
   * tether's centre on its orbit), so it stays framed however long the scene runs. */
  ride?: THREE.Quaternion;
  update(time: number, p: number, pixel: number): void;
  dispose(): void;
}

/** Azimuth and elevation of a direction, for a shot. */
export function azel(v: THREE.Vector3): [number, number] {
  const u = v.clone().normalize();
  return [Math.atan2(u.z, u.x), Math.asin(Math.max(-1, Math.min(1, u.y)))];
}

function shot(at: number, d: number, dir: THREE.Vector3, target: THREE.Vector3): Shot {
  const [az, el] = azel(dir);
  return { at, d, az, el, target: [target.x, target.y, target.z] };
}

/** A point near the site: offsets east and north (radians) and height above the surface. */
function siteAt(env: LaunchEnv, dx: number, dy: number, h: number): THREE.Vector3 {
  return env.n
    .clone()
    .addScaledVector(env.e, dx)
    .addScaledVector(env.north, dy)
    .normalize()
    .multiplyScalar(1 + h);
}

/** Stand an object at a point on the surface, its +y along the local up. */
function standAt(env: LaunchEnv, obj: THREE.Object3D, p: THREE.Vector3, size: number) {
  const T = env.ctx.three;
  obj.position.copy(p);
  obj.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), p.clone().normalize());
  obj.scale.setScalar(size);
}

// --- Rockets ------------------------------------------------------------------------------------

/** The incoming body's radius, drawn far larger than life so it reads from the last shot. */
const BODY = 0.14;

function rocket(env: LaunchEnv): Rig {
  const { ctx, s, m, root, n, e, north, cadence } = env;
  const T = ctx.three;
  const beam = !!env.beam;
  const lines = 1 + Math.round(cadence * 22);
  const pads = Math.min(6, 1 + Math.round(cadence * 5));
  const padAt = (i: number) =>
    siteAt(env, (i % 3) * 0.018 - 0.018, Math.floor(i / 3) * 0.02, 0.0005);
  const comet = env.world === "asteroid";
  const target = !comet && !!env.target;
  const land = !!env.land;
  // Interceptors fly far out: to a comet from an asteroid depot, or from Earth to an incoming body.
  const far = comet || target;
  // The comet, or the incoming body: off to the east, where a body seen from above the site lies
  // across the frame from the Earth (seen from over the pole the two would stack top to bottom
  // and not both fit).
  const cometAt = target
    ? n.clone().multiplyScalar(1.5).addScaledVector(e, 6.8)
    : n.clone().multiplyScalar(2.5).addScaledVector(e, 7).addScaledVector(north, -2);
  const toEarth = cometAt.clone().negate().normalize();
  const paths: THREE.Vector3[][] = [];
  for (let i = 0; i < lines; i++) {
    const pad = padAt(i % pads);
    const pts: THREE.Vector3[] = [];
    if (far) {
      // Interceptors climb away and curve toward the comet; at a body they all strike its
      // Earth-facing side, each aimed closer to the planned point than the one before.
      const c1 = pad.clone().addScaledVector(pad.clone().normalize(), 1.2);
      const aim = target
        ? cometAt
            .clone()
            .addScaledVector(toEarth, BODY * 0.9)
            .addScaledVector(north, (((i * 0.37) % 1) - 0.5) * 0.16 * 0.72 ** i)
            .addScaledVector(n, (((i * 0.71) % 1) - 0.5) * 0.16 * 0.72 ** i)
        : cometAt.clone().addScaledVector(north, (i % 5) * 0.08 - 0.16);
      for (let k = 0; k <= 40; k++) {
        const u = k / 40;
        pts.push(
          pad
            .clone()
            .multiplyScalar((1 - u) ** 2)
            .addScaledVector(c1, 2 * u * (1 - u))
            .addScaledVector(aim, u * u),
        );
      }
    } else {
      // A gravity turn: straight up, then over toward the east, into orbit.
      const heading = (i * 0.618) % 1;
      const dir = e
        .clone()
        .multiplyScalar(Math.cos((heading - 0.5) * 0.9))
        .addScaledVector(north, Math.sin((heading - 0.5) * 0.9));
      const up = pad.clone().normalize();
      const H = 0.16 + 0.06 * ((i * 0.37) % 1);
      const theta = 0.9 + 0.5 * ((i * 0.53) % 1);
      for (let k = 0; k <= 48; k++) {
        const u = k / 48;
        const th = theta * u ** 1.8;
        const h = H * (1 - (1 - u) ** 2);
        pts.push(
          up
            .clone()
            .multiplyScalar(Math.cos(th))
            .addScaledVector(dir, Math.sin(th))
            .normalize()
            .multiplyScalar(1 + h),
        );
      }
    }
    paths.push(pts);
  }
  const travel = { rate: 0.04 + cadence * 0.05, trail: far ? 0.25 : 0.4, accel: 1.5 };
  const trails = makeRibbons(
    ctx,
    paths.map((points, i) => ({ points, born: i / lines, seed: (i * 0.618) % 1 })),
    // Hot hydrogen with no oxidiser burns no fuel: a paler, bluer plume than a chemical engine's.
    beam
      ? { colour: "#cfe6ff", pulse: "#f4faff", width: 1.5, pulses: 0, base: 0.8, travel }
      : { colour: "#ffcf9a", pulse: "#fff4e0", width: 1.5, pulses: 0, base: 0.9, travel },
  );
  root.add(trails.mesh);
  const flames = makeDots(ctx, {
    positions: new Float32Array(lines * 3),
    born: paths.map((_, i) => i / lines),
    colour: beam ? "#f2f8ff" : "#fff1d0",
    colourB: beam ? "#9fd8ff" : "#ffb35e",
    size: 0.006,
    minPx: 2.5,
    maxPx: 10,
    gain: 2.4,
    twinkle: 0.3,
  });
  root.add(flames.points);
  const fAttr = flames.points.geometry.getAttribute("position") as THREE.BufferAttribute;
  // Rockets waiting on their pads, and the pads in the record's colour. A pad is built, and its
  // rocket stood up on it, just before its first launch.
  const padGrow: ((k: number) => void)[] = [];
  for (let i = 0; i < pads; i++) {
    const r = makeRocket(ctx, s, m);
    standAt(env, r, padAt(i), 0.009);
    root.add(r);
    const pad = new T.Mesh(s.cyl, m.accent);
    standAt(env, pad, padAt(i), 1);
    pad.scale.set(0.006, 0.0003, 0.006);
    root.add(pad);
    const gp = grower(pad);
    const gr = grower(r);
    padGrow.push((k) => {
      gp(ramp(k, 0, 0.5));
      gr(ramp(k, 0.35, 1));
    });
  }
  const endView = target
    ? n.clone().addScaledVector(north, 0.15)
    : north.clone().multiplyScalar(0.75).addScaledVector(n, 0.6).addScaledVector(e, -0.15);
  const parts: RocketParts = { env, paths, lines, pads, padAt, travel, cometAt, toEarth, endView };
  // The parts only some records show, each built only when it is asked for.
  const extras: Extra[] = [];
  if (comet) extras.push(cometPart(parts));
  if (target) extras.push(targetPart(parts));
  if (land) extras.push(landPart(parts));
  if (beam) extras.push(beamPart(parts));

  const site = siteAt(env, 0, 0, 0.02);
  const pull = far ? 9 : 2.9;
  const shots = [
    shot(
      0,
      comet ? 0.14 : 0.55,
      north
        .clone()
        .multiplyScalar(0.7)
        .addScaledVector(n, comet ? 0.3 : 0.55)
        .addScaledVector(e, -0.35),
      comet ? site : beam ? siteAt(env, 0.012, -0.016, 0.025) : siteAt(env, 0.02, 0, 0.03),
    ),
    shot(
      0.35,
      0.6,
      north.clone().multiplyScalar(0.7).addScaledVector(n, 0.55).addScaledVector(e, -0.2),
      siteAt(env, 0.12, 0, 0.1),
    ),
    shot(
      1,
      pull,
      far
        ? endView
        : north.clone().multiplyScalar(0.55).addScaledVector(n, 0.7).addScaledVector(e, 0.2),
      far ? cometAt.clone().multiplyScalar(0.5) : n.clone().multiplyScalar(0.5),
    ),
  ];
  const tmp = new T.Vector3();
  return {
    shots,
    update(time, p, px) {
      // Launches join one at a time, each trail fading in as its first rocket climbs.
      const shown = lines * grow(p, 1 / lines);
      trails.built.value = shown / lines;
      trails.update(time);
      for (let i = 0; i < pads; i++) padGrow[i]?.(ramp(shown - i, -0.7, 0));
      for (let i = 0; i < lines; i++) {
        const seed = (i * 0.618) % 1;
        const h = headAt(time, seed, travel);
        pointAlong(paths[i] as THREE.Vector3[], h, tmp);
        fAttr.setXYZ(i, tmp.x, tmp.y, tmp.z);
        for (const x of extras) x.line?.(i, h, tmp, seed, time, shown);
      }
      fAttr.needsUpdate = true;
      for (const x of extras) x.update(time, p, px, shown);
      flames.built.value = shown / lines;
      flames.update(time, px);
    },
    dispose() {
      trails.dispose();
      flames.dispose();
      for (const x of extras) x.dispose();
    },
  };
}

/** What the rocket rig shares with its optional parts. */
interface RocketParts {
  env: LaunchEnv;
  paths: THREE.Vector3[][];
  lines: number;
  pads: number;
  padAt: (i: number) => THREE.Vector3;
  travel: { rate: number; trail: number; accel: number };
  /** The comet, or the incoming body, and the way from it to the world. */
  cometAt: THREE.Vector3;
  toEarth: THREE.Vector3;
  /** The last shot's direction. */
  endView: THREE.Vector3;
}

/** A part of the rocket scene that only some records show. */
interface Extra {
  /** Each frame, for each launch: its index, its head's share of the way along its path, where
   * the head is, its phase and how many launches are showing. */
  line?(i: number, h: number, head: THREE.Vector3, seed: number, time: number, shown: number): void;
  update(time: number, p: number, px: number, shown: number): void;
  dispose(): void;
}

/** The comet the interceptors chase, its tail streaming away from the Sun. */
function cometPart({ env, cometAt }: RocketParts): Extra {
  const { ctx, root } = env;
  const tail = makeFlow(ctx, {
    count: Math.round(2400 * ctx.detail) + 600,
    colour: "#bfe6ff",
    colourB: "#ffffff",
    size: 0.018,
    minPx: 1.2,
    maxPx: 4,
    rate: 0.04,
    width: 0.4,
    fan: 1,
    seed: 201,
    gain: 0.55,
  });
  tail.from.copy(cometAt);
  tail.to.copy(cometAt).addScaledVector(env.sun, -4);
  tail.on.value = 1;
  const nucleus = makeDots(ctx, {
    positions: [cometAt.x, cometAt.y, cometAt.z],
    colour: "#e8f6ff",
    size: 0.15,
    minPx: 4,
    maxPx: 16,
    gain: 2,
  });
  root.add(tail.points, nucleus.points);
  return {
    update(time, _p, px) {
      tail.update(time, px);
      nucleus.update(time, px);
    },
    dispose() {
      tail.dispose();
      nucleus.dispose();
    },
  };
}

/** The incoming body, its predicted track, and the train walking it off the Earth. */
function targetPart({ env, lines, cometAt, toEarth, endView }: RocketParts): Extra {
  const { ctx, root } = env;
  const T = ctx.three;
  const group = new T.Group();
  root.add(group);
  const body = makeWorld(ctx, {
    radius: BODY,
    sun: env.sun.clone().multiplyScalar(1e5),
    gain: 1.05,
    tint: "#7a6e62",
    lumpy: 0.3,
  });
  body.mesh.position.copy(cometAt);
  group.add(body.mesh);
  // The track is seen side on from the last shot; each hit moves where it meets the Earth along
  // `side`. A push at the body moves the track not at all there and more the further it runs, so
  // the track pivots about the body.
  const side = endView.clone().cross(toEarth).normalize();
  const impact = side.clone().multiplyScalar(-0.25);
  const run = impact.clone().sub(cometAt);
  const before = cometAt.clone().addScaledVector(run.clone().normalize(), -3.5);
  /** Total shift of the arrival point, Earth radii: from a hit to a miss of 0.65 radii. */
  const SHIFT = 1.9;
  const trackAt = (shift: number, out: THREE.Vector3[]) => {
    for (let k = 0; k < 12; k++) (out[k] as THREE.Vector3).copy(before).lerp(cometAt, k / 11);
    for (let k = 0; k <= 24; k++) {
      const u = (k / 24) * 1.35;
      (out[12 + k] as THREE.Vector3)
        .copy(cometAt)
        .addScaledVector(run, u)
        .addScaledVector(side, shift * u);
    }
    return out;
  };
  const newTrack = () => Array.from({ length: 37 }, () => new T.Vector3());
  // Each hit's push, sized from what the last ones did: a share of what is still to go, so the
  // steps shrink as the estimate of the body's response firms up.
  const HITS = Math.max(1, lines - 2);
  const Q = 0.72;
  const stepOf = (k: number) => (SHIFT * (1 - Q) * Q ** k) / (1 - Q ** HITS);
  const GHOSTS = 6;
  let sum = 0;
  const ghostLines = Array.from({ length: GHOSTS }, (_, k) => {
    const pts = trackAt(sum, newTrack());
    sum += stepOf(k);
    return { points: pts, born: k / GHOSTS };
  });
  const ghosts = makeRibbons(ctx, ghostLines, {
    colour: "#ff7a52",
    width: 0.9,
    pulses: 0,
    base: 0.16,
  });
  const trackPts = trackAt(0, newTrack());
  const track = makeRibbons(ctx, [{ points: trackPts }], {
    colour: "#ff7a52",
    pulse: "#ffd2b8",
    width: 1.4,
    pulses: 5,
    speed: 0.08,
    base: 0.45,
  });
  // The transponder landed first, ranging home so each hit's push is measured within days.
  const ping = cometAt.clone().addScaledVector(toEarth, BODY * 1.3);
  const beacon = makeDots(ctx, {
    positions: [ping.x, ping.y, ping.z],
    colour: "#9fe8ff",
    size: 0.03,
    minPx: 2.5,
    maxPx: 7,
    gain: 2,
    twinkle: 0,
  });
  const link = makeRibbons(ctx, [{ points: [ping, siteAt(env, 0, -0.01, 0.01)] }], {
    colour: "#9fe8ff",
    pulse: "#e8fbff",
    width: 0.9,
    pulses: 4,
    speed: 0.5,
    base: 0.22,
  });
  const flashAt = cometAt.clone().addScaledVector(toEarth, BODY * 1.3);
  const flash = makeDots(ctx, {
    positions: [flashAt.x, flashAt.y, flashAt.z],
    colour: "#fff4e0",
    colourB: "#ffb35e",
    size: 0.08,
    minPx: 3,
    maxPx: 18,
    gain: 2.5,
    twinkle: 0,
  });
  group.add(ghosts.mesh, track.mesh, beacon.points, link.mesh, flash.points);
  let shiftNow = -1;
  let hit = 0;
  return {
    line(i, h, _head, _seed, _time, shown) {
      // An interceptor flashes as it strikes.
      hit = Math.max(hit, ramp(shown - i, 0, 0.3) * ramp(h, 0.95, 1));
    },
    update(time, p, px, shown) {
      // Hits land a launch or two behind the launches; each moves the track by its step.
      let shift = 0;
      for (let k = 0; k < HITS; k++) shift += stepOf(k) * ramp(shown - 2.2 - k, 0, 0.5);
      if (shift !== shiftNow) {
        shiftNow = shift;
        track.set(0, trackAt(shift, trackPts));
      }
      ghosts.built.value = (shown - 2.2) / GHOSTS;
      ghosts.update(time);
      track.update(time);
      const up = ramp(p, 0.04, 0.12);
      beacon.setOn(0, up * (0.35 + 0.65 * (Math.sin(time * 3) > 0.7 ? 1 : 0)));
      beacon.update(time, px);
      link.on.value = ramp(p, 0.06, 0.16);
      link.update(time);
      flash.setOn(0, hit);
      flash.update(time, px);
      hit = 0;
      body.mesh.rotation.y = time * 0.05;
      body.update(time, ctx.camera);
    },
    dispose() {
      body.dispose();
      for (const x of [ghosts, track, link]) x.dispose();
      for (const x of [beacon, flash]) x.dispose();
    },
  };
}

/**
 * Boosters flying back to land on their pads. Each separates a quarter of the way along its climb,
 * arcs back over the site and comes down on its own pad close to upright (within about 25 degrees
 * of vertical over the last tenth), its landing burn brightening at the end.
 */
function landPart({ env, paths, lines, pads, padAt, travel }: RocketParts): Extra {
  const { ctx, root } = env;
  const T = ctx.three;
  const RET = 9;
  const stageAt = paths.map((pts) => pointAlong(pts, 0.25, new T.Vector3()));
  const padTop = paths.map((_, i) => padAt(i % pads).multiplyScalar(1.0008));
  const arcTop = paths.map((_, i) => {
    const P = padTop[i] as THREE.Vector3;
    const S = stageAt[i] as THREE.Vector3;
    return P.clone()
      .addScaledVector(P.clone().normalize(), (S.length() - 1) * 1.25)
      .addScaledVector(S.clone().sub(P), 0.15);
  });
  const arc = (i: number, u: number, out: THREE.Vector3) =>
    out
      .copy(stageAt[i] as THREE.Vector3)
      .multiplyScalar((1 - u) ** 2)
      .addScaledVector(arcTop[i] as THREE.Vector3, 2 * u * (1 - u))
      .addScaledVector(padTop[i] as THREE.Vector3, u * u);
  const retPts = paths.map((_, i) =>
    Array.from({ length: RET }, () => (padTop[i] as THREE.Vector3).clone()),
  );
  const returns = makeRibbons(
    ctx,
    retPts.map((points, i) => ({ points, born: i / lines })),
    { colour: "#ffd9b0", width: 1, pulses: 0, base: 0.55 },
  );
  const boosters = makeDots(ctx, {
    positions: new Float32Array(lines * 3),
    born: paths.map((_, i) => i / lines),
    colour: "#fff1d0",
    colourB: "#ffb35e",
    size: 0.004,
    minPx: 2,
    maxPx: 7,
    gain: 2.2,
    twinkle: 0.2,
  });
  root.add(returns.mesh, boosters.points);
  // The share of a launch's cycle at which its head passes staging, and at which its booster is
  // down: the heads run as fract(time * rate + seed) to the power accel.
  const F0 = 0.25 ** (1 / travel.accel);
  const F1 = 0.6 ** (1 / travel.accel);
  const bv = new T.Vector3();
  return {
    line(i, _h, _head, seed, time) {
      const x = time * travel.rate + seed;
      const u = (x - Math.floor(x) - F0) / (F1 - F0);
      const pts = retPts[i] as THREE.Vector3[];
      if (u <= 0 || u >= 1.12) {
        for (const q of pts) q.copy(padTop[i] as THREE.Vector3);
        boosters.setOn(i, 0);
      } else {
        // Slowing into its landing; once down its trail draws in after it.
        const t = Math.min(1, u);
        const s1 = t * t * (3 - 2 * t);
        const s0 = u < 1 ? Math.max(0, s1 - 0.3) : 1 - 0.3 * (1 - (u - 1) / 0.12);
        for (let k = 0; k < RET; k++)
          arc(i, s0 + ((s1 - s0) * k) / (RET - 1), pts[k] as THREE.Vector3);
        arc(i, s1, bv);
        boosters.move(i, bv.x, bv.y, bv.z);
        const burn = 0.45 + 0.55 * Math.max(1 - ramp(u, 0.05, 0.15), ramp(s1, 0.8, 0.97));
        boosters.setOn(i, burn * (u < 1 ? 1 : 1 - (u - 1) / 0.12));
      }
      returns.set(i, pts);
    },
    update(time, _p, px, shown) {
      returns.built.value = shown / lines;
      returns.update(time);
      boosters.built.value = shown / lines;
      boosters.update(time, px);
    },
    dispose() {
      returns.dispose();
      boosters.dispose();
    },
  };
}

/** The beam: a field of antennas tracking each craft up its climb, a solar farm beside it. */
function beamPart({ env, paths, lines }: RocketParts): Extra {
  const { ctx, s, m, root } = env;
  const T = ctx.three;
  const FIELD = 61;
  const group = new T.Group();
  root.add(group);
  const tileMat = env.bag.add(
    new T.MeshStandardMaterial({
      color: "#c4c8cf",
      metalness: 0.55,
      roughness: 0.35,
      emissive: ctx.colour,
      emissiveIntensity: 0,
    }),
  );
  const tiles = new T.InstancedMesh(s.hex, tileMat, FIELD);
  const farm = new T.InstancedMesh(s.box, m.panel, 48);
  env.bag.add({
    dispose: () => {
      tiles.dispose();
      farm.dispose();
    },
  });
  // A hexagonal patch, ring by ring from its middle, so it grows outward as the array is built.
  const SP = 0.0027;
  const fieldAt = { x: 0, y: -0.034 };
  const hexes: [number, number][] = [[0, 0]];
  const dirs = [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
  ] as const;
  for (let ring = 1; ring <= 4; ring++) {
    let q = -ring;
    let r = ring;
    for (const [dq, dr] of dirs)
      for (let k = 0; k < ring; k++) {
        hexes.push([q, r]);
        q += dq;
        r += dr;
      }
  }
  const tmpM = new T.Matrix4();
  const tmpQ = new T.Quaternion();
  const Y = new T.Vector3(0, 1, 0);
  hexes.forEach(([q, r], i) => {
    const x = fieldAt.x + SP * (q + r / 2);
    const y = fieldAt.y + SP * r * 0.866;
    const p = siteAt(env, x, y, 0.0002);
    tmpQ.setFromUnitVectors(Y, p.clone().normalize());
    tiles.setMatrixAt(i, tmpM.compose(p, tmpQ, new T.Vector3(0.0024, 0.0003, 0.0024)));
  });
  // Rows of panels tilted toward the noon Sun.
  for (let i = 0; i < 48; i++) {
    const p = siteAt(env, 0.022 + (i % 6) * 0.0042, -0.026 - Math.floor(i / 6) * 0.0022, 0.0004);
    tmpQ.setFromUnitVectors(Y, p.clone().normalize());
    tmpQ.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.25));
    farm.setMatrixAt(i, tmpM.compose(p, tmpQ, new T.Vector3(0.0036, 0.0002, 0.0014)));
  }
  group.add(tiles, farm);
  const tileGrow = growable(T, tiles);
  const farmGrow = growable(T, farm);
  // The whole array phases onto each craft in turn, so every beam leaves from the field's middle
  // and ends on the craft's underside.
  const beamFrom = siteAt(env, fieldAt.x, fieldAt.y, 0.0008);
  const beamPts = paths.map(() => [new T.Vector3(), new T.Vector3()]);
  const beams = makeRibbons(
    ctx,
    beamPts.map((points, i) => ({ points, born: i / lines, seed: (i * 0.37) % 1 })),
    { colour: "#ffe2a8", pulse: "#fff6e0", width: 2, pulses: 7, speed: 1.6, base: 0.22 },
  );
  group.add(beams.mesh);
  // More beam sites near the equator join as the network grows, each a glow and its beam up.
  const REMOTE: [number, number][] = [
    [-4, 12],
    [12, -17],
    [78, 16],
    [-41, -8],
    [104, 13],
  ];
  // The root's frame is the world's own longitude and latitude.
  const remoteP = REMOTE.map(([lo, la]) => ll(T, lo, la, 1.001));
  const remote = makeDots(ctx, {
    positions: remoteP.flatMap((p) => [p.x, p.y, p.z]),
    born: new Float32Array(REMOTE.length),
    colour: ctx.colour,
    colourB: "#ffe2a8",
    size: 0.012,
    minPx: 2.5,
    maxPx: 9,
    gain: 2,
    twinkle: 0.2,
  });
  for (let i = 0; i < REMOTE.length; i++) remote.setOn(i, 0);
  const remoteBeams = makeRibbons(
    ctx,
    remoteP.map((p, i) => ({ points: [p, p.clone().multiplyScalar(1.09)], born: 0.67 + i * 0.07 })),
    { colour: "#ffe2a8", pulse: "#fff6e0", width: 1.4, pulses: 3, speed: 1.2, base: 0.3 },
  );
  // Only Earth has the grids and the other continents to put them on.
  remote.points.visible = remoteBeams.mesh.visible = env.world === "earth";
  group.add(remote.points, remoteBeams.mesh);
  return {
    line(i, h, head) {
      // The array tracks the craft for the first part of its climb, then lets go: the end of the
      // last light runs up the beam after it.
      const pts = beamPts[i] as THREE.Vector3[];
      (pts[1] as THREE.Vector3).copy(head);
      (pts[0] as THREE.Vector3).copy(beamFrom).lerp(head, ramp(h, 0.45, 0.6));
      beams.set(i, pts);
    },
    update(time, p, px, shown) {
      // The array is built out ring by ring ahead of the launches it serves, the farm with it;
      // the tiles glow in the record's colour while they transmit.
      const built = FIELD * grow(p, 1 / FIELD);
      for (let i = 0; i < FIELD; i++) tileGrow.set(i, ramp(built - i, -1, 0));
      for (let i = 0; i < 48; i++) farmGrow.set(i, ramp((built / FIELD) * 48 - i, -1, 0));
      tileMat.emissiveIntensity = 0.3 + 0.15 * Math.sin(time * 1.1) ** 2;
      beams.built.value = shown / lines;
      beams.update(time);
      for (let i = 0; i < REMOTE.length; i++)
        remote.setOn(i, ramp(p, 0.62 + i * 0.07, 0.72 + i * 0.07));
      remote.update(time, px);
      remoteBeams.built.value = p;
      remoteBeams.update(time);
    },
    dispose() {
      beams.dispose();
      remote.dispose();
      remoteBeams.dispose();
    },
  };
}

// --- Mass driver --------------------------------------------------------------------------------

function massDriver(env: LaunchEnv): Rig {
  const { ctx, s, m, bag, root, n, e, cadence, world } = env;
  const T = ctx.three;
  const a = siteAt(env, -0.16, 0, 0.004);
  const b = siteAt(env, 0.14, 0, 0.004);
  const dir = b.clone().sub(a).normalize();
  const up = b.clone().normalize();
  // Glass for a parasol goes to the Sun and Earth's first Lagrange point, 1.5 million km sunward of
  // the Earth: from the Moon (384,400 km out) that is close to straight at the Sun.
  const l1 =
    env.payload === "glass" && env.home
      ? env.home.clone().multiplyScalar(384_400).addScaledVector(env.sun, 1.5e6).normalize()
      : undefined;
  const rig = makeDriver(ctx, s, m, bag, {
    a,
    b,
    to: l1
      ? b.clone().addScaledVector(l1, 7)
      : b.clone().addScaledVector(dir, 6).addScaledVector(up, 2.6),
    bend: up.clone().multiplyScalar(l1 ? 0.6 : 0.9),
    payload: env.payload,
    coils: 64,
    coilSize: 0.006,
    slug: 0.0045,
    width: 0.3,
    cadence,
    colour: world === "asteroid" ? "#ffd9a0" : "#fff0c8",
    accent: ctx.colour,
    seed: 211,
    count: 1400,
  });
  root.add(rig.group);
  // The plant feeding it: a refinery's blocks and its furnace, glowing.
  const plant = new T.Group();
  for (let i = 0; i < 7; i++) {
    const box = new T.Mesh(i === 3 ? s.cyl : s.box, i % 2 ? m.hull : m.tank);
    const h = 0.003 + (i % 3) * 0.0015;
    standAt(
      env,
      box,
      siteAt(env, -0.195 + (i % 4) * 0.008, (Math.floor(i / 4) - 0.5) * 0.012, h / 2),
      1,
    );
    box.scale.set(0.006, h, 0.005);
    plant.add(box);
  }
  const furnace = makeDots(ctx, {
    positions: (() => {
      const p = siteAt(env, -0.185, 0, 0.012);
      return [p.x, p.y, p.z];
    })(),
    colour: "#ff9a3a",
    size: 0.02,
    minPx: 4,
    maxPx: 22,
    gain: 2.2,
    twinkle: 0.2,
  });
  plant.add(furnace.points);
  root.add(plant);
  const shots = [
    shot(
      0,
      0.15,
      e.clone().multiplyScalar(-0.55).addScaledVector(n, 0.55).addScaledVector(env.north, 0.6),
      siteAt(env, -0.15, 0, 0.004),
    ),
    shot(
      0.4,
      0.55,
      e.clone().multiplyScalar(-0.3).addScaledVector(n, 0.6).addScaledVector(env.north, 0.7),
      siteAt(env, 0.05, 0, 0.05),
    ),
    shot(
      1,
      3.2,
      e.clone().multiplyScalar(0.2).addScaledVector(n, 0.6).addScaledVector(env.north, 0.75),
      b.clone().addScaledVector(dir, 1.2).addScaledVector(up, 0.4),
    ),
  ];
  return {
    shots,
    update(time, p, px) {
      // The track is laid from a short test length; test slugs run what is laid, and once it is
      // whole the launches start, more packets joining as the cadence builds.
      rig.laid(mix(0.12, 1, ramp(p, 0, 0.5)));
      rig.firing(1);
      rig.rate(mix(0.3, 1, ramp(p, 0.45, 1)));
      rig.update(time, px);
      furnace.update(time, px);
    },
    dispose() {
      rig.dispose();
      furnace.dispose();
    },
  };
}

// --- Rotating tethers ---------------------------------------------------------------------------

/**
 * Rotovators: tethers whose centres orbit the world and which spin so that a tip, at the bottom
 * of its swing, stands still over the ground (the spin times the half length equals the centre's
 * orbital speed). A payload hops up from the ground and arrives at the bottom of its arc just as a
 * tip does, both at rest, so the tip takes it without a jolt; the tip carries it up the back of the
 * swing and lets it go at the top, moving at twice the centre's orbital speed. The camera rides with
 * the centres, so the world turns slowly beneath and the tethers stay framed.
 */
function tether(env: LaunchEnv): Rig {
  const { ctx, s, m, root, n, e, cadence } = env;
  const T = ctx.three;
  const count = 1 + Math.round(cadence * 3);
  /** The centres' orbital rate, radians a second. */
  const W = 0.04;
  /** How far back along the ground (radians) a hop starts from its catch point. */
  const HOP = 0.05;
  /** At time 0 the first tip is most of the way down to its catch, its payload nearly there. */
  const TH0 = Math.PI * 0.8;
  const PI2 = Math.PI * 2;
  const axis = n.clone().cross(e).normalize();
  const lines = Array.from({ length: count }, (_, i) => ({
    points: [new T.Vector3(), new T.Vector3(), new T.Vector3()],
    born: i / count,
  }));
  const cables = makeRibbons(ctx, lines, {
    colour: "#dfe8ff",
    pulse: ctx.colour,
    width: 1.3,
    pulses: 4,
    speed: 0.4,
    base: 0.75,
  });
  root.add(cables.mesh);
  const hubs = Array.from({ length: count }, () => {
    const st = makeStation(ctx, s, m);
    st.scale.setScalar(0.03);
    root.add(st);
    return st;
  });
  const hubGrow = hubs.map((h) => grower(h));
  // Two payloads per tether: the one hopping up and riding the tip, and the one just let go.
  const payloads = makeDots(ctx, {
    positions: new Float32Array(count * 2 * 3),
    born: new Float32Array(count * 2),
    colour: "#fff1d0",
    colourB: ctx.colour,
    size: 0.008,
    minPx: 2.5,
    maxPx: 9,
    gain: 2.2,
    twinkle: 0,
  });
  root.add(payloads.points);
  const HOPN = 24;
  const hopLines = Array.from({ length: count }, (_, i) => ({
    points: Array.from({ length: HOPN + 1 }, () => new T.Vector3()),
    born: i / count,
  }));
  const hops = makeRibbons(ctx, hopLines, {
    colour: "#ffcf9a",
    width: 1.4,
    base: 1,
    pulses: 0,
  });
  root.add(hops.mesh);
  // The centres' orbit, as a unit circle scaled to their radius.
  const ORBIT = 96;
  const ringPts = Array.from({ length: ORBIT + 1 }, (_, k) => {
    const a = (k / ORBIT) * PI2;
    return n.clone().multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a));
  });
  const orbit = makeRibbons(ctx, [{ points: ringPts }], {
    colour: "#8fb0ff",
    width: 0.8,
    base: 0.35,
    pulses: 0,
  });
  root.add(orbit.mesh);
  const flings = Array.from({ length: count }, (_, i) => {
    const f = makeFlow(ctx, {
      count: 260,
      colour: "#fff1d0",
      colourB: ctx.colour,
      size: 0.01,
      minPx: 1.5,
      maxPx: 5,
      rate: 0.05,
      width: 0.08,
      fan: 1,
      seed: 230 + i,
      packets: 4,
      gain: 1.5,
    });
    root.add(f.points);
    return f;
  });
  const radial = new T.Vector3();
  const along = new T.Vector3();
  const v = new T.Vector3();
  const w = new T.Vector3();
  const X = new T.Vector3(1, 0, 0);
  const radialAt = (ph: number, out: THREE.Vector3) =>
    out.copy(n).multiplyScalar(Math.cos(ph)).addScaledVector(e, Math.sin(ph));
  const alongAt = (ph: number, out: THREE.Vector3) =>
    out.copy(e).multiplyScalar(Math.cos(ph)).addScaledVector(n, -Math.sin(ph));
  /** A point on the hop to a catch at orbital angle phc: t from lift-off (0) to the catch (1),
   * where it arrives at the tip's lowest height with no speed left up or along. */
  const hopAt = (phc: number, t: number, out: THREE.Vector3) =>
    radialAt(phc - HOP * (1 - t) ** 2, out).multiplyScalar(1 + 0.03 * Math.sin((t * Math.PI) / 2));
  const L0 = 0.08;
  const c0 = n.clone().multiplyScalar(1.03 + L0);
  const shots = [
    shot(
      0,
      0.5,
      env.north.clone().multiplyScalar(0.85).addScaledVector(e, -0.3).addScaledVector(n, 0.2),
      c0.clone().multiplyScalar(0.96),
    ),
    shot(
      0.45,
      1.2,
      env.north.clone().multiplyScalar(0.8).addScaledVector(e, 0.1).addScaledVector(n, 0.4),
      c0.clone().multiplyScalar(0.9),
    ),
    shot(
      1,
      2.6,
      env.north.clone().multiplyScalar(0.7).addScaledVector(e, 0.25).addScaledVector(n, 0.55),
      n.clone().multiplyScalar(0.6),
    ),
  ];
  const ride = new T.Quaternion();
  let spin = 0;
  let last = 0;
  return {
    shots,
    ride,
    update(time, p, px) {
      // The tethers lengthen as they are built; each spins at the rate that keeps its tip still
      // over the ground at the bottom of its swing.
      const L = mix(L0, 0.26, grow(p, 0));
      const Rc = 1.03 + L;
      const omega = (W * Rc) / L;
      spin += omega * Math.max(0, time - last);
      last = time;
      const orbAng = W * time;
      ride.setFromAxisAngle(axis, orbAng);
      orbit.mesh.scale.setScalar(Rc);
      const shown = count * grow(p, 1 / count);
      cables.built.value = shown / count;
      hops.built.value = shown / count;
      // The stream of earlier throws builds up behind the first ones.
      const throwing = ramp(p, 0.1, 0.3);
      for (let i = 0; i < count; i++) {
        const k = ramp(shown - i, 0, 1);
        const ph = orbAng - i * 0.55;
        radialAt(ph, radial);
        alongAt(ph, along);
        const pts = (lines[i] as (typeof lines)[number]).points;
        const tipA = pts[0] as THREE.Vector3;
        const C = pts[1] as THREE.Vector3;
        const tipB = pts[2] as THREE.Vector3;
        C.copy(radial).multiplyScalar(Rc);
        const th = spin + TH0 + i * 1.3;
        const ct = Math.cos(th) * L;
        const st = Math.sin(th) * L;
        tipA.copy(C).addScaledVector(radial, ct).addScaledVector(along, st);
        tipB.copy(C).addScaledVector(radial, -ct).addScaledVector(along, -st);
        cables.set(i, pts);
        const hub = hubs[i] as THREE.Object3D;
        hub.position.copy(C);
        hub.quaternion.setFromUnitVectors(X, v.copy(tipA).sub(C).normalize());
        hubGrow[i]?.(k);
        // Where tip A is in its cycle: caught at the bottom (phi = pi), let go at the top (0).
        const phi = ((th % PI2) + PI2) % PI2;
        // The orbital angle of this cycle's catch, ahead of the centre while the hop climbs.
        const phc = ph + (W * (Math.PI - phi)) / omega;
        const hp = (hopLines[i] as (typeof hopLines)[number]).points;
        if (phi < Math.PI) {
          // The hop climbs to meet the tip, drawing its trail behind it.
          const u = phi / Math.PI;
          hopAt(phc, u, w);
          payloads.move(i * 2, w.x, w.y, w.z);
          payloads.setOn(i * 2, k * ramp(u, 0, 0.12));
          for (let j = 0; j <= HOPN; j++) hopAt(phc, (u * j) / HOPN, hp[j] as THREE.Vector3);
          // The last payload, let go at the top, flies on at twice the orbital speed and fades.
          const tau = phi / omega;
          const phr = ph - W * tau;
          radialAt(phr, v);
          alongAt(phr, w);
          v.multiplyScalar(Rc + L + 0.002 * tau * tau).addScaledVector(w, 2 * Rc * W * tau);
          payloads.move(i * 2 + 1, v.x, v.y, v.z);
          payloads.setOn(i * 2 + 1, k * (1 - u));
        } else {
          // Carried up the back of the swing; the hop's trail draws in to where it was caught.
          payloads.move(i * 2, tipA.x, tipA.y, tipA.z);
          payloads.setOn(i * 2, k);
          payloads.setOn(i * 2 + 1, 0);
          const c = ramp((phi - Math.PI) / Math.PI, 0, 0.45);
          for (let j = 0; j <= HOPN; j++)
            hopAt(phc, c + ((1 - c) * j) / HOPN, hp[j] as THREE.Vector3);
        }
        hops.set(i, hp);
        const f = flings[i] as ReturnType<typeof makeFlow>;
        f.from.copy(C).addScaledVector(radial, L);
        f.to.copy(f.from).addScaledVector(along, 1.6).addScaledVector(radial, 1.2);
        f.bend.copy(radial).multiplyScalar(0.2);
        f.on.value = k * throwing;
        f.update(time, px);
      }
      payloads.built.value = 1;
      payloads.update(time, px);
      cables.update(time);
      orbit.update(time);
      hops.update(time);
    },
    dispose() {
      cables.dispose();
      orbit.dispose();
      payloads.dispose();
      hops.dispose();
      for (const f of flings) f.dispose();
    },
  };
}

// --- Space elevator -----------------------------------------------------------------------------

function elevator(env: LaunchEnv): Rig {
  const { ctx, s, m, root, n, e, cadence, world } = env;
  const T = ctx.three;
  const top = world === "earth" ? 10.5 : world === "moon" ? 9 : 6;
  const station = world === "earth" ? 6.62 : top * 0.62;
  const base = n.clone().multiplyScalar(1.001);
  const tip = n.clone().multiplyScalar(top);
  const ribbon = makeRibbons(ctx, [{ points: [base, tip] }], {
    colour: "#d8e6ff",
    pulse: ctx.colour,
    width: 1.3,
    pulses: 8,
    speed: 0.06,
    base: 0.75,
  });
  root.add(ribbon.mesh);
  const climbers = makeFlow(ctx, {
    count: 60 * (3 + Math.round(cadence * 15)),
    colour: "#fff2cf",
    colourB: ctx.colour,
    size: 0.03,
    minPx: 2.5,
    maxPx: 8,
    rate: 0.015,
    width: 0,
    seed: 241,
    packets: 3 + Math.round(cadence * 15),
    gain: 1.8,
  });
  climbers.from.copy(base);
  climbers.to.copy(tip);
  root.add(climbers.points);
  const hub = makeStation(ctx, s, m);
  hub.position.copy(n).multiplyScalar(station);
  hub.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), e);
  hub.scale.setScalar(0.45);
  root.add(hub);
  const weight = new T.Mesh(s.ball, m.dark);
  weight.position.copy(tip);
  weight.scale.setScalar(0.25);
  root.add(weight);
  const hubGrow = grower(hub);
  const weightGrow = grower(weight);
  // The anchor platform at sea: a few work lights round the ribbon's foot.
  const anchor = makeDots(ctx, {
    positions: [0, 1, 2, 3, 4].flatMap((k) => {
      const a = (k / 5) * Math.PI * 2;
      const p = siteAt(env, Math.cos(a) * 0.004, Math.sin(a) * 0.004, 0.0004);
      return [p.x, p.y, p.z];
    }),
    colour: "#ffe2b0",
    size: 0.0015,
    minPx: 2,
    maxPx: 6,
    gain: 1.6,
    twinkle: 0.3,
  });
  root.add(anchor.points);
  // The camera starts level with the anchor at sea, the ribbon rising out of frame into the sky,
  // and climbs with it. The climb is paced so each factor of distance takes about as much of the
  // story as the next, rather than rushing the first part past the frame-filling Earth.
  const shots = [
    shot(
      0,
      0.16,
      env.north.clone().multiplyScalar(0.9).addScaledVector(n, 0.05).addScaledVector(e, 0.4),
      n.clone().multiplyScalar(1.06),
    ),
    shot(
      0.6,
      2.6,
      env.north.clone().multiplyScalar(0.85).addScaledVector(e, 0.5).addScaledVector(n, 0.05),
      n.clone().multiplyScalar(2.1),
    ),
    shot(
      1,
      top * 1.5,
      env.north.clone().multiplyScalar(0.8).addScaledVector(e, 0.55).addScaledVector(n, 0.15),
      n.clone().multiplyScalar(top * 0.45),
    ),
  ];
  return {
    shots,
    update(time, p, px) {
      const reveal = mix(0.08, 1.02, ramp(p, 0, 0.7));
      ribbon.reveal.value = reveal;
      ribbon.update(time);
      climbers.len.value = reveal;
      climbers.on.value = ramp(p, 0.05, 0.3);
      climbers.update(time, px);
      // The ribbon runs from radius 1 to the top; each part grows in as it reaches it.
      const at = (station - 1) / (top - 1);
      hubGrow(ramp(reveal, at - 0.01, at + 0.08));
      weightGrow(ramp(reveal, 0.94, 1.01));
      anchor.update(time, px);
    },
    dispose() {
      ribbon.dispose();
      climbers.dispose();
      anchor.dispose();
    },
  };
}

// --- Launch loop --------------------------------------------------------------------------------

function loop(env: LaunchEnv): Rig {
  const { ctx, root, n, e, north, cadence } = env;
  const half = 0.16;
  const h = 0.035;
  const arc = (th: number, hh: number, side: number) =>
    n
      .clone()
      .multiplyScalar(Math.cos(th))
      .addScaledVector(e, Math.sin(th))
      .addScaledVector(north, side)
      .normalize()
      .multiplyScalar(1 + hh);
  const upper: THREE.Vector3[] = [];
  const lower: THREE.Vector3[] = [];
  for (let k = 0; k <= 40; k++) {
    const th = -half + (2 * half * k) / 40;
    upper.push(arc(th, h, 0));
    lower.push(arc(th, h * 0.8, 0.004));
  }
  const westGround = arc(-half - 0.035, 0.0008, 0.002);
  const eastGround = arc(half + 0.035, 0.0008, 0.002);
  const struts: { points: THREE.Vector3[]; born: number }[] = [
    { points: [westGround, upper[0] as THREE.Vector3], born: 0 },
    { points: [westGround, lower[0] as THREE.Vector3], born: 0 },
    { points: [eastGround, upper[40] as THREE.Vector3], born: 0.9 },
    { points: [eastGround, lower[40] as THREE.Vector3], born: 0.9 },
  ];
  for (let k = 4; k < 40; k += 4) {
    const th = -half + (2 * half * k) / 40;
    struts.push({ points: [arc(th, 0.0008, 0.002), upper[k] as THREE.Vector3], born: k / 40 });
  }
  const frame = makeRibbons(
    ctx,
    [{ points: upper, born: 0 }, { points: lower, born: 0 }, ...struts.map((x) => ({ ...x }))],
    { colour: "#cfe0ff", pulse: ctx.colour, width: 1.5, pulses: 6, speed: 0.5, base: 0.7 },
  );
  root.add(frame.mesh);
  // The rotor: an iron belt racing round the loop, shown as a stream along the top and back.
  const bendFor = (hh: number) => n.clone().multiplyScalar(2 * (1 + hh) * (1 - Math.cos(half)));
  const rotorTop = makeFlow(ctx, {
    count: 700,
    colour: "#9fe8ff",
    colourB: "#e8fbff",
    size: 0.0025,
    minPx: 1.2,
    maxPx: 3,
    rate: 0.4,
    width: 0,
    seed: 251,
    gain: 1.2,
  });
  rotorTop.from.copy(upper[0] as THREE.Vector3);
  rotorTop.to.copy(upper[40] as THREE.Vector3);
  rotorTop.bend.copy(bendFor(h));
  const rotorBack = makeFlow(ctx, {
    count: 500,
    colour: "#9fe8ff",
    size: 0.0022,
    minPx: 1.2,
    maxPx: 3,
    rate: 0.4,
    width: 0,
    seed: 253,
    gain: 0.9,
  });
  rotorBack.from.copy(lower[40] as THREE.Vector3);
  rotorBack.to.copy(lower[0] as THREE.Vector3);
  rotorBack.bend.copy(bendFor(h * 0.8));
  root.add(rotorTop.points, rotorBack.points);
  // Vehicles ride the top, speeding up, and leave from its east end for orbit.
  const packets = 2 + Math.round(cadence * 8);
  const riders = makeFlow(ctx, {
    count: packets * 30,
    colour: "#fff1d0",
    colourB: ctx.colour,
    size: 0.004,
    minPx: 2.5,
    maxPx: 8,
    rate: 0.08,
    width: 0,
    seed: 255,
    accel: 2.2,
    packets,
    gain: 2,
  });
  riders.from.copy(upper[0] as THREE.Vector3).addScaledVector(n, 0.002);
  riders.to.copy(upper[40] as THREE.Vector3).addScaledVector(n, 0.002);
  riders.bend.copy(bendFor(h));
  const out = makeFlow(ctx, {
    count: 600,
    colour: "#fff1d0",
    colourB: ctx.colour,
    size: 0.006,
    minPx: 1.5,
    maxPx: 5,
    rate: 0.05,
    width: 0.05,
    fan: 1,
    seed: 257,
    packets: Math.round(packets * 2),
    gain: 1.6,
  });
  const exit = upper[40] as THREE.Vector3;
  const fwd = e
    .clone()
    .multiplyScalar(Math.cos(half))
    .addScaledVector(n, -Math.sin(half))
    .normalize();
  out.from.copy(exit);
  out.to.copy(exit).addScaledVector(fwd, 1.5).addScaledVector(exit.clone().normalize(), 0.6);
  out.bend.copy(exit.clone().normalize()).multiplyScalar(-0.1);
  root.add(riders.points, out.points);
  const west = upper[0] as THREE.Vector3;
  const shots = [
    shot(
      0,
      0.2,
      north.clone().multiplyScalar(0.55).addScaledVector(n, 0.7).addScaledVector(e, -0.35),
      west.clone().multiplyScalar(0.995),
    ),
    shot(
      0.45,
      0.5,
      north.clone().multiplyScalar(0.85).addScaledVector(n, 0.45).addScaledVector(e, -0.1),
      n.clone().multiplyScalar(1.02),
    ),
    shot(
      1,
      1.5,
      north.clone().multiplyScalar(0.75).addScaledVector(n, 0.5).addScaledVector(e, 0.3),
      n.clone().multiplyScalar(1.0).addScaledVector(e, 0.25),
    ),
  ];
  return {
    shots,
    update(time, p, px) {
      frame.built.value = mix(0.12, 1.02, ramp(p, 0, 0.5));
      frame.update(time);
      const done = ramp(p, 0.3, 0.55);
      rotorTop.on.value = rotorBack.on.value = done;
      riders.on.value = out.on.value = ramp(p, 0.5, 0.7);
      for (const f of [rotorTop, rotorBack, riders, out]) f.update(time, px);
    },
    dispose() {
      frame.dispose();
      for (const f of [rotorTop, rotorBack, riders, out]) f.dispose();
    },
  };
}

// --- Beamed sails -------------------------------------------------------------------------------

function sail(env: LaunchEnv): Rig {
  const { ctx, s, m, root, n, e, north, cadence } = env;
  const T = ctx.three;
  const count = 1 + Math.round(cadence * 7);
  const home = n.clone().multiplyScalar(1.35);
  const station = makeStation(ctx, s, m);
  station.position.copy(home);
  station.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), n);
  station.scale.setScalar(0.06);
  root.add(station);
  const way = e
    .clone()
    .multiplyScalar(0.75)
    .addScaledVector(n, 0.55)
    .addScaledVector(north, 0.2)
    .normalize();
  const goal = home.clone().addScaledVector(way, 40);
  const sails = Array.from({ length: count }, () => {
    const c = makeCollector(ctx, s, m);
    c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), way.clone().negate());
    root.add(c);
    return c;
  });
  const beamPts = sails.map(() => [home.clone(), home.clone()]);
  const beams = makeRibbons(
    ctx,
    beamPts.map((points, i) => ({ points, born: i / count, seed: i * 0.3 })),
    { colour: ctx.colour, pulse: "#ffffff", width: 2.2, pulses: 6, speed: -1.2, base: 0.45 },
  );
  root.add(beams.mesh);
  const glows = makeDots(ctx, {
    positions: new Float32Array(count * 3),
    born: sails.map((_, i) => i / count),
    colour: "#ffffff",
    colourB: ctx.colour,
    size: 0.05,
    minPx: 3,
    maxPx: 16,
    gain: 1.6,
    twinkle: 0.2,
  });
  root.add(glows.points);
  const gAttr = glows.points.geometry.getAttribute("position") as THREE.BufferAttribute;
  const target = makeDots(ctx, {
    positions: [goal.x, goal.y, goal.z],
    colour: "#ff8a5a",
    size: 0.8,
    minPx: 4,
    maxPx: 10,
    gain: 1.4,
  });
  root.add(target.points);
  const emitter = makeDots(ctx, {
    positions: [home.x, home.y, home.z],
    colour: ctx.colour,
    size: 0.02,
    minPx: 4,
    maxPx: 18,
    gain: 2.4,
  });
  root.add(emitter.points);
  const shots = [
    shot(
      0,
      0.22,
      north.clone().multiplyScalar(0.8).addScaledVector(e, -0.45).addScaledVector(n, 0.3),
      home.clone().addScaledVector(way, 0.06),
    ),
    // Aimed a little below the sails' run, so the day side fills the lower part of the frame as
    // the camera draws back; aimed at the run itself, the Earth slid down to a sliver at the
    // bottom edge and the frame went nearly black.
    shot(
      0.45,
      1.4,
      north.clone().multiplyScalar(0.85).addScaledVector(e, -0.2).addScaledVector(n, 0.4),
      home.clone().addScaledVector(way, 0.6).addScaledVector(n, -0.3),
    ),
    // The last shot looks back over the station at the Earth below it, the beams running out
    // past the edge of the frame toward the far world; close enough that the Earth carries the
    // frame.
    shot(
      1,
      5,
      north.clone().multiplyScalar(0.8).addScaledVector(e, 0.1).addScaledVector(n, 0.55),
      home.clone().addScaledVector(way, 2).addScaledVector(n, -1.1),
    ),
  ];
  const pos = new T.Vector3();
  return {
    shots,
    update(time, p, px) {
      // Sails join one by one; each grows in at its place on the run.
      const shown = count * grow(p, 1 / count);
      sails.forEach((c, i) => {
        // Each sail accelerates out along the beam; the first starts close to home. It unfurls
        // as it leaves, and at the far end of its run the beam lets it go: the beam's last light
        // runs out along the line after it, and the next sail sets off from home.
        const ph = (time * 0.012 + i / count + 0.02) % 1;
        const d = 0.06 + ph ** 1.6 * 9;
        pos
          .copy(home)
          .addScaledVector(way, d)
          .addScaledVector(north, (i % 3) * 0.04 * d - 0.04 * d);
        const k = ramp(shown - i, 0, 1) * ramp(ph, 0, 0.03) * (1 - ramp(ph, 0.93, 1));
        c.position.copy(pos);
        c.scale.setScalar((0.04 + 0.01 * d) * Math.max(1e-3, k));
        c.visible = k > 1e-3;
        const line = beamPts[i] as THREE.Vector3[];
        (line[0] as THREE.Vector3).copy(home).lerp(pos, ramp(ph, 0.9, 1));
        (line[1] as THREE.Vector3).copy(pos);
        beams.set(i, line);
        gAttr.setXYZ(i, pos.x, pos.y, pos.z);
        glows.setOn(i, k);
      });
      gAttr.needsUpdate = true;
      beams.built.value = shown / count;
      glows.built.value = shown / count;
      beams.update(time);
      glows.update(time, px);
      target.update(time, px);
      emitter.update(time, px);
    },
    dispose() {
      beams.dispose();
      glows.dispose();
      target.dispose();
      emitter.dispose();
    },
  };
}

export const LAUNCHERS: Record<Method, (env: LaunchEnv) => Rig> = {
  rocket,
  "mass-driver": massDriver,
  tether,
  elevator,
  loop,
  sail,
};
