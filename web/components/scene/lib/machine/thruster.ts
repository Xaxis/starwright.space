/**
 * Hall thrusters, for two engine acts. A Hall thruster is a ring: gas fed into an annular ceramic
 * channel is ionised by electrons trapped in a radial magnetic field, and the field between the
 * inner and outer poles accelerates the ions out of the channel. Its signature is a glowing ring
 * of plasma at the channel's mouth, a hollow cathode at its side, and a faint plume with a bright
 * spike down the middle.
 *
 * Act hall: a cargo tug in Earth orbit, its solar wings and radiators spread, a cargo pod at the
 * front and a cluster of seven thrusters at the back. They light one after another and the tug
 * gathers speed, dust streaming past ever faster while the Earth below falls away. The fleet is
 * tugs on their routes.
 *
 * Act spool: one thruster close up, fed from a spool of metal wire. The wire pays out between
 * guide rollers into a vaporiser that heats it to vapour, and the vapour feeds the channel; the ring
 * of plasma lights and brightens as the feed runs. The fleet is a cluster of them, the base of a
 * ship too big to see whole.
 */
import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { makeEarth } from "../bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, phase, ramp, type Vec } from "./kit.ts";

const mod = (a: number, b: number) => ((a % b) + b) % b;

interface Thruster {
  /** The thruster: its channel's mouth at y = 0, firing toward -y, its body radius 1 before scale. */
  group: THREE.Group;
  /** Light it: on from 0 (cold) to 1 (full power); glow scales every light it gives. */
  set(on: number, glow: number, time: number): void;
}

const VERT = /* glsl */ `
  ${VERT_HEAD}
  varying vec3 vP;
  varying float vFace;
  void main() {
    vP = position;
    ${LOCAL}
    vec3 nrm = normal;
    #ifdef USE_INSTANCING
    nrm = mat3(instanceMatrix) * nrm;
    #endif
    vec4 wp = modelMatrix * local;
    vFace = abs(dot(normalize(mat3(modelMatrix) * nrm), normalize(cameraPosition - wp.xyz)));
    gl_Position = projectionMatrix * viewMatrix * wp;
    ${VERT_TAIL}
  }`;

