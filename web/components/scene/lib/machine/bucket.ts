/**
 * A photon bucket in place of the telescope (act bucket): a vast, shallow parabolic membrane of
 * silvered film held flat by a light hoop, and one small detector at its focus on three struts,
 * shaded from the Sun and cooled by a radiator. The hoop flies together and the film spreads from
 * its hub; the detector cools to a frost blue; then a faint laser signal arrives from far off, a
 * train of pulses wider than the bucket. Each pulse sweeps across the film from rim to centre and
 * leaves it as a narrowing cone, and every point of a parabola sends its light the same distance
 * to the focus, so each pulse lands on the detector all at once, as one blink. The fleet is a web
 * of buckets through space, each turned toward its own sender.
 */
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, mix, phase, ramp } from "./kit.ts";

/** The film's radius and focal length, the length of signal drawn arriving, and pulse spacing. */
const R = 4;
const F = 6;
const SAG = (R * R) / (4 * F);
const IN = 70;
const SP = 2.6;

/** Local position, view normal and view ray, as relay.ts passes them. */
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

/** Where the pulses are: bright at each multiple of the spacing, counted as distance still to go. */
const PULSE = /* glsl */ `
  float pulseAt(float ell) {
    float f = fract((ell + uFlow) / ${SP.toFixed(2)});
    float d = min(f, 1.0 - f);
    return exp(-d * d * 220.0);
  }`;

