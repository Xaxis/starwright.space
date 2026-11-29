/**
 * An aluminium smelting pot, the cell where alumina dissolved in molten cryolite is split by a
 * current into metal and oxygen. Two records stand one in place of the electrolyser skid.
 *
 * swing (the Aluminium Tide): a swing pot outdoors beside its solar panels, through one year. A
 * steel shell on its cradles, a crust over the bath glowing orange through its feeder holes and
 * taphole, carbon anodes on rods from two anode beams, and the busbars that carry the current.
 * Adjustable heat exchangers on the shell shed the extra heat while it runs flat out. Through the
 * summer a high Sun lights the panels, current streams in, the vents blaze and ingots stack up
 * beside it; then the light goes low, snow settles on the panels and the ground (never on the hot
 * pot), the exchangers close, the current falls to a hot idle, the vents dim to a red glow, and the
 * ingots are taken away to be burnt for winter power.
 *
 * smelt (the Tidecell): a cell on the potroom floor, cut open at one end, through two days and
 * nights. The section shows the carbon cathode, the silver metal pad, the glowing bath held in a
 * frozen ledge of its own salt, and inert anodes giving off oxygen. Its side walls are double: by
 * day the gap between them is filled with helium, which carries heat out, and the outer panels
 * glow; at night it is pumped down to vacuum, which hardly conducts, and they go dark while the
 * bath stays hot. As the current falls overnight to four tenths the anodes rise, widening the gap
 * they work across, and they come down again with the Sun. A window behind shows the sky.
 */
import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The shell's length (x) and width (z), its floor and rim, and its plate. */
const L = 3.4;
const W = 1.6;
const BOT = 0.2;
const TOP = 1.15;
const PL = 0.08;
/** Heights of the metal pad's top, the bath's top (the crust's underside), and the anode beams. */
const PAD = 0.62;
const BATH = 0.98;
const BEAM = 2.05;
/** The bus's back line, and the near face of the anode beam the current's beads run along. */
const RZ = -(W / 2 + 0.3);
const BEAM_FACE = -0.3 + 0.07 + 0.025;
/**
 * The current's way along the conductors, on their outer faces: along the top of the bus to a
 * riser at x, up the riser's front, over the top of the bar to the beam and down onto the beam's
 * near face.
 */
function onBars(x: number, from: number): [number, number, number][] {
  const s = Math.sign(from - x);
  return [
    [from, 0.41, RZ],
    [x + s * 0.08, 0.41, RZ],
    [x, 0.45, RZ + 0.09],
    [x, BEAM + 0.25, RZ + 0.09],
    [x, BEAM + 0.37, RZ + 0.05],
    [x, BEAM + 0.37, -0.36],
    [x, BEAM + 0.12, BEAM_FACE],
  ];
}
/** Anode blocks: their size, the gap they work across by day, and where each row and column stands.
 * The last column's face is flush with the inner face of the end wall, where the cut is. */
const AW = 0.42;
const AD = 0.44;
const ACD = 0.06;
const ROWS = [-0.3, 0.3];
const INNER = L / 2 - PL;
const COLS = Array.from({ length: 6 }, (_, k) => INNER - AW / 2 - k * 0.5);
const mod = (a: number, b: number) => ((a % b) + b) % b;

type Act = "swing" | "smelt";

export function swing(kit: Kit): Model {
  return pot(kit, "swing");
}

export function smelt(kit: Kit): Model {
  return pot(kit, "smelt");
}

