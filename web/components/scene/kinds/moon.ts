/**
 * The Moon being settled. The story opens over the first outpost at the south pole, the Sun on the
 * horizon and the Earth hanging low beyond it, then pulls back as the Moon fills with work:
 *
 * - bases: outposts of modules, solar towers and landers, the pole first, then across the near
 *   side, their lights showing on the night side;
 * - mines: pits cut into the regolith, the shadowed polar craters first, each glowing where ore is
 *   cooked, rovers crawling round it;
 * - driver: a mass driver on Mare Tranquillitatis, slugs racing up its coils and streaming to space;
 * - domes: glass domes beside the bases, green and lit inside;
 * - farside (with telescopes): the far end is a base on the far side instead of the dish, the
 *   relays linking it to the pole and to a base on the near side;
 * - telescopes: a radio dish in a far-side crater, quiet from Earth, linked home by relays over
 *   the poles;
 * - night: the story is a base riding into the long night. It opens on a base near the equator in
 *   late afternoon (the poles have peaks of near-constant sun; everywhere else the night lasts
 *   about 14.8 days), the Sun sinking as the terminator sweeps across. Each base folds its mirrors
 *   flat as its Sun goes down, and its buried heat store glows once it is dark, carrying the power
 *   through;
 * - motif: the story opens in a crater at the south pole instead, the Sun on its horizon and its
 *   floor in shadow that never lifts (lib/space/pole.ts): rovers drawing ice (ice), a rover's dome
 *   over the floor frosting its cold trap (harvester), masts on the sunlit rim signalling rovers
 *   below (masts), a robotic vault in the floor (vault), claims round the pole lit as they are
 *   filed and fading when they lapse (claims), or oxygen plants on the rim filling their tanks
 *   (oxygen). Two motifs open on a sunlit plain instead, in the Sun the rest of the story has: a
 *   refinery turning regolith into ingots, glass and oxygen (refinery), or a base growing into a
 *   town that no longer needs supplies from Earth (settlement).
 *
 * Units are lunar radii; the Earth sits at its true distance, 221 radii. The Moon is turned south
 * up, so the pole the story starts on is the top of the frame. Bases are drawn far larger than
 * life so they read up close. Every base, dome and mine grows into place in turn (modules swell,
 * towers rise, pits widen), and landers come and go from the first base once it is working.
 */

import type * as THREE from "three";
import { makeEarth } from "../lib/bodies.ts";
import { rng } from "../lib/particles.ts";
import { Bag, growable, materials, shapes } from "../lib/space/craft.ts";
import { makeDriver } from "../lib/space/driver.ts";
import {
  addSunlight,
  choice,
  farAway,
  flag,
  grow,
  grower,
  ll,
  makeBackdrop,
  pixelScale,
  ramp,
  type Shot,
  share,
  shotPath,
  storyBeats,
} from "../lib/space/kit.ts";
import { makeDots, makeFlow } from "../lib/space/points.ts";
import { makePole, PLAIN_MOTIFS, POLE_MOTIFS, type PoleMotif } from "../lib/space/pole.ts";
import { makeRibbons } from "../lib/space/ribbons.ts";
import { makeWorld } from "../lib/space/rock.ts";
import type { Kind } from "../types.ts";

/** Outposts (longitude, latitude), in the order they are built. */
const BASES: [number, number][] = [
  [-40, -88.8],
  [-30, -86],
  [40, -85],
  [120, -84.5],
  [-110, -85],
  [10, -81],
  [24, 10],
  [-26, 8],
  [-60, -10],
  [60, 15],
  [-5, -43],
  [0, 60],
  [-90, 30],
  [90, -30],
  [150, -40],
  [-150, 20],
  [40, -60],
  [-40, -65],
  [80, 50],
  [-120, -55],
];
/** Mines: shadowed polar craters for ice first, then regolith across the near side. */
const MINES: [number, number][] = [
  [60, -87.5],
  [-70, -84],
  [150, -86],
  [-10, -78],
  [33, 4],
  [10, 14],
  [-55, -15],
  [70, 20],
  [10, 40],
  [-100, -50],
  [120, 30],
  [-140, -10],
];
const DISH: [number, number] = [180, -6];
/** With night, the order bases go up in: the near side's low latitudes first, then the poles. */
const NIGHT_ORDER = [6, 7, 10, 9, 8, 0, 1, 2, 3, 4, 5, 11, 12, 13, 14, 15, 16, 17, 18, 19];
/** With night, the Sun's longitude along the story, degrees: it starts 9 degrees up at the first
 * base, sets there at about 0.3 and is far below by the end, quickening as the story pulls out. */
const nightSunLon = (p: number) => -56.5 - 15.2 * p - 54.8 * p * p;
/** The Sun's latitude on the Moon stays within 1.5 degrees of the equator. */
const NIGHT_SUN_LAT = -1.5;
/** With a motif, the crater the story opens in: 50 km across (the size of Haworth or Shoemaker),
 * its floor 6 km below the rim, a short way across the pole from the first base. */
