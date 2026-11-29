/**
 * A relay lens in place of the telescope (act relay), one link of a chain that carries a beam
 * across the solar system. A light hoop braced by cables to a hub holds a film lens across it,
 * shimmering with the colours of a thin film and ringed faintly with the zones that focus it. The
 * hoop flies together and the film spreads out from the hub; then a wide beam arrives from far up
 * the line, the lens catches it in a disc of light, and a converging beam leaves the other side for
 * the next relay, which glints as the light reaches it. The fleet is the chain: relay after relay
 * along the beam's line, the light threading them.
 */
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, mix, ramp } from "./kit.ts";

/** The film's radius, the incoming beam's radius, and the distance to the next relay. */
const R = 4;
const BEAM = 2.4;
const NEXT = 30;
const IN = 60;

/** Vertex shader shared by the film and the beams: local position, view normal and view ray. */
const VERT = /* glsl */ `
  ${VERT_HEAD}
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vP = position;
    ${LOCAL}
    vec3 nrm = normal;
    #ifdef USE_INSTANCING
    nrm = mat3(instanceMatrix) * nrm;
    #endif
    vN = normalize(mat3(modelViewMatrix) * nrm);
    vec4 mv = modelViewMatrix * local;
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
    ${VERT_TAIL}
  }`;