/** What every thruster of one model shares: geometry and the materials that do not glow. */
/** fine scales the curves: a small thruster in a cluster needs fewer segments than a close-up. */
function thrusters(kit: Kit, fine = 1) {
  const { T, m } = kit;
  const plasma = kit.accent.clone().lerp(new T.Color("#d4dcff"), 0.45);
  const winding = kit.canvas(32, 256, (g) => {
    for (let i = 0; i < 64; i++) {
      const grad = g.createLinearGradient(0, i * 4, 0, i * 4 + 4);
      grad.addColorStop(0, "#5c3216");
      grad.addColorStop(0.5, "#e0915a");
      grad.addColorStop(1, "#5c3216");
      g.fillStyle = grad;
      g.fillRect(0, i * 4, 32, 4);
    }
  });
  const coilMat = kit.std({ map: winding, color: "#ffffff", metalness: 0.85, roughness: 0.32 });
  const ceramic = kit.std({ color: "#ece7dc", roughness: 0.85, metalness: 0, side: T.DoubleSide });
  const body = kit.std({ color: "#3a3f47", roughness: 0.45, metalness: 0.8 });
  const sg = (k: number, min: number) => Math.max(min, Math.round(kit.seg(k) * fine));
  const n = sg(64, 16);
  const geo = {
    shell: kit.cyl(1, 1, 0.86, sg(48, 12), true),
    back: kit.cyl(1, 1, 0.08, sg(48, 12)),
    pole: kit.keep(new T.RingGeometry(0.79, 1.0, n)),
    outer: kit.cyl(0.78, 0.78, 0.3, sg(48, 12), true),
    inner: kit.cyl(0.52, 0.52, 0.3, sg(48, 12), true),
    anode: kit.keep(new T.RingGeometry(0.52, 0.78, n)),
    cap: kit.keep(new T.CircleGeometry(0.51, n)),
    nose: kit.keep(new T.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
    coil: kit.cyl(0.11, 0.11, 0.78, sg(16, 6)),
    coilEnd: kit.cyl(0.14, 0.14, 0.04, sg(16, 6)),
    ring: kit.keep(new T.RingGeometry(0.53, 0.77, sg(96, 24), 2)),
    cathode: kit.cyl(0.07, 0.07, 0.62, sg(16, 6)),
    keeper: kit.cyl(0.085, 0.085, 0.08, sg(16, 6)),
    bracket: kit.box(0.42, 0.06, 0.1),
    plume: (() => {
      const pts: THREE.Vector2[] = [];
      for (let i = 10; i >= 0; i--) {
        const t = i / 10;
        pts.push(new T.Vector2(0.66 + 2.0 * t ** 0.85, -3.4 * t));
      }
      return kit.keep(new T.LatheGeometry(pts, sg(40, 12)));
    })(),
    spike: (() => {
      const pts: THREE.Vector2[] = [];
      for (let i = 10; i >= 0; i--) {
        const t = i / 10;
        pts.push(new T.Vector2(0.06 + 0.55 * (1 - t) * (1 - t), -1.8 * t));
      }
      return kit.keep(new T.LatheGeometry(pts, sg(32, 10)));
    })(),
  };

  // The thruster's solid parts, placed in its own frame and merged by material.
  const xf = new T.Matrix4();
  const xq = new T.Quaternion();
  const xe = new T.Euler();
  const xp = new T.Vector3();
  const xs = new T.Vector3();
  const place = (g: THREE.BufferGeometry, at: Vec, rot: Vec = [0, 0, 0], sc: Vec = [1, 1, 1]) =>
    g
      .clone()
      .applyMatrix4(xf.compose(xp.set(...at), xq.setFromEuler(xe.set(...rot)), xs.set(...sc)));
  // The hollow cathode sits at the side on a bracket, tilted to aim across the mouth.
  const cathAt = new T.Matrix4().compose(
    new T.Vector3(1.42, 0.12, 0),
    new T.Quaternion().setFromEuler(new T.Euler(0, 0, -0.42)),
    new T.Vector3(1, 1, 1),
  );
  const tipAt = new T.Vector3(0, -0.4, 0).applyMatrix4(cathAt);
  const join = (parts: THREE.BufferGeometry[]) => {
    const out = mergeGeometries(parts) ?? new T.BufferGeometry();
    for (const g of parts) g.dispose();
    return kit.keep(out);
  };
  const ends: THREE.BufferGeometry[] = [];
  const coils: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const [x, z] = [1.1 * Math.cos(a), 1.1 * Math.sin(a)];
    coils.push(place(geo.coil, [x, 0.43, z]));
    ends.push(place(geo.coilEnd, [x, 0.83, z]), place(geo.coilEnd, [x, 0.03, z]));
  }
  const merged = {
    body: join([
      place(geo.shell, [0, 0.43, 0]),
      place(geo.back, [0, 0.9, 0]),
      place(geo.bracket, [1.2, 0.55, 0]),
    ]),
    // The mouth: the outer pole's face and the inner pole's cap, and the cathode.
    steel: join([
      place(geo.pole, [0, -0.002, 0], [Math.PI / 2, 0, 0]),
      place(geo.cap, [0, -0.002, 0], [Math.PI / 2, 0, 0]),
      geo.cathode.clone().applyMatrix4(cathAt),
    ]),
    // The ceramic walls of the channel.
    ceramic: join([place(geo.outer, [0, 0.15, 0]), place(geo.inner, [0, 0.15, 0])]),
    dark: join([
      place(geo.anode, [0, 0.3, 0], [Math.PI / 2, 0, 0]),
      place(geo.nose, [0, 0, 0], [Math.PI, 0, 0], [1, 0.35, 1]),
      geo.keeper
        .clone()
        .applyMatrix4(new T.Matrix4().makeTranslation(0, -0.33, 0).premultiply(cathAt)),
      ...ends,
    ]),
    coils: join(coils),
  };

  // The ring of plasma: brightest mid-channel, with spokes that run round it, as they do.
  const ringMat = () =>
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uTime;
          uniform float uOn;
          uniform vec3 cColour;
          varying vec3 vP;
          ${NOISE}
          void main() {
            float r = length(vP.xy);
            float w = clamp((r - 0.53) / 0.24, 0.0, 1.0);
            float band = smoothstep(0.0, 0.4, w) * (1.0 - smoothstep(0.6, 1.0, w));
            float a = atan(vP.y, vP.x);
            float spokes = 0.82 + 0.18 * cos(a * 7.0 - uTime * 6.0);
            float flick = 0.85 + 0.3 * vnoise(vec3(vP.xy * 6.0, uTime * 2.0));
            vec3 hot = mix(vec3(1.0), cColour, 0.35 + 0.4 * w);
            gl_FragColor = vec4(hot * band * spokes * flick * uOn * 2.4, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, cColour: { value: plasma } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
  // The plume: faint, widening and fading from the mouth; the spike is the narrow bright core.
  const plumeMat = (spike: boolean) =>
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uTime;
          uniform float uOn;
          uniform vec3 cColour;
          varying vec3 vP;
          varying float vFace;
          ${NOISE}
          void main() {
            float s = clamp(-vP.y / ${spike ? "1.8" : "3.4"}, 0.0, 1.0);
            float fade = (1.0 - s) * (1.0 - s);
            float flick = 0.85 + 0.3 * vnoise(vec3(vP.x * 2.0, vP.y * 1.5 + uTime * 3.0, vP.z * 2.0));
            vec3 tint = mix(vec3(1.0), cColour, ${spike ? "0.3" : "0.7"});
            float k = fade * flick * pow(max(vFace, 0.0), 1.3) * uOn * ${spike ? "0.55" : "0.32"};
            gl_FragColor = vec4(tint * k, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, cColour: { value: plasma } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );

  /** A thruster; plumeSolo leaves its plume out of the fleet, for a cluster too dense to draw
   * hundreds of overlapping plumes. */
  return function build(
    parent: THREE.Object3D,
    at: Vec,
    rot: Vec,
    scale: number,
    plumeSolo = false,
  ): Thruster {
    const group = kit.group(parent, at);
    // Turned about its own axis first, then aimed, so a cathode can face out of a cluster.
    group.rotation.order = "ZYX";
    group.rotation.set(...rot);
    group.scale.setScalar(scale);
    // One mesh per material: a cluster of seven, copied into a fleet, stays a few draw calls.
    kit.mesh(merged.body, body, group);
    kit.mesh(merged.steel, m.steel, group);
    kit.mesh(merged.ceramic, ceramic, group);
    kit.mesh(merged.dark, m.dark, group);
    kit.mesh(merged.coils, coilMat, group);
    const tip = kit.glow(
      plasma.clone().lerp(new T.Color("#ffffff"), 0.4),
      0.55,
      group,
      [tipAt.x, tipAt.y, tipAt.z],
      0,
    );
    kit.solo(tip);
    tip.userData.noGhost = true;

    const ring = ringMat();
    const veil = plumeMat(false);
    const core = plumeMat(true);
    const mouth = kit.mesh(geo.ring, ring, group, [0, -0.006, 0], [Math.PI / 2, 0, 0]);
    mouth.userData.noGhost = true;
    for (const g of [kit.mesh(geo.plume, veil, group), kit.mesh(geo.spike, core, group)]) {
      g.userData.noGhost = true;
      if (plumeSolo) kit.solo(g);
    }
    const halo = kit.glow(plasma.clone(), 2.4, group, [0, -0.25, 0], 0);
    kit.solo(halo);
    halo.userData.noGhost = true;
    const all = [ring.uniforms, veil.uniforms, core.uniforms];
    return {
      group,
      set(on, glow, time) {
        for (const u of all) {
          (u.uTime as { value: number }).value = time;
          (u.uOn as { value: number }).value = on * glow;
        }
        tip.material.opacity = 0.8 * ramp(on, 0, 0.3) * glow;
        halo.material.opacity = 0.25 * on * glow;
      },
    };
  };
}

/** Solar cells, for the tug's wings. */
function cellTexture(kit: Kit) {
  return kit.canvas(128, 256, (g) => {
    g.fillStyle = "#0b1730";
    g.fillRect(0, 0, 128, 256);
    g.fillStyle = "#18294d";
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 8; x++) g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
    g.fillStyle = "#c9a65a";
    g.fillRect(0, 0, 128, 2);
    g.fillRect(0, 254, 128, 2);
  });
}

export function hall(kit: Kit): Model {
  const { T, m, ctx } = kit;
  const root = new T.Group();
  const look: [number, number] = [2.45, 0.28];
  const build = thrusters(kit, 0.45);

  // The cargo pod at the front, with a docking ring.
  const pod = kit.group(root);
  kit.mesh(kit.cyl(0.62, 0.62, 1.6, 40), m.paint, pod, [2.5, 0, 0], [0, 0, Math.PI / 2]);
  for (const x of [1.78, 2.5, 3.22])
    kit.mesh(kit.cyl(0.64, 0.64, 0.07, 40), m.dark, pod, [x, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.36, 0.42, 0.18, 32), m.steel, pod, [3.38, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.39, 0.03, 8, kit.seg(40, 16))),
    m.strip,
    pod,
    [3.48, 0, 0],
    [0, Math.PI / 2, 0],
  );
  kit.part(pod, [1.4, 0, 0], [0.4, 0, 0], 0);

  // The spine: a square truss from the pod back to the thruster plate, merged into one mesh.
  {
    const geos: THREE.BufferGeometry[] = [];
    const mat4 = new T.Matrix4();
    const q = new T.Quaternion();
    const up = new T.Vector3(0, 1, 0);
    const a = new T.Vector3();
    const b = new T.Vector3();
    const mid = new T.Vector3();
    const one = new T.Vector3(1, 1, 1);
    const rod = (p: Vec, r: Vec, rad: number) => {
      a.set(...p);
      b.set(...r);
      const len = a.distanceTo(b);
      const g = new T.CylinderGeometry(rad, rad, len, 6);
      q.setFromUnitVectors(up, b.clone().sub(a).normalize());
      g.applyMatrix4(mat4.compose(mid.copy(a).add(b).multiplyScalar(0.5), q, one));
      geos.push(g);
    };
    const h = 0.2;
    const xs = [-2.55, -2.0, -1.45, -0.9, -0.35, 0.2, 0.75, 1.3, 1.75];
    for (const [y, z] of [
      [h, h],
      [h, -h],
      [-h, h],
      [-h, -h],
    ] as [number, number][])
      rod([xs[0] as number, y, z], [xs[xs.length - 1] as number, y, z], 0.025);
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i] as number;
      const x1 = xs[i + 1] as number;
      const s = i % 2 ? 1 : -1;
      rod([x0, h, s * h], [x1, h, -s * h], 0.014);
      rod([x0, -h, -s * h], [x1, -h, s * h], 0.014);
      rod([x0, s * h, h], [x1, -s * h, h], 0.014);
      rod([x0, -s * h, -h], [x1, s * h, -h], 0.014);
    }
    const truss = kit.mesh(kit.keep(mergeGeometries(geos) ?? new T.BufferGeometry()), m.alu, root);
    for (const g of geos) g.dispose();
    kit.part(truss, [0, 0.9, 0], [0, 0, 0], 1);
  }

  // Propellant tanks wrapped in gold blanket, round the spine near the back.
  const tanks = kit.group(root);
  const tankGeo = kit.keep(new T.CapsuleGeometry(0.24, 0.55, 6, kit.seg(20, 10)));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    kit.mesh(
      tankGeo,
      m.gold,
      tanks,
      [-1.75, 0.46 * Math.cos(a), 0.46 * Math.sin(a)],
      [0, 0, Math.PI / 2],
    );
  }
  kit.part(tanks, [0, 0, 1.1], [0.5, 0, 0], 2);

  // The power processing box and its radiators, edge-on to the Sun.
  const ppu = kit.group(root);
  kit.mesh(kit.box(0.7, 0.5, 0.5, 0.03), m.dark, ppu, [-0.9, 0, 0]);
  const radMat = kit.std({ color: "#dfe3e8", roughness: 0.5, metalness: 0.1, side: T.DoubleSide });
  for (const side of [1, -1]) {
    const rad = kit.group(ppu, [-0.9, 0, side * 0.3]);
    kit.mesh(kit.box(1.1, 0.025, 1.3), radMat, rad, [0, 0, side * 0.7]);
    for (let k = 0; k < 5; k++)
      kit.mesh(kit.box(0.02, 0.032, 1.24), m.strip, rad, [-0.44 + k * 0.22, 0, side * 0.7]);
  }
  kit.part(ppu, [0, -0.6, 0], [0, 0, 0.25], 3);

  // Solar wings along the spine's top and bottom, turned to face the Sun the stage sets.
  const sunAz = look[0] - 0.95;
  const cellMat = kit.std({
    map: cellTexture(kit),
    color: "#ffffff",
    roughness: 0.3,
    metalness: 0.4,
    side: T.DoubleSide,
  });
  const yoke = kit.std({ color: "#8a9099", roughness: 0.4, metalness: 0.8 });
  for (const side of [1, -1]) {
    const wing = kit.group(root, [0.3, side * 0.25, 0], [0, -sunAz + Math.PI / 2, 0]);
    kit.mesh(kit.cyl(0.03, 0.03, 0.45, 8), yoke, wing, [0, side * 0.2, 0]);
    for (let k = 0; k < 3; k++) {
      const y = side * (0.55 + 1.05 * k + 0.5);
      kit.mesh(kit.box(1.3, 1.0, 0.025), yoke, wing, [0, y, -0.004]);
      kit.mesh(kit.keep(new T.PlaneGeometry(1.24, 0.94)), cellMat, wing, [0, y, 0.01]);
    }
    kit.part(wing, [0, side * 0.6, 0], [0, side * 0.5, 0], 4 + (side > 0 ? 0 : 0.4));
  }

  // The thruster plate and its seven thrusters, firing aft.
  const plate = kit.group(root);
  kit.mesh(kit.cyl(1.2, 1.2, 0.08, 6), m.dark, plate, [-2.6, 0, 0], [0, 0, Math.PI / 2]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(1.15, 0.02, 6, 6)),
    m.strip,
    plate,
    [-2.65, 0, 0],
    [0, Math.PI / 2, 0],
  );
  kit.part(plate, [-0.8, 0, 0], [0.5, 0, 0], 5);
  // Each outer thruster is turned so its cathode faces out of the cluster.
  const spots: [number, number, number][] = [[0, 0, 0]];
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    spots.push([0.82 * Math.cos(a), 0.82 * Math.sin(a), a + Math.PI]);
  }
  const jets = spots.map(([y, z, turn], i) => {
    const t = build(root, [-2.94, y, z], [0, turn, -Math.PI / 2], 0.3);
    kit.part(t.group, [-0.7 - 0.08 * i, y * 0.6, z * 0.6], [0, 0.6, 0], 6 + i * 0.25);
    return t;
  });

  // Dust in the tug's path streams past, faster and longer as it gathers speed.
  const ND = kit.count(110, 50);
  const dust = new T.InstancedMesh(
    kit.keep(new T.BoxGeometry(1, 0.018, 0.018)),
    kit.keep(
      new T.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    ND,
  );
  dust.frustumCulled = false;
  kit.keep(dust);
  kit.solo(dust);
  dust.userData.noGhost = true;
  root.add(dust);
  const motes = Array.from({ length: ND }, () => {
    const a = kit.rand() * Math.PI * 2;
    // Close round the tug, so no mote streaks past the camera.
    const r = 1.8 + kit.rand() * 3.6;
    return { y: r * Math.sin(a), z: r * Math.cos(a), o: kit.rand(), b: 0.5 + 0.5 * kit.rand() };
  });
  const col = new T.Color();
  for (let j = 0; j < ND; j++) dust.setColorAt(j, col.setRGB(0, 0, 0));

  // The Earth below, falling away as the tug climbs.
  const sunPos = new T.Vector3();
  const earth = makeEarth(ctx, { sun: sunPos });
  const ER = 40;
  earth.group.scale.setScalar(ER);
  ctx.scene.add(earth.group);

  const drift = phase();
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sv = new T.Vector3();
  const L = 32;

  return {
    root,
    size: 3.7,
    centre: [0.3, 0, 0],
    setting: "space",
    look,
    lookFar: 0.34,
    layout: {
      kind: "volume",
      spacing: 18,
      count: 140,
      jitter: 0.3,
      yaw: 0.2,
      height: [-10, 10],
      tumble: 0.06,
    },
    update(time, _dt, _run, p) {
      const glow = kit.fade;
      // The thrusters light one after another, then the tug gathers speed.
      for (let i = 0; i < jets.length; i++) {
        const t = jets[i] as (typeof jets)[number];
        const on =
          ramp(p, 0.22 + 0.018 * i, 0.3 + 0.018 * i) * (0.93 + 0.07 * Math.sin(time * 9 + i * 1.7));
        // Hundreds of tugs add up: each burns dimmer as the fleet grows, so the whole stays legible.
        t.set(on, glow * (1 - 0.5 * ramp(p, 0.5, 0.9)), time + i);
      }
      const vel = ramp(p, 0.28, 0.95);
      const gone = Math.max(0, p - 0.28);
      const d = drift(time, (0.015 + 0.06 * vel) * kit.speed) + 1.6 * gone * gone;
      const len = 0.06 + 1.5 * vel;
      for (let j = 0; j < ND; j++) {
        const mo = motes[j] as (typeof motes)[number];
        const s = mod(d * 6 + mo.o, 1);
        v.set(L / 2 - s * L, mo.y, mo.z);
        sv.set(len, 1, 1);
        dust.setMatrixAt(j, mm.compose(v, q, sv));
        const ends = ramp(s, 0, 0.15) * (1 - ramp(s, 0.8, 1));
        dust.setColorAt(j, col.setRGB(1, 1, 1).multiplyScalar(0.28 * mo.b * ends * glow));
      }
      dust.instanceMatrix.needsUpdate = true;
      if (dust.instanceColor) dust.instanceColor.needsUpdate = true;
      // Low thrust climbs slowly: the Earth sinks away over the whole story.
      earth.group.position.set(18 - 10 * gone, -58 - 34 * ramp(p, 0.25, 1), -26);
      sunPos.copy(kit.sun).multiplyScalar(ER * 1000);
      earth.update(time * 0.05, ctx.camera);
    },
    dispose() {
      earth.dispose();
      ctx.scene.remove(earth.group);
    },
  };
}

