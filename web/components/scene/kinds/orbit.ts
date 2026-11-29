/**
 * Earth's orbits filling with industry. The story opens close on the first real unit (a station,
 * a depot or a collector, whichever the record is most about) against the Earth, then pulls back
 * as its copies fill low orbit and the geostationary ring:
 *
 * - stations: a shell of stations and satellites in low orbit; with beams, a laser mesh between
 *   them and down to ground stations;
 * - collectors: sunlit collectors along the geostationary ring, glinting as they turn;
 * - radiators: craft glowing red as they shed the heat of the work done in orbit;
 * - beams: power beamed from the collectors to receivers on the ground, pulsing down;
 * - elevator: a tether from the equator past the geostationary ring, climbers riding it;
 * - depots: propellant depots low and high, tankers streaming between them;
 * - debris: how crowded low orbit starts with dead satellites, spent stages and fragments, each
 *   tracked object's orbit faintly lit; the story clears it to nothing, the pieces dragged down to
 *   burn up in the air;
 * - motif: the work the story opens close on, in place of the first unit (lib/space/workshops.ts):
 *   robots joining a lattice (assembly), a film line folding collectors (film), a machine shop
 *   making bearings and mirrors (shop), a free-flying factory whose capsules fall home glowing
 *   through the air (factory), a tanker filling a lander bound for the Moon at a depot (dock),
 *   depots filling as each quarter's contracts come due (fill), tugs out to the Moon and back
 *   (shuttle), propellant bought from the Moon and sold on (trade), two objects passing close
 *   where their tracks cross (traffic), a tug catching a dead satellite and dragging it down
 *   (capture), or a satellite's laser crosslinks to its neighbours lighting one by one
 *   (crosslinks). The camera holds on it a little longer before pulling back. Two motifs change the
 *   debris as well: with traffic it stays, every tracked orbit lighting up over the story, the
 *   ones in the most crowded band brightest; with permits (which keeps the first unit) the
 *   riskiest orbits are retired first, and the craft holding permits show green;
 * - moon: the Moon at its true distance, a depot on its near side and the lanes out to it, tugs
 *   running both ways along them (with beams, a beam out to it too); the story ends looking out
 *   along the lanes from beyond the Earth.
 *
 * Units are Earth radii, true to scale: low orbit at 1.06, the geostationary ring at 6.6. The
 * modelled craft are drawn far larger than life so they read up close.
 */

