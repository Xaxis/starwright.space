/**
 * What two electrolyser records bolt onto the skid, beside the stack and its separators, on an
 * extension of the same skid.
 *
 * protein: a gas fermenter and a dryer. Power runs in along the busbars and a cable from the
 * floor, air is drawn in by a fan, and hydrogen from the separator bubbles up through a glass
 * column whose culture clouds and thickens as it grows. The culture is piped to a spray dryer,
 * and fine pale flour pours from its cone into a bin, the heap rising through the story.
 *
 * cracker: a closed water loop and a methane cracker. Water runs in glass pipes from a
 * reservoir to the stack and back from the separator. Beside it a quartz reactor glows orange;
 * methane comes in from a bottle, black carbon builds up on the cartridge down its middle,
 * silhouetted against the heat, and the hydrogen it frees runs back to the reservoir, where it
 * falls as drops of new water.
 */
import type * as THREE from "three";
import { type Kit, type Layout, phase, ramp, type Vec } from "./kit.ts";

/** Where the electrolyser's own parts stand, for the pipes that join them. */
export interface Base {
  /** The stack's centre along x, its length, its axis height and its plates' side. */
  sx: number;
  len: number;
  axis: number;
  side: number;
  /** The hydrogen and oxygen separators, at the skid's top (y 0.17). */
  tanks: THREE.Vector3[];
}

export interface Extra {
  size: number;
  start: number;
  centre: Vec;
  layout: Layout;
  update(time: number, run: number, p: number): void;
}

const DECK = 0.17;
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** The skid carried on past the stack, from x0 for a length w. */
function extend(kit: Kit, root: THREE.Group, x0: number, w: number) {
  const { m } = kit;
  const cx = x0 + w / 2;
  for (const z of [-0.95, 0.95])
    kit.mesh(kit.box(w, 0.16, 0.16, 0.02), m.dark, root, [cx, 0.08, z]);
  for (const x of [x0 + w * 0.5, x0 + w - 0.07])
    kit.mesh(kit.box(0.14, 0.14, 2.0, 0.02), m.dark, root, [x, 0.08, 0]);
  kit.mesh(
    kit.box(w, 0.03, 2.05),
    kit.std({ color: "#353a42", roughness: 0.7, metalness: 0.4 }),
    root,
    [cx, DECK, 0],
  );
  kit.shadow(w * 0.6, 1.5, root, [cx, 0.005, 0]);
}

/** Beads of light running along a pipe: its curve matches kit.tube's, so they ride along it. In a
 * glass pipe they run inside; on a metal one they are a little wider than the pipe, so each shows
 * as a bright swelling travelling down it. */
function stream(kit: Kit, parent: THREE.Object3D, pts: Vec[], n: number, r: number) {
  const { T } = kit;
  const curve = new T.CatmullRomCurve3(
    pts.map((v) => new T.Vector3(...v)),
    false,
    "catmullrom",
    0.2,
  );
  const mat = kit.keep(new T.MeshBasicMaterial({ color: "#ffffff" }));
  const beads = kit.keep(new T.InstancedMesh(kit.keep(new T.SphereGeometry(r, 8, 6)), mat, n));
  beads.frustumCulled = false;
  kit.solo(beads);
  beads.userData.noGhost = true;
  parent.add(beads);
  const m4 = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const s = new T.Vector3();
  const colour = new T.Color();
  return {
    colour,
    /** ph: how far the flow has run, in pipe lengths; on: how much of it is flowing. */
    set(ph: number, on: number, bright: number) {
      for (let i = 0; i < n; i++) {
        const t = mod(ph + i / n, 1);
        curve.getPointAt(t, v);
        s.setScalar(Math.max(1e-4, on * ramp(t, 0, 0.06) * (1 - ramp(t, 0.94, 1))));
        beads.setMatrixAt(i, m4.compose(v, q, s));
      }
      beads.instanceMatrix.needsUpdate = true;
      mat.color.copy(colour).multiplyScalar(bright);
    },
  };
}

