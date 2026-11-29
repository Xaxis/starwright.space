/**
 * Mercury worked for the swarm. The story opens on the first site at the dawn line, the Sun low
 * and huge on the horizon: one pit glowing where sunlight melts the crust, a ring of mirrors round
 * it, oxygen rising, one mass driver throwing slugs into the sky. Then it pulls back as the work
 * spreads along the band of morning:
 *
 * - mined: the share of the crust worked: how many sites, how wide each pit and its mirror field;
 * - drivers: how many mass drivers, each a coil track flinging a stream of metal and glass off the
 *   planet and out toward the swarm's orbit;
 * - motif: what the story is about. `crawlers`: it opens low on the night side of the crawler line,
 *   the Sun on the horizon behind them, and ends high over the dawn line, worked from pole to
 *   pole. `lake`: it stays on the first site, one lake of melt under its mirrors, oxygen rising
 *   and metal tapped from its floor running out to the driver. `freight`: the streams fly far out, and the
 *   story ends behind them, looking out from Mercury at the swarm's band across the sky. `glare`:
 *   it opens low beside the first mirror field, looking across it into the Sun on the horizon.
 *   `terminator`: the sites are strung along the line between night and day, just on its sunlit
 *   side, and open one after another down it; the story opens low on the line looking along it,
 *   day to one side and night to the other, and ends high over it as it crosses the planet.
 *
 * Units are Mercury's radius. The Sun sits at its true distance and size (it is kept inside the
 * camera's range but always looks as big as it would from Mercury: about three Suns from Earth).
 */

import type * as THREE from "three";
import { makeSun } from "../lib/bodies.ts";
import { rng } from "../lib/particles.ts";
import { Bag, materials, shapes } from "../lib/space/craft.ts";
import { makeDriver } from "../lib/space/driver.ts";
import {
  addSunlight,
  choice,
  farAway,
  grow,
  ll,
  makeBackdrop,
  num,
  pixelScale,
  ramp,
  type Shot,
  share,
  shotPath,
  storyBeats,
} from "../lib/space/kit.ts";
import { makeDots, makeFlow } from "../lib/space/points.ts";
import { makeWorld, SITES } from "../lib/space/rock.ts";
import type { Kind } from "../types.ts";

/** Sites along the morning band, the first one closest to the dawn line. */
const PLACES: [number, number][] = [
  [72, 10],
  [66, -8],
  [70, 24],
  [60, 2],
  [64, -26],
  [56, 16],
  [68, 40],
  [52, -14],
  [58, -40],
  [46, 28],
  [48, 0],
  [62, 52],
  [40, -30],
  [44, 12],
  [54, -58],
  [36, 40],
];
const SUN_D = 23730;
const SUN_R = 285;
/** The crawlers work a band this far from the point under the Sun, a few degrees sunward of the
 * terminator, between the heat of noon and the cold of night. */
const DAWN = (83 * Math.PI) / 180;
/** The swarm's radius, 0.6 AU, in Mercury radii. */
const SWARM_R = 36790;
const MOTIFS = ["none", "crawlers", "lake", "freight", "glare", "terminator"] as const;

