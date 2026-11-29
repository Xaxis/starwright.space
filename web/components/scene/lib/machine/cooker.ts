/**
 * The Evening Pot in place of the battery module (act cooker): a household kitchen whose cooking
 * heat is stored at noon and used after dark. A plastered back and side wall, a lean-to roof of
 * corrugated sheet on timber posts, and two solar panels on the roof, wired straight down to the
 * heat store on the floor: an insulated drum, cut open at the front, around a finned steel tank of
 * erythritol with a hot well in its top. Beside it, on the bench, the pressure pot waits.
 *
 * At noon a high Sun lights the panels, current runs down the cable into the tank's elements, and
 * the white erythritol melts up from the bottom into a warm clear liquid. The afternoon wanes, the
 * light goes low and gold and then is gone. After dark the pot is slid along the bench and seated
 * in the hot well, heat flows into it as the store slowly freezes again, and its valve steams. The
 * fleet is homes, each with its own panels and store.
 */
import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The store's outer radius and height, the tank's inner radius and height, the well's radius
 * and depth, and the bench top's height. */
const R = 0.36;
const H = 0.56;
const TR = 0.25;
const TH = 0.36;
const TB = 0.1;
const WR = 0.21;
const WD = 0.2;
const BENCH = H;
/** Where the store and the pot's waiting place stand. */
const SX = -0.1;
const SZ = -0.15;
const PX = 0.72;
/** The roof's front and back heights, its depth and its pitch. */
const FRONT = 1.75;
const BACK = 2.35;
const DEPTH = 2.3;
const PITCH = Math.atan2(BACK - FRONT, DEPTH);
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function cooker(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const clock = phase();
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

  const plaster = kit.std({ color: "#b88c62", roughness: 0.95 });
  const floorMat = kit.std({ color: "#6c645a", roughness: 0.95 });
  const timber = kit.std({ color: "#6a4a30", roughness: 0.8 });

  // The floor slab, the back wall and the side wall.
  const house = kit.group(root);
  kit.mesh(kit.box(3.0, 0.08, DEPTH + 0.2, 0.02), floorMat, house, [0, 0.04, 0]);
  kit.mesh(kit.box(3.0, BACK, 0.16), plaster, house, [0, BACK / 2, -DEPTH / 2]);
  const side = new T.Shape();
  side.moveTo(-DEPTH / 2, 0);
  side.lineTo(DEPTH / 2, 0);
  // Turned a quarter round below, the shape's +x end becomes the back: so the tall end goes there.
  side.lineTo(DEPTH / 2, BACK);
  side.lineTo(-DEPTH / 2, FRONT);
  side.closePath();
  const sideGeo = new T.ExtrudeGeometry(side, { depth: 0.16, bevelEnabled: false });
  sideGeo.rotateY(Math.PI / 2).translate(-1.5, 0, 0);
  kit.mesh(sideGeo, plaster, house);
  kit.shadow(1.9, 1.5, root);
  kit.part(house, [0, -0.3, 0], [0, 0, 0], 0);

  // A post at the open corner and the beam along the front, then the lean-to roof of corrugated
  // sheet. The walls carry the rest, so nothing stands between the camera and the store.
  const posts: THREE.BufferGeometry[] = [
    kit.box(0.1, FRONT, 0.1).translate(1.4, FRONT / 2, DEPTH / 2 - 0.05),
    kit.box(3.0, 0.1, 0.12).translate(0, FRONT - 0.05, DEPTH / 2 - 0.05),
  ];
  kit.part(kit.mesh(merge(posts), timber, root), [0, 0.4, 0.2], [0, 0, 0], 0.5);
  const ridges = kit.canvas(256, 32, (g) => {
    for (let x = 0; x < 256; x++) {
      const v = 120 + Math.round(70 * Math.sin((x / 256) * Math.PI * 24));
      g.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
      g.fillRect(x, 0, 1, 32);
    }
  });
  const sheet = kit.std({ map: ridges, color: "#aab1b8", roughness: 0.45, metalness: 0.6 });
  const roof = kit.group(root, [0, (FRONT + BACK) / 2 + 0.05, 0], [PITCH, 0, 0]);
  const run2 = Math.hypot(DEPTH + 0.4, BACK - FRONT);
  kit.mesh(kit.box(3.2, 0.04, run2), sheet, roof);
  kit.part(roof, [0, 0.6, 0], [0.1, 0, 0], 1);

  // Two panels on the roof, facing the Sun on the open side.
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
    emissive: "#9cc2ff",
    emissiveIntensity: 0,
  });
  const panels = kit.group(roof, [0, 0.06, 0]);
  for (const x of [-0.55, 0.45]) {
    kit.mesh(kit.box(0.9, 0.035, 1.45, 0.01), m.alu, panels, [x, 0, 0]);
    kit.mesh(
      new T.PlaneGeometry(0.86, 1.41),
      panelMat,
      panels,
      [x, 0.019, 0],
      [-Math.PI / 2, 0, 0],
    );
  }
  kit.part(panels, [0, 0.5, 0], [0, 0, 0.15], 2);

  // The cable: off the roof's front edge, down the post, along the floor into the store.
  const cablePts: [number, number, number][] = [
    [0.45, FRONT + 0.1, 0.5],
    [1.0, FRONT - 0.04, DEPTH / 2 - 0.12],
    [1.36, FRONT - 0.2, DEPTH / 2 + 0.01],
    [1.36, 0.3, DEPTH / 2 + 0.01],
    [1.2, 0.1, DEPTH / 2 - 0.15],
    [0.45, 0.1, 0.2],
    [0.3, 0.12, -0.2],
    [0.28, 0.22, -0.27],
  ];
  kit.mesh(kit.tube(cablePts, 0.018, 60, 6), m.rubber, root);
  const path = new T.CatmullRomCurve3(
    cablePts.map((x) => new T.Vector3(...x)),
    false,
    "catmullrom",
    0.2,
  );

  // The bench along the open side, where the pot waits.
  const bench = kit.group(root);
  kit.mesh(kit.box(0.82, 0.05, 0.62, 0.01), timber, bench, [PX, BENCH - 0.025, SZ]);
  const legs: THREE.BufferGeometry[] = [];
  for (const dx of [-0.34, 0.34])
    for (const dz of [-0.25, 0.25])
      legs.push(kit.box(0.05, BENCH - 0.05, 0.05).translate(PX + dx, (BENCH - 0.05) / 2, SZ + dz));
  kit.mesh(merge(legs), timber, bench);
  kit.part(bench, [0.4, 0, 0.2], [0, 0.3, 0], 2.5);

  // The store: a cream drum cut open at the front over a quarter turn, the mineral wool in the
  // cut, and the steel tank inside it with its own cut, so the erythritol shows.
  const store = kit.group(root, [SX, 0, SZ]);
  const cream = kit.std({ color: "#e9e3d5", roughness: 0.55, side: T.DoubleSide });
  const wool = kit.std({ color: "#cdb56c", roughness: 1, side: T.DoubleSide });
  const tank = kit.std({ color: "#b9bec4", roughness: 0.3, metalness: 0.9, side: T.DoubleSide });
  const gap = Math.PI / 2;
  // Cylinders measure theta from +z toward +x; the open quarter faces the camera's path, which
  // runs from the front round toward the open side. Rings, laid flat, measure it a quarter turn on.
  const open = 0.2;
  const flat = -Math.PI / 2;
  const th0 = open + gap / 2;
  const th1 = Math.PI * 2 - gap;
  kit.mesh(new T.CylinderGeometry(R, R, H - 0.06, kit.seg(40), 1, true, th0, th1), cream, store, [
    0,
    (H - 0.06) / 2 + 0.03,
    0,
  ]);
  kit.mesh(new T.CylinderGeometry(R, R, 0.03, kit.seg(40)), cream, store, [0, 0.015, 0]);
  // The lid of the drum: a ring round the well.
  kit.mesh(
    new T.RingGeometry(WR + 0.02, R, kit.seg(40), 1, th0 + flat, th1),
    cream,
    store,
    [0, H, 0],
    [-Math.PI / 2, 0, 0],
  );
  // Wool faces either side of the cut, and the wool's top inside the cut.
  for (const a of [th0, th0 + th1]) {
    const face = kit.mesh(new T.PlaneGeometry(R - TR - 0.01, H - 0.06), wool, store);
    face.position.set(
      Math.sin(a) * (R + TR) * 0.5,
      (H - 0.06) / 2 + 0.03,
      Math.cos(a) * (R + TR) * 0.5,
    );
    face.rotation.y = a - Math.PI / 2;
  }
  kit.mesh(
    new T.RingGeometry(TR + 0.01, R, kit.seg(20), 1, open - gap / 2 + flat, gap),
    wool,
    store,
    [0, H - 0.005, 0],
    [-Math.PI / 2, 0, 0],
  );
  // The tank wall, with its own cut, and its floor.
  kit.mesh(new T.CylinderGeometry(TR, TR, TH, kit.seg(36), 1, true, th0, th1), tank, store, [
    0,
    TB + TH / 2,
    0,
  ]);
  kit.mesh(new T.CylinderGeometry(TR, TR, 0.015, kit.seg(36)), tank, store, [0, TB, 0]);
  // The hot well: a steel cup sunk in the top, open to the sky.
  kit.mesh(kit.cyl(WR, WR, WD, 32, true), tank, store, [0, H - WD / 2, 0]);
  kit.mesh(
    new T.CircleGeometry(WR, kit.seg(32)),
    tank,
    store,
    [0, H - WD, 0],
    [-Math.PI / 2, 0, 0],
  );
  kit.mesh(
    new T.RingGeometry(WR, WR + 0.025, kit.seg(32)),
    m.dark,
    store,
    [0, H + 0.002, 0],
    [-Math.PI / 2, 0, 0],
  );
  // The controller on its flank, its lamp lit while the panels charge.
  const lampMat = kit.std({ color: "#0c1a0f", emissive: "#5dff8a", emissiveIntensity: 0 });
  const ctrl = kit.group(
    store,
    [Math.sin(1.9) * (R + 0.03), 0.3, Math.cos(1.9) * (R + 0.03)],
    [0, 1.9, 0],
  );
  kit.mesh(kit.box(0.12, 0.16, 0.05, 0.01), m.dark, ctrl);
  kit.mesh(kit.box(0.025, 0.025, 0.01), lampMat, ctrl, [0, 0.04, 0.03]);
  kit.part(store, [0, 0.45, 0.1], [0, 0.4, 0], 3);

  // Inside the tank: erythritol, white and crystalline where solid, warm and clear where molten.
  // Below the well's floor it fills the tank; beside the well it is a ring round it. It melts up
  // from the element in the floor, and freezes back from the top as it gives its heat away.
  const inner = kit.group(store);
  const solidMat = kit.std({ color: "#f3f0e8", roughness: 0.85 });
  const liquidMat = kit.std({
    color: "#ffd9a0",
    roughness: 0.1,
    transparent: true,
    opacity: 0.82,
    emissive: "#ff9a3c",
    emissiveIntensity: 0,
  });
  const fill = TR - 0.012;
  const WB = H - WD;
  const TT = TB + TH;
  const LO = WB - TB;
  const HI = TT - WB;
  const disc = (y0: number) =>
    new T.CylinderGeometry(fill, fill, 1, kit.seg(32)).translate(0, y0, 0);
  const ring = (y0: number) =>
    kit.lathe(
      [
        [WR + 0.006, y0 - 0.5],
        [fill, y0 - 0.5],
        [fill, y0 + 0.5],
        [WR + 0.006, y0 + 0.5],
        [WR + 0.006, y0 - 0.5],
      ],
      32,
    );
  const liquidLow = kit.mesh(disc(0.5), liquidMat, inner, [0, TB, 0]);
  const solidLow = kit.mesh(disc(-0.5), solidMat, inner, [0, WB, 0]);
  const liquidHigh = kit.mesh(ring(0.5), liquidMat, inner, [0, WB, 0]);
  const solidHigh = kit.mesh(ring(-0.5), solidMat, inner, [0, TT, 0]);
  const pcm = [liquidLow, solidLow, liquidHigh, solidHigh];
  for (const x of pcm) kit.live(x);
  // The heating element: a coil in the tank floor, warm while the panels feed it.
  const elementMat = kit.std({
    color: "#3a2a22",
    emissive: "#ff6a2a",
    emissiveIntensity: 0,
    roughness: 0.5,
  });
  kit.mesh(
    new T.TorusGeometry(TR * 0.62, 0.012, 6, kit.seg(32)).rotateX(Math.PI / 2),
    elementMat,
    inner,
    [0, TB + 0.03, 0],
  );

  // The pressure pot: steel body, black lid with handles, and its weighted valve. It moves on its
  // own inside its part: along the bench, over the well, and down into it.
  const potRig = kit.group(root, [PX, BENCH, SZ]);
  const pot = kit.group(potRig);
  kit.live(pot);
  const PR = WR - 0.025;
  kit.mesh(
    kit.lathe(
      [
        [0.0, 0],
        [PR - 0.02, 0],
        [PR, 0.02],
        [PR, 0.27],
        [PR + 0.012, 0.28],
      ],
      36,
    ),
    m.steel,
    pot,
  );
  kit.mesh(
    kit.lathe(
      [
        [PR + 0.015, 0.275],
        [PR + 0.012, 0.3],
        [PR * 0.6, 0.33],
        [0.03, 0.34],
        [0, 0.34],
      ],
      36,
    ),
    m.dark,
    pot,
  );
  for (const s of [-1, 1])
    kit.mesh(kit.box(0.09, 0.025, 0.04, 0.008), m.rubber, pot, [s * (PR + 0.05), 0.29, 0]);
  kit.mesh(kit.cyl(0.012, 0.012, 0.04, 10), m.steel, pot, [0.06, 0.355, 0]);
  kit.mesh(kit.cyl(0.024, 0.02, 0.03, 12), m.dark, pot, [0.06, 0.385, 0]);
  kit.part(potRig, [0.35, 0.3, 0.3], [0, 0.6, 0], 4);
  const valve = new T.Vector3(0.06, 0.41, 0);

  // Current down the cable, steam from the valve.
  const NB = kit.count(18, 8);
  const ball = kit.keep(new T.SphereGeometry(1, 10, 8));
  const beadMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone().multiplyScalar(2),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const beads = inst(ball, beadMat, NB);
  root.add(beads);
  const NS = kit.count(26, 12);
  const steamMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const steam = inst(ball, steamMat, NS);
  root.add(steam);
  const sSeeds = Array.from({ length: NS }, () => [kit.rand(), kit.rand(), kit.rand()]);

  // The Sun: high and white at noon, low and gold in the afternoon, then gone.
  const sun = new T.DirectionalLight("#fff4e0", 0);
  root.add(sun);
  root.add(sun.target);
  sun.target.position.set(0, 0.6, 0);

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const flow = phase();
  const at = new T.Vector3();

  return {
    root,
    size: 2.2,
    start: 2.5,
    centre: [0.1, 0.95, 0],
    setting: "ground",
    look: [1.25, 0.2],
    lookFar: 0.26,
    layout: { kind: "grid", spacing: [4.4, 4.2], count: 640, jitter: 0.08, yaw: 0.35 },
    // After dark the stage's own light falls too, so the evening is dark round the warm store.
    daylight: (p: number) => 0.35 + 0.65 * (1 - ramp(p, 0.4, 0.68)),
    update(time, _dt, run, p) {
      const c = clock(time, 0.2 * kit.speed) + p * 4;
      // The day: noon until near 0.4, the afternoon going gold, dark by two thirds of the way.
      const noon = 1 - ramp(p, 0.38, 0.66);
      const gold = ramp(p, 0.36, 0.54);
      const elev = mix(1.15, 0.12, ramp(p, 0.34, 0.66));
      const az = 1.45;
      sun.position.set(
        Math.cos(elev) * Math.cos(az) * 8,
        Math.sin(elev) * 8,
        Math.cos(elev) * Math.sin(az) * 8,
      );
      sun.intensity = 1.25 * noon;
      sun.color.setRGB(1, mix(0.96, 0.7, gold), mix(0.88, 0.42, gold));
      panelMat.emissiveIntensity = 0.26 * noon * (1 - gold * 0.6) * kit.fade;

      // Charging: the panels feed the elements straight off while the Sun is high.
      const charge = run * noon * (1 - gold * 0.7);
      beadMat.opacity = 0.9 * Math.min(1, 1.6 * charge) * kit.fade;
      const s0 = flow(time, 0.3 * kit.speed * charge) + p * 3;
      for (let i = 0; i < NB; i++) {
        const f = mod(s0 + i / NB, 1);
        path.getPointAt(f, v);
        sc.setScalar(Math.max(1e-4, 0.022 * ramp(charge, 0.02, 0.3) * ramp(f, 0, 0.04)));
        beads.setMatrixAt(i, mm.compose(v, q, sc));
      }
      beads.instanceMatrix.needsUpdate = true;
      elementMat.emissiveIntensity = 1.2 * charge * kit.fade;
      lampMat.emissiveIntensity = 2.2 * charge * kit.fade;

      // The store melts up through the noon, and freezes back a little as it heats the supper.
      const molten = ramp(p, 0.18, 0.46) * (1 - 0.45 * ramp(p, 0.7, 1));
      const hl = TH * molten;
      const low = Math.min(hl, LO);
      const high = Math.max(0, hl - LO);
      liquidLow.scale.y = Math.max(0.001, low);
      solidLow.scale.y = Math.max(0.001, LO - low);
      liquidHigh.scale.y = Math.max(0.001, high);
      solidHigh.scale.y = Math.max(0.001, HI - high);
      liquidMat.emissiveIntensity = 0.35 * ramp(molten, 0, 0.3) * kit.fade;

      // After dark the pot slides along the bench, over the well, and is seated in it.
      const slide = ramp(p, 0.55, 0.67);
      const sink = ramp(p, 0.66, 0.74);
      pot.position.set((SX - PX) * slide, -WD * 0.9 * sink, 0);
      // The valve steams once the pot has come up to pressure.
      const hiss = ramp(p, 0.75, 0.84);
      steamMat.opacity = 0.22 * hiss * kit.fade;
      at.copy(valve).add(pot.position).add(potRig.position);
      for (let i = 0; i < NS; i++) {
        const [a, b, d] = sSeeds[i] as number[];
        const f = mod(c * 0.6 + (a as number), 1);
        const curl = Math.sin(f * 5 + (b as number) * 6) * 0.04 * f;
        v.set(at.x + curl + f * 0.06, at.y + f * 0.6, at.z + ((d as number) - 0.5) * 0.06 * f);
        const r = (0.012 + 0.05 * f) * hiss * ramp(f, 0, 0.1) * (1 - ramp(f, 0.7, 1));
        sc.setScalar(Math.max(1e-4, r));
        steam.setMatrixAt(i, mm.compose(v, q, sc));
      }
      steam.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      sun.dispose();
    },
  };
}