function pot(kit: Kit, act: Act): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const cut = act === "smelt";
  const solo = <O extends THREE.Object3D>(o: O) => {
    kit.solo(o);
    o.userData.noGhost = true;
    return o;
  };
  // Instances that move every frame: three would cull them by where they first stood.
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
    const x = solo(kit.keep(new T.InstancedMesh(geo, mat, n)));
    x.frustumCulled = false;
    return x;
  };
  // Rounded boxes come unindexed and the rest indexed; merging needs them all one way.
  const merge = (geos: THREE.BufferGeometry[]) => {
    const flat = geos.some((g) => !g.index);
    const list = flat ? geos.map((g) => (g.index ? g.toNonIndexed() : g)) : geos;
    const out = kit.keep(mergeGeometries(list) as THREE.BufferGeometry);
    for (const g of list) if (!geos.includes(g)) g.dispose();
    return out;
  };

  const shellMat = kit.std({ color: "#4b535d", roughness: 0.55, metalness: 0.7 });
  const carbon = kit.std({ color: "#1d1e21", roughness: 0.8, metalness: 0.1 });
  const concrete = kit.std({ color: "#7a766f", roughness: 0.9, metalness: 0 });
  // The bath and the light it gives through any opening: deep red when banked, orange-yellow at full heat.
  const molten = kit.std({
    color: "#2a0d04",
    emissive: "#ff7a1c",
    emissiveIntensity: 0,
    roughness: 0.6,
  });

  // Sleepers, the shell floor, its walls and its cradles.
  for (const z of [-0.5, 0.5])
    kit.mesh(kit.box(L + 0.3, 0.2, 0.3, 0.02), concrete, root, [0, 0.1, z]);
  kit.shadow(2.6, 1.5, root);
  const shell = kit.group(root);
  kit.mesh(kit.box(L, PL, W), shellMat, shell, [0, BOT + PL / 2, 0]);
  for (const z of [-1, 1])
    kit.mesh(kit.box(L, TOP - BOT, PL), shellMat, shell, [
      0,
      (TOP + BOT) / 2,
      z * (W / 2 - PL / 2),
    ]);
  for (const x of cut ? [-1] : [-1, 1])
    kit.mesh(kit.box(PL, TOP - BOT, W), shellMat, shell, [
      x * (L / 2 - PL / 2),
      (TOP + BOT) / 2,
      0,
    ]);
  // The cradles stand off the long walls; on the Tidecell the gas-gap panels sit between them.
  const ribs: THREE.BufferGeometry[] = [];
  for (let k = 0; k <= 6; k++)
    for (const z of [-1, 1])
      ribs.push(
        kit
          .box(0.07, TOP - BOT + 0.06, 0.16)
          .translate(-L / 2 + 0.05 + k * ((L - 0.1) / 6), (TOP + BOT) / 2, z * (W / 2 + 0.08)),
      );
  for (const z of [-1, 1])
    ribs.push(kit.box(L + 0.1, 0.05, 0.2).translate(0, TOP + 0.02, z * (W / 2 + 0.06)));
  kit.mesh(merge(ribs), shellMat, shell);
  kit.part(shell, [0, -0.35, 0], [0, 0, 0], 0);

  // The crust over the bath: lumpy alumina, grey-white, a little below the rim.
  const crustTex = kit.canvas(256, 128, (g) => {
    g.fillStyle = "#b7b2a8";
    g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 1400; i++) {
      const v = 120 + Math.floor(kit.rand() * 90);
      g.fillStyle = `rgba(${v},${v - 4},${v - 10},0.6)`;
      const r = 1 + kit.rand() * 4;
      g.beginPath();
      g.arc(kit.rand() * 256, kit.rand() * 128, r, 0, Math.PI * 2);
      g.fill();
    }
  });
  const crustMat = kit.std({ map: crustTex, color: "#d8d2c6", roughness: 0.95 });
  // In the section its face stands a hair behind the cut, so the anodes rising through it show.
  const crust = kit.mesh(kit.box(L - 2 * PL - 0.01, 0.08, W - 2 * PL), crustMat, root, [
    -0.005,
    BATH + 0.04,
    0,
  ]);
  kit.part(crust, [0, 0.4, 0], [0, 0, 0], 1);

  // Inside the cut: cathode blocks, the lining, the frozen ledge, the metal pad and the bath.
  const padMat = kit.std({
    color: "#d9dde2",
    roughness: 0.18,
    metalness: 1,
    emissive: "#ff9a50",
    emissiveIntensity: 0,
  });
  const ledgeMat = kit.std({ color: "#cfc9bd", roughness: 0.9 });
  if (cut) {
    const inside = kit.group(root);
    const inner = W - 2 * PL;
    kit.mesh(kit.box(INNER * 2, 0.22, inner), carbon, inside, [0, BOT + PL + 0.11, 0]);
    for (const z of [-1, 1])
      kit.mesh(kit.box(INNER * 2, BATH - BOT - PL, 0.1), carbon, inside, [
        0,
        (BATH + BOT + PL) / 2,
        z * (inner / 2 - 0.05),
      ]);
    kit.mesh(kit.box(0.1, BATH - BOT - PL, inner), carbon, inside, [
      -INNER + 0.05,
      (BATH + BOT + PL) / 2,
      0,
    ]);
    // The ledge: frozen bath against the lining, thickest at its foot.
    for (const z of [-1, 1]) {
      kit.mesh(kit.box(INNER * 2 - 0.1, BATH - PAD + 0.12, 0.07), ledgeMat, inside, [
        0.05,
        (BATH + PAD - 0.12) / 2,
        z * (inner / 2 - 0.135),
      ]);
      kit.mesh(kit.box(INNER * 2 - 0.1, 0.07, 0.12), ledgeMat, inside, [
        0.05,
        PAD + 0.015,
        z * (inner / 2 - 0.16),
      ]);
    }
    // The pad runs between the ledge's feet; the bath's face stands a hair behind the cut so the
    // ledge and the anodes in it show in front.
    kit.mesh(kit.box(INNER * 2 - 0.1, PAD - 0.5, 1.0), padMat, inside, [0.05, (PAD + 0.5) / 2, 0]);
    kit.mesh(kit.box(INNER * 2 - 0.105, BATH - PAD, 1.1), molten, inside, [
      0.0475,
      (BATH + PAD) / 2,
      0,
    ]);
    kit.part(inside, [0, -0.3, 0], [0, 0, 0], 0.5);
  } else {
    // Feeder holes along the middle and the taphole at one end, where the bath shows through.
    const vents = kit.group(root);
    const ring = kit.std({ color: "#3a332c", roughness: 0.9 });
    for (const [x, r] of [
      [-1.05, 0.09],
      [-0.05, 0.1],
      [0.95, 0.09],
      [-1.5, 0.12],
    ] as [number, number][]) {
      kit.mesh(
        new T.CircleGeometry(r, kit.seg(20)),
        molten,
        vents,
        [x, BATH + 0.085, 0],
        [-Math.PI / 2, 0, 0],
      );
      kit.mesh(
        new T.RingGeometry(r, r + 0.05, kit.seg(20)),
        ring,
        vents,
        [x, BATH + 0.084, 0],
        [-Math.PI / 2, 0, 0],
      );
    }
    kit.part(vents, [0, 0.4, 0], [0, 0, 0], 1);
  }
  const ventGlows = (cut ? [] : [-1.05, -0.05, 0.95, -1.5]).map((x) =>
    solo(kit.glow(new T.Color("#ff7a2a"), 0.55, root, [x, BATH + 0.16, 0], 0)),
  );

  // The superstructure: a gantry at each end carrying the two anode beams.
  const frame = kit.group(root);
  const gantry: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1])
      gantry.push(
        kit
          .box(0.12, BEAM + 0.22 - TOP, 0.12)
          .translate(x * (L / 2 + 0.14), (BEAM + 0.22 + TOP) / 2, z * (W / 2 - 0.1)),
      );
    gantry.push(kit.box(0.16, 0.14, W).translate(x * (L / 2 + 0.14), BEAM + 0.22, 0));
  }
  kit.mesh(merge(gantry), m.paint, frame);
  kit.part(frame, [0, 0.5, 0], [0, 0, 0], 2);

  // The anodes and their rods hang from the beams. On the Tidecell the beams are motorised: the
  // whole set rises at night, so it sits in a group of its own inside the part.
  const rig = kit.group(root);
  const lift = kit.group(rig);
  if (cut) kit.live(lift);
  const blocks: THREE.BufferGeometry[] = [];
  const rods: THREE.BufferGeometry[] = [];
  const yokes: THREE.BufferGeometry[] = [];
  const bottom = PAD + ACD;
  const top = BATH;
  for (const z of ROWS)
    for (const x of COLS) {
      blocks.push(kit.box(AW, top - bottom, AD, 0.02).translate(x, (top + bottom) / 2, z));
      rods.push(kit.cyl(0.035, 0.035, BEAM - top, 10).translate(x, (BEAM + top) / 2, z));
      yokes.push(kit.box(0.12, 0.08, 0.12).translate(x, BEAM - 0.1, z));
    }
  const inert = kit.std({ color: "#8f949a", roughness: 0.32, metalness: 0.85 });
  kit.mesh(merge(blocks), cut ? inert : carbon, lift);
  kit.mesh(merge(rods), m.alu, lift);
  kit.mesh(merge(yokes), m.steel, lift);
  const beams: THREE.BufferGeometry[] = ROWS.map((z) =>
    kit.box(L + 0.26, 0.16, 0.14, 0.02).translate(0, BEAM, z),
  );
  kit.mesh(merge(beams), m.alu, lift);
  kit.part(rig, [0, 0.55, 0], [0, 0, 0], 3);

  // Busbars: collector bars out of the long walls, a bus along each side, and two risers up the
  // back to the beams, joined to them by flexible straps that let the beams move.
  const bus = kit.group(root);
  const bars: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 6; k++)
    for (const z of [-1, 1])
      bars.push(kit.box(0.08, 0.08, 0.32).translate(COLS[k] as number, 0.34, z * (W / 2 + 0.16)));
  for (const z of [-1, 1]) bars.push(kit.box(L, 0.1, 0.12).translate(0, 0.34, z * (W / 2 + 0.3)));
  for (const x of [-0.9, 0.9]) {
    bars.push(kit.box(0.13, BEAM + 0.3 - 0.34, 0.13).translate(x, (BEAM + 0.3 + 0.34) / 2, RZ));
    bars.push(kit.box(0.13, 0.1, -RZ - 0.3 + 0.07).translate(x, BEAM + 0.3, (RZ - 0.3) / 2));
  }
  kit.mesh(merge(bars), m.alu, bus);
  kit.part(bus, [0, -0.3, -0.4], [0, 0, 0], 4);
  const straps = [-0.9, 0.9].map((x) => {
    const s = kit.mesh(kit.box(0.1, 1, 0.08).translate(0, -0.5, 0), m.copper, root, [
      x,
      BEAM + 0.25,
      -0.3,
    ]);
    if (cut) kit.live(s);
    s.scale.y = 0.17;
    // Each strap flies in with the bus it joins to the beam, rather than standing there early.
    kit.part(s, [0, 0.4, -0.3], [0, 0, 0], 4.2);
    return s;
  });

  // The current: beads of light running in along the bus, as many and as fast as the current.
  const NB = kit.count(26, 12);
  const beadMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone().multiplyScalar(2.2),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const ball = kit.keep(new T.SphereGeometry(1, 10, 8));
  const beads = inst(ball, beadMat, NB);
  root.add(beads);

  // What each act adds.
  let lights: THREE.DirectionalLight[] = [];
  let extra: (time: number, run: number, p: number, c: number) => number;
  let path: THREE.CatmullRomCurve3;
  if (act === "swing") {
    const parts = swingExtras(kit, root, inst, merge, molten, ventGlows);
    lights = parts.lights;
    extra = parts.update;
    path = parts.path;
  } else {
    const parts = smeltExtras(kit, root, solo, inst, merge, molten, padMat, lift, straps);
    lights = parts.lights;
    extra = parts.update;
    path = parts.path;
  }
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const flow = phase();

  return {
    root,
    size: cut ? 2.5 : 3.2,
    start: cut ? 2.6 : 3.0,
    centre: cut ? [0, 1.05, 0] : [0.3, 0.95, -0.45],
    setting: cut ? "floor" : "ground",
    look: cut ? [0.28, 0.24] : [0.62, 0.5],
    lookFar: cut ? 0.2 : 0.3,
    layout: cut
      ? { kind: "grid", spacing: [4.6, 3.2], count: 500, jitter: 0, yaw: "same" }
      : { kind: "grid", spacing: [6.2, 4.8], count: 420, jitter: 0, yaw: "same" },
    // Outdoors, the whole stage's light weakens into the winter with the low Sun.
    daylight: cut ? undefined : (p: number) => 1 - 0.35 * ramp(p, 0.5, 0.72),
    update(time, _dt, run, p) {
      // The days of smelt's story, from progress alone: the same moment always shows the same hour.
      const c = 2 * Math.max(0, (p - 0.2) / 0.8);
      const current = extra(time, run, p, c);
      // Beads ride the path at a pace set by the current, each one lit by it.
      const s0 = flow(time, 0.25 * kit.speed * (0.3 + current)) + p * 3;
      for (let i = 0; i < NB; i++) {
        const f = mod(s0 + i / NB, 1);
        path.getPointAt(f, v);
        sc.setScalar(Math.max(1e-4, 0.028 * ramp(current, 0.02, 0.3) * ramp(f, 0, 0.05)));
        beads.setMatrixAt(i, mm.compose(v, q, sc));
      }
      beads.instanceMatrix.needsUpdate = true;
      beadMat.opacity = Math.min(1, 0.3 + 0.7 * current) * kit.fade;
    },
    dispose() {
      for (const l of lights) l.dispose();
    },
  };
}