/** Particles that rise through a column, swelling as they go and vanishing at the surface. */
function bubbler(
  kit: Kit,
  parent: THREE.Object3D,
  n: number,
  colour: THREE.ColorRepresentation,
  size: number,
) {
  const { T } = kit;
  const mat = kit.keep(
    new T.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  const mesh = kit.keep(new T.InstancedMesh(kit.keep(new T.SphereGeometry(size, 8, 6)), mat, n));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  kit.solo(mesh);
  mesh.userData.noGhost = true;
  parent.add(mesh);
  const seeds = Array.from({ length: n }, () => [
    kit.rand(),
    kit.rand(),
    kit.rand(),
    0.6 + kit.rand(),
  ]);
  const m4 = new T.Matrix4();
  return {
    mat,
    /** Bubbles fill a column of radius r from y0 for height h; flow runs them up, on grows them in. */
    set(x: number, z: number, r: number, y0: number, h: number, flow: number, on: number) {
      for (let i = 0; i < n; i++) {
        const [a, b, c, sp] = seeds[i] as number[];
        const y = mod((c as number) + flow * (sp as number), 1);
        const rr = r * Math.sqrt(a as number);
        const th = (b as number) * Math.PI * 2 + flow * 2.5;
        const born = Math.min(1, Math.max(0, (on - (i / n) * 0.9) * 10));
        const k = on * born * (0.6 + 0.8 * y) * ramp(y, 0, 0.08) * (1 - ramp(y, 0.9, 1));
        m4.makeScale(Math.max(1e-4, k), Math.max(1e-4, k), Math.max(1e-4, k)).setPosition(
          x + Math.cos(th) * rr,
          y0 + y * h,
          z + Math.sin(th) * rr,
        );
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The busbars' curves, rebuilt from the same points the electrolyser draws them with. */
function busbars(base: Base): Vec[][] {
  return [-1, 1].map((s) => {
    const x1 = base.sx + s * (base.len / 2 + 0.13);
    return [
      [-1.8, 1.55, s * 0.3],
      [x1 - 0.3, 1.95, s * 0.3],
      [x1, 1.95, s * 0.3],
      [x1, base.axis + base.side / 2 + 0.12, s * 0.3],
    ] as Vec[];
  });
}

export function protein(kit: Kit, root: THREE.Group, base: Base): Extra {
  const { T, m } = kit;
  const X0 = 2.35;
  const W = 2.5;
  extend(kit, root, X0, W);
  const clock = phase();
  const FX = 3.05;
  const DX = 4.15;
  const hydrogen = base.tanks[0] as THREE.Vector3;

  // Power in: a cable from the floor to the cabinet, and light running down both busbars.
  const cable: Vec[] = [
    [-3.1, 0.03, -0.75],
    [-2.6, 0.04, -0.7],
    [-2.36, 0.25, -0.45],
    [-2.32, 0.6, -0.4],
  ];
  kit.mesh(kit.tube(cable, 0.05, 24, 8), m.rubber, root);
  const power = [cable, ...busbars(base)].map((pts, i) =>
    stream(kit, root, pts, 7, i ? 0.056 : 0.062),
  );

  // The fermenter: a glass column on a skirt, the culture inside clouding as it grows.
  const ferm = kit.group(root, [FX, DECK, 0]);
  kit.mesh(kit.cyl(0.5, 0.52, 0.3, 36), m.steel, ferm, [0, 0.15, 0]);
  kit.mesh(kit.cyl(0.44, 0.44, 2.2, 40, true), m.glass, ferm, [0, 1.4, 0]).renderOrder = 3;
  const culture = kit.std({
    color: "#d9dc8e",
    emissive: kit.accent,
    emissiveIntensity: 0,
    roughness: 0.5,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  kit.mesh(kit.cyl(0.41, 0.41, 2.0, 36), culture, ferm, [0, 1.32, 0]).renderOrder = 2;
  const dome = kit.lathe(
    [
      [0.47, 0],
      [0.47, 0.08],
      [0.35, 0.22],
      [0.12, 0.3],
      [0.1, 0.4],
      [0, 0.4],
    ],
    36,
  );
  kit.mesh(dome, m.steel, ferm, [0, 2.5, 0]);
  for (const y of [0.55, 1.4, 2.25])
    kit.mesh(kit.cyl(0.47, 0.47, 0.05, 36), m.trim, ferm, [0, y, 0]);
  kit.part(ferm, [0.4, 2.2, 0], [0, 0.5, 0], 7);
  const rising = bubbler(kit, root, kit.count(60, 20), "#ffffff", 0.03);

  // Hydrogen from the separator's cap over to the fermenter's sparger, low on its back.
  const h2: Vec[] = [
    [hydrogen.x, DECK + 2.27, hydrogen.z],
    [hydrogen.x + 0.15, DECK + 2.62, hydrogen.z - 0.1],
    [2.25, 2.55, -0.45],
    [2.45, 1.0, -0.5],
    [FX - 0.25, DECK + 0.45, -0.38],
  ];
  const h2pipe = kit.group(root);
  kit.mesh(kit.tube(h2, 0.045, 40, 8), m.steel, h2pipe);
  kit.part(h2pipe, [0, 1.2, -0.4], [0, 0, 0], 7.6);
  const gas = stream(kit, root, h2, 9, 0.056);

  // Air in: a filter box on the column's front, its fan turning.
  const intake = kit.group(root, [FX, DECK + 0.4, 0.66]);
  kit.mesh(kit.box(0.5, 0.48, 0.3, 0.04), m.paint, intake);
  for (let k = 0; k < 5; k++)
    kit.mesh(kit.box(0.42, 0.02, 0.02), m.dark, intake, [0, -0.17 + k * 0.085, 0.155]);
  const fan = kit.group(intake, [0, 0, 0.17]);
  kit.spinner(fan, "z");
  kit.mesh(kit.cyl(0.04, 0.04, 0.03, 12), m.dark, fan, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    kit.mesh(
      kit.box(0.17, 0.05, 0.01),
      m.dark,
      fan,
      [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0],
      [0.5, 0, a],
    );
  }
  kit.part(intake, [0, 0.3, 0.8], [0, 0, 0], 8);
  // Air drawn in toward the fan: faint motes converging on it.
  const air = stream(
    kit,
    root,
    [
      [FX + 0.5, DECK + 0.75, 1.55],
      [FX + 0.2, DECK + 0.5, 1.2],
      [FX, DECK + 0.4, 0.86],
    ],
    6,
    0.018,
  );
  const air2 = stream(
    kit,
    root,
    [
      [FX - 0.55, DECK + 0.2, 1.5],
      [FX - 0.25, DECK + 0.35, 1.15],
      [FX, DECK + 0.4, 0.86],
    ],
    6,
    0.018,
  );

  // The dryer: a cone-bottomed vessel on legs, fed from the fermenter's top.
  const dryer = kit.group(root, [DX, DECK, 0]);
  kit.mesh(kit.cyl(0.4, 0.4, 0.85, 36), m.paint, dryer, [0, 1.98, 0]);
  kit.mesh(
    kit.lathe(
      [
        [0.06, 1.12],
        [0.08, 1.2],
        [0.4, 1.56],
      ],
      36,
    ),
    m.paint,
    dryer,
  );
  kit.mesh(kit.cyl(0.42, 0.42, 0.05, 36), m.trim, dryer, [0, 2.42, 0]);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    kit.mesh(kit.box(0.06, 1.55, 0.06), m.alu, dryer, [
      Math.cos(a) * 0.36,
      0.78,
      Math.sin(a) * 0.36,
    ]);
  }
  const dryLamp = kit.mesh(new T.SphereGeometry(0.03, 10, 8), m.accent, dryer, [0.28, 2.15, 0.3]);
  dryLamp.userData.noGhost = true;
  kit.part(dryer, [0.8, 1.6, 0], [0, -0.5, 0], 8.4);
  const feedPts: Vec[] = [
    [FX, DECK + 2.9, 0],
    [FX + 0.3, DECK + 3.05, 0],
    [DX - 0.3, DECK + 2.8, 0],
    [DX, DECK + 2.42, 0],
  ];
  const feed = kit.group(root);
  kit.mesh(kit.tube(feedPts, 0.04, 30, 8), m.steel, feed);
  kit.part(feed, [0, 0.9, 0], [0, 0, 0], 8.8);
  const broth = stream(kit, root, feedPts, 6, 0.05);

  // The bin the flour falls into, and the heap rising in it.
  const bin = kit.group(root, [DX, DECK, 0]);
  const binMat = kit.std({ color: "#9aa3ad", metalness: 0.7, roughness: 0.4, side: T.DoubleSide });
  kit.mesh(kit.cyl(0.33, 0.28, 0.62, 32, true), binMat, bin, [0, 0.31, 0]);
  kit.mesh(kit.cyl(0.28, 0.28, 0.02, 32), m.dark, bin, [0, 0.01, 0]);
  kit.part(bin, [0.5, 0, 0.7], [0, 0, 0], 9);
  const flourMat = kit.std({ color: "#efe5c8", roughness: 0.95 });
  const heap = kit.mesh(
    kit.cyl(0.0, 0.29, 1, 32).translate(0, 0.5, 0),
    flourMat,
    bin,
    [0, 0.02, 0],
  );
  kit.live(heap);
  heap.scale.y = 1e-3;
  // Flour pours as a narrow stream of fine grains from the cone's mouth.
  const G = kit.count(40, 14);
  const grainMat = kit.keep(new T.MeshBasicMaterial({ color: "#efe5c8" }));
  const grains = kit.keep(
    new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.012, 6, 4)), grainMat, G),
  );
  grains.frustumCulled = false;
  kit.solo(grains);
  grains.userData.noGhost = true;
  root.add(grains);
  const jit = Array.from({ length: G }, () => [kit.rand() - 0.5, kit.rand() - 0.5, kit.rand()]);
  const m4 = new T.Matrix4();
  const cloud = new T.Color("#d9dc8e");
  const clear = new T.Color("#e8f0e0");

  const white = new T.Color("#ffffff");
  for (const s of power) s.colour.copy(kit.accent).lerp(white, 0.3);
  gas.colour.set("#ffffff").lerp(kit.accent, 0.4);
  for (const a of [air, air2]) a.colour.set("#dfe8ee");
  broth.colour.set("#d9dc8e");

  return {
    size: 3.8,
    start: 4.3,
    centre: [1.25, 1.2, 0],
    layout: { kind: "grid", spacing: [8.0, 3.6], count: 500, jitter: 0, yaw: "same" },
    update(time, run, p) {
      const lit = kit.fade * (0.3 + 0.7 * run);
      const c = clock(time, 0.35 * kit.speed * run) + 6 * p;
      for (const s of power) s.set(c * 1.4, ramp(run, 0.02, 0.3), 1.6 * lit);
      // Hydrogen follows the current; air is drawn in once the fermenter is running.
      const flow = ramp(p, 0.2, 0.3);
      gas.set(c, flow, 1.3 * lit);
      air.set(c * 0.8, flow, 0.9 * lit);
      air2.set(c * 0.8 + 0.5, flow, 0.9 * lit);
      fan.rotation.z = c * 5;
      rising.set(FX, 0, 0.36, DECK + 0.52, 1.9, c * 0.5, flow);
      rising.mat.color.set("#ffffff").multiplyScalar(0.6 + 0.4 * lit);
      // The culture grows: clear to cloudy, faintly glowing as it thickens.
      const grow = ramp(p, 0.24, 0.62);
      culture.color.copy(clear).lerp(cloud, grow);
      culture.opacity = 0.12 + 0.55 * grow;
      culture.emissiveIntensity = (0.04 + 0.22 * grow) * lit;
      // The broth goes to the dryer and flour pours out, the heap rising in the bin.
      const dry = ramp(p, 0.36, 0.44);
      broth.set(c * 0.7, dry, 0.8 * lit);
      const pour = dry * (1 - 0.2 * ramp(p, 0.96, 1));
      const pile = ramp(p, 0.4, 0.96);
      heap.scale.set(0.15 + 0.85 * pile, Math.max(1e-3, 0.44 * pile), 0.15 + 0.85 * pile);
      const top = DECK + 0.02 + 0.44 * pile;
      const mouth = DECK + 1.12;
      for (let i = 0; i < G; i++) {
        const [jx, jz, ph] = jit[i] as number[];
        const t = mod(c * 1.6 + (ph as number), 1);
        const y = mouth - t * (mouth - top);
        const spread = 0.02 + 0.06 * t;
        const k = pour * ramp(t, 0, 0.08) * (1 - ramp(t, 0.9, 1));
        m4.makeScale(Math.max(1e-4, k), Math.max(1e-4, k), Math.max(1e-4, k)).setPosition(
          DX + (jx as number) * spread,
          y,
          (jz as number) * spread,
        );
        grains.setMatrixAt(i, m4);
      }
      grains.instanceMatrix.needsUpdate = true;
    },
  };
}

export function cracker(kit: Kit, root: THREE.Group, base: Base): Extra {
  const { T, m } = kit;
  const X0 = 2.35;
  const W = 2.1;
  extend(kit, root, X0, W);
  const clock = phase();
  const RX = 2.85;
  const RZ = 0.45;
  const CX = 3.6;
  const CZ = -0.25;
  const BX = 4.15;
  const BZ = 0.55;
  const hydrogen = base.tanks[0] as THREE.Vector3;

  // The reservoir: a glass tank of water with the recombiner on top, where hydrogen meets oxygen.
  const res = kit.group(root, [RX, DECK, RZ]);
  kit.mesh(kit.cyl(0.36, 0.36, 0.14, 36), m.steel, res, [0, 0.07, 0]);
  kit.mesh(kit.cyl(0.32, 0.32, 0.9, 36, true), m.glass, res, [0, 0.59, 0]).renderOrder = 3;
  const water = kit.std({
    color: "#4f95d8",
    transparent: true,
    opacity: 0.4,
    roughness: 0.1,
    depthWrite: false,
  });
  kit.mesh(kit.cyl(0.3, 0.3, 0.55, 36), water, res, [0, 0.42, 0]).renderOrder = 2;
  kit.mesh(kit.cyl(0.36, 0.36, 0.1, 36), m.steel, res, [0, 1.08, 0]);
  kit.mesh(kit.box(0.3, 0.16, 0.3, 0.03), m.dark, res, [0, 1.21, 0]);
  const recomb = kit.mesh(new T.SphereGeometry(0.03, 10, 8), m.accent, res, [0.16, 1.24, 0.16]);
  recomb.userData.noGhost = true;
  kit.part(res, [0.3, 1.6, 0.6], [0, 0.5, 0], 7);
  // Drops of new water falling from the recombiner to the surface.
  const D = kit.count(10, 5);
  const dropMat = kit.keep(new T.MeshBasicMaterial({ color: "#8cc4f2" }));
  const drops = kit.keep(
    new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.022, 8, 6)), dropMat, D),
  );
  drops.frustumCulled = false;
  drops.renderOrder = 4;
  kit.solo(drops);
  drops.userData.noGhost = true;
  root.add(drops);
  const dropAt = Array.from({ length: D }, () => [
    (kit.rand() - 0.5) * 0.3,
    (kit.rand() - 0.5) * 0.3,
  ]);

  // The loop: water runs from the reservoir to the stack's lower port, and back from the
  // hydrogen separator's foot. Glass pipes, so the water is seen to move.
  // The stack's lower port, at the tip of its nozzle on the end plate.
  const port: Vec = [base.sx + base.len / 2 + 0.46, base.axis - 0.45, 0];
  const feedPts: Vec[] = [
    [RX - 0.3, DECK + 0.25, RZ - 0.12],
    [2.3, DECK + 0.14, 0.05],
    [1.55, DECK + 0.14, 0],
    [port[0] + 0.25, DECK + 0.2, 0],
    port,
  ];
  const backPts: Vec[] = [
    [hydrogen.x + 0.2, DECK + 0.12, hydrogen.z + 0.25],
    [2.0, DECK + 0.12, 0.85],
    [RX - 0.15, DECK + 0.25, RZ + 0.33],
    [RX, DECK + 0.32, RZ + 0.3],
  ];
  const loop = kit.group(root);
  kit.mesh(kit.tube(feedPts, 0.05, 40, 8), m.glass, loop).renderOrder = 3;
  kit.mesh(kit.tube(backPts, 0.05, 30, 8), m.glass, loop).renderOrder = 3;
  kit.part(loop, [0, 0.9, 0.5], [0, 0, 0], 7.4);
  const feed = stream(kit, root, feedPts, 10, 0.03);
  const back = stream(kit, root, backPts, 8, 0.03);

  // The cracker: a quartz tube between steel flanges, ringed by heater coils, glowing orange.
  const crk = kit.group(root, [CX, DECK, CZ]);
  kit.mesh(kit.cyl(0.36, 0.38, 0.26, 36), m.steel, crk, [0, 0.13, 0]);
  kit.mesh(kit.cyl(0.36, 0.36, 0.14, 36), m.steel, crk, [0, 1.88, 0]);
  const quartz = kit.std({
    color: "#f3d9c0",
    transparent: true,
    opacity: 0.25,
    roughness: 0.05,
    depthWrite: false,
    side: T.DoubleSide,
  });
  kit.mesh(kit.cyl(0.27, 0.27, 1.56, 36, true), quartz, crk, [0, 1.04, 0]).renderOrder = 3;
  const heat = kit.std({
    color: "#000000",
    emissive: "#ff6a1e",
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const hotZone = kit.mesh(kit.cyl(0.25, 0.25, 1.3, 32), heat, crk, [0, 1.02, 0]);
  hotZone.renderOrder = 1;
  hotZone.userData.noGhost = true;
  const coilMat = kit.std({
    color: "#3a2416",
    emissive: "#ff7a2a",
    emissiveIntensity: 0,
    roughness: 0.5,
  });
  for (let k = 0; k < 6; k++)
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.31, 0.022, 8, kit.seg(36))).rotateX(Math.PI / 2),
      coilMat,
      crk,
      [0, 0.45 + k * 0.23, 0],
    );
  kit.part(crk, [0.4, 1.8, -0.5], [0, 0.6, 0], 8);
  // The cartridge down the middle, and the carbon growing on it.
  const cart = kit.group(crk, [0, 0, 0]);
  kit.mesh(kit.cyl(0.05, 0.05, 1.5, 16), m.steel, cart, [0, 1.05, 0]);
  kit.mesh(kit.cyl(0.08, 0.08, 0.1, 16), m.dark, cart, [0, 2.0, 0]);
  kit.mesh(new T.SphereGeometry(0.05, 12, 8), m.trim, cart, [0, 2.08, 0]);
  const sootMat = kit.std({ color: "#0b0b0c", roughness: 0.95, metalness: 0 });
  const soot = kit.mesh(kit.cyl(1, 1, 1.15, 24), sootMat, cart, [0, 1.02, 0]);
  kit.live(soot);
  soot.scale.set(0.055, 1, 0.055);
  kit.part(cart, [0, 1.5, 0], [0, 0, 0], 8.6);

  // The methane bottle and its line into the cracker's foot.
  const bottle = kit.group(root, [BX, DECK, BZ]);
  const paint = kit.std({ color: "#b8452c", roughness: 0.45, metalness: 0.3 });
  kit.mesh(kit.cyl(0.19, 0.19, 1.05, 28), paint, bottle, [0, 0.55, 0]);
  kit.mesh(
    new T.SphereGeometry(0.19, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    paint,
    bottle,
    [0, 1.07, 0],
  );
  kit.mesh(kit.cyl(0.04, 0.04, 0.16, 12), m.steel, bottle, [0, 1.3, 0]);
  kit.mesh(kit.box(0.12, 0.05, 0.05), m.steel, bottle, [0.06, 1.33, 0]);
  kit.mesh(kit.cyl(0.2, 0.2, 0.04, 28), m.trim, bottle, [0, 0.85, 0]);
  kit.part(bottle, [0.8, 0.6, 0.5], [0, 0, 0.4], 9);
  const ch4Pts: Vec[] = [
    [BX + 0.1, DECK + 1.34, BZ],
    [BX + 0.15, DECK + 1.5, BZ - 0.2],
    [BX - 0.05, DECK + 0.4, CZ + 0.25],
    [CX + 0.38, DECK + 0.14, CZ],
  ];
  const ch4Pipe = kit.group(root);
  kit.mesh(kit.tube(ch4Pts, 0.03, 30, 8), m.steel, ch4Pipe);
  kit.part(ch4Pipe, [0.5, 0.5, 0], [0, 0, 0], 9.3);
  const methane = stream(kit, root, ch4Pts, 7, 0.04);

  // Hydrogen from the cracker's top, back to the reservoir's recombiner.
  const backH: Vec[] = [
    [CX + 0.2, DECK + 1.95, CZ],
    [CX + 0.2, DECK + 2.3, CZ],
    [CX - 0.4, DECK + 2.3, (CZ + RZ) / 2],
    [RX, DECK + 1.7, RZ],
    [RX, DECK + 1.29, RZ],
  ];
  const h2Pipe = kit.group(root);
  kit.mesh(kit.tube(backH, 0.04, 34, 8), m.steel, h2Pipe);
  kit.part(h2Pipe, [0, 1.0, 0], [0, 0, 0], 9.6);
  const h2 = stream(kit, root, backH, 8, 0.05);

  feed.colour.set("#6fb4f0");
  back.colour.set("#6fb4f0");
  methane.colour.set("#ffb36b");
  h2.colour.set("#ffffff").lerp(kit.accent, 0.4);
  const m4 = new T.Matrix4();

  return {
    size: 3.6,
    start: 4.1,
    centre: [1.05, 1.1, 0],
    layout: { kind: "grid", spacing: [7.6, 3.6], count: 500, jitter: 0, yaw: "same" },
    update(time, run, p) {
      const lit = kit.fade * (0.3 + 0.7 * run);
      const c = clock(time, 0.3 * kit.speed * run) + 6 * p;
      // The water runs as the stack does.
      const wet = ramp(run, 0.02, 0.4);
      feed.set(c * 0.8, wet, 1.1 * lit);
      back.set(c * 0.8 + 0.3, wet, 1.1 * lit);
      // The cracker heats, then methane comes in and hydrogen goes back.
      const hot = ramp(p, 0.18, 0.3);
      const flick = 0.92 + 0.08 * Math.sin(time * 7.3 + p * 31) * Math.sin(time * 3.1 + 1);
      heat.emissiveIntensity = 1.4 * hot * flick * kit.fade;
      coilMat.emissiveIntensity = 2.2 * hot * kit.fade;
      const gas = ramp(p, 0.26, 0.34);
      methane.set(c, gas, 1.2 * lit);
      h2.set(c * 1.2, ramp(p, 0.3, 0.38), 1.5 * lit);
      // Carbon builds on the cartridge through the whole story.
      const r = 0.055 + 0.13 * ramp(p, 0.3, 0.95);
      soot.scale.set(r, 1, r);
      // Drops of water fall in the reservoir as the hydrogen arrives.
      const dripping = ramp(p, 0.34, 0.42);
      const top = DECK + 1.13;
      const surface = DECK + 0.7;
      for (let i = 0; i < D; i++) {
        const [dx, dz] = dropAt[i] as number[];
        const t = mod(c * 0.9 + i / D, 1);
        const k = dripping * ramp(t, 0, 0.1) * (1 - ramp(t, 0.88, 1));
        m4.makeScale(Math.max(1e-4, k), Math.max(1e-4, k * 1.3), Math.max(1e-4, k)).setPosition(
          RX + (dx as number),
          top - t * (top - surface),
          RZ + (dz as number),
        );
        drops.setMatrixAt(i, m4);
      }
      drops.instanceMatrix.needsUpdate = true;
      dropMat.color.set("#8cc4f2").multiplyScalar(0.6 + 0.6 * lit);
    },
  };
}