export default function relay(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const lens = kit.group(root);

  // The hoop, in eight arcs that fly in from all round, with four station-keeping pods.
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const arc = kit.mesh(
      kit.keep(new T.TorusGeometry(R + 0.08, 0.1, 10, kit.seg(32, 12), Math.PI / 4)),
      m.alu,
      lens,
      [0, 0, 0],
      [0, 0, a],
    );
    const mid = a + Math.PI / 8;
    kit.part(arc, [Math.cos(mid) * 0.8, Math.sin(mid) * 0.8, 0.4], [0, 0, 0.3], k * 0.25);
  }
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const pod = kit.group(lens, [Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2), 0], [0, 0, a]);
    kit.mesh(kit.box(0.34, 0.22, 0.3, 0.04), m.paint, pod);
    kit.mesh(kit.box(0.02, 0.18, 0.26), m.dark, pod, [0.17, 0, 0]);
    kit.mesh(new T.SphereGeometry(0.04, 10, 8), m.accent, pod, [0.12, 0, 0.16]);
    kit.part(pod, [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.3], [0, 0, 0.5], 2 + k * 0.2);
  }
  // Cables from the hoop to a hub, which keep the film flat.
  const cables = kit.group(lens);
  const cable = kit.cyl(0.012, 0.012, R - 0.25, 6);
  cable.translate(0, (R - 0.25) / 2 + 0.25, 0);
  for (let k = 0; k < 16; k++)
    kit.mesh(cable, m.steel, cables, [0, 0, 0.02], [0, 0, (k * Math.PI) / 8]);
  kit.mesh(kit.cyl(0.26, 0.26, 0.14, 24), m.dark, cables, [0, 0, 0], [Math.PI / 2, 0, 0]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.26, 0.015, 6, kit.seg(24))),
    m.strip,
    cables,
    [0, 0, 0.075],
  );
  kit.part(cables, [0, 0, 1.2], [0, 0, 0.6], 3);

  // The film: thin-film colours that shift with the angle of view, the lens's focusing zones, and
  // the disc of light where the beam lands.
  const film = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uCatch: { value: 0 },
    cColour: { value: kit.accent.clone() },
  };
  const filmMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform float uTime;
        uniform float uOn;
        uniform float uCatch;
        uniform vec3 cColour;
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        void main() {
          float d = length(vP.xy);
          float r = d / ${R.toFixed(1)};
          float facing = abs(dot(normalize(vN), normalize(vV)));
          float th = r * 2.6 + 0.3 * sin(vP.x * 0.9 + uTime * 0.6) * sin(vP.y * 0.7 - uTime * 0.45)
            + (1.0 - facing) * 1.4;
          vec3 tint = 0.5 + 0.5 * cos(6.2832 * (th + vec3(0.0, 0.33, 0.67)));
          float zone = 0.5 + 0.5 * cos(r * r * 70.0);
          vec3 c = tint * (0.1 + 0.25 * (1.0 - facing)) * (0.75 + 0.25 * zone);
          float land = (1.0 - smoothstep(${(BEAM * 0.55).toFixed(2)}, ${BEAM.toFixed(2)}, d)) * uCatch;
          float e = d - ${BEAM.toFixed(2)};
          float rim = exp(-e * e * 8.0) * uCatch;
          c += cColour * (0.22 * land + 0.3 * rim);
          float edge = 1.0 - smoothstep(${(R * 0.97).toFixed(2)}, ${R.toFixed(2)}, d);
          gl_FragColor = vec4(c * uOn * edge, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: film,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  );
  const sheet = kit.mesh(kit.keep(new T.CircleGeometry(R, kit.seg(96, 40))), filmMat, lens);
  sheet.userData.noGhost = true;
  kit.live(sheet);

  // The beams: a wide one arriving, a converging one leaving, and later a thread down the chain.
  const beamMat = (u: Record<string, { value: unknown }>) =>
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uTime;
          uniform float uOn;
          uniform float uZ0;
          uniform float uFront;
          uniform float uFar;
          uniform float uGain;
          uniform vec3 cColour;
          varying vec3 vN;
          varying vec3 vV;
          varying vec3 vP;
          void main() {
            float z = vP.z + uZ0;
            float facing = abs(dot(normalize(vN), normalize(vV)));
            float head = 1.0 - smoothstep(uFront - 1.5, uFront + 0.5, z);
            float far = 1.0 - smoothstep(uFar * 0.4, uFar, abs(z));
            float flow = 0.7 + 0.3 * sin(z * 0.7 - uTime * 3.0);
            gl_FragColor = vec4(cColour * uGain * facing * head * far * flow * uOn, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
  const light = kit.accent.clone().lerp(new T.Color("#ffffff"), 0.35);
  const beamU = (z0: number, far: number, gain: number) => ({
    uTime: { value: 0 },
    uOn: { value: 0 },
    uZ0: { value: z0 },
    uFront: { value: -1e4 },
    uFar: { value: far },
    uGain: { value: gain },
    cColour: { value: light.clone() },
  });
  const inU = beamU(-IN / 2, IN, 0.16);
  const inGeo = kit.keep(new T.CylinderGeometry(BEAM, BEAM, IN, kit.seg(40, 16), 1, true));
  inGeo.rotateX(Math.PI / 2);
  const inBeam = kit.mesh(inGeo, beamMat(inU), root, [0, 0, -IN / 2]);
  const outU = beamU(NEXT / 2, NEXT * 3, 0.24);
  // After rotating, the cylinder's top is its far end: wide at the lens, narrow at the next relay.
  const outGeo = kit.keep(new T.CylinderGeometry(0.3, BEAM, NEXT, kit.seg(40, 16), 1, true));
  outGeo.rotateX(Math.PI / 2);
  const outBeam = kit.mesh(outGeo, beamMat(outU), root, [0, 0, NEXT / 2]);
  const CHAIN = NEXT * 12;
  const chainU = beamU(0, CHAIN, 0.3);
  const chainGeo = kit.keep(new T.CylinderGeometry(0.5, 0.5, 2 * CHAIN, 12, 1, true));
  chainGeo.rotateX(Math.PI / 2);
  const chain = kit.mesh(chainGeo, beamMat(chainU), root);
  chainU.uFront.value = 1e4;
  const beams = [inU, outU, chainU];
  for (const o of [inBeam, outBeam, chain]) {
    kit.solo(o);
    o.userData.noGhost = true;
    o.frustumCulled = false;
  }
  const next = kit.glow(light.clone(), 2.2, root, [0, 0, NEXT], 0);
  const caught = kit.glow(kit.accent.clone(), 3.0, root, [0, 0, 0.05], 0);
  for (const o of [next, caught]) {
    kit.solo(o);
    o.userData.noGhost = true;
  }

  return {
    root,
    size: R + 0.35,
    centre: [0, 0, 0],
    setting: "space",
    // From the outgoing side, a little off the beam's line: the film shows broad, and the chain
    // runs across the far shot.
    look: [2.37, 0.28],
    lookFar: 0.3,
    layout: { kind: "line", spacing: NEXT, count: 16, jitter: 0, yaw: "same", axis: [0, 0, 1] },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      const t = time * kit.speed + p * 4;
      // The film waits folded small at the hub, then spreads to the hoop as the hoop closes and
      // the beam comes in. It spreads over a long stretch: the film is most of the frame, so a
      // quick spread would change the whole picture in one step.
      sheet.scale.setScalar(mix(0.22, 1, ramp(p, 0.02, 0.38)));
      film.uTime.value = t;
      film.uOn.value = kit.fade;
      // The beam comes down the line, lands, and is passed on.
      const arrive = ramp(p, 0.24, 0.38);
      inU.uFront.value = mix(-IN, 0.5, arrive);
      inU.uOn.value = power * ramp(p, 0.24, 0.27);
      const catchUp = ramp(p, 0.35, 0.41);
      film.uCatch.value = catchUp * (0.85 + 0.15 * Math.sin(t * 2.3));
      caught.material.opacity = 0.32 * power * catchUp;
      outU.uFront.value = mix(0, NEXT + 1, ramp(p, 0.38, 0.5));
      outU.uOn.value = power * ramp(p, 0.37, 0.4);
      next.material.opacity = 0.8 * kit.fade * ramp(p, 0.47, 0.53);
      chainU.uOn.value = kit.fade * ramp(p, 0.55, 0.8);
      for (const u of beams) u.uTime.value = t;
    },
  };
}
