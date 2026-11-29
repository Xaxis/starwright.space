/**
 * A draw tower in space in place of the sail (act ribbon), for glass drawn into ribbon in orbit.
 * A slab of glass hangs from a feed clamp in a light truss; its lower end sits in a furnace whose
 * inner walls glow as it heats. The slab softens and necks down below the furnace into a thin
 * ribbon that tractor rollers draw away: white hot at the neck, cooling to the record's colour as it
 * streams out and curves off into space, glints running down it. The clamp lowers the slab as it is
 * used. The fleet is towers spread through space, each with its own ribbon.
 */
import type * as THREE from "three";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, phase, ramp } from "./kit.ts";

/** The furnace's height, the slab's size, and the ribbon's width and length. */
const HEAT_Y = 0.35;
const SLAB_W = 1.0;
const SLAB_H = 1.7;
const SLAB_D = 0.22;
const RIB_W = 0.46;
const RIB_LEN = 34;

export default function ribbon(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();

  // The truss: four posts, a top plate, rings at the furnace and the rollers.
  const truss = kit.group(root);
  for (const [x, z] of [
    [-0.75, -0.42],
    [0.75, -0.42],
    [-0.75, 0.42],
    [0.75, 0.42],
  ] as [number, number][])
    kit.mesh(kit.box(0.06, 4.2, 0.06), m.alu, truss, [x, 0.95, z]);
  kit.mesh(kit.box(1.7, 0.08, 1.0, 0.02), m.dark, truss, [0, 3.05, 0]);
  // The bottom plate is split so the ribbon passes between its halves.
  for (const z of [-0.3, 0.3])
    kit.mesh(kit.box(1.7, 0.06, 0.4, 0.02), m.dark, truss, [0, -1.15, z]);
  kit.mesh(kit.box(1.72, 0.02, 0.02), m.strip, truss, [0, -1.12, 0.5]);
  kit.part(truss, [0, 0, -0.6], [0, 0, 0], 0);

  // The feed: a clamp that lowers the slab as the furnace uses it.
  const feed = kit.group(root, [0, 0, 0]);
  kit.live(feed);
  const clamp = kit.group(feed, [0, HEAT_Y + SLAB_H + 0.08, 0]);
  kit.mesh(kit.box(1.2, 0.14, 0.4, 0.03), m.paint, clamp);
  kit.mesh(kit.cyl(0.04, 0.04, 0.9, 12), m.steel, clamp, [0, 0.5, 0]);
  // The slab: clear glass above, glowing toward its lower end.
  const heat = kit.canvas(
    8,
    128,
    (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, "#000000");
      grad.addColorStop(0.55, "#000000");
      grad.addColorStop(0.82, "#a8360c");
      grad.addColorStop(1, "#ffd29a");
      g.fillStyle = grad;
      g.fillRect(0, 0, 8, 128);
    },
    true,
  );
  const slabMat = kit.std({
    color: "#9cc6d8",
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.75,
    emissive: "#ffffff",
    emissiveMap: heat,
    emissiveIntensity: 0,
  });
  const slabGeo = kit.box(SLAB_W, SLAB_H, SLAB_D);
  slabGeo.translate(0, SLAB_H / 2, 0);
  const slab = kit.mesh(slabGeo, slabMat, feed, [0, HEAT_Y, 0]);
  kit.live(slab);
  kit.part(feed, [0.9, 0.25, 0], [0, 0, 0.3], 2);

  // The furnace round the slab's foot, its inner walls glowing.
  const furnace = kit.group(root, [0, HEAT_Y + 0.12, 0]);
  const wallMat = kit.std({ color: "#1c1e22", roughness: 0.7, metalness: 0.3 });
  const hotMat = kit.std({ color: "#111111", emissive: "#ff7a2a", emissiveIntensity: 0 });
  for (const z of [-0.26, 0.26]) {
    kit.mesh(kit.box(1.5, 0.5, 0.12, 0.02), wallMat, furnace, [0, 0, z]);
    kit.mesh(kit.box(1.3, 0.36, 0.01), hotMat, furnace, [0, 0, z * 0.74]);
  }
  for (const x of [-0.69, 0.69])
    kit.mesh(kit.box(0.12, 0.5, 0.64, 0.02), wallMat, furnace, [x, 0, 0]);
  kit.part(furnace, [0, 0, 0.9], [0, 0, 0], 1);

  // The neck: from the slab's section down to the ribbon's, eased so it reads as glass flowing.
  const RINGS = 10;
  const neckPos: number[] = [];
  const neckIdx: number[] = [];
  const NECK = 0.62;
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS;
    const k = t * t * (3 - 2 * t);
    const hx = (SLAB_W / 2) * (1 - k) + (RIB_W / 2) * k;
    const hz = (SLAB_D / 2) * (1 - k) ** 1.5 + 0.006;
    const y = HEAT_Y - NECK * t;
    neckPos.push(-hx, y, -hz, hx, y, -hz, hx, y, hz, -hx, y, hz);
    if (i < RINGS)
      for (let c = 0; c < 4; c++) {
        const a = i * 4 + c;
        const b = i * 4 + ((c + 1) % 4);
        neckIdx.push(a, b, a + 4, b, b + 4, a + 4);
      }
  }
  const neckGeo = kit.keep(new T.BufferGeometry());
  neckGeo.setAttribute("position", new T.Float32BufferAttribute(neckPos, 3));
  neckGeo.setIndex(neckIdx);
  neckGeo.computeVertexNormals();
  const neckMat = kit.std({
    color: "#2a1a10",
    emissive: "#ffb070",
    emissiveIntensity: 0,
    roughness: 0.2,
    side: T.DoubleSide,
  });
  const neck = kit.mesh(neckGeo, neckMat, root);
  neck.userData.noGhost = true;
  kit.live(neck);

  // The tractor rollers that draw the ribbon, turning against each other.
  const rollers = kit.group(root, [0, HEAT_Y - NECK - 0.35, 0]);
  const rolls: THREE.Group[] = [];
  for (const z of [-0.075, 0.075]) {
    const r = kit.group(rollers, [0, 0, z]);
    kit.spinner(r, "x");
    kit.mesh(kit.cyl(0.065, 0.065, RIB_W + 0.24, 20), m.rubber, r, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (const x of [-(RIB_W / 2 + 0.14), RIB_W / 2 + 0.14])
      kit.mesh(kit.cyl(0.08, 0.08, 0.04, 16), m.steel, r, [x, 0, 0], [0, 0, Math.PI / 2]);
    kit.mesh(kit.box(RIB_W + 0.2, 0.02, 0.02), m.alu, r, [0, 0.062, 0]);
    rolls.push(r);
  }
  for (const x of [-0.42, 0.42]) kit.mesh(kit.box(0.04, 0.24, 0.3), m.dark, rollers, [x, 0, 0]);
  kit.part(rollers, [0, -0.6, 0.4], [0, 0, 0], 3);

  // The ribbon: a strip along a curve from the neck down and away, drawn by a shader so its glints
  // run along it and its leading end can grow.
  const path = new T.CatmullRomCurve3(
    [
      [0, HEAT_Y - NECK, 0],
      [0, -1.6, 0],
      [0, -3.2, -0.4],
      [-2.6, -6.5, -3.4],
      [-9, -10, -10],
      [-18, -12.5, -19],
    ].map(([x, y, z]) => new T.Vector3(x, y, z)),
    false,
    "catmullrom",
    0.3,
  );
  const S = kit.seg(160, 60);
  const rp = new Float32Array((S + 1) * 2 * 3);
  const ruv = new Float32Array((S + 1) * 2 * 2);
  const ridx: number[] = [];
  const pt = new T.Vector3();
  const tan = new T.Vector3();
  const wide = new T.Vector3();
  const Z = new T.Vector3(0, 0, 1);
  for (let i = 0; i <= S; i++) {
    const u = i / S;
    path.getPointAt(u, pt);
    path.getTangentAt(u, tan);
    wide
      .crossVectors(tan, Z)
      .normalize()
      .multiplyScalar(RIB_W / 2);
    rp.set(
      [pt.x - wide.x, pt.y - wide.y, pt.z - wide.z, pt.x + wide.x, pt.y + wide.y, pt.z + wide.z],
      i * 6,
    );
    ruv.set([0, u, 1, u], i * 4);
    if (i < S) ridx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const ribGeo = kit.keep(new T.BufferGeometry());
  ribGeo.setAttribute("position", new T.BufferAttribute(rp, 3));
  ribGeo.setAttribute("uv", new T.BufferAttribute(ruv, 2));
  ribGeo.setIndex(ridx);
  const rib = {
    uLen: { value: 0 },
    uFlow: { value: 0 },
    uOn: { value: 0 },
    cHot: { value: new T.Color("#ffd8a8").multiplyScalar(2.2) },
    cCool: { value: kit.accent.clone().multiplyScalar(0.7) },
  };
  const ribMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        varying vec2 vUv;
        void main() {
          vUv = uv;
          ${LOCAL}
          gl_Position = projectionMatrix * modelViewMatrix * local;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform float uLen;
        uniform float uFlow;
        uniform float uOn;
        uniform vec3 cHot;
        uniform vec3 cCool;
        varying vec2 vUv;
        void main() {
          float a = vUv.y;
          if (a > uLen) discard;
          // White hot at the neck, cooling along the first stretch to the record's colour.
          float cool = smoothstep(0.0, 0.12, a);
          vec3 c = mix(cHot, cCool, cool);
          // Glints sliding down the ribbon, and its edges catching the light.
          float g = fract(a * ${(RIB_LEN / 1.6).toFixed(1)} - uFlow);
          float glint = smoothstep(0.0, 0.08, g) * (1.0 - smoothstep(0.08, 0.32, g));
          float edge = abs(vUv.x - 0.5) * 2.0;
          float rim = smoothstep(0.7, 1.0, edge);
          float lead = 1.0 - smoothstep(uLen - 0.015, uLen, a);
          float far = 1.0 - 0.75 * smoothstep(0.25, 1.0, a);
          float lit = (0.45 + 0.6 * glint * cool + 0.5 * rim) * lead * far;
          gl_FragColor = vec4(c * lit * uOn, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: rib,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  );
  const strip = kit.mesh(ribGeo, ribMat, root);
  strip.frustumCulled = false;
  kit.solo(strip);
  strip.userData.noGhost = true;
  const glow = kit.glow(new T.Color("#ffc08a"), 1.3, root, [0, HEAT_Y - 0.15, 0], 0);
  kit.solo(glow);
  glow.userData.noGhost = true;

  const draw = phase();
  const turn = phase();
  return {
    root,
    size: 2.4,
    centre: [0, 0.8, 0],
    setting: "space",
    look: [0.85, 0.2],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 13,
      count: 240,
      jitter: 0.3,
      yaw: 0.6,
      height: [-7, 7],
      tumble: 0.15,
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The furnace heats; the slab's foot softens and glows; then the draw begins.
      const hot = ramp(p, 0.16, 0.3);
      hotMat.emissiveIntensity = 2.4 * hot * power;
      slabMat.emissiveIntensity = 1.6 * ramp(p, 0.2, 0.32) * power;
      neckMat.emissiveIntensity = 2.0 * ramp(p, 0.22, 0.32) * power;
      // The neck droops out of the slab's foot: its top stays at the furnace, its length grows.
      const droop = Math.max(1e-3, ramp(p, 0.2, 0.3));
      neck.scale.set(1, droop, 1);
      neck.position.y = HEAT_Y * (1 - droop);
      glow.material.opacity = 0.55 * hot * power;
      // The ribbon's leading end runs out and away; once out, the glass keeps streaming along it.
      rib.uLen.value = ramp(p, 0.28, 0.62);
      rib.uOn.value = power;
      const flow = draw(time, 0.5 * kit.speed * run) + p * 18;
      rib.uFlow.value = flow;
      const a = turn(time, 3 * kit.speed * run) + p * 50;
      (rolls[0] as THREE.Group).rotation.x = a;
      (rolls[1] as THREE.Group).rotation.x = -a;
      // The clamp lowers the slab as the furnace uses it; the slab stays seated in the furnace.
      const used = ramp(p, 0.3, 1) * 0.45;
      slab.scale.y = 1 - used;
      clamp.position.y = HEAT_Y + SLAB_H * (1 - used) + 0.08;
    },
  };
}
