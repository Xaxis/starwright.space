/**
 * A Lorentz Shepherd in place of the climber (act tow): a small tug in low orbit with the Earth
 * far below. A dead satellite tumbles beside it; the tug closes on it, catches its docking plate
 * and stops the tumble. Then it pays out its tape, a thin conductive strip that hangs down toward
 * the Earth and drifts out of sight. Current runs along the tape as pulses toward the cathode at
 * its tip, and the tape's drag in the Earth's magnetic field lowers the pair's orbit: through the
 * story the Earth comes up beneath them. The fleet is Shepherds through the busy shells, each with
 * its catch and its tape.
 */
import { makeEarth } from "../bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, mix, phase, ramp } from "./kit.ts";

/**
 * The Earth under a machine in low orbit, at radius `radius` scene units. set() places its surface
 * `gap` below the machine and turns it by `travel` radians about z, so the ground streams past
 * beneath a machine moving along +x.
 */
export function earthBelow(kit: Kit, radius: number) {
  const { T, ctx } = kit;
  const sunPos = new T.Vector3();
  const earth = makeEarth(ctx, { sun: sunPos });
  earth.group.scale.setScalar(radius);
  ctx.scene.add(earth.group);
  return {
    earth,
    set(gap: number, travel: number, time: number) {
      earth.group.position.set(0, -gap - radius, 0);
      earth.group.rotation.z = travel;
      sunPos.copy(kit.sun).multiplyScalar(radius * 1000);
      earth.update(time * 0.2, ctx.camera);
    },
    dispose() {
      earth.dispose();
      ctx.scene.remove(earth.group);
    },
  };
}

/** The tape's length, and the Earth's radius, in scene units. */
const L = 20;
const ER = 4000;
/** The surface below at the start (800 km on the real Earth, an eighth of its radius) and at the
 * end (re-entry range, about 200 km). */
const HIGH = 0.125 * ER;
const LOW = 0.032 * ER;
/** Where the satellite's centre sits once it is docked to the tug's grapple. */
const DOCK = 1.12;

