/**
 * A crater at the lunar south pole, the set piece for the Moon kind's motifs. The Sun stands on the
 * horizon (at the poles it never climbs more than about 1.6 degrees), so the rim's crest and
 * anything tall catches it while the floor lies in a shadow that never lifts. Things on the floor
 * are lit only by their own lamps and the faint light scattered off the sunlit walls.
 *
 * - ice: rovers working the floor, frost glinting where they dig, haulers climbing a road to the
 *   plant on the rim;
 * - harvester: one rover's dome sealed over the floor, frost building on its cold trap, a cable up
 *   the wall to a mast in the sunlight; more domes follow;
 * - masts: slim masts along the rim, their tops in the Sun, signalling rovers on the floor;
 * - vault: a small robotic vault in the floor, its cells added one by one, a robot tending it and a
 *   cable up to a relay on the rim;
 * - claims: claims marked out on the ridges and in the craters round the pole, each lighting as it
 *   is filed; some fade when their milestones pass unmet, and the rest are worked.
 *
 * Everything sits in the Moon group's frame, in lunar radii, drawn far larger than life.
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { rng } from "../particles.ts";
import { type Bag, growable, type Materials, type Shapes } from "./craft.ts";
import { mix, ramp } from "./kit.ts";
import { makeDots, makeFlow } from "./points.ts";
import { makeRibbons, type RibbonLine } from "./ribbons.ts";

export type PoleMotif = "ice" | "harvester" | "masts" | "vault" | "claims";
export const POLE_MOTIFS: readonly PoleMotif[] = ["ice", "harvester", "masts", "vault", "claims"];

export interface PoleOptions {
  ctx: KindContext;
  s: Shapes;
  m: Materials;
  bag: Bag;
  parent: THREE.Object3D;
  /** The crater's centre (a unit vector in the Moon's frame) and angular radius. */
  centre: THREE.Vector3;
  radius: number;
  /** The Sun's direction in the Moon's frame. */
  sun: THREE.Vector3;
  /** The pole itself, which the claims gather round. */
  pole: THREE.Vector3;
}

export interface Pole {
  /** Toward the Sun along the ground at the crater: the side the camera looks from. */
  sunward: THREE.Vector3;
  /** What the opening shot looks at (the Moon's frame), and from how far. */
  focus: THREE.Vector3;
  near: number;
  update(time: number, p: number, pixel: number): void;
  dispose(): void;
}

