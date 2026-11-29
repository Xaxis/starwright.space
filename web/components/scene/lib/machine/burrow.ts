/**
 * A Carbonyl Burrow in place of the hauler (act burrow): a pressure bell clamped to the top of a
 * small metal asteroid. Inside, carbon monoxide under pressure turns the asteroid's iron and nickel
 * into carbonyl gas; outside, a decomposer on a crane takes that gas, breaks it back into pure
 * metal, and lays it down as shells. The crane swings its hood over the next spot, lowers it, and a
 * bright dome of metal grows under the glass, layer on layer, before the hood lifts and moves on.
 * The fleet is burrows on asteroids through the belt.
 */
import type * as THREE from "three";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The asteroid's radius, and how far from its top (as an angle) the shells are laid. */
const RA = 6;
const SITE = 0.26;
/** How many shells the story lays, their radius, and the angle between them round the bell. */
const S = 4;
const DOME = 0.3;
const STEP = 0.62;
const AIM = 0.9;
/** Where the crane's boom runs, and how high its hood hangs when raised. */
const BOOM_Y = 1.25;
const RAISED = 0.75;

export default function burrow(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();

  // The asteroid: lumpy iron and nickel, dark with brighter flecks of metal, smooth where the bell
  // and the shells sit on its top.
  const rockGeo = kit.keep(new T.IcosahedronGeometry(RA, kit.detail < 1 ? 4 : 6));
  const pos = rockGeo.getAttribute("position") as THREE.BufferAttribute;
  const colours = new Float32Array(pos.count * 3);
  const v = new T.Vector3();
  const dark = new T.Color("#5f5a54");
  const bright = new T.Color("#b9b4aa");
  const c = new T.Color();
  const craters = Array.from({ length: 7 }, () =>
    new T.Vector3(kit.rand() * 2 - 1, kit.rand() * 1.4 - 0.9, kit.rand() * 2 - 1).normalize(),
  );
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n =
      Math.sin(3.1 * v.x + 1.7) * Math.sin(2.7 * v.y + 0.3) * Math.sin(3.3 * v.z + 2.1) +
      0.45 * Math.sin(7.3 * v.x + 0.4) * Math.sin(6.1 * v.z + 1.1) * Math.sin(5.7 * v.y + 2.6) +
      0.2 * Math.sin(17 * v.x + 3.1 * v.z) * Math.sin(13 * v.y);
    let dent = 0;
    for (let k = 0; k < craters.length; k++) {
      const cr = craters[k] as (typeof craters)[number];
      const a = Math.acos(Math.min(1, v.dot(cr)));
      const w = 0.22 + 0.06 * (k % 3);
      if (a < w * 1.3) {
        const x = a / w;
        dent += x < 1 ? -0.05 * (1 - x * x) : 0.02 * Math.sin(((x - 1) / 0.3) * Math.PI);
      }
    }
    // The top is kept clear of lumps, so the bell's feet and the shells sit where they are drawn.
    const flat = ramp(v.y, Math.cos(0.42), Math.cos(0.34));
    const r = RA * (1 + (0.055 * n + dent) * (1 - flat));
    pos.setXYZ(i, v.x * r, v.y * r - RA, v.z * r);
    const fleck = ramp(n + 0.4 * Math.sin(41 * v.x) * Math.sin(37 * v.z), 0.55, 0.9);
    c.copy(dark)
      .lerp(bright, fleck * 0.7)
      .multiplyScalar(0.85 + 0.15 * Math.sin(9 * v.y + 4 * v.x));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  rockGeo.setAttribute("color", new T.BufferAttribute(colours, 3));
  rockGeo.computeVertexNormals();
  const rockMat = kit.std({ vertexColors: true, metalness: 0.7, roughness: 0.62 });
  const rock = kit.mesh(rockGeo, rockMat, root);
  rock.userData.noGhost = true;

  // The bell: a steel dome on a bolted flange, sealed to the rock by a ring that lights as it holds
  // pressure, and clamped down by six legs with anchors driven into the metal.
  const bell = kit.group(root);
  const bellP: [number, number][] = [
    [0.78, -0.02],
    [0.78, 0.1],
    [0.66, 0.12],
  ];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    bellP.push([0.64 * Math.cos(a), 0.12 + 0.68 * Math.sin(a)]);
  }
  kit.mesh(kit.lathe(bellP, 48), m.paint, bell);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.79, 0.025, 6, kit.seg(48, 24))).rotateX(Math.PI / 2),
    m.strip,
    bell,
    [0, 0.0, 0],
  );
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.72, 0.018, 6, kit.seg(48, 24))).rotateX(Math.PI / 2),
    m.steel,
    bell,
    [0, 0.115, 0],
  );
  kit.mesh(kit.cyl(0.12, 0.14, 0.14, 24), m.dark, bell, [0, 0.86, 0]);
  kit.part(bell, [0, 1.3, 0], [0.2, 0, 0.3], 0);
  const legs = kit.group(root);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const foot = 1.05;
    const fy = Math.sqrt(RA * RA - foot * foot) - RA;
    kit.mesh(
      kit.tube(
        [
          [x * 0.6, 0.42, z * 0.6],
          [x * 0.9, 0.2, z * 0.9],
          [x * foot, fy + 0.05, z * foot],
        ],
        0.035,
        12,
        6,
      ),
      m.steel,
      legs,
    );
    kit.mesh(kit.cyl(0.07, 0.05, 0.12, 12), m.dark, legs, [x * foot, fy + 0.02, z * foot]);
  }
  kit.part(legs, [0, 0.8, 0], [0, 0.6, 0], 1);

  // The crane on the bell's top: a mast and a boom that swings round, the pipe that carries the
  // gas out along it, and on a rod at its end the hood: a glass dome with the decomposer above.
  const craneMount = kit.group(root, [0, 0.9, 0]);
  kit.mesh(kit.cyl(0.06, 0.08, BOOM_Y - 0.9 + 0.1, 16), m.alu, craneMount, [
    0,
    (BOOM_Y - 0.9) / 2,
    0,
  ]);
  const crane = kit.group(craneMount, [0, BOOM_Y - 0.9, 0]);
  kit.live(crane);
  const arm = Math.sin(SITE) * RA;
  kit.mesh(kit.box(arm + 0.2, 0.07, 0.09, 0.01), m.paint, crane, [arm / 2, 0, 0]);
  kit.mesh(kit.cyl(0.02, 0.02, arm, 8), m.copper, crane, [arm / 2, 0.06, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.box(0.16, 0.12, 0.16, 0.02), m.dark, crane, [arm, 0, 0]);
  const rod = kit.mesh(kit.cyl(0.018, 0.018, 1, 8).translate(0, -0.5, 0), m.steel, crane, [
    arm,
    -0.05,
    0,
  ]);
  const hood = kit.group(crane, [arm, 0, 0]);
  const hoodP: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    hoodP.push([0.4 * Math.cos(a), 0.44 * Math.sin(a)]);
  }
  kit.mesh(kit.lathe(hoodP, 40), m.glass, hood);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.4, 0.025, 6, kit.seg(40, 20))).rotateX(Math.PI / 2),
    m.steel,
    hood,
  );
  kit.mesh(kit.cyl(0.13, 0.15, 0.2, 20), m.steel, hood, [0, 0.52, 0]);
  for (const y of [0.47, 0.53, 0.59])
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.155, 0.012, 6, 20)).rotateX(Math.PI / 2),
      m.copper,
      hood,
      [0, y, 0],
    );
  kit.part(craneMount, [0.4, 1.0, 0], [0, 0, 0.5], 2);

  // The shells, one per spot round the bell. Each is revealed from its rim up as the metal is laid
  // (its alpha map slides), then thickens and brightens as more layers go down. Each has its own
  // material, so the row can stand at different stages.
  const step = kit.canvas(4, 64, (g) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, 4, 32);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 32, 4, 32);
  });
  const domeP: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    domeP.push([DOME * Math.cos(a), DOME * Math.sin(a)]);
  }
  const domeGeo = kit.lathe(domeP, 40);
  const up = new T.Vector3(0, 1, 0);
  const sites = Array.from({ length: S }, (_, j) => {
    const phi = AIM + (j - (S - 1) / 2) * STEP;
    const n = new T.Vector3(
      Math.sin(SITE) * Math.cos(phi),
      Math.cos(SITE),
      Math.sin(SITE) * Math.sin(phi),
    );
    const at = n
      .clone()
      .multiplyScalar(RA)
      .add(new T.Vector3(0, -RA, 0));
    const tilt = new T.Quaternion().setFromUnitVectors(up, n);
    const map = kit.keep(step.clone());
    map.offset.y = 0.5;
    const mat = kit.std({
      color: "#9da2a8",
      metalness: 1,
      roughness: 0.5,
      alphaMap: map,
      alphaTest: 0.5,
      side: T.DoubleSide,
    });
    const g = kit.group(root);
    g.position.copy(at);
    g.quaternion.copy(tilt);
    const mesh = kit.mesh(domeGeo, mat, g);
    mesh.userData.noGhost = true;
    return { phi, at, tilt, map, mat, g, mesh };
  });
  // The deposition front: a thin ring of light climbing each shell as a layer goes down.
  const frontMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.4),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const front = kit.mesh(
    kit.keep(new T.TorusGeometry(1, 0.025, 6, kit.seg(40, 20))).rotateX(Math.PI / 2),
    frontMat,
    root,
  );
  kit.solo(front);
  front.userData.noGhost = true;
  // Carbonyl gas running out along the boom to the hood, as small pulses of light.
  const puffs = Array.from({ length: 3 }, () => {
    const s = kit.glow(
      kit.accent.clone().lerp(new T.Color("#ffffff"), 0.5),
      0.14,
      crane,
      [0, 0, 0],
      0,
    );
    kit.solo(s);
    s.userData.noGhost = true;
    return s;
  });

  const pulse = phase();
  const hoodQ = new T.Quaternion();
  return {
    root,
    size: 2.3,
    centre: [0, 0.25, 0],
    setting: "space",
    look: [AIM - 0.2, 0.42],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      // Tight, with each rock kept clear of its neighbours: the ball holds its lumps and the bell.
      spacing: 16,
      count: 90,
      jitter: 0.35,
      clear: { r: RA * 1.25, at: [0, -RA, 0] },
      yaw: "random",
      height: [-12, 12],
      tumble: 1.2,
      scale: [0.6, 1.3],
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The shells laid so far, as a count with its fraction. Progress alone sets it, so the same
      // moment of the story always shows the same shells however long the page has been open.
      const u = S * ramp(p, 0.28, 0.95);
      const k = Math.min(S - 1, Math.floor(u));
      const f = u >= S ? 1 : u - k;
      // The boom swings from the last spot to the next, the hood comes down, the metal is laid, the
      // hood lifts. Before the first shell the boom waits a step short of the first spot.
      const from =
        k === 0
          ? (sites[0] as (typeof sites)[number]).phi - STEP
          : (sites[k - 1] as (typeof sites)[number]).phi;
      const site = sites[k] as (typeof sites)[number];
      crane.rotation.y = -mix(from, site.phi, ramp(f, 0, 0.18));
      const down = ramp(f, 0.15, 0.25) * (1 - ramp(f, 0.8, 0.92));
      // The hood drops to the shell's spot, turning to sit square on the slope as it lands. In the
      // crane's frame the spot lies straight under the boom's end once the boom is round.
      hood.position.set(arm, mix(-RAISED, site.at.y - BOOM_Y, down), 0);
      hoodQ.setFromAxisAngle(up, crane.rotation.y).invert().multiply(site.tilt);
      hood.quaternion.identity().slerp(hoodQ, down);
      rod.scale.y = Math.max(1e-4, -hood.position.y - 0.67);
      for (let j = 0; j < sites.length; j++) {
        const s = sites[j] as (typeof sites)[number];
        // Each shell: unseen until its turn, revealed by the first pass, then thickened.
        const g = j < k ? 1 : j > k ? 0 : f;
        const reveal = ramp(g, 0.25, 0.45);
        const thick = ramp(g, 0.45, 0.78);
        s.map.offset.y = 0.5 - (reveal * 1.04 - 0.02);
        s.mat.roughness = mix(0.5, 0.15, thick);
        s.mat.color.setRGB(mix(0.62, 0.9, thick), mix(0.64, 0.91, thick), mix(0.66, 0.93, thick));
        s.g.scale.setScalar(1 + 0.06 * thick);
      }
      // The front climbs once to lay the shell, then three more times as the next layers go on.
      const layer = f < 0.45 ? ramp(f, 0.25, 0.45) : (((f - 0.45) / 0.33) * 3) % 1;
      const lat = (Math.min(1, layer) * Math.PI) / 2;
      const r = DOME * (1 + 0.06 * ramp(f, 0.45, 0.78));
      front.position
        .copy(site.at)
        .addScaledVector(v.set(0, 1, 0).applyQuaternion(site.tilt), r * Math.sin(lat));
      front.quaternion.copy(site.tilt);
      front.scale.setScalar(Math.max(1e-4, r * Math.cos(lat) + 0.01));
      // It fades at the rim and the crown of each pass, so its jump back to the rim is never seen.
      frontMat.opacity =
        u >= S
          ? 0
          : 0.9 *
            power *
            ramp(f, 0.24, 0.27) *
            (1 - ramp(f, 0.75, 0.78)) *
            Math.sin(Math.PI * Math.min(1, layer)) ** 2;
      // The gas runs while the hood is down.
      const t = pulse(time, 0.8 * kit.speed) + p * 4;
      for (let i = 0; i < puffs.length; i++) {
        const s = puffs[i] as (typeof puffs)[number];
        const a = (t + i / puffs.length) % 1;
        s.position.set(a * arm, 0.08, 0);
        s.material.opacity = 0.8 * power * down * Math.sin(a * Math.PI) ** 2;
      }
    },
  };
}