export default function tow(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const cells = kit.std({ color: "#1a2c55", metalness: 0.5, roughness: 0.25 });

  // The tug: a small white bus wrapped in gold foil, with two solar wings.
  const body = kit.group(root);
  kit.mesh(kit.box(0.62, 0.5, 0.5, 0.03), m.paint, body);
  kit.mesh(kit.box(0.64, 0.28, 0.52, 0.01), m.gold, body);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.27, 0.012, 6, 4)).rotateY(Math.PI / 2),
    m.strip,
    body,
    [-0.33, 0, 0],
    [Math.PI / 4, 0, 0],
  );
  kit.mesh(kit.box(0.06, 0.06, 0.06), m.lamp, body, [-0.2, 0.27, 0.18]);
  kit.part(body, [0, 0, 0], [0, 0, 0], 0);
  for (const s of [1, -1]) {
    const wing = kit.group(root, [0, 0.05, s * 0.27]);
    kit.mesh(kit.cyl(0.015, 0.015, 0.2, 8), m.alu, wing, [0, 0, s * 0.1], [Math.PI / 2, 0, 0]);
    kit.mesh(kit.box(0.46, 0.02, 0.86, 0.005), cells, wing, [0, 0, s * 0.63]);
    kit.mesh(kit.box(0.48, 0.03, 0.02), m.alu, wing, [0, 0, s * 1.06]);
    kit.part(wing, [0, 0.3, s * 0.8], [s * 0.6, 0, 0], 1 + (s > 0 ? 0 : 0.4));
  }

  // The grapple on the front: a short boom and a probe that seats in the docking plate.
  const grapple = kit.group(root, [0.31, 0, 0]);
  kit.mesh(kit.cyl(0.05, 0.05, 0.24, 16), m.steel, grapple, [0.12, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.02, 0.09, 0.1, 16), m.dark, grapple, [0.28, 0, 0], [0, 0, -Math.PI / 2]);
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    kit.mesh(kit.box(0.14, 0.02, 0.02), m.alu, grapple, [
      0.27,
      Math.cos(a) * 0.1,
      Math.sin(a) * 0.1,
    ]);
  }
  kit.part(grapple, [0.6, 0, 0], [0, 0, 0], 2);

  // The reel under the bus, which turns as the tape pays out.
  const reelMount = kit.group(root, [0, -0.36, 0]);
  kit.mesh(kit.box(0.4, 0.06, 0.36, 0.01), m.dark, reelMount, [0, 0.07, 0]);
  const reel = kit.group(reelMount);
  kit.mesh(kit.cyl(0.13, 0.13, 0.26, 24), m.alu, reel, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (const z of [-0.14, 0.14])
    kit.mesh(kit.cyl(0.17, 0.17, 0.02, 24), m.steel, reel, [0, 0, z], [Math.PI / 2, 0, 0]);
  kit.part(reelMount, [0, -0.7, 0], [0, 0, 0.5], 3);

  // The tape: a bright metal strip hanging down toward the Earth, with the current along it as a
  // faint line of light. Both are scaled down its length as it pays out. Copies keep it deployed.
  const tape = kit.group(root, [0, -0.5, 0]);
  tape.scale.y = L;
  const strip = kit.keep(new T.PlaneGeometry(0.05, 1)).translate(0, -0.5, 0);
  const tapeMat = kit.std({
    color: "#cfd4db",
    metalness: 0.9,
    roughness: 0.3,
    side: T.DoubleSide,
  });
  kit.mesh(strip, tapeMat, tape, [0, 0, 0], [0, 0.28, 0]).userData.noGhost = true;
  const tapeU = {
    uOn: { value: 0 },
    uFlow: { value: 0 },
    uReach: { value: L },
    cColour: { value: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.3) },
  };
  const line = kit.mesh(
    kit.keep(new T.CylinderGeometry(0.02, 0.02, 1, 6, 1, true)).translate(0, -0.5, 0),
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying float vA;
          void main() {
            vA = -position.y;
            ${LOCAL}
            gl_Position = projectionMatrix * modelViewMatrix * local;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uOn;
          uniform float uFlow;
          uniform float uReach;
          uniform vec3 cColour;
          varying float vA;
          void main() {
            // Distance down the tape: the pulses keep their spacing however far it has paid out.
            float d = vA * uReach;
            float f = fract(d * 0.3 - uFlow);
            float pulse = smoothstep(0.7, 0.95, f) * (1.0 - smoothstep(0.95, 1.0, f));
            // Fading with distance, so the tape runs on out of sight rather than ending.
            float far = exp(-d * 0.09);
            float k = (0.22 + 0.9 * pulse) * far * uOn;
            gl_FragColor = vec4(cColour * k, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: tapeU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
    tape,
  );
  line.userData.noGhost = true;

  // The tip mass with its cathode, which sends the collected electrons back into space.
  const tip = kit.group(root, [0, -0.5 - L, 0]);
  kit.mesh(kit.box(0.12, 0.1, 0.12, 0.02), m.dark, tip, [0, -0.05, 0]);
  const cathode = kit.glow(new T.Color("#9fb8ff"), 0.7, tip, [0, -0.14, 0], 0);
  kit.solo(cathode);
  cathode.userData.noGhost = true;

  // The dead satellite: a foil-wrapped bus with a radiator, a dish, one wing hanging bent, and the
  // docking plate the Shepherd seats in. It has no lights: it is dead.
  const sat = kit.group(root, [DOCK, 0, 0]);
  kit.mesh(kit.box(0.88, 0.74, 0.74, 0.02), m.gold, sat);
  kit.mesh(kit.box(0.7, 0.02, 0.6), m.paint, sat, [0, 0.38, 0]);
  kit.mesh(kit.cyl(0.16, 0.16, 0.03, 24), m.dark, sat, [-0.45, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.16, 0.012, 6, 24)).rotateY(Math.PI / 2),
    m.steel,
    sat,
    [-0.46, 0, 0],
  );
  const dishP: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const r = (i / 6) * 0.26;
    dishP.push([r, (r / 0.26) ** 2 * 0.08]);
  }
  kit.mesh(kit.lathe(dishP, 24), m.paint, sat, [0.2, 0.39, 0.1]);
  kit.mesh(kit.cyl(0.015, 0.015, 0.14, 6), m.alu, sat, [0.2, 0.46, 0.1]);
  for (const [s, bend] of [
    [1, 0],
    [-1, 0.45],
  ] as [number, number][]) {
    const w = kit.group(sat, [0, 0, s * 0.37], [bend, 0, 0]);
    kit.mesh(kit.cyl(0.02, 0.02, 0.3, 8), m.alu, w, [0, 0, s * 0.15], [Math.PI / 2, 0, 0]);
    kit.mesh(kit.box(0.56, 0.02, 1.3, 0.005), cells, w, [0, 0, s * 0.95]);
  }

  const tumble = phase();
  const flow = phase();
  const travel = phase();
  const axis = new T.Vector3(0.35, 0.8, 0.48).normalize();
  const qa = new T.Quaternion();
  const qI = new T.Quaternion();
  const below = earthBelow(kit, ER);
  return {
    root,
    size: 2.1,
    centre: [0.75, -0.15, 0],
    setting: "space",
    look: [1.3, 0.16],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 12,
      count: 160,
      jitter: 0.35,
      yaw: "random",
      height: [-5, 5],
      tumble: 0,
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The satellite tumbles until the grapple has it, then is drawn in square to the tug. Its
      // turn is set by progress, with only a bounded wobble from the clock that dies away before
      // the catch, so the pull-in always starts from the same angle, one that clears the tug.
      const th =
        -2.0 +
        2.4 * ramp(p, 0, 0.28) +
        0.6 * (1 - ramp(p, 0.16, 0.28)) * Math.sin(tumble(time, 0.45 * kit.speed));
      const cap = ramp(p, 0.28, 0.48);
      sat.quaternion.copy(qa.setFromAxisAngle(axis, th)).slerp(qI, cap);
      const off = mix(1, 0.7, ramp(p, 0, 0.28)) * (1 - cap);
      sat.position.set(DOCK + 1.5 * off, 0.35 * off, -0.25 * off);
      // The tape pays out once the catch is made.
      const len = ramp(p, 0.3, 0.6);
      tape.scale.y = L * Math.max(1e-4, len);
      tip.position.y = -0.5 - L * len;
      reel.rotation.z = (-L * len) / 0.13;
      const on = ramp(p, 0.4, 0.5) * power;
      tapeU.uOn.value = on;
      tapeU.uReach.value = L * Math.max(1e-4, len);
      tapeU.uFlow.value = flow(time, 0.6 * kit.speed) + p * 6;
      cathode.material.opacity = 0.75 * on * (0.85 + 0.15 * Math.sin(time * 5.3));
      // The drag lowers the orbit: the ground comes up beneath, and streams past as they fly.
      const gap = mix(HIGH, LOW, ramp(p, 0.42, 0.97));
      below.set(gap, travel(time, 0.002 * kit.speed) + 0.03 * p, time);
    },
    dispose() {
      below.dispose();
    },
  };
}
