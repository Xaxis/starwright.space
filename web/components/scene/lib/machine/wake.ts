/**
 * A Wake Shield Fab in place of the processor (act wake): a polished steel disc in low orbit, the
 * Earth below, flying face first. The thin air at that height streams at it as faint streaks; the
 * disc stops what hits it, its front glowing faintly where the air strikes, and leaves behind it a
 * wake emptier than any vacuum chamber on the ground. In that wake a carousel of wafers turns past
 * three hot effusion cells; their shutters open, and a crystal film grows on the wafer in front of
 * them layer by layer, its colour climbing through the interference hues as it thickens. Then the
 * carousel brings the next wafer up, and the grown ones go round to be swapped for fresh. The fleet
 * is fabs through low orbit, every disc facing the way it flies.
 */
import type * as THREE from "three";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";
import { earthBelow } from "./tow.ts";

/** The Earth's radius, and the height of the orbit (about 300 km on the real Earth). */
const ER = 1500;
const GAP = 0.047 * ER;
/** The disc's radius, the carousel's wafers, and the radius they turn at. */
const RD = 1.2;
const W = 6;
const RW = 0.62;
/** Where the air streaks start and end along x, and the front of the disc that stops them. */
const X0 = 7;
const X1 = -7;
const FACE = 0.06;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function wake(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();

  // The disc, its axis along x, and a faint glow on its front where the air strikes it.
  const disc = kit.group(root);
  kit.mesh(kit.cyl(RD, RD, 0.05, kit.seg(96, 32)), m.steel, disc, [0, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(RD, 0.02, 6, kit.seg(96, 32))).rotateY(Math.PI / 2),
    m.steel,
    disc,
  );
  kit.mesh(
    kit.keep(new T.TorusGeometry(RD - 0.05, 0.01, 6, kit.seg(96, 32))).rotateY(Math.PI / 2),
    m.strip,
    disc,
    [-0.03, 0, 0],
  );
  const ramMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ff7a3d",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const ram = kit.mesh(
    kit.keep(new T.CircleGeometry(RD, kit.seg(64, 24))),
    ramMat,
    disc,
    [0.03, 0, 0],
    [0, Math.PI / 2, 0],
  );
  kit.solo(ram);
  ram.userData.noGhost = true;
  kit.part(disc, [1.4, 0, 0], [0, 0, 0.4], 0);

  // The spacecraft on the front, the dirty side: a bus with its solar wings and an antenna.
  const bus = kit.group(root, [0.34, 0, 0]);
  kit.mesh(kit.box(0.5, 0.42, 0.42, 0.02), m.paint, bus);
  kit.mesh(kit.box(0.52, 0.22, 0.44, 0.01), m.gold, bus);
  kit.mesh(kit.cyl(0.015, 0.015, 0.3, 6), m.alu, bus, [0.1, 0.36, 0]);
  kit.mesh(kit.box(0.04, 0.04, 0.04), m.lamp, bus, [0.26, 0.15, 0.15]);
  kit.part(bus, [0.8, 0.2, 0], [0, 0, 0], 1);
  const cells = kit.std({ color: "#1a2c55", metalness: 0.5, roughness: 0.25 });
  for (const s of [1, -1]) {
    const wing = kit.group(root, [0.34, 0, s * 0.21]);
    kit.mesh(kit.cyl(0.012, 0.012, 0.2, 6), m.alu, wing, [0, 0, s * 0.1], [Math.PI / 2, 0, 0]);
    kit.mesh(kit.box(0.4, 0.02, 0.9, 0.005), cells, wing, [0, 0, s * 0.65]);
    kit.part(wing, [0.4, 0, s * 0.7], [s * 0.7, 0, 0], 2 + (s > 0 ? 0 : 0.4));
  }

  // The carousel on the wake side, turning about the disc's axis; each wafer has its own material,
  // so each can show its own film.
  const carMount = kit.group(root, [-0.05, 0, 0]);
  const carousel = kit.group(carMount);
  kit.live(carousel);
  kit.mesh(
    kit.keep(new T.RingGeometry(0.3, RW + 0.3, kit.seg(64, 24))),
    m.dark,
    carousel,
    [0, 0, 0],
    [0, -Math.PI / 2, 0],
  );
  kit.mesh(kit.cyl(0.14, 0.14, 0.06, 24), m.alu, carousel, [-0.03, 0, 0], [0, 0, Math.PI / 2]);
  const waferGeo = kit.cyl(0.19, 0.19, 0.012, 40);
  const grey = new T.Color("#8d939c");
  const wafers = Array.from({ length: W }, (_, j) => {
    const a = (j / W) * Math.PI * 2;
    const mat = kit.std({ color: "#8d939c", metalness: 0.35, roughness: 0.1 });
    const g = kit.group(carousel, [-0.025, Math.cos(a) * RW, Math.sin(a) * RW]);
    kit.mesh(kit.cyl(0.21, 0.21, 0.01, 40), m.steel, g, [0.006, 0, 0], [0, 0, Math.PI / 2]);
    kit.mesh(waferGeo, mat, g, [0, 0, 0], [0, 0, Math.PI / 2]);
    return mat;
  });
  kit.part(carMount, [-0.9, 0, 0], [0.6, 0, 0], 3);

  // Three effusion cells on a bracket behind the station at the top, aimed at it, each with a
  // shutter, a hot mouth and a faint beam of atoms.
  const station = new T.Vector3(-0.08, RW, 0);
  const bracket = kit.group(root);
  kit.mesh(
    kit.tube(
      [
        [-0.08, -0.2, 0],
        [-0.6, -0.1, 0],
        [-0.92, 0.35, 0],
      ],
      0.03,
      16,
      6,
    ),
    m.alu,
    bracket,
  );
  const up = new T.Vector3(0, 1, 0);
  const shutters: THREE.Group[] = [];
  const beams: THREE.MeshBasicMaterial[] = [];
  const mouths: THREE.Sprite[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    const at = new T.Vector3(-0.95, RW + Math.cos(a) * 0.24, Math.sin(a) * 0.24);
    const dir = station.clone().sub(at).normalize();
    const cell = kit.group(bracket);
    cell.position.copy(at);
    cell.quaternion.setFromUnitVectors(up, dir);
    kit.mesh(kit.cyl(0.06, 0.07, 0.22, 20), m.steel, cell, [0, -0.11, 0]);
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.065, 0.01, 6, 20)).rotateX(Math.PI / 2),
      m.copper,
      cell,
      [0, -0.06, 0],
    );
    kit.mesh(kit.cyl(0.04, 0.04, 0.02, 16), m.dark, cell, [0, 0.005, 0]);
    const mouth = kit.glow(new T.Color("#ffb060"), 0.22, cell, [0, 0.02, 0], 0);
    kit.solo(mouth);
    mouth.userData.noGhost = true;
    mouths.push(mouth);
    const hinge = kit.group(cell, [0.07, 0.03, 0]);
    kit.live(hinge);
    kit.mesh(kit.cyl(0.07, 0.07, 0.01, 16), m.dark, hinge, [-0.07, 0, 0]);
    shutters.push(hinge);
    const len = station.distanceTo(at) - 0.04;
    const beamMat = kit.keep(
      new T.MeshBasicMaterial({
        color: "#ffd2a0",
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    const beam = kit.mesh(kit.cyl(0.17, 0.03, len, 20, true), beamMat, cell, [
      0,
      0.03 + len / 2,
      0,
    ]);
    kit.solo(beam);
    beam.userData.noGhost = true;
    beams.push(beamMat);
  }
  kit.part(bracket, [-0.7, 0.5, 0], [0, 0, -0.5], 4);
  // The wafer heater's glow behind the station: dull red, as hot metal looks in the dark.
  const heater = kit.glow(new T.Color("#ff4a1e"), 0.55, root, [-0.03, RW, 0], 0);
  kit.solo(heater);
  heater.userData.noGhost = true;

  // The air streaks. Those inside the disc's radius stop at its face, so a clean wake opens behind
  // it as the disc arrives; the rest stream on past its rim.
  const N = kit.count(150, 60);
  const streakMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const streaks = new T.InstancedMesh(kit.keep(new T.BoxGeometry(1, 0.008, 0.008)), streakMat, N);
  streaks.frustumCulled = false;
  kit.keep(streaks);
  kit.solo(streaks);
  streaks.userData.noGhost = true;
  root.add(streaks);
  const gas = new T.Color("#b9c8ff");
  const lanes = Array.from({ length: N }, () => {
    const r = 3.2 * Math.sqrt(kit.rand());
    const a = kit.rand() * Math.PI * 2;
    return {
      y: r * Math.cos(a),
      z: r * Math.sin(a),
      r,
      s: kit.rand(),
      v: 0.8 + 0.4 * kit.rand(),
      len: 0.5 + 0.6 * kit.rand(),
    };
  });
  const col = new T.Color();
  for (let i = 0; i < N; i++) streaks.setColorAt(i, col.setRGB(0, 0, 0));

  const clock = phase();
  const air = phase();
  const travel = phase();
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const pv = new T.Vector3();
  const sv = new T.Vector3();
  const hue = new T.Color();
  const below = earthBelow(kit, ER);
  return {
    root,
    size: 1.7,
    centre: [-0.15, 0.1, 0],
    setting: "space",
    look: [2.6, 0.22],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 10,
      count: 120,
      jitter: 0.35,
      yaw: "same",
      height: [-4, 4],
      tumble: 0,
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The air: the disc is in orbit from the first frame, so the streaks always run. The wake
      // opens as the disc lands.
      const flowT = air(time, 0.35 * kit.speed) + p * 3;
      for (let i = 0; i < N; i++) {
        const l = lanes[i] as (typeof lanes)[number];
        const f = mod(l.s + flowT * l.v, 1);
        const head = X0 - f * (X0 - X1);
        let lo = head;
        const hi = head + l.len;
        // Inside the disc's radius the wake clears from far behind up to the face, inner lanes
        // first, as the disc arrives: the cut slides along each lane rather than switching on.
        if (l.r < RD)
          lo = Math.max(
            lo,
            mix(X1 - 1, FACE, ramp(p, 0.02 + 0.06 * (l.r / RD), 0.12 + 0.06 * (l.r / RD))),
          );
        const span = Math.max(0, hi - lo);
        const k = ramp(f, 0, 0.12) * (1 - ramp(f, 0.85, 1));
        // Thinned to nothing at either end of the run as well as dimmed, so the wrap is never seen,
        // and thinner as the face eats into it, so a streak shrinks away rather than winking out.
        const thin = Math.max(1e-4, k * Math.min(1, span / l.len));
        sv.set(Math.max(1e-4, span), thin, thin);
        streaks.setMatrixAt(i, mm.compose(pv.set((lo + hi) / 2, l.y, l.z), q, sv));
        streaks.setColorAt(i, col.copy(gas).multiplyScalar(0.45 * k * kit.fade));
      }
      streaks.instanceMatrix.needsUpdate = true;
      if (streaks.instanceColor) streaks.instanceColor.needsUpdate = true;
      ramMat.opacity = 0.1 * kit.fade * ramp(p, 0.06, 0.14) * (0.85 + 0.15 * Math.sin(time * 2.3));

      // The fab: the cells come up to heat, then the carousel steps a wafer at a time, each one
      // growing its film while it waits in front of the cells.
      const c =
        clock(time, 0.12 * kit.speed * ramp(p, 0.26, 0.4)) + 5 * Math.max(0, (p - 0.3) / 0.7);
      const n = Math.floor(c);
      const fr = c - n;
      carousel.rotation.x = -(n + ramp(fr, 0.8, 1)) * ((Math.PI * 2) / W);
      for (let j = 0; j < wafers.length; j++) {
        const mat = wafers[j] as (typeof wafers)[number];
        // a: how far the wafer has come since it reached the station, in steps of the carousel.
        const a = mod(c - j, W);
        // A wafer that has not yet been up to the cells since the run began is still fresh.
        const grown = c - a < 0 ? 0 : a < 1 ? ramp(a, 0.02, 0.78) : a < 4 ? 1 : 1 - ramp(a, 4, 5.4);
        // Thin-film interference: the reflected colour cycles through its hues as the film thickens.
        const tau = grown * 1.6;
        hue.setRGB(
          0.5 + 0.5 * Math.cos(Math.PI * 2 * (tau + 0.0)),
          0.5 + 0.5 * Math.cos(Math.PI * 2 * (tau + 0.33)),
          0.5 + 0.5 * Math.cos(Math.PI * 2 * (tau + 0.67)),
        );
        mat.color.copy(grey).lerp(hue, ramp(grown, 0, 0.25) * 0.85);
      }
      const growing = ramp(fr, 0.0, 0.04) * (1 - ramp(fr, 0.76, 0.8));
      const hot = power * ramp(p, 0.2, 0.3);
      for (let k = 0; k < shutters.length; k++) {
        const h = shutters[k] as (typeof shutters)[number];
        h.rotation.z = -1.4 * growing;
        (mouths[k] as THREE.Sprite).material.opacity = 0.7 * hot;
        (beams[k] as THREE.MeshBasicMaterial).opacity = 0.1 * hot * growing;
      }
      heater.material.opacity = 0.35 * hot * mix(0.6, 1, growing);
      below.set(GAP, travel(time, 0.004 * kit.speed) + 0.05 * p, time);
    },
    dispose() {
      below.dispose();
    },
  };
}
