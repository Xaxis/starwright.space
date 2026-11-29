/**
 * A mesosphere flake in place of the sail (act flake): one thin wafer hovering at the edge of
 * space, bright on top to send sunlight back out and dark beneath. Far below, the Earth curves
 * away under a thin band of blue air, and the sky above is near black. The flake's two layers
 * fly together, then it lifts into the sunlight and hangs there, turning slowly. Air molecules
 * leave its warm underside faster than they arrive, which is the push that holds it up. The fleet
 * is a sparse layer of flakes spread over the limb.
 *
 * The Earth and its air are drawn per pixel by intersecting each view ray with the sphere. A
 * sphere mesh of the Earth's size would show its facets along the horizon.
 */
import type * as THREE from "three";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The flake's radius, the Earth's, and the flake's height: 70 km on the Earth's scale. */
const R = 1;
const ER = 6000;
const H = 66;
/** The air's scale height, about 8 km on the same scale. */
const HS = 7.5;
const mod = (a: number, b: number) => ((a % b) + b) % b;

const DOME_VERT = /* glsl */ `
  ${VERT_HEAD}
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
    ${VERT_TAIL}
  }`;

/** The ray from the eye: where it meets the ground, if it does. */
const RAY = /* glsl */ `
  uniform vec3 uC;
  uniform float uR;
  uniform vec3 uSun;
  varying vec3 vWorld;
  float ground(vec3 o, vec3 d) {
    vec3 q = o - uC;
    float b = dot(q, d);
    float c = dot(q, q) - uR * uR;
    float h = b * b - c;
    if (h < 0.0) return -1.0;
    float t = -b - sqrt(max(h, 0.0));
    return t > 0.0 ? t : -1.0;
  }
`;

