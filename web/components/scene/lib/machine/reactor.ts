/**
 * A cell-free flow reactor in place of the membrane cell (act rebuild), for machinery that keeps
 * itself in repair. A glass tube on cradles, capped with steel, takes a pale feed in at one end
 * and passes glowing product out of the other to a flask. Inside, seven molecular machines, each
 * a large and a small subunit, glow as they work. In a rolling cycle one and then another wears
 * out: it dims, its pieces drift apart and go grey; then the pieces gather back, the machine
 * relights with a flash and goes on working while the next one tires. The fleet is a plant of
 * reactors.
 *
 * In the flow act (cell-free biomanufacturing) nothing wears out. The machines sit along a strand
 * of DNA, the template they read, and each draws in feed and spins out a protein chain, bead by
 * bead; the finished chains fold, drift to the outlet and stream down to the flask. There are no
 * cells anywhere in the tube, only the machinery.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

const AX = 1.2;
const LEN = 2.3;
const RAD = 0.5;
/** How many machines, and the pieces each is built from: four in the large subunit, three in the
 * small one. */
const M = 7;
const K = 7;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function reactor(kit: Kit, mode: "rebuild" | "flow" = "rebuild"): Model {
  const { T, m } = kit;
  const flowing = mode === "flow";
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

  // Base and the cradles the tube lies in.
  kit.mesh(kit.box(3.7, 0.08, 1.4, 0.02), m.dark, root, [0.25, 0.04, 0]);
  kit.mesh(kit.box(3.7, 0.025, 0.02), m.strip, root, [0.25, 0.07, 0.71]);
  kit.shadow(2.2, 1.0, root);
  const cradles = kit.group(root);
  for (const x of [-0.75, 0.75]) {
    kit.mesh(kit.box(0.14, AX - RAD + 0.02, 0.5, 0.02), m.alu, cradles, [
      x,
      (AX - RAD) / 2 + 0.05,
      0,
    ]);
    kit.mesh(
      kit.keep(new T.TorusGeometry(RAD + 0.03, 0.035, 8, kit.seg(40), Math.PI)).rotateZ(Math.PI),
      m.alu,
      cradles,
      [x, AX, 0],
      [0, Math.PI / 2, 0],
    );
  }
  kit.part(cradles, [0, -0.4, 0], [0, 0, 0], 0);

  // The tube, and its caps with their ports.
  const tube = kit.mesh(
    kit.cyl(RAD, RAD, LEN, 40, true),
    m.glass,
    root,
    [0, AX, 0],
    [0, 0, Math.PI / 2],
  );
  tube.renderOrder = 4;
  tube.userData.noGhost = true;
  kit.part(tube, [0, 0.9, 0.3], [0.3, 0, 0], 2);
  for (const s of [-1, 1]) {
    const cap = kit.group(root, [s * (LEN / 2 + 0.03), AX, 0]);
    kit.mesh(
      kit.cyl(RAD + 0.08, RAD + 0.08, 0.1, 40),
      m.steel,
      cap,
      [0, 0, 0],
      [0, 0, Math.PI / 2],
    );
    kit.mesh(kit.cyl(0.08, 0.08, 0.2, 16), m.steel, cap, [s * 0.14, 0, 0], [0, 0, Math.PI / 2]);
    kit.mesh(
      kit.keep(new T.TorusGeometry(RAD + 0.08, 0.012, 6, kit.seg(40))),
      m.strip,
      cap,
      [-s * 0.052, 0, 0],
      [0, Math.PI / 2, 0],
    );
    kit.part(cap, [s * 0.9, 0.1, 0], [0, 0, 0], s < 0 ? 1 : 1.3);
  }
  // Tie rods between the caps.
  const rods = kit.group(root, [0, AX, 0]);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    kit.mesh(
      kit.cyl(0.02, 0.02, LEN + 0.12, 8),
      m.steel,
      rods,
      [0, Math.cos(a) * (RAD + 0.06), Math.sin(a) * (RAD + 0.06)],
      [0, 0, Math.PI / 2],
    );
  }
  kit.part(rods, [0, 0.6, 0], [0, 0, 0], 2.5);

  // The feed: a reservoir and its line into the left cap.
  const feedX = -LEN / 2 - 0.17;
  const reservoir = kit.group(root, [-1.85, 0.08, 0.3]);
  kit.mesh(kit.cyl(0.24, 0.24, 0.6, 28), m.glass, reservoir, [0, 0.3, 0]).renderOrder = 4;
  kit.mesh(
    kit.cyl(0.21, 0.21, 0.5, 28),
    kit.std({ color: "#e6e2d6", roughness: 0.3 }),
    reservoir,
    [0, 0.26, 0],
  );
  kit.mesh(kit.cyl(0.25, 0.25, 0.05, 28), m.dark, reservoir, [0, 0.62, 0]);
  kit.part(reservoir, [-0.5, 0.2, 0.4], [0, 0.6, 0], 3);
  const feedPts: [number, number, number][] = [
    [-1.85, 0.72, 0.3],
    [-1.8, 1.0, 0.2],
    [-1.62, AX, 0.05],
    [feedX - 0.05, AX, 0],
  ];
  kit.mesh(kit.tube(feedPts, 0.03, 24, 8), m.rubber, root);
  const feedLine = new T.CatmullRomCurve3(
    feedPts.map((p) => new T.Vector3(...p)),
    false,
    "catmullrom",
    0.2,
  );

  // The product line from the right cap down into a flask that fills.
  const outX = LEN / 2 + 0.17;
  const flask = kit.group(root, [2.0, 0.08, 0.15]);
  kit.mesh(
    kit.lathe(
      [
        [0.0, 0.0],
        [0.3, 0.0],
        [0.33, 0.12],
        [0.3, 0.32],
        [0.1, 0.55],
        [0.08, 0.75],
      ],
      32,
    ),
    m.glass,
    flask,
  ).renderOrder = 4;
  const liquid = kit.std({
    color: kit.accent,
    emissive: kit.accent,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const fill = kit.mesh(kit.cyl(0.28, 0.3, 1, 28), liquid, flask, [0, 0.01, 0]);
  fill.renderOrder = 3;
  kit.live(fill);
  kit.part(flask, [0.2, 0.35, 0.35], [0, -0.6, 0], 4);
  const outPts: [number, number, number][] = [
    [outX + 0.05, AX, 0],
    [1.8, AX - 0.05, 0.05],
    [2.0, 1.05, 0.15],
    [2.0, 0.85, 0.15],
  ];
  kit.mesh(kit.tube(outPts, 0.03, 24, 8), m.rubber, root);
  const outLine = new T.CatmullRomCurve3(
    outPts.map((p) => new T.Vector3(...p)),
    false,
    "catmullrom",
    0.2,
  );

  // The machines: pieces lit by their own colour, and a soft glow round each while it works.
  const pieceMat = kit.std({
    color: "#ffffff",
    roughness: 0.35,
    metalness: 0.1,
    emissive: kit.accent,
    emissiveIntensity: 0.08,
  });
  const pieces = inst(kit.keep(new T.IcosahedronGeometry(1, 1)), pieceMat, M * K);
  root.add(pieces);
  const template: THREE.Mesh[] = [];
  const home: THREE.Vector3[] = [];
  const centres: THREE.Vector3[] = [];
  const out: THREE.Vector3[] = [];
  const axes: THREE.Vector3[] = [];
  const radii: number[] = [];
  // The template's turn, and how far it winds round the tube's axis; flowing machines sit on it.
  const helix = (x: number, k: number) => k * 2.2 * Math.PI * (x + 0.95);
  for (let j = 0; j < M; j++) {
    const x = -0.85 + (j / (M - 1)) * 1.7;
    const a = flowing ? helix(x, 1) : kit.rand() * Math.PI * 2;
    const r = flowing ? 0.07 : 0.1 + kit.rand() * 0.16;
    centres.push(new T.Vector3(x, AX + Math.cos(a) * r, Math.sin(a) * r));
  }
  if (flowing) {
    // The DNA template: two thin strands winding along the tube, which the machines read. It
    // grows in from the inlet as the reactor is filled.
    const strand = (off: number) => {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 64; i++) {
        const x = -0.95 + (i / 64) * 1.9;
        const a = helix(x, 1) + off;
        pts.push([x, AX + Math.cos(a) * 0.05, Math.sin(a) * 0.05]);
      }
      return pts;
    };
    const dnaMat = kit.std({
      color: "#c9d6e8",
      roughness: 0.4,
      emissive: "#9fb8ff",
      emissiveIntensity: 0.25,
    });
    for (const off of [0, Math.PI * 0.8]) {
      const t = kit.mesh(kit.tube(strand(off), 0.008, 96, 5), dnaMat, root);
      t.userData.noGhost = true;
      template.push(t);
    }
  }
  for (let k = 0; k < K; k++) {
    const big = k < 4;
    const a = (k / (big ? 4 : 3)) * Math.PI * 2;
    // The large subunit is a squat cluster; the small one sits on top of it.
    home.push(
      big
        ? new T.Vector3(Math.cos(a) * 0.055, -0.02 + (k % 2) * 0.03, Math.sin(a) * 0.055)
        : new T.Vector3(Math.cos(a) * 0.035, 0.075, Math.sin(a) * 0.035),
    );
    radii.push(big ? 0.052 : 0.036);
  }
  for (let i = 0; i < M * K; i++) {
    const d = new T.Vector3(kit.rand() - 0.5, kit.rand() - 0.5, kit.rand() - 0.5).normalize();
    axes.push(d.clone());
    out.push(d.multiplyScalar(0.18 + kit.rand() * 0.14));
  }
  const halos = centres.map((c) =>
    solo(kit.glow(kit.accent.clone(), 0.42, root, [c.x, c.y, c.z], 0)),
  );

  // Product leaving the working machines for the outlet, and feed coming in at the inlet.
  // Flowing, every machine needs at least one chain of L beads, however low the detail.
  const NP = flowing ? Math.max(M * 5, kit.count(40, 16)) : kit.count(40, 16);
  const NF = kit.count(16, 8);
  const dot = kit.keep(new T.SphereGeometry(1, 8, 6));
  const productMat = kit.keep(new T.MeshBasicMaterial({ color: kit.accent.clone() }));
  // Flowing, the product is chains of L beads, one chain per seed set.
  const L = 5;
  const NC = Math.floor(NP / L);
  const feedMat = kit.keep(new T.MeshBasicMaterial({ color: "#d8d2c0" }));
  const product = inst(dot, productMat, NP);
  const feed = inst(dot, feedMat, NF);
  root.add(product, feed);
  const pSeeds = Array.from({ length: NP }, () => [kit.rand(), kit.rand(), kit.rand()]);
  const fSeeds = Array.from({ length: NF }, () => [kit.rand(), kit.rand(), kit.rand()]);

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const col = new T.Color();
  const grey = new T.Color("#55585e");
  const lit = kit.accent.clone().lerp(new T.Color("#ffffff"), 0.35);

  // Flowing: each chain is made bead by bead at its machine, pushed out as it grows, folds up as
  // it drifts to the outlet, and leaves down the product line to the flask.
  const anchor = new T.Vector3();
  const outward = new T.Vector3();
  const outlet = outLine.getPointAt(0, new T.Vector3());
  const chains = (c: number, flow: number) => {
    for (let n = 0; n < NC; n++) {
      const [a, b] = pSeeds[n] as number[];
      const s = mod(c * 1.1 + (a as number), 1);
      const cen = centres[n % M] as THREE.Vector3;
      outward.set(0.35, cen.y - AX, cen.z).normalize();
      const made = Math.min(L, (s / 0.3) * L);
      const fold = ramp(s, 0.34, 0.56);
      if (s < 0.78) {
        anchor.copy(cen).addScaledVector(outward, 0.05);
        const k = ramp(s, 0.34, 0.78);
        anchor.lerp(outlet, k);
        anchor.y += Math.sin(k * Math.PI) * 0.12 * ((b as number) - 0.5);
      } else outLine.getPointAt(ramp(s, 0.78, 1), anchor);
      for (let l = 0; l < L; l++) {
        const i = n * L + l;
        const along = 0.032 * Math.max(0, made - l);
        const ang = l * 2.4 + s * 3;
        v.copy(outward)
          .multiplyScalar(along * (1 - fold))
          .add(anchor);
        v.x += Math.cos(ang) * 0.022 * fold;
        v.y += Math.sin(ang) * 0.018 * fold;
        v.z += Math.sin(l * 1.3 + s * 2) * 0.022 * fold;
        const size = 0.017 * flow * ramp(made - l, 0, 0.6) * (1 - ramp(s, 0.95, 1));
        sc.setScalar(Math.max(1e-4, size));
        product.setMatrixAt(i, mm.compose(v, q.identity(), sc));
      }
    }
    sc.setScalar(1e-4);
    for (let i = NC * L; i < NP; i++) product.setMatrixAt(i, mm.compose(v, q.identity(), sc));
  };

  return {
    root,
    size: 2.4,
    centre: [0.2, 0.95, 0],
    setting: "floor",
    // Flowing, the camera comes in lower and from the inlet's side, along the template.
    look: flowing ? [0.55, 0.2] : [0.85, 0.3],
    layout: { kind: "grid", spacing: [4.8, 2.8], count: 640, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      const c = clock(time, 0.07 * kit.speed * run) + 2.5 * Math.max(0, (p - 0.2) / 0.8);
      // The machines appear as the reactor is filled, and only start to tire once it is running.
      const born = ramp(p, 0.14, 0.26);
      // Flowing, nothing wears out: the machines only work.
      const tire = flowing ? 0 : ramp(p, 0.26, 0.34);
      // The template reads in from the inlet as the reactor fills.
      const strand = ramp(p, 0.08, 0.22);
      for (const t of template) {
        const n = t.geometry.index?.count ?? 0;
        t.geometry.setDrawRange(0, Math.floor((n * strand) / 30) * 30);
      }
      let working = 0;
      for (let j = 0; j < M; j++) {
        const f = mod(c * 0.9 + j / M + 0.37 * j, 1);
        // Work, wear, fall apart, gather back and relight.
        const apart = tire * ramp(f, 0.55, 0.72) * (1 - ramp(f, 0.82, 0.96));
        const dim = tire * (ramp(f, 0.52, 0.66) - ramp(f, 0.86, 0.97));
        const flash = tire * ramp(f, 0.93, 0.97) * (1 - ramp(f, 0.97, 1));
        const glow = (1 - dim) * born;
        working += glow;
        const cen = centres[j] as THREE.Vector3;
        const bob = 0.03 * Math.sin(time * 0.9 + j * 1.7 + p * 6);
        const jig = 0.006 * (1 - dim) * Math.sin(time * 13 + j);
        for (let k = 0; k < K; k++) {
          const i = j * K + k;
          const h = home[k] as THREE.Vector3;
          const o = out[i] as THREE.Vector3;
          v.set(
            cen.x + h.x + o.x * apart + jig,
            cen.y + h.y + o.y * apart + bob,
            cen.z + h.z + o.z * apart,
          );
          q.setFromAxisAngle(axes[i] as THREE.Vector3, apart * 2.5 + j);
          sc.setScalar(Math.max(1e-4, (radii[k] as number) * born));
          pieces.setMatrixAt(i, mm.compose(v, q, sc));
          pieces.setColorAt(
            i,
            col
              .copy(grey)
              .lerp(lit, glow)
              .multiplyScalar(0.6 + 0.4 * power),
          );
        }
        const halo = halos[j] as THREE.Sprite;
        halo.position.set(cen.x, cen.y + 0.03 + bob, cen.z);
        halo.material.opacity = power * (0.5 * glow + 0.9 * flash);
        halo.scale.setScalar(0.42 + 0.3 * flash);
      }
      pieces.instanceMatrix.needsUpdate = true;
      if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
      pieceMat.emissiveIntensity = 0.08 * power;

      // Product: from among the machines, out through the cap and down the line to the flask.
      const flow = ramp(p, 0.2, 0.32) * (0.4 + 0.6 * (working / M));
      if (flowing) chains(c, flow);
      else
        for (let i = 0; i < NP; i++) {
          const [a, b, d] = pSeeds[i] as number[];
          const s = mod(c * 2 + (a as number), 1);
          if (s < 0.7) {
            const k = s / 0.7;
            const r = 0.32 * (b as number) * (1 - ramp(k, 0.75, 1));
            const ang = (d as number) * Math.PI * 2 + k * 2;
            v.set(-0.7 + k * (outX + 0.7), AX + Math.cos(ang) * r, Math.sin(ang) * r);
          } else outLine.getPointAt(ramp(s, 0.7, 1), v);
          const size = 0.02 * flow * ramp(s, 0, 0.08) * (1 - ramp(s, 0.95, 1));
          sc.setScalar(Math.max(1e-4, size));
          product.setMatrixAt(i, mm.compose(v, q.identity(), sc));
        }
      product.instanceMatrix.needsUpdate = true;
      productMat.color.copy(kit.accent).multiplyScalar(1.4 * power);
      // Feed: down the line into the inlet, then spreading among the machines until it is used.
      const take = ramp(p, 0.16, 0.26);
      for (let i = 0; i < NF; i++) {
        const [a, b, d] = fSeeds[i] as number[];
        const s = mod(c * 1.6 + (a as number), 1);
        if (s < 0.45) feedLine.getPointAt(s / 0.45, v);
        else {
          const k = (s - 0.45) / 0.55;
          const r = 0.3 * (b as number) * ramp(k, 0, 0.3);
          const ang = (d as number) * Math.PI * 2;
          v.set(feedX + k * 1.0, AX + Math.cos(ang) * r, Math.sin(ang) * r);
        }
        const size = 0.018 * take * ramp(s, 0, 0.08) * (1 - ramp(s, 0.75, 1));
        sc.setScalar(Math.max(1e-4, size));
        feed.setMatrixAt(i, mm.compose(v, q.identity(), sc));
      }
      feed.instanceMatrix.needsUpdate = true;
      feedMat.color.set("#d8d2c0").multiplyScalar(0.5 + 0.5 * power);

      const level = 0.04 + 0.26 * ramp(p, 0.25, 0.95);
      fill.scale.set(1, level, 1);
      fill.position.y = 0.01 + level / 2;
      liquid.emissiveIntensity = 0.5 * power;
    },
  };
}