const mercury: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera } = ctx;
  const mined = share(ctx, "mined", 0.2);
  const drivers = Math.round(num(ctx, "drivers", 3, 1, 12));
  const motif = choice(ctx, "motif", MOTIFS, "none");
  const crawlStory = motif === "crawlers";
  const lake = motif === "lake";
  const freight = motif === "freight";
  const glare = motif === "glare";
  const terminator = motif === "terminator";
  const accent = ctx.colour;
  const bag = new Bag();

  const sunDir = new T.Vector3(1, 0.08, 0.15).normalize();
  const sunPos = sunDir.clone().multiplyScalar(SUN_D);
  // A story told standing on the ground looks along the horizon, and the camera's up is the
  // world's, so the planet is turned to put the ground it stands on at the top, where the horizon
  // then lies level: the crawlers' line, or the first site.
  const root = new T.Group();
  scene.add(root);
  const p0 = ll(T, PLACES[0]?.[0] ?? 0, PLACES[0]?.[1] ?? 0);
  const toward = p0.clone().addScaledVector(sunDir, -p0.dot(sunDir)).normalize();
  const northward = sunDir.clone().cross(toward);
  // How many sites the story opens, and how wide each pit and its mirror field grow.
  const nSites = Math.min(SITES, PLACES.length);
  const want = Math.max(1, Math.round(nSites * Math.min(1, mined * 2.5)));
  const maxR = 0.02 + 0.1 * mined;
  // Strung along the terminator, the sites sit sunward of the crawlers' band by a mirror field's
  // width (the mirrors need the Sun above the horizon), so the crawlers run along the fields'
  // night edge. They open from one end of the line to the other, centred on the first site's
  // meridian.
  const lineFrom = DAWN - (maxR * 1.95 + 0.02);
  const step = Math.min(0.25, 2.6 / want);
  /** The point this far from the point under the Sun, and this far round from the first site's
   * meridian. */
  const lineAt = (from: number, phi: number) =>
    sunDir
      .clone()
      .multiplyScalar(Math.cos(from))
      .addScaledVector(toward, Math.sin(from) * Math.cos(phi))
      .addScaledVector(northward, Math.sin(from) * Math.sin(phi));
  const siteDir = terminator
    ? PLACES.map((_, i) => lineAt(lineFrom, (i - (want - 1) / 2) * step))
    : PLACES.map(([lon, lat]) => ll(T, lon, lat));
  // Halfway from the sites to the terminator, where the story looks along the line.
  const between = (lineFrom + Math.PI / 2) / 2;
  if (terminator) {
    // The line laid across the top of the planet, so the camera can look along it with the
    // horizon level, and look down on it from above without its up turning over.
    const top = lineAt(between, 0);
    const across = northward.clone().cross(top);
    root.quaternion
      .setFromRotationMatrix(new T.Matrix4().makeBasis(northward, top, across))
      .invert();
  } else if (crawlStory) {
    const line = sunDir
      .clone()
      .multiplyScalar(Math.cos(DAWN))
      .addScaledVector(toward, Math.sin(DAWN));
    root.quaternion.setFromUnitVectors(line, new T.Vector3(0, 1, 0));
  } else if (glare) {
    root.quaternion.setFromUnitVectors(p0, new T.Vector3(0, 1, 0));
  }
  root.updateMatrixWorld();
  const toWorld = (v: THREE.Vector3) => v.clone().applyQuaternion(root.quaternion);
  const sky = makeBackdrop(ctx);
  const sun = makeSun(ctx, SUN_R);
  root.add(sun.group);
  const placeSun = farAway(ctx, sun.group, sunDir, SUN_D);
  addSunlight(ctx, toWorld(sunDir), 4.5, 0.06);
  const world = makeWorld(ctx, {
    map: "mercury.jpg",
    radius: 1,
    sun: toWorld(sunPos),
    gain: 1.05,
    hot: "#ff7a24",
  });
  root.add(world.mesh);

  const s = shapes(ctx, bag);
  const m = materials(ctx, bag);
  m.setHeat(0.6);
  const r = rng(97);
  const frameOf = (dir: THREE.Vector3) => {
    const n = dir.clone();
    const e = new T.Vector3(0, 1, 0).cross(n).normalize();
    return { n, e, north: n.clone().cross(e) };
  };

  // --- Sites: pits, and the mirror fields that melt them ----------------------------------------
  const mirrorPos: number[] = [];
  const mirrorBorn: number[] = [];
  siteDir.forEach((dir, i) => {
    const f = frameOf(dir);
    const n = Math.round(160 * ctx.detail) + 20;
    for (let j = 0; j < n; j++) {
      const a = r() * Math.PI * 2;
      const d = maxR * (1.05 + r() * 0.9);
      const p = f.n
        .clone()
        .addScaledVector(f.e, Math.cos(a) * d)
        .addScaledVector(f.north, Math.sin(a) * d)
        .normalize()
        .multiplyScalar(1.002);
      mirrorPos.push(p.x, p.y, p.z);
      mirrorBorn.push(Math.min(0.99, i / nSites + r() * 0.04));
    }
  });
  const mirrors = makeDots(ctx, {
    positions: mirrorPos,
    born: mirrorBorn,
    colour: "#fff3d6",
    colourB: "#ffd27a",
    size: 0.004,
    minPx: 1.2,
    maxPx: 4,
    gain: 2.2,
    twinkle: 0.7,
  });
  root.add(mirrors.points);
  // Oxygen rising from the first pit.
  const oxygen = makeFlow(ctx, {
    count: 260,
    colour: "#bfe9ff",
    colourB: "#ffffff",
    size: 0.006,
    minPx: 1.2,
    maxPx: 4,
    rate: 0.06,
    width: 0.04,
    fan: 1,
    seed: 101,
    gain: 0.9,
  });
  const s0 = siteDir[0] as THREE.Vector3;
  oxygen.from.copy(s0).multiplyScalar(1.003);
  oxygen.to.copy(s0).multiplyScalar(1.22);
  root.add(oxygen.points);
  // The lake's metal, denser than the melt, pools on its floor and is tapped out through it: a
  // runner of white-hot metal leaving the rim, through the mirrors, to the driver it feeds.
  const f0 = frameOf(s0);
  const tapTo = f0.n
    .clone()
    .addScaledVector(f0.north, maxR * 1.6 + 0.02)
    .addScaledVector(f0.e, 0.08)
    .normalize();
  const tap = makeFlow(ctx, {
    count: 420,
    colour: "#fff0c8",
    colourB: "#ff9a40",
    size: 0.0035,
    minPx: 1.2,
    maxPx: 3.5,
    rate: 0.05,
    width: 0.0015,
    fan: 0,
    seed: 103,
    gain: 1.8,
  });
  tap.from.copy(s0).multiplyScalar(1.0008);
  tap.to.copy(tapTo).multiplyScalar(1.0008);
  // Bowed up enough to clear the curve of the ground between its ends.
  tap.bend.copy(s0).multiplyScalar(tap.from.distanceTo(tap.to) ** 2 / 6);
  tap.on.value = 0;
  tap.points.visible = lake;
  root.add(tap.points);

  // --- Crawlers: factories on tracks keeping pace with dawn ---------------------------------------
  // They work the band at DAWN, in a line through the first site's latitude, heading toward the
  // night as the terminator does. Drawn far larger than life (a few kilometres long) so they read.
  const CRAWLERS = 24;
  const nCrawl = Math.min(CRAWLERS, Math.round(6 + 60 * mined));
  const across = s0.clone().addScaledVector(sunDir, -s0.dot(sunDir)).normalize();
  const along = sunDir.clone().cross(across);
  const crawlSize = 0.0016;
  const crawlers = new T.InstancedMesh(s.box, m.hull, CRAWLERS);
  crawlers.instanceMatrix.setUsage(T.DynamicDrawUsage);
  bag.add({ dispose: () => crawlers.dispose() });
  const lamps: number[] = [];
  const glows: number[] = [];
  const crawl = Array.from({ length: CRAWLERS }, (_, j) => {
    const phi = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.016 + (r() - 0.5) * 0.004;
    const n = sunDir
      .clone()
      .multiplyScalar(Math.cos(DAWN + (r() - 0.5) * 0.01))
      .addScaledVector(across, Math.sin(DAWN) * Math.cos(phi))
      .addScaledVector(along, Math.sin(DAWN) * Math.sin(phi))
      .normalize();
    const ahead = sunDir.clone().addScaledVector(n, -sunDir.dot(n)).normalize().negate();
    const side = ahead.clone().cross(n);
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(ahead, n, side));
    const at = n.clone().multiplyScalar(1 + crawlSize * 0.2);
    const front = at
      .clone()
      .addScaledVector(ahead, crawlSize * 0.55)
      .addScaledVector(n, crawlSize * 0.1);
    const back = at.clone().addScaledVector(ahead, -crawlSize * 0.65);
    lamps.push(front.x, front.y, front.z);
    glows.push(back.x, back.y, back.z);
    return { at, q };
  });
  const crawlBorn = Array.from({ length: CRAWLERS }, (_, j) => (j + 0.5) / CRAWLERS);
  // Headlights toward the night, and the hot glass they leave behind.
  const crawlLamps = makeDots(ctx, {
    positions: lamps,
    born: crawlBorn,
    colour: "#dff1ff",
    colourB: "#ffffff",
    size: 0.0012,
    minPx: 1.2,
    maxPx: 3.5,
    gain: 1.8,
    twinkle: 0.15,
  });
  const crawlGlow = makeDots(ctx, {
    positions: glows,
    born: crawlBorn,
    colour: "#ff7a24",
    colourB: accent,
    size: 0.0022,
    minPx: 1.2,
    maxPx: 5,
    gain: 1.6,
    twinkle: 0.5,
  });
  const cMat = new T.Matrix4();
  const cScale = new T.Vector3();
  root.add(crawlers, crawlLamps.points, crawlGlow.points);
  // The train lengthening along the whole dawn line, from the first crawlers toward both poles:
  // their hot glass and lamps, read as a line of light once the planet is small.
  const TRAIN = crawlStory ? 1400 : 0;
  const trainPos: number[] = [];
  const trainBorn: number[] = [];
  for (let j = 0; j < TRAIN; j++) {
    const phi = (r() * 2 - 1) * 1.45;
    const n = sunDir
      .clone()
      .multiplyScalar(Math.cos(DAWN + (r() - 0.5) * 0.012))
      .addScaledVector(across, Math.sin(DAWN) * Math.cos(phi))
      .addScaledVector(along, Math.sin(DAWN) * Math.sin(phi))
      .normalize()
      .multiplyScalar(1.0006);
    trainPos.push(n.x, n.y, n.z);
    trainBorn.push(Math.min(0.99, (Math.abs(phi) / 1.45) * 0.9 + r() * 0.08));
  }
  const train = makeDots(ctx, {
    positions: trainPos.length ? trainPos : [0, 0, 0],
    born: trainBorn.length ? trainBorn : [1],
    colour: "#ff8a3a",
    colourB: "#fff1d8",
    size: 0.002,
    minPx: 1.2,
    maxPx: 3,
    gain: 1.7,
    twinkle: 0.4,
  });
  train.built.value = 0;
  train.points.visible = crawlStory;
  root.add(train.points);

  // --- Mass drivers: a coil track at a site, flinging a stream off the planet --------------------
  const DRIVERS = 12;
  /** The way the working drivers' streams leave, on average. */
  const streamOut = new T.Vector3();
  const rigs = siteDir.slice(0, DRIVERS).map((site, i) => {
    const f = frameOf(site);
    const start = f.n
      .clone()
      .addScaledVector(f.north, maxR * 1.6 + 0.02)
      .addScaledVector(f.e, 0.08)
      .normalize();
    // Each track runs west along the band; its stream climbs off the end, out toward the swarm's
    // orbit.
    const west = start.clone().addScaledVector(f.e, -0.22).normalize().multiplyScalar(1.006);
    // Followed out as freight, the track fires the other way along the same ground, east, so its
    // stream leaves away from the Sun, outward.
    const a = freight ? west : start.clone().multiplyScalar(1.003);
    const b = freight ? start.clone().multiplyScalar(1.006) : west;
    const dir = b.clone().sub(a).normalize();
    const up = b.clone().normalize();
    const out = dir
      .clone()
      .multiplyScalar(4.5)
      .addScaledVector(up, 2)
      .addScaledVector(sunDir, -2.5);
    if (i < drivers) streamOut.add(out.clone().normalize());
    // Followed out as freight, each stream is drawn three times as far before it fades.
    const F = freight ? 3 : 1;
    const rig = makeDriver(ctx, s, m, bag, {
      a,
      b,
      to: b.clone().addScaledVector(out, F),
      bend: up
        .clone()
        .multiplyScalar(0.6 * F)
        .addScaledVector(dir, 0.4 * F),
      coils: 30,
      coilSize: 0.005,
      slug: 0.0035,
      width: 0.35,
      cadence: 0.6,
      colour: i % 2 ? "#ffd08a" : "#ffe2a8",
      accent,
      seed: 110 + i * 3,
      count: 700,
    });
    root.add(rig.group);
    return rig;
  });
  streamOut.normalize();

  // --- The swarm's band in Mercury's sky ----------------------------------------------------------
  // The collectors on their orbits at 0.6 AU, all round the Sun and so all round Mercury: a belt
  // along the ecliptic, widest and nearest opposite the Sun, where the streams are going. Each
  // collector faces the Sun, so from inside the swarm its lit face is seen. Placed at its true
  // direction and drawn on a sphere kept inside the camera's range.
  const eclN = new T.Vector3(0, 1, 0).addScaledVector(sunDir, -sunDir.y).normalize();
  const eclW = eclN.clone().cross(sunDir).normalize();
  const BAND = freight ? 5000 : 0;
  const bandPos: number[] = [];
  const bandBorn: number[] = [];
  const q = new T.Vector3();
  let bandFar = 1;
  for (let j = 0; j < BAND; j++) {
    const ph = r() * Math.PI * 2;
    const u = r();
    const lat = (((r() - 0.5) * 2 * (5 * Math.PI)) / 180) * u;
    q.copy(sunDir)
      .multiplyScalar(Math.cos(ph))
      .addScaledVector(eclW, Math.sin(ph))
      .multiplyScalar(Math.cos(lat))
      .addScaledVector(eclN, Math.sin(lat))
      .multiplyScalar(SWARM_R)
      .add(sunPos);
    // Lost in the Sun's glare, and behind it.
    if (q.clone().normalize().dot(sunDir) > Math.cos((4 * Math.PI) / 180)) continue;
    q.multiplyScalar(0.05);
    bandFar = Math.max(bandFar, q.length());
    bandPos.push(q.x, q.y, q.z);
    bandBorn.push(Math.min(0.99, u * 0.6 + r() * 0.35));
  }
  const band = makeDots(ctx, {
    positions: bandPos.length ? bandPos : [0, 0, 0],
    born: bandBorn.length ? bandBorn : [1],
    colour: "#ffe2a0",
    colourB: "#fff7e0",
    size: 1,
    minPx: 1.2,
    maxPx: 2.2,
    gain: 1.4,
    twinkle: 0.3,
  });
  band.built.value = 0;
  band.points.visible = freight;
  root.add(band.points);

  // --- Camera: at the dawn line facing the Sun, then out to the whole planet --------------------
  const P0 = (siteDir[0] as THREE.Vector3).clone();
  const n0 = P0.clone().normalize();
  const tSun = sunDir.clone().addScaledVector(n0, -sunDir.dot(n0)).normalize();
  const side = n0.clone().cross(tSun).normalize();
  const azel = (v: THREE.Vector3): [number, number] => {
    const u = v.clone().normalize();
    return [Math.atan2(u.z, u.x), Math.asin(u.y)];
  };
  const [az0, el0] = azel(
    tSun.clone().multiplyScalar(-0.85).addScaledVector(n0, 0.42).addScaledVector(side, 0.25),
  );
  const [az1, el1] = azel(n0.clone().addScaledVector(tSun, -0.7).addScaledVector(side, 0.3));
  const [az2, el2] = azel(
    n0.clone().multiplyScalar(0.8).addScaledVector(sunDir, -0.55).addScaledVector(side, 0.35),
  );
  const [az3, el3] = azel(
    n0.clone().multiplyScalar(0.8).addScaledVector(sunDir, 0.05).addScaledVector(side, 0.6),
  );
  const shots: Shot[] = [
    { at: 0, d: 0.2, az: az0, el: el0, target: [P0.x, P0.y, P0.z] },
    { at: 0.45, d: 0.75, az: az1, el: el1, target: [P0.x * 0.8, P0.y * 0.8, P0.z * 0.8] },
    { at: 0.72, d: 3.0, az: az2, el: el2, target: [0, 0, 0] },
    { at: 1, d: 6, az: az3, el: el3, target: [0, 0, 0] },
  ];
  const xyz = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
  if (crawlStory) {
    // Low on the night side of the first crawler, looking back past it at the Sun on the
    // horizon; then up over the train as it lengthens, keeping the first site's mirrors in view
    // (a bright field that leaves the frame and comes back would flood it twice), and out to
    // high over the dawn line, which then runs across the planet from pole to pole. Worked out on
    // the planet, then turned with it.
    const c = (crawl[0] as (typeof crawl)[number]).at;
    const cn = c.clone().normalize();
    const night = sunDir.clone().addScaledVector(cn, -sunDir.dot(cn)).normalize().negate();
    const sideways = night.clone().cross(cn);
    const lift = c.clone().addScaledVector(cn, crawlSize * 1.6);
    const look = (v: THREE.Vector3) => azel(toWorld(v));
    const [ca0, ce0] = look(
      night.clone().multiplyScalar(0.82).addScaledVector(sideways, 0.25).addScaledVector(cn, 0.16),
    );
    const [ca1, ce1] = look(
      night.clone().multiplyScalar(0.75).addScaledVector(sideways, 0.3).addScaledVector(cn, 0.42),
    );
    const [ca2, ce2] = look(
      night.clone().multiplyScalar(0.7).addScaledVector(cn, 0.65).addScaledVector(sideways, 0.2),
    );
    // Not straight overhead, where the camera's up is undefined: 15 degrees toward the night.
    const tip = (15 * Math.PI) / 180;
    const [ca3, ce3] = look(
      cn.clone().multiplyScalar(Math.cos(tip)).addScaledVector(night, Math.sin(tip)),
    );
    // Over the first site's mirrors, sunward of the crawlers, so the field stays in view.
    const mid = c.clone().lerp(s0, 0.75);
    shots.splice(
      0,
      shots.length,
      { at: 0, d: crawlSize * 7, az: ca0, el: ce0, target: xyz(toWorld(lift)) },
      { at: 0.3, d: crawlSize * 22, az: ca1, el: ce1, target: xyz(toWorld(c)) },
      { at: 0.65, d: 0.3, az: ca2, el: ce2, target: xyz(toWorld(mid)) },
      { at: 1, d: 3.4, az: ca3, el: ce3, target: [0, 0, 0] },
    );
  } else if (glare) {
    // Low on the night side of the first site, looking across its mirror field into the glare of
    // the Sun on the horizon; then the story's own pull back, turned with the planet.
    const look = (v: THREE.Vector3) => azel(toWorld(v));
    const [ga0, ge0] = look(
      tSun.clone().multiplyScalar(-0.92).addScaledVector(n0, 0.1).addScaledVector(side, 0.12),
    );
    const [ga1, ge1] = look(n0.clone().addScaledVector(tSun, -0.7).addScaledVector(side, 0.3));
    const [ga2, ge2] = look(
      n0.clone().multiplyScalar(0.8).addScaledVector(sunDir, -0.55).addScaledVector(side, 0.35),
    );
    const [ga3, ge3] = look(
      n0.clone().multiplyScalar(0.8).addScaledVector(sunDir, 0.05).addScaledVector(side, 0.6),
    );
    const aim = P0.clone().addScaledVector(n0, 0.03);
    // Rising a little first, so the Sun's glare slides off the top of the frame slowly instead
    // of sweeping out of it in a few steps.
    const [gm, gme] = look(
      tSun.clone().multiplyScalar(-0.9).addScaledVector(n0, 0.28).addScaledVector(side, 0.15),
    );
    shots.splice(
      0,
      shots.length,
      { at: 0, d: 0.14, az: ga0, el: ge0, target: xyz(toWorld(aim)) },
      { at: 0.3, d: 0.22, az: gm, el: gme, target: xyz(toWorld(aim)) },
      { at: 0.55, d: 0.75, az: ga1, el: ge1, target: xyz(toWorld(P0.clone().multiplyScalar(0.8))) },
      // Aimed between the site and the planet's centre, which keeps the site in the frame as the
      // camera swings out over the turned planet.
      { at: 0.78, d: 3.0, az: ga2, el: ge2, target: xyz(toWorld(P0.clone().multiplyScalar(0.45))) },
      { at: 1, d: 6, az: ga3, el: ge3, target: [0, 0, 0] },
    );
  } else if (terminator) {
    // Low on the line beside the first site, looking along it past the sites still to open, the
    // day to one side and the night to the other; then up over the line as they open, keeping the
    // first in the frame, and out to high above it, where it crosses the planet. Worked out on
    // the planet, then turned with it.
    const look = (v: THREE.Vector3) => azel(toWorld(v));
    const dayAt = (n: THREE.Vector3) =>
      sunDir.clone().addScaledVector(n, -sunDir.dot(n)).normalize();
    const phi0 = (-(want - 1) / 2) * step;
    const ahead = toward
      .clone()
      .multiplyScalar(-Math.sin(phi0))
      .addScaledVector(northward, Math.cos(phi0));
    const t0 = lineAt(between, phi0 + 0.08);
    const [ta0, te0] = look(
      ahead
        .clone()
        .multiplyScalar(-0.88)
        .addScaledVector(t0, 0.42)
        .addScaledVector(dayAt(t0), -0.08),
    );
    const t1 = lineAt(between, phi0 / 2);
    const [ta1, te1] = look(
      ahead.clone().multiplyScalar(-0.55).addScaledVector(t1, 0.75).addScaledVector(dayAt(t1), 0.2),
    );
    // Not straight overhead, where the camera's up is undefined: tipped toward the day, which
    // keeps most of the disc lit.
    const over = lineAt(between, 0);
    const tip = (15 * Math.PI) / 180;
    const [ta2, te2] = look(
      over.clone().multiplyScalar(Math.cos(tip)).addScaledVector(dayAt(over), Math.sin(tip)),
    );
    shots.splice(
      0,
      shots.length,
      { at: 0, d: 0.3, az: ta0, el: te0, target: xyz(toWorld(t0)) },
      { at: 0.6, d: 1, az: ta1, el: te1, target: xyz(toWorld(t1.multiplyScalar(0.9))) },
      { at: 1, d: 3.4, az: ta2, el: te2, target: [0, 0, 0] },
    );
  } else if (lake) {
    // Over the one lake through most of the story, then back to see it on the morning band.
    const [la0, le0] = azel(
      n0.clone().multiplyScalar(0.75).addScaledVector(tSun, -0.6).addScaledVector(side, 0.25),
    );
    const [la1, le1] = azel(
      n0.clone().multiplyScalar(0.9).addScaledVector(tSun, -0.35).addScaledVector(side, 0.3),
    );
    const [la2, le2] = azel(
      n0.clone().multiplyScalar(0.8).addScaledVector(tSun, -0.6).addScaledVector(side, 0.35),
    );
    const [la3, le3] = azel(
      n0.clone().multiplyScalar(0.8).addScaledVector(sunDir, -0.45).addScaledVector(side, 0.45),
    );
    const mid = P0.clone().multiplyScalar(0.55);
    shots.splice(
      0,
      shots.length,
      { at: 0, d: 0.2, az: la0, el: le0, target: xyz(P0) },
      { at: 0.4, d: 0.13, az: la1, el: le1, target: xyz(P0) },
      { at: 0.65, d: 0.35, az: la2, el: le2, target: xyz(P0) },
      { at: 1, d: 1.5, az: la3, el: le3, target: xyz(mid) },
    );
  } else if (freight) {
    // On Mercury's sunward side and off to one side of the streams, looking out past the planet's
    // lit face as they fly away from the Sun toward the swarm's band.
    const w = eclN.clone().cross(sunDir).normalize();
    if (w.dot(streamOut) < 0) w.negate();
    const ahead = sunDir.clone().multiplyScalar(-8).addScaledVector(w, 4);
    const from = sunDir.clone().multiplyScalar(7).addScaledVector(w, -2).addScaledVector(eclN, 1.5);
    const [fa, fe] = azel(from.clone().sub(ahead));
    // Round over the sites onto the day side, then out behind the streams.
    const [da, de] = azel(n0.clone().multiplyScalar(0.7).addScaledVector(sunDir, 0.55));
    shots[2] = { at: 0.72, d: 4, az: da, el: de, target: [0, 0, 0] };
    shots[3] = { at: 1, d: from.distanceTo(ahead), az: fa, el: fe, target: xyz(ahead) };
  }
  for (const k of shots) {
    while (k.az - az0 > Math.PI) k.az -= Math.PI * 2;
    while (az0 - k.az > Math.PI) k.az += Math.PI * 2;
  }
  // Each shot turns the short way from the one before.
  for (let i = 1; i < shots.length; i++) {
    const k = shots[i] as Shot;
    const prev = (shots[i - 1] as Shot).az;
    while (k.az - prev > Math.PI) k.az -= Math.PI * 2;
    while (prev - k.az > Math.PI) k.az += Math.PI * 2;
  }
  // Narrow screens back off so the planet fits across.
  const beats = storyBeats(ctx);
  const pose = shotPath(T, shots, (pos, tgt) => {
    const k = Math.max(1, 1.3 / (camera.aspect || 1.6));
    if (k > 1) pos.sub(tgt).multiplyScalar(k).add(tgt);
  });

  const size = new T.Vector2();
  return {
    view: pose(0),
    beats,
    pose,
    update(time, _dt, p) {
      placeSun();
      sun.update(time, camera);
      world.update(time, camera);
      world.uniforms.uBump.value = 1 - ramp(camera.position.length(), 1.4, 2.8);
      const px = pixelScale(ctx, size);
      // Sites open one after another along the band, each pit widening and heating as it is
      // worked, its mirrors set out round it as it opens: the count grows smoothly, so nothing
      // appears at once.
      const opened = want * grow(p, 1 / want);
      siteDir.forEach((d, i) => {
        const on = ramp(opened - i, 0, 1);
        const age = ramp(p, (i / want) * 0.7 - 0.05, (i / want) * 0.7 + 0.35);
        world.site(i, d, on * maxR * (0.35 + 0.65 * age), on * (0.6 + 0.4 * age));
      });
      mirrors.built.value = opened / nSites;
      mirrors.update(time, px);
      oxygen.on.value = 1 - 0.5 * ramp(p, 0.4, 1);
      oxygen.update(time, px);
      if (lake) {
        tap.on.value = ramp(p, 0.15, 0.35);
        tap.len.value = 1.05 * ramp(p, 0.15, 0.4);
        tap.update(time, px);
      }
      if (crawlStory) {
        train.built.value = ramp(p, 0.55, 0.95);
        train.update(time, px);
      }
      if (freight) {
        // Kept inside the camera's range, as the Sun is.
        band.points.scale.setScalar(Math.min(1, (camera.far * 0.35) / bandFar));
        band.built.value = ramp(p, 0.3, 0.85);
        band.update(time, px);
      }
      // The crawler line lengthens as the work spreads, each new crawler rolling out.
      const crawling = 1 + (nCrawl - 1) * grow(p, 0);
      for (let j = 0; j < CRAWLERS; j++) {
        const c = crawl[j] as (typeof crawl)[number];
        const g = ramp(crawling - j, 0, 1) * crawlSize;
        crawlers.setMatrixAt(j, cMat.compose(c.at, c.q, cScale.set(g * 1.1, g * 0.35, g * 0.6)));
      }
      crawlers.instanceMatrix.needsUpdate = true;
      crawlLamps.built.value = crawling / CRAWLERS;
      crawlGlow.built.value = crawling / CRAWLERS;
      crawlLamps.update(time, px);
      crawlGlow.update(time, px);
      // Drivers come into service one after another, the first from the start: each track's
      // coils are laid along it, then it starts firing.
      const serving = drivers * grow(p, 1 / drivers);
      rigs.forEach((rig, i) => {
        const on = ramp(serving - i, 0, 1);
        rig.group.visible = on > 0;
        rig.laid(ramp(on, 0, 0.6));
        rig.firing(ramp(on, 0.45, 1));
        rig.update(time, px);
      });
    },
    dispose() {
      sky.dispose();
      sun.dispose();
      world.dispose();
      mirrors.dispose();
      oxygen.dispose();
      tap.dispose();
      train.dispose();
      band.dispose();
      crawlLamps.dispose();
      crawlGlow.dispose();
      for (const rig of rigs) rig.dispose();
      bag.dispose();
    },
  };
};

export default mercury;
