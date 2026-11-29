/**
 * An industrial robot arm at work: a pedestal, a turret, a lower and an upper link with their
 * joint motors, a wrist and a two-fingered gripper, each joint ringed with light. Boxes ride in on
 * one roller conveyor; the arm picks each one up, swings it round and sets it on a second conveyor
 * that carries it away, over and over. The fleet is a factory floor of cells, every arm working
 * in step.
 *
 * Two acts change its errand. In the fence act (a governed robot) people draw a line on the floor
 * in front of the cell and a light curtain rises from it; on each swing a command tells the arm to
 * reach out past the line, and it stops short, the curtain lighting where it would have crossed,
 * before it pulls back and carries on. In the test act the arm works a side line: it lowers each
 * part into a test fixture whose probes close on it and whose lamp passes it, while the main line
 * runs on behind the cell. A third act (mirror) is a different machine, two hands, in hands.ts.
 */
import type * as THREE from "three";
import hands from "./hands.ts";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";
import teach from "./teach.ts";

const SHOULDER: [number, number, number] = [0.12, 1.06, 0];
const LOWER = 1.25;
const UPPER = 1.05;
// Turret angles of the two conveyors: the swing between them passes in front.
const PICK = 1.0;
const PLACE = -2.1;
/** How far each conveyor's centre line stands from the pedestal. */
const BELT_R = 1.38;
/** The height of a box's centre as it rides the rollers. */
const BOX_Y = 0.67;
/** Below the wrist, where a gripped box hangs. */
const HOLD = 0.52;

type Key = [number, number, number, number, number];

/** Joint angles through one cycle: [turret, shoulder, elbow, grip (0 open, 1 closed)]. */
const KEYS: Key[] = [
  // u, j1, j2, j3, grip
  [0.0, PICK, -0.15, -0.25, 0],
  [0.14, PICK, -0.55, -0.55, 0],
  [0.22, PICK, -0.55, -0.55, 1],
  [0.36, PICK, -0.15, -0.25, 1],
  [0.56, PLACE, -0.15, -0.25, 1],
  [0.68, PLACE, -0.55, -0.55, 1],
  [0.76, PLACE, -0.55, -0.55, 0],
  [0.88, PLACE, -0.15, -0.25, 0],
  [1.0, PICK, -0.15, -0.25, 0],
];

/** Facing the people's side of the cell, where the fence act draws its line. */
const FRONT = -0.55;
/** Where the line is drawn, out from the pedestal; the arm's reach stops a hand short of it. */
const LINE = 2.0;
/** Over the fixture in the test act, on the near side of the swing. */
const TEST = 0.0;

/** The governed arm's cycle: on the swing round it is told to reach past the line, and stops. */
const FENCE_KEYS: Key[] = [
  [0.0, PICK, -0.15, -0.25, 0],
  [0.12, PICK, -0.55, -0.55, 0],
  [0.18, PICK, -0.55, -0.55, 1],
  [0.29, PICK, -0.15, -0.25, 1],
  [0.38, FRONT, -0.15, -0.25, 1],
  [0.46, FRONT, -0.5, 0.3, 1],
  [0.53, FRONT, -0.5, 0.3, 1],
  [0.59, FRONT, -0.15, -0.25, 1],
  [0.68, PLACE, -0.15, -0.25, 1],
  [0.75, PLACE, -0.55, -0.55, 1],
  [0.79, PLACE, -0.55, -0.55, 0],
  [0.89, PLACE, -0.15, -0.25, 0],
  [1.0, PICK, -0.15, -0.25, 0],
];

/** The side line's cycle: each part is held in the fixture while it is tested. */
const TEST_KEYS: Key[] = [
  [0.0, PICK, -0.15, -0.25, 0],
  [0.08, PICK, -0.55, -0.55, 0],
  [0.12, PICK, -0.55, -0.55, 1],
  [0.19, PICK, -0.15, -0.25, 1],
  [0.29, TEST, -0.15, -0.25, 1],
  [0.35, TEST, -0.45, -0.45, 1],
  [0.55, TEST, -0.45, -0.45, 1],
  [0.6, TEST, -0.15, -0.25, 1],
  [0.7, PLACE, -0.15, -0.25, 1],
  [0.75, PLACE, -0.55, -0.55, 1],
  [0.79, PLACE, -0.55, -0.55, 0],
  [0.86, PLACE, -0.15, -0.25, 0],
  [1.0, PICK, -0.15, -0.25, 0],
];

