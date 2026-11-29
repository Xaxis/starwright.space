/**
 * The Zero-Brine Desalinator in place of the membrane cell (act brine): a desert-coast plant laid
 * out left to right in the order the water goes through it.
 *
 * The batch stage: a high-pressure pump, a white membrane vessel on its saddles, and the piston
 * vessel beside it, whose piston (seen through a sight glass) drives each batch through the
 * membranes. The gauge on the vessel's end climbs through each batch as the brine strengthens,
 * then falls as the piston vessel empties completely and refills. Fresh water runs to a clear tank.
 *
 * The reactor: a settling tank, walled in glass here so it can be seen into, where base dosed
 * from a small tank turns the brine's magnesium into white magnesium hydroxide, which falls
 * through the water and settles as a white bed while a rake turns over it.
 *
 * The pans: the softened brine runs out to four shallow salt pans beyond, which fill one by one,
 * go from sea green to the pink of strong brine as they dry, crust over white, and are raked into
 * heaps of salt at the end. The fleet is plants along a coast.
 */
import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The membrane vessel and piston vessel's places, the settling tank's radius and height, and
 * the salt pans' size and the corner they start from. */
const VX = -2.25;
const TR = 0.72;
const TH = 0.72;
const PW = 0.95;
const PD = 0.8;
const PX = 1.75;
const PZ = -1.25;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function brine(kit: Kit): Model {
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
  const concrete = kit.std({ color: "#8a857c", roughness: 0.9 });
  const frp = kit.std({ color: "#eceae4", roughness: 0.35, metalness: 0.05 });
  const sea = kit.std({
    color: "#5fa8b0",
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.7,
  });
  const fresh = kit.std({
    color: "#9fd3ff",
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.75,
    emissive: kit.accent,
    emissiveIntensity: 0,
  });

  // The batch stage on its slab: pump and motor, the membrane vessel, the piston vessel, the gauge.
  const stage = kit.group(root, [VX, 0, 0]);
  kit.mesh(kit.box(2.2, 0.1, 1.9, 0.02), concrete, stage, [0.05, 0.05, 0]);
  kit.shadow(1.3, 1.1, stage, [0.05, 0.11, 0]);
  kit.part(stage, [0, -0.25, 0], [0, 0, 0], 0);
  const vessel = kit.group(stage, [0.1, 0, 0.45]);
  kit.mesh(kit.cyl(0.2, 0.2, 1.6, 32).rotateZ(Math.PI / 2), frp, vessel, [0, 0.55, 0]);
  for (const s of [-1, 1]) {
    kit.mesh(
      new T.SphereGeometry(0.2, kit.seg(24), 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(
        (-s * Math.PI) / 2,
      ),
      m.steel,
      vessel,
      [s * 0.8, 0.55, 0],
    );
    kit.mesh(kit.box(0.12, 0.36, 0.42, 0.02), m.dark, vessel, [s * 0.55, 0.28, 0]);
  }
  kit.part(vessel, [0, 0.45, 0.2], [0, 0, 0.15], 1);
  // The gauge on a post at the vessel's end: a white dial with ticks and a red needle.
  const dialTex = kit.canvas(128, 128, (g) => {
    g.fillStyle = "#f4f2ec";
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#2a2d33";
    g.lineWidth = 3;
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI * 0.75 + (k / 10) * Math.PI * 1.5;
      g.beginPath();
      g.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
      g.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
      g.stroke();
    }
    g.strokeStyle = "#c0392b";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(64, 64, 50, Math.PI * 1.95, Math.PI * 2.25);
    g.stroke();
  });
  const gauge = kit.group(stage, [0.9, 0, 0.88]);
  kit.mesh(kit.cyl(0.025, 0.025, 0.9, 10), m.steel, gauge, [0, 0.45, 0]);
  kit.mesh(kit.cyl(0.13, 0.13, 0.05, 28).rotateZ(Math.PI / 2), m.dark, gauge, [0, 0.95, 0]);
  kit.mesh(
    new T.CircleGeometry(0.115, kit.seg(28)),
    kit.std({ map: dialTex, roughness: 0.6 }),
    gauge,
    [0.027, 0.95, 0],
    [0, Math.PI / 2, 0],
  );
  const needle = kit.group(gauge, [0.033, 0.95, 0]);
  kit.live(needle);
  kit.mesh(
    kit.box(0.006, 0.09, 0.012).translate(0, 0.04, 0),
    kit.std({ color: "#c0392b" }),
    needle,
  );
  kit.part(gauge, [0.3, 0.3, 0], [0, 0, 0], 1.5);
  // The piston vessel: a steel column with a sight glass toward the camera, the piston inside,
  // and the batch's charge of brine above it, pushed out as the piston rises.
  const column = kit.group(stage, [-0.3, 0, -0.45]);
  const CH = 1.25;
  const SLIT = 0.6;
  const facing = 0.62;
  kit.mesh(
    new T.CylinderGeometry(
      0.23,
      0.23,
      CH,
      kit.seg(32),
      1,
      true,
      facing + SLIT / 2,
      Math.PI * 2 - SLIT,
    ),
    kit.std({ color: "#c9ccd1", roughness: 0.22, metalness: 1, side: T.DoubleSide }),
    column,
    [0, 0.12 + CH / 2, 0],
  );
  kit.mesh(
    new T.CylinderGeometry(0.232, 0.232, CH - 0.06, kit.seg(8), 1, true, facing - SLIT / 2, SLIT),
    m.glass,
    column,
    [0, 0.12 + CH / 2, 0],
  ).renderOrder = 4;
  for (const y of [0.12, 0.12 + CH])
    kit.mesh(kit.cyl(0.26, 0.26, 0.06, 32), m.steel, column, [0, y, 0]);
  const inside = kit.std({ color: "#2b3a40", roughness: 0.7, side: T.BackSide });
  kit.mesh(kit.cyl(0.225, 0.225, CH, 24, true), inside, column, [0, 0.12 + CH / 2, 0]);
  const charge = kit.mesh(
    kit.cyl(0.215, 0.215, 1, 24).translate(0, 0.5, 0),
    sea,
    column,
    [0, 0.24, 0],
  );
  kit.live(charge);
  const piston = kit.group(column, [0, 0.16, 0]);
  kit.live(piston);
  kit.mesh(kit.cyl(0.215, 0.215, 0.08, 24), m.dark, piston, [0, 0.04, 0]);
  kit.part(column, [-0.2, 0.5, 0], [0, 0, 0], 2);
  // A pump and its motor at the back of the slab.
  const pump = kit.group(stage, [0.55, 0.1, -0.5]);
  kit.mesh(
    kit.cyl(0.13, 0.13, 0.4, 24).rotateZ(Math.PI / 2),
    kit.std({ color: "#2f5e8a", roughness: 0.4, metalness: 0.5 }),
    pump,
    [-0.1, 0.18, 0],
  );
  kit.mesh(kit.box(0.34, 0.26, 0.26, 0.03), m.paint, pump, [0.27, 0.16, 0]);
  kit.part(pump, [0.3, 0.3, -0.2], [0, 0, 0], 2.5);
  // Pipes: the pump to the column, the column to the vessel.
  const pipes: THREE.BufferGeometry[] = [
    kit.tube(
      [
        [0.35, 0.28, -0.5],
        [0.1, 0.3, -0.5],
        [-0.05, 0.3, -0.45],
      ],
      0.035,
      12,
      6,
    ),
    kit.tube(
      [
        [-0.3, CH + 0.2, -0.45],
        [-0.3, CH + 0.35, 0],
        [-0.55, 0.9, 0.45],
        [-0.6, 0.6, 0.45],
      ],
      0.035,
      20,
      6,
    ),
  ];
  kit.part(kit.mesh(merge(pipes), m.steel, stage), [0, 0.3, 0], [0, 0, 0], 3);

  // Fresh water out to a clear tank at the front.
  const tankFresh = kit.group(root, [VX + 0.45, 0, 1.25]);
  kit.mesh(kit.cyl(0.24, 0.24, 0.6, 28), m.glass, tankFresh, [0, 0.4, 0]).renderOrder = 4;
  kit.mesh(kit.cyl(0.25, 0.25, 0.1, 28), m.dark, tankFresh, [0, 0.05, 0]);
  const freshFill = kit.mesh(
    kit.cyl(0.22, 0.22, 1, 24).translate(0, 0.5, 0),
    fresh,
    tankFresh,
    [0, 0.1, 0],
  );
  kit.live(freshFill);
  kit.part(tankFresh, [0, 0.4, 0.3], [0, 0.5, 0], 3.5);

  // The reactor: a settling tank walled in glass, water in it, the white bed at its floor, a rake.
  const reactor = kit.group(root, [0, 0, 0]);
  kit.mesh(kit.cyl(TR + 0.08, TR + 0.08, 0.1, 40), concrete, reactor, [0, 0.05, 0]);
  kit.mesh(kit.cyl(TR, TR, TH, 40, true), m.glass, reactor, [0, 0.1 + TH / 2, 0]).renderOrder = 4;
  const rims: THREE.BufferGeometry[] = [
    new T.TorusGeometry(TR, 0.025, 8, kit.seg(40)).rotateX(Math.PI / 2).translate(0, 0.1 + TH, 0),
    new T.TorusGeometry(TR, 0.025, 8, kit.seg(40)).rotateX(Math.PI / 2).translate(0, 0.12, 0),
  ];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    rims.push(kit.box(0.04, TH, 0.04).translate(Math.cos(a) * TR, 0.1 + TH / 2, Math.sin(a) * TR));
  }
  kit.mesh(merge(rims), m.steel, reactor);
  kit.mesh(
    kit.cyl(TR - 0.02, TR - 0.02, TH - 0.1, 40),
    kit.std({
      color: "#78b2b6",
      roughness: 0.1,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
    reactor,
    [0, 0.1 + (TH - 0.1) / 2, 0],
  ).renderOrder = 2;
  const sludgeMat = kit.std({ color: "#f2f1ec", roughness: 0.95 });
  const sludge = kit.mesh(
    kit.cyl(TR - 0.03, TR - 0.03, 1, 40).translate(0, 0.5, 0),
    sludgeMat,
    reactor,
    [0, 0.1, 0],
  );
  kit.live(sludge);
  // The rake: a bridge across the tank turning on a centre drive.
  const bridge = kit.group(reactor, [0, 0.1 + TH + 0.06, 0]);
  kit.spinner(bridge, "y");
  kit.mesh(kit.box(TR * 2 + 0.1, 0.06, 0.12, 0.01), m.paint, bridge);
  kit.mesh(kit.cyl(0.02, 0.02, TH - 0.12, 8), m.steel, bridge, [0, -(TH - 0.12) / 2, 0]);
  kit.mesh(kit.box(TR * 1.7, 0.03, 0.04), m.steel, bridge, [0, -(TH - 0.08), 0]);
  kit.mesh(kit.cyl(0.08, 0.08, 0.14, 16), m.dark, reactor, [0, 0.1 + TH + 0.13, 0]);
  kit.part(reactor, [0, -0.3, 0], [0, 0, 0], 4);
  // The base dosing tank beside it.
  const dose = kit.group(root, [0.75, 0, 0.85]);
  kit.mesh(kit.cyl(0.18, 0.18, 0.5, 24), frp, dose, [0, 0.25, 0]);
  kit.mesh(
    kit.cyl(0.07, 0.07, 0.05, 16),
    kit.std({ color: "#2f7ad0", roughness: 0.5 }),
    dose,
    [0, 0.53, 0],
  );
  kit.mesh(
    kit.tube(
      [
        [0, 0.5, 0],
        [-0.2, 0.86, -0.2],
        [-0.4, 0.86, -0.4],
      ],
      0.015,
      14,
      5,
    ),
    m.rubber,
    dose,
  );
  kit.part(dose, [0.2, 0.4, 0.3], [0, 0, 0], 4.5);

  // The salt pans: four shallow pans with earth banks, water, crust, and heaps of salt at the end.
  const banks = kit.std({ color: "#b49a74", roughness: 1 });
  const floorMat = kit.std({ color: "#8a7558", roughness: 1 });
  const pans = kit.group(root);
  const bankGeo: THREE.BufferGeometry[] = [];
  const waters: THREE.MeshStandardMaterial[] = [];
  const crusts: THREE.MeshStandardMaterial[] = [];
  const surfaces: THREE.Mesh[] = [];
  const heaps: THREE.Mesh[] = [];
  for (let k = 0; k < 4; k++) {
    const cx = PX + (k % 2) * (PW + 0.12) + PW / 2;
    const cz = PZ + Math.floor(k / 2) * (PD + 0.12) + PD / 2;
    bankGeo.push(kit.box(PW + 0.12, 0.012, PD + 0.12).translate(cx, 0.006, cz));
    for (const s of [-1, 1]) {
      bankGeo.push(kit.box(PW + 0.12, 0.07, 0.06).translate(cx, 0.035, cz + s * (PD / 2 + 0.03)));
      bankGeo.push(kit.box(0.06, 0.07, PD).translate(cx + s * (PW / 2 + 0.03), 0.035, cz));
    }
    kit.mesh(new T.PlaneGeometry(PW, PD), floorMat, pans, [cx, 0.014, cz], [-Math.PI / 2, 0, 0]);
    const water = kit.std({
      color: "#4f9e9a",
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const crust = kit.std({ color: "#f6f4ef", roughness: 0.9, transparent: true, opacity: 0 });
    const w = kit.mesh(
      new T.PlaneGeometry(PW, PD),
      water,
      pans,
      [cx, 0.03, cz],
      [-Math.PI / 2, 0, 0],
    );
    kit.live(w);
    w.userData.noGhost = true;
    const c = kit.mesh(
      new T.PlaneGeometry(PW, PD),
      crust,
      pans,
      [cx, 0.022, cz],
      [-Math.PI / 2, 0, 0],
    );
    c.userData.noGhost = true;
    waters.push(water);
    crusts.push(crust);
    surfaces.push(w);
    const heap = kit.mesh(kit.cyl(0.0, 0.16, 1, 20).translate(0, 0.5, 0), sludgeMat, pans, [
      cx + PW / 2 - 0.2,
      0.02,
      cz - PD / 2 + 0.2,
    ]);
    heap.scale.set(1e-3, 1e-3, 1e-3);
    heap.userData.noGhost = true;
    kit.live(heap);
    heaps.push(heap);
  }
  kit.mesh(merge(bankGeo), banks, pans);
  kit.part(pans, [0, -0.15, 0], [0, 0, 0], 5);

  // Pipes on sleepers: the column's brine to the reactor, and the reactor's to the pans.
  const toReactor: [number, number, number][] = [
    [VX - 0.3, 0.2, -0.75],
    [VX + 0.6, 0.12, -0.95],
    [-0.9, 0.12, -0.8],
    [-TR - 0.05, 0.3, -0.3],
    [-TR + 0.05, 0.75, -0.1],
  ];
  const toPans: [number, number, number][] = [
    [TR - 0.05, 0.6, -0.2],
    [TR + 0.25, 0.14, -0.35],
    [PX - 0.3, 0.1, -0.6],
    [PX - 0.05, 0.08, PZ + 0.4],
    [PX + 0.2, 0.06, PZ + 0.4],
  ];
  const lines: THREE.BufferGeometry[] = [
    kit.tube(toReactor, 0.035, 40, 6),
    kit.tube(toPans, 0.035, 40, 6),
    kit.tube(
      [
        [VX + 0.95, 0.5, 0.45],
        [VX + 1.0, 0.78, 0.9],
        [VX + 0.5, 0.8, 1.22],
        [VX + 0.45, 0.68, 1.25],
      ],
      0.025,
      20,
      6,
    ),
  ];
  kit.part(kit.mesh(merge(lines), m.alu, root), [0, 0.25, 0], [0, 0, 0], 5.5);
  const curve = (pts: [number, number, number][]) =>
    new T.CatmullRomCurve3(
      pts.map((x) => new T.Vector3(...x)),
      false,
      "catmullrom",
      0.2,
    );
  const paths = [curve(toReactor), curve(toPans)];

  // Brine moving down the lines, white flakes falling in the reactor.
  const ball = kit.keep(new T.SphereGeometry(1, 10, 8));
  const NB = kit.count(14, 6);
  const beadMats = ["#7fd6d0", "#bfe8e0"].map((c) =>
    kit.keep(
      new T.MeshBasicMaterial({
        color: new T.Color(c).multiplyScalar(1.4),
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  const beads = beadMats.map((mat) => {
    const b = inst(ball, mat, NB);
    root.add(b);
    return b;
  });
  const NF = kit.count(80, 30);
  const flakeMat = kit.keep(
    new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }),
  );
  const flakes = inst(kit.keep(new T.IcosahedronGeometry(1, 0)), flakeMat, NF);
  reactor.add(flakes);
  const fSeeds = Array.from({ length: NF }, () => [kit.rand(), kit.rand(), kit.rand()]);

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const flow = phase();
  const rake = phase();
  const greenWater = new T.Color("#4f9e9a");
  const pinkWater = new T.Color("#d98f9a");

  return {
    root,
    size: 3.4,
    start: 3.4,
    centre: [0.55, 0.45, -0.1],
    setting: "ground",
    look: [0.95, 0.5],
    lookFar: 0.3,
    layout: { kind: "grid", spacing: [8.2, 4.4], count: 320, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const on = run * kit.fade;
      // Batches: each one climbs in pressure as the brine strengthens, then empties and refills.
      const c = clock(time, 0.07 * kit.speed * run) + 3 * Math.max(0, (p - 0.15) / 0.85);
      const b = mod(c, 1);
      const climb = Math.min(1, b / 0.72);
      const back = ramp(b, 0.72, 1);
      const rise = ramp(b, 0, 0.06);
      // The dial reads from nothing (pointing down to the left) round to the red: a batch starts
      // near a third of the way round and climbs to two thirds, then falls away as it empties.
      const read = run * (0.05 + (mix(0.34, 0.69, climb) - 0.05) * rise * (1 - back));
      needle.rotation.x = 2.36 - 4.71 * read;
      // The piston climbs through the batch, pushing the charge out until the column is empty,
      // and comes back down as the column refills.
      const stroke = run * climb * (1 - back);
      piston.position.y = 0.16 + (CH - 0.2) * stroke;
      charge.position.y = piston.position.y + 0.08;
      charge.scale.y = Math.max(0.01, 0.12 + CH - 0.04 - charge.position.y);
      bridge.rotation.y = rake(time, 0.15 * kit.speed * run);
      freshFill.scale.y = 0.05 + 0.45 * ramp(p, 0.18, 0.95);
      fresh.emissiveIntensity = 0.12 * on;

      // Brine in the lines: to the reactor through the batches, to the pans once the reactor runs.
      const s0 = flow(time, 0.18 * kit.speed * run) + p * 3;
      for (let j = 0; j < 2; j++) {
        const lineOn = j === 0 ? ramp(p, 0.18, 0.3) : ramp(p, 0.36, 0.48);
        const path = paths[j] as THREE.CatmullRomCurve3;
        const k = lineOn * run;
        (beadMats[j] as THREE.MeshBasicMaterial).opacity = 0.85 * k * kit.fade;
        const mesh = beads[j] as THREE.InstancedMesh;
        for (let i = 0; i < NB; i++) {
          const f = mod(s0 + i / NB + j * 0.37, 1);
          path.getPointAt(f, v);
          sc.setScalar(Math.max(1e-4, 0.026 * k * ramp(f, 0, 0.05) * (1 - ramp(f, 0.95, 1))));
          mesh.setMatrixAt(i, mm.compose(v, q, sc));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }

      // White magnesium hydroxide forms in the reactor and settles into a bed.
      const settle = ramp(p, 0.26, 0.36);
      flakeMat.opacity = 0.9 * settle;
      const bed = 0.015 + 0.2 * ramp(p, 0.28, 0.95);
      sludge.scale.y = bed;
      for (let i = 0; i < NF; i++) {
        const [a, r, d] = fSeeds[i] as number[];
        const f = mod(time * 0.03 * (0.7 + 0.6 * (d as number)) + (a as number) + p * 1.5, 1);
        const rr = (TR - 0.1) * Math.sqrt(r as number);
        const th = (d as number) * Math.PI * 2 + f * 0.6;
        const top = 0.1 + TH - 0.12;
        const y = top - f * (top - 0.1 - bed);
        v.set(Math.cos(th) * rr, y, Math.sin(th) * rr);
        sc.setScalar(
          Math.max(
            1e-4,
            (0.01 + 0.012 * (d as number)) * settle * ramp(f, 0, 0.1) * (1 - ramp(f, 0.9, 1)),
          ),
        );
        flakes.setMatrixAt(i, mm.compose(v, q, sc));
      }
      flakes.instanceMatrix.needsUpdate = true;

      // The pans fill one by one, strengthen to pink, dry to a white crust and are raked into heaps.
      for (let k = 0; k < 4; k++) {
        const fill = ramp(p, 0.42 + 0.045 * k, 0.5 + 0.045 * k);
        const dry = ramp(p, 0.6 + 0.04 * k, 0.88 + 0.025 * k);
        const water = waters[k] as THREE.MeshStandardMaterial;
        water.opacity = 0.75 * fill * (1 - dry);
        water.color.copy(greenWater).lerp(pinkWater, ramp(dry, 0.1, 0.7));
        (surfaces[k] as THREE.Mesh).position.y = mix(0.016, 0.05, fill) - 0.025 * dry;
        (crusts[k] as THREE.MeshStandardMaterial).opacity = ramp(dry, 0.25, 1);
        const heap = ramp(p, 0.86 + 0.02 * k, 0.97);
        const hk = Math.max(1e-3, heap);
        (heaps[k] as THREE.Mesh).scale.set(hk, Math.max(1e-3, 0.16 * heap), hk);
      }
    },
  };
}
