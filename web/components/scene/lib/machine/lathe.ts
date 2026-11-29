/**
 * A rough cast lathe in place of the motor (act lathe), for a machine that measures its own errors
 * and cuts truer than it is built. The bed and headstock are grey cast iron, the shaft between the
 * centres dark forged stock. The chuck spins up; a laser at the tailstock end shines along the bed
 * to a reflector on the carriage, and as the carriage makes a measuring pass the monitor behind
 * traces the bed's error, a wandering line. The tool then comes in and the carriage makes its cut:
 * behind the tool the shaft turns bright and polished, and the monitor draws the corrected line, flat.
 * The fleet is a workshop of lathes.
 */
import { type Kit, type Model, phase, ramp } from "./kit.ts";

/** The spindle's height, and the shaft's ends along x. */
const AX = 1.2;
const LEFT = -1.05;
const RIGHT = 1.2;
/** The carriage's tool, at either end of its travel. */
const START = 1.0;
const END = -0.92;

/** A flat ribbon along a function, revealed segment by segment with its draw range. */
function ribbon(kit: Kit, f: (t: number) => number, w: number, h: number, segs: number) {
  const pos = new Float32Array((segs + 1) * 6);
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = -w / 2 + w * t;
    const y = h * f(t);
    const dy = (h * (f(t + 0.005) - f(t - 0.005))) / (0.01 * w);
    const n = Math.hypot(1, dy);
    const ox = (-dy / n) * 0.008;
    const oy = (1 / n) * 0.008;
    pos.set([x + ox, y + oy, 0, x - ox, y - oy, 0], i * 6);
    if (i < segs) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = kit.keep(new kit.T.BufferGeometry());
  g.setAttribute("position", new kit.T.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export default function lathe(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();

  // Cast iron: mottled grey, rough to the light.
  const castTex = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#4a4d52";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 50 + Math.floor(kit.rand() * 40);
      g.fillStyle = `rgba(${v},${v + 2},${v + 6},0.5)`;
      g.fillRect(kit.rand() * 256, kit.rand() * 256, 1 + kit.rand() * 3, 1 + kit.rand() * 3);
    }
  });
  castTex.wrapS = T.RepeatWrapping;
  castTex.wrapT = T.RepeatWrapping;
  const cast = kit.std({ map: castTex, roughness: 0.92, metalness: 0.35 });
  const forgedTex = kit.canvas(256, 64, (g) => {
    g.fillStyle = "#2a2622";
    g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 900; i++) {
      const v = 30 + Math.floor(kit.rand() * 50);
      g.fillStyle = `rgba(${v + 14},${v + 6},${v},0.6)`;
      g.fillRect(kit.rand() * 256, kit.rand() * 64, 2 + kit.rand() * 6, 1 + kit.rand() * 2);
    }
  });
  const forged = kit.std({ map: forgedTex, roughness: 0.85, metalness: 0.6 });
  const polished = kit.std({ color: "#e4e8ec", roughness: 0.06, metalness: 1 });

  // Bed, feet and ways.
  for (const x of [-1.3, 1.25]) kit.mesh(kit.box(0.6, 0.6, 0.8, 0.03), cast, root, [x, 0.3, 0]);
  kit.mesh(kit.box(3.6, 0.3, 0.72, 0.03), cast, root, [0, 0.75, 0]);
  for (const z of [-0.22, 0.22])
    kit.mesh(kit.box(3.5, 0.05, 0.09, 0.01), m.steel, root, [0, 0.925, z]);
  kit.mesh(kit.box(3.6, 0.03, 0.02), m.strip, root, [0, 0.62, 0.37]);
  kit.shadow(2.1, 0.9, root);

  // The headstock and its chuck, which turns the shaft.
  const headstock = kit.group(root, [-1.5, 0.95, 0]);
  kit.mesh(kit.box(0.62, 0.58, 0.66, 0.05), cast, headstock, [0, 0.29, 0]);
  kit.mesh(
    kit.box(0.02, 0.18, 0.28, 0.01),
    m.dark,
    headstock,
    [0.1, 0.36, 0.335],
    [0, Math.PI / 2, 0],
  );
  kit.mesh(new T.SphereGeometry(0.025, 10, 8), m.accent, headstock, [-0.15, 0.45, 0.335]);
  kit.part(headstock, [-0.5, 0.4, 0], [0, 0, 0], 0.5);
  const spindle = kit.group(root, [0, AX, 0]);
  kit.spinner(spindle, "x");
  kit.live(spindle);
  kit.mesh(kit.cyl(0.24, 0.24, 0.14, 32), m.steel, spindle, [-1.12, 0, 0], [0, 0, Math.PI / 2]);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    kit.mesh(
      kit.box(0.1, 0.1, 0.06),
      m.dark,
      spindle,
      [-1.02, Math.cos(a) * 0.14, Math.sin(a) * 0.14],
      [a, 0, 0],
    );
  }
  // The shaft: a forged length and a polished one, meeting at the tool.
  const unit = kit.cyl(0.11, 0.11, 1, 32);
  unit.rotateZ(-Math.PI / 2).translate(0.5, 0, 0);
  const rough = kit.mesh(unit, forged, spindle, [LEFT, 0, 0]);
  const bright = kit.mesh(unit, polished, spindle, [RIGHT, 0, 0], [0, Math.PI, 0]);
  rough.scale.x = RIGHT - LEFT;
  bright.scale.x = 1e-3;
  kit.part(spindle, [0, 0.55, 0.3], [0, 0, 0], 1.5);

  // The tailstock and its centre.
  const tail = kit.group(root, [1.55, 0.95, 0]);
  kit.mesh(kit.box(0.38, 0.4, 0.44, 0.04), cast, tail, [0, 0.2, 0]);
  kit.mesh(kit.cyl(0.07, 0.07, 0.3, 20), m.steel, tail, [-0.21, AX - 0.95, 0], [0, 0, Math.PI / 2]);
  kit.part(tail, [0.5, 0.3, 0], [0, 0, 0], 2);

  // The carriage, the cross-slide that brings the tool in, the reflector the laser reads.
  const carriage = kit.group(root, [START, 0.95, 0]);
  kit.live(carriage);
  kit.mesh(kit.box(0.46, 0.1, 0.8, 0.02), cast, carriage, [0, 0.05, 0]);
  // The slide sits just under the shaft; engaged, the tool's tip touches the shaft's surface.
  const slide = kit.group(carriage, [0, 0.06, 0.12]);
  kit.live(slide);
  kit.mesh(kit.box(0.3, 0.08, 0.42, 0.02), m.dark, slide, [0, 0.04, 0.24]);
  kit.mesh(kit.box(0.14, 0.12, 0.14, 0.02), m.steel, slide, [0, 0.14, 0.3]);
  kit.mesh(kit.box(0.04, 0.03, 0.16), m.dark, slide, [0, AX - 1.01, 0.19]);
  kit.mesh(kit.box(0.08, 0.1, 0.04), m.steel, carriage, [0.18, 0.15, 0.42]);
  const reflector = kit.mesh(
    new T.SphereGeometry(0.03, 12, 8),
    m.lamp,
    carriage,
    [0.22, 0.15, 0.45],
  );
  reflector.userData.noGhost = true;
  kit.part(carriage, [0, 0.45, 0.5], [0, 0, 0], 2.5);
  const spark = kit.glow(new T.Color("#fff1d6"), 0.28, carriage, [0, AX - 0.95, 0.11], 0);
  kit.solo(spark);
  spark.userData.noGhost = true;

  // The laser at the far end, and its beam along the bed.
  const laser = kit.group(root, [2.05, 0, 0.45]);
  kit.mesh(kit.box(0.08, 1.05, 0.08), m.alu, laser, [0, 0.52, 0]);
  kit.mesh(kit.box(0.3, 0.14, 0.14, 0.03), m.paint, laser, [0, 1.1, 0]);
  kit.mesh(kit.cyl(0.035, 0.035, 0.04, 16), m.accent, laser, [-0.16, 1.1, 0], [0, 0, Math.PI / 2]);
  kit.part(laser, [0.5, 0, 0.3], [0, 0, 0], 3);
  const beamMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone(),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const beamGeo = kit.cyl(0.006, 0.006, 1, 8, true);
  beamGeo.rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
  const beam = kit.mesh(beamGeo, beamMat, root, [2.05 - 0.18, 1.1, 0.45]);
  kit.solo(beam);
  beam.userData.noGhost = true;

  // The monitor behind the lathe: the bed's error, then the corrected line.
  const monitor = kit.group(root, [0.2, 0, -0.75]);
  kit.mesh(kit.box(0.08, 1.6, 0.08), m.alu, monitor, [0, 0.8, 0]);
  const screen = kit.group(monitor, [0, 1.95, 0.05], [-0.08, 0, 0]);
  kit.mesh(kit.box(1.4, 0.72, 0.06, 0.03), m.dark, screen);
  const bgMat = kit.std({
    color: "#020406",
    emissive: kit.accent,
    emissiveIntensity: 0,
    roughness: 0.3,
  });
  kit.mesh(new T.PlaneGeometry(1.28, 0.6), bgMat, screen, [0, 0, 0.031]);
  const dim = kit.keep(new T.MeshBasicMaterial({ color: kit.accent.clone().multiplyScalar(0.25) }));
  const hot = kit.keep(new T.MeshBasicMaterial({ color: kit.accent.clone() }));
  const white = kit.keep(new T.MeshBasicMaterial({ color: "#ffffff" }));
  kit.mesh(kit.box(1.16, 0.006, 0.001), dim, screen, [0, 0, 0.033]);
  for (let k = -2; k <= 2; k++)
    if (k) kit.mesh(kit.box(1.16, 0.003, 0.001), dim, screen, [0, k * 0.11, 0.033]);
  const SEGS = 60;
  const err = (t: number) =>
    0.55 * Math.sin(t * 7.3 + 0.4) * (0.6 + 0.4 * t) + 0.3 * Math.sin(t * 19 + 1.1);
  const fix = (t: number) => 0.06 * Math.sin(t * 23 + 0.7);
  const errGeo = ribbon(kit, err, 1.12, 0.22, SEGS);
  const fixGeo = ribbon(kit, fix, 1.12, 0.22, SEGS);
  const errLine = kit.mesh(errGeo, hot, screen, [0, 0, 0.034]);
  const fixLine = kit.mesh(fixGeo, white, screen, [0, 0, 0.035]);
  const pen = kit.mesh(new T.CircleGeometry(0.016, 12), white, screen, [0, 0, 0.036]);
  for (const o of [errLine, fixLine, pen]) {
    kit.live(o);
    o.userData.noGhost = true;
  }
  errGeo.setDrawRange(0, 0);
  fixGeo.setDrawRange(0, 0);
  kit.part(monitor, [0, 0.7, -0.4], [0, 0, 0], 4);

  const turn = phase();

  return {
    root,
    size: 2.6,
    centre: [0.2, 1.05, 0],
    setting: "floor",
    look: [1.1, 0.3],
    layout: { kind: "grid", spacing: [5.6, 4.2], count: 560, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      spindle.rotation.x = turn(time, 9 * kit.speed * ramp(p, 0.18, 0.28)) + p * 60;

      // The measuring pass, out and back, then the cut.
      const measure = ramp(p, 0.28, 0.45);
      const back = ramp(p, 0.45, 0.52);
      const cut = ramp(p, 0.53, 0.92);
      const x = START + (END - START) * (measure - back + cut);
      carriage.position.x = x;
      const engage = ramp(p, 0.51, 0.54);
      slide.position.z = 0.12 * (1 - engage);
      const cutting = engage * (1 - ramp(p, 0.91, 0.94));

      // Behind the tool the shaft is polished; ahead of it, still as forged.
      const toolX = START + (END - START) * cut;
      const done = cut > 0 ? Math.max(1e-3, RIGHT - toolX) : 1e-3;
      bright.scale.x = done;
      rough.scale.x = Math.max(1e-3, RIGHT - LEFT - done);
      const flick = 0.75 + 0.25 * Math.sin(time * 37) * Math.sin(time * 23 + 0.5);
      spark.material.opacity = 0.85 * power * cutting * flick;

      // The laser reads the carriage's place; its beam runs from the laser to the reflector.
      const on = ramp(p, 0.26, 0.3) * (1 - ramp(p, 0.92, 0.97));
      beamMat.opacity = 0.75 * power * on;
      beam.scale.x = Math.max(1e-3, 2.05 - 0.18 - (x + 0.22));
      beam.position.y = 1.1;

      // The monitor: the error drawn point by point under the measuring pass, then the fix.
      bgMat.emissiveIntensity = 0.06 * power * ramp(p, 0.22, 0.28);
      errGeo.setDrawRange(0, Math.round(measure * SEGS) * 6);
      fixGeo.setDrawRange(0, Math.round(cut * SEGS) * 6);
      // The screen runs left to right as the carriage runs toward the headstock.
      const t = cut > 0 ? cut : measure;
      const y = cut > 0 ? fix(t) : err(t);
      pen.position.set(-0.56 + 1.12 * t, 0.22 * y, 0.036);
      pen.scale.setScalar(Math.max(1e-3, ramp(p, 0.28, 0.3) * (1 - ramp(p, 0.92, 0.95))));
      hot.color.copy(kit.accent).multiplyScalar(1.3 * power);
      white.color.setScalar(power);
      dim.color.copy(kit.accent).multiplyScalar(0.25 * power);
      // The cut, once made, dims the error to a memory of it.
      hot.color.multiplyScalar(1 - 0.6 * ramp(p, 0.52, 0.7));
    },
  };
}
