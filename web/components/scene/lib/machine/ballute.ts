/**
 * A Ballute Ferry in place of the hauler (act ballute): a cargo tug flying tail first, with its
 * flexible shield packed round the engine. Once the tug is whole the shield inflates, ring after
 * ring of fabric tube opening into a broad cone. Then the tug dips toward the Earth until it is
 * skimming the upper air: the shield's face glows with the heat of the air it pushes aside, a
 * thin shock layer glows ahead of it, and a wake of hot gas streams back past the tug. Then it
 * climbs out the other side and cools, its shield still whole for the next trip. The fleet is
 * ferries through low orbit.
 */
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";
import { earthBelow } from "./tow.ts";

/** The Earth's radius in scene units, and the surface below at the top of the orbit (about 640 km
 * on the real Earth) and at the bottom of the pass (about 75 km, inside the upper air). */
const ER = 600;
const HIGH = 60;
const LOW = 7;
/** The shield's rings, inner to outer, and the radius of its cone. */
const RINGS = 5;
const RIM = 1.85;

export default function ballute(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();

  // The tug along x, nose (the cargo) at -x, engine at +x. It flies tail first through the air.
  const pod = kit.group(root, [-1.05, 0, 0]);
  kit.mesh(kit.cyl(0.3, 0.3, 0.62, 32), m.paint, pod, [0, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(
    kit.keep(new T.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
    m.paint,
    pod,
    [-0.31, 0, 0],
    [0, 0, Math.PI / 2],
  );
  kit.mesh(kit.cyl(0.31, 0.31, 0.04, 32), m.strip, pod, [0.18, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.box(0.05, 0.05, 0.05), m.lamp, pod, [-0.15, 0.3, 0]);
  kit.part(pod, [-0.8, 0.2, 0], [0, 0, 0.3], 0);
  const tank = kit.group(root, [-0.2, 0, 0]);
  kit.mesh(kit.cyl(0.36, 0.36, 0.9, 32), m.gold, tank, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (const x of [-0.45, 0.45])
    kit.mesh(kit.cyl(0.37, 0.37, 0.05, 32), m.alu, tank, [x, 0, 0], [0, 0, Math.PI / 2]);
  for (const s of [1, -1]) {
    kit.mesh(kit.box(0.7, 0.02, 0.36, 0.005), m.dark, tank, [0, 0, s * 0.56]);
    kit.mesh(kit.box(0.04, 0.02, 0.2), m.alu, tank, [0, 0, s * 0.37]);
  }
  kit.part(tank, [0, 0.6, 0], [0.5, 0, 0], 1);
  const engine = kit.group(root, [0.42, 0, 0]);
  kit.mesh(kit.cyl(0.2, 0.32, 0.2, 24), m.dark, engine, [0, 0, 0], [0, 0, -Math.PI / 2]);
  kit.mesh(kit.cyl(0.1, 0.22, 0.26, 24, true), m.steel, engine, [0.2, 0, 0], [0, 0, -Math.PI / 2]);
  kit.part(engine, [0.6, -0.3, 0], [0, 0, 0], 2);

  // The shield, built about its own axis (local +y, turned to face +x): fabric tubes stacked into
  // a blunt cone, and the heat-proof skin over their face.
  const shield = kit.group(root, [0.62, 0, 0], [0, 0, -Math.PI / 2]);
  const fabric = kit.std({ color: "#d9d2c3", roughness: 0.85, metalness: 0 });
  const skinMat = kit.std({ color: "#8a8070", roughness: 0.7, metalness: 0.1, side: T.DoubleSide });
  // The skin's face, nose to rim: a blunt cone, set back a little more toward its outer edge.
  const face = (r: number) => 0.3 - 0.33 * r - 0.08 * (r / (RIM + 0.1)) ** 2;
  const prof: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const r = (i / 16) * (RIM + 0.1);
    prof.push([r, face(r)]);
  }
  // The tubes sit just behind the skin.
  const rings: { mesh: ReturnType<typeof kit.mesh>; r: number }[] = [];
  for (let k = 0; k < RINGS; k++) {
    const r = 0.45 + (k * (RIM - 0.55)) / (RINGS - 1);
    const mesh = kit.mesh(
      kit.keep(new T.TorusGeometry(r, 0.12, kit.seg(12, 6), kit.seg(64, 24))).rotateX(Math.PI / 2),
      fabric,
      shield,
      [0, face(r) - 0.13, 0],
    );
    rings.push({ mesh, r });
  }
  const skinGeo = kit.lathe(prof, 64);
  const skin = kit.mesh(skinGeo, skinMat, shield);
  kit.part(shield, [0.9, 0, 0], [0, 0, 0], 3);

  // The heat on the skin's face: white at the centre where the air stops, orange toward the rim.
  const hotU = {
    uHeat: { value: 0 },
    uTime: { value: 0 },
    cCore: { value: new T.Color("#ffe2c4").multiplyScalar(1.6) },
    cRim: { value: new T.Color("#ff6a2a") },
  };
  const hot = kit.mesh(
    skinGeo,
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 1.01 + vec3(0.0, 0.012, 0.0), 1.0);
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uHeat;
          uniform float uTime;
          uniform vec3 cCore;
          uniform vec3 cRim;
          varying vec2 vUv;
          void main() {
            float v = vUv.y;
            float ripple = 0.9 + 0.1 * sin(vUv.x * 50.0 + uTime * 3.0) * sin(v * 17.0 - uTime * 2.1);
            vec3 c = mix(cCore, cRim, smoothstep(0.0, 0.9, v)) * (1.15 - 0.6 * v);
            gl_FragColor = vec4(c * uHeat * ripple, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: hotU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    ),
    shield,
  );
  kit.solo(hot);
  hot.userData.noGhost = true;

  // The shock layer ahead of the face, brightest where it is seen edge on, and the wake of hot gas
  // streaming back from the rim past the tug.
  const glowU = {
    uHeat: { value: 0 },
    uFlow: { value: 0 },
    cGas: { value: new T.Color("#ff9466") },
  };
  const shockProf: [number, number][] = prof.map(([r, y]) => [r * 1.08, y + 0.2 + 0.04 * r]);
  const shock = kit.mesh(
    kit.lathe(shockProf, 64),
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying float vFace;
          varying float vV;
          void main() {
            vV = uv.y;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uHeat;
          uniform vec3 cGas;
          varying float vFace;
          varying float vV;
          void main() {
            float rim = 1.0 - vFace;
            float k = (0.12 + 0.9 * rim * rim) * (1.0 - 0.5 * vV) * uHeat;
            gl_FragColor = vec4(cGas * k, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: glowU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    ),
    shield,
  );
  kit.solo(shock);
  shock.userData.noGhost = true;
  const WAKE = 4.6;
  const wakeProf: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = i / 12;
    wakeProf.push([RIM * (1.02 - 0.3 * a + 0.12 * a * a), -0.35 - a * WAKE]);
  }
  wakeProf.reverse();
  const wake = kit.mesh(
    kit.lathe(wakeProf, 64),
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying vec2 vUv;
          varying float vFace;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
            gl_Position = projectionMatrix * mv;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uHeat;
          uniform float uFlow;
          uniform vec3 cGas;
          varying vec2 vUv;
          varying float vFace;
          void main() {
            // Distance back from the rim: the lathe's profile runs from the wake's far end to the rim.
            float back = 1.0 - vUv.y;
            float lane = floor(vUv.x * 36.0);
            float h = fract(sin(lane * 12.9898) * 43758.5453);
            float s = fract(back * 3.0 - uFlow * (0.8 + 0.5 * h) + h);
            float streak = smoothstep(0.0, 0.25, s) * (1.0 - smoothstep(0.25, 1.0, s));
            float edge = 1.0 - vFace;
            float k = (0.25 + 0.75 * streak) * (0.3 + 0.7 * edge * edge) * exp(-back * 2.6) * uHeat;
            gl_FragColor = vec4(cGas * k, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: glowU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    ),
    shield,
  );
  kit.solo(wake);
  wake.userData.noGhost = true;

  const flow = phase();
  const travel = phase();
  const below = earthBelow(kit, ER);
  return {
    root,
    size: 2.2,
    centre: [-0.1, 0, 0],
    setting: "space",
    look: [1.75, 0.08],
    lookFar: 0.18,
    layout: {
      kind: "volume",
      spacing: 9,
      count: 150,
      jitter: 0.35,
      yaw: 0.25,
      height: [-3, 3],
      tumble: 0.05,
    },
    update(time, _dt, _run, p) {
      // The shield opens from the inside out, each ring filling after the one inside it, and the
      // skin stretches over them to the ring that is open so far.
      const inflate = ramp(p, 0.18, 0.42);
      let outer = 0;
      for (let k = 0; k < rings.length; k++) {
        const x = rings[k] as (typeof rings)[number];
        const start = (k / RINGS) * 0.45;
        const f = ramp(inflate, start, start + 0.55);
        const s = mix(0.45 / x.r, 1, f);
        x.mesh.scale.set(s, mix(0.35, 1, f), s);
        outer = Math.max(outer, x.r * s);
      }
      const sk = outer / (RIM - 0.55 + 0.45);
      skin.scale.set(sk, mix(0.5, 1, inflate), sk);
      hot.scale.copy(skin.scale);
      // Down into the air and out again: the Earth comes up beneath the tug and falls away, and the
      // heat follows the air's density, sharpest at the bottom of the pass.
      const dip = ramp(p, 0.4, 0.58) - ramp(p, 0.64, 0.86);
      const heat = dip * dip * dip * kit.fade;
      hotU.uHeat.value = heat;
      hotU.uTime.value = time;
      glowU.uHeat.value = heat * 0.9;
      glowU.uFlow.value = flow(time, 1.2 * kit.speed) + p * 8;
      below.set(mix(HIGH, LOW, dip), travel(time, 0.006 * kit.speed) + 0.12 * p, time);
    },
    dispose() {
      below.dispose();
    },
  };
}
