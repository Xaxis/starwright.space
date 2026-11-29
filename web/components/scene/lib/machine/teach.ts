/**
 * A robot learning a task and teaching it on (act teach), in place of the single arm at its
 * conveyors. Two robot arms with hands stand at one bench, each with a tray of parts and a fixture.
 * The task is new to the first: set a part's peg into the fixture's socket. Before each try a
 * demonstration plays, a ghost of the part tracing the right move in light; the arm tries, misses
 * and leaves the part tipped beside the socket, tries again closer, and after a few demonstrations
 * seats it, the fixture's lamp turning from amber to the record's colour. Then the skill passes
 * along a link of light to the second arm, which wakes and does the task right from its first try.
 * The fleet is a factory floor of such benches, every pair at work.
 */
import type * as THREE from "three";
import { type Hand, makeHand } from "./hands.ts";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** Joint geometry, as in arm.ts but a size smaller: shoulder over the turret, then two links. */
const TURRET = 0.45;
const SH: [number, number] = [0.1, 0.92];
const L1 = 0.85;
const L2 = 0.75;
/** The bench top, the arms' bases, and how far each tray and fixture sits to either side. */
const TABLE = 0.72;
const BASE_X = 1.15;
const BASE_Z = -0.35;
const BENCH_Z = 0.55;
const SPREAD = 0.42;
/** The hand's size, and where a held part's base sits from the wrist: the palm hangs under the
 * wrist, and the part's top sits under the palm, a little toward the fingers. */
const HS = 0.55;
const HOLD_X = 0.052;
const HOLD_Y = 0.446;
/** The part: a block with a peg below it; the socket's top, the tray's top. */
const PB = [0.13, 0.22, 0.19] as const;
const PEG = 0.09;
const FIX_TOP = TABLE + 0.12;
const TRAY_TOP = TABLE + 0.04;
/** How far the hand rises above a seat between moves. */
const LIFT = 0.3;
/** How far off the first tries land, and how close counts as in the socket. */
const MISS = 0.1;
const TOL = 0.02;

