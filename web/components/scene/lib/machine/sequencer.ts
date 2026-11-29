/**
 * A benchtop DNA sequencer in place of the chip (act sequencer), with the screen that reads its
 * output. The flow cell is loaded and its clusters grow, each one a fragment of the genome copied
 * in place. Then the run goes cycle by cycle: each cycle adds one base to every cluster, and the
 * imaging head sweeps the lanes, every cluster flashing the colour of the base it just took. On
 * the screen the reads pile up under the reference sequence, aligned where they belong. Where
 * reads disagree with the reference, the differing bases stand out in a column; each column is
 * flagged, most then settle grey as harmless, and the two that matter for care stay lit and are
 * listed. The fleet is a sequencing hall: one instrument on every bench.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

/** The four bases' dye colours, as on the DNA line (foundry.ts). */
const BASES = ["#3fd07a", "#4f9dff", "#f2b53c", "#ff5f56"];
/** Bases across the screen's window of the genome, and the most rows of reads stacked under it. */
const W = 60;
const ROWS = 16;
/** Where the variants sit in the window, and which of them matter for care. */
const VARIANTS = [8, 19, 31, 42, 52];
const MATTERS = new Set([1, 3]);

export default function sequencer(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const r = kit.rand;
  const basic = (c: THREE.ColorRepresentation) =>
    kit.keep(new T.MeshBasicMaterial({ color: new T.Color(c) }));
  const glowBasic = () =>
    kit.keep(
      new T.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
  const col = new T.Color();
  const mat4 = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const inst = (mesh: THREE.InstancedMesh) => {
    kit.solo(mesh);
    mesh.frustumCulled = false;
    mesh.userData.noGhost = true;
    return mesh;
  };

  // The instrument: a white case, its dark front with a status light, a bay on top for the flow
  // cell and a rack of the four reagents.
  const box = kit.group(root, [-0.95, 0, 0]);
  const body = kit.group(box);
  kit.mesh(kit.box(1.8, 0.72, 1.1, 0.06), m.paint, body, [0, 0.36, 0]);
  kit.mesh(kit.box(1.72, 0.2, 0.02, 0.01), m.dark, body, [0, 0.5, 0.551]);
  kit.mesh(kit.box(1.1, 0.012, 0.006), m.strip, body, [0, 0.43, 0.561]);
  kit.mesh(kit.box(1.24, 0.02, 0.84, 0.01), m.dark, body, [-0.25, 0.725, 0]);
  kit.mesh(kit.box(1.0, 0.02, 0.46, 0.005), m.alu, body, [-0.25, 0.745, 0.05]);
  kit.shadow(1.15, 0.75, root, [-0.95, 0.004, 0]);
  kit.part(body, [0, -0.25, 0], [0, 0, 0], 0);

  // The rails and the imaging head, which sweeps the flow cell once a cycle.
  const gantry = kit.group(box);
  for (const z of [-0.29, 0.39])
    kit.mesh(kit.box(1.12, 0.03, 0.03, 0.01), m.steel, gantry, [-0.25, 0.79, z]);
  kit.part(gantry, [0, 0.3, 0], [0, 0, 0], 1);
  const headRig = kit.group(box, [-0.25, 0, 0]);
  const head = kit.group(headRig);
  kit.live(head);
  kit.mesh(kit.box(0.09, 0.06, 0.76, 0.015), m.dark, head, [0, 0.86, 0.05]);
  kit.mesh(kit.box(0.14, 0.12, 0.14, 0.02), m.paint, head, [0, 0.93, 0.05]);
  kit.mesh(kit.cyl(0.045, 0.032, 0.1, 20), m.steel, head, [0, 0.83, 0.05]);
  const scanMat = glowBasic();
  const scan = kit.mesh(kit.box(0.012, 0.002, 0.3), scanMat, head, [0, 0.776, 0.05]);
  kit.solo(scan);
  scan.userData.noGhost = true;
  kit.part(headRig, [0, 0.5, -0.2], [0, 0, 0.3], 2);

  // The reagents, one bottle per base, drawn down a little as the run goes on.
  const rack = kit.group(box, [0.62, 0.72, 0]);
  kit.mesh(kit.box(0.42, 0.04, 0.5, 0.01), m.dark, rack, [0, 0.02, 0]);
  const liquids: THREE.Mesh[] = [];
  for (let b = 0; b < 4; b++) {
    const x = b % 2 ? 0.1 : -0.1;
    const z = b < 2 ? -0.12 : 0.12;
    const bottle = kit.mesh(kit.cyl(0.07, 0.07, 0.24, 20), m.glass, rack, [x, 0.16, z]);
    bottle.userData.noGhost = true;
    const dye = kit.std({
      color: BASES[b] as string,
      emissive: BASES[b] as string,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const liquid = kit.mesh(kit.cyl(0.058, 0.058, 0.2, 20).translate(0, 0.1, 0), dye, rack, [
      x,
      0.05,
      z,
    ]);
    liquids.push(liquid);
    kit.mesh(kit.cyl(0.04, 0.04, 0.03, 12), m.rubber, rack, [x, 0.295, z]);
  }
  kit.part(rack, [0.2, 0.45, 0.1], [0, 0.4, 0], 3);
  const tubes = kit.group(box);
  for (let b = 0; b < 4; b++) {
    const x = 0.62 + (b % 2 ? 0.1 : -0.1);
    const z = b < 2 ? -0.12 : 0.12;
    kit.mesh(
      kit.tube(
        [
          [x, 1.03, z],
          [x - 0.05, 1.08, z * 0.5],
          [0.3, 0.95, -0.02 + b * 0.012],
          [0.22, 0.78, -0.02 + b * 0.012],
        ],
        0.008,
        16,
        6,
      ),
      m.rubber,
      tubes,
    );
  }
  kit.part(tubes, [0.1, 0.35, 0], [0, 0, 0], 4);

  // The flow cell: a glass slide with four lanes, loaded last. Its clusters are fragments of the
  // genome, each copied in place into a spot that will light with every base it reads.
  const cellRig = kit.group(box, [-0.25, 0.763, 0.05]);
  kit.mesh(kit.box(0.92, 0.012, 0.34, 0.005), m.glass, cellRig);
  const laneMat = kit.std({ color: "#0b1016", roughness: 0.3, metalness: 0.2 });
  const LANES = [-0.12, -0.04, 0.04, 0.12];
  for (const z of LANES) kit.mesh(kit.box(0.84, 0.003, 0.05), laneMat, cellRig, [0, 0.0075, z]);
  for (const x of [-0.44, 0.44])
    kit.mesh(kit.cyl(0.02, 0.02, 0.006, 12), m.gold, cellRig, [x, 0.008, 0]);
  const N = kit.count(4 * 72, 120);
  const clusterGeo = kit.keep(new T.CircleGeometry(0.011, 8)).rotateX(-Math.PI / 2);
  const clusterMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const clusters = inst(new T.InstancedMesh(clusterGeo, clusterMat, N));
  cellRig.add(clusters);
  const cx = new Float32Array(N);
  const cz = new Float32Array(N);
  const seedOf = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    cx[i] = -0.4 + r() * 0.8;
    cz[i] = (LANES[i % 4] as number) + (r() - 0.5) * 0.04;
    seedOf[i] = r();
    clusters.setColorAt(i, col.setRGB(0, 0, 0));
  }
  kit.part(cellRig, [0.1, 0.5, 0.6], [0.4, 0.3, 0], 5);

  // The monitor beside it.
  const mon = kit.group(root, [1.2, 0, 0.05], [0, 0.3, 0]);
  const monBody = kit.group(mon);
  kit.mesh(kit.box(0.5, 0.03, 0.34, 0.01), m.dark, monBody, [0, 0.015, -0.05]);
  kit.mesh(kit.box(0.08, 0.5, 0.05, 0.01), m.dark, monBody, [0, 0.27, -0.08]);
  kit.mesh(kit.box(1.34, 0.86, 0.05, 0.02), m.dark, monBody, [0, 0.78, -0.03]);
  kit.shadow(0.6, 0.35, root, [1.2, 0.004, 0.05]);
  kit.part(monBody, [0.2, -0.2, 0], [0, -0.3, 0], 6);

  // The screen, drawn with meshes so each element can come in on its own: the chromosome with the
  // window marked, the reference bases, the reads piling up and the flags.
  const scr = kit.group(monBody, [0, 0.78, 0.0]);
  const bgMat = kit.std({
    color: "#020407",
    emissive: kit.accent,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  kit.mesh(new T.PlaneGeometry(1.24, 0.76), bgMat, scr);
  const hi = basic(kit.accent);
  const lo = basic(kit.accent.clone().multiplyScalar(0.3));
  const pale = basic("#cfd8e3");
  const grey = basic("#5c636c");
  const z0 = 0.002;
  const BW = 1.1 / W;
  const X0 = -0.55 + BW / 2;
  // The chromosome, banded, with the window the reads come from marked on it.
  for (let k = 0; k < 16; k++) {
    const w = 0.92 / 16;
    kit.mesh(kit.box(w * 0.96, 0.03, 0.001), k % 3 === 1 ? lo : grey, scr, [
      -0.46 + w * (k + 0.5),
      0.345,
      z0,
    ]);
  }
  const mark = kit.group(scr, [0.17, 0.345, z0 * 2]);
  for (const [x, y, w, h] of [
    [0, 0.024, 0.07, 0.006],
    [0, -0.024, 0.07, 0.006],
    [-0.035, 0, 0.006, 0.054],
    [0.035, 0, 0.006, 0.054],
  ] as const)
    kit.mesh(kit.box(w, h, 0.001), hi, mark, [x, y, 0]);
  // The reference: one coloured square per base of the window.
  const ref = Array.from({ length: W }, () => Math.floor(r() * 4));
  const refRow = new T.InstancedMesh(kit.keep(new T.BoxGeometry(BW * 0.86, 0.02, 0.001)), pale, W);
  for (let j = 0; j < W; j++) {
    refRow.setMatrixAt(j, mat4.makeTranslation(X0 + j * BW, 0.25, z0));
    refRow.setColorAt(j, col.set(BASES[ref[j] as number] as string));
  }
  refRow.userData.noGhost = true;
  scr.add(refRow);

  // The reads: packed into rows under the reference, each where it aligns.
  type Read = { a: number; b: number; row: number; at: number };
  const reads: Read[] = [];
  const ends = new Array<number>(ROWS).fill(-1);
  for (let tries = 0; tries < 400; tries++) {
    const len = 14 + Math.floor(r() * 11);
    const start = Math.floor(r() * (W + len)) - len;
    const a = Math.max(0, start);
    const b = Math.min(W, start + len);
    if (b - a < 6) continue;
    const row = ends.findIndex((e) => e + 1 < a);
    if (row < 0) continue;
    ends[row] = b;
    reads.push({ a, b, row, at: 0 });
  }
  // Rows fill from the top as coverage deepens; within a row, in no particular order.
  for (const x of reads) x.at = 0.34 + 0.32 * ((x.row + r() * 0.9) / ROWS);
  const rowY = (row: number) => 0.205 - row * 0.024;
  const readMesh = inst(
    new T.InstancedMesh(kit.keep(new T.BoxGeometry(1, 0.014, 0.001)), pale, reads.length),
  );
  scr.add(readMesh);
  for (let i = 0; i < reads.length; i++) readMesh.setColorAt(i, col.setRGB(0.55, 0.6, 0.68));
  // Where a read carries a variant base, a tick in that base's colour.
  type Tick = { read: number; v: number; j: number };
  const ticks: Tick[] = [];
  const alt = VARIANTS.map((j) => ((ref[j] as number) + 1 + Math.floor(r() * 3)) % 4);
  reads.forEach((x, i) => {
    VARIANTS.forEach((j, vi) => {
      if (j >= x.a && j < x.b && r() < 0.55) ticks.push({ read: i, v: vi, j });
    });
  });
  const tickMat = basic("#ffffff");
  const tickMesh = inst(
    new T.InstancedMesh(
      kit.keep(new T.BoxGeometry(BW * 0.9, 0.016, 0.001)),
      tickMat,
      Math.max(1, ticks.length),
    ),
  );
  scr.add(tickMesh);
  for (const [i, t] of ticks.entries())
    tickMesh.setColorAt(i, col.set(BASES[alt[t.v] as number] as string));

  // The flags: a column down the pileup at each variant and a marker above the reference. The two
  // that matter get a ring and a line in the list of findings.
  const columns: THREE.Mesh[] = [];
  const markers: THREE.Mesh[] = [];
  const markerMats: THREE.MeshBasicMaterial[] = [];
  const rings: THREE.Mesh[] = [];
  const colMats: THREE.MeshBasicMaterial[] = [];
  VARIANTS.forEach((j, vi) => {
    const x = X0 + j * BW;
    const cm = glowBasic();
    colMats.push(cm);
    const c = kit.mesh(new T.PlaneGeometry(BW * 1.3, 0.42), cm, scr, [x, 0.02, z0 * 3]);
    columns.push(c);
    const mm = basic(BASES[alt[vi] as number] as string);
    markerMats.push(mm);
    const mk = kit.mesh(new T.CircleGeometry(0.018, 4), mm, scr, [x, 0.298, z0 * 4]);
    markers.push(mk);
    if (MATTERS.has(vi)) {
      rings.push(kit.mesh(new T.RingGeometry(0.026, 0.032, 24), hi, scr, [x, 0.298, z0 * 4]));
    }
  });
  const findings: THREE.Mesh[] = [];
  [...MATTERS].forEach((vi, k) => {
    const y = -0.25 - k * 0.055;
    findings.push(
      kit.mesh(new T.CircleGeometry(0.018, 4), markerMats[vi] as THREE.Material, scr, [
        -0.5,
        y,
        z0,
      ]),
    );
    findings.push(
      kit.mesh(
        kit.box(0.36 - k * 0.08, 0.02, 0.001).translate((0.36 - k * 0.08) / 2, 0, 0),
        k ? lo : hi,
        scr,
        [-0.46, y, z0],
      ),
    );
  });
  // The copies in the hall show their screens as finished runs: these stand at full size when the
  // fleet is made, and only the machine in front plays them out.
  for (const o of [...columns, ...markers, ...rings, ...findings]) o.userData.noGhost = true;
  const benign = new T.Color("#5c636c");

  const clock = phase();
  const at = new T.Vector3();
  const baseC = BASES.map((h) => new T.Color(h));
  const place = (
    mesh: THREE.InstancedMesh,
    i: number,
    where: THREE.Vector3,
    sx: number,
    sy = 1,
    sz = 1,
  ) => {
    v.copy(where);
    sc.set(Math.max(1e-4, sx), Math.max(1e-4, sy), Math.max(1e-4, sz));
    mesh.setMatrixAt(i, mat4.compose(v, q, sc));
  };
  let lastP = -1;
  let lastT = -1;

  return {
    root,
    size: 1.95,
    centre: [0.1, 0.55, 0],
    setting: "floor",
    look: [0.75, 0.5],
    lookFar: 0.4,
    layout: { kind: "grid", spacing: [3.9, 2.9], count: 420, jitter: 0.05, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.35 + 0.65 * run);
      // A cycle at a time once the run starts; scrubbing the story moves the cycles too.
      const cyc = clock(time, 0.45 * kit.speed * run) + 5 * Math.max(0, p - 0.3);
      if (p === lastP && time === lastT) return;
      lastP = p;
      lastT = time;
      const f = cyc - Math.floor(cyc);
      const n = Math.floor(cyc);
      const sweep = ramp(f, 0.06, 0.78);
      const back = ramp(f, 0.82, 0.98);
      const hx = -0.42 + 0.84 * (sweep - back);
      head.position.x = hx;
      const reading = ramp(p, 0.3, 0.35);
      // The line of light shows while the head sweeps, and fades before it runs back.
      scanMat.opacity = 0.9 * power * reading * ramp(f, 0.0, 0.14) * (1 - ramp(f, 0.64, 0.8));

      // Clusters grow as the sample is loaded, then flash their base as the head passes.
      for (let i = 0; i < N; i++) {
        const s = seedOf[i] as number;
        const grow = ramp(p, 0.22 + 0.06 * s, 0.28 + 0.06 * s);
        const x = cx[i] as number;
        const passed = sweep >= 1 ? 1 : ramp(hx - x, -0.01, 0.02);
        const near = Math.exp(-((hx - x) * (hx - x)) / 0.002) * (1 - back);
        const lit = (0.45 * passed * (1 - ramp(f, 0.84, 0.98)) + 0.9 * near) * reading;
        const base =
          Math.floor(Math.abs(Math.sin((i + 1) * 12.9898 + (n + 1) * 78.233) * 43758.5453)) % 4;
        col.copy(baseC[base] as THREE.Color).multiplyScalar(lit * power * 1.4);
        col.r += 0.25 * grow * (1 - reading) * power;
        col.g += 0.25 * grow * (1 - reading) * power;
        col.b += 0.28 * grow * (1 - reading) * power;
        clusters.setColorAt(i, col);
        place(clusters, i, at.set(x, 0.0095, cz[i] as number), grow, 1, grow);
      }
      clusters.instanceMatrix.needsUpdate = true;
      if (clusters.instanceColor) clusters.instanceColor.needsUpdate = true;

      // The reagents go down a little with every cycle.
      for (const l of liquids) l.scale.y = 1 - 0.3 * ramp(p, 0.32, 0.95);

      // Reads arrive and grow along their place; the variant bases show as each read reaches them.
      for (let i = 0; i < reads.length; i++) {
        const x = reads[i] as Read;
        const g = ramp(p, x.at, x.at + 0.03);
        const len = (x.b - x.a) * BW * g;
        place(readMesh, i, at.set(X0 - BW / 2 + x.a * BW + len / 2, rowY(x.row), 0.004), len);
      }
      readMesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < ticks.length; i++) {
        const t = ticks[i] as (typeof ticks)[number];
        const x = reads[t.read] as Read;
        const g = ramp(p, x.at, x.at + 0.03);
        const reach = x.a + (x.b - x.a) * g;
        const on = Math.min(1, Math.max(0, (reach - t.j) * 2));
        place(tickMesh, i, at.set(X0 + t.j * BW, rowY(x.row), 0.006), on, on);
      }
      tickMesh.instanceMatrix.needsUpdate = true;

      // Each column of differences is flagged; then most settle grey and two stay lit.
      const judged = ramp(p, 0.72, 0.82);
      for (let vi = 0; vi < VARIANTS.length; vi++) {
        const flag = ramp(p, 0.58 + vi * 0.018, 0.64 + vi * 0.018);
        const keep = MATTERS.has(vi);
        const mk = markers[vi] as THREE.Mesh;
        mk.scale.setScalar(Math.max(1e-3, flag * (keep ? 1 + 0.25 * judged : 1 - 0.3 * judged)));
        const mm = markerMats[vi] as THREE.MeshBasicMaterial;
        col.copy(baseC[alt[vi] as number] as THREE.Color);
        if (!keep) col.lerp(benign, judged);
        mm.color.copy(col).multiplyScalar(power * (keep ? 1 + 0.4 * judged : 1));
        const cm = colMats[vi] as THREE.MeshBasicMaterial;
        cm.color.copy(keep ? kit.accent : col);
        cm.opacity = power * flag * (keep ? 0.14 + 0.12 * judged : 0.14 * (1 - judged));
      }
      for (const ring of rings) ring.scale.setScalar(Math.max(1e-3, ramp(p, 0.76, 0.84)));
      for (let i = 0; i < findings.length; i++) {
        const o = findings[i] as THREE.Object3D;
        const k = Math.floor(i / 2);
        const g = ramp(p, 0.84 + k * 0.03, 0.9 + k * 0.03);
        if (i % 2) o.scale.x = Math.max(1e-3, g);
        else o.scale.setScalar(Math.max(1e-3, g));
      }

      const wake = ramp(p, 0.2, 0.28);
      bgMat.emissiveIntensity = 0.05 * wake * power;
      hi.color.copy(kit.accent).multiplyScalar(1.25 * power * wake);
      lo.color.copy(kit.accent).multiplyScalar(0.3 * power * wake);
      pale.color.setScalar(1.05 * power * wake);
      tickMat.color.setScalar(1.2 * power * wake);
      grey.color.set("#5c636c").multiplyScalar(power * wake);
    },
  };
}