/** A cycle and when in it the box is taken from the in belt and let go on the out belt (each
 * while the arm is still, down over the belt, so the box changes hands without a jump). */
interface Cycle {
  keys: Key[];
  grab: number;
  drop: number;
  /** Cycles a second at full speed. */
  rate: number;
}
const CYCLES: Record<string, Cycle> = {
  "": { keys: KEYS, grab: 0.18, drop: 0.72, rate: 0.18 },
  fence: { keys: FENCE_KEYS, grab: 0.15, drop: 0.77, rate: 0.15 },
  test: { keys: TEST_KEYS, grab: 0.1, drop: 0.77, rate: 0.15 },
};

/** The joints at u, written into out (no allocation, as it runs every frame). */
function pose(keys: Key[], u: number, out: number[]) {
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i] as Key;
    if (u <= b[0]) {
      const a = keys[i - 1] as Key;
      const t = (u - a[0]) / (b[0] - a[0]);
      const k = t * t * (3 - 2 * t);
      for (let j = 1; j < 5; j++) out[j - 1] = mix(a[j] as number, b[j] as number, k);
      return;
    }
  }
  const z = keys[0] as Key;
  for (let j = 1; j < 5; j++) out[j - 1] = z[j] as number;
}

/** Where a gripped box hangs, for these joint angles: its distance out from the pedestal's axis
 * and its height. The wrist stays level, so the box hangs straight below it. */
const reachOut = (j2: number, j3: number) =>
  SHOULDER[0] - LOWER * Math.sin(j2) + UPPER * Math.cos(j2 + j3);
const reachUp = (j2: number, j3: number) =>
  SHOULDER[1] + LOWER * Math.cos(j2) + UPPER * Math.sin(j2 + j3) - HOLD;