/** The arm's cycle: [u, where (0 tray, 1 fixture), height (0 seated, 1 lifted), grip]. */
const PLAN: [number, number, number, number][] = [
  [0.0, 0, 1, 0],
  [0.28, 0, 1, 0],
  [0.36, 0, 0, 0],
  [0.4, 0, 0, 1],
  [0.48, 0, 1, 1],
  [0.6, 1, 1, 1],
  [0.7, 1, 0, 1],
  [0.76, 1, 0, 1],
  [0.8, 1, 0, 0],
  [0.9, 1, 1, 0],
  [1.0, 0, 1, 0],
];
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function teach(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const clock = phase();
  const solo = <O extends THREE.Object3D>(o: O) => {
    kit.solo(o);
    o.userData.noGhost = true;
    return o;
  };

  // The bench, shared by both arms.
  kit.mesh(kit.box(2 * BASE_X + 2.0, 0.05, 0.75, 0.01), m.paint, root, [0, TABLE - 0.025, BENCH_Z]);
  for (const x of [-BASE_X - 0.9, BASE_X + 0.9])
    for (const z of [BENCH_Z - 0.3, BENCH_Z + 0.3])
      kit.mesh(kit.box(0.05, TABLE - 0.05, 0.05), m.dark, root, [x, (TABLE - 0.05) / 2, z]);
  kit.mesh(kit.box(2 * BASE_X + 2.0, 0.02, 0.02), m.strip, root, [0, TABLE - 0.04, BENCH_Z + 0.38]);
  kit.shadow(2.6, 1.3, root, [0, 0.005, 0.1]);

  const blockGeo = kit.box(PB[0], PB[1], PB[2], 0.015);
  const pegGeo = kit.cyl(0.035, 0.035, PEG, 16);
  const partMat = (colour: string) =>
    kit.std({ color: colour, roughness: 0.5, metalness: 0.2, transparent: true, opacity: 0 });

  type Arm = ReturnType<typeof makeArm>;
  function makeArm(x: number, order: number, strip: THREE.Material) {
    const base = new T.Vector3(x, 0, BASE_Z);
    const ring = (
      parent: THREE.Object3D,
      r: number,
      at: [number, number, number],
      axis: "y" | "z",
    ) => {
      const g = kit.keep(new T.TorusGeometry(r, 0.018, 8, kit.seg(36)));
      if (axis === "y") g.rotateX(Math.PI / 2);
      kit.mesh(g, strip, parent, at);
    };
    const arm = kit.group(root, [x, 0, BASE_Z]);
    kit.mesh(kit.cyl(0.42, 0.46, 0.07, 36), m.dark, arm, [0, 0.035, 0]);
    kit.mesh(kit.cyl(0.28, 0.32, 0.38, 36), m.dark, arm, [0, 0.26, 0]);
    const turret = kit.group(arm, [0, TURRET, 0]);
    kit.live(turret);
    const tA = kit.group(turret);
    kit.mesh(kit.cyl(0.28, 0.28, 0.24, 36), m.trim, tA, [0, 0.12, 0]);
    kit.mesh(kit.box(0.4, 0.4, 0.5, 0.08), m.trim, tA, [0.07, 0.4, 0]);
    ring(tA, 0.29, [0, 0.02, 0], "y");
    kit.part(tA, [0, 0.8, 0], [0, 1.0, 0], order);
    const shoulder = kit.group(turret, [SH[0], SH[1] - TURRET, 0]);
    const sA = kit.group(shoulder);
    kit.mesh(kit.cyl(0.19, 0.19, 0.56, 28).rotateX(Math.PI / 2), m.dark, sA);
    ring(sA, 0.2, [0, 0, 0.29], "z");
    kit.mesh(kit.box(0.24, L1, 0.27, 0.08), m.trim, sA, [0, L1 / 2, 0]);
    kit.part(sA, [-0.4, 0.9, 0.3], [0, 0, 0.8], order + 0.5);
    const elbow = kit.group(shoulder, [0, L1, 0]);
    const eA = kit.group(elbow);
    kit.mesh(kit.cyl(0.16, 0.16, 0.4, 28).rotateX(Math.PI / 2), m.dark, eA);
    ring(eA, 0.17, [0, 0, 0.21], "z");
    kit.mesh(kit.box(L2, 0.19, 0.21, 0.07), m.trim, eA, [L2 / 2, 0, 0]);
    kit.part(eA, [0.3, 0.8, -0.3], [0, 0, -0.8], order + 1);
    // The wrist stays level, and carries a flange and a hand, its fingers pointing outward.
    const wrist = kit.group(elbow, [L2, 0, 0]);
    const wA = kit.group(wrist);
    kit.mesh(kit.cyl(0.1, 0.1, 0.26, 24).rotateX(Math.PI / 2), m.dark, wA);
    kit.mesh(kit.cyl(0.07, 0.08, 0.15, 20), m.steel, wA, [-0.066, -0.09, 0]);
    const hand: Hand = makeHand(kit, wA, [0, -(0.16 + 0.033), 0], 1, m.paint, m.dark, null);
    hand.rig.rotation.y = Math.PI / 2;
    hand.rig.scale.setScalar(HS);
    kit.part(wA, [0.4, 0.7, 0.4], [0.5, 0, 0], order + 1.5);

    // Its tray of parts, and the fixture with the socket and a lamp that tells a seat from a miss.
    const tray = new T.Vector3(x - SPREAD, TABLE, BENCH_Z);
    const fix = new T.Vector3(x + SPREAD, TABLE, BENCH_Z);
    const kitTray = kit.group(root, [tray.x, TABLE, tray.z]);
    kit.mesh(kit.box(0.3, 0.04, 0.3, 0.01), m.dark, kitTray, [0, 0.02, 0]);
    kit.mesh(kit.cyl(0.045, 0.045, 0.005, 16), m.rubber, kitTray, [0, 0.042, 0]);
    kit.part(kitTray, [-0.3, 0.4, 0.2], [0, 0.5, 0], order + 2);
    const fixture = kit.group(root, [fix.x, TABLE, fix.z]);
    kit.mesh(kit.box(0.42, 0.12, 0.34, 0.015), m.steel, fixture, [0, 0.06, 0]);
    kit.mesh(kit.cyl(0.042, 0.042, 0.004, 16), m.rubber, fixture, [0, 0.122, 0]);
    const lampMat = kit.std({ color: "#1a1a1a", emissive: "#ffae3a", emissiveIntensity: 0 });
    kit.mesh(kit.box(0.06, 0.03, 0.03, 0.008), lampMat, fixture, [0.14, 0.135, 0.12]);
    kit.part(fixture, [0.3, 0.4, 0.2], [0, -0.5, 0], order + 2.3);

    // Two parts take turns: one waits on the tray while the last is left on the fixture.
    const parts = [0, 1].map((i) => {
      const mat = partMat(i ? "#c98f4a" : "#b9874e");
      const g = kit.group(root);
      kit.live(g);
      const b = kit.mesh(blockGeo, mat, g, [0, PB[1] / 2, 0]);
      const peg = kit.mesh(pegGeo, mat, g, [0, -PEG / 2, 0]);
      b.userData.noGhost = true;
      peg.userData.noGhost = true;
      return { g, mat };
    });
    // The turret's angle over the tray and over the fixture, so a part set down keeps its turn.
    const yawTray = Math.atan2(-(tray.z - base.z), tray.x - base.x);
    const yawFix = Math.atan2(-(fix.z - base.z), fix.x - base.x);
    return {
      base,
      turret,
      shoulder,
      elbow,
      wrist,
      hand,
      tray,
      fix,
      parts,
      lampMat,
      yawTray,
      yawFix,
    };
  }

  // The first arm's rings are lit from the start; the second's wait for what it is taught.
  const stripB = kit.std({ color: "#111111", emissive: kit.accent, emissiveIntensity: 0 });
  const armA = makeArm(-BASE_X, 1, m.strip);
  const armB = makeArm(BASE_X, 4, stripB);

  // The demonstration: a ghost of the part tracing the right move, and the trace it leaves.
  const ghostMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.35),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const ghost = solo(kit.group(root));
  solo(kit.mesh(blockGeo, ghostMat, ghost, [0, PB[1] / 2, 0]));
  solo(kit.mesh(pegGeo, ghostMat, ghost, [0, -PEG / 2, 0]));
  const seat = (v: THREE.Vector3, top: number) => new T.Vector3(v.x, top, v.z);
  const lane = new T.CatmullRomCurve3([
    seat(armA.tray, TRAY_TOP),
    seat(armA.tray, TRAY_TOP + LIFT * 0.6),
    seat(armA.tray, TRAY_TOP + LIFT),
    new T.Vector3(-BASE_X, FIX_TOP + LIFT + 0.08, BENCH_Z - 0.04),
    seat(armA.fix, FIX_TOP + LIFT),
    seat(armA.fix, FIX_TOP + LIFT * 0.6),
    seat(armA.fix, FIX_TOP),
  ]);
  const TUBE = 64;
  const traceGeo = kit.keep(new T.TubeGeometry(lane, TUBE, 0.007, 6, false));
  traceGeo.setDrawRange(0, 0);
  const traceMat = kit.keep(
    new T.MeshBasicMaterial({
      color: ghostMat.color,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  solo(kit.mesh(traceGeo, traceMat, root));

  // The link between the two arms, and the pulses that carry the skill along it.
  const link = new T.CatmullRomCurve3([
    new T.Vector3(-BASE_X, TURRET + 0.62, BASE_Z),
    new T.Vector3(-0.45, TURRET + 1.25, BASE_Z - 0.15),
    new T.Vector3(0.45, TURRET + 1.25, BASE_Z - 0.15),
    new T.Vector3(BASE_X, TURRET + 0.62, BASE_Z),
  ]);
  const linkMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  solo(kit.mesh(kit.keep(new T.TubeGeometry(link, kit.seg(48), 0.01, 6, false)), linkMat, root));
  const pulses = [0, 1, 2, 3, 4, 5].map(() =>
    solo(kit.glow(kit.accent.clone().lerp(new T.Color("#ffffff"), 0.4), 0.2, root, [0, 0, 0], 0)),
  );

  // Inverse kinematics: the turret, shoulder and elbow that put a held part's centre at target.
  const J = { th: 0, j2: 0, j3: 0 };
  const solve = (arm: Arm, target: THREE.Vector3, out: typeof J) => {
    const dx = target.x - arm.base.x;
    const dz = target.z - arm.base.z;
    out.th = Math.atan2(-dz, dx);
    const r = Math.hypot(dx, dz) - HOLD_X - SH[0];
    const h = target.y + HOLD_Y - SH[1];
    const d = Math.min(L1 + L2 - 1e-3, Math.max(Math.abs(L1 - L2) + 1e-3, Math.hypot(r, h)));
    const phi = Math.atan2(h, r);
    const beta = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
    const t1 = phi + beta;
    out.j2 = t1 - Math.PI / 2;
    const ex = L1 * Math.cos(t1);
    const ey = L1 * Math.sin(t1);
    const s = d / Math.max(1e-6, Math.hypot(r, h));
    out.j3 = Math.atan2(h * s - ey, r * s - ex) - out.j2;
  };
  const pose = (arm: Arm, j: typeof J, wake: number, grip: number) => {
    // Asleep, an arm stands folded, its hand hanging in front of it over the bench's edge.
    arm.turret.rotation.y = mix(-Math.PI / 2, j.th, wake);
    arm.shoulder.rotation.z = mix(-0.2, j.j2, wake);
    arm.elbow.rotation.z = mix(-1.2, j.j3, wake);
    arm.wrist.rotation.z = -(arm.shoulder.rotation.z + arm.elbow.rotation.z);
    arm.hand.curl(grip * wake);
  };

  // Where the plan puts a held part at u: over the tray or the fixture, seated or lifted.
  const target = new T.Vector3();
  const at = new T.Vector3();
  const yAxis = new T.Vector3(0, 1, 0);
  const zAxis = new T.Vector3(0, 0, 1);
  const tilt = new T.Quaternion();
  const plan = (arm: Arm, u: number, miss: number, home: number, out: THREE.Vector3) => {
    let i = 1;
    while (i < PLAN.length - 1 && u > ((PLAN[i] as number[])[0] as number)) i++;
    const a = PLAN[i - 1] as number[];
    const b = PLAN[i] as number[];
    const k = ramp(u, a[0] as number, b[0] as number);
    const where = mix(a[1] as number, b[1] as number, k);
    const lift = mix(a[2] as number, b[2] as number, k);
    const fx = arm.fix.x + miss;
    const low = mix(TRAY_TOP, mix(FIX_TOP + PEG, FIX_TOP, home), where);
    out.set(mix(arm.tray.x, fx, where), low + LIFT * lift, BENCH_Z);
    return mix(a[3] as number, b[3] as number, k);
  };

  /** Runs one arm's cycle and its parts. Its tries miss the socket by off, to alternate sides. */
  const work = (arm: Arm, c: number, wake: number, line: number, off: number) => {
    const err = (k: number) => (k % 2 ? 1 : -1) * off;
    const u = mod(c, 1);
    const k0 = Math.floor(c);
    const miss = err(k0);
    const home = 1 - ramp(Math.abs(miss), TOL, TOL * 2);
    const grip = plan(arm, u, miss, home, target);
    solve(arm, target, J);
    pose(arm, J, wake, grip);
    // Each part's own place in its cycle: waiting on the tray, held, then left on the fixture.
    let shown = 0;
    for (const [j, part] of arm.parts.entries()) {
      const k = j + 2 * Math.floor((c + 0.25 - j) / 2);
      const s = c - k;
      const pm = err(k);
      const ph = 1 - ramp(Math.abs(pm), TOL, TOL * 2);
      let alpha = 0;
      part.g.rotation.set(0, arm.yawTray, 0);
      if (s >= -0.25 && s < 0.36) {
        part.g.position.set(arm.tray.x, TRAY_TOP, BENCH_Z);
        alpha = ramp(s, -0.25, -0.1);
      } else if (s >= 0.36 && s < 0.78) {
        // Held: where the hand has it, turned with the turret.
        plan(arm, s, pm, ph, at);
        part.g.position.copy(at);
        part.g.rotation.y = arm.turret.rotation.y;
        alpha = 1;
      } else if (s >= 0.78 && s < 1.25) {
        // Left on the fixture: seated, or tipped over beside the socket where it missed.
        const tip = (1 - ph) * ramp(s, 0.78, 0.86);
        part.g.position.set(
          arm.fix.x + pm + Math.sign(pm) * 0.05 * tip,
          mix(FIX_TOP + PEG, FIX_TOP, ph),
          BENCH_Z,
        );
        // It tips toward the side it missed on, about the bench's depth axis. It keeps the turn
        // the turret gave it over the spot it missed, so letting go does not swing it round.
        const yawSet = Math.atan2(-(arm.fix.z - arm.base.z), arm.fix.x + pm - arm.base.x);
        part.g.quaternion
          .setFromAxisAngle(yAxis, yawSet)
          .premultiply(tilt.setFromAxisAngle(zAxis, -Math.sign(pm || 1) * 0.45 * tip));
        alpha = 1 - ramp(s, 1.0, 1.22);
        const v = ramp(s, 0.8, 0.84) * (1 - ramp(s, 1.0, 1.1)) * (ph * 2 - 1);
        if (Math.abs(v) > Math.abs(shown)) shown = v;
      }
      part.mat.opacity = alpha * line;
      part.g.visible = part.mat.opacity > 0.002;
    }
    return shown;
  };

  const amber = new T.Color("#ffae3a");
  const lampCol = new T.Color();
  const lamp = (arm: Arm, v: number, power: number) => {
    // v runs from -1 (a part left in a miss) through 0 (nothing on it) to 1 (a part seated).
    lampCol.copy(amber).lerp(kit.accent, v > 0 ? 1 : 0);
    arm.lampMat.emissive.copy(lampCol);
    arm.lampMat.emissiveIntensity = 2.2 * Math.abs(v) * power;
  };

  return {
    root,
    size: 2.4,
    centre: [0, 0.95, 0.1],
    setting: "floor",
    look: [0.55, 0.34],
    layout: { kind: "grid", spacing: [2 * BASE_X + 2.6, 2.8], count: 300, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      const wakeA = ramp(p, 0.16, 0.3);
      const lineA = ramp(p, 0.3, 0.36);
      const c = (p - 0.3) * 3 + clock(time, 0.25 * kit.speed * lineA);
      // It learns over its first tries: each misses by less, until the part seats.
      const learnt = ramp(p, 0.32, 0.54);
      const lampA = work(armA, c, wakeA, lineA, MISS * (1 - learnt) ** 1.5);
      lamp(armA, lampA, power);

      // A demonstration before each try while it is still learning.
      const demo = lineA * (1 - ramp(p, 0.52, 0.6));
      const u = mod(c, 1);
      const g = ramp(u, 0.06, 0.25);
      const fade = ramp(u, 0.0, 0.1) * (1 - ramp(u, 0.24, 0.34));
      lane.getPointAt(g, ghost.position);
      ghost.rotation.y = mix(armA.yawTray, armA.yawFix, g);
      ghostMat.opacity = 0.55 * demo * fade * kit.fade;
      ghost.visible = ghostMat.opacity > 0.002;
      traceGeo.setDrawRange(0, Math.round(g * TUBE) * 6 * 6);
      traceMat.opacity = 0.7 * demo * ramp(u, 0.0, 0.12) * (1 - ramp(u, 0.34, 0.5)) * kit.fade;

      // Then it teaches: pulses run along the link, and the second arm lights, wakes and works.
      const teachT = ramp(p, 0.56, 0.72);
      linkMat.opacity = 0.35 * ramp(p, 0.54, 0.58) * (1 - ramp(p, 0.76, 0.84)) * kit.fade;
      for (const [i, s] of pulses.entries()) {
        const t = teachT * 1.6 - i * 0.12;
        const on = t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0;
        link.getPointAt(Math.min(1, Math.max(0, t)), s.position);
        s.material.opacity = 0.9 * on * kit.fade;
      }
      stripB.emissiveIntensity = 1.3 * power * ramp(p, 0.66, 0.74);
      const wakeB = ramp(p, 0.66, 0.76);
      const lineB = ramp(p, 0.74, 0.8);
      const lampB = work(armB, c + 0.5, wakeB, lineB, 0);
      lamp(armB, lampB * lineB, power);
    },
  };
}