import type * as THREE from "three";
import { makeEarth, makeRock } from "../lib/bodies.ts";
import { rng } from "../lib/particles.ts";
import {
  Bag,
  makeCollector,
  makeDepot,
  makeStation,
  materials,
  shapes,
} from "../lib/space/craft.ts";
import {
  addSunlight,
  choice,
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
import { makeDots, makeFlow, makeOrbiting } from "../lib/space/points.ts";
import { makeRibbons } from "../lib/space/ribbons.ts";
import {
  hasWorkshop,
  makeWorkshop,
  ORBIT_MOTIFS,
  type OrbitMotif,
} from "../lib/space/workshops.ts";
import type { Kind } from "../types.ts";

const GEO = 6.62;
const TILT = (23.44 * Math.PI) / 180;
/** The Moon's distance and radius, in Earth radii. */
const MOON_AT = 60.27;
const MOON_R = 0.2727;

const orbit: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera } = ctx;
  let stations = share(ctx, "stations", 0);
  const collectors = share(ctx, "collectors", 0);
  const radiators = share(ctx, "radiators", 0);
  const depots = share(ctx, "depots", 0);
  const beams = flag(ctx, "beams", false);
  const elevator = flag(ctx, "elevator", false);
  const debris = share(ctx, "debris", 0);
  const motif = choice<OrbitMotif | "none">(ctx, "motif", ORBIT_MOTIFS, "none");
  const moonOn = flag(ctx, "moon", false);
  if (stations + collectors + radiators + depots === 0) stations = 0.5;
  const accent = ctx.colour;
  const bag = new Bag();

  const sunDir = new T.Vector3(1, 0.12, -0.25).normalize();
  // The Moon near the ecliptic (the scene's xz plane), a little past first quarter, and placed so
  // that from the opening shot it lies off along the orbit: craft leaving for it cross the frame.
  const moonDir = new T.Vector3(-0.41, 0.05, -0.91).normalize();
  const sunPos = sunDir.clone().multiplyScalar(23481);
  const sky = makeBackdrop(ctx);
  const earth = makeEarth(ctx, { sun: sunPos });
  scene.add(earth.group);
  addSunlight(ctx, sunDir, 3.2, 0.18);
  const tilt = new T.Group();
  tilt.rotation.z = TILT;
  const spin = new T.Group();
  tilt.add(spin);
  scene.add(tilt);

  // --- The first unit, modelled -----------------------------------------------------------------
  const hero =
    depots > Math.max(stations, collectors)
      ? "depot"
      : collectors > stations
        ? "collector"
        : "station";
  const s = shapes(ctx, bag);
  const m = materials(ctx, bag);
  m.setHeat(0.15 + 0.85 * radiators);
  const heroAz = 1.15;
  // High over the northern hemisphere, so the Earth lies below the craft in the frame.
  const heroDir = new T.Vector3(Math.cos(heroAz) * 0.55, 0.82, Math.sin(heroAz) * 0.55).normalize();
  const heroR = hero === "collector" ? GEO : 1.07;
  const heroPos = heroDir.clone().multiplyScalar(heroR);
  const heroSize = hero === "collector" ? 0.22 : 0.012;
  const heroObj =
    hero === "depot"
      ? makeDepot(ctx, s, m)
      : hero === "collector"
        ? makeCollector(ctx, s, m)
        : makeStation(ctx, s, m);
  heroObj.scale.setScalar(heroSize);
  heroObj.position.copy(heroPos);
  // Stations fly along their orbit; a collector faces the Sun; a depot points its tanker at Earth.
  if (hero === "collector")
    heroObj.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      sunDir.clone().add(heroDir).normalize(),
    );
  else if (hero === "depot")
    heroObj.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), heroDir.clone().negate());
  else heroObj.lookAt(heroPos.clone().add(new T.Vector3(0, 1, 0).cross(heroDir)));
  scene.add(heroObj);
  // A motif's workshop stands in for the first unit, at its place and size: its +y away from the
  // Earth, and its +z toward the side the opening camera looks from, so its long +x axis is seen
  // broadside.
  const shopSide = new T.Vector3(0, 1, 0).cross(heroDir).normalize();
  const shopTurn = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(heroDir.clone().cross(shopSide), heroDir, shopSide),
  );
  const toward = moonDir.clone().applyQuaternion(shopTurn.clone().invert());
  const shop = hasWorkshop(motif) ? makeWorkshop(motif, { ctx, s, m, bag, toward }) : undefined;
  if (shop) {
    heroObj.visible = false;
    shop.group.quaternion.copy(shopTurn);
    shop.group.position.copy(heroPos);
    // A little larger than the unit it replaces, since the work on it is the subject.
    shop.group.scale.setScalar(heroSize * 1.5);
    scene.add(shop.group);
  }

  // --- Low orbit ----------------------------------------------------------------------------------
  const low = makeOrbiting(ctx, {
    count: 7000,
    rMin: 1.04,
    rMax: 1.32,
    tilt: 1.3,
    colour: "#cfe0ff",
    colourB: "#ffffff",
    size: 0.006,
    minPx: 1.6,
    maxPx: 5,
    speed: 0.09,
    ref: 1.1,
    seed: 3,
    bias: 2.2,
    gain: 1.3,
  });
  const heat = makeOrbiting(ctx, {
    count: 2600,
    rMin: 1.06,
    rMax: GEO + 0.3,
    tilt: 0.5,
    colour: "#ff4a1c",
    colourB: "#ff9a4a",
    size: 0.012,
    minPx: 1.4,
    maxPx: 6,
    speed: 0.05,
    ref: 2,
    seed: 7,
    bias: 3,
    gain: 1.4,
  });
  scene.add(low.points, heat.points);

  // --- The geostationary ring: collectors turning with the Earth ----------------------------------
  const ring = makeOrbiting(ctx, {
    count: 6000,
    rMin: GEO - 0.25,
    rMax: GEO + 0.25,
    tilt: 0.03,
    colour: "#ffe2a0",
    colourB: "#fff6dc",
    size: 0.035,
    minPx: 1.3,
    maxPx: 7,
    speed: 0.015,
    ref: GEO,
    seed: 5,
    gain: 1.3,
    glint: 2.5,
  });
  tilt.add(ring.points);
  // Big collectors over the receivers, each beaming down.
  const BEAMS = 8;
  const beamLon = (i: number) => -150 + i * 45 + 20;
  const slots: THREE.Group[] = [];
  const slotGrow: ((k: number) => void)[] = [];
  for (let i = 0; i < BEAMS; i++) {
    const c = makeCollector(ctx, s, m);
    c.scale.setScalar(0.26);
    c.position.copy(ll(T, beamLon(i), 0, GEO));
    spin.add(c);
    slots.push(c);
    slotGrow.push(grower(c));
  }
  const beamLines = [];
  const rectennas = [];
  for (let i = 0; i < BEAMS; i++) {
    const top = ll(T, beamLon(i), 0, GEO - 0.1);
    const lat = (i % 2 ? 1 : -1) * (18 + ((i * 7) % 15));
    const foot = ll(T, beamLon(i) + 4, lat, 1.003);
    beamLines.push({ points: [top, foot], born: i / BEAMS, seed: i * 0.21 });
    // A receiver: a ring on the ground in the record's colour.
    const n = foot.clone().normalize();
    const e1 = new T.Vector3(0, 1, 0).cross(n).normalize();
    const e2 = n.clone().cross(e1);
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      pts.push(
        n
          .clone()
          .addScaledVector(e1, Math.cos(a) * 0.022)
          .addScaledVector(e2, Math.sin(a) * 0.022)
          .normalize()
          .multiplyScalar(1.004),
      );
    }
    rectennas.push({ points: pts, born: i / BEAMS });
  }
  // Pulses run from a line's first point to its last: down, from the collector to the ground.
  const power = makeRibbons(ctx, beamLines, {
    colour: "#ffc98a",
    pulse: "#fff1d0",
    width: 2.4,
    pulses: 5,
    speed: 0.6,
    base: 0.35,
  });
  const receivers = makeRibbons(ctx, rectennas, {
    colour: accent,
    width: 1.3,
    pulses: 1,
    speed: 0.3,
    base: 1,
  });
  // Power comes down only from collectors that are there to send it.
  power.mesh.visible = receivers.mesh.visible = beams && collectors > 0;
  spin.add(power.mesh, receivers.mesh);

  // --- A laser mesh in low orbit: six planes of eight, linked along and across ------------------
  const PLANES = 6;
  const PER = 8;
  const sats = PLANES * PER;
  const satPos = Array.from({ length: sats }, () => new T.Vector3());
  const links: { points: THREE.Vector3[]; born: number; seed: number }[] = [];
  const pairs: [number, number][] = [];
  for (let pl = 0; pl < PLANES; pl++)
    for (let k = 0; k < PER; k++) {
      const i = pl * PER + k;
      pairs.push([i, pl * PER + ((k + 1) % PER)]);
      pairs.push([i, ((pl + 1) % PLANES) * PER + k]);
    }
  const GROUND = [
    [-77, 39],
    [2, 48],
    [139, 36],
    [-47, -16],
    [28, -26],
    [77, 13],
  ] as const;
  // Satellites go up in a scattered order; a link lights once both its ends are up, and a ground
  // station's once the first satellites are.
  const satBorn = Array.from({ length: sats }, (_, i) => ((i * 0.618034 + 0.05) % 1) * 0.9);
  const pairPts = pairs.map(([a, b]) => [satPos[a] as THREE.Vector3, satPos[b] as THREE.Vector3]);
  pairs.forEach(([a, b], i) => {
    links.push({
      points: [new T.Vector3(), new T.Vector3()],
      born: Math.min(0.98, Math.max(satBorn[a] as number, satBorn[b] as number) + 0.03),
      seed: i * 0.13,
    });
  });
  const groundPts = GROUND.map(() => [new T.Vector3(), satPos[0] as THREE.Vector3]);
  for (let g = 0; g < GROUND.length; g++)
    links.push({
      points: [new T.Vector3(), new T.Vector3()],
      born: 0.1 + (g / GROUND.length) * 0.6,
      seed: g,
    });
  const laser = makeRibbons(ctx, links, {
    colour: "#7ff0ff",
    pulse: accent,
    width: 1.1,
    pulses: 2,
    speed: 0.8,
    base: 0.55,
  });
  laser.mesh.visible = beams && stations > 0;
  scene.add(laser.mesh);
  const satDots = makeDots(ctx, {
    positions: new Float32Array(sats * 3),
    born: satBorn,
    colour: "#bff8ff",
    size: 0.008,
    minPx: 2,
    maxPx: 6,
    gain: 1.6,
    twinkle: 0,
  });
  satDots.points.visible = laser.mesh.visible;
  scene.add(satDots.points);
  const satAttr = satDots.points.geometry.getAttribute("position") as THREE.BufferAttribute;
  const ground = GROUND.map(([lo, la]) => ll(T, lo, la, 1.002));
  const placeSats = (time: number, built: number) => {
    const inc = (53 * Math.PI) / 180;
    for (let pl = 0; pl < PLANES; pl++)
      for (let k = 0; k < PER; k++) {
        const i = pl * PER + k;
        const th = (k / PER) * Math.PI * 2 + pl * 0.4 + time * 0.08;
        const node = (pl / PLANES) * Math.PI * 2;
        const p = satPos[i] as THREE.Vector3;
        p.set(Math.cos(th) * 1.1, 0, Math.sin(th) * 1.1);
        p.set(p.x, p.z * Math.sin(inc), p.z * Math.cos(inc));
        p.set(
          p.x * Math.cos(node) - p.z * Math.sin(node),
          p.y,
          p.x * Math.sin(node) + p.z * Math.cos(node),
        );
        satAttr.setXYZ(i, p.x, p.y, p.z);
      }
    satAttr.needsUpdate = true;
    for (let i = 0; i < pairs.length; i++) laser.set(i, pairPts[i] as THREE.Vector3[]);
    // Each ground station talks to the nearest satellite that is up.
    for (let j = 0; j < ground.length; j++) {
      const pts = groundPts[j] as THREE.Vector3[];
      const gw = (pts[0] as THREE.Vector3)
        .copy(ground[j] as THREE.Vector3)
        .applyMatrix4(spin.matrixWorld);
      let best = -1;
      let bestD = Number.POSITIVE_INFINITY;
      for (let i = 0; i < sats; i++) {
        if ((satBorn[i] as number) > built) continue;
        const d = (satPos[i] as THREE.Vector3).distanceToSquared(gw);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      pts[1] = satPos[Math.max(0, best)] as THREE.Vector3;
      laser.set(pairs.length + j, pts);
    }
  };

  // --- The elevator -----------------------------------------------------------------------------
  const elevLon = (heroAz * -180) / Math.PI + 10;
  const base = ll(T, elevLon, 0, 1.0);
  const top = ll(T, elevLon, 0, 10.5);
  const elevGroup = new T.Group();
  elevGroup.visible = elevator;
  spin.add(elevGroup);
  const tether = makeRibbons(ctx, [{ points: [base, top] }], {
    colour: "#cfe0ff",
    pulse: accent,
    width: 1.2,
    pulses: 6,
    speed: 0.08,
    base: 0.7,
  });
  const climbers = makeFlow(ctx, {
    count: 260,
    colour: "#fff2cf",
    colourB: accent,
    size: 0.05,
    minPx: 2,
    maxPx: 7,
    rate: 0.02,
    width: 0.0,
    seed: 41,
    packets: 9,
  });
  climbers.from.copy(base);
  climbers.to.copy(top);
  climbers.on.value = 1;
  const geoStation = makeStation(ctx, s, m);
  geoStation.scale.setScalar(0.35);
  geoStation.position.copy(ll(T, elevLon, 0, GEO));
  const weight = new T.Mesh(s.ball, m.dark);
  weight.scale.setScalar(0.22);
  weight.position.copy(top);
  elevGroup.add(tether.mesh, climbers.points, geoStation, weight);
  const geoGrow = grower(geoStation);
  const weightGrow = grower(weight);

  // --- Depots, low and high, and the tankers between them ----------------------------------------
  const DEP = 12;
  const depotGroup = new T.Group();
  depotGroup.visible = depots > 0;
  spin.add(depotGroup);
  const depotAt: THREE.Vector3[] = [];
  const depGrow: ((k: number) => void)[] = [];
  for (let i = 0; i < DEP; i++) {
    const high = i % 3 === 2;
    const p = high
      ? ll(T, -160 + i * 31, 0, GEO + 0.05)
      : ll(T, -150 + i * 29, ((i * 37) % 50) - 25, 1.12);
    depotAt.push(p);
    const d = makeDepot(ctx, s, m);
    d.scale.setScalar(high ? 0.2 : 0.03);
    d.position.copy(p);
    d.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), p.clone().normalize().negate());
    depotGroup.add(d);
    depGrow.push(grower(d));
  }
  const depotDots = makeDots(ctx, {
    positions: depotAt.flatMap((p) => [p.x, p.y, p.z]),
    born: depotAt.map((_, i) => i / DEP),
    colour: "#cdeaff",
    colourB: accent,
    size: 0.05,
    minPx: 3,
    maxPx: 9,
    gain: 1.5,
    twinkle: 0.3,
  });
  depotGroup.add(depotDots.points);
  const tankers = [0, 1, 2, 3].map((i) => {
    const f = makeFlow(ctx, {
      count: 140,
      colour: "#bfe6ff",
      colourB: "#ffe1a8",
      size: 0.03,
      minPx: 1.5,
      maxPx: 5,
      rate: 0.04 + i * 0.01,
      width: 0.04,
      seed: 50 + i,
      packets: 5,
    });
    const a = depotAt[i * 3] as THREE.Vector3;
    const b = depotAt[i * 3 + 2] as THREE.Vector3;
    f.from.copy(a);
    f.to.copy(b);
    f.bend.copy(a.clone().add(b).normalize().multiplyScalar(2.2));
    depotGroup.add(f.points);
    return f;
  });
  // A tug outbound for the Moon's distance.
  const tug = makeFlow(ctx, {
    count: 120,
    colour: "#ffe1a8",
    size: 0.05,
    minPx: 1.5,
    maxPx: 5,
    rate: 0.025,
    width: 0.1,
    seed: 61,
    packets: 3,
  });
  tug.from.copy(depotAt[2] as THREE.Vector3);
  tug.to.copy(
    (depotAt[2] as THREE.Vector3)
      .clone()
      .normalize()
      .multiplyScalar(22)
      .add(new T.Vector3(0, 3, 0)),
  );
  tug.bend.set(0, 2, 0);
  depotGroup.add(tug.points);

  // --- The Moon at its true distance, a depot on its near side, and the lanes out to it ----------
  const moonEnd = moonOn ? makeMoonEnd() : undefined;
  function makeMoonEnd() {
    const moonPos = moonDir.clone().multiplyScalar(MOON_AT);
    const rock = makeRock(ctx, "moon.jpg", MOON_R, sunPos);
    rock.mesh.position.copy(moonPos);
    scene.add(rock.mesh);
    // The depot, a cluster of lights on the side facing the Earth, coming on as the lanes open.
    const port = moonDir.clone().multiplyScalar(MOON_AT - MOON_R * 1.03);
    const e1 = new T.Vector3(0, 1, 0).cross(moonDir).normalize();
    const e2 = moonDir.clone().cross(e1);
    const r = rng(31);
    const N = 9;
    const at: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = r() * Math.PI * 2;
      const k = 0.035 * Math.sqrt(r());
      at.push(
        port.x + (e1.x * Math.cos(a) + e2.x * Math.sin(a)) * k,
        port.y + (e1.y * Math.cos(a) + e2.y * Math.sin(a)) * k,
        port.z + (e1.z * Math.cos(a) + e2.z * Math.sin(a)) * k,
      );
    }
    const base = makeDots(ctx, {
      positions: at,
      born: Array.from({ length: N }, (_, i) => 0.42 + i * 0.05),
      colour: "#ffe2a8",
      colourB: accent,
      size: 0.06,
      minPx: 2.2,
      maxPx: 8,
      gain: 2,
      twinkle: 0.3,
    });
    scene.add(base.points);
    // Lanes from low orbit on either side of the Earth, out round it and in to the depot: two out
    // and two back, each a curve from a point in low orbit, bowed wide of the line between.
    const lanes = [
      { side: 1, bow: 7, lift: 0.4, out: true },
      { side: -1, bow: 6, lift: -0.3, out: true },
      { side: 1, bow: 11, lift: -0.5, out: false },
      { side: -1, bow: 10, lift: 0.6, out: false },
    ].map(({ side, bow, lift, out }) => {
      const a = e1
        .clone()
        .multiplyScalar(side * 1.1)
        .addScaledVector(e2, lift * 0.2);
      const c = moonDir
        .clone()
        .multiplyScalar(MOON_AT * 0.4)
        .addScaledVector(e1, side * bow)
        .addScaledVector(e2, lift);
      const points = Array.from({ length: 65 }, (_, i) => {
        const t = i / 64;
        return a
          .clone()
          .multiplyScalar((1 - t) * (1 - t))
          .addScaledVector(c, 2 * t * (1 - t))
          .addScaledVector(port, t * t);
      });
      const f = makeFlow(ctx, {
        count: 160,
        colour: out ? "#ffe1a8" : "#bfe6ff",
        colourB: "#ffffff",
        size: 0.12,
        minPx: 1.6,
        maxPx: 5,
        rate: 0.012,
        width: 0.05,
        seed: 70 + side + (out ? 0 : 5),
        packets: 4,
      });
      f.from.copy(out ? a : port);
      f.to.copy(out ? port : a);
      f.bend.copy(c).sub(a.clone().add(port).multiplyScalar(0.5));
      scene.add(f.points);
      return { points, flow: f, out };
    });
    const lines = makeRibbons(
      ctx,
      lanes.map((l, i) => ({ points: l.points, seed: i * 0.27 })),
      { colour: "#9fc4ff", pulse: "#e8f2ff", width: 1.1, pulses: 3, speed: 0.05, base: 0.22 },
    );
    scene.add(lines.mesh);
    // With beams, power beamed out to the Moon from a collector on the ring.
    const from = moonDir
      .clone()
      .applyAxisAngle(new T.Vector3(0, 1, 0), 0.5)
      .multiplyScalar(GEO);
    const beam = makeRibbons(ctx, [{ points: [from, port] }], {
      colour: "#ffc98a",
      pulse: "#fff1d0",
      width: 2,
      pulses: 9,
      speed: 0.15,
      base: 0.35,
    });
    beam.mesh.visible = beams;
    scene.add(beam.mesh);
    return {
      update(time: number, p: number, px: number) {
        rock.update(camera);
        base.built.value = p;
        base.update(time, px);
        // The lanes reach out from low orbit to the Moon, then the tugs run along them.
        const reach = 0.02 + ramp(p, 0.4, 0.75);
        lines.reveal.value = reach;
        lines.update(time);
        for (const l of lanes) {
          l.flow.on.value = l.out ? ramp(p, 0.55, 0.75) : ramp(p, 0.68, 0.85);
          l.flow.update(time, px);
        }
        beam.reveal.value = 0.02 + ramp(p, 0.5, 0.8);
        beam.update(time);
      },
      dispose() {
        rock.dispose();
        base.dispose();
        lines.dispose();
        beam.dispose();
        for (const l of lanes) l.flow.dispose();
      },
    };
  }

  // --- The camera: close on the first unit, then out to the geostationary ring -----------------
  const out = heroDir.clone();
  const side = new T.Vector3(0, 1, 0).cross(out).normalize();
  const up = out.clone().cross(side);
  // A lone collector is seen more from above, from the side away from the Earth, so the Earth
  // already sits low in the first frame and is in view when the camera swings off the collector
  // toward it. A workshop keeps the lower angle: from the higher one, the turn after its hold
  // passes over darker space.
  const off =
    hero === "collector"
      ? (shop
          ? out.clone().multiplyScalar(0.75).addScaledVector(side, 0.55).addScaledVector(up, 0.25)
          : out.clone().multiplyScalar(1.1).addScaledVector(side, 0.6).addScaledVector(up, 0.35)
        ).normalize()
      : side
          .clone()
          .multiplyScalar(0.8)
          .addScaledVector(out, 0.38)
          .addScaledVector(up, 0.3)
          .normalize();
  const azel = (v: THREE.Vector3): [number, number] => [
    Math.atan2(v.z, v.x),
    Math.asin(v.y / v.length()),
  ];
  const [az0, el0] = azel(off);
  const [azH] = azel(heroPos.clone().add(off.clone().multiplyScalar(0.5)));
  // The story ends close, the day-lit Earth filling an eighth of the frame. With something at the
  // geostationary ring (collectors, high depots, the hot craft that spread out to it) the camera
  // stands a little farther off, so the ring's far arc clears the Earth's limb and runs up to the
  // top of the frame with the beams coming down from it. From far enough to take in the whole
  // ring, the Earth is a dot and the ring a faint line of points: the frame is nearly all black.
  // Beams alone are the laser mesh in low orbit, closer still.
  const hasGeo = collectors > 0 || depots > 0.3 || radiators > 0.5;
  const farD = elevator ? 19 : hasGeo ? 5 : 4.6;
  const d0 = hero === "collector" ? 0.75 : 0.042;
  const H: [number, number, number] = [heroPos.x, heroPos.y, heroPos.z];
  const near: [number, number, number] =
    hero === "collector" ? [0, 0, 0] : [heroPos.x * 0.3, heroPos.y * 0.3, heroPos.z * 0.3];
  // With an elevator, frame its whole length: aim at its middle.
  const mid = ll(T, elevLon, 0, 4.5).applyAxisAngle(new T.Vector3(0, 0, 1), TILT);
  const endTarget: [number, number, number] = elevator ? [mid.x, mid.y, mid.z] : [0, 0, 0];
  // A craft in low orbit sits just above the Earth: the camera backs away from it, still looking at
  // it, until it is well clear of the ground, and only then turns its aim toward the planet, so it
  // never dips inside the Earth on the way out.
  const az1 = azH + 0.35;
  // With a workshop the camera stays on it for the first third, drawing back a little as it grows,
  // then pulls out over the orbits its copies fill on the same path, the turn toward the planet
  // given as much of the story as it has without one.
  const t = (at: number) => (!shop ? at : at <= 0.14 ? 0.42 : at <= 0.42 ? 0.68 : 0.84);
  const hold: Shot[] = shop
    ? [{ at: 0.3, d: d0 * 1.6, az: az0 + 0.12, el: el0 + 0.05, target: H }]
    : [];
  const clear: Shot[] =
    hero === "collector"
      ? []
      : [{ at: t(0.14), d: 0.5, az: az0 + (az1 - az0) * 0.45, el: 0.55, target: H }];
  const shots: Shot[] = [
    { at: 0, d: d0, az: az0, el: el0, target: H },
    ...hold,
    ...clear,
    // The turn toward the planet is spread wide: the Earth swings up to fill the frame, and done
    // quickly its limb would sweep across the picture in a jump.
    {
      at: hero === "collector" ? (shop ? 0.6 : 0.3) : t(0.42),
      d: hero === "collector" ? 4 : 2.6,
      az: az1,
      el: 0.5,
      target: near,
    },
    // Bound for the Moon the camera is still pulling out here.
    { at: t(0.65), d: moonOn ? 6 : Math.min(farD, 6), az: azH + 0.15, el: 0.55, target: [0, 0, 0] },
    moonOn ? moonShot() : { at: 1, d: farD, az: azH - 0.1, el: 0.62, target: endTarget },
  ];
  /** With the Moon the story ends beyond the Earth, looking out along the lanes: the Earth low in
   * the frame, the Moon up and to one side, as small as it is at its true distance. */
  function moonShot(): Shot {
    const eye = moonDir
      .clone()
      .multiplyScalar(-7)
      .add(new T.Vector3(0, 2.2, 0))
      .addScaledVector(new T.Vector3(0, 1, 0).cross(moonDir).normalize(), 1.2);
    const aim = moonDir.clone().multiplyScalar(3);
    const [az, el] = azel(eye.clone().sub(aim));
    return { at: 1, d: eye.distanceTo(aim), az, el, target: [aim.x, aim.y, aim.z] };
  }
  // Keep every azimuth on the same turn as the first, so the camera never swings the long way.
  for (const k of shots) while (k.az - az0 > Math.PI) k.az -= Math.PI * 2;
  for (const k of shots) while (az0 - k.az > Math.PI) k.az += Math.PI * 2;
  // With the film line the subject is the finished ring: its story plays out over nine tenths, the
  // last collectors in and the camera arrived, and rests on the ring for the last tenth.
  const span = motif === "film" ? 0.9 : 1;
  const story = (p: number) => Math.min(1, p / span);
  const path = shotPath(T, shots);
  const pose = (p: number) => path(story(p));

  // --- Debris: dead satellites, spent stages and fragments in the busiest bands -------------------
  // Most of it sits low, round 700 to 900 km, on every inclination. The cloud thins as the story
  // clears it, each piece going at its own moment; a few dozen tracked orbits are drawn faintly,
  // the tracked piece a bright pulse running along each, and go out as their pieces are removed.
  const junk = makeOrbiting(ctx, {
    count: 9000 * Math.max(debris, 0.05),
    rMin: 1.05,
    rMax: 1.3,
    tilt: 1.5,
    colour: "#a39a90",
    colourB: "#ff8a5c",
    size: 0.005,
    minPx: 1.3,
    maxPx: 3.5,
    speed: 0.09,
    ref: 1.1,
    seed: 13,
    bias: 2,
    gain: 1.1,
    glint: 1.6,
  });
  // With traffic or permits, twice the tracked orbits, each ranked by how crowded its altitude is:
  // the band round 750 to 850 km holds the most objects, so a collision there is likeliest.
  const traffic = motif === "traffic";
  const permits = motif === "permits";
  const ranked = traffic || permits;
  const TRACKS = ranked ? 48 : 24;
  const tr = rng(17);
  const orbits = Array.from({ length: TRACKS }, () => {
    const rad = 1.07 + 0.16 * tr() ** 2;
    const inc = (tr() * 2 - 1) * 1.5;
    const node = tr() * Math.PI * 2;
    const points: THREE.Vector3[] = [];
    // The same orbit the shader flies: a circle, inclined, then turned to its node.
    for (let k = 0; k <= 72; k++) {
      const th = (k / 72) * Math.PI * 2;
      const x = Math.cos(th) * rad;
      const z0 = Math.sin(th) * rad;
      const y = z0 * Math.sin(inc);
      const z = z0 * Math.cos(inc);
      points.push(
        new T.Vector3(
          x * Math.cos(node) - z * Math.sin(node),
          y,
          x * Math.sin(node) + z * Math.cos(node),
        ),
      );
    }
    return { points, seed: tr(), risk: Math.exp(-(((rad - 1.125) / 0.025) ** 2)) };
  });
  const rank = new Array<number>(TRACKS);
  orbits
    .map((o, i) => ({ i, risk: o.risk }))
    .sort((a, b) => b.risk - a.risk)
    .forEach(({ i }, r) => {
      rank[i] = r;
    });
  // When each shows: by default they go in turn as the cloud clears; with traffic they light up,
  // the riskiest first; with permits the riskiest are retired first.
  const trackBorn = (i: number) => {
    const r = (rank[i] as number) + 0.5;
    return traffic
      ? (r / TRACKS) * 0.8
      : permits
        ? 0.95 * (1 - r / TRACKS)
        : ((i + 0.5) / TRACKS) * 0.95;
  };
  const trackLines = orbits.map((o, i) => ({ points: o.points, seed: o.seed, born: trackBorn(i) }));
  const isHot = (i: number) => ranked && (orbits[i]?.risk ?? 0) > 0.4;
  const tracks = makeRibbons(
    ctx,
    trackLines.filter((_, i) => !isHot(i)),
    { colour: "#ff9a6a", pulse: "#ffe0c8", width: 0.9, pulses: 1, speed: 0.014, base: 0.14 },
  );
  const hot = ranked
    ? makeRibbons(
        ctx,
        trackLines.filter((_, i) => isHot(i)),
        { colour: "#ff4a22", pulse: "#ffd8c0", width: 1.4, pulses: 1, speed: 0.014, base: 0.42 },
      )
    : undefined;
  // The craft that hold permits, marked as they are granted.
  const permitted = permits
    ? makeOrbiting(ctx, {
        count: 1400,
        rMin: 1.05,
        rMax: 1.3,
        tilt: 1.3,
        colour: "#6dffa8",
        colourB: "#d8ffe8",
        size: 0.006,
        minPx: 1.7,
        maxPx: 4.5,
        speed: 0.09,
        ref: 1.1,
        seed: 29,
        bias: 2.2,
        gain: 1.5,
      })
    : undefined;
  if (permitted) scene.add(permitted.points);
  if (hot) {
    hot.mesh.visible = debris > 0;
    scene.add(hot.mesh);
  }
  // Pieces being brought down: each a tug's catch falling from its orbit into the air, burning up
  // over the side of the Earth the camera ends on.
  const camEnd = new T.Vector3(
    Math.cos(azH - 0.1) * Math.cos(0.62),
    Math.sin(0.62),
    Math.sin(azH - 0.1) * Math.cos(0.62),
  );
  const camSide = new T.Vector3(0, 1, 0).cross(camEnd).normalize();
  const camUp = camEnd.clone().cross(camSide);
  /** Streaks falling from orbit into the air over the side the camera ends on, white turning to
   * the orange of a hot shock: debris burning up, or capsules coming home. */
  const makeFalls = (seed: number, size: number, hot: string) =>
    [0, 1, 2, 3, 4].map((k) => {
      const f = makeFlow(ctx, {
        count: 90,
        colour: "#dfe8ff",
        colourB: hot,
        size,
        minPx: 1.5,
        maxPx: 5,
        rate: 0.05 + k * 0.007,
        width: 0.004,
        seed: seed + k,
        packets: 2,
        accel: 1.8,
        gain: 1.8,
      });
      const u = camEnd
        .clone()
        .addScaledVector(camSide, (k - 2) * 0.32)
        .addScaledVector(camUp, k % 2 ? 0.3 : -0.22)
        .normalize();
      const axis = camUp
        .clone()
        .addScaledVector(camSide, k % 2 ? 0.4 : -0.4)
        .cross(u)
        .normalize();
      const a = u.clone().multiplyScalar(1.14);
      const b = u.clone().applyAxisAngle(axis, 0.6).multiplyScalar(1.005);
      f.from.copy(a);
      f.to.copy(b);
      f.bend.copy(a).add(b).normalize().multiplyScalar(0.06);
      return f;
    });
  const falls = makeFalls(120, 0.008, "#ff6a2a");
  // A factory's capsules: fewer, larger and slower than debris, the same plunge into the air.
  const capsules = motif === "factory" ? makeFalls(140, 0.012, "#ffb04a") : [];
  for (const f of capsules) {
    f.share.value = 0.5;
    scene.add(f.points);
  }
  for (const x of [junk.points, tracks.mesh, ...falls.map((f) => f.points)]) {
    x.visible = debris > 0;
    scene.add(x);
  }
  // With traffic nothing is brought down: the story is the risk, lit, not the clearing.
  for (const f of falls) f.points.visible &&= !traffic;

  const beacon = m.accent.color.clone();
  const size = new T.Vector2();
  return {
    view: pose(0),
    beats: storyBeats(ctx),
    pose,
    update(time, _dt, raw) {
      const p = story(raw);
      const et = time * 0.3;
      earth.update(et, camera);
      spin.rotation.y = et * 0.05;
      tilt.updateMatrixWorld(true);
      const px = pixelScale(ctx, size);
      const g = (first: number) => grow(p, first);
      low.built.value = stations * g(0.003);
      heat.built.value = radiators * g(0.004);
      ring.built.value = collectors * g(0.002);
      for (const o of [low, heat, ring]) o.update(time, px);
      // Collectors join the ring one by one, each growing from its power unit outward; its
      // beam and receiver light once it is half built.
      const nCol = collectors > 0 ? BEAMS * collectors * g(0) : 0;
      slots.forEach((c, i) => {
        slotGrow[i]?.(ramp(nCol - i, 0, 1));
        c.lookAt(sunPos);
        c.rotateX(Math.PI / 2);
      });
      power.built.value = Math.max(0, nCol - 0.5) / BEAMS;
      receivers.built.value = power.built.value;
      power.update(time);
      receivers.update(time);
      if (laser.mesh.visible) {
        const up = Math.min(1, stations * g(0.05) * 1.05);
        placeSats(time, up);
        laser.built.value = up;
        satDots.built.value = up;
        laser.update(time);
        satDots.update(time, px);
      }
      tether.reveal.value = 0.08 + 0.94 * ramp(p, 0, 0.75);
      tether.update(time);
      climbers.len.value = tether.reveal.value;
      climbers.on.value = ramp(p, 0.1, 0.5);
      climbers.update(time, px);
      // The ribbon runs from the ground (radius 1) to 10.5; the station waits at its share.
      const atGeo = (GEO - 1) / 9.5;
      geoGrow(ramp(tether.reveal.value, atGeo - 0.01, atGeo + 0.07));
      weightGrow(ramp(tether.reveal.value, 0.94, 1.0));
      // Depots join one by one, the first already there; each tanker route opens as the depot at
      // its far end comes up.
      const nDep = depots > 0 ? DEP * depots * g(1 / (DEP * Math.max(depots, 1 / DEP))) : 0;
      depGrow.forEach((f, i) => {
        f(ramp(nDep - i, 0, 1));
      });
      depotDots.built.value = Math.max(0, nDep - 0.4) / DEP;
      depotDots.update(time, px);
      tankers.forEach((f, i) => {
        f.on.value = ramp(nDep, i * 3 + 2.4, i * 3 + 3);
        f.update(time, px);
      });
      tug.on.value = ramp(p, 0.55, 0.9) * (depots > 0.4 ? 1 : 0);
      tug.update(time, px);
      if (debris > 0) {
        // The cloud clears over the story, the last pieces gone just before its end; with traffic
        // it stays, and its orbits light up instead.
        const left = traffic ? 1 : 1 - ramp(p, 0.06, 0.9);
        junk.built.value = left;
        junk.update(time, px);
        const lit = traffic ? ramp(p, 0.02, 0.9) : left;
        for (const r of [tracks, hot]) {
          if (!r) continue;
          r.built.value = lit;
          r.update(time);
        }
        const falling = traffic ? 0 : ramp(p, 0.08, 0.2) * (1 - ramp(p, 0.85, 0.97));
        for (const f of falls) {
          f.on.value = falling;
          f.share.value = 0.4 + 0.6 * ramp(p, 0.15, 0.5);
          f.update(time, px);
        }
      }
      shop?.update(time, p, px);
      moonEnd?.update(time, p, px);
      if (permitted) {
        permitted.built.value = ramp(p, 0.08, 0.9);
        permitted.update(time, px);
      }
      // Capsules come home once the first has left its factory, more as factories multiply.
      for (const f of capsules) {
        f.on.value = ramp(p, 0.4, 0.55);
        f.share.value = 0.35 + 0.65 * ramp(p, 0.35, 0.9);
        f.update(time, px);
      }
      // A navigation strobe every few seconds on every craft's beacon.
      const strobe = Math.max(0, Math.sin(time * 1.9)) ** 24;
      m.accent.color.copy(beacon).multiplyScalar(0.55 + 0.75 * strobe);
    },
    dispose() {
      sky.dispose();
      earth.dispose();
      for (const o of [
        low,
        heat,
        ring,
        satDots,
        depotDots,
        climbers,
        tug,
        ...tankers,
        junk,
        ...falls,
        ...capsules,
      ])
        o.dispose();
      shop?.dispose();
      moonEnd?.dispose();
      permitted?.dispose();
      hot?.dispose();
      for (const r of [power, receivers, laser, tether, tracks]) r.dispose();
      bag.dispose();
    },
  };
};

export default orbit;
