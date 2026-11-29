/**
 * A barn breather in place of the membrane cell (act vent): a catalytic unit on the ridge vent of
 * an enclosed barn, seen from the barn's cut end. The barn stands; the unit is built onto its
 * ridge: flashing, two fans in the throat, a ceramic honeycomb bed, the housing with a window in
 * its end, and a rain cap. Warm barn air rises, hazy, under the roof to the ridge and is drawn up
 * through the bed. As the bed comes up to heat it glows faintly, and the air that leaves round the
 * cap, hazy while the bed is cold, comes out clear. The fleet is long barns, a unit on every bay.
 */
import type * as THREE from "three";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** The bay's length along the ridge, the barn's half width, its eave and ridge heights, the half
 * width of the ridge slot, and the unit's length and half width. */
const L = 2.4;
const W = 2.2;
const EY = 2.6;
const RY = 3.6;
const SLOT = 0.18;
const LV = 1.8;
const HW = 0.45;
const SLOPE = Math.atan((RY - EY) / W);
const BED = RY + 0.2;
const CAP = RY + 0.72;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function vent(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const clock = phase();
  const spin = phase();
  const solo = <O extends THREE.Object3D>(o: O) => {
    kit.solo(o);
    o.userData.noGhost = true;
    return o;
  };
  const roofY = (z: number) => RY - Math.abs(z) * Math.tan(SLOPE);

  // The barn: board walls, a corrugated steel roof open along the ridge, a straw floor and stall
  // rails. It stands from the start; only the unit on its ridge is built.
  const boards = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#6e2b22";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++) {
      const v = 90 + Math.floor(kit.rand() * 30);
      g.fillStyle = `rgb(${v + 20},${Math.floor(v * 0.42)},${Math.floor(v * 0.34)})`;
      g.fillRect(i * 16 + 1, 0, 14, 256);
      g.fillStyle = "rgba(20,8,6,0.6)";
      g.fillRect(i * 16, 0, 1.5, 256);
    }
  });
  boards.wrapS = T.RepeatWrapping;
  boards.repeat.set(2, 1);
  const wallMat = kit.std({ map: boards, roughness: 0.85, side: T.DoubleSide });
  for (const s of [-1, 1])
    kit.mesh(new T.PlaneGeometry(L, EY), wallMat, root, [0, EY / 2, s * W], [0, 0, 0]);
  const tin = kit.canvas(256, 64, (g) => {
    g.fillStyle = "#8d949b";
    g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 32; i++) {
      const x = i * 8;
      g.fillStyle = "#b9c0c6";
      g.fillRect(x, 0, 3, 64);
      g.fillStyle = "#5d646b";
      g.fillRect(x + 5, 0, 2, 64);
    }
  });
  const roofMat = kit.std({ map: tin, metalness: 0.55, roughness: 0.45, side: T.DoubleSide });
  const slopeLen = Math.hypot(W + 0.25 - SLOT, (W + 0.25 - SLOT) * Math.tan(SLOPE));
  for (const s of [-1, 1]) {
    const zc = s * (SLOT + (W + 0.25 - SLOT) / 2);
    kit.mesh(kit.box(L, 0.04, slopeLen), roofMat, root, [0, roofY(zc), zc], [s * SLOPE, 0, 0]);
  }
  // Rafters under the roof, so the cut end reads as a building.
  for (const x of [-L / 2 + 0.06, L / 2 - 0.06])
    for (const s of [-1, 1]) {
      const zc = s * (W / 2 + SLOT / 2);
      kit.mesh(
        kit.box(0.08, 0.14, W - SLOT),
        m.dark,
        root,
        [x, roofY(zc) - 0.1, zc],
        [s * SLOPE, 0, 0],
      );
    }
  const straw = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#8a7448";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const v = 120 + Math.floor(kit.rand() * 80);
      g.strokeStyle = `rgba(${v},${Math.floor(v * 0.85)},${Math.floor(v * 0.5)},0.7)`;
      g.lineWidth = 1;
      const x = kit.rand() * 256;
      const y = kit.rand() * 256;
      const a = kit.rand() * Math.PI;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
      g.stroke();
    }
  });
  kit.mesh(
    new T.PlaneGeometry(L, 2 * W).rotateX(-Math.PI / 2),
    kit.std({ map: straw, roughness: 1 }),
    root,
    [0, 0.01, 0],
  );
  for (const s of [-1, 1]) {
    for (const y of [0.55, 1.0])
      kit.mesh(kit.cyl(0.03, 0.03, L, 10), m.steel, root, [0, y, s * 0.9], [0, 0, Math.PI / 2]);
    for (const x of [-0.6, 0.6])
      kit.mesh(kit.cyl(0.035, 0.035, 1.05, 10), m.steel, root, [x, 0.52, s * 0.9]);
  }

  // The unit. Flashing either side of the slot, lying on the roof.
  const flashing = kit.group(root);
  for (const s of [-1, 1]) {
    const zc = s * (SLOT + 0.2);
    kit.mesh(
      kit.box(LV + 0.1, 0.03, 0.4),
      m.dark,
      flashing,
      [0, roofY(zc) + 0.03, zc],
      [s * SLOPE, 0, 0],
    );
  }
  kit.part(flashing, [0, 0.5, 0], [0, 0, 0], 0);

  // Two fans in the throat draw the barn's air up through the bed.
  const fans: THREE.Group[] = [];
  const fanRig = kit.group(root);
  for (const x of [-0.45, 0.45]) {
    const f = kit.group(fanRig, [x, RY - 0.06, 0]);
    kit.spinner(f, "y");
    kit.mesh(kit.cyl(0.035, 0.035, 0.06, 12), m.dark, f);
    for (let k = 0; k < 5; k++) {
      const b = kit.group(f, [0, 0, 0], [0, (k / 5) * Math.PI * 2, 0]);
      kit.mesh(kit.box(0.05, 0.008, 0.13), m.alu, b, [0, 0, 0.08], [0, 0, 0.45]);
    }
    kit.mesh(kit.cyl(0.17, 0.17, 0.05, 24, true), m.dark, fanRig, [x, RY - 0.06, 0]);
    fans.push(f);
  }
  kit.part(fanRig, [0, 0.5, 0], [0, 0.8, 0], 1);

  // The bed: a ceramic honeycomb whose cell walls glow faintly when it is hot.
  const comb = kit.canvas(256, 128, (g) => {
    g.fillStyle = "#3a332c";
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = "#e9dfcc";
    g.lineWidth = 2;
    const r = 7;
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 22; i++) {
        const cx = i * r * 1.75 + (j % 2) * r * 0.87;
        const cy = j * r * 1.5;
        g.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (k) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      }
  });
  const bedMat = kit.std({
    map: comb,
    color: "#efe6d6",
    roughness: 0.9,
    emissive: "#ff7d3c",
    emissiveMap: comb,
    emissiveIntensity: 0,
  });
  const bed = kit.group(root, [0, BED, 0]);
  kit.mesh(kit.box(LV - 0.1, 0.16, 2 * HW - 0.06), bedMat, bed);
  kit.mesh(kit.box(LV - 0.06, 0.03, 2 * HW - 0.02), m.steel, bed, [0, -0.095, 0]);
  kit.part(bed, [0, 0.6, 0], [0, 0, 0.2], 2);

  // The housing: steel sides down to the roof, a steel end, and a window in the near end.
  const housing = kit.group(root);
  const sideH = BED + 0.33 - roofY(HW);
  for (const s of [-1, 1])
    kit.mesh(kit.box(LV, sideH, 0.03), m.paint, housing, [0, roofY(HW) + sideH / 2, s * HW]);
  kit.mesh(kit.box(0.03, sideH, 2 * HW), m.paint, housing, [-LV / 2, roofY(HW) + sideH / 2, 0]);
  const pane = kit.mesh(kit.box(0.02, sideH - 0.1, 2 * HW - 0.08), m.glass, housing, [
    LV / 2,
    roofY(HW) + sideH / 2 + 0.03,
    0,
  ]);
  pane.userData.noGhost = true;
  for (const s of [-1, 1])
    kit.mesh(kit.box(0.05, sideH, 0.05), m.dark, housing, [LV / 2, roofY(HW) + sideH / 2, s * HW]);
  kit.mesh(kit.box(LV + 0.04, 0.03, 0.05), m.strip, housing, [0, BED + 0.33, HW + 0.02]);
  kit.part(housing, [0, 0.5, 0.35], [0, 0, 0], 3);

  // The rain cap on four posts, the cleaned air leaving through the gap beneath it.
  const cap = kit.group(root);
  kit.mesh(kit.box(LV + 0.16, 0.035, 2 * HW + 0.34, 0.01), m.dark, cap, [0, CAP, 0]);
  for (const [x, z] of [
    [-LV / 2 + 0.05, -HW],
    [LV / 2 - 0.05, -HW],
    [-LV / 2 + 0.05, HW],
    [LV / 2 - 0.05, HW],
  ] as [number, number][])
    kit.mesh(kit.box(0.03, CAP - BED - 0.33, 0.03), m.dark, cap, [x, (CAP + BED + 0.33) / 2, z]);
  kit.part(cap, [0, 0.5, 0], [0.2, 0, 0], 4);

  const heat = solo(kit.glow(new T.Color("#ff8a4a"), 1.4, root, [0.3, BED, 0], 0));

  // The air: motes rising through the barn to the slot, through the bed and out round the cap.
  const N = kit.count(200, 80);
  const airMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const air = solo(
    kit.keep(new T.InstancedMesh(kit.keep(new T.SphereGeometry(1, 8, 6)), airMat, N)),
  );
  air.frustumCulled = false;
  root.add(air);
  const seeds = Array.from({ length: N }, () => [
    kit.rand(),
    kit.rand(),
    kit.rand(),
    kit.rand(),
    kit.rand(),
  ]);
  const hazy = new T.Color("#c9b291");
  const clear = new T.Color("#cfe8ff");
  const col = new T.Color();
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();

  return {
    root,
    size: 1.5,
    centre: [0, RY + 0.1, 0],
    setting: "ground",
    look: [0.3, 0.2],
    lookFar: 0.22,
    layout: { kind: "grid", spacing: [L, 2 * W + 1.8], count: 280, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      for (const f of fans) f.rotation.y = spin(time, 9 * kit.speed * run);
      // The bed comes up to heat once the unit is built and running; then the air leaves clean.
      const hot = ramp(p, 0.22, 0.38);
      const clean = ramp(p, 0.28, 0.42);
      bedMat.emissiveIntensity = 0.55 * hot * (0.92 + 0.08 * Math.sin(time * 0.7)) * kit.fade;
      heat.material.opacity = 0.28 * hot * power;

      const flow = clock(time, 0.07 * (0.35 + 0.65 * run) * (0.6 + 0.4 * kit.speed)) + 1.2 * p;
      const rising = ramp(p, 0.08, 0.2);
      for (let i = 0; i < N; i++) {
        const [a, b, d, e, f] = seeds[i] as number[];
        const u = mod(flow * (0.8 + 0.4 * (e as number)) + (a as number), 1);
        const x0 = ((b as number) - 0.5) * (L - 0.3);
        const z0 = ((d as number) - 0.5) * 2 * (W - 0.4);
        const x1 = ((b as number) - 0.5) * (LV - 0.3);
        const z1 = ((d as number) - 0.5) * 2 * (SLOT - 0.05);
        const side = (d as number) < 0.5 ? -1 : 1;
        let k = 0;
        let lit = 1;
        if (u < 0.7) {
          // Up through the barn, gathering under the roof toward the slot.
          const s = u / 0.7;
          const g = s * s;
          v.set(
            mix(x0, x1, g),
            mix(0.7 + 0.5 * (f as number), RY - 0.1, s),
            mix(z0, z1, g) + 0.3 * s * (1 - s) * Math.sin(s * 5 + (e as number) * 6),
          );
          lit = 0.55 + 0.45 * s;
        } else if (u < 0.8) {
          // Through the fans and the bed.
          const s = (u - 0.7) / 0.1;
          v.set(x1, mix(RY - 0.1, BED + 0.12, s), z1);
          k = ramp(s, 0.45, 0.75);
        } else {
          // Up under the cap, out through the gap beneath it, and up into the evening.
          const s = (u - 0.8) / 0.2;
          const up = Math.max(0, s - 0.28);
          v.set(
            x1 + 0.15 * s * Math.sin(s * 3 + (f as number) * 5),
            BED + 0.12 + (CAP - BED - 0.2) * ramp(s, 0, 0.15) + 1.4 * up,
            mix(z1, side * (HW + 0.3 + 0.3 * up), ramp(s, 0.1, 0.3)),
          );
          k = 1;
        }
        // Air the bed has cleaned is clear: thinner, cooler and fainter than the barn's haze.
        const cl = k * clean;
        const life = ramp(u, 0, 0.08) * (1 - ramp(u, 0.86, 1)) * rising * kit.fade;
        col
          .copy(hazy)
          .multiplyScalar(0.42 * lit * (1 - cl))
          .lerp(clear, cl * 0.5);
        col.multiplyScalar(life * (1 - 0.45 * cl));
        air.setColorAt(i, col);
        const r = (0.035 + 0.03 * (f as number)) * mix(1, 0.45, cl);
        sc.set(r, r * mix(1, 3.2, cl), r);
        air.setMatrixAt(i, mm.compose(v, q, sc));
      }
      air.instanceMatrix.needsUpdate = true;
      if (air.instanceColor) air.instanceColor.needsUpdate = true;
    },
  };
}
