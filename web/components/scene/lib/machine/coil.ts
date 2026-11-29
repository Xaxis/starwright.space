/**
 * A ship's receiving coil in place of the motor (act coil), for a line of pellets fired from a
 * distant station. The coil is a ring of copper windings in a dark jacket, braced ahead of the
 * ship's intake; the ship trails behind it with its radiators. Pellets come down the line from a
 * glint far off, spaced wide while they are far and closing up as they near, each glinting as it
 * turns. The coil catches each one: the pellet slows to a stop inside the ring, heats, and slides
 * into the intake, and a ring of light runs out from the windings with every catch. The fleet is
 * ships spread through space.
 */
import { type Kit, type Model, phase, ramp } from "./kit.ts";

const R = 1.15;
/** The station's distance up the line, and when a pellet reaches the ring (as a share of its trip). */
const FAR = 26;
const CATCH = 0.86;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function coil(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const clock = phase();

  // The coil: copper turns round the ring, a jacket behind it.
  const turns = kit.canvas(1024, 16, (g) => {
    for (let i = 0; i < 180; i++) {
      const grad = g.createLinearGradient(0, 0, 0, 16);
      grad.addColorStop(0, "#5c3216");
      grad.addColorStop(0.5, "#e0915a");
      grad.addColorStop(1, "#5c3216");
      g.fillStyle = grad;
      g.fillRect((i * 1024) / 180, 0, 1024 / 180 - 1, 16);
    }
  });
  const copper = kit.std({
    map: turns,
    color: "#ffffff",
    metalness: 0.85,
    roughness: 0.32,
    emissive: kit.accent,
    emissiveIntensity: 0,
  });
  const ring = kit.group(root, [0, 0, 0], [0, Math.PI / 2, 0]);
  kit.mesh(kit.keep(new T.TorusGeometry(R, 0.15, kit.seg(16, 8), kit.seg(120, 48))), copper, ring);
  kit.part(ring, [-0.8, 0, 0], [0, 0, 0.6], 2);
  const jacket = kit.group(root, [0.16, 0, 0]);
  for (const r of [R + 0.2, R - 0.2])
    kit.mesh(kit.cyl(r, r, 0.14, 96, true), m.dark, jacket, [0, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(
    kit.keep(new T.RingGeometry(R - 0.2, R + 0.2, kit.seg(96, 32))),
    m.dark,
    jacket,
    [0.07, 0, 0],
    [0, Math.PI / 2, 0],
  );
  kit.mesh(
    kit.keep(new T.TorusGeometry(R + 0.2, 0.012, 6, kit.seg(96, 32))),
    m.strip,
    jacket,
    [-0.07, 0, 0],
    [0, Math.PI / 2, 0],
  );
  kit.part(jacket, [-0.3, 0, 0], [0, 0, 0], 1);

  // Braces from the jacket back to the intake, and the intake's funnel.
  const braces = kit.group(root);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const [y, z] = [Math.sin(a), Math.cos(a)];
    kit.mesh(
      kit.tube(
        [
          [0.24, y * (R + 0.15), z * (R + 0.15)],
          [0.8, y * 0.9, z * 0.9],
          [1.45, y * 0.5, z * 0.5],
        ],
        0.035,
        16,
        6,
      ),
      m.alu,
      braces,
    );
  }
  kit.part(braces, [0, 0, 0], [0.8, 0, 0], 3);
  const ship = kit.group(root);
  kit.mesh(kit.cyl(0.62, 0.24, 0.5, 40, true), m.steel, ship, [1.45, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.24, 0.24, 0.06, 32), m.accent, ship, [1.7, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.55, 0.55, 2.3, 40), m.paint, ship, [2.85, 0, 0], [0, 0, Math.PI / 2]);
  for (const x of [1.95, 2.85, 3.75])
    kit.mesh(kit.cyl(0.57, 0.57, 0.08, 40), m.dark, ship, [x, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.4, 0.5, 0.3, 32), m.dark, ship, [4.12, 0, 0], [0, 0, Math.PI / 2]);
  kit.part(ship, [1.2, 0, 0], [0, 0, 0], 0);
  const radiatorMat = kit.std({ color: "#20252c", roughness: 0.45, metalness: 0.5 });
  for (const side of [1, -1]) {
    const rad = kit.group(root, [3.0, 0, side * 0.58]);
    kit.mesh(kit.box(1.9, 0.03, 1.1, 0.01), radiatorMat, rad, [0, 0, side * 0.6]);
    for (let k = 0; k < 6; k++)
      kit.mesh(kit.box(0.02, 0.035, 1.06), m.strip, rad, [-0.8 + k * 0.32, 0, side * 0.6]);
    kit.part(rad, [0, 0, side * 0.9], [side * 0.8, 0, 0], 4 + (side > 0 ? 0 : 0.3));
  }

  // The station, far up the line: a glint that flares as it fires.
  const station = kit.glow(
    kit.accent.clone().lerp(new T.Color("#ffffff"), 0.5),
    2.2,
    root,
    [-FAR, 0, 0],
    0.8,
  );
  kit.solo(station);
  station.userData.noGhost = true;

  // The pellets, their glints, and the rings of light each catch sends out.
  const J = 12;
  const pelletMat = kit.std({ color: "#dfe4ea", metalness: 1, roughness: 0.18 });
  const pellets = new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.07, 12, 8)), pelletMat, J);
  pellets.frustumCulled = false;
  kit.keep(pellets);
  kit.solo(pellets);
  pellets.userData.noGhost = true;
  root.add(pellets);
  const glints = Array.from({ length: J }, () => {
    const s = kit.glow(
      kit.accent.clone().lerp(new T.Color("#ffffff"), 0.6),
      0.3,
      root,
      [0, 0, 0],
      0,
    );
    kit.solo(s);
    s.userData.noGhost = true;
    return s;
  });
  const flashMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const flashes = new T.InstancedMesh(
    kit.keep(new T.TorusGeometry(R, 0.025, 6, kit.seg(96, 32))).rotateY(Math.PI / 2),
    flashMat,
    J,
  );
  flashes.frustumCulled = false;
  kit.keep(flashes);
  kit.solo(flashes);
  flashes.userData.noGhost = true;
  root.add(flashes);
  const col = new T.Color();
  for (let j = 0; j < J; j++) flashes.setColorAt(j, col.setRGB(0, 0, 0));
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();

  return {
    root,
    size: 2.7,
    centre: [1.5, 0, 0],
    setting: "space",
    look: [0.6, 0.3],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 14,
      count: 220,
      jitter: 0.3,
      yaw: 0.5,
      height: [-8, 8],
      tumble: 0.2,
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The line was already running when the story opens; it shows as the coil comes together,
      // so what is in flight depends on progress, while the clock only moves the pellets along.
      const c = clock(time, 0.1 * kit.speed * run) + 3 * Math.max(0, (p - 0.2) / 0.8) + 0.55;
      const lineOn = ramp(p, 0.06, 0.18);
      let heat = 0;
      let fire = 0;
      for (let j = 0; j < J; j++) {
        const f = mod(c + j / J, 1);
        let x: number;
        let s: number;
        if (f < CATCH) {
          // Far apart while far off, closing up and slowing as they come in.
          x = -FAR * (1 - f / CATCH) ** 2.4;
          s = ramp(f, 0, 0.04);
        } else {
          const k = ramp(f, CATCH, 1);
          x = 1.55 * k;
          s = 1 - ramp(f, 0.95, 1);
        }
        s *= lineOn;
        const flare =
          lineOn * ramp(f, CATCH - 0.005, CATCH + 0.012) * (1 - ramp(f, CATCH + 0.012, 0.99));
        heat = Math.max(heat, flare);
        fire = Math.max(fire, lineOn * (1 - ramp(f, 0, 0.03)));
        sc.setScalar(Math.max(1e-4, s));
        pellets.setMatrixAt(j, mm.compose(v.set(x, 0, 0), q, sc));
        const g = glints[j] as (typeof glints)[number];
        g.position.set(x, 0, 0);
        const twinkle = 0.55 + 0.45 * Math.sin(f * 60 + j * 2.3 + time * 6);
        g.scale.setScalar(0.22 + 0.016 * -Math.min(0, x));
        g.material.opacity = s * power * (0.35 + 0.65 * twinkle) * (1 - 0.6 * ramp(f, CATCH, 0.95));
        // The ring of light from a catch: out from the windings, fading as it goes.
        const out = ramp(f, CATCH, 0.99);
        sc.setScalar(1 + 0.45 * out);
        flashes.setMatrixAt(j, mm.compose(v.set(-0.05 - 0.4 * out, 0, 0), q, sc));
        flashes.setColorAt(j, col.copy(kit.accent).multiplyScalar(1.6 * power * flare));
      }
      pellets.instanceMatrix.needsUpdate = true;
      flashes.instanceMatrix.needsUpdate = true;
      if (flashes.instanceColor) flashes.instanceColor.needsUpdate = true;
      copper.emissiveIntensity = power * (0.06 + 0.9 * heat);
      station.material.opacity = 0.55 * kit.fade * (0.6 + 0.4 * fire);
    },
  };
}
