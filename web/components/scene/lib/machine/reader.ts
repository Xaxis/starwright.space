/**
 * A handheld diagnostic reader in place of the chip (act reader): a two-tone case with a screen,
 * three buttons and a slot, and a sample cartridge beside it. A dropper lets a drop fall into the
 * cartridge's well; the cartridge slides into the slot; the sample wicks along its channel and the
 * control and test lines come up in its window while the screen draws the reading as a curve, then
 * gives its answer: a ring that closes round a tick, and the lines of a short report. The fleet is
 * the reader on every bench.
 */
import type * as THREE from "three";
import { type Kit, type Model, ramp } from "./kit.ts";

/** The cartridge's place, its centre along the reader's length: on the bench, then in the slot. */
const OUT = 1.68;
const IN = 1.12;

export default function reader(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const basic = (c: THREE.ColorRepresentation) =>
    kit.keep(new T.MeshBasicMaterial({ color: new T.Color(c) }));

  // The mat it sits on.
  kit.mesh(kit.box(2.2, 0.03, 3.4, 0.015), m.rubber, root, [0, 0.015, 0.5]);
  kit.shadow(0.7, 1.0, root, [0, 0.032, 0]);

  // The case: a white lower shell, an upper shell in the record's colour, the screen's bezel.
  const body = kit.group(root, [0, 0.03, 0]);
  kit.mesh(kit.box(1.0, 0.13, 1.7, 0.06), m.paint, body, [0, 0.065, 0]);
  const top = kit.group(body, [0, 0.13, 0]);
  kit.mesh(kit.box(1.0, 0.1, 1.7, 0.06), m.trim, top, [0, 0.05, 0]);
  kit.mesh(kit.box(0.84, 0.012, 0.92, 0.01), m.dark, top, [0, 0.1, -0.24]);
  for (let k = 0; k < 3; k++)
    kit.mesh(kit.cyl(0.055, 0.055, 0.03, 20), m.rubber, top, [-0.22 + k * 0.22, 0.105, 0.43]);
  kit.mesh(new T.SphereGeometry(0.02, 10, 8), m.accent, top, [0.36, 0.1, 0.43]);
  kit.part(top, [0, 0.55, 0], [0.2, 0, 0], 1);
  // The slot's mouth, lit while it reads.
  const mouthMat = kit.std({
    color: "#111111",
    emissive: kit.accent,
    emissiveIntensity: 0,
    roughness: 0.4,
  });
  const mouth = kit.mesh(kit.box(0.5, 0.012, 0.02), mouthMat, body, [0, 0.1, 0.851]);
  kit.mesh(kit.box(0.52, 0.07, 0.01), m.rubber, body, [0, 0.09, 0.852]);
  kit.live(mouth);
  kit.part(body, [0, -0.2, 0], [0, 0, 0], 0);

  // The screen: drawn with meshes on the case's top, so each element can come in on its own.
  const scr = kit.group(top, [0, 0.107, -0.24], [-Math.PI / 2, 0, 0]);
  const bgMat = kit.std({
    color: "#020407",
    emissive: kit.accent,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  kit.mesh(new T.PlaneGeometry(0.78, 0.86), bgMat, scr);
  const hi = basic(kit.accent);
  const lo = basic(kit.accent.clone().multiplyScalar(0.3));
  const white = basic("#ffffff");
  const z = 0.002;
  // Progress along the top.
  kit.mesh(kit.box(0.62, 0.028, 0.001), lo, scr, [0, 0.36, z]);
  const fill = kit.mesh(kit.box(0.62, 0.028, 0.001).translate(0.31, 0, 0), hi, scr, [
    -0.31,
    0.36,
    z * 2,
  ]);
  // Axes and the curve of the reading, a ribbon revealed point by point.
  kit.mesh(kit.box(0.6, 0.006, 0.001), lo, scr, [0, -0.04, z]);
  kit.mesh(kit.box(0.006, 0.34, 0.001), lo, scr, [-0.3, 0.13, z]);
  const K = 48;
  const pos = new Float32Array((K + 1) * 2 * 3);
  const idx: number[] = [];
  const curve = (t: number) =>
    -0.03 + 0.26 / (1 + Math.exp(-(t - 0.45) * 11)) + 0.008 * Math.sin(t * 37);
  for (let i = 0; i <= K; i++) {
    const t = i / K;
    const x = -0.3 + 0.6 * t;
    const y = curve(t);
    const dy = (curve(t + 0.01) - curve(t - 0.01)) / 0.02;
    const nl = Math.hypot(1, dy * (1 / 0.6));
    const nx = (-dy / 0.6 / nl) * 0.009;
    const ny = (1 / nl) * 0.009;
    pos.set([x + nx, y + ny, z * 3, x - nx, y - ny, z * 3], i * 6);
    if (i < K) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const ribbon = kit.keep(new T.BufferGeometry());
  ribbon.setAttribute("position", new T.BufferAttribute(pos, 3));
  ribbon.setIndex(idx);
  const trace = kit.mesh(ribbon, hi, scr);
  trace.userData.noGhost = true;
  const tip = kit.mesh(new T.CircleGeometry(0.018, 16), white, scr, [0, 0, z * 4]);
  // The answer: a ring that closes, a tick inside it and three lines of report beside it.
  const SEG = 48;
  const ringGeo = kit.keep(new T.RingGeometry(0.085, 0.11, SEG, 1, Math.PI / 2, Math.PI * 2));
  const ring = kit.mesh(ringGeo, hi, scr, [-0.18, -0.22, z]);
  const tick = kit.group(scr, [-0.18, -0.22, z * 2]);
  kit.mesh(kit.box(0.05, 0.016, 0.001), white, tick, [-0.02, -0.012, 0], [0, 0, -0.8]);
  kit.mesh(kit.box(0.09, 0.016, 0.001), white, tick, [0.022, 0.008, 0], [0, 0, 0.9]);
  const lines: THREE.Mesh[] = [];
  for (let k = 0; k < 3; k++)
    lines.push(
      kit.mesh(
        kit.box(0.26 - k * 0.05, 0.022, 0.001).translate((0.26 - k * 0.05) / 2, 0, 0),
        k ? lo : hi,
        scr,
        [0, -0.17 - k * 0.055, z],
      ),
    );
  for (const o of [fill, trace, tip, ring, tick, ...lines]) kit.live(o);

  // The cartridge: a card with a sample well, a channel and a window with its two lines.
  // An outer group flies in with the assembly; the inner one slides into the slot.
  const cardRig = kit.group(root, [0, 0.03, OUT]);
  const card = kit.group(cardRig);
  kit.live(card);
  const cardMat = kit.std({ color: "#e9eef0", roughness: 0.35 });
  kit.mesh(kit.box(0.42, 0.05, 0.9, 0.02), cardMat, card, [0, 0.025, 0]);
  kit.mesh(kit.box(0.3, 0.004, 0.08), m.gold, card, [0, 0.051, -0.38]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.075, 0.014, 8, kit.seg(32))).rotateX(Math.PI / 2),
    m.paint,
    card,
    [0, 0.055, 0.28],
  );
  kit.mesh(kit.cyl(0.066, 0.066, 0.004, 24), m.dark, card, [0, 0.051, 0.28]);
  const sampleMat = kit.std({
    color: "#7a1020",
    roughness: 0.15,
    emissive: "#3a0008",
    emissiveIntensity: 0.4,
  });
  const sample = kit.mesh(kit.cyl(0.064, 0.064, 0.006, 24), sampleMat, card, [0, 0.053, 0.28]);
  kit.mesh(kit.box(0.04, 0.003, 0.24), m.dark, card, [0, 0.0515, 0.12]);
  const wick = kit.mesh(
    kit.box(0.03, 0.004, 0.24).translate(0, 0, -0.12),
    sampleMat,
    card,
    [0, 0.053, 0.24],
  );
  kit.mesh(kit.box(0.2, 0.004, 0.14, 0.01), m.paint, card, [0, 0.0515, -0.06]);
  const bandMat = [0, 1].map(() =>
    kit.std({ color: "#ffffff", emissive: kit.accent, emissiveIntensity: 0, roughness: 0.4 }),
  );
  [0, 1].map((k) =>
    kit.mesh(kit.box(0.15, 0.004, 0.018), bandMat[k] as THREE.Material, card, [
      0,
      0.054,
      -0.1 + k * 0.07,
    ]),
  );
  for (const o of [sample, wick]) kit.live(o);
  kit.part(cardRig, [0.5, 0.35, 0.3], [0, 0.8, 0], 2);

  // The dropper that gives the sample, and the drop itself.
  const dropRig = kit.group(root, [0, 0.62, OUT + 0.28]);
  const dropper = kit.group(dropRig);
  kit.live(dropper);
  kit.mesh(kit.cyl(0.07, 0.07, 0.26, 20), m.glass, dropper, [0, 0.2, 0]).userData.noGhost = true;
  kit.mesh(kit.cyl(0.058, 0.058, 0.2, 20), sampleMat, dropper, [0, 0.18, 0]);
  kit.mesh(kit.cyl(0.07, 0.02, 0.1, 20), m.paint, dropper, [0, 0.02, 0]);
  kit.mesh(kit.cyl(0.075, 0.075, 0.08, 20), m.rubber, dropper, [0, 0.36, 0]);
  kit.part(dropRig, [0.3, 0.6, 0.2], [0, 0, 0.4], 3);
  const drop = kit.mesh(new T.SphereGeometry(0.03, 14, 10), sampleMat, root, [0, 0.6, OUT + 0.28]);
  kit.solo(drop);
  drop.userData.noGhost = true;

  return {
    root,
    size: 1.6,
    centre: [0, 0.2, 0.45],
    setting: "floor",
    look: [0.6, 0.72],
    lookFar: 0.42,
    layout: { kind: "grid", spacing: [2.5, 3.6], count: 600, jitter: 0.12, yaw: 0.25 },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.35 + 0.65 * run);
      // The sample: a drop swells at the tip, falls, and spreads in the well; the dropper leaves.
      const swell = ramp(p, 0.2, 0.245);
      const fall = ramp(p, 0.245, 0.27);
      const land = ramp(p, 0.262, 0.29);
      drop.position.y = 0.6 - fall * (0.6 - 0.1);
      drop.scale.setScalar(Math.max(1e-4, swell * (1 - land)));
      drop.scale.y *= 1 + 0.25 * fall;
      sample.scale.set(Math.max(1e-3, land), 1, Math.max(1e-3, land));
      const away = ramp(p, 0.28, 0.4);
      dropper.position.set(0.5 * away, 1.8 * away, 0);

      // In it goes, and the reader wakes.
      const insert = ramp(p, 0.3, 0.36);
      card.position.z = (IN - OUT) * insert;
      const wake = ramp(p, 0.2, 0.26);
      bgMat.emissiveIntensity = 0.05 * wake * power;
      const read = ramp(p, 0.36, 0.47);
      const flash = ramp(p, 0.34, 0.36) * (1 - ramp(p, 0.4, 0.48));
      mouth.scale.x = Math.max(1e-3, wake);
      mouthMat.emissiveIntensity = 1.3 * power * wake * (1 + 2 * flash);

      // The sample runs to the window; the control line comes up first, then the test line.
      const wet = ramp(p, 0.34, 0.42);
      wick.scale.z = Math.max(1e-3, wet);
      (bandMat[0] as THREE.MeshStandardMaterial).emissiveIntensity =
        1.6 * power * ramp(p, 0.38, 0.42);
      (bandMat[1] as THREE.MeshStandardMaterial).emissiveIntensity =
        1.6 * power * ramp(p, 0.41, 0.47);

      // The screen: progress, the curve drawn point by point, then the answer.
      fill.scale.x = Math.max(1e-3, ramp(p, 0.33, 0.47));
      const k = Math.round(read * K);
      ribbon.setDrawRange(0, k * 6);
      const t = read;
      tip.position.set(-0.3 + 0.6 * t, curve(t), 0.008);
      const blink = 0.75 + 0.25 * Math.sin(time * 5);
      tip.scale.setScalar(Math.max(1e-3, ramp(p, 0.36, 0.37) * (1 - ramp(p, 0.47, 0.5)) * blink));
      const close = ramp(p, 0.46, 0.52);
      const n = Math.round(close * SEG);
      ringGeo.setDrawRange(0, n * 6);
      tick.scale.setScalar(Math.max(1e-3, ramp(p, 0.5, 0.54)));
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i] as (typeof lines)[number];
        l.scale.x = Math.max(1e-3, ramp(p, 0.52 + i * 0.02, 0.56 + i * 0.02));
      }
      hi.color.copy(kit.accent).multiplyScalar(1.25 * power);
      lo.color.copy(kit.accent).multiplyScalar(0.3 * power);
      white.color.setScalar(1.1 * power);
    },
  };
}