export function spool(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const build = thrusters(kit);

  // The thruster, firing down, and the plate it hangs from.
  const jet = build(root, [0, 0, 0], [0, 0, 0], 1, true);
  kit.part(jet.group, [0, -0.9, 0], [0, 0.5, 0], 1);
  const plate = kit.group(root);
  kit.mesh(kit.box(2.6, 0.08, 2.6, 0.02), m.dark, plate, [0, 0.98, 0]);
  kit.mesh(kit.box(2.62, 0.02, 0.06), m.strip, plate, [0, 0.99, 1.3]);
  kit.part(plate, [0, 0.5, 0], [0, 0, 0], 0);

  // The vaporiser: a heated block with fins, glowing as it comes up to heat, and its feed into
  // the back of the thruster.
  const heat = kit.std({
    color: "#7d746d",
    roughness: 0.5,
    metalness: 0.8,
    emissive: new T.Color("#ff6a2a"),
    emissiveIntensity: 0,
  });
  const vap = kit.group(root);
  kit.mesh(kit.box(0.5, 0.42, 0.44, 0.03), heat, vap, [0.75, 1.23, 0]);
  for (let k = 0; k < 4; k++)
    kit.mesh(kit.box(0.04, 0.5, 0.52), m.dark, vap, [0.57 + k * 0.12, 1.23, 0]);
  kit.mesh(
    kit.tube(
      [
        [0.75, 1.02, 0],
        [0.6, 0.95, 0.12],
        [0.35, 0.93, 0.2],
      ],
      0.035,
      12,
      8,
    ),
    m.steel,
    vap,
  );
  kit.part(vap, [0.7, 0.5, 0], [0, 0, 0.4], 2);

  // The spool of wire on its bracket, and the rollers that guide the wire into the vaporiser.
  const R0 = 0.6;
  const reelRig = kit.group(root);
  for (const z of [-0.36, 0.36]) {
    kit.mesh(kit.box(0.08, 0.86, 0.06), m.alu, reelRig, [-0.55, 1.42, z]);
  }
  kit.mesh(kit.cyl(0.04, 0.04, 0.8, 12), m.steel, reelRig, [-0.55, 1.8, 0], [Math.PI / 2, 0, 0]);
  const reel = kit.group(reelRig, [-0.55, 1.8, 0]);
  kit.spinner(reel, "z");
  const flange = kit.std({ color: "#5d646e", roughness: 0.4, metalness: 0.8 });
  for (const z of [-0.29, 0.29]) {
    kit.mesh(kit.cyl(0.72, 0.72, 0.03, 48), flange, reel, [0, 0, z], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      kit.mesh(
        kit.box(0.08, 0.6, 0.012),
        m.dark,
        reel,
        [0.36 * Math.cos(a), 0.36 * Math.sin(a), z * 1.06],
        [0, 0, a + Math.PI / 2],
      );
    }
  }
  const wound = kit.canvas(512, 64, (g) => {
    g.fillStyle = "#a9b1ba";
    g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 64; i++) {
      g.fillStyle = i % 2 ? "#d9dee3" : "#7d858f";
      g.fillRect(0, i, 512, 0.6);
    }
    g.fillStyle = "rgba(40,44,50,0.35)";
    for (let i = 0; i < 24; i++) g.fillRect(i * 21.3, 0, 2, 64);
  });
  const drum = kit.mesh(
    kit.cyl(1, 1, 0.54, 48),
    kit.std({ map: wound, color: "#ffffff", roughness: 0.25, metalness: 1 }),
    reel,
    [0, 0, 0],
    [Math.PI / 2, 0, 0],
  );
  drum.scale.set(R0, 1, R0);
  kit.part(reelRig, [-0.6, 0.6, 0], [0, 0, -0.4], 3);

  // The wire: from the bottom of the spool to the rollers, and on into the vaporiser.
  const wireMat = kit.std({ color: "#d8dde2", roughness: 0.2, metalness: 1 });
  const wire = kit.group(root);
  const span = kit.mesh(kit.cyl(0.014, 0.014, 1, 8), wireMat, wire);
  kit.live(span);
  const rollers = kit.group(wire);
  const rolls: THREE.Mesh[] = [];
  for (const dy of [0.075, -0.075]) {
    kit.mesh(kit.box(0.04, 0.3, 0.2), m.alu, rollers, [0.14, 1.3 + dy * 2.2, -0.12]);
    const r = kit.mesh(
      kit.cyl(0.06, 0.06, 0.12, 16),
      m.steel,
      rollers,
      [0.14, 1.3 + dy, 0],
      [Math.PI / 2, 0, 0],
    );
    rolls.push(r);
  }
  kit.mesh(
    kit.tube(
      [
        [0.14, 1.3, 0],
        [0.33, 1.28, 0],
        [0.5, 1.26, 0],
      ],
      0.014,
      8,
      6,
    ),
    wireMat,
    wire,
  );
  kit.part(wire, [0, 0.4, 0.5], [0, 0, 0], 4);
  const roller = new T.Vector3(0.14, 1.3, 0);
  const from = new T.Vector3();
  const dir = new T.Vector3();
  const yUp = new T.Vector3(0, 1, 0);

  const feed = phase();
  return {
    root,
    size: 1.9,
    centre: [0, 0.8, 0],
    setting: "space",
    look: [0.5, -0.42],
    lookFar: -0.34,
    layout: { kind: "grid", spacing: 2.9, count: 420, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const glow = kit.fade;
      // The vaporiser comes up to heat, the wire starts to pay out, and the ring lights and
      // brightens as the feed rises to full.
      const hot = ramp(p, 0.12, 0.24);
      const rate = ramp(p, 0.16, 0.32);
      const ignite = ramp(p, 0.24, 0.34);
      const on = ignite * (0.55 + 0.45 * ramp(p, 0.3, 0.46)) * (0.94 + 0.06 * Math.sin(time * 11));
      heat.emissiveIntensity = (0.2 + 1.1 * hot) * hot * glow;
      jet.set(on, glow * (1 - 0.6 * ramp(p, 0.5, 0.9)), time);

      // Wire paid out so far: a clock that runs with the feed, plus a share of the story so
      // scrubbing turns the spool too. The spool empties a little as it goes.
      const paid = feed(time, 0.12 * kit.speed * rate * run) + 0.8 * ramp(p, 0.16, 1);
      const r = R0 - 0.1 * ramp(p, 0.2, 1);
      drum.scale.set(r, 1, r);
      reel.rotation.z = paid / r;
      for (let i = 0; i < rolls.length; i++) {
        const ro = rolls[i] as (typeof rolls)[number];
        ro.rotation.y = (i ? -1 : 1) * (paid / 0.06);
      }
      // The free span runs from the bottom of the wound wire to the rollers.
      from.set(-0.55 + 0.05, 1.8 - r, 0);
      dir.copy(roller).sub(from);
      const len = dir.length();
      span.position.copy(from).addScaledVector(dir, 0.5);
      span.quaternion.setFromUnitVectors(yUp, dir.normalize());
      span.scale.set(1, len, 1);
    },
  };
}