type Solo = <O extends THREE.Object3D>(o: O) => O;
type Inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => THREE.InstancedMesh;
type Merge = (geos: THREE.BufferGeometry[]) => THREE.BufferGeometry;

/**
 * The swing pot's year: panels behind it, heat exchangers on its shell, an ingot stack beside it,
 * snow in the winter, and a light that stands high in summer and low in winter.
 */
function swingExtras(
  kit: Kit,
  root: THREE.Group,
  inst: Inst,
  merge: Merge,
  molten: THREE.MeshStandardMaterial,
  ventGlows: THREE.Sprite[],
) {
  const { T, m } = kit;

  // Heat exchangers on both long walls: finned boxes on a header that leads to a fan at the end.
  const hx = kit.group(root);
  const boxes: THREE.BufferGeometry[] = [];
  for (const z of [-1, 1]) {
    for (let k = 0; k < 6; k++)
      boxes.push(
        kit
          .box(0.44, 0.5, 0.07, 0.01)
          .translate(-L / 2 + 0.33 + k * ((L - 0.1) / 6), 0.72, z * (W / 2 + 0.13)),
      );
    boxes.push(
      kit
        .cyl(0.05, 0.05, L + 0.5, 12)
        .rotateZ(Math.PI / 2)
        .translate(0.15, 1.02, z * (W / 2 + 0.17)),
    );
  }
  kit.mesh(merge(boxes), m.steel, hx);
  const fanBox = kit.group(hx, [L / 2 + 0.55, 0.75, 0]);
  kit.mesh(kit.box(0.5, 0.7, 1.1, 0.04), m.paint, fanBox);
  for (const z of [-1, 1])
    kit.mesh(kit.box(0.4, 0.09, 0.12), m.steel, fanBox, [-0.2, 0.27, z * (W / 2 + 0.06)]);
  kit.mesh(
    new T.CircleGeometry(0.3, kit.seg(24)),
    m.rubber,
    fanBox,
    [0.252, 0, 0],
    [0, Math.PI / 2, 0],
  );
  const fan = kit.group(fanBox, [0.27, 0, 0]);
  kit.spinner(fan, "x");
  const blades: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++)
    blades.push(
      kit
        .box(0.02, 0.26, 0.08)
        .translate(0, 0.14, 0)
        .rotateX((k / 5) * Math.PI * 2),
    );
  blades.push(kit.cyl(0.05, 0.05, 0.05, 12).rotateZ(Math.PI / 2));
  kit.mesh(merge(blades), m.alu, fan);
  kit.part(hx, [0, 0, 0.45], [0, 0, 0], 5);

  // The panels behind the pot, tilted to the Sun, and their snow.
  const cells = kit.canvas(128, 192, (g) => {
    g.fillStyle = "#0f1c33";
    g.fillRect(0, 0, 128, 192);
    g.strokeStyle = "rgba(190,205,225,0.55)";
    g.lineWidth = 1.5;
    for (let x = 0; x <= 128; x += 21.3) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 192);
      g.stroke();
    }
    for (let y = 0; y <= 192; y += 21.3) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(128, y);
      g.stroke();
    }
  });
  const panelMat = kit.std({
    map: cells,
    roughness: 0.25,
    metalness: 0.3,
    emissive: "#8fb8ff",
    emissiveIntensity: 0,
  });
  const snowMat = kit.std({ color: "#f3f6fa", roughness: 0.9, transparent: true, opacity: 0 });
  const array = kit.group(root, [0, 0, -2.35]);
  const PW = 0.92;
  const snows: THREE.Mesh[] = [];
  const legs: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const x = -1.45 + k * 0.97;
    // Tilted to face the Sun on the camera's side, low edge toward the pot.
    const panel = kit.group(array, [x, 0.95, 0], [0.62, 0, 0]);
    kit.mesh(kit.box(PW, 0.03, 1.4), m.alu, panel, [0, -0.02, 0]);
    kit.mesh(
      new T.PlaneGeometry(PW - 0.04, 1.36),
      panelMat,
      panel,
      [0, 0.0, 0],
      [-Math.PI / 2, 0, 0],
    );
    const snow = kit.mesh(
      kit.box(PW - 0.02, 1, 1.38).translate(0, 0.5, 0),
      snowMat,
      panel,
      [0, 0.003, 0],
    );
    snow.scale.y = 0.001;
    snow.userData.noGhost = true;
    kit.live(snow);
    snows.push(snow);
    // A leg under each edge, up to the tilted frame.
    for (const zl of [-0.45, 0.45]) {
      const h = 0.95 - zl * Math.sin(0.62) - 0.04;
      legs.push(kit.box(0.06, h, 0.06).translate(x, h / 2, zl * Math.cos(0.62)));
    }
  }
  kit.mesh(merge(legs), m.alu, array);
  kit.part(array, [0, 0, -0.6], [0, 0, 0], 6);
  // Snow on the ground, kept off an oval round the pot, whose heat melts it. It fills just less
  // than one fleet cell, so the copies' snow meets without overlapping.
  const field = new T.Shape();
  field.moveTo(-2.9, -2.2);
  field.lineTo(3.2, -2.2);
  field.lineTo(3.2, 2.3);
  field.lineTo(-2.9, 2.3);
  field.closePath();
  const melt = new T.Path();
  melt.absellipse(0, 0, 2.25, 1.35, 0, Math.PI * 2, true, 0);
  field.holes.push(melt);
  const ground = kit.mesh(
    new T.ShapeGeometry(field, kit.seg(32)),
    snowMat,
    root,
    [0, 0.012, 0],
    [-Math.PI / 2, 0, 0],
  );
  ground.userData.noGhost = true;

  // The cable from the panels to the bus: the path the current's beads follow.
  const cablePts: [number, number, number][] = [
    [-1.45, 0.45, -2.1],
    [-1.6, 0.06, -1.7],
    [-1.6, 0.06, -1.35],
    [-1.2, 0.34, -(W / 2 + 0.3)],
    [-0.9, 0.34, -(W / 2 + 0.3)],
    [-0.9, BEAM + 0.3, -(W / 2 + 0.3)],
    [-0.9, BEAM + 0.3, -0.3],
    [0.3, BEAM, -0.3],
  ];
  const cable = kit.mesh(kit.tube(cablePts.slice(0, 4), 0.03, 30, 6), m.rubber, root);
  // The cable comes in with the panel array it runs from, not hanging there before it.
  kit.part(cable, [0, 0, -0.6], [0, 0, 0], 6);
  // The beads ride the cable's top and then the conductors' outer faces, never inside the metal.
  const path = new T.CatmullRomCurve3(
    (
      [
        [-1.45, 0.5, -2.1],
        [-1.6, 0.11, -1.7],
        [-1.6, 0.11, -1.35],
        ...onBars(-0.9, -1.2),
        [0.3, BEAM + 0.03, BEAM_FACE],
      ] as [number, number, number][]
    ).map((x) => new T.Vector3(...x)),
    false,
    "catmullrom",
    0.1,
  );

  // The ingot stack: each layer laid across the one below, as stacks are.
  const NI = 24;
  const ingot = kit.keep(new T.BoxGeometry(0.42, 0.1, 0.13));
  const ingotMat = kit.std({ color: "#c7ccd2", roughness: 0.35, metalness: 0.9 });
  const ingots = inst(ingot, ingotMat, NI);
  root.add(ingots);
  const homes = Array.from({ length: NI }, (_, i) => {
    const layer = Math.floor(i / 4);
    const k = (i % 4) - 1.5;
    const across = layer % 2 === 1;
    return {
      pos: new T.Vector3(
        2.85 + (across ? k * 0.105 : 0),
        0.05 + layer * 0.1,
        0.95 + (across ? 0 : k * 0.105),
      ),
      yaw: across ? Math.PI / 2 : 0,
    };
  });
  kit.mesh(kit.box(0.6, 0.04, 0.6), m.dark, root, [2.85, 0.0, 0.95]);

  // Snowflakes, drifting down through the winter.
  const NF = kit.count(240, 90);
  const flakeMat = kit.keep(
    new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }),
  );
  const flakes = inst(kit.keep(new T.IcosahedronGeometry(1, 0)), flakeMat, NF);
  root.add(flakes);
  const fSeeds = Array.from({ length: NF }, () => [kit.rand(), kit.rand(), kit.rand(), kit.rand()]);

  // The season's light: high and strong in summer, low, weak and warm in winter.
  const sun = new T.DirectionalLight("#fff2dc", 0);
  root.add(sun);
  root.add(sun.target);
  sun.target.position.set(0.3, 0.6, -0.5);

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const e = new T.Euler();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const hot = new T.Color("#ffb04a");
  const banked = new T.Color("#ff3a0c");
  const fanSpin = phase();

  return {
    lights: [sun],
    path,
    update(time: number, run: number, p: number, _c: number) {
      // Summer while the story builds and runs; the turn of the year from 0.5; winter from 0.72.
      const winter = ramp(p, 0.5, 0.72);
      const current = run * mix(1, 0.14, winter);
      // The bath warms up as it starts, then holds hot: at idle it is banked, never cold.
      const warm = ramp(p, 0.08, 0.3);
      const heat = warm * mix(0.35, 1, current);
      molten.emissive.copy(banked).lerp(hot, ramp(heat, 0.4, 0.95));
      molten.emissiveIntensity = (0.4 + 2.2 * heat) * warm * kit.fade;
      for (const g of ventGlows) g.material.opacity = 0.5 * heat * heat * kit.fade;
      // The exchangers shed heat at full current and close as it falls.
      fan.rotation.x = fanSpin(time, 9 * kit.speed * ramp(current, 0.3, 0.9));

      // The light: its height and strength follow the season.
      const elev = mix(1.05, 0.2, winter);
      const az = 0.45;
      sun.position.set(
        Math.cos(elev) * Math.cos(az) * 8,
        Math.sin(elev) * 8,
        Math.cos(elev) * Math.sin(az) * 8,
      );
      sun.intensity = mix(1.25, 0.35, winter);
      sun.color.setRGB(1, mix(0.95, 0.72, winter), mix(0.86, 0.5, winter));
      panelMat.emissiveIntensity = 0.22 * (1 - winter) * ramp(p, 0.1, 0.3) * kit.fade;

      // Snow falls through the winter and lies on the panels and the ground.
      const fall = ramp(p, 0.6, 0.7) * (1 - ramp(p, 0.97, 1));
      // The snow cover thickens slowly: the ground ring is a large share of the frame.
      const lying = ramp(p, 0.58, 0.94);
      snowMat.opacity = 0.85 * lying;
      for (const s of snows) s.scale.y = Math.max(0.001, 0.035 * lying);
      flakeMat.opacity = 0.85 * fall;
      // With no snow falling the flakes are hidden and left alone, rather than re-sent each frame.
      flakes.visible = fall > 0;
      if (flakes.visible)
        for (let i = 0; i < NF; i++) {
          const [a, b, d, f] = fSeeds[i] as number[];
          const y =
            3.4 * (1 - mod(time * 0.05 * (0.6 + 0.4 * (f as number)) + (a as number) + p * 2, 1));
          const sway = Math.sin(time * 0.7 + (d as number) * 9) * 0.12;
          v.set(-2.4 + 5.6 * (b as number) + sway, y, -3 + 4.6 * (d as number));
          sc.setScalar(Math.max(1e-4, 0.016 * fall * ramp(y, 0, 0.2)));
          e.set(time * (f as number), d as number, 0);
          flakes.setMatrixAt(i, mm.compose(v, q.setFromEuler(e), sc));
        }
      if (flakes.visible) flakes.instanceMatrix.needsUpdate = true;

      // Ingots stack up through the summer and go out through the winter, top ones first.
      const n = NI * (ramp(p, 0.26, 0.5) - ramp(p, 0.7, 0.96));
      for (let i = 0; i < NI; i++) {
        const h = homes[i] as (typeof homes)[number];
        const k = Math.min(1, Math.max(0, n - i));
        sc.setScalar(Math.max(1e-4, k));
        e.set(0, h.yaw, 0);
        v.copy(h.pos);
        v.y += (1 - k) * 0.12;
        ingots.setMatrixAt(i, mm.compose(v, q.setFromEuler(e), sc));
      }
      ingots.instanceMatrix.needsUpdate = true;
      return current;
    },
  };
}

