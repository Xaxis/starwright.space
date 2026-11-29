/**
 * Two hands on a bench in place of the robot arm (act mirror): a worker's left hand in a sensor
 * glove and a robot's right hand, side by side, thumbs toward each other, each over a block. The
 * glove reaches down, closes round its block, lifts it and turns it, sets it down and lets go; each
 * of its moves runs as a pulse of light along the link to the robot, and the robot hand makes the
 * same move on its own block when the pulse arrives. Its lag closes over the story as it learns
 * the worker's grasp. The fleet is a floor of benches, each pair at work.
 */
import type * as THREE from "three";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The bench top, and where each hand works along it. */
const TOP = 0.78;
const X = 0.72;
/** The block's size: the palm rests on its top and the fingers wrap its front face. */
const BW = 0.34;
const BH = 0.4;
const BD = 0.24;
/** The palm's height over the bench when gripping, and when hovering. */
const GRASP = TOP + BH + 0.06;
const HOVER = TOP + BH + 0.36;
/** The block's centre from the palm's, while it is held. */
const HELD: [number, number, number] = [0, -0.06 - BH / 2, 0.215 - BD / 2];
/** The moment each move of the cycle begins; the robot hears of each one along the link. */
const MOVES = [0, 0.18, 0.3, 0.44, 0.58, 0.72, 0.82];
/** What each grasp does once lifted: roll, then turn, then roll the other way. */
const VARIANTS: [number, number][] = [
  [0.4, 0],
  [0, 0.6],
  [-0.3, -0.4],
];

export interface Hand {
  /** Moves and turns as the hand works; its origin is the palm's centre. */
  rig: THREE.Group;
  curl(g: number): void;
  /** The wrist, in the hand's own frame, where the forearm meets it. */
  wrist: THREE.Vector3;
}

/** A hand, palm down with its fingers along +z, that closes round a block under its palm (the
 * teach act puts one on a robot arm). */
export function makeHand(
  kit: Kit,
  parent: THREE.Object3D,
  at: [number, number, number],
  side: number,
  skin: THREE.Material,
  joint: THREE.Material,
  sensor: THREE.Material | null,
): Hand {
  const { T } = kit;
  const rig = kit.group(parent, at);
  kit.live(rig);
  const thumbSide = -side;
  kit.mesh(kit.box(0.42, 0.12, 0.46, 0.05), skin, rig);
  // Finger lengths, from the index (nearest the thumb) to the little finger.
  const lens = [
    [0.2, 0.13, 0.1],
    [0.21, 0.14, 0.11],
    [0.2, 0.13, 0.1],
    [0.16, 0.1, 0.08],
  ];
  const joints: THREE.Group[][] = [];
  lens.forEach((ls, f) => {
    const x = thumbSide * (0.15 - f * 0.1);
    let p: THREE.Object3D = rig;
    let z = 0.23;
    const chain: THREE.Group[] = [];
    ls.forEach((len, k) => {
      const j = kit.group(p, [k ? 0 : x, k ? 0 : -0.01, z]);
      kit.live(j);
      kit.mesh(kit.box(0.072, 0.068, len, 0.03), skin, j, [0, 0, len / 2]);
      kit.mesh(kit.cyl(0.03, 0.03, 0.078, 12), joint, j, [0, 0, 0], [0, 0, Math.PI / 2]);
      if (sensor && k === 1) kit.mesh(new T.SphereGeometry(0.016, 8, 6), sensor, j, [0, 0.036, 0]);
      chain.push(j);
      p = j;
      z = len;
    });
    joints.push(chain);
  });
  // The thumb, from the palm's inner side, forward and out; it swings in and down to grip.
  const thumb: THREE.Group[] = [];
  let tp: THREE.Object3D = rig;
  [0.15, 0.11, 0.09].forEach((len, k) => {
    const j = kit.group(tp, k ? [0, 0, k === 1 ? 0.15 : 0.11] : [thumbSide * 0.215, -0.03, -0.04]);
    // The base swings in the palm's plane first, then bends down.
    if (!k) j.rotation.order = "YXZ";
    kit.live(j);
    kit.mesh(kit.box(0.078, 0.07, len, 0.03), skin, j, [0, 0, len / 2]);
    kit.mesh(kit.cyl(0.032, 0.032, 0.082, 12), joint, j, [0, 0, 0], [0, 0, Math.PI / 2]);
    if (sensor && k === 1) kit.mesh(new T.SphereGeometry(0.016, 8, 6), sensor, j, [0, 0.038, 0]);
    thumb.push(j);
    tp = j;
  });
  const curl = (g: number) => {
    for (const chain of joints) {
      (chain[0] as THREE.Group).rotation.x = 0.1 + 1.25 * g;
      (chain[1] as THREE.Group).rotation.x = 0.1 + 0.15 * g;
      (chain[2] as THREE.Group).rotation.x = 0.05 + 0.05 * g;
    }
    const [t0, t1, t2] = thumb as [THREE.Group, THREE.Group, THREE.Group];
    t0.rotation.set(0.25 + 1.0 * g, thumbSide * (0.6 - 0.45 * g), 0);
    t1.rotation.x = 0.15 + 0.3 * g;
    t2.rotation.x = 0.1 + 0.25 * g;
  };
  curl(0);
  return { rig, curl, wrist: new T.Vector3(0, 0, -0.26) };
}

