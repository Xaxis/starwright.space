/**
 * A two-layer sorbent harvester in place of the solar table (act sorbent), drawing water from dry
 * air by day. A tilted deck on legs holds a dark top layer of sorbent under a glass cover, a gap
 * walled in glass, and a copper condenser over a second sorbent layer below; the top layer is cut
 * back at one corner so the gap shows. As the sun warms the top layer it glows and gives up its
 * water: vapour curls out of it into the gap and beads as droplets on the condenser, and the heat
 * they give up warms the layer below, which glows in turn. The droplets grow, run down the slope
 * into a trough along the low edge, and the trough drips into a tank. The fleet is a field of them.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

/** The deck's width and depth, the share of its width the top layer is cut back over, and the
 * heights (in the deck's frame) of the condenser and the top layer's underside. */
const W = 2.4;
const D = 1.4;
const CUT = 0.75;
const COND = 0.095;
const UNDER = 0.475;
const TILT = 0.42;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function sorbent(kit: Kit): Model {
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

  // Sorbent: a fine granular bed.
  const grain = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#6a6f78";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) {
      const v = 70 + Math.floor(kit.rand() * 90);
      g.fillStyle = `rgba(${v},${v},${v + 8},0.7)`;
      g.fillRect(kit.rand() * 256, kit.rand() * 256, 1.5 + kit.rand() * 2, 1.5 + kit.rand() * 2);
    }
  });
  grain.wrapS = T.RepeatWrapping;
  grain.wrapT = T.RepeatWrapping;
  grain.repeat.set(3, 2);
  const topMat = kit.std({
    map: grain,
    color: "#24304a",
    roughness: 0.85,
    emissive: "#ff8a3a",
    emissiveIntensity: 0,
  });
  const lowMat = kit.std({
    map: grain,
    color: "#3c5a6e",
    roughness: 0.85,
    emissive: "#ff9a4a",
    emissiveIntensity: 0,
  });

  // The deck, tilted so its low edge faces the camera.
  const deck = kit.group(root, [0, 1.15, 0], [TILT, 0, 0]);
  const tray = kit.group(deck);
  kit.mesh(kit.box(W + 0.12, 0.05, D + 0.12, 0.015), m.alu, tray, [0, 0.0, 0]);
  kit.mesh(kit.box(W, 0.05, D), lowMat, tray, [0, 0.05, 0]);
  kit.part(tray, [0, -0.5, 0], [0, 0, 0], 0);
  const condenser = kit.mesh(kit.box(W, 0.012, D), m.copper, deck, [0, COND - 0.006, 0]);
  kit.part(condenser, [0, 0.45, 0], [0, 0, 0.2], 1);
  const walls = kit.group(deck);
  for (const z of [-D / 2, D / 2])
    kit.mesh(kit.box(W, 0.4, 0.02), m.glass, walls, [0, 0.29, z]).userData.noGhost = true;
  for (const x of [-W / 2, W / 2])
    kit.mesh(kit.box(0.02, 0.4, D), m.glass, walls, [x, 0.29, 0]).userData.noGhost = true;
  for (const [x, z] of [
    [-W / 2, -D / 2],
    [W / 2, -D / 2],
    [-W / 2, D / 2],
    [W / 2, D / 2],
  ] as [number, number][])
    kit.mesh(kit.box(0.05, 0.5, 0.05), m.alu, walls, [x, 0.3, z]);
  kit.part(walls, [0, 0.45, 0], [0, 0, 0], 1.6);
  const top = kit.mesh(kit.box(W - CUT, 0.05, D), topMat, deck, [-CUT / 2, UNDER + 0.025, 0]);
  kit.part(top, [0, 0.65, 0], [0, 0, -0.2], 2.2);
  // The cut edge of the top layer, where it glows hottest as it gives up its water.
  const edgeMat = kit.std({ color: "#111111", emissive: "#ff8a3a", emissiveIntensity: 0 });
  kit.mesh(kit.box(0.015, 0.05, D), edgeMat, top, [(W - CUT) / 2 + 0.008, 0, 0]);
  const cover = kit.mesh(kit.box(W + 0.1, 0.015, D + 0.1), m.glass, deck, [0, 0.56, 0]);
  cover.userData.noGhost = true;
  kit.part(cover, [0, 0.85, 0], [0.2, 0, 0], 3);

  // The trough along the low edge, and the tank it drips into.
  const trough = kit.group(deck, [0, 0.02, D / 2 + 0.1]);
  kit.mesh(kit.box(W + 0.1, 0.02, 0.14), m.alu, trough, [0, -0.04, 0]);
  for (const z of [-0.07, 0.07]) kit.mesh(kit.box(W + 0.1, 0.1, 0.012), m.alu, trough, [0, 0, z]);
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
    kit.box(W + 0.06, 1, 0.12).translate(0, 0.5, 0),
    waterMat,
    trough,
    [0, -0.03, 0],
  );
  kit.live(pool);
  kit.part(trough, [0, -0.2, 0.5], [0, 0, 0], 3.5);
  root.updateMatrixWorld(true);
  const spout = new T.Vector3(W / 2 + 0.05, -0.03, 0);
  trough.localToWorld(spout);
  const tank = kit.group(root, [spout.x + 0.12, 0, spout.z]);
  kit.mesh(kit.cyl(0.22, 0.22, 0.55, 28), m.glass, tank, [0, 0.275, 0]).renderOrder = 4;
  kit.mesh(kit.cyl(0.23, 0.23, 0.04, 28), m.dark, tank, [0, 0.02, 0]);
  const tankFill = kit.mesh(
    kit.cyl(0.2, 0.2, 1, 24).translate(0, 0.5, 0),
    waterMat,
    tank,
    [0, 0.04, 0],
  );
  kit.live(tankFill);
  kit.part(tank, [0.15, 0.35, 0.3], [0, 0.5, 0], 4);
  kit.mesh(kit.box(0.08, 0.04, 0.08), m.alu, trough, [W / 2 + 0.06, -0.04, 0]);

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
    kit.mesh(kit.box(0.07, corner.y, 0.07), m.alu, legs, [corner.x, corner.y / 2, corner.z]);
    kit.mesh(kit.box(0.18, 0.04, 0.18), m.dark, legs, [corner.x, 0.02, corner.z]);
  }
  kit.part(legs, [0, -0.3, 0], [0, 0, 0], 0.5);
  kit.shadow(1.6, 1.1, root);

  // Vapour leaving the top layer for the condenser, droplets on the condenser, drips to the tank.
  const NV = kit.count(44, 18);
  const ND = kit.count(40, 16);
  const ball = kit.keep(new T.SphereGeometry(1, 10, 8));
  const vapourMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.35,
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
  deck.add(drops);
  const falls = inst(ball, waterMat, 3);
  root.add(falls);
  const vSeeds = Array.from({ length: NV }, () => [kit.rand(), kit.rand(), kit.rand()]);
  const dSeeds = Array.from({ length: ND }, () => [kit.rand(), kit.rand(), kit.rand()]);
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const edge = W / 2 - CUT;

  return {
    root,
    size: 2.0,
    centre: [0.1, 1.0, 0.1],
    setting: "ground",
    look: [0.85, 0.42],
    lookFar: 0.24,
    layout: { kind: "grid", spacing: [3.7, 3.0], count: 900, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      const c = clock(time, 0.12 * kit.speed * run) + 3 * Math.max(0, (p - 0.2) / 0.8);
      // By day: the top layer warms first; the layer below warms as the vapour gives up its heat.
      const sun = ramp(p, 0.16, 0.34);
      const below = ramp(p, 0.32, 0.62);
      const breathe = 0.9 + 0.1 * Math.sin(time * 0.8 + p * 9);
      topMat.emissiveIntensity = 0.32 * sun * breathe * kit.fade;
      edgeMat.emissiveIntensity = 1.4 * sun * breathe * kit.fade;
      lowMat.emissiveIntensity = 0.3 * below * kit.fade;

      // Vapour: out of the top layer's underside near its cut edge, curling down into the gap.
      const steam = ramp(p, 0.22, 0.32);
      for (let i = 0; i < NV; i++) {
        const [a, b, d] = vSeeds[i] as number[];
        const s = mod(c * 1.3 + (a as number), 1);
        const x0 = edge - 0.75 * (b as number);
        const curl = Math.sin(s * 5 + (d as number) * 6) * 0.06;
        v.set(
          x0 + s * (0.35 + 0.3 * (d as number)) + curl,
          UNDER - 0.02 - s * (UNDER - COND - 0.05),
          ((d as number) - 0.5) * (D - 0.2) + curl,
        );
        const r = 0.025 + 0.05 * Math.sin(Math.PI * s);
        sc.setScalar(Math.max(1e-4, r * steam * ramp(s, 0, 0.12) * (1 - ramp(s, 0.8, 1))));
        vapour.setMatrixAt(i, mm.compose(v, q, sc));
      }
      vapour.instanceMatrix.needsUpdate = true;
      vapourMat.opacity = 0.32 * kit.fade;

      // Droplets bead, grow, then run down the slope to the trough.
      const bead = ramp(p, 0.28, 0.38);
      for (let i = 0; i < ND; i++) {
        const [a, b, d] = dSeeds[i] as number[];
        const s = mod(c * 0.8 + (a as number), 1);
        const x = edge - 0.2 + (b as number) * (CUT + 0.1);
        const z0 = -D / 2 + 0.12 + (d as number) * (D - 0.5);
        const run2 = ramp(s, 0.62, 0.95);
        const z = z0 + run2 * (D / 2 + 0.06 - z0);
        const r = 0.034 * Math.min(1, s / 0.62) ** 0.5 * (1 - ramp(s, 0.9, 1));
        v.set(x, COND + r * 0.7, z);
        sc.set(r, r * 0.7, r * (1 + run2 * 0.5));
        sc.multiplyScalar(bead);
        sc.set(Math.max(1e-4, sc.x), Math.max(1e-4, sc.y), Math.max(1e-4, sc.z));
        drops.setMatrixAt(i, mm.compose(v, q, sc));
      }
      drops.instanceMatrix.needsUpdate = true;

      // Water collects in the trough and drips from its end into the tank.
      const wet = ramp(p, 0.36, 0.95);
      pool.scale.y = Math.max(1e-3, 0.06 * wet);
      const tankLevel = 0.02 + 0.4 * ramp(p, 0.42, 1);
      tankFill.scale.y = tankLevel;
      for (let i = 0; i < 3; i++) {
        const f = mod(c * 2 + i / 3, 1);
        const fall = ramp(f, 0.5, 0.85);
        const y = spout.y - fall * fall * (spout.y - 0.04 - tankLevel);
        sc.setScalar(
          Math.max(1e-4, 0.022 * ramp(p, 0.4, 0.46) * ramp(f, 0, 0.45) * (1 - ramp(f, 0.84, 0.88))),
        );
        falls.setMatrixAt(i, mm.compose(v.set(spout.x + 0.12, y, spout.z), q, sc));
      }
      falls.instanceMatrix.needsUpdate = true;
      waterMat.emissiveIntensity = 0.15 * power;
      dropMat.emissiveIntensity = 0.1 * power;
    },
  };
}