export default function arm(kit: Kit): Model {
  // Two hands, one gloved and one a robot's, share the arm's place in the data, not its links.
  if (kit.act === "mirror") return hands(kit);
  // Two arms with hands, one learning a task and teaching it to the other, are teach.ts.
  if (kit.act === "teach") return teach(kit);
  const act = kit.act === "fence" || kit.act === "test" ? kit.act : "";
  const cycle = CYCLES[act] as Cycle;
  const { T, m } = kit;
  const root = new T.Group();
  const link = m.trim;
  const ring = (
    parent: THREE.Object3D,
    r: number,
    at: [number, number, number],
    axis: "y" | "z",
  ) => {
    const g = kit.keep(new T.TorusGeometry(r, 0.022, 8, kit.seg(40)));
    if (axis === "y") g.rotateX(Math.PI / 2);
    kit.mesh(g, m.strip, parent, at);
  };

  // The pedestal stays; everything above it turns.
  kit.mesh(kit.cyl(0.55, 0.6, 0.08, 40), m.dark, root, [0, 0.04, 0]);
  kit.mesh(kit.cyl(0.36, 0.42, 0.42, 40), m.dark, root, [0, 0.29, 0]);
  kit.shadow(1.6, 1.6, root);

  const turret = kit.group(root, [0, 0.5, 0]);
  kit.live(turret);
  const tA = kit.group(turret);
  kit.mesh(kit.cyl(0.36, 0.36, 0.3, 40), link, tA, [0, 0.15, 0]);
  kit.mesh(kit.box(0.5, 0.5, 0.62, 0.1), link, tA, [0.08, 0.5, 0]);
  ring(tA, 0.37, [0, 0.02, 0], "y");
  kit.part(tA, [0, 1.2, 0], [0, 1.2, 0], 1);

  // Shoulder: the lower link, rising.
  const shoulder = kit.group(turret, [SHOULDER[0], SHOULDER[1] - 0.5, SHOULDER[2]]);
  const sA = kit.group(shoulder);
  kit.mesh(kit.cyl(0.24, 0.24, 0.72, 32).rotateX(Math.PI / 2), m.dark, sA);
  ring(sA, 0.25, [0, 0, 0.37], "z");
  ring(sA, 0.25, [0, 0, -0.37], "z");
  kit.mesh(kit.box(0.3, LOWER, 0.34, 0.1), link, sA, [0, LOWER / 2, 0]);
  kit.mesh(kit.box(0.08, LOWER * 0.7, 0.36, 0.03), m.dark, sA, [-0.16, LOWER / 2, 0]);
  kit.part(sA, [-0.6, 1.4, 0.4], [0, 0, 0.9], 2);

  // Elbow: the upper link, reaching forward, with its motor behind.
  const elbow = kit.group(shoulder, [0, LOWER, 0]);
  const eA = kit.group(elbow);
  kit.mesh(kit.cyl(0.2, 0.2, 0.5, 32).rotateX(Math.PI / 2), m.dark, eA);
  ring(eA, 0.21, [0, 0, 0.26], "z");
  kit.mesh(kit.box(UPPER, 0.24, 0.26, 0.09), link, eA, [UPPER / 2, 0, 0]);
  kit.mesh(kit.box(0.34, 0.3, 0.3, 0.08), m.dark, eA, [-0.28, 0.02, 0]);
  kit.part(eA, [0.4, 1.2, -0.4], [0, 0, -0.9], 3);

  // Wrist and gripper, pointing down.
  const wrist = kit.group(elbow, [UPPER, 0, 0]);
  const wA = kit.group(wrist);
  kit.mesh(kit.cyl(0.13, 0.13, 0.34, 28).rotateX(Math.PI / 2), m.dark, wA);
  ring(wA, 0.14, [0, 0, 0.18], "z");
  kit.mesh(kit.cyl(0.1, 0.12, 0.18, 24), m.steel, wA, [0, -0.17, 0]);
  kit.mesh(kit.box(0.34, 0.08, 0.16, 0.02), m.dark, wA, [0, -0.29, 0]);
  const fingers: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const f = kit.group(wA, [s * 0.12, -0.33, 0]);
    kit.mesh(kit.box(0.04, 0.22, 0.12, 0.01), m.steel, f, [0, -0.11, 0]);
    kit.mesh(kit.box(0.02, 0.1, 0.1, 0.005), m.rubber, f, [-s * 0.025, -0.16, 0]);
    fingers.push(f);
  }
  kit.part(wA, [0.6, 0.9, 0.5], [0.6, 0, 0], 4);

  // The cell around it: two roller conveyors, one bringing boxes in and one taking them away.
  const belt = (angle: number, order: number) => {
    const g = kit.group(
      root,
      [Math.cos(angle) * BELT_R, 0, -Math.sin(angle) * BELT_R],
      [0, angle, 0],
    );
    kit.mesh(kit.box(0.6, 0.06, 2.4, 0.01), m.alu, g, [0, 0.5, 0]);
    for (const x of [-0.31, 0.31]) kit.mesh(kit.box(0.03, 0.1, 2.4, 0.01), m.dark, g, [x, 0.56, 0]);
    const rollers = new T.InstancedMesh(
      kit.cyl(0.03, 0.03, 0.56, 10).rotateZ(Math.PI / 2),
      m.steel,
      16,
    );
    for (let i = 0; i < 16; i++)
      rollers.setMatrixAt(i, mm.makeTranslation(0, 0.55, -1.1 + i * 0.147));
    g.add(rollers);
    for (const z of [-1.1, 1.1]) {
      for (const x of [-0.26, 0.26]) kit.mesh(kit.box(0.05, 0.5, 0.05), m.dark, g, [x, 0.25, z]);
    }
    kit.part(g, [Math.cos(angle) * 0.9, 0, -Math.sin(angle) * 0.9 + 1.0], [0, 0.5, 0], order);
  };
  const mm = new T.Matrix4();
  belt(PICK, 0);
  belt(PLACE, 0.5);

  // Three boxes take turns: each rides in, is carried, rides out and fades away at the belt's end
  // as the next comes in at the other. They follow the arm in every copy of the fleet.
  const boxGeo = kit.box(0.2, 0.18, 0.2, 0.015);
  const tagGeo = act === "test" ? kit.box(0.12, 0.006, 0.12) : null;
  const boxes = [0, 1, 2].map(() => {
    const mat = kit.std({ color: "#b48a58", roughness: 0.8, transparent: true, opacity: 0 });
    const mesh = kit.mesh(boxGeo, mat, root);
    mesh.userData.noGhost = true;
    kit.live(mesh);
    // In the test act each part carries a tag that lights once it has passed.
    const tag = tagGeo
      ? kit.std({ color: "#1a1a1a", emissive: kit.accent, emissiveIntensity: 0, transparent: true })
      : null;
    if (tag && tagGeo) kit.mesh(tagGeo, tag, mesh, [0, 0.092, 0]).userData.noGhost = true;
    return { mesh, mat, tag };
  });
  const extra = act === "fence" ? fence(kit, root) : act === "test" ? testLine(kit, root) : null;
  const pickR = reachOut(-0.55, -0.55);
  const onBelt = (b: THREE.Object3D, angle: number, along: number) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    b.position.set(pickR * c + along * s, BOX_Y, -pickR * s + along * c);
    b.rotation.set(0, angle, 0);
  };
  const clock = phase();
  const J = [0, 0, 0, 0];
  return {
    root,
    size: 2.3,
    centre: [0.2, 1.15, 0],
    setting: "floor",
    look: [0.55, 0.32],
    layout: { kind: "grid", spacing: [4.3, 4.6], count: 520, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      // The arm wakes from its rest pose as the story reaches it and settles over the first box;
      // only then does the line start (a box shown while the arm is half woken would jump between
      // the belt and the gripper). From then on the cycle runs on a clock and moves with the story.
      const wake = ramp(p, 0.16, 0.3);
      const line = ramp(p, 0.3, 0.36);
      const c = (p - 0.3) * 1.3 + clock(time, cycle.rate * kit.speed * line);
      const u = ((c % 1) + 1) % 1;
      pose(cycle.keys, u, J);
      turret.rotation.y = mix(-0.5, J[0] as number, wake);
      shoulder.rotation.z = mix(-0.1, J[1] as number, wake);
      elbow.rotation.z = mix(-0.6, J[2] as number, wake);
      wrist.rotation.z = -(shoulder.rotation.z + elbow.rotation.z);
      const g = (J[3] as number) * wake;
      for (let i = 0; i < fingers.length; i++)
        (fingers[i] as THREE.Group).position.x = (i ? 1 : -1) * (0.12 - 0.02 * g);
      // Box i is picked in cycle i; s is the time since that cycle began, in cycles.
      for (let j = 0; j < boxes.length; j++) {
        const b = boxes[j] as (typeof boxes)[number];
        const i = j + 3 * Math.floor((c + 1.2 - j) / 3);
        const s = c - i;
        let alpha = 0;
        if (s >= -1 && s < cycle.grab) {
          onBelt(b.mesh, PICK, mix(-1.0, 0, ramp(s, -1, -0.15)));
          alpha = ramp(s, -1, -0.82);
        } else if (s >= cycle.grab && s < cycle.drop) {
          const j2 = shoulder.rotation.z;
          const j3 = elbow.rotation.z;
          const x = reachOut(j2, j3);
          const th = turret.rotation.y;
          b.mesh.position.set(x * Math.cos(th), reachUp(j2, j3), -x * Math.sin(th));
          b.mesh.rotation.set(0, th, 0);
          alpha = 1;
        } else if (s >= cycle.drop && s < 1.6) {
          onBelt(b.mesh, PLACE, mix(0, 1.0, ramp(s, cycle.drop + 0.08, 1.42)));
          alpha = 1 - ramp(s, 1.4, 1.6);
        }
        b.mat.opacity = alpha * line;
        b.mesh.visible = b.mat.opacity > 0.002;
        if (b.tag) {
          b.tag.opacity = b.mat.opacity;
          b.tag.emissiveIntensity = 1.8 * kit.fade * ramp(s, 0.48, 0.52);
        }
      }
      extra?.(u, c, p, time, kit.fade * (0.3 + 0.7 * run) * line);
    },
  };
}