export default function hands(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();

  // The bench and its two blocks' marks.
  kit.mesh(kit.box(2.7, 0.06, 1.9, 0.02), m.paint, root, [0, TOP - 0.03, -0.25]);
  for (const [x, z] of [
    [-1.25, 0.6],
    [1.25, 0.6],
    [-1.25, -1.1],
    [1.25, -1.1],
  ] as [number, number][])
    kit.mesh(kit.box(0.07, TOP - 0.06, 0.07), m.dark, root, [x, (TOP - 0.06) / 2, z]);
  kit.mesh(kit.box(2.7, 0.025, 0.02), m.strip, root, [0, TOP - 0.05, 0.71]);
  kit.shadow(1.5, 1.1, root, [0, 0.005, -0.25]);
  for (const s of [-1, 1])
    kit.mesh(kit.box(BW + 0.1, 0.004, BD + 0.1), m.dark, root, [s * X, TOP + 0.002, 0.11]);

  // The glove: dark fabric, a sensor at each finger's middle joint and a pack on its back.
  const fabric = kit.std({ color: "#2c3340", roughness: 0.92 });
  const knit = kit.std({ color: "#1b2029", roughness: 0.95 });
  const sensorMat = kit.std({ color: "#111111", emissive: kit.accent, emissiveIntensity: 0 });
  const gloveBase = kit.group(root);
  const glove = makeHand(kit, gloveBase, [-X, HOVER, 0], -1, fabric, knit, sensorMat);
  kit.mesh(kit.box(0.2, 0.05, 0.16, 0.02), m.dark, glove.rig, [0, 0.085, -0.08]);
  kit.mesh(new T.SphereGeometry(0.018, 8, 6), sensorMat, glove.rig, [0.06, 0.115, -0.08]);
  kit.mesh(kit.cyl(0.13, 0.12, 0.12, 20), knit, glove.rig, [0, 0, -0.27], [Math.PI / 2, 0, 0]);
  kit.part(gloveBase, [-0.2, 0.25, -0.45], [0, 0, 0], 3);

  // The robot hand: white links, dark joints, on a forearm from a column behind the bench.
  const robotBase = kit.group(root);
  const robot = makeHand(kit, robotBase, [X, HOVER, 0], 1, m.paint, m.dark, null);
  kit.mesh(kit.box(0.3, 0.025, 0.3, 0.01), m.dark, robot.rig, [0, 0.07, -0.02]);
  kit.mesh(kit.box(0.3, 0.012, 0.02), m.strip, robot.rig, [0, 0.07, 0.14]);
  kit.mesh(kit.cyl(0.1, 0.1, 0.1, 24), m.dark, robot.rig, [0, 0, -0.27], [Math.PI / 2, 0, 0]);
  kit.part(robotBase, [0.4, 0.7, 0.2], [0, 0.6, 0], 2);
  const column = kit.group(root, [X + 0.1, TOP, -1.2]);
  kit.mesh(kit.cyl(0.16, 0.2, 0.9, 28), m.dark, column, [0, 0.45, 0]);
  kit.mesh(kit.box(0.3, 0.3, 0.3, 0.06), m.trim, column, [0, 1.0, 0]);
  kit.part(column, [0.2, 0.5, -0.2], [0, 0, 0], 0);

  // Forearms: each runs from a fixed elbow to its hand's wrist, redrawn as the hand moves.
  const unit = kit.cyl(1, 1, 1, 20);
  const sleeve = kit.mesh(unit, fabric, root);
  sleeve.scale.set(0.11, 1, 0.11);
  const link = kit.mesh(unit, m.trim, root);
  link.scale.set(0.085, 1, 0.085);
  for (const o of [sleeve, link]) {
    kit.live(o);
    o.userData.noGhost = true;
  }
  const Y = new T.Vector3(0, 1, 0);
  const a = new T.Vector3();
  const d = new T.Vector3();
  const gloveElbow = new T.Vector3(-X - 0.16, TOP + 1.1, -1.4);
  // The worker's upper arm, rising out of the scene behind the bench. It stays put while the
  // hand flies in, so the opening shot frames the parts, not the person.
  kit.mesh(new T.SphereGeometry(0.115, 16, 12), fabric, root, gloveElbow.toArray());
  const upper = kit.mesh(unit, fabric, root);
  {
    const top = new T.Vector3(-X - 0.45, TOP + 2.0, -2.2);
    d.subVectors(top, gloveElbow);
    upper.position.copy(gloveElbow).addScaledVector(d, 0.5);
    upper.scale.set(0.12, d.length(), 0.12);
    upper.quaternion.setFromUnitVectors(Y, d.normalize());
  }
  const robotElbow = new T.Vector3(X + 0.1, TOP + 1.0, -1.2);
  kit.mesh(new T.SphereGeometry(0.13, 20, 14), m.dark, column, [0, 1.0, 0.16]);
  const strut = (mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, r: number) => {
    d.subVectors(to, from);
    const len = d.length();
    mesh.position.copy(from).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(Y, d.normalize());
    mesh.scale.set(r, len, r);
  };

  // The blocks.
  const blockGeo = kit.box(BW, BH, BD, 0.03);
  // Each block flies in on a base of its own, so the hand can carry the block itself.
  const blocks = [-1, 1].map((s, i) => {
    const base = kit.group(root);
    kit.part(base, [s * 0.3, 0.5, 0.3], [0, 0.6, 0], 1 + i * 0.3);
    const mat = s < 0 ? kit.std({ color: "#c98f4a", roughness: 0.6 }) : m.trim;
    const b = kit.mesh(blockGeo, mat, base, [s * X, TOP + BH / 2, HELD[2]]);
    kit.live(b);
    return b;
  });

  // The link: an arc of light from the glove's elbow to the robot's, a pulse running along it for
  // each move the glove makes.
  const arc = new T.CatmullRomCurve3([
    gloveElbow.clone(),
    new T.Vector3(-X * 0.4, TOP + 1.55, -1.3),
    new T.Vector3(X * 0.4, TOP + 1.5, -1.25),
    robotElbow.clone().add(new T.Vector3(0, 0.12, 0.05)),
  ]);
  const arcMat = kit.std({ color: "#111111", emissive: kit.accent, emissiveIntensity: 0.4 });
  kit.mesh(kit.keep(new T.TubeGeometry(arc, kit.seg(48), 0.012, 6, false)), arcMat, root);
  const pulses = MOVES.map(() => {
    const s = kit.glow(
      kit.accent.clone().lerp(new T.Color("#ffffff"), 0.4),
      0.22,
      root,
      [0, 0, 0],
      0,
    );
    kit.solo(s);
    s.userData.noGhost = true;
    return s;
  });

  const clock = phase();
  const wristW = new T.Vector3();
  const held = new T.Vector3();

  /** Poses a hand and its block for its own place in the cycle; returns how closed it is. */
  const work = (h: Hand, block: THREE.Mesh, x: number, cc: number) => {
    // Before its first move the hand hovers over its block.
    const u = cc < 0 ? 0 : cc - Math.floor(cc);
    const n = cc < 0 ? 0 : Math.floor(cc);
    const [roll, twist] = VARIANTS[n % VARIANTS.length] as [number, number];
    const down =
      ramp(u, 0, 0.18) * (1 - ramp(u, 0.3, 0.44)) + ramp(u, 0.58, 0.72) * (1 - ramp(u, 0.82, 1));
    const g = ramp(u, 0.18, 0.3) * (1 - ramp(u, 0.72, 0.82));
    const turn = ramp(u, 0.34, 0.48) * (1 - ramp(u, 0.52, 0.68));
    h.rig.position.set(x, mix(HOVER, GRASP, down), mix(-0.15, 0, Math.max(down, g)));
    h.rig.rotation.set(0, twist * turn, roll * turn * -Math.sign(x));
    h.curl(g);
    if (u >= 0.24 && u < 0.77) {
      held
        .set(...HELD)
        .applyEuler(h.rig.rotation)
        .add(h.rig.position);
      block.position.copy(held);
      block.rotation.copy(h.rig.rotation);
    } else {
      block.position.set(x, TOP + BH / 2, HELD[2]);
      block.rotation.set(0, 0, 0);
    }
    return g;
  };

  return {
    root,
    size: 1.5,
    centre: [0, TOP + 0.45, -0.25],
    setting: "floor",
    look: [1.1, 0.42],
    layout: { kind: "grid", spacing: [3.4, 2.8], count: 520, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      const line = ramp(p, 0.3, 0.36);
      const c = (p - 0.3) * 1.2 + clock(time, 0.16 * kit.speed * line);
      // The robot learns the worker's grasp: a long lag at first, closing to a short one.
      const lag = mix(0.2, 0.08, ramp(p, 0.36, 0.9));
      const g = work(glove, blocks[0] as THREE.Mesh, -X, c);
      work(robot, blocks[1] as THREE.Mesh, X, c - lag);
      sensorMat.emissiveIntensity = power * (0.6 + 2.2 * g);
      arcMat.emissiveIntensity = 0.35 * power;
      for (let k = 0; k < pulses.length; k++) {
        const s = pulses[k] as (typeof pulses)[number];
        const at = MOVES[k] as number;
        const t = c < at ? -1 : (c - (Math.floor(c - at) + at)) / lag;
        const on = t >= 0 && t <= 1 ? Math.sin(Math.PI * t) : 0;
        arc.getPointAt(Math.min(1, Math.max(0, t)), s.position);
        s.material.opacity = 0.95 * on * power * line;
      }
      root.updateMatrixWorld(true);
      wristW.copy(glove.wrist);
      glove.rig.localToWorld(wristW);
      root.worldToLocal(wristW);
      strut(sleeve, gloveElbow, wristW, 0.11);
      wristW.copy(robot.wrist);
      robot.rig.localToWorld(wristW);
      root.worldToLocal(wristW);
      a.copy(robotElbow);
      strut(link, a, wristW, 0.085);
    },
  };
}