export default function flake(kit: Kit): Model {
  const { T, m, ctx } = kit;
  const root = new T.Group();
  const look: [number, number] = [0.9, -0.06];
  // The stage puts the Sun here (stage.ts); the flake leans toward it and toward the camera.
  const az = look[0] - 0.95;
  const sunDir = new T.Vector3(
    Math.cos(0.35) * Math.cos(az),
    Math.sin(0.35),
    Math.cos(0.35) * Math.sin(az),
  );

  // hover bobs; aim leans the flake; spin turns it about its own axis, each copy at its own phase;
  // wob tilts it a little off that axis, so the turning shows as a slow wobble.
  const hover = kit.group(root);
  const aim = kit.group(hover);
  const lean = new T.Vector3(Math.cos(look[0] - 0.35), 0, Math.sin(look[0] - 0.35));
  aim.quaternion.setFromUnitVectors(
    new T.Vector3(0, 1, 0),
    new T.Vector3(0, 1, 0).multiplyScalar(Math.cos(0.6)).addScaledVector(lean, Math.sin(0.6)),
  );
  const spin = kit.group(aim);
  kit.spinner(spin, "y");
  const wob = kit.group(spin, [0, 0, 0], [0.13, 0, 0]);

  // The top: a pale ceramic face with a fine lattice pressed into it.
  const lattice = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#f3f4f6";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(150,160,175,0.35)";
    g.lineWidth = 1;
    const s = 16;
    for (let y = 0; y < 256 + s; y += s * 0.866) {
      const row = Math.round(y / (s * 0.866));
      for (let x = (row % 2) * s * 0.5; x < 256 + s; x += s) {
        g.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = (k * Math.PI) / 3 + Math.PI / 6;
          const px = x + Math.cos(a) * s * 0.5;
          const py = y + Math.sin(a) * s * 0.5;
          if (k === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke();
      }
    }
  });
  const topMat = kit.std({ map: lattice, color: "#ffffff", roughness: 0.32, metalness: 0.15 });
  const underMat = kit.std({ color: "#17181b", roughness: 0.85, metalness: 0.1 });
  const top = kit.mesh(kit.cyl(R, R, 0.03, 6), topMat, wob, [0, 0.016, 0]);
  const under = kit.mesh(kit.cyl(R * 0.985, R * 0.985, 0.03, 6), underMat, wob, [0, -0.016, 0]);
  const rim = kit.mesh(
    kit.keep(new T.TorusGeometry(R * 0.93, 0.008, 4, 6)).rotateX(Math.PI / 2),
    m.alu,
    wob,
    [0, 0.033, 0],
    [0, Math.PI / 6, 0],
  );
  // A tag, as the first flakes carried so radar and lidar could follow them.
  const tag = kit.mesh(new T.SphereGeometry(0.035, 10, 8), m.accent, wob, [0.42, 0.04, 0.2]);
  tag.userData.noGhost = true;
  kit.part(under, [0, -0.45, 0.25], [0.4, 0, 0.2], 0);
  kit.part(top, [0, 0.45, -0.25], [-0.3, 0, 0.3], 1);
  kit.part(rim, [0.3, 0.3, 0], [0, 0.6, 0], 1.6);
  kit.part(tag, [0.2, 0.4, 0.1], [0, 0, 0], 2.2);

  // Air leaving the warm underside: molecules born under the flake that stream down and away.
  const J = kit.count(40, 16);
  const molMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const mols = new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.014, 6, 4)), molMat, J);
  mols.frustumCulled = false;
  kit.keep(mols);
  kit.solo(mols);
  mols.userData.noGhost = true;
  aim.add(mols);
  const seeds = Array.from({ length: J }, () => {
    const a = kit.rand() * Math.PI * 2;
    const r = Math.sqrt(kit.rand()) * 0.85 * R;
    const out = 0.2 + kit.rand() * 0.5;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, dx: Math.cos(a) * out, dz: Math.sin(a) * out };
  });
  const warm = new T.Color("#ffc896");
  const col = new T.Color();
  for (let j = 0; j < J; j++) mols.setColorAt(j, col.setRGB(0, 0, 0));
  const mm = new T.Matrix4();
  const qI = new T.Quaternion();
  const v = new T.Vector3();
  const one = new T.Vector3(1, 1, 1);

  // The Earth below and the air over it, both drawn round the eye.
  const C = new T.Vector3(0, -ER - H, 0);
  const shared = {
    uC: { value: C },
    uR: { value: ER },
    uSun: { value: sunDir.clone() },
    uTime: { value: 0 },
  };
  const domeGeo = kit.keep(new T.SphereGeometry(1, 48, 24));
  const groundMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform float uTime;
        ${RAY}
        ${NOISE}
        void main() {
          vec3 d = normalize(vWorld - cameraPosition);
          float t = ground(cameraPosition, d);
          if (t < 0.0) discard;
          vec3 n = normalize(cameraPosition + d * t - uC);
          vec3 s = normalize(uSun);
          // Sea and land at the scale of countries, and clouds tens of kilometres across.
          float land = smoothstep(0.5, 0.58, fbm(n * 18.0));
          float cloud = smoothstep(0.48, 0.78, fbm(n * 170.0 + vec3(uTime * 0.003, 0.0, 0.0)));
          vec3 base = mix(vec3(0.015, 0.05, 0.12), vec3(0.08, 0.085, 0.06), land);
          base = mix(base, vec3(0.8, 0.83, 0.88), cloud * 0.85);
          float lit = max(dot(n, s), 0.0);
          vec3 c = base * (0.04 + 1.25 * lit);
          // Toward the horizon the eye looks through more air, which hazes the ground blue.
          float graze = 1.0 - max(dot(n, -d), 0.0);
          float haze = clamp(graze * graze * graze * 1.15, 0.0, 1.0);
          c = mix(c, vec3(0.22, 0.42, 0.85) * (0.15 + 0.85 * lit), haze);
          gl_FragColor = vec4(c, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: shared,
      side: T.BackSide,
      depthWrite: false,
    }),
  );
  const airMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform float uHs;
        ${RAY}
        void main() {
          vec3 d = normalize(vWorld - cameraPosition);
          vec3 q = cameraPosition - uC;
          float b = dot(q, d);
          vec3 s = normalize(uSun);
          float toward = pow(max(dot(d, s), 0.0), 6.0);
          float t = ground(cameraPosition, d);
          vec3 c;
          if (t < 0.0) {
            // The lowest air the ray passes through: thick air seen edge-on glows blue over the
            // limb, and the thin air at the flake's height leaves the sky a deep, dark blue.
            float low = (b < 0.0 ? sqrt(max(dot(q, q) - b * b, 0.0)) : length(q)) - uR;
            float a = max(low, 0.0);
            c = vec3(0.3, 0.55, 1.0) * 1.5 * exp(-a / uHs)
              + vec3(0.012, 0.035, 0.11) * exp(-a / (uHs * 9.0));
            c *= 0.7 + 1.6 * toward;
          } else {
            vec3 n = normalize(q + d * t);
            float graze = 1.0 - max(dot(n, -d), 0.0);
            c = vec3(0.25, 0.45, 0.95) * 0.3 * graze * graze * graze * graze;
          }
          gl_FragColor = vec4(c, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: { ...shared, uHs: { value: HS } },
      side: T.BackSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const domes: THREE.Mesh[] = [];
  for (const [mat, order] of [
    [groundMat, -9],
    [airMat, -8],
  ] as [THREE.ShaderMaterial, number][]) {
    const dome = new T.Mesh(domeGeo, mat);
    dome.renderOrder = order;
    dome.frustumCulled = false;
    // Round the eye, inside the stage's star sky, which sits at half the far plane.
    dome.onBeforeRender = (_r, _s, cam) => {
      dome.position.copy(cam.position);
      dome.scale.setScalar((cam as THREE.PerspectiveCamera).far * 0.3);
      dome.updateMatrixWorld();
    };
    ctx.scene.add(dome);
    domes.push(dome);
  }

  const turn = phase();
  const drift = phase();
  return {
    root,
    size: R * 1.25,
    centre: [0, 0, 0],
    setting: "space",
    look,
    lookFar: 0.2,
    layout: {
      kind: "volume",
      spacing: 7,
      count: 520,
      jitter: 0.45,
      yaw: "random",
      height: [-3, 3],
      tumble: 0.45,
      scale: [0.75, 1.2],
    },
    update(time, _dt, run, p) {
      shared.uSun.value.copy(kit.sun);
      shared.uTime.value = time;
      // It lifts into the light as it starts to hover, then hangs there, bobbing a little.
      const rise = ramp(p, 0.14, 0.4);
      hover.position.y = mix(-0.35, 0, rise) + 0.04 * Math.sin(time * 0.6) * run;
      spin.rotation.y = turn(time, 0.22 * kit.speed) + p * 1.6;
      // The push from the underside grows as the Sun warms it.
      const c = drift(time, 0.45 * kit.speed * run) + 5 * p;
      const power = kit.fade * run;
      for (let j = 0; j < J; j++) {
        const sd = seeds[j] as (typeof seeds)[number];
        const f = mod(c + j / J, 1);
        const k = ramp(f, 0, 0.12) * (1 - ramp(f, 0.55, 1));
        v.set(sd.x + sd.dx * f, -0.05 - 0.95 * f, sd.z + sd.dz * f);
        mols.setMatrixAt(j, mm.compose(v, qI, one));
        mols.setColorAt(j, col.copy(warm).multiplyScalar(0.7 * k * power));
      }
      mols.instanceMatrix.needsUpdate = true;
      if (mols.instanceColor) mols.instanceColor.needsUpdate = true;
    },
    dispose() {
      for (const d of domes) ctx.scene.remove(d);
    },
  };
}