type Extra = (u: number, c: number, p: number, time: number, power: number) => void;

/**
 * The fence act's line and curtain, and what the governor shows: the command's path drawn out
 * past the line, the curtain lighting where the arm would have crossed, a ripple from that point.
 */
function fence(kit: Kit, root: THREE.Group): Extra {
  const { T, m } = kit;
  // The line runs across the front of the cell; the group's x points out through it.
  const dir = new T.Vector3(Math.cos(FRONT), 0, -Math.sin(FRONT));
  const g = kit.group(root, [dir.x * LINE, 0, dir.z * LINE], [0, FRONT, 0]);
  const LEN = 3.2;

  // Hazard tape, drawn along the floor from one end to the other, a marker at its growing end.
  const hatch = kit.canvas(32, 256, (x) => {
    x.fillStyle = "#1a1a1a";
    x.fillRect(0, 0, 32, 256);
    x.fillStyle = "#f2c23a";
    for (let i = -2; i < 20; i++) {
      x.beginPath();
      x.moveTo(0, i * 16);
      x.lineTo(32, i * 16 + 16);
      x.lineTo(32, i * 16 + 24);
      x.lineTo(0, i * 16 + 8);
      x.fill();
    }
  });
  const tapeMat = kit.std({
    map: hatch,
    roughness: 0.6,
    emissive: "#f2c23a",
    emissiveIntensity: 0,
  });
  const tape = kit.mesh(kit.box(0.12, 0.012, LEN).translate(0, 0, LEN / 2), tapeMat, g, [
    0,
    0.008,
    -LEN / 2,
  ]);
  kit.live(tape);
  tape.userData.noGhost = true;
  const pen = kit.glow(new T.Color("#ffd27a"), 0.3, g, [0, 0.05, -LEN / 2], 0);
  kit.solo(pen);
  pen.userData.noGhost = true;

  // Posts at either end with their lamps, and the curtain of light between them.
  const lampMat = kit.std({ color: "#111111", emissive: "#ffb347", emissiveIntensity: 0 });
  for (const z of [-LEN / 2 - 0.06, LEN / 2 + 0.06]) {
    const post = kit.group(g, [0, 0, z]);
    kit.mesh(kit.box(0.09, 1.9, 0.09, 0.02), m.dark, post, [0, 0.95, 0]);
    kit.mesh(kit.box(0.1, 1.7, 0.02), m.strip, post, [0, 0.95, z < 0 ? 0.05 : -0.05]);
    kit.mesh(new T.SphereGeometry(0.05, 12, 8), lampMat, post, [0, 1.95, 0]);
    kit.part(post, [0, 1.2, z * 0.3], [0, 0, 0.5], 5 + (z < 0 ? 0 : 0.4));
  }
  const beams = kit.canvas(256, 64, (x) => {
    const fade = x.createLinearGradient(0, 0, 0, 64);
    fade.addColorStop(0, "rgba(255,255,255,0)");
    fade.addColorStop(1, "rgba(255,255,255,1)");
    x.fillStyle = "#000";
    x.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 32; i++) {
      x.fillStyle = fade;
      x.fillRect(i * 8 + 3, 0, 2, 64);
    }
    x.fillStyle = "rgba(255,255,255,0.18)";
    x.fillRect(0, 0, 256, 64);
  });
  const curtainMat = kit.keep(
    new T.MeshBasicMaterial({
      map: beams,
      color: kit.accent.clone(),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const curtainGeo = kit
    .keep(new T.PlaneGeometry(LEN, 1.9))
    .translate(0, 0.95, 0)
    .rotateY(Math.PI / 2);
  const curtain = kit.mesh(curtainGeo, curtainMat, g);
  kit.live(curtain);
  curtain.userData.noGhost = true;

  // Where the command tried to go: a dotted line from the swing pose out past the line.
  const start = new T.Vector2(reachOut(-0.15, -0.25), reachUp(-0.15, -0.25));
  const stop = new T.Vector2(reachOut(-0.5, 0.3), reachUp(-0.5, 0.3));
  const far = 2.75;
  const slope = (stop.y - start.y) / (stop.x - start.x);
  const yAt = (r: number) => start.y + slope * (r - start.x);
  const cross = (LINE - start.x) / (far - start.x);
  const K = 20;
  const dotMat = kit.keep(new T.MeshBasicMaterial({ color: "#ffffff" }));
  const dots = new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.022, 8, 6)), dotMat, K);
  dots.frustumCulled = false;
  kit.keep(dots);
  kit.solo(dots);
  dots.userData.noGhost = true;
  root.add(dots);
  const warn = new T.Color("#ff5a3c");
  const col = new T.Color();
  for (let k = 0; k < K; k++) dots.setColorAt(k, col.setRGB(0, 0, 0));
  const hit = kit.glow(warn.clone(), 0.7, root, [dir.x * LINE, yAt(LINE), dir.z * LINE], 0);
  kit.solo(hit);
  hit.userData.noGhost = true;
  const rippleMat = kit.keep(
    new T.MeshBasicMaterial({
      color: warn.clone(),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const ripple = kit.mesh(
    kit.keep(new T.RingGeometry(0.08, 0.1, kit.seg(40))).rotateY(Math.PI / 2),
    rippleMat,
    g,
    [0.01, yAt(LINE), 0],
  );
  kit.solo(ripple);
  ripple.userData.noGhost = true;

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  return (u, _c, p, time, power) => {
    const lit = kit.fade * (0.3 + 0.7 * ramp(p, 0.2, 0.3));
    // People draw the line, then the curtain rises from it.
    const drawn = ramp(p, 0.17, 0.28);
    tape.scale.z = Math.max(1e-3, drawn);
    pen.position.z = -LEN / 2 + LEN * drawn;
    pen.material.opacity = 0.9 * kit.fade * ramp(p, 0.17, 0.19) * (1 - ramp(p, 0.27, 0.29));
    tapeMat.emissiveIntensity = 0.25 * lit;
    const rise = ramp(p, 0.25, 0.33);
    curtain.scale.y = Math.max(1e-3, rise);
    lampMat.emissiveIntensity = 2.4 * lit * (0.85 + 0.15 * Math.sin(time * 3));

    // The command goes out ahead of the arm; past the line it shows in the warning colour.
    const reveal = ramp(u, 0.36, 0.45);
    const gone = 1 - ramp(u, 0.53, 0.62);
    for (let k = 0; k < K; k++) {
      const t = k / (K - 1);
      const r = start.x + (far - start.x) * t;
      v.set(dir.x * r, yAt(r), dir.z * r);
      const s = Math.max(1e-4, Math.min(1, (reveal - t) * 8) * gone * power);
      sc.setScalar(s);
      dots.setMatrixAt(k, mm.compose(v, q, sc));
      dots.setColorAt(
        k,
        t > cross ? col.copy(warn).multiplyScalar(1.6) : col.copy(kit.accent).multiplyScalar(1.2),
      );
    }
    dots.instanceMatrix.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;

    // The governor holds the arm at the line: the curtain lights where it would have crossed.
    const press = ramp(u, 0.41, 0.46) * (1 - ramp(u, 0.53, 0.6));
    hit.material.opacity = 0.9 * press * power;
    const out = ramp(u, 0.46, 0.58);
    ripple.scale.setScalar(1 + 5 * out);
    rippleMat.opacity = 0.8 * power * ramp(u, 0.43, 0.48) * (1 - out);
    curtainMat.opacity = (0.22 + 0.35 * press) * kit.fade * rise;
  };
}

/**
 * The test act's fixture beside the arm, and the main line running on behind the cell.
 */
function testLine(kit: Kit, root: THREE.Group): Extra {
  const { T, m } = kit;
  const r = reachOut(-0.45, -0.45);
  const nestTop = reachUp(-0.45, -0.45) - 0.09;
  const fix = kit.group(root, [r * Math.cos(TEST), 0, -r * Math.sin(TEST)], [0, TEST, 0]);
  kit.mesh(kit.box(0.46, nestTop - 0.05, 0.5, 0.03), m.dark, fix, [0, (nestTop - 0.05) / 2, 0]);
  kit.mesh(kit.box(0.34, 0.05, 0.34, 0.01), m.steel, fix, [0, nestTop - 0.025, 0]);
  kit.mesh(kit.box(0.47, 0.02, 0.51), m.strip, fix, [0, nestTop - 0.12, 0]);
  kit.part(fix, [0.5, 0.2, 0.4], [0, 0.5, 0], 4.5);
  // Two probes close on the part from either side; their tips light as they touch.
  const tipMat = kit.std({ color: "#111111", emissive: kit.accent, emissiveIntensity: 0 });
  const probes = [-1, 1].map((side) => {
    const rail = kit.group(fix, [0, nestTop + 0.09, side * 0.38]);
    kit.mesh(kit.box(0.12, 0.04, 0.2), m.alu, rail, [0, -0.1, 0]);
    const probe = kit.group(rail);
    kit.live(probe);
    kit.mesh(kit.box(0.1, 0.1, 0.12, 0.02), m.paint, probe, [0, 0, side * 0.04]);
    kit.mesh(kit.box(0.04, 0.04, 0.05), tipMat, probe, [0, 0, -side * 0.045]);
    return { probe, side };
  });
  // A light ring that scans the part, and the lamp that passes it.
  const scanMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone(),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const scan = kit.mesh(
    kit.keep(new T.TorusGeometry(0.17, 0.008, 6, kit.seg(40))).rotateX(Math.PI / 2),
    scanMat,
    fix,
    [0, nestTop, 0],
  );
  kit.live(scan);
  scan.userData.noGhost = true;
  const lampMat = kit.std({ color: "#111111", emissive: "#ffb347", emissiveIntensity: 0 });
  kit.mesh(kit.box(0.04, 0.5, 0.04), m.dark, fix, [-0.2, nestTop + 0.2, -0.22]);
  kit.mesh(new T.SphereGeometry(0.045, 12, 8), lampMat, fix, [-0.2, nestTop + 0.47, -0.22]);
  // The readout faces out, away from the arm.
  const readout = kit.group(fix, [0.235, nestTop - 0.3, 0]);
  kit.mesh(kit.box(0.01, 0.12, 0.3, 0.005), m.rubber, readout);
  const bar = kit.mesh(
    kit.box(0.004, 0.04, 0.26).translate(0, 0, 0.13),
    m.accent,
    readout,
    [0.008, 0, -0.13],
  );
  kit.live(bar);
  const amber = new T.Color("#ffb347");
  const pass = new T.Color();

  // The main line behind: a long conveyor and its own boxes, running on all the while.
  const Z = -2.75;
  const L = 9;
  const main = kit.group(root, [0, 0, Z]);
  kit.mesh(kit.box(L, 0.06, 0.62, 0.01), m.alu, main, [0, 0.5, 0]);
  for (const z of [-0.32, 0.32]) kit.mesh(kit.box(L, 0.1, 0.03, 0.01), m.dark, main, [0, 0.56, z]);
  for (let i = 0; i < 9; i++)
    for (const z of [-0.27, 0.27])
      kit.mesh(kit.box(0.05, 0.5, 0.05), m.dark, main, [-4 + i, 0.25, z]);
  // The main line was running before this cell was built, so it does not fly in.
  const N = kit.count(14, 8);
  const crateMat = kit.std({ color: "#6d7f96", roughness: 0.7 });
  const crates = new T.InstancedMesh(kit.box(0.3, 0.22, 0.3, 0.02), crateMat, N);
  crates.frustumCulled = false;
  kit.keep(crates);
  kit.solo(crates);
  crates.userData.noGhost = true;
  main.add(crates);
  const runOn = phase();
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();

  return (u, _c, p, time, power) => {
    // The test, while the arm holds the part in the nest.
    const close = ramp(u, 0.35, 0.39) * (1 - ramp(u, 0.51, 0.55));
    for (const { probe, side } of probes) probe.position.z = -side * 0.21 * close;
    tipMat.emissiveIntensity = 2.2 * power * close;
    const sweep = ramp(u, 0.39, 0.5);
    scan.position.y = nestTop + 0.2 * Math.sin(Math.PI * sweep);
    scanMat.opacity = 0.9 * power * ramp(u, 0.36, 0.41) * (1 - ramp(u, 0.47, 0.52));
    const ok = ramp(u, 0.48, 0.52) * (1 - ramp(u, 0.9, 0.99));
    pass.copy(amber).lerp(kit.accent, ok);
    lampMat.emissive.copy(pass);
    lampMat.emissiveIntensity = 2.2 * power * (0.4 + 0.6 * Math.max(ok, close));
    bar.scale.z = Math.max(1e-3, ramp(u, 0.39, 0.5) * (1 - ramp(u, 0.9, 0.99)));

    // The main line's crates: evenly spaced, fading in and out at the line's ends.
    const flow = runOn(time, 0.5 * kit.speed * ramp(p, 0.2, 0.32)) + p * 6;
    const gap = L / N;
    for (let i = 0; i < N; i++) {
      const x = -L / 2 + ((((i * gap + flow) % L) + L) % L);
      const end = Math.min(1, (x + L / 2) / 0.8, (L / 2 - x) / 0.8);
      sc.setScalar(Math.max(1e-4, end));
      crates.setMatrixAt(i, mm.compose(v.set(x, 0.64, 0), q, sc));
    }
    crates.instanceMatrix.needsUpdate = true;
  };
}