const CRATER: [number, number] = [140, -89.2];
const CRATER_R = 0.0144;
const CRATER_DEPTH = 0.24;
/** With a motif, how high the Sun stands over the pole, degrees: about the most it ever does. */
const POLE_SUN = 1.5;
/** With refinery or settlement, the plain the story opens on instead: Mare Crisium for the
 * refinery, Mare Fecunditatis for the town, both a little past noon under the Sun the rest of the
 * Moon has (about 34 and 31 degrees up). */
const PLAINS: Partial<Record<PoleMotif, [number, number]>> = {
  refinery: [59, 17],
  settlement: [51, -8],
};

const moon: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera } = ctx;
  const bases = share(ctx, "bases", 0.3);
  const mines = share(ctx, "mines", 0);
  const domes = share(ctx, "domes", 0);
  const driver = flag(ctx, "driver", false);
  const telescopes = flag(ctx, "telescopes", false);
  const farside = telescopes && flag(ctx, "farside", false);
  const night = flag(ctx, "night", false);
  const motif: PoleMotif | "none" = night
    ? "none"
    : choice<PoleMotif | "none">(ctx, "motif", POLE_MOTIFS, "none");
  const plain = motif !== "none" && PLAIN_MOTIFS.includes(motif) ? PLAINS[motif] : undefined;
  const inCrater = motif !== "none" && !plain;
  const accent = ctx.colour;
  const bag = new Bag();
  const baseList = night ? NIGHT_ORDER.map((i) => BASES[i] as [number, number]) : BASES;
  const first = baseList[0] as [number, number];

  // The first base is the top of the frame: South up, the group turning the Moon half over about
  // x, so the pole is; with night, turned so the first base's ground is level under the camera.
  const group = new T.Group();
  if (night) group.quaternion.setFromUnitVectors(ll(T, ...first), new T.Vector3(0, 1, 0));
  else group.rotation.x = Math.PI;
  scene.add(group);
  const toWorld = (v: THREE.Vector3) => v.clone().applyQuaternion(group.quaternion);
  // With a motif the Sun keeps the same bearing but sits as low over the pole as it really does.
  const poleSun = (POLE_SUN * Math.PI) / 180;
  const sunLocal = night
    ? ll(T, nightSunLon(0), NIGHT_SUN_LAT)
    : inCrater
      ? new T.Vector3(-0.35, 0, -0.93)
          .normalize()
          .multiplyScalar(Math.cos(poleSun))
          .setY(-Math.sin(poleSun))
      : new T.Vector3(-0.35, -0.12, -0.93).normalize();
  const sunWorld = toWorld(sunLocal);
  const sunPos = sunWorld.clone().multiplyScalar(1e5);
  const sky = makeBackdrop(ctx);
  const light = addSunlight(ctx, sunWorld, 3.4, 0.08);
  const world = makeWorld(ctx, {
    map: "moon.jpg",
    radius: 1,
    sun: sunPos,
    gain: 0.95,
    hot: "#ff8a3a",
  });
  group.add(world.mesh);
  // The motif's site: the crater (cut into the ground here) or the plain.
  const siteAt = ll(T, ...(plain ?? CRATER));
  if (inCrater) world.crater(toWorld(siteAt), CRATER_R, CRATER_DEPTH);
  const earth = makeEarth(ctx, { sun: sunPos });
  scene.add(earth.group);
  const placeEarth = farAway(ctx, earth.group, toWorld(new T.Vector3(1, 0, 0)), 221, 3.67);

  const s = shapes(ctx, bag);
  const m = materials(ctx, bag);
  m.setHeat(0.4);
  const r = rng(71);
  /** A frame on the surface at (lon, lat): normal, east, north. */
  const frameAt = (lon: number, lat: number) => {
    const n = ll(T, lon, lat);
    const e = new T.Vector3(0, 1, 0).cross(n);
    if (e.lengthSq() < 1e-6) e.set(1, 0, 0);
    e.normalize();
    return { n, e, north: n.clone().cross(e) };
  };
  const mat4 = new T.Matrix4();
  const q = new T.Quaternion();
  const qa = new T.Quaternion();
  const place = (
    lon: number,
    lat: number,
    dx: number,
    dy: number,
    lift: number,
    heading: number,
    scale: [number, number, number],
    lie = false,
  ) => {
    const f = frameAt(lon, lat);
    const p = f.n.clone().addScaledVector(f.e, dx).addScaledVector(f.north, dy).normalize();
    q.setFromUnitVectors(new T.Vector3(0, 1, 0), p);
    q.multiply(qa.setFromAxisAngle(new T.Vector3(0, 1, 0), heading));
    if (lie) q.multiply(qa.setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2));
    return mat4.compose(p.multiplyScalar(1 + lift), q, new T.Vector3(...scale)).clone();
  };

  // --- Bases: modules, solar towers, a lander and lights at each site ---------------------------
  const nBases = BASES.length;
  const modules = new T.InstancedMesh(s.cyl, m.hull, nBases * 4);
  // With night they are the mirrors that charge the heat stores by day.
  const towers = new T.InstancedMesh(s.box, night ? m.film : m.panel, nBases * 3);
  const landers = new T.InstancedMesh(s.cone, m.hull, nBases);
  const pads = new T.InstancedMesh(s.cyl, m.accent, nBases);
  bag.add({
    dispose: () => {
      for (const x of [modules, towers, landers, pads]) x.dispose();
    },
  });
  const lightPos: number[] = [];
  const lightBorn: number[] = [];
  const storePos: number[] = [];
  baseList.forEach(([lon, lat], i) => {
    const k = 0.0045;
    for (let j = 0; j < 4; j++) {
      const a = j * 1.6 + r();
      modules.setMatrixAt(
        i * 4 + j,
        place(
          lon,
          lat,
          Math.cos(a) * k * 1.6,
          Math.sin(a) * k * 1.6,
          0.0012,
          a,
          [0.0028, 0.008, 0.0028],
          true,
        ),
      );
    }
    for (let j = 0; j < 3; j++) {
      const a = 2 + j * 2.1;
      towers.setMatrixAt(
        i * 3 + j,
        place(
          lon,
          lat,
          Math.cos(a) * k * 4,
          Math.sin(a) * k * 4,
          0.007,
          a,
          [0.0045, 0.014, 0.0005],
        ),
      );
    }
    landers.setMatrixAt(i, place(lon, lat, k * 3, -k * 2.5, 0.0025, 0, [0.0035, 0.005, 0.0035]));
    pads.setMatrixAt(i, place(lon, lat, k * 3, -k * 2.5, 0.0001, 0, [0.009, 0.0002, 0.009]));
    {
      // The heat store, buried beside the modules, under its mound.
      const f = frameAt(lon, lat);
      const p = f.n
        .clone()
        .addScaledVector(f.e, -k * 2.6)
        .addScaledVector(f.north, k * 1.4)
        .normalize()
        .multiplyScalar(1.0015);
      storePos.push(p.x, p.y, p.z);
    }
    for (let j = 0; j < 40; j++) {
      const f = frameAt(lon, lat);
      const p = f.n
        .clone()
        .addScaledVector(f.e, (r() - 0.5) * 0.03)
        .addScaledVector(f.north, (r() - 0.5) * 0.03)
        .normalize()
        .multiplyScalar(1.002);
      lightPos.push(p.x, p.y, p.z);
      lightBorn.push(Math.min(0.99, i / nBases + r() * 0.02));
    }
  });
  group.add(modules, towers, landers, pads);
  // Modules swell into place, towers rise from their feet, the lander sets down on its pad.
  const moduleGrow = growable(T, modules);
  // Towers rise from their feet like the rest, and with night fold flat about their feet as their
  // Sun goes down; one writer does both, so neither undoes the other.
  const towerAt = Array.from({ length: nBases * 3 }, (_, i) => {
    towers.getMatrixAt(i, mat4);
    const at = { p: new T.Vector3(), q: new T.Quaternion(), s: new T.Vector3() };
    mat4.decompose(at.p, at.q, at.s);
    return at;
  });
  const towerState = new Float32Array(nBases * 3 * 2).fill(-1);
  const tFoot = new T.Vector3();
  const tSize = new T.Vector3();
  const tQ = new T.Quaternion();
  const tFold = new T.Quaternion();
  const tUp = new T.Vector3();
  const X = new T.Vector3(1, 0, 0);
  const setTower = (i: number, k: number, fold: number) => {
    // The state is float32: compare in float32, or every frame would rewrite every tower.
    if (towerState[i * 2] === Math.fround(k) && towerState[i * 2 + 1] === Math.fround(fold)) return;
    towerState[i * 2] = k;
    towerState[i * 2 + 1] = fold;
    const at = towerAt[i] as (typeof towerAt)[number];
    const spread = Math.max(1e-4, Math.min(1, k * 2.5));
    tSize.set(at.s.x * spread, at.s.y * Math.max(k, 1e-4), at.s.z * spread);
    // Down to the foot, then up the folded panel's own length: it turns about its bottom edge,
    // stopping a little short of flat so it never sits in the ground.
    tFoot
      .set(0, -0.5 * at.s.y, 0)
      .applyQuaternion(at.q)
      .add(at.p);
    tQ.copy(at.q).multiply(tFold.setFromAxisAngle(X, fold * 1.43));
    tFoot.add(tUp.set(0, 0.5 * tSize.y, 0).applyQuaternion(tQ));
    towers.setMatrixAt(i, mat4.compose(tFoot, tQ, tSize));
    towers.instanceMatrix.needsUpdate = true;
  };
  const landerGrow = growable(T, landers, -0.5);
  const padGrow = growable(T, pads);
  const lights = makeDots(ctx, {
    positions: lightPos,
    born: lightBorn,
    colour: "#ffd08a",
    colourB: "#fff4dc",
    size: 0.0018,
    minPx: 1.2,
    maxPx: 5,
    gain: 1.8,
    twinkle: 0.3,
    night: sunWorld,
  });
  group.add(lights.points);
  // Each base's heat store, glowing through its mound once its Sun has set (with night only).
  const stores = makeDots(ctx, {
    positions: storePos,
    born: new Float32Array(nBases),
    colour: "#ff6a1a",
    colourB: "#ffb060",
    size: 0.0045,
    minPx: 2.5,
    maxPx: 12,
    gain: 2.2,
    twinkle: 0.15,
  });
  for (let i = 0; i < nBases; i++) stores.setOn(i, 0);
  stores.points.visible = night;
  group.add(stores.points);
  /** Each base's ground, for the height of its Sun. */
  const baseN = baseList.map(([lon, lat]) => ll(T, lon, lat));

  // --- Mines and their rovers --------------------------------------------------------------------
  const roverPos: number[] = [];
  const roverBorn: number[] = [];
  /** Each rover's mine frame (normal, east, north), its loop's radius, phase and speed. */
  const roverWay: { f: ReturnType<typeof frameAt>; d: number; a: number; w: number }[] = [];
  MINES.forEach(([lon, lat], i) => {
    const f = frameAt(lon, lat);
    for (let j = 0; j < 30; j++) {
      const a = r() * Math.PI * 2;
      const d = 0.01 + r() * 0.03;
      // A haul road round the pit, a few minutes a lap, some running each way.
      roverWay.push({ f, d, a, w: (0.012 + r() * 0.02) * (r() < 0.5 ? -1 : 1) });
      const p = f.n
        .clone()
        .addScaledVector(f.e, Math.cos(a) * d)
        .addScaledVector(f.north, Math.sin(a) * d)
        .normalize()
        .multiplyScalar(1.002);
      roverPos.push(p.x, p.y, p.z);
      roverBorn.push(Math.min(0.99, i / MINES.length + r() * 0.03));
    }
  });
  // Each working mine's furnace, a glow that reads from orbit.
  const furnacePos = MINES.flatMap(([lon, lat]) => {
    const p = ll(T, lon, lat, 1.004);
    return [p.x, p.y, p.z];
  });
  const furnaces = makeDots(ctx, {
    positions: furnacePos,
    born: MINES.map((_, i) => (i + 0.5) / MINES.length),
    colour: "#ff9a4a",
    colourB: "#ffd08a",
    size: 0.012,
    minPx: 3,
    maxPx: 14,
    gain: 1.6,
    twinkle: 0.3,
  });
  group.add(furnaces.points);
  const rovers = makeDots(ctx, {
    positions: roverPos,
    born: roverBorn,
    colour: "#ffb070",
    colourB: accent,
    size: 0.0012,
    minPx: 1.2,
    maxPx: 4,
    gain: 1.5,
    twinkle: 0.6,
  });
  group.add(rovers.points);

  // --- Domes: glass over gardens ----------------------------------------------------------------
  const DOMES = 16;
  const domeGeo = bag.add(new T.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2));
  const domeMat = bag.add(
    new T.MeshStandardMaterial({
      color: "#bfe4ff",
      metalness: 0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.38,
      emissive: "#ffcf8a",
      emissiveIntensity: 0.9,
      depthWrite: false,
    }),
  );
  const garden = bag.add(
    new T.MeshBasicMaterial({ color: new T.Color("#3fa84a").multiplyScalar(1.6) }),
  );
  const domeMesh = new T.InstancedMesh(domeGeo, domeMat, DOMES);
  const gardenMesh = new T.InstancedMesh(s.cyl, garden, DOMES);
  bag.add({
    dispose: () => {
      for (const x of [domeMesh, gardenMesh]) x.dispose();
    },
  });
  for (let i = 0; i < DOMES; i++) {
    const [lon, lat] = baseList[i % nBases] as [number, number];
    const k = 0.0045;
    const a = 4.2 + Math.floor(i / nBases) * 1.4;
    const rad = 0.0055;
    domeMesh.setMatrixAt(
      i,
      place(lon, lat, Math.cos(a) * k * 3, Math.sin(a) * k * 3, 0, 0, [rad, rad * 0.8, rad]),
    );
    gardenMesh.setMatrixAt(
      i,
      place(lon, lat, Math.cos(a) * k * 3, Math.sin(a) * k * 3, 0.0003, 0, [
        rad * 1.8,
        0.0004,
        rad * 1.8,
      ]),
    );
  }
  group.add(domeMesh, gardenMesh);
  const domeGrow = growable(T, domeMesh);
  const gardenGrow = growable(T, gardenMesh);

  // --- The mass driver ---------------------------------------------------------------------------
  const dA = ll(T, 19, 7, 1.004);
  const dB = ll(T, 31, 7, 1.004);
  const dirOut = dB.clone().sub(dA).normalize();
  const upOut = dB.clone().normalize();
  const rig = makeDriver(ctx, s, m, bag, {
    a: dA,
    b: dB,
    to: dB.clone().addScaledVector(dirOut, 4.5).addScaledVector(upOut, 1.8),
    bend: upOut.clone().multiplyScalar(0.8),
    coils: 48,
    coilSize: 0.006,
    slug: 0.004,
    width: 0.25,
    cadence: 0.7,
    colour: "#fff0c8",
    accent,
    seed: 81,
    count: 1800,
  });
  rig.group.visible = driver;
  group.add(rig.group);

  // --- The far-side dish and the relays over the poles -------------------------------------------
  const teleGroup = new T.Group();
  teleGroup.visible = telescopes;
  group.add(teleGroup);
  const dishGeo = bag.add(
    new T.SphereGeometry(1, 32, 8, 0, Math.PI * 2, Math.PI * 0.78, Math.PI * 0.22),
  );
  const dishMat = bag.add(
    new T.MeshStandardMaterial({
      color: "#d8dce4",
      metalness: 0.8,
      roughness: 0.25,
      wireframe: true,
    }),
  );
  const dish = new T.Mesh(dishGeo, dishMat);
  {
    const f = frameAt(...DISH);
    dish.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), f.n.clone().negate());
    dish.position.copy(f.n).multiplyScalar(1.0 + 0.06 * 0.95);
    dish.scale.setScalar(0.06);
  }
  const dishRing = new T.Mesh(s.ring, m.dark);
  dishRing.position.copy(ll(T, ...DISH, 1.002));
  dishRing.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), ll(T, ...DISH));
  dishRing.scale.setScalar(0.07);
  const smallDishes = new T.InstancedMesh(s.cone, m.hull, 6);
  bag.add({ dispose: () => smallDishes.dispose() });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    smallDishes.setMatrixAt(
      i,
      place(
        DISH[0],
        DISH[1],
        Math.cos(a) * 0.09,
        Math.sin(a) * 0.09,
        0.004,
        0,
        [0.008, 0.006, 0.008],
      ),
    );
  }
  const dishGroup = new T.Group();
  dishGroup.visible = !farside;
  dishGroup.add(dish, dishRing, smallDishes);
  teleGroup.add(dishGroup);
  // With farside, a base stands where the dish would: modules round a pad, drawn as large as the
  // dish so it reads from the far shot, its lamps lit as it grows.
  const FAR_MODS = 6;
  const farMods = new T.InstancedMesh(s.cyl, m.hull, FAR_MODS);
  bag.add({ dispose: () => farMods.dispose() });
  for (let i = 0; i < FAR_MODS; i++) {
    const a = (i / FAR_MODS) * Math.PI * 2;
    farMods.setMatrixAt(
      i,
      place(
        DISH[0],
        DISH[1],
        Math.cos(a) * 0.035,
        Math.sin(a) * 0.035,
        0.006,
        a,
        [0.014, 0.04, 0.014],
        true,
      ),
    );
  }
  const farPad = new T.Mesh(s.cyl, m.accent);
  farPad.position.copy(ll(T, ...DISH, 1.0005));
  farPad.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), ll(T, ...DISH));
  farPad.scale.set(0.03, 0.0008, 0.03);
  const farGroup = new T.Group();
  farGroup.visible = farside;
  farGroup.add(farMods, farPad);
  teleGroup.add(farGroup);
  const farGrow = growable(T, farMods);
  const farPadGrow = grower(farPad);
  const farLamps = makeDots(ctx, {
    positions: Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      const f = frameAt(...DISH);
      const v = f.n
        .clone()
        .addScaledVector(f.e, Math.cos(a) * (0.02 + (i % 3) * 0.012))
        .addScaledVector(f.north, Math.sin(a) * (0.02 + (i % 3) * 0.012))
        .normalize()
        .multiplyScalar(1.012);
      return [v.x, v.y, v.z];
    }).flat(),
    born: Array.from({ length: 12 }, (_, i) => 0.25 + i * 0.03),
    colour: "#ffd08a",
    colourB: accent,
    size: 0.012,
    minPx: 2.4,
    maxPx: 8,
    gain: 1.8,
    twinkle: 0.3,
  });
  farGroup.add(farLamps.points);
  const smallGrow = growable(T, smallDishes, -0.5);
  const ringGrow = grower(dishRing);
  const relayDots = makeDots(ctx, {
    positions: new Float32Array(6),
    colour: "#dff6ff",
    colourB: accent,
    size: 0.03,
    minPx: 3,
    maxPx: 8,
    gain: 1.8,
    twinkle: 0,
  });
  // Four links (each relay to the far end and to the pole), and with farside two more, each relay
  // to a base on the near side.
  const LINKS = farside ? 6 : 4;
  const relayLinks = makeRibbons(
    ctx,
    Array.from({ length: LINKS }, (_, i) => ({
      points: [new T.Vector3(), new T.Vector3()],
      born: i / LINKS,
    })),
    { colour: "#9fe8ff", pulse: accent, width: 1.1, pulses: 3, speed: 0.7, base: 0.6 },
  );
  teleGroup.add(relayDots.points, relayLinks.mesh);
  const relayAttr = relayDots.points.geometry.getAttribute("position") as THREE.BufferAttribute;
  const dishTop = ll(T, ...DISH, 1.01);
  const poleBase = ll(T, ...first, 1.01);
  const relay = [new T.Vector3(), new T.Vector3()];
  const nearBase = ll(T, ...(BASES[6] as [number, number]), 1.01);
  const relayPts = [
    [relay[0] as THREE.Vector3, dishTop],
    [relay[1] as THREE.Vector3, dishTop],
    [relay[0] as THREE.Vector3, poleBase],
    [relay[1] as THREE.Vector3, poleBase],
    [relay[0] as THREE.Vector3, nearBase],
    [relay[1] as THREE.Vector3, nearBase],
  ].slice(0, LINKS);

  // --- Landers coming and going from the first base ---------------------------------------------
  const padUp = ll(T, ...first, 1.003);
  const hop = (seed: number, out: boolean) => {
    const f = makeFlow(ctx, {
      count: 90,
      colour: "#fff2d8",
      colourB: accent,
      size: 0.004,
      minPx: 1.6,
      maxPx: 5,
      rate: 0.018,
      width: 0.004,
      seed,
      packets: 3,
      gain: 1.6,
      accel: out ? 1.6 : 0.6,
    });
    // Up to a parking orbit toward the Earth, or back down from it.
    const high = padUp
      .clone()
      .multiplyScalar(1.35)
      .add(new T.Vector3(0.18, 0, 0.12));
    f.from.copy(out ? padUp : high);
    f.to.copy(out ? high : padUp);
    f.bend.copy(padUp).multiplyScalar(0.12);
    group.add(f.points);
    return f;
  };
  const landersOut = hop(91, true);
  const landersIn = hop(92, false);

  // --- The polar crater, with a motif --------------------------------------------------------------
  const pole =
    motif !== "none"
      ? makePole(motif, {
          ctx,
          s,
          m,
          bag,
          parent: group,
          centre: siteAt,
          radius: CRATER_R,
          sun: sunLocal,
          pole: new T.Vector3(0, -1, 0),
        })
      : undefined;

  // --- Camera: over the first outpost, out to the whole Moon -------------------------------------
  const azel = (v: THREE.Vector3): [number, number] => {
    const u = v.clone().normalize();
    return [Math.atan2(u.z, u.x), Math.asin(u.y)];
  };
  const base0 = toWorld(ll(T, ...first, 1.0));
  const T0: [number, number, number] = [base0.x, base0.y, base0.z];
  let shots: Shot[];
  if (night) {
    // Low over the first base from the south, the setting Sun to the west and the night coming
    // in from the east, across the frame; then up and out until the terminator crosses the disc,
    // the lit crescent to the west and the dark side's bases glowing.
    const f = frameAt(...first);
    const e0 = toWorld(f.e);
    const n0 = toWorld(f.north);
    const up = new T.Vector3(0, 1, 0);
    const [a0, b0] = azel(
      up.clone().multiplyScalar(0.3).addScaledVector(n0, -0.85).addScaledVector(e0, 0.12),
    );
    const [a1, b1] = azel(
      up.clone().multiplyScalar(0.8).addScaledVector(n0, -0.55).addScaledVector(e0, 0.1),
    );
    const [a2, b2] = azel(toWorld(ll(T, 8, -4)));
    // The last view stands west of the bases, toward the Sun, so the terminator runs near the
    // middle of the disc: the day side carries the frame while the bases glow in the night half.
    const [a3, b3] = azel(toWorld(ll(T, -30, -15)));
    const mid = base0.clone().multiplyScalar(0.35);
    shots = [
      { at: 0, d: 0.1, az: a0, el: b0, target: T0 },
      { at: 0.34, d: 0.7, az: a1, el: b1, target: T0 },
      { at: 0.65, d: 2.6, az: a2, el: b2, target: [mid.x, mid.y, mid.z] },
      { at: 1, d: 3.6, az: a3, el: b3, target: [0, 0, 0] },
    ];
  } else if (pole) {
    // From the Sun's side, low across the crater: the floor dark below, the far wall's crest lit
    // and the masts or cables on it catching the light; then up and out, over the pole's claims or
    // to the whole Moon.
    const c = toWorld(siteAt);
    const sw = toWorld(pole.sunward);
    const dir = (k: number) =>
      c
        .clone()
        .multiplyScalar(k)
        .addScaledVector(sw, Math.sqrt(1 - k * k));
    const [a0, b0] = azel(dir(0.6));
    const [a1, b1] = azel(dir(0.75));
    const [a2, b2] = azel(dir(0.82));
    const C0: [number, number, number] = [c.x, c.y, c.z];
    const claims = motif === "claims";
    const south = toWorld(new T.Vector3(0, -1, 0));
    const [a3, b3] = claims ? azel(dir(0.8)) : azel(toWorld(ll(T, 38, -32)));
    const f0 = toWorld(pole.focus);
    // The plants, the refinery and the town are built over the first third: the camera holds on
    // them, drawing back a little, before it pulls out.
    const held = motif === "oxygen" || plain !== undefined;
    const hold: Shot[] = held
      ? [{ at: 0.3, d: pole.near * 1.8, az: a0 + 0.08, el: b0 + 0.04, target: [f0.x, f0.y, f0.z] }]
      : [];
    shots = [
      { at: 0, d: pole.near, az: a0, el: b0, target: [f0.x, f0.y, f0.z] },
      ...hold,
      { at: held ? 0.5 : 0.35, d: 0.13, az: a1, el: b1, target: C0 },
      {
        at: held ? 0.75 : 0.7,
        d: claims ? 0.42 : 1,
        az: a2,
        el: b2,
        target: claims ? [south.x, south.y, south.z] : [c.x * 0.9, c.y * 0.9, c.z * 0.9],
      },
      {
        at: 1,
        d: claims ? 0.75 : 4.3,
        az: a3,
        el: b3,
        target: claims ? [south.x * 0.9, south.y * 0.9, south.z * 0.9] : [0, 0, 0],
      },
    ];
  } else {
    const [az0, el0] = azel(new T.Vector3(-0.92, 0.26, 0.2));
    const [az1, el1] = azel(new T.Vector3(-0.85, 0.36, 0.3));
    const endDir = toWorld(ll(T, telescopes ? 150 : 38, -32));
    const [az3, el3] = azel(endDir);
    const midDir = toWorld(ll(T, telescopes ? 100 : 30, -50));
    const [az2, el2] = azel(midDir);
    shots = [
      { at: 0, d: 0.09, az: az0, el: el0, target: T0 },
      { at: 0.3, d: 0.75, az: az1, el: el1, target: [0, 0.88, 0] },
      { at: 0.65, d: 3.2, az: az2, el: el2, target: [0, 0.1, 0] },
      { at: 1, d: 4.3, az: az3, el: el3, target: [0, 0, 0] },
    ];
  }
  const az0 = (shots[0] as Shot).az;
  for (const k of shots) {
    while (k.az - az0 > Math.PI) k.az -= Math.PI * 2;
    while (az0 - k.az > Math.PI) k.az += Math.PI * 2;
  }
  const pose = shotPath(T, shots);

  const size = new T.Vector2();
  const rv = new T.Vector3();
  const sites = MINES.map(([lon, lat]) => ll(T, lon, lat));
  return {
    view: pose(0),
    beats: storyBeats(ctx),
    pose,
    update(time, _dt, p) {
      if (night) {
        // The Sun moves west across the sky; the world, the Earth's phase, the night lights and
        // the lamp all follow it.
        const lon = (nightSunLon(p) * Math.PI) / 180;
        const lat = (NIGHT_SUN_LAT * Math.PI) / 180;
        sunLocal.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
        sunWorld.copy(sunLocal).applyQuaternion(group.quaternion);
        sunPos.copy(sunWorld).multiplyScalar(1e5);
        light.sun.position.copy(sunWorld).multiplyScalar(10);
      }
      placeEarth();
      world.update(time, camera);
      earth.update(time * 0.3, camera);
      const px = pixelScale(ctx, size);
      const dist = camera.position.length();
      world.uniforms.uBump.value = 1 - ramp(dist, 1.3, 2.6);
      const g = (first: number) => grow(p, first);
      // Bases in their order (the pole first, or with night the near side's low latitudes): the
      // first is there from the start, each next one goes up over its share of the story, pad and
      // modules first, then towers, then its lander.
      const nb = Math.max(1, nBases * bases * g(1 / (nBases * Math.max(bases, 0.05))));
      for (let i = 0; i < nBases; i++) {
        const k = nb - i;
        padGrow.set(i, ramp(k, 0, 0.35));
        for (let j = 0; j < 4; j++)
          moduleGrow.set(i * 4 + j, ramp(k, 0.1 + j * 0.08, 0.45 + j * 0.08));
        // With night: the height of this base's Sun, degrees. Mirrors fold flat from 7 degrees
        // to 1.5; the store glows once the Sun is down.
        const sunUp = night
          ? (Math.asin(Math.max(-1, Math.min(1, (baseN[i] as THREE.Vector3).dot(sunLocal)))) *
              180) /
            Math.PI
          : 90;
        const fold = night ? 1 - ramp(sunUp, 1.5, 7) : 0;
        for (let j = 0; j < 3; j++)
          setTower(i * 3 + j, ramp(k, 0.4 + j * 0.1, 0.75 + j * 0.1), fold);
        landerGrow.set(i, ramp(k, 0.75, 1));
        if (night) stores.setOn(i, ramp(k, 0.3, 0.8) * (1 - ramp(sunUp, -5, 0)));
      }
      if (night) {
        stores.update(time, px);
        // The mirrors' gold dims as the Sun leaves them.
        const sunUp0 =
          (Math.asin(Math.max(-1, Math.min(1, (baseN[0] as THREE.Vector3).dot(sunLocal)))) * 180) /
          Math.PI;
        m.film.emissiveIntensity = 0.12 + 0.43 * ramp(sunUp0, -2, 8);
      }
      lights.built.value = (nb - 0.5) / nBases;
      lights.update(time, px);
      // Mines open one by one and grow wider as they are worked.
      const nm = MINES.length * mines * g(1 / (MINES.length * Math.max(mines, 0.05)));
      sites.forEach((d, i) => {
        const on = ramp(nm - i, 0, 1);
        const age = ramp(p, i / MINES.length - 0.1, i / MINES.length + 0.5);
        world.site(i, d, on * (0.012 + 0.03 * age), on * (0.5 + 0.5 * age));
      });
      rovers.built.value = (nm - 0.3) / MINES.length;
      furnaces.built.value = nm / MINES.length;
      furnaces.update(time, px);
      for (let i = 0; i < roverWay.length; i++) {
        const w = roverWay[i] as (typeof roverWay)[number];
        const a = w.a + time * w.w;
        rv.copy(w.f.n)
          .addScaledVector(w.f.e, Math.cos(a) * w.d)
          .addScaledVector(w.f.north, Math.sin(a) * w.d)
          .normalize()
          .multiplyScalar(1.002);
        rovers.move(i, rv.x, rv.y, rv.z);
      }
      rovers.update(time, px);
      const nd = domes > 0 ? DOMES * domes * g(1 / (DOMES * domes)) : 0;
      for (let i = 0; i < DOMES; i++) {
        gardenGrow.set(i, ramp(nd - i, 0, 0.5));
        domeGrow.set(i, ramp(nd - i, 0.3, 1));
      }
      // Landers fly once the first base has a few neighbours, more of them as it grows.
      const traffic = ramp(p, 0.15, 0.4);
      for (const f of [landersOut, landersIn]) {
        f.on.value = traffic;
        f.share.value = 0.35 + 0.65 * ramp(p, 0.3, 1);
        f.update(time, px);
      }
      // The driver: its coils laid one by one, then the slugs fly.
      rig.laid(ramp(p, 0.15, 0.55));
      rig.firing(ramp(p, 0.5, 0.65));
      rig.update(time, px);
      // The dish and its relays.
      ringGrow(ramp(p, 0.12, 0.3));
      dish.visible = p > 0.2;
      dish.scale.setScalar(0.06 * ramp(p, 0.2, 0.45) + 1e-4);
      for (let i = 0; i < 6; i++) smallGrow.set(i, ramp(p, 0.3 + i * 0.06, 0.42 + i * 0.06));
      for (let i = 0; i < 2; i++) {
        const th = time * 0.05 + i * Math.PI;
        relay[i]?.set(-Math.cos(th) * 1.8, Math.sin(th) * 1.8, 0.4);
        relayAttr.setXYZ(i, relay[i]?.x ?? 0, relay[i]?.y ?? 0, relay[i]?.z ?? 0);
      }
      relayAttr.needsUpdate = true;
      relayDots.built.value = ramp(p, 0.35, 0.5);
      relayDots.update(time, px);
      for (let i = 0; i < LINKS; i++) relayLinks.set(i, relayPts[i] as THREE.Vector3[]);
      if (farside) {
        farPadGrow(ramp(p, 0.12, 0.25));
        for (let i = 0; i < FAR_MODS; i++) farGrow.set(i, ramp(p, 0.18 + i * 0.05, 0.3 + i * 0.05));
        farLamps.built.value = p;
        farLamps.update(time, px);
      }
      relayLinks.built.value = ramp(p, 0.45, 0.8);
      relayLinks.update(time);
      pole?.update(time, p, px);
    },
    dispose() {
      sky.dispose();
      world.dispose();
      earth.dispose();
      for (const x of [
        lights,
        stores,
        rovers,
        furnaces,
        relayDots,
        landersOut,
        landersIn,
        farLamps,
      ])
        x.dispose();
      rig.dispose();
      relayLinks.dispose();
      pole?.dispose();
      bag.dispose();
    },
  };
};

export default moon;
