/**
 * The gantry printer with two torches (act frame), building one large steel frame. The beam carries
 * two carriages, mirrored about the bed's middle, so each torch lays its own half of the frame: an
 * end, a long side, the other end, then back again one bead higher. A roller on a trailing arm
 * follows each torch along the bead it has just laid. The newest beads glow and cool as the next
 * pass goes on. The fleet is a print farm whose other frames are finished.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

const W = 1.45;
const TOP = 3.2;
const BED = 0.62;
/** The frame: half its span along x and z, its wall, and its beads. */
const A = 1.02;
const B = 1.02;
const WALL = 0.14;
/** One torch's pass: half an end, a long side, the other half end. */
const PASS = 2 * A + 2 * B;

/** Where the left torch is a share s along its pass, forward or back. */
function onPass(s: number, out: [number, number]): [number, number] {
  const d = Math.min(1, Math.max(0, s)) * PASS;
  if (d < A) {
    out[0] = -d;
    out[1] = -B;
  } else if (d < A + 2 * B) {
    out[0] = -A;
    out[1] = -B + (d - A);
  } else {
    out[0] = -A + (d - A - 2 * B);
    out[1] = B;
  }
  return out;
}

export default function mill(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const LAYERS = kit.count(14, 10);
  const LH = 1.1 / LAYERS;

  // Plinth, posts, rails, the bed: as the single-torch printer.
  kit.mesh(kit.box(3.3, 0.5, 3.3, 0.04), m.dark, root, [0, 0.25, 0]);
  kit.mesh(kit.box(3.32, 0.04, 0.02), m.strip, root, [0, 0.42, 1.66]);
  kit.shadow(2.2, 2.2, root);
  const post = kit.box(0.14, TOP - 0.5, 0.14, 0.02);
  for (const [x, z] of [
    [-W, -W],
    [W, -W],
    [-W, W],
    [W, W],
  ] as [number, number][]) {
    const p = kit.mesh(post, m.alu, root, [x, 0.5 + (TOP - 0.5) / 2, z]);
    kit.part(p, [x * 0.8, 0.6, z * 0.8], [0, 0.6, 0], 0.5);
  }
  const rail = kit.box(0.16, 0.16, 2 * W + 0.14, 0.02);
  for (const x of [-W, W])
    kit.part(kit.mesh(rail, m.alu, root, [x, TOP, 0]), [0, 0.8, 0], [0, 0, 0], 1);
  const crossbar = kit.box(2 * W, 0.12, 0.12, 0.02);
  for (const z of [-W, W])
    kit.part(kit.mesh(crossbar, m.alu, root, [0, TOP, z]), [0, 0.95, 0], [0, 0, 0], 1.2);
  const bed = kit.mesh(
    kit.box(2.6, 0.1, 2.6, 0.02),
    kit.std({ color: "#26292f", metalness: 0.6, roughness: 0.4 }),
    root,
    [0, BED - 0.05, 0],
  );
  kit.part(bed, [0, -0.2, 2.4], [0, 0, 0], 2);

  // The frame's beads: per layer, each torch's three runs (an end half, a side, an end half).
  const unit = kit.keep(new T.BoxGeometry(1, 1, 1));
  const steel = kit.std({ color: "#ffffff", metalness: 0.85, roughness: 0.4 });
  const beads = kit.keep(new T.InstancedMesh(unit, steel, LAYERS * 6));
  beads.frustumCulled = false;
  beads.userData.noGhost = true;
  root.add(beads);
  const col = new T.Color();
  for (let j = 0; j < LAYERS; j++)
    for (let k = 0; k < 6; k++) beads.setColorAt(j * 6 + k, col.set(j % 2 ? "#8d9299" : "#6f747b"));
  // The glow over the newest beads, cooling as the passes go on.
  const glowMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const hot = kit.keep(new T.InstancedMesh(unit, glowMat, 12));
  hot.frustumCulled = false;
  kit.solo(hot);
  hot.userData.noGhost = true;
  root.add(hot);
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  /** Layer j's run k, laid between shares a and b of it, measured the way a forward pass lays it;
   * `swell` thickens it for the glow laid over it. */
  const run = (
    mesh: THREE.InstancedMesh,
    i: number,
    j: number,
    k: number,
    a: number,
    b: number,
    swell: number,
  ) => {
    const side = k < 3 ? -1 : 1;
    const seg = k % 3;
    const y = BED + (j + 0.5) * LH;
    const l = Math.max(1e-4, b - a);
    const t = WALL * swell;
    const h = b > a ? LH * swell : 1e-4;
    // The end halves reach a half wall past the corner, so the corners close.
    const end = A + WALL / 2;
    if (seg === 1) {
      v.set(side * A, y, -B + B * (a + b));
      sc.set(t, h, 2 * B * l);
    } else {
      const mid = seg === 0 ? (a + b) / 2 : 1 - (a + b) / 2;
      v.set(side * end * mid, y, seg === 0 ? -B : B);
      sc.set(end * l, h, t);
    }
    mesh.setMatrixAt(i, mm.compose(v, q, sc));
  };
  /** The share of run k a pass has laid at s: from its start on a forward pass, from its end on a
   * pass coming back. */
  const laid = (s: number, k: number, forward: boolean): [number, number] => {
    const seg = k % 3;
    const lo = seg === 0 ? 0 : seg === 1 ? A : A + 2 * B;
    const len = seg === 1 ? 2 * B : A;
    const d = s * PASS;
    if (forward) return [0, Math.min(1, Math.max(0, (d - lo) / len))];
    const a = Math.min(1, Math.max(0, (PASS - d - lo) / len));
    return [a, 1];
  };
  // Every frame starts whole, so the fleet's copies show finished frames; update then hides them.
  for (let j = 0; j < LAYERS; j++) for (let k = 0; k < 6; k++) run(beads, j * 6 + k, j, k, 0, 1, 1);

  // The beam and its two carriages, each with a torch on a vertical axis and a trailing roller.
  const beam = kit.group(root, [0, TOP + 0.13, 0]);
  kit.mesh(kit.box(2 * W + 0.3, 0.16, 0.2, 0.03), m.dark, beam);
  kit.mesh(kit.box(2 * W + 0.3, 0.03, 0.04), m.strip, beam, [0, 0.09, 0.08]);
  kit.live(beam);
  kit.part(beam, [0, 0.9, 0], [0, 0.5, 0], 3);
  const flame = kit.std({ color: "#111111", emissive: kit.accent, emissiveIntensity: 3.2 });
  const torches = [-1, 1].map((side) => {
    // An outer group flies in with the assembly; the inner one runs along the beam.
    const rig = kit.group(beam);
    const carriage = kit.group(rig);
    kit.live(carriage);
    kit.mesh(kit.box(0.3, 0.28, 0.32, 0.05), m.paint, carriage);
    const zbar = kit.mesh(kit.box(0.08, 1, 0.08, 0.01), m.steel, carriage, [0, -0.5, 0]);
    const head = kit.group(carriage);
    kit.mesh(kit.box(0.24, 0.22, 0.24, 0.04), m.paint, head, [0, 0.16, 0]);
    kit.mesh(kit.cyl(0.07, 0.02, 0.15, 16), m.copper, head, [0, -0.02, 0]);
    kit.mesh(new T.SphereGeometry(0.028, 10, 8), flame, head, [0, -0.1, 0]);
    const flare = kit.glow(kit.accent.clone().multiplyScalar(2), 0.45, head, [0, -0.1, 0], 0);
    kit.solo(flare);
    kit.part(rig, [side * 0.5, 0.5, 0.4], [0, 1, 0], 4 + (side > 0 ? 0.3 : 0));
    // The roller on its arm: placed each frame behind the torch, on the bead just laid.
    const roller = kit.group(root);
    kit.live(roller);
    const wheel = kit.group(roller);
    kit.mesh(kit.cyl(0.075, 0.075, 0.16, 20), m.steel, wheel, [0, 0, 0], [0, 0, Math.PI / 2]);
    kit.mesh(kit.box(0.2, 0.04, 0.05), m.dark, roller, [0, 0.09, 0]);
    const arm = kit.mesh(kit.box(0.03, 1, 0.03).translate(0, 0.5, 0), m.dark, root);
    kit.live(arm);
    return { side, carriage, zbar, head, flare, roller, wheel, arm };
  });

  // The wire spool and the panel, as on the single-torch printer.
  const spool = kit.group(root, [W + 0.32, 2.4, 0.4], [0, 0, Math.PI / 2]);
  const reel = kit.group(spool);
  kit.spinner(reel, "y");
  kit.mesh(kit.cyl(0.42, 0.42, 0.03, 32), m.dark, reel, [0, 0.14, 0]);
  kit.mesh(kit.cyl(0.42, 0.42, 0.03, 32), m.dark, reel, [0, -0.14, 0]);
  kit.mesh(kit.cyl(0.34, 0.34, 0.25, 32), m.copper, reel);
  for (const y of [0.16, -0.16])
    for (let k = 0; k < 3; k++)
      kit.mesh(kit.box(0.05, 0.012, 0.66), m.alu, reel, [0, y, 0], [0, (k * Math.PI) / 3, 0]);
  kit.part(spool, [1.2, 0.4, 0], [0.8, 0, 0], 5);

  const clock = phase();
  const at: [number, number] = [0, 0];
  const back: [number, number] = [0, 0];
  const fore: [number, number] = [0, 0];
  const aft: [number, number] = [0, 0];
  const tip = new T.Vector3();
  const hub = new T.Vector3();
  const Y = new T.Vector3(0, 1, 0);
  /** Where on the pass, as a forward share, a point is when t passes in all have been laid: the
   * passes run forward and back in turn, so this folds t. */
  const fold = (t: number) => {
    const n = Math.floor(t);
    const f = t - n;
    return n % 2 === 0 ? f : 1 - f;
  };

  return {
    root,
    size: 2.6,
    centre: [0, 1.6, 0],
    setting: "floor",
    look: [0.7, 0.32],
    layout: { kind: "grid", spacing: [4.6, 4.6], count: 600, jitter: 0, yaw: "same" },
    update(time, _dt, running, p) {
      // The layers laid so far: mostly with the story, a little more with each second it runs.
      const done = Math.min(1, ramp(p, 0.22, 0.95) + 0.003 * clock(time, kit.speed * running));
      const n = done * LAYERS;
      const j = Math.min(LAYERS - 1, Math.floor(n));
      const s = done >= 1 ? 1 : n - j;
      const forward = j % 2 === 0;
      const lit = ramp(p, 0.2, 0.27);
      // Finished layers are whole; the current one is laid as far as its torches have gone.
      for (let L = 0; L < LAYERS; L++)
        for (let k = 0; k < 6; k++) {
          const [a, b] = L < j ? [0, 1] : L > j || done <= 0 ? [0, 0] : laid(s, k, forward);
          run(beads, L * 6 + k, L, k, a, b, 1);
        }
      beads.instanceMatrix.needsUpdate = true;
      // The glow: the layer being laid, and the one under it cooling.
      for (let g = 0; g < 2; g++) {
        const L = j - g;
        const heat = L < 0 ? 0 : g === 0 ? lit : Math.max(0, 1 - s * 1.4) * lit;
        for (let k = 0; k < 6; k++) {
          const [a, b] = L < 0 || heat <= 0.01 ? [0, 0] : g === 1 ? [0, 1] : laid(s, k, forward);
          run(hot, g * 6 + k, Math.max(0, L), k, a, b, 1.08);
          hot.setColorAt(g * 6 + k, col.copy(kit.accent).multiplyScalar(0.9 * heat * kit.fade));
        }
      }
      hot.instanceMatrix.needsUpdate = true;
      if (hot.instanceColor) hot.instanceColor.needsUpdate = true;

      // The torches: the left one where the pass is, the right one mirrored; the beam at their z.
      onPass(forward ? s : 1 - s, at);
      beam.position.z = at[1];
      const h = (j + s) * LH;
      const nozzle = BED + h + LH + 0.12;
      const drop = TOP + 0.13 - nozzle;
      const flick = 0.82 + 0.1 * Math.sin(time * 23) + 0.08 * Math.sin(time * 37 + 1.3);
      flame.emissiveIntensity = 3.2 * kit.fade * (0.6 + 0.4 * lit) * (0.9 + 0.1 * flick);
      // The roller trails the torch along the bead, round the turn at each pass's end, its axle
      // square to the bead (a wheel looks the same either way round, so the heading never flips).
      const tb = Math.max(0, j + s - 0.22 / PASS);
      const cb = fold(tb);
      onPass(cb, back);
      onPass(cb + 0.015, fore);
      onPass(cb - 0.015, aft);
      const heading = Math.atan2(fore[0] - aft[0], fore[1] - aft[1]);
      const hb = tb * LH;
      for (const t of torches) {
        t.carriage.position.x = t.side * -at[0];
        t.head.position.y = -drop;
        t.zbar.scale.y = drop;
        t.zbar.position.y = -drop / 2;
        t.flare.material.opacity = 0.9 * lit * flick;
        const rx = t.side * -back[0];
        const rz = back[1];
        t.roller.position.set(rx, BED + hb + LH + 0.075, rz);
        t.roller.rotation.y = t.side < 0 ? heading : -heading;
        t.wheel.rotation.x = (tb * PASS) / 0.075;
        // The arm runs from the torch head down to the roller.
        tip.set(t.side * -at[0], nozzle + 0.12, at[1]);
        hub.set(rx, BED + hb + LH + 0.17, rz);
        t.arm.position.copy(hub);
        v.subVectors(tip, hub);
        t.arm.scale.set(1, Math.max(1e-3, v.length()), 1);
        t.arm.quaternion.setFromUnitVectors(Y, v.normalize());
      }
      reel.rotation.y = -(j + s) * 3;
    },
  };
}