export default function bucket(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const [az0, el0] = [0.5, 0.2];
  const dir = (a: number, e: number) =>
    new T.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  // The bucket's axis, toward its sender, and the Sun as the stage will place it (stage.ts). It
  // tilts up steeply enough that the camera's path never passes inside the incoming beam.
  const axis = dir(az0 + 0.7, 0.55);
  const sunW = dir(az0 - 0.95, 0.35);
  const frame = kit.group(root);
  frame.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis);
  const sun = sunW.clone().applyQuaternion(frame.quaternion.clone().invert());

  // The hoop, in eight arcs, and the hub behind the film with the cords that keep it in shape.
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const arc = kit.mesh(
      kit
        .keep(new T.TorusGeometry(R + 0.06, 0.07, 8, kit.seg(28, 10), Math.PI / 4))
        .rotateX(Math.PI / 2),
      m.alu,
      frame,
      [0, SAG, 0],
      [0, -a, 0],
    );
    const mid = a + Math.PI / 8;
    kit.part(arc, [Math.cos(mid) * 0.5, 0.4, Math.sin(mid) * 0.5], [0, 0.2, 0], k * 0.25);
  }
  const hub = kit.group(frame);
  kit.mesh(kit.cyl(0.32, 0.32, 0.16, 24), m.dark, hub, [0, -0.08, 0]);
  kit.mesh(kit.cyl(0.18, 0.24, 0.9, 20), m.paint, hub, [0, -0.6, 0]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.33, 0.015, 6, kit.seg(24))).rotateX(Math.PI / 2),
    m.strip,
    hub,
    [0, 0, 0],
  );
  const cord = kit.cyl(0.01, 0.01, 1, 4);
  const back = new T.Vector3(0, -1.05, 0);
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    const rim = new T.Vector3(Math.cos(a) * R, SAG, Math.sin(a) * R);
    const len = rim.distanceTo(back);
    const c = kit.mesh(cord, m.steel, hub);
    c.position.copy(rim).add(back).multiplyScalar(0.5);
    c.scale.y = len;
    c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), rim.clone().sub(back).normalize());
  }
  kit.part(hub, [0, -1.2, 0], [0, 0.5, 0], 2.1);

  // The film: silvered, with faint gores and seams, and the light of each pulse sweeping across it.
  const flowU = {
    uFlow: { value: 0 },
    uFront: { value: 1e4 },
    uOn: { value: 0 },
    cColour: { value: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.35) },
  };
  const filmU = { ...flowU, uSunV: { value: new T.Vector3(0, 1, 0) } };
  const filmMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform float uFlow;
        uniform float uFront;
        uniform float uOn;
        uniform vec3 cColour;
        uniform vec3 uSunV;
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        ${PULSE}
        void main() {
          vec3 vv = normalize(vV);
          vec3 n = normalize(vN);
          n = faceforward(n, -vv, n);
          float facing = clamp(dot(n, vv), 0.0, 1.0);
          vec3 refl = reflect(-vv, n);
          float spec = pow(max(dot(refl, uSunV), 0.0), 24.0);
          float r = length(vP.xz) / ${R.toFixed(1)};
          float ang = atan(vP.z, vP.x);
          float seam = smoothstep(0.985, 1.0, cos(ang * 12.0)) * 0.35
            + smoothstep(0.97, 1.0, cos(r * 31.4)) * 0.18;
          vec3 silver = vec3(0.64, 0.68, 0.74) * (0.2 + 0.34 * (1.0 - facing) + 0.08 * r)
            + vec3(1.0, 0.96, 0.9) * spec * 1.1;
          silver *= 1.0 - seam;
          // The pulse meets the film where the distance still to go is its height plus F.
          float ell = vP.y + ${F.toFixed(1)};
          float lit = pulseAt(ell) * smoothstep(uFront, uFront + 1.0, ell);
          gl_FragColor = vec4(silver + cColour * lit * 0.4 * uOn, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: filmU,
      side: T.DoubleSide,
    }),
  );
  const profile: [number, number][] = [];
  const RINGS = kit.seg(28, 12);
  for (let i = 0; i <= RINGS; i++) {
    const rr = (R * i) / RINGS;
    profile.push([Math.max(1e-3, rr), (rr * rr) / (4 * F)]);
  }
  const filmRig = kit.group(frame);
  const film = kit.mesh(kit.lathe(profile, 96), filmMat, filmRig);
  film.userData.noGhost = true;
  kit.live(film);

  // Three struts from the hoop to the focus, and the detector on them.
  const struts = kit.group(frame);
  const focus = new T.Vector3(0, F, 0);
  for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
    const foot = new T.Vector3(Math.cos(a) * (R + 0.06), SAG, Math.sin(a) * (R + 0.06));
    const s = kit.mesh(kit.cyl(0.03, 0.03, 1, 8), m.alu, struts);
    s.position.copy(foot).add(focus).multiplyScalar(0.5);
    s.scale.y = foot.distanceTo(focus) - 0.25;
    s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), focus.clone().sub(foot).normalize());
  }
  kit.part(struts, [0, 0.9, 0], [0, 0.3, 0], 3);
  const detRig = kit.group(frame, [0, F, 0]);
  const det = kit.group(detRig);
  kit.mesh(kit.cyl(0.2, 0.2, 0.34, 24), m.paint, det, [0, 0.05, 0]);
  kit.mesh(kit.cyl(0.21, 0.21, 0.04, 24), m.dark, det, [0, -0.13, 0]);
  const cold = new T.Color("#bfe6ff");
  const faceMat = kit.std({
    color: "#0a1220",
    emissive: cold,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  kit.mesh(kit.cyl(0.13, 0.13, 0.01, 24), faceMat, det, [0, -0.155, 0]);
  // The radiator, edge-on to the Sun, and the shade that keeps the Sun off the detector.
  const radMat = kit.std({
    color: "#d9e4ee",
    emissive: cold,
    emissiveIntensity: 0,
    roughness: 0.4,
    metalness: 0.2,
  });
  const rad = kit.group(det, [0, 0.36, 0]);
  rad.quaternion.setFromUnitVectors(
    new T.Vector3(0, 0, 1),
    new T.Vector3(sun.x, 0, sun.z).normalize(),
  );
  kit.mesh(kit.box(0.04, 0.5, 0.7, 0.01), radMat, rad, [0, 0, 0]);
  kit.mesh(kit.cyl(0.03, 0.03, 0.2, 8), m.alu, det, [0, 0.27, 0]);
  const shade = kit.group(det, [sun.x * 0.62, sun.y * 0.62 + 0.05, sun.z * 0.62]);
  shade.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), sun);
  const shadeMat = kit.std({
    color: "#e9edf2",
    roughness: 0.45,
    metalness: 0.1,
    side: T.DoubleSide,
  });
  kit.mesh(kit.keep(new T.CircleGeometry(0.6, kit.seg(32))), shadeMat, shade);
  kit
    .mesh(kit.cyl(0.02, 0.02, 0.62, 6), m.alu, det, [
      sun.x * 0.31,
      sun.y * 0.31 + 0.05,
      sun.z * 0.31,
    ])
    .quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), sun);
  kit.part(detRig, [0, 1.0, 0.3], [0.4, 0, 0.3], 4);
  const blink = kit.glow(cold.clone(), 1.1, det, [0, -0.2, 0], 0);
  kit.solo(blink);
  blink.userData.noGhost = true;

  // The signal: the wide train arriving, and the cone it leaves the film in, both drawn by the
  // distance their light still has to go to the detector.
  const beamMat = (ellOf: string, gain: string) =>
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uFlow;
          uniform float uFront;
          uniform float uOn;
          uniform vec3 cColour;
          varying vec3 vN;
          varying vec3 vV;
          varying vec3 vP;
          ${PULSE}
          void main() {
            float facing = abs(dot(normalize(vN), normalize(vV)));
            float ell = ${ellOf};
            float head = smoothstep(uFront, uFront + 1.5, ell);
            float far = 1.0 - smoothstep(${(IN * 0.45).toFixed(1)}, ${(IN + F).toFixed(1)}, ell);
            float k = (0.1 + pulseAt(ell)) * head * far * facing * (${gain});
            gl_FragColor = vec4(cColour * k * uOn, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: flowU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
  // Arriving: everywhere above the film, the distance to go is the height plus F.
  const inGeo = kit.keep(new T.CylinderGeometry(R * 0.98, R * 0.98, IN, kit.seg(48, 16), 1, true));
  inGeo.translate(0, SAG + IN / 2, 0);
  const inBeam = kit.mesh(inGeo, beamMat(`vP.y + ${F.toFixed(1)}`, "0.13"), frame);
  // Leaving: the distance to go is the distance to the focus; it brightens as it narrows.
  const outGeo = kit.keep(
    new T.CylinderGeometry(0.04, R * 0.98, F - SAG, kit.seg(48, 16), 1, true),
  );
  outGeo.translate(0, (F + SAG) / 2, 0);
  const outBeam = kit.mesh(
    outGeo,
    beamMat(
      `length(vP - vec3(0.0, ${F.toFixed(1)}, 0.0))`,
      `0.22 + 0.5 * (1.0 - clamp(ell / ${(F + 0.5).toFixed(1)}, 0.0, 1.0))`,
    ),
    frame,
  );
  for (const o of [inBeam, outBeam]) {
    kit.solo(o);
    o.userData.noGhost = true;
    o.frustumCulled = false;
  }

  const clock = phase();
  const sunV = new T.Vector3();
  const centre = axis.clone().multiplyScalar(2.4);
  return {
    root,
    size: 4.7,
    centre: [centre.x, centre.y, centre.z],
    setting: "space",
    look: [az0, el0],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 26,
      count: 140,
      jitter: 0.3,
      yaw: "random",
      height: [-14, 14],
      tumble: 0.35,
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The film spreads out from the hub over a long stretch, as the hoop closes and the detector
      // comes in: it is most of the frame, and a quick spread would change the whole picture at once.
      const spread = mix(0.2, 1, ramp(p, 0.02, 0.4));
      filmRig.scale.setScalar(spread);
      sunV.copy(kit.sun).transformDirection(kit.ctx.camera.matrixWorldInverse);
      filmU.uSunV.value.copy(sunV);
      // The detector cools, then the signal comes in from far off, reaches the film and the focus.
      const cool = ramp(p, 0.26, 0.4);
      radMat.emissiveIntensity = 0.25 * cool * kit.fade;
      const flow = clock(time, 3.2 * kit.speed * run) + 40 * p;
      flowU.uFlow.value = flow;
      const front = mix(IN + F, -2, ramp(p, 0.36, 0.52));
      flowU.uFront.value = front;
      flowU.uOn.value = power * ramp(p, 0.35, 0.38);
      // Every pulse reaches the focus at once, so the detector blinks as each arrives.
      const since = flow / SP - Math.floor(flow / SP);
      const landed = ramp(-front, 0, 2);
      const flash = Math.exp(-since * 5) * landed;
      faceMat.emissiveIntensity = (0.35 * cool + 2.2 * flash) * kit.fade;
      blink.material.opacity = (0.12 * cool + 0.55 * flash) * power;
    },
  };
}
