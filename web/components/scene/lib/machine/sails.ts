/**
 * What two sail acts add round the sail. For foil freight, the asteroid belt the sheet sails in
 * from: rocks tumbling as they fall away behind it. For a glint link, the laser that calls the
 * collector from far off and the answer it glints back: a beam with its pulses running in, a spot
 * that flickers where it lands on the film, and a second beam carrying the reply in flashes.
 */
import type * as THREE from "three";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, ramp } from "./kit.ts";

export interface Extra {
  update(time: number, run: number, p: number): void;
}

const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Rocks of the belt, drifting away behind the sail as it sails in. */
export function belt(kit: Kit, root: THREE.Object3D): Extra {
  const { T } = kit;
  const N = kit.count(48, 18);
  const geo = kit.keep(new T.IcosahedronGeometry(1, 1));
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k =
      0.75 + 0.35 * Math.sin(v.x * 3.1 + 1.3) * Math.cos(v.y * 2.7) + 0.12 * Math.sin(v.z * 7);
    pos.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
  }
  geo.computeVertexNormals();
  const mat = kit.std({ color: "#6d655c", roughness: 0.92, metalness: 0.1, flatShading: true });
  const rocks = kit.keep(new T.InstancedMesh(geo, mat, N));
  rocks.frustumCulled = false;
  kit.solo(rocks);
  rocks.userData.noGhost = true;
  root.add(rocks);
  // Away from the opening camera, so the belt lies behind the sail and falls away from it.
  const away = new T.Vector3(-0.66, -0.08, -0.75).normalize();
  const side = new T.Vector3().crossVectors(away, new T.Vector3(0, 1, 0)).normalize();
  const rock = Array.from({ length: N }, () => ({
    u: kit.rand(),
    across: (kit.rand() * 2 - 1) * 26,
    up: (kit.rand() * 2 - 1) * 5,
    size: 0.25 + kit.rand() ** 2 * 1.1,
    axis: new T.Vector3(kit.rand() - 0.5, kit.rand() - 0.5, kit.rand() - 0.5).normalize(),
    spin: 0.3 + kit.rand(),
  }));
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const s = new T.Vector3();
  return {
    update(time, run, p) {
      const flow = time * 0.004 * kit.speed * (0.3 + 0.7 * run) + p * 0.55;
      for (let i = 0; i < N; i++) {
        const r = rock[i] as (typeof rock)[number];
        const u = mod(r.u + flow, 1);
        // Near the sail they grow out of the dark; far off they shrink away.
        const k = ramp(u, 0, 0.12) * (1 - ramp(u, 0.82, 1));
        v
          .copy(away)
          .multiplyScalar(10 + 50 * u)
          .addScaledVector(side, r.across).y += r.up;
        q.setFromAxisAngle(r.axis, (flow * 40 + i) * r.spin);
        s.setScalar(Math.max(1e-4, r.size * k));
        rocks.setMatrixAt(i, m.compose(v, q, s));
      }
      rocks.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The laser link: a call coming in, a flicker where it lands, and the glinted reply going out. */
export function laserLink(kit: Kit, root: THREE.Object3D, frame: THREE.Object3D): Extra {
  const { T } = kit;
  frame.updateMatrixWorld(true);
  const hit = new T.Vector3(1.5, 0.04, 0.7).applyMatrix4(frame.matrixWorld);
  const station = new T.Vector3(-16, 6, -18);
  const answerTo = station.clone().add(new T.Vector3(0.2, 0.45, 0.2));
  const geo = kit.cyl(0.035, 0.035, 1, 8, true);
  geo.translate(0, 0.5, 0);
  const beam = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    colour: THREE.Color,
    near: number,
    seed: number,
  ) => {
    const len = from.distanceTo(to);
    const u = {
      uHead: { value: 0 },
      uTime: { value: 0 },
      uOn: { value: 0 },
      uLen: { value: len },
      uNear: { value: near },
      uSeed: { value: seed },
      cColour: { value: colour },
    };
    const mat = kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uHead;
          uniform float uTime;
          uniform float uOn;
          uniform float uLen;
          uniform float uNear;
          uniform float uSeed;
          uniform vec3 cColour;
          varying vec2 vUv;
          void main() {
            float a = vUv.y;
            if (a > uHead) discard;
            // Pulses of the message, a bit per half unit of the beam, running from start to end.
            float s = a * uLen * 2.0 - uTime;
            float n = floor(s);
            float bit = step(0.4, fract(sin(n * 12.9898 + uSeed) * 43758.5453));
            float f = fract(s);
            float pulse = bit * smoothstep(0.0, 0.15, f) * (1.0 - smoothstep(0.55, 0.8, f));
            float tip = 1.0 - smoothstep(uHead - 0.02, uHead, a);
            float fade = mix(1.0 - 0.6 * a, 0.4 + 0.6 * a, uNear);
            gl_FragColor = vec4(cColour * (0.16 + 0.84 * pulse) * tip * fade * uOn, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
    const mesh = kit.mesh(geo, mat, root, [from.x, from.y, from.z]);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    mesh.scale.set(1, len, 1);
    mesh.frustumCulled = false;
    kit.solo(mesh);
    mesh.userData.noGhost = true;
    return u;
  };
  const call = beam(station, hit, kit.accent.clone().multiplyScalar(1.4), 1, 0);
  const reply = beam(
    hit,
    answerTo,
    new T.Color("#ffffff").lerp(kit.accent, 0.3).multiplyScalar(1.5),
    0,
    3.7,
  );
  const spot = kit.glow(
    new T.Color("#ffffff").lerp(kit.accent, 0.4),
    0.7,
    root,
    [hit.x, hit.y, hit.z],
    0,
  );
  const source = kit.glow(kit.accent.clone(), 1.6, root, [station.x, station.y, station.z], 0);
  for (const o of [spot, source]) {
    kit.solo(o);
    o.userData.noGhost = true;
  }
  /** The reply's bit leaving the film now, as the shader draws it at the beam's start. */
  const bitAt = (t: number) => {
    const s = -t;
    const n = Math.floor(s);
    const x = Math.sin(n * 12.9898 + 3.7) * 43758.5453;
    const on = x - Math.floor(x) >= 0.4 ? 1 : 0;
    const f = s - n;
    return on * ramp(f, 0, 0.15) * (1 - ramp(f, 0.55, 0.8));
  };
  return {
    update(time, run, p) {
      const t = time * 2.4 * kit.speed + p * 30;
      const power = kit.fade * (0.3 + 0.7 * run);
      // The call reaches out from the station and lands; the reply follows once it has.
      call.uHead.value = ramp(p, 0.38, 0.47);
      call.uOn.value = power * ramp(p, 0.37, 0.41);
      call.uTime.value = t;
      reply.uHead.value = ramp(p, 0.5, 0.62);
      reply.uOn.value = power * ramp(p, 0.49, 0.53);
      reply.uTime.value = t;
      source.material.opacity = 0.7 * power * ramp(p, 0.34, 0.4);
      const landed = ramp(p, 0.45, 0.48);
      const flicker = 0.6 + 0.4 * Math.sin(t * 2.3) * Math.sin(t * 3.7 + 1);
      const glint = bitAt(t) * ramp(p, 0.5, 0.53);
      spot.material.opacity = power * Math.min(1, 0.45 * landed * flicker + 0.9 * glint);
      spot.scale.setScalar(0.5 + 0.7 * glint);
    },
  };
}