export function makePole(motif: PoleMotif, o: PoleOptions): Pole {
  const { ctx, s, m, bag, parent } = o;
  const T = ctx.three;
  const C = o.centre.clone().normalize();
  const e1 = o.sun.clone().addScaledVector(C, -o.sun.dot(C)).normalize();
  const e2 = C.clone().cross(e1);
  const R = o.radius;
  const accent = ctx.colour;
  const r = rng(907);
  /** A point in the crater's frame: x crater radii from its centre at angle a from sunward. */
  const at = (x: number, a: number, lift = 0, out = new T.Vector3()) =>
    out
      .copy(C)
      .addScaledVector(e1, Math.cos(a) * x * R)
      .addScaledVector(e2, Math.sin(a) * x * R)
      .normalize()
      .multiplyScalar(1 + lift);
  const q = new T.Quaternion();
  const mat4 = new T.Matrix4();
  const Y = new T.Vector3(0, 1, 0);
  /** A transform standing on the ground at a point, turned about the local up. */
  const stand = (p: THREE.Vector3, size: [number, number, number], turn = 0) => {
    q.setFromUnitVectors(Y, p.clone().normalize());
    q.multiply(new T.Quaternion().setFromAxisAngle(Y, turn));
    return mat4.compose(p, q, new T.Vector3(...size)).clone();
  };
  // In the shadow nothing is sunlit: an unlit material, as dim as the light off the far wall.
  const dim = bag.add(new T.MeshBasicMaterial({ color: "#2a3038" }));
  const disposers: { dispose(): void }[] = [];
  const keep = <X extends { dispose(): void }>(x: X) => {
    disposers.push(x);
    return x;
  };
  const meshes = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
    const mesh = new T.InstancedMesh(geo, mat, list.length);
    list.forEach((x, i) => {
      mesh.setMatrixAt(i, x);
    });
    parent.add(mesh);
    bag.add({ dispose: () => mesh.dispose() });
    return mesh;
  };
  const lamps = (pts: THREE.Vector3[], colour: string, size: number, born?: number[]) => {
    const d = keep(
      makeDots(ctx, {
        positions: pts.flatMap((v) => [v.x, v.y, v.z]),
        born,
        colour,
        colourB: "#ffffff",
        size,
        minPx: 1.6,
        maxPx: 6,
        gain: 1.8,
        twinkle: 0.25,
      }),
    );
    parent.add(d.points);
    return d;
  };
  /** Points along the ground from one place to another, for a road or a cable. */
  const along = (x0: number, a0: number, x1: number, a1: number, n: number, lift: number) =>
    Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return at(mix(x0, x1, t), mix(a0, a1, t), lift);
    });

  /** Rovers on the floor, each circling its own dig on a slow loop, headlamps lit. */
  const roverFleet = (count: number, xMin: number, xMax: number, seed: number) => {
    const rr = rng(seed);
    const way = Array.from({ length: count }, () => ({
      x: mix(xMin, xMax, rr()),
      a: rr() * Math.PI * 2,
      d: 0.03 + rr() * 0.05,
      w: (0.05 + rr() * 0.08) * (rr() < 0.5 ? -1 : 1),
      ph: rr() * Math.PI * 2,
    }));
    const dots = lamps(
      way.map(() => new T.Vector3()),
      "#ffd9a0",
      0.00035,
      way.map((_, i) => (i === 0 ? -1 : (i / count) * 0.95)),
    );
    const pos = way.map(() => new T.Vector3());
    const c = new T.Vector3();
    return {
      way,
      pos,
      dots,
      update(time: number) {
        way.forEach((w, i) => {
          // The loop's centre in the crater, then the rover's place round it.
          at(w.x, w.a, 0, c);
          const th = w.ph + time * w.w;
          const p = pos[i] as THREE.Vector3;
          p.copy(c)
            .addScaledVector(e1, Math.cos(th) * w.d * R)
            .addScaledVector(e2, Math.sin(th) * w.d * R)
            .normalize()
            .multiplyScalar(1.0002);
          dots.move(i, p.x, p.y, p.z);
        });
      },
    };
  };

  let step: (time: number, p: number, px: number) => void;
  // The opening looks across the whole crater, or close on the one thing the motif is about.
  let focus = C.clone();
  let near = 0.055;

  if (motif === "ice") {
    const fleet = roverFleet(28, 0.12, 0.78, 911);
    // Frost glinting at each dig, the ice in the regolith turned up by the rover's scoop.
    const frostPts: THREE.Vector3[] = [];
    const frostBorn: number[] = [];
    fleet.way.forEach((w, i) => {
      for (let j = 0; j < 6; j++)
        frostPts.push(at(w.x + (r() - 0.5) * 0.06, w.a + (r() - 0.5) * 0.15, 0.0001));
      for (let j = 0; j < 6; j++) frostBorn.push(i === 0 ? -1 : (i / 28) * 0.95 + 0.01);
    });
    const frost = keep(
      makeDots(ctx, {
        positions: frostPts.flatMap((v) => [v.x, v.y, v.z]),
        born: frostBorn,
        colour: "#e8f6ff",
        colourB: "#bfe2ff",
        size: 0.00022,
        minPx: 1.2,
        maxPx: 3.5,
        gain: 1.4,
        twinkle: 0.9,
      }),
    );
    parent.add(frost.points);
    // The plant on the rim, in the Sun: tanks for the water and the oxygen split from it.
    const plantA = Math.PI * 0.15;
    const plantList = [0, 1, 2, 3].map((k) =>
      stand(at(1.12, plantA + (k - 1.5) * 0.05, 0.0004), [0.0007, 0.0007, 0.0007]),
    );
    const plant = meshes(s.ball, m.tank, plantList);
    const plantGrow = growable(T, plant);
    // Roads from the floor up the wall to the plant, a hauler on each.
    const ROADS = 5;
    const roads: RibbonLine[] = Array.from({ length: ROADS }, (_, k) => {
      const a0 = plantA + (k - 2) * 0.7;
      return {
        points: along(0.45, a0, 1.1, plantA + (k - 2) * 0.03, 16, 0.0002),
        born: 0.2 + k * 0.14,
      };
    });
    const roadLines = keep(
      makeRibbons(ctx, roads, {
        colour: "#8d7f6c",
        pulse: "#ffe0b0",
        width: 0.9,
        pulses: 2,
        speed: 0.12,
        base: 0.4,
      }),
    );
    parent.add(roadLines.mesh);
    const haulers = lamps(
      roads.map(() => new T.Vector3()),
      "#ffb874",
      0.0004,
      roads.map((l) => (l.born ?? 0) + 0.02),
    );
    const hv = new T.Vector3();
    step = (time, p, px) => {
      fleet.dots.built.value = mix(0.01, 1, ramp(p, 0, 0.85));
      frost.built.value = fleet.dots.built.value;
      fleet.update(time);
      fleet.dots.update(time, px);
      frost.update(time, px);
      for (let k = 0; k < 4; k++) plantGrow.set(k, ramp(p, 0.08 + k * 0.05, 0.2 + k * 0.05));
      roadLines.built.value = p;
      roadLines.update(time);
      roads.forEach((l, k) => {
        // Down empty, up loaded, and back.
        const u = 0.5 - 0.5 * Math.cos(time * 0.09 + k * 1.3);
        const pts = l.points;
        const f = u * (pts.length - 1);
        const i0 = Math.min(pts.length - 2, Math.floor(f));
        hv.copy(pts[i0] as THREE.Vector3).lerp(pts[i0 + 1] as THREE.Vector3, f - i0);
        haulers.move(k, hv.x, hv.y, hv.z);
      });
      haulers.built.value = p;
      haulers.update(time, px);
    };
  } else if (motif === "harvester") {
    // The first harvester: a dome sealed to the ground, the rover under it, its cold trap beside it.
    const H = { x: 0.32, a: Math.PI * 0.82 };
    focus = at(H.x + 0.2, H.a);
    near = 0.02;
    const KITS = 7;
    const kit = Array.from({ length: KITS }, (_, i) =>
      i === 0
        ? H
        : { x: 0.25 + 0.45 * r(), a: H.a + (i % 2 ? 1 : -1) * (0.5 + 0.35 * Math.ceil(i / 2)) },
    );
    // The first is there from the start (a threshold below zero); the rest follow.
    const kitBorn = kit.map((_, i) => (i === 0 ? -1 : 0.3 + ((i - 1) / (KITS - 1)) * 0.6));
    const domeGeo = bag.add(new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2));
    const glass = bag.add(
      new T.MeshBasicMaterial({
        color: "#a8d4ff",
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    const DOME = 0.0013;
    const domes = meshes(
      domeGeo,
      glass,
      kit.map((k) => stand(at(k.x, k.a), [DOME, DOME * 0.8, DOME])),
    );
    domes.renderOrder = 2;
    const domeGrow = growable(T, domes);
    const roverBox = meshes(
      s.box,
      dim,
      kit.map((k) => stand(at(k.x, k.a, 0.0002), [0.0008, 0.0004, 0.0005], 0.4)),
    );
    const roverGrow = growable(T, roverBox, -0.5);
    // The cold trap: a tall finned panel, so cold that the water the rover's heat drives out of the
    // ground freezes on it.
    const trapAt = at(H.x + 0.035, H.a + 0.06, 0.0005);
    meshes(s.box, dim, [stand(trapAt, [0.0002, 0.0009, 0.0006], 0.4)]);
    const frostPts: number[] = [];
    const frostBorn: number[] = [];
    const tn = trapAt.clone().normalize();
    const side = new T.Vector3().crossVectors(tn, e1).normalize();
    for (let i = 0; i < 90; i++) {
      const v = trapAt
        .clone()
        .addScaledVector(tn, (r() - 0.5) * 0.0009)
        .addScaledVector(side, (r() - 0.5) * 0.0006)
        .addScaledVector(e1, (r() < 0.5 ? -1 : 1) * 0.00012);
      frostPts.push(v.x, v.y, v.z);
      frostBorn.push(i < 4 ? -1 : 0.65 * (i / 90) ** 1.3);
    }
    const frost = keep(
      makeDots(ctx, {
        positions: frostPts,
        born: frostBorn,
        colour: "#f2fbff",
        colourB: "#bfe6ff",
        size: 0.00012,
        minPx: 1.2,
        maxPx: 3,
        gain: 1.5,
        twinkle: 0.7,
      }),
    );
    parent.add(frost.points);
    // Vapour rising from the warmed ground to the trap.
    const vapour = keep(
      makeFlow(ctx, {
        count: 60,
        colour: "#cfe8ff",
        size: 0.00008,
        minPx: 1,
        maxPx: 2.5,
        rate: 0.12,
        width: 0.0003,
        seed: 921,
        gain: 0.9,
      }),
    );
    vapour.from.copy(at(H.x - 0.02, H.a - 0.03, 0.0001));
    vapour.to.copy(trapAt);
    vapour.bend.copy(tn).multiplyScalar(0.0006);
    vapour.on.value = 1;
    parent.add(vapour.points);
    const lampList = kit.map((k) => at(k.x, k.a, 0.0007));
    const domeLamps = lamps(lampList, "#cfe6ff", 0.0005, kitBorn);
    // Each dome's cable runs out across the floor and up the wall to a mast standing in the Sun on
    // the rim; power comes down it.
    const cables = keep(
      makeRibbons(
        ctx,
        kit.map((k, i) => ({
          points: along(1.04, k.a, k.x + 0.02, k.a, 18, 0.00015),
          born: kitBorn[i],
        })),
        { colour: "#ffcf7a", pulse: "#fff4d8", width: 1, pulses: 3, speed: 0.25, base: 0.45 },
      ),
    );
    parent.add(cables.mesh);
    const masts = meshes(
      s.cyl,
      m.hull,
      kit.map((k) => stand(at(1.04, k.a, 0.0007), [0.00008, 0.0014, 0.00008])),
    );
    const mastGrow = growable(T, masts, -0.5);
    const panels = meshes(
      s.box,
      m.panel,
      kit.map((k) => stand(at(1.04, k.a, 0.0013), [0.0007, 0.0006, 0.00003], Math.PI / 2)),
    );
    const panelGrow = growable(T, panels);
    step = (time, p, px) => {
      kit.forEach((_, i) => {
        const k = p - (kitBorn[i] as number);
        const first = i === 0;
        mastGrow.set(i, first ? 1 : ramp(k, 0, 0.06));
        panelGrow.set(i, first ? 1 : ramp(k, 0.04, 0.1));
        roverGrow.set(i, first ? 1 : ramp(k, 0.02, 0.08));
        domeGrow.set(i, first ? 1 : ramp(k, 0.06, 0.14));
      });
      cables.built.value = p + 0.001;
      cables.reveal.value = 1.02;
      cables.update(time);
      frost.built.value = p;
      frost.update(time, px);
      vapour.update(time, px);
      domeLamps.built.value = p + 0.001;
      domeLamps.update(time, px);
    };
  } else if (motif === "masts") {
    const MASTS = 14;
    focus = at(0.45, Math.PI);
    near = 0.045;
    const mastA = Array.from({ length: MASTS }, (_, i) => Math.PI + i * 2.39996);
    const tops = mastA.map((a) => at(1.0, a, 0.0019));
    const masts = meshes(
      s.cyl,
      m.hull,
      mastA.map((a) => stand(at(1.0, a, 0.0009), [0.00009, 0.0018, 0.00009])),
    );
    const mastGrow = growable(T, masts, -0.5);
    const mastLamps = lamps(
      tops,
      accent,
      0.00045,
      mastA.map((_, i) => (i === 0 ? -1 : (i / MASTS) * 0.85 + 0.02)),
    );
    const fleet = roverFleet(12, 0.15, 0.75, 931);
    // Each rover hears the mast it was paired with, a pulse running down from the top.
    const links = keep(
      makeRibbons(
        ctx,
        fleet.way.map((_, j) => ({
          points: [new T.Vector3(), new T.Vector3()],
          born: j === 0 ? -1 : (j / 12) * 0.95,
        })),
        { colour: "#9fe8ff", pulse: accent, width: 0.9, pulses: 2, speed: 0.7, base: 0.35 },
      ),
    );
    parent.add(links.mesh);
    const pair = [new T.Vector3(), new T.Vector3()];
    step = (time, p, px) => {
      const nm = 1 + (MASTS - 1) * ramp(p, 0.04, 0.85);
      for (let i = 0; i < MASTS; i++) mastGrow.set(i, ramp(nm - i, 0, 1));
      mastLamps.built.value = (nm - 0.6) / MASTS;
      mastLamps.update(time, px);
      fleet.dots.built.value = mix(0.01, 1, ramp(p, 0.05, 0.9));
      fleet.update(time);
      fleet.dots.update(time, px);
      fleet.pos.forEach((v, j) => {
        // The rover's mast, among those up; the first rovers share the first masts.
        const i = j % Math.max(1, Math.floor(nm));
        (pair[0] as THREE.Vector3).copy(tops[i] as THREE.Vector3);
        (pair[1] as THREE.Vector3).copy(v);
        links.set(j, pair);
      });
      links.built.value = fleet.dots.built.value;
      links.update(time);
    };
  } else if (motif === "vault") {
    const V = { x: 0.28, a: Math.PI * 0.9 };
    focus = at(V.x + 0.2, V.a);
    near = 0.02;
    const CELLS = 4;
    const cellAt = Array.from({ length: CELLS }, (_, i) => at(V.x, V.a + (i - 1.5) * 0.09, 0.0001));
    // The cells sit half sunk in the floor, in the cold that keeps what is stored there.
    const cells = meshes(
      s.box,
      dim,
      cellAt.map((v) => stand(v, [0.0011, 0.0005, 0.0008], V.a)),
    );
    const cellGrow = growable(T, cells, -0.5);
    const doors = lamps(
      cellAt.map((v) => v.clone().multiplyScalar(1.0003)),
      accent,
      0.0004,
      cellAt.map((_, i) => (i === 0 ? -1 : 0.12 + i * 0.17)),
    );
    // The robot tending it, along the row and back.
    const robot = lamps([new T.Vector3()], "#ffd9a0", 0.0004, [0.06]);
    const rv = new T.Vector3();
    // Its cable up the wall to a relay mast on the sunlit rim.
    const cable = keep(
      makeRibbons(ctx, [{ points: along(V.x + 0.02, V.a, 1.04, V.a, 18, 0.00015) }], {
        colour: "#ffcf7a",
        pulse: accent,
        width: 1,
        pulses: 3,
        speed: -0.3,
        base: 0.45,
      }),
    );
    parent.add(cable.mesh);
    const relay = meshes(s.cyl, m.hull, [stand(at(1.04, V.a, 0.0009), [0.0001, 0.0018, 0.0001])]);
    const relayGrow = growable(T, relay, -0.5);
    const relayLamp = lamps([at(1.04, V.a, 0.0019)], accent, 0.0005, [0.2]);
    step = (time, p, px) => {
      const nc = 1 + (CELLS - 1) * ramp(p, 0.1, 0.7);
      for (let i = 0; i < CELLS; i++) cellGrow.set(i, ramp(nc - i, 0, 1));
      doors.built.value = p + 0.001;
      doors.update(time, px);
      const u = 0.5 - 0.5 * Math.cos(time * 0.25);
      at(V.x - 0.06, V.a + mix(-0.15, 0.15, u) * ramp(nc, 1, CELLS), 0.0002, rv);
      robot.move(0, rv.x, rv.y, rv.z);
      robot.built.value = p;
      robot.update(time, px);
      cable.reveal.value = 0.05 + 0.97 * ramp(p, 0, 0.3);
      cable.update(time);
      relayGrow.set(0, ramp(p, 0.15, 0.3));
      relayLamp.built.value = p;
      relayLamp.update(time, px);
    };
  } else {
    // Claims round the pole, the first on the crater's rim and floor, then outward. Each is filed
    // (it lights), and either worked (a lamp inside) or let lapse (it fades out) when its milestone
    // comes due.
    const P0 = o.pole.clone().normalize();
    const p1 = new T.Vector3(1, 0, 0).addScaledVector(P0, -P0.x).normalize();
    const p2 = P0.clone().cross(p1);
    const CLAIMS = 44;
    const claims: { c: THREE.Vector3; rad: number }[] = [];
    // The first few are in the crater itself, its floor prized for ice.
    for (let tries = 0; claims.length < CLAIMS && tries < 4000; tries++) {
      const inCrater = claims.length < 4;
      const rad = inCrater ? 0.0028 + r() * 0.0012 : 0.003 + r() * 0.006;
      const c = inCrater
        ? at(0.25 + r() * 0.45, r() * Math.PI * 2)
        : P0.clone()
            .addScaledVector(p1, (r() - 0.5) * 0.2)
            .addScaledVector(p2, (r() - 0.5) * 0.2)
            .normalize();
      if (claims.some((k) => k.c.angleTo(c) < (k.rad + rad) * 1.08)) continue;
      claims.push({ c, rad });
    }
    // Filed from the crater outward.
    claims.sort((a, b) => a.c.angleTo(C) - b.c.angleTo(C));
    const filed = claims.map((_, i) => (i === 0 ? -1 : (i / claims.length) * 0.8 + 0.02));
    const lapses = claims.map((_, i) => i > 0 && r() < 0.36 && (filed[i] as number) < 0.72);
    const outline = claims.map((k, i) => {
      const u1 = new T.Vector3().crossVectors(k.c, e1).normalize();
      const u2 = k.c.clone().cross(u1);
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 28; j++) {
        const a = (j / 28) * Math.PI * 2;
        pts.push(
          k.c
            .clone()
            .addScaledVector(u1, Math.cos(a) * k.rad)
            .addScaledVector(u2, Math.sin(a) * k.rad)
            .normalize()
            .multiplyScalar(1.0005),
        );
      }
      const f = filed[i] as number;
      return { points: pts, born: f, dies: lapses[i] ? f + 0.22 : undefined, seed: r() };
    });
    const lines = keep(
      makeRibbons(ctx, outline, {
        colour: accent,
        pulse: "#ffffff",
        width: 1.1,
        pulses: 1,
        speed: 0.12,
        base: 0.75,
      }),
    );
    parent.add(lines.mesh);
    // A worked claim's lamp comes on once its first milestone is met.
    const worked = claims.map((_, i) => (lapses[i] ? 9 : Math.max(0, filed[i] as number) + 0.12));
    const works = lamps(
      claims.map((k) => k.c.clone().multiplyScalar(1.0006)),
      "#ffd9a0",
      0.0006,
      worked,
    );
    step = (time, p, px) => {
      lines.built.value = p;
      lines.update(time);
      works.built.value = p;
      works.update(time, px);
    };
  }

  return {
    sunward: e1.clone(),
    focus,
    near,
    update(time, p, px) {
      step(time, p, px);
    },
    dispose() {
      for (const d of disposers) d.dispose();
    },
  };
}