/**
 * The Tidecell's days: gas-gap panels on its walls with the helium bottle and vacuum pump that
 * work them, oxygen rising off the inert anodes in the section, and a window onto the sky.
 */
function smeltExtras(
  kit: Kit,
  root: THREE.Group,
  solo: Solo,
  inst: Inst,
  merge: Merge,
  molten: THREE.MeshStandardMaterial,
  padMat: THREE.MeshStandardMaterial,
  lift: THREE.Group,
  straps: THREE.Mesh[],
) {
  const { T, m } = kit;
  // The Tidecell's bath holds one heat day and night, so its colour is set once.
  molten.emissive.set("#ff8a2a");

  // The gas-gap walls: an outer skin on both long walls, standing off the shell across a narrow
  // gap. The skin glows when heat crosses the gap; the gap itself shows in the section.
  const wallMat = kit.std({
    color: "#5a5f66",
    roughness: 0.5,
    metalness: 0.6,
    emissive: "#ff5a1a",
    emissiveIntensity: 0,
  });
  const gapMat = kit.std({
    color: "#100806",
    emissive: "#ff7a2a",
    emissiveIntensity: 0,
    roughness: 0.7,
  });
  const skin = kit.group(root);
  const skins: THREE.BufferGeometry[] = [];
  const gaps: THREE.BufferGeometry[] = [];
  const bay = (L - 0.1) / 6;
  for (const z of [-1, 1]) {
    for (let k = 0; k < 6; k++)
      skins.push(
        kit
          .box(bay - 0.09, 0.66, 0.035, 0.01)
          .translate(-L / 2 + 0.05 + (k + 0.5) * bay, 0.72, z * (W / 2 + 0.075)),
      );
    gaps.push(kit.box(L - 0.12, 0.66, 0.035).translate(-0.02, 0.72, z * (W / 2 + 0.035)));
  }
  kit.mesh(merge(skins), wallMat, skin);
  kit.mesh(merge(gaps), gapMat, skin);
  // A manifold along each wall's top joins the gaps to the helium bottle and the pump.
  const pipes: THREE.BufferGeometry[] = [];
  for (const z of [-1, 1])
    pipes.push(
      kit
        .cyl(0.03, 0.03, L + 0.3, 10)
        .rotateZ(Math.PI / 2)
        .translate(-0.15, 1.08, z * (W / 2 + 0.1)),
    );
  pipes.push(
    kit
      .cyl(0.03, 0.03, W + 0.2, 10)
      .rotateX(Math.PI / 2)
      .translate(-L / 2 - 0.3, 1.08, 0),
  );
  kit.mesh(merge(pipes), m.steel, skin);
  kit.part(skin, [0, 0, 0.4], [0, 0, 0], 5);

  // The helium bottle and the vacuum pump, at the end away from the cut.
  const plant = kit.group(root, [-L / 2 - 0.55, 0, 0]);
  const bottle = kit.std({ color: "#8a6a2a", roughness: 0.4, metalness: 0.5 });
  kit.mesh(kit.cyl(0.17, 0.17, 1.2, 24), bottle, plant, [0, 0.62, 0.45]);
  kit.mesh(
    new T.SphereGeometry(0.17, kit.seg(20), 10, 0, Math.PI * 2, 0, Math.PI / 2),
    bottle,
    plant,
    [0, 1.22, 0.45],
  );
  kit.mesh(kit.cyl(0.04, 0.05, 0.12, 12), m.steel, plant, [0, 1.42, 0.45]);
  kit.mesh(
    kit.tube(
      [
        [0, 1.46, 0.45],
        [0.1, 1.3, 0.3],
        [0.25, 1.08, 0.1],
      ],
      0.02,
      16,
      6,
    ),
    m.steel,
    plant,
  );
  kit.mesh(kit.box(0.5, 0.42, 0.55, 0.04), m.paint, plant, [0, 0.21, -0.4]);
  kit.mesh(kit.cyl(0.13, 0.13, 0.12, 20).rotateZ(Math.PI / 2), m.dark, plant, [-0.27, 0.24, -0.4]);
  const rotor = kit.group(plant, [-0.34, 0.24, -0.4]);
  kit.spinner(rotor, "x");
  const vanes: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) vanes.push(kit.box(0.015, 0.2, 0.05).rotateX((k / 4) * Math.PI));
  kit.mesh(merge(vanes), m.alu, rotor);
  kit.mesh(
    kit.tube(
      [
        [0.1, 0.42, -0.4],
        [0.2, 0.8, -0.2],
        [0.25, 1.08, -0.05],
      ],
      0.025,
      16,
      6,
    ),
    m.steel,
    plant,
  );
  kit.part(plant, [-0.5, 0, 0], [0, 0, 0], 6);

  // Oxygen off the inert anodes: bubbles rising past their faces in the section.
  const NO = kit.count(60, 24);
  const bubbleMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#fff1d8",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const bubbles = inst(kit.keep(new T.SphereGeometry(1, 10, 8)), bubbleMat, NO);
  root.add(bubbles);
  const bSeeds = Array.from({ length: NO }, () => [kit.rand(), kit.rand(), kit.rand()]);

  // The window behind the cell: the sky's light by day, deep blue at night.
  const sky = kit.std({
    color: "#05070c",
    emissive: "#bcd6ff",
    emissiveIntensity: 0,
    transparent: true,
    opacity: 1,
  });
  const win = solo(kit.group(root, [0, 0, -2.6]));
  const panes: THREE.BufferGeometry[] = [];
  const mullions: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    panes.push(new T.PlaneGeometry(0.9, 2.1).translate(-1.43 + k * 0.95, 1.65, 0));
    mullions.push(kit.box(0.06, 2.3, 0.08).translate(-1.905 + k * 0.95, 1.65, 0.02));
  }
  mullions.push(kit.box(0.06, 2.3, 0.08).translate(1.905, 1.65, 0.02));
  for (const y of [0.55, 2.75]) mullions.push(kit.box(3.9, 0.08, 0.08).translate(0, y, 0.02));
  const paneMesh = kit.mesh(merge(panes), sky, win);
  // The frame fades with the sky, so the window is gone before the fleet's first copy grows in
  // behind it.
  const frameMat = kit.std({ color: "#1b1d22", roughness: 0.6, transparent: true, opacity: 1 });
  const frameMesh = kit.mesh(merge(mullions), frameMat, win);
  solo(paneMesh);
  solo(frameMesh);

  // Daylight through the window.
  const day = new T.DirectionalLight("#dfe9ff", 0);
  day.position.set(0.6, 5, -5);
  root.add(day);
  root.add(day.target);
  day.target.position.set(0, 0.8, 0);

  const path = new T.CatmullRomCurve3(
    (
      [...onBars(0.9, -L / 2 - 0.4), [-0.6, BEAM + 0.03, BEAM_FACE]] as [number, number, number][]
    ).map((x) => new T.Vector3(...x)),
    false,
    "catmullrom",
    0.1,
  );
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const pump = phase();
  const rise = phase();
  const nightSky = new T.Color("#1a2b55");
  const daySky = new T.Color("#cfe2ff");

  return {
    lights: [day],
    path,
    update(time: number, run: number, p: number, c: number) {
      // Noon at a quarter of each day; the light comes and goes over a long twilight.
      const u = Math.cos(2 * Math.PI * (c - 0.25));
      // Close to a plain sinusoid, with a short hold at noon and midnight: a steeper twilight would
      // change the whole room's light in one step of the story.
      const sun = Math.min(1, Math.max(0, 0.5 + 0.62 * u));
      const on = ramp(p, 0.1, 0.3);
      // Full current by day, four tenths overnight.
      const current = run * mix(0.4, 1, sun);
      // Helium fills the gap by day and is pumped out at dusk: the skin glows only while it is in.
      const filled = sun * on;
      wallMat.emissiveIntensity = 0.55 * filled * kit.fade;
      gapMat.emissiveIntensity = 1.3 * filled * kit.fade;
      molten.emissiveIntensity = 2.1 * on * kit.fade;
      padMat.emissiveIntensity = 0.12 * on * kit.fade;
      // The pump holds the vacuum through the night.
      rotor.rotation.x = pump(time, 14 * kit.speed * (1 - sun) * run);
      // The anodes rise as the current falls, widening the gap; the straps stretch to follow.
      const up = 0.11 * (1 - sun) * run;
      lift.position.y = up;
      for (const s of straps) s.scale.y = Math.max(0.01, 0.17 - up);
      // Oxygen streams off the anodes at the rate the current sets.
      const r = rise(time, 0.35 * kit.speed * (0.4 + current)) + p * 2;
      bubbleMat.opacity = 0.7 * on * kit.fade;
      for (let i = 0; i < NO; i++) {
        const [a, b, d] = bSeeds[i] as number[];
        const f = mod(r + (a as number), 1);
        // Out from under the blocks, up the channel between the rows or the slit beside the
        // ledge, through the bath to the crust.
        const edge = ROWS[1] as number;
        const z =
          (b as number) < 0.7
            ? ((d as number) - 0.5) * 2 * (edge - AD / 2 - 0.015)
            : (i % 2 ? 1 : -1) * (edge + AD / 2 + 0.015);
        const y = PAD + ACD + up * 0.5 + f * (BATH - PAD - ACD - 0.02);
        v.set(INNER + 0.012, y, z);
        const k = current * ramp(f, 0, 0.1) * (1 - ramp(f, 0.85, 1));
        sc.setScalar(Math.max(1e-4, (0.012 + 0.012 * (d as number)) * k));
        bubbles.setMatrixAt(i, mm.compose(v, q, sc));
      }
      bubbles.instanceMatrix.needsUpdate = true;
      // The sky through the window, and the daylight it lets in.
      const shown = 1 - ramp(p, 0.36, 0.46);
      sky.emissive.copy(nightSky).lerp(daySky, sun);
      sky.emissiveIntensity = mix(0.3, 0.8, sun) * shown;
      sky.opacity = shown;
      frameMat.opacity = shown;
      win.visible = p < 0.46;
      day.intensity = 0.6 * sun;
      return current;
    },
  };
}
