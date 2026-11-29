/**
 * A single-stage sorbent panel in place of the solar table (act moisture), pulling water from the
 * air on sunlight alone. By night its glass lid stands open and the night air drifts in over a
 * pale bed of sorbent, which darkens as it drinks. At dawn the lid closes, the Sun comes up and
 * warms the bed, and the water it took in leaves it as vapour, beads on the cool underside of the
 * lid, runs down to a gutter along the low edge and drips into a jug. The fleet is a field of
 * panels, one for every household.
 */
import type * as THREE from "three";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The tray's width and depth, the bed's top and the lid's resting height in the deck's frame. */
const W = 2.2;
const D = 1.3;
const BED = 0.07;
const TOP = 0.2;
const TILT = 0.38;
/** How far the lid swings open at night, about its hinge along the high edge. */
const OPEN = -1.15;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function moisture(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const clock = phase();
  const solo = <O extends THREE.Object3D>(o: O) => {
    kit.solo(o);
    o.userData.noGhost = true;
    return o;
  };
  // Instances that move every frame: three would cull them by where they first stood.
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
    const x = solo(kit.keep(new T.InstancedMesh(geo, mat, n)));
    x.frustumCulled = false;
    return x;
  };

  // The sorbent: a fine powder bed, pale when dry and darker as it takes up water.
  const grain = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#c8c8c8";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(kit.rand() * 90);
      g.fillStyle = `rgba(${v},${v},${v},0.8)`;
      g.fillRect(kit.rand() * 256, kit.rand() * 256, 1 + kit.rand() * 2, 1 + kit.rand() * 2);
    }
  });
  grain.wrapS = T.RepeatWrapping;
  grain.wrapT = T.RepeatWrapping;
  grain.repeat.set(3, 2);
  const dry = new T.Color("#e2ddd0");
  const wet = new T.Color("#6f7c8c");
  const bedMat = kit.std({
    map: grain,
    color: dry,
    roughness: 0.9,
    emissive: "#ff8a3a",
    emissiveIntensity: 0,
  });

  // The deck, tilted so its low edge faces the camera.
  const deck = kit.group(root, [0, 0.95, 0], [TILT, 0, 0]);
  const tray = kit.group(deck);
  kit.mesh(kit.box(W + 0.12, 0.06, D + 0.12, 0.02), m.dark, tray, [0, 0, 0]);
  kit.mesh(kit.box(W, 0.05, D), bedMat, tray, [0, BED - 0.025, 0]);
  // A thin strip of the record's colour round the tray, so the panel reads at fleet distance.
  kit.mesh(kit.box(W + 0.13, 0.012, 0.012), m.strip, tray, [0, 0.03, D / 2 + 0.06]);
  kit.part(tray, [0, -0.35, 0], [0, 0, 0], 1);
  const walls = kit.group(deck);
  for (const x of [-W / 2, W / 2])
    kit.mesh(kit.box(0.02, TOP - 0.03, D), m.glass, walls, [
      x,
      (TOP + 0.03) / 2,
      0,
    ]).userData.noGhost = true;
  kit.mesh(kit.box(W, TOP - 0.03, 0.02), m.glass, walls, [
    0,
    (TOP + 0.03) / 2,
    D / 2,
  ]).userData.noGhost = true;
  kit.mesh(kit.box(W, TOP - 0.03, 0.02), m.alu, walls, [0, (TOP + 0.03) / 2, -D / 2]);
  kit.part(walls, [0, 0.3, 0], [0, 0, 0], 1.6);

  // The lid: glass in a light frame, hinged along the high edge. The hinge flies home; the pivot
  // inside it swings, and the fleet's lids swing with it.
  const hinge = kit.group(deck, [0, TOP, -D / 2]);
  const lid = kit.group(hinge);
  lid.rotation.x = OPEN;
  kit.live(lid);
  const pane = kit.mesh(kit.box(W + 0.06, 0.012, D + 0.04), m.glass, lid, [0, 0, D / 2 + 0.01]);
  pane.userData.noGhost = true;
  pane.renderOrder = 4;
  for (const x of [-W / 2 - 0.03, W / 2 + 0.03])
    kit.mesh(kit.box(0.03, 0.03, D + 0.06), m.alu, lid, [x, 0, D / 2 + 0.01]);
  kit.mesh(kit.box(W + 0.12, 0.03, 0.03), m.alu, lid, [0, 0, D + 0.03]);
  kit.mesh(kit.cyl(0.022, 0.022, W + 0.1, 12), m.steel, hinge, [0, 0, 0], [0, 0, Math.PI / 2]);
  kit.part(hinge, [0, 0.55, -0.2], [0.3, 0, 0], 2.4);

  // The gutter along the low edge, and the jug it drips into.
  const gutter = kit.group(deck, [0, 0.0, D / 2 + 0.13]);
  kit.mesh(kit.box(W + 0.1, 0.02, 0.12), m.alu, gutter, [0, -0.04, 0]);
  for (const z of [-0.06, 0.06]) kit.mesh(kit.box(W + 0.1, 0.09, 0.012), m.alu, gutter, [0, 0, z]);
  const waterMat = kit.std({
    color: "#9fd3ff",
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.75,
    emissive: kit.accent,
    emissiveIntensity: 0.15,
  });
  const pool = kit.mesh(
    kit.box(W + 0.06, 1, 0.1).translate(0, 0.5, 0),
    waterMat,
    gutter,
    [0, -0.03, 0],
  );
  pool.scale.y = 1e-3;
  kit.live(pool);
  kit.mesh(kit.box(0.2, 0.035, 0.05), m.alu, gutter, [W / 2 + 0.1, -0.04, 0]);
  kit.part(gutter, [0, -0.2, 0.45], [0, 0, 0], 3);
  root.updateMatrixWorld(true);
  const spout = new T.Vector3(W / 2 + 0.19, -0.06, 0);
  gutter.localToWorld(spout);
  const jug = kit.group(root, [spout.x, 0, spout.z]);
  kit.mesh(
    kit.lathe(
      [
        [0, 0],
        [0.2, 0],
        [0.22, 0.05],
        [0.22, 0.36],
        [0.14, 0.46],
        [0.08, 0.5],
        [0.085, 0.56],
      ],
      28,
    ),
    m.glass,
    jug,
  ).renderOrder = 4;
  const jugFill = kit.mesh(
    kit.cyl(0.2, 0.2, 1, 24).translate(0, 0.5, 0),
    waterMat,
    jug,
    [0, 0.02, 0],
  );
  jugFill.scale.y = 0.02;
  kit.live(jugFill);
  kit.part(jug, [0.2, 0.35, 0.3], [0, 0.5, 0], 3.6);

  // Legs from the ground to the deck's corners.
  const legs = kit.group(root);
  const corner = new T.Vector3();
  for (const [x, z] of [
    [-W / 2 + 0.15, -D / 2 + 0.1],
    [W / 2 - 0.15, -D / 2 + 0.1],
    [-W / 2 + 0.15, D / 2 - 0.1],
    [W / 2 - 0.15, D / 2 - 0.1],
  ] as [number, number][]) {
    corner.set(x, -0.03, z);
    deck.localToWorld(corner);
    kit.mesh(kit.box(0.06, corner.y, 0.06), m.alu, legs, [corner.x, corner.y / 2, corner.z]);
    kit.mesh(kit.box(0.16, 0.04, 0.16), m.dark, legs, [corner.x, 0.02, corner.z]);
  }
  kit.part(legs, [0, -0.3, 0], [0, 0, 0], 0);
  kit.shadow(1.5, 1.0, root);

  // Night air drifting into the open panel, vapour leaving the bed by day, beads on the lid.
  const NA = kit.count(56, 22);
  const NV = kit.count(36, 14);
  const ND = kit.count(40, 16);
  const ball = kit.keep(new T.SphereGeometry(1, 10, 8));
  const airMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#9cc4ff",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const air = inst(ball, airMat, NA);
  deck.add(air);
  const vapourMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const vapour = inst(ball, vapourMat, NV);
  deck.add(vapour);
  const dropMat = kit.std({
    color: "#cfeaff",
    roughness: 0.04,
    metalness: 0.2,
    envMapIntensity: 1.6,
    emissive: kit.accent,
    emissiveIntensity: 0.1,
  });
  const drops = inst(ball, dropMat, ND);
  lid.add(drops);
  const falls = inst(ball, waterMat, 3);
  root.add(falls);
  const aSeeds = Array.from({ length: NA }, () => [kit.rand(), kit.rand(), kit.rand()]);
  const vSeeds = Array.from({ length: NV }, () => [kit.rand(), kit.rand(), kit.rand()]);
  const dSeeds = Array.from({ length: ND }, () => [kit.rand(), kit.rand(), kit.rand()]);

  // The morning Sun: the stage's own light stands low through the night and comes up with it.
  const sun = new T.DirectionalLight("#ff9a5a", 0);
  root.add(sun, sun.target);
  sun.target.position.set(0, 0.8, 0);
  const dawnC = new T.Color("#ff9a5a");
  const dayC = new T.Color("#fff1dc");
  const daylight = (p: number) => 0.32 + 0.68 * ramp(p, 0.44, 0.64);

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();

  return {
    root,
    size: 1.9,
    centre: [0.1, 0.85, 0.1],
    setting: "ground",
    look: [0.7, 0.34],
    lookFar: 0.24,
    layout: { kind: "grid", spacing: [3.4, 2.9], count: 900, jitter: 0.02, yaw: "same" },
    daylight,
    update(time, _dt, run, p) {
      const c = clock(time, 0.12 * kit.speed) + 3 * p;
      // Night until dawn at about 0.44, full day by 0.64.
      const night = ramp(p, 0.08, 0.16) * (1 - ramp(p, 0.4, 0.48));
      const day = ramp(p, 0.44, 0.62);
      const close = ramp(p, 0.4, 0.52);
      lid.rotation.x = mix(OPEN, 0, close);

      // The bed drinks through the night and gives its water up through the day.
      const held = ramp(p, 0.1, 0.44) * (1 - 0.88 * ramp(p, 0.54, 0.96));
      bedMat.color.copy(dry).lerp(wet, held);
      bedMat.emissiveIntensity = 0.22 * day * kit.fade;

      // The Sun rises from the stage's key direction, gold at first and then white.
      const el = mix(0.04, 0.75, ramp(p, 0.44, 0.8));
      const az = Math.atan2(kit.sun.z, kit.sun.x);
      sun.position.set(
        Math.cos(el) * Math.cos(az) * 8,
        Math.sin(el) * 8,
        Math.cos(el) * Math.sin(az) * 8,
      );
      sun.color.copy(dawnC).lerp(dayC, ramp(p, 0.5, 0.7));
      sun.intensity = 1.1 * day;

      // Night air: motes drifting down from the open air and vanishing into the bed.
      for (let i = 0; i < NA; i++) {
        const [a, b, d] = aSeeds[i] as number[];
        const s = mod(c * 0.7 + (a as number), 1);
        const x1 = ((b as number) - 0.5) * (W - 0.2);
        const z1 = ((d as number) - 0.5) * (D - 0.2);
        const k = s * s;
        v.set(
          x1 - 0.5 * (1 - k) + Math.sin(s * 6 + (a as number) * 9) * 0.05,
          BED + 0.02 + (1 - k) * (0.9 + 0.5 * (d as number)),
          z1 + (1 - k) * 0.6,
        );
        const r = 0.018 * night * ramp(s, 0, 0.2) * (1 - ramp(s, 0.75, 1));
        sc.setScalar(Math.max(1e-4, r));
        air.setMatrixAt(i, mm.compose(v, q, sc));
      }
      air.instanceMatrix.needsUpdate = true;
      airMat.opacity = 0.55 * kit.fade;

      // Vapour: up off the warm bed to the closed lid, while the bed still holds water.
      const steam = ramp(p, 0.54, 0.62) * Math.min(1, held * 2.5);
      for (let i = 0; i < NV; i++) {
        const [a, b, d] = vSeeds[i] as number[];
        const s = mod(c * 1.1 + (a as number), 1);
        const curl = Math.sin(s * 5 + (d as number) * 6) * 0.04;
        v.set(
          ((b as number) - 0.5) * (W - 0.3) + curl,
          BED + 0.01 + s * (TOP - BED - 0.03),
          ((d as number) - 0.5) * (D - 0.3) + curl,
        );
        const r = 0.02 + 0.04 * Math.sin(Math.PI * s);
        sc.setScalar(Math.max(1e-4, r * steam * ramp(s, 0, 0.15) * (1 - ramp(s, 0.75, 1))));
        vapour.setMatrixAt(i, mm.compose(v, q, sc));
      }
      vapour.instanceMatrix.needsUpdate = true;
      vapourMat.opacity = 0.3 * kit.fade;

      // Beads on the lid's underside grow, then run down the slope to its low edge.
      const bead = ramp(p, 0.58, 0.68) * (1 - 0.6 * ramp(p, 0.9, 1));
      for (let i = 0; i < ND; i++) {
        const [a, b, d] = dSeeds[i] as number[];
        const s = mod(c * 0.6 + (a as number), 1);
        const run2 = ramp(s, 0.6, 0.95);
        const z0 = 0.1 + (d as number) * (D - 0.4);
        const r = 0.03 * Math.sqrt(Math.min(1, s / 0.6)) * (1 - ramp(s, 0.9, 1));
        v.set(((b as number) - 0.5) * (W - 0.15), -0.008 - r * 0.6, z0 + run2 * (D - z0));
        sc.set(r, r * 0.7, r * (1 + run2 * 0.5)).multiplyScalar(bead);
        sc.set(Math.max(1e-4, sc.x), Math.max(1e-4, sc.y), Math.max(1e-4, sc.z));
        drops.setMatrixAt(i, mm.compose(v, q, sc));
      }
      drops.instanceMatrix.needsUpdate = true;

      // Water gathers in the gutter and drips from its end into the jug.
      pool.scale.y = Math.max(1e-3, 0.06 * ramp(p, 0.62, 0.95));
      const level = 0.02 + 0.36 * ramp(p, 0.64, 1);
      jugFill.scale.y = level;
      for (let i = 0; i < 3; i++) {
        const f = mod(c * 2 + i / 3, 1);
        const fall = ramp(f, 0.5, 0.85);
        const y = spout.y - fall * fall * (spout.y - 0.04 - level);
        sc.setScalar(
          Math.max(1e-4, 0.02 * ramp(p, 0.66, 0.72) * ramp(f, 0, 0.45) * (1 - ramp(f, 0.84, 0.88))),
        );
        falls.setMatrixAt(i, mm.compose(v.set(spout.x, y, spout.z), q, sc));
      }
      falls.instanceMatrix.needsUpdate = true;
      const power = kit.fade * (0.3 + 0.7 * run);
      waterMat.emissiveIntensity = 0.15 * power;
      dropMat.emissiveIntensity = 0.1 * power;
    },
  };
}
