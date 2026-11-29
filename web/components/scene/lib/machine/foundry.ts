/**
 * The printer's place taken by a biofoundry line, for the records whose machine writes genetic
 * material rather than metal. A design scrolls in on a screen at the left, and a synthesizer writes
 * it base by base from four reagents, the bottle of each base lighting as it is used, into a glass
 * channel where the strand twists away as it grows.
 *
 * The genome line (act dna) winds the strand into a ring of DNA inside a glass chamber; a pipette
 * lifts the finished genome, carries it to a waiting cell on a chip and lets it go inside, and the
 * cell lights as it boots and moves on to the incubator while the next cell waits.
 *
 * The vaccine line (act vials) wraps the strand in lipid in a mixer, fills a vial with the
 * particles, and tests each vial on its way to a rack: a ring scanner passes over it and its cap
 * lights when it passes.
 *
 * Both run on one cycle (a genome, or a vial) that keeps time and also advances with the story, so
 * scrubbing moves the line as surely as watching it.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

/** The bench top, and the height the strand runs at. */
const TOP = 0.9;
const LINE_Y = 1.45;
/** Adenine, cytosine, guanine and thymine (uracil in RNA), coloured as sequencers draw them. */
const BASES = ["#3fd07a", "#4f9dff", "#f2b53c", "#ff5f56"];
/** The pipette's tip at rest, above the chamber and the chip. */
const UP = 2.05;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function foundry(kit: Kit, act: "dna" | "vials"): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const dna = act === "dna";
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

  // The bench.
  kit.mesh(kit.box(5.7, 0.08, 1.5, 0.02), m.paint, root, [0.05, TOP - 0.04, 0]);
  kit.mesh(kit.box(5.5, TOP - 0.08, 1.36, 0.03), m.dark, root, [0.05, (TOP - 0.08) / 2, 0]);
  kit.mesh(kit.box(5.5, 0.03, 0.02), m.strip, root, [0.05, TOP - 0.13, 0.69]);
  kit.shadow(3.1, 1.0, root);

  // The design: a screen of bases scrolling as the line reads them.
  const seqTex = kit.canvas(64, 256, (g) => {
    g.fillStyle = "#05070a";
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 32; i++)
      for (let k = 0; k < 6; k++) {
        g.fillStyle = BASES[Math.floor(kit.rand() * 4)] as string;
        g.fillRect(4 + k * 10, i * 8 + 2, 8, 4);
      }
  });
  seqTex.wrapT = T.RepeatWrapping;
  seqTex.repeat.set(1, 0.45);
  const seqMat = kit.std({
    color: "#000000",
    emissive: "#ffffff",
    emissiveMap: seqTex,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const terminal = kit.group(root, [-2.45, TOP, 0.3], [0, 0.35, 0]);
  kit.mesh(kit.box(0.06, 0.42, 0.06), m.alu, terminal, [0, 0.21, -0.04]);
  kit.mesh(kit.box(0.3, 0.03, 0.22, 0.01), m.alu, terminal, [0, 0.015, -0.04]);
  const face = kit.group(terminal, [0, 0.58, 0], [-0.25, 0, 0]);
  kit.mesh(kit.box(0.5, 0.36, 0.05, 0.02), m.dark, face);
  kit.mesh(kit.box(0.42, 0.28, 0.005), seqMat, face, [0, 0, 0.027]);
  kit.part(terminal, [-0.5, 0.3, 0.3], [0, 0.6, 0], 0.5);

  // The fibre from the screen into the synthesizer, pulses running along it.
  const fibrePts: [number, number, number][] = [
    [-2.47, TOP + 0.45, 0.16],
    [-2.42, TOP + 0.08, -0.02],
    [-2.25, TOP + 0.04, -0.12],
    [-2.13, TOP + 0.25, -0.12],
  ];
  kit.mesh(kit.tube(fibrePts, 0.012, 24, 6), m.rubber, root);
  const fibre = new T.CatmullRomCurve3(
    fibrePts.map((v) => new T.Vector3(...v)),
    false,
    "catmullrom",
    0.2,
  );
  const PULSES = 5;
  const pulseMat = kit.keep(new T.MeshBasicMaterial({ color: kit.accent.clone() }));
  const pulses = inst(kit.keep(new T.SphereGeometry(0.02, 8, 6)), pulseMat, PULSES);
  root.add(pulses);

  // The synthesizer: a cabinet with a lit flow cell, four reagent bottles on top.
  const synth = kit.group(root, [-1.7, TOP, 0]);
  kit.mesh(kit.box(0.9, 1.0, 0.8, 0.04), m.paint, synth, [0, 0.5, 0]);
  kit.mesh(kit.box(0.62, 0.5, 0.02, 0.01), m.dark, synth, [0, 0.52, 0.405]);
  const cell = kit.tube(
    [
      [-0.22, 0.68, 0.418],
      [0.2, 0.68, 0.418],
      [0.2, 0.56, 0.418],
      [-0.2, 0.56, 0.418],
      [-0.2, 0.44, 0.418],
      [0.22, 0.44, 0.418],
    ],
    0.008,
    48,
    4,
  );
  kit.mesh(cell, m.strip, synth);
  kit.mesh(new T.SphereGeometry(0.025, 10, 8), m.accent, synth, [0.36, 0.92, 0.405]);
  kit.mesh(
    kit.cyl(0.05, 0.05, 0.14, 16),
    m.alu,
    synth,
    [0.49, LINE_Y - TOP, 0.15],
    [0, 0, Math.PI / 2],
  );
  kit.part(synth, [0, 0.7, 0], [0, 0, 0], 1);
  const bottleMats: THREE.MeshStandardMaterial[] = [];
  for (let b = 0; b < 4; b++) {
    const bottle = kit.group(synth, [-0.3 + b * 0.2, 1.0, -0.12]);
    kit.mesh(kit.cyl(0.085, 0.085, 0.32, 20), m.glass, bottle, [0, 0.16, 0]).userData.noGhost =
      true;
    const liquid = kit.std({
      color: BASES[b],
      emissive: BASES[b],
      emissiveIntensity: 0.3,
      roughness: 0.2,
    });
    bottleMats.push(liquid);
    kit.mesh(kit.cyl(0.072, 0.072, 0.24, 20), liquid, bottle, [0, 0.13, 0]);
    kit.mesh(kit.cyl(0.05, 0.05, 0.05, 16), m.dark, bottle, [0, 0.345, 0]);
    kit.part(bottle, [0, 0.55, 0], [0, 0, 0.3], 1.6 + b * 0.15);
  }

  // The channel the strand runs through.
  const X0 = -1.18;
  const X1 = dna ? -0.47 : -0.4;
  const L = X1 - X0;
  const channel = kit.group(root, [(X0 + X1) / 2, LINE_Y, 0.15]);
  const tubeGeo = kit.cyl(0.1, 0.1, L, 24, true);
  kit.mesh(tubeGeo, m.glass, channel, [0, 0, 0], [0, 0, Math.PI / 2]).userData.noGhost = true;
  for (const x of [-L / 2, L / 2])
    kit.mesh(kit.cyl(0.115, 0.115, 0.04, 24), m.alu, channel, [x, 0, 0], [0, 0, Math.PI / 2]);
  kit.part(channel, [0, 0.4, 0.45], [0, 0, 0], 2);

  // The strand: a rung per base in its base's colour and the backbone either side (one side for
  // the vaccine's single-stranded RNA), twisting as it moves down the channel.
  const N = kit.count(28, 14);
  const HALF = 0.045;
  const rungGeo = kit.keep(new T.BoxGeometry(0.012, dna ? 2 * HALF : HALF, 0.012));
  if (!dna) rungGeo.translate(0, HALF / 2, 0);
  const ballGeo = kit.keep(new T.SphereGeometry(0.014, 8, 6));
  const rungMat = kit.keep(new T.MeshBasicMaterial({ color: "#ffffff" }));
  const ballMat = kit.keep(new T.MeshBasicMaterial({ color: "#9fb6cc" }));
  const sides = dna ? 2 : 1;
  const strand = inst(rungGeo, rungMat, N);
  const spine = inst(ballGeo, ballMat, N * sides);
  const seq: number[] = [];
  const col = new T.Color();
  for (let i = 0; i < N; i++) {
    seq.push(Math.floor(kit.rand() * 4));
    strand.setColorAt(i, col.set(BASES[seq[i] as number] as string).multiplyScalar(1.1));
  }
  root.add(strand, spine);

  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const qa = new T.Quaternion();
  const v = new T.Vector3();
  const w = new T.Vector3();
  const sc = new T.Vector3();
  const X = new T.Vector3(1, 0, 0);
  const Y = new T.Vector3(0, 1, 0);
  const lit = [0, 0, 0, 0];

  /** Lays the strand out for this many bases written; returns nothing, lights the bottles. */
  const lay = (flow: number) => {
    lit.fill(0);
    for (let i = 0; i < N; i++) {
      const sn = mod(i + flow, N);
      const s = sn / N;
      // Written already, grown over its first step at the head, and gone into the next station.
      const shown = sn <= flow + 1e-6 ? Math.min(1, sn) * (1 - ramp(s, 0.9, 1)) : 0;
      const k = sn < 1.5 && shown > 0 ? 1 - sn / 1.5 : 0;
      const b = seq[i] as number;
      lit[b] = Math.max(lit[b] as number, k);
      q.setFromAxisAngle(X, sn * 0.6);
      v.set(X0 + s * L, LINE_Y, 0.15);
      sc.setScalar(Math.max(1e-4, shown));
      strand.setMatrixAt(i, mm.compose(v, q, sc));
      for (let e = 0; e < sides; e++) {
        w.set(0, e ? -HALF : HALF, 0)
          .applyQuaternion(q)
          .multiplyScalar(shown)
          .add(v);
        spine.setMatrixAt(i * sides + e, mm.compose(w, q, sc));
      }
    }
    strand.instanceMatrix.needsUpdate = true;
    spine.instanceMatrix.needsUpdate = true;
  };

  /** Where the downstream station takes the strand's product: the waiting cell, or the filler. */
  const LOAD = dna ? 1.25 : 0.62;
  const power = { v: 1 };
  return dna ? genomeLine() : vaccineLine();

  function genomeLine(): Model {
    // The rail the pipette rides, over the chamber and the chip.
    const rail = kit.group(root);
    for (const x of [-0.75, 2.05]) {
      kit.mesh(kit.box(0.08, 2.48 - TOP, 0.08), m.alu, rail, [x, (TOP + 2.48) / 2, -0.5]);
      kit.mesh(kit.box(0.08, 0.08, 0.5), m.alu, rail, [x, 2.44, -0.25]);
    }
    kit.mesh(kit.box(2.95, 0.1, 0.12, 0.02), m.alu, rail, [0.65, 2.44, 0]);
    kit.mesh(kit.box(2.9, 0.02, 0.03), m.strip, rail, [0.65, 2.44, 0.065]);
    kit.part(rail, [0, 0.6, -0.4], [0, 0, 0], 3);
    // The assembly chamber: the strand winds into a ring of DNA, a whole genome.
    const chamber = kit.group(root, [0, TOP, 0]);
    kit.mesh(kit.cyl(0.5, 0.56, 0.22, 40), m.dark, chamber, [0, 0.11, 0]);
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.5, 0.012, 6, kit.seg(64))).rotateX(Math.PI / 2),
      m.strip,
      chamber,
      [0, 0.225, 0],
    );
    kit.mesh(kit.cyl(0.48, 0.48, 0.62, 40, true), m.glass, chamber, [0, 0.53, 0]).userData.noGhost =
      true;
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.48, 0.02, 8, kit.seg(64))).rotateX(Math.PI / 2),
      m.alu,
      chamber,
      [0, 0.84, 0],
    );
    kit.part(chamber, [0, 0.7, 0], [0, 0, 0], 2.5);
    const M = kit.count(36, 20);
    const R = 0.26;
    const ringG = solo(kit.group(root, [0, LINE_Y, 0]));
    const ringRungs = inst(rungGeo, rungMat, M);
    const ringSpine = inst(ballGeo, ballMat, M * 2);
    ringG.add(ringRungs, ringSpine);
    for (let j = 0; j < M; j++)
      ringRungs.setColorAt(
        j,
        col.set(BASES[Math.floor(kit.rand() * 4)] as string).multiplyScalar(1.1),
      );
    const ring = (f: number) => {
      for (let j = 0; j < M; j++) {
        const phi = Math.PI + (j / M) * Math.PI * 2;
        const shown = Math.max(1e-4, Math.min(1, f * M - j));
        q.setFromAxisAngle(Y, -(phi + Math.PI / 2)).multiply(qa.setFromAxisAngle(X, j * 0.6));
        v.set(R * Math.cos(phi), 0, R * Math.sin(phi));
        sc.setScalar(shown);
        ringRungs.setMatrixAt(j, mm.compose(v, q, sc));
        for (let e = 0; e < 2; e++) {
          w.set(0, e ? -HALF : HALF, 0)
            .applyQuaternion(q)
            .multiplyScalar(shown)
            .add(v);
          ringSpine.setMatrixAt(j * 2 + e, mm.compose(w, q, sc));
        }
      }
      ringRungs.instanceMatrix.needsUpdate = true;
      ringSpine.instanceMatrix.needsUpdate = true;
    };
    const whole = solo(kit.glow(kit.accent.clone(), 0.9, root, [0, LINE_Y, 0], 0));

    // The pipette: a carriage on the rail, a tip that dips into the chamber and onto the chip.
    const carriage = kit.group(rail, [0, 2.44, 0]);
    kit.live(carriage);
    kit.mesh(kit.box(0.22, 0.2, 0.24, 0.03), m.paint, carriage);
    const pip = kit.group(carriage, [0, UP - 2.44, 0]);
    kit.live(pip);
    kit.mesh(kit.cyl(0.018, 0.018, 0.9, 12), m.steel, pip, [0, 0.5, 0]);
    kit.mesh(kit.cyl(0.03, 0.006, 0.1, 12), m.alu, pip, [0, 0.05, 0]);
    kit.mesh(new T.SphereGeometry(0.012, 8, 6), m.accent, pip, [0, 0, 0]);

    // The chip the cells wait on, and the incubator they move on to.
    const CELL_Y = TOP + 0.24;
    const chip = kit.group(root, [1.5, TOP, 0]);
    kit.mesh(kit.box(1.9, 0.12, 0.7, 0.02), m.dark, chip, [0, 0.06, 0]);
    kit.mesh(kit.box(1.8, 0.05, 0.5, 0.01), m.glass, chip, [0, 0.145, 0]).userData.noGhost = true;
    kit.mesh(kit.box(1.8, 0.01, 0.02), m.strip, chip, [0, 0.125, 0]);
    kit.part(chip, [0.4, 0.3, 0.45], [0, 0, 0], 4);
    const incubator = kit.group(root, [2.62, TOP, 0]);
    kit.mesh(kit.box(0.42, 0.6, 0.72, 0.04), m.paint, incubator, [0, 0.3, 0]);
    kit.mesh(kit.box(0.02, 0.36, 0.5, 0.01), m.dark, incubator, [-0.21, 0.3, 0]);
    kit.mesh(kit.box(0.025, 0.03, 0.4), m.strip, incubator, [-0.215, 0.18, 0]);
    kit.part(incubator, [0.6, 0.4, 0], [0, 0, 0], 4.5);

    const J = 6;
    const PITCH = 0.3;
    const capsule = kit
      .keep(new T.CapsuleGeometry(0.06, 0.14, 4, kit.seg(12, 8)))
      .rotateZ(Math.PI / 2);
    const inner = kit
      .keep(new T.CapsuleGeometry(0.04, 0.11, 3, kit.seg(10, 6)))
      .rotateZ(Math.PI / 2);
    const skinMat = kit.std({
      color: "#d9efe6",
      roughness: 0.3,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const coreMat = kit.keep(new T.MeshBasicMaterial({ color: "#ffffff" }));
    const geneMat = kit.keep(new T.MeshBasicMaterial({ color: kit.accent.clone() }));
    const skins = inst(capsule, skinMat, J);
    const cores = inst(inner, coreMat, J);
    const genes = inst(
      kit.keep(new T.TorusGeometry(0.03, 0.007, 6, 16)).rotateX(Math.PI / 2),
      geneMat,
      J,
    );
    for (let j = 0; j < J; j++) cores.setColorAt(j, col.setRGB(0, 0, 0));
    root.add(cores, genes, skins);
    const dim = new T.Color("#26343a");
    const on = kit.accent.clone().multiplyScalar(1.3);

    return {
      root,
      size: 3.0,
      centre: [0.1, 1.4, 0],
      setting: "floor",
      look: [1.2, 0.3],
      layout: { kind: "grid", spacing: [6.6, 3.0], count: 400, jitter: 0, yaw: "same" },
      update(time, _dt, run, p) {
        const go = ramp(p, 0.16, 0.3);
        const c = clock(time, 0.16 * kit.speed * run) + 4 * Math.max(0, (p - 0.2) / 0.8);
        const n = Math.floor(c);
        const u = c - n;
        common(c, go, run);
        // Writing: the strand flows and the ring grows together, then both wait for the pipette.
        const wr = ramp(u, 0, 0.56);
        lay(36 * (n + wr));
        bottles(go);

        // The pipette's errand: down into the chamber, up with the genome, across, down into the
        // waiting cell, up, and back.
        const dropA = ramp(u, 0.56, 0.61) - ramp(u, 0.62, 0.69);
        const dropB = ramp(u, 0.79, 0.84) - ramp(u, 0.87, 0.92);
        const x = LOAD * (ramp(u, 0.68, 0.79) - ramp(u, 0.91, 1));
        const tipY = UP - dropA * (UP - LINE_Y - 0.03) - dropB * (UP - CELL_Y - 0.03);
        carriage.position.x = x;
        pip.position.y = tipY - 2.44;

        if (u < 0.61) {
          ring(wr);
          ringG.position.set(0, LINE_Y, 0);
          ringG.scale.setScalar(1);
          ringG.rotation.y = 0;
        } else {
          if (u < 0.62) ring(1);
          ringG.position.set(x, tipY - 0.03, 0);
          ringG.scale.setScalar(
            Math.max(1e-4, (1 - 0.82 * ramp(u, 0.61, 0.69)) * (1 - ramp(u, 0.84, 0.88))),
          );
          ringG.rotation.y = (u - 0.61) * 5;
        }
        whole.material.opacity = 0.55 * power.v * ramp(u, 0.5, 0.57) * (1 - ramp(u, 0.6, 0.7)) * go;

        // The cells: waiting at the left, loaded under the pipette, booted on the right.
        const cc = n + ramp(u, 0.9, 1);
        const beat = 0.85 + 0.15 * Math.sin(time * 2.2);
        q.identity();
        for (let j = 0; j < J; j++) {
          const o = mod(cc - j + 2.5, J) - 2.5;
          // The line was running before the story opens; the cells come in as the bench wakes,
          // so what stands on it depends on progress alone.
          const vis = go * ramp(o, -2.5, -1.9) * (1 - ramp(o, 2.9, 3.45));
          const loaded = o >= 1 ? 1 : o < 0 ? 0 : ramp(u, 0.84, 0.9);
          const boot = o >= 1 ? 1 : o < 0 ? 0 : ramp(u, 0.86, 0.96);
          v.set(LOAD + o * PITCH, CELL_Y, 0);
          sc.setScalar(Math.max(1e-4, vis));
          skins.setMatrixAt(j, mm.compose(v, q, sc));
          cores.setMatrixAt(j, mm);
          sc.setScalar(Math.max(1e-4, vis * loaded));
          genes.setMatrixAt(j, mm.compose(v, q, sc));
          col
            .copy(dim)
            .lerp(on, boot)
            .multiplyScalar(power.v * (boot > 0 ? mixBeat(boot, beat) : 1));
          cores.setColorAt(j, col);
        }
        skins.instanceMatrix.needsUpdate = true;
        cores.instanceMatrix.needsUpdate = true;
        genes.instanceMatrix.needsUpdate = true;
        if (cores.instanceColor) cores.instanceColor.needsUpdate = true;
        geneMat.color.copy(kit.accent).multiplyScalar(1.6 * power.v);
      },
    };
  }

  function vaccineLine(): Model {
    // The mixer: the strand meets lipid and leaves as particles, piped up and over to the filler.
    const mixer = kit.group(root, [-0.15, TOP, 0]);
    kit.mesh(kit.box(0.5, 0.6, 0.5, 0.04), m.paint, mixer, [0, 0.33, 0]);
    kit.mesh(kit.box(0.36, 0.36, 0.02, 0.01), m.dark, mixer, [0, 0.33, 0.255]);
    for (const side of [-1, 1])
      kit.mesh(
        kit.tube(
          [
            [side * 0.13, 0.46, 0.27],
            [side * 0.05, 0.34, 0.27],
            [0, 0.3, 0.27],
          ],
          0.008,
          12,
          4,
        ),
        m.strip,
        mixer,
      );
    kit.mesh(kit.box(0.016, 0.12, 0.016), m.strip, mixer, [0, 0.24, 0.27]);
    const lipid = kit.group(mixer, [0.1, 0.63, -0.08]);
    kit.mesh(kit.cyl(0.08, 0.08, 0.28, 20), m.glass, lipid, [0, 0.14, 0]).userData.noGhost = true;
    kit.mesh(kit.cyl(0.068, 0.068, 0.22, 20), m.paint, lipid, [0, 0.12, 0]);
    kit.mesh(kit.cyl(0.05, 0.05, 0.05, 16), m.dark, lipid, [0, 0.305, 0]);
    kit.part(mixer, [0, 0.6, 0.3], [0, 0, 0], 2.5);
    const NOZ = TOP + 0.66;
    const feed = kit.group(root);
    kit.mesh(
      kit.tube(
        [
          [-0.15, TOP + 0.62, 0.05],
          [-0.12, TOP + 1.0, 0.05],
          [0.2, TOP + 1.12, 0.05],
          [LOAD, TOP + 1.0, 0.02],
          [LOAD, NOZ + 0.12, 0],
        ],
        0.024,
        40,
        8,
      ),
      m.alu,
      feed,
    );
    kit.mesh(kit.cyl(0.035, 0.012, 0.12, 16), m.steel, feed, [LOAD, NOZ + 0.06, 0]);
    kit.part(feed, [0, 0.5, 0], [0, 0, 0], 3.2);

    // The belt the vials ride, the scanner arch and the rack they are handed out to.
    const belt = kit.group(root, [1.32, TOP, 0]);
    kit.mesh(kit.box(2.3, 0.06, 0.32, 0.02), m.rubber, belt, [0, 0.05, 0]);
    for (const z of [-0.18, 0.18]) kit.mesh(kit.box(2.3, 0.07, 0.03), m.alu, belt, [0, 0.06, z]);
    for (const x of [-1.15, 1.15])
      kit.mesh(kit.cyl(0.05, 0.05, 0.34, 16), m.steel, belt, [x, 0.05, 0], [Math.PI / 2, 0, 0]);
    kit.part(belt, [0, -0.3, 0.6], [0, 0, 0], 3.6);
    const PITCH = 0.28;
    const TEST = LOAD + 3 * PITCH;
    const arch = kit.group(root, [TEST, TOP, 0]);
    for (const z of [-0.25, 0.25]) kit.mesh(kit.box(0.05, 0.66, 0.05), m.alu, arch, [0, 0.33, z]);
    kit.mesh(kit.box(0.08, 0.06, 0.58), m.alu, arch, [0, 0.66, 0]);
    const readout = kit.group(arch, [0, 0.8, 0.0]);
    kit.mesh(kit.box(0.06, 0.2, 0.4, 0.02), m.dark, readout);
    const bar = kit.mesh(kit.box(0.01, 0.05, 0.3), m.accent, readout, [0.035, 0, 0]);
    kit.live(bar);
    kit.part(arch, [0, 0.5, -0.3], [0, 0, 0], 4);
    const scanner = kit.group(arch, [0, 0.5, 0]);
    kit.live(scanner);
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.12, 0.022, 8, kit.seg(32))).rotateX(Math.PI / 2),
      m.dark,
      scanner,
    );
    kit.mesh(
      kit.keep(new T.TorusGeometry(0.1, 0.007, 6, kit.seg(32))).rotateX(Math.PI / 2),
      m.strip,
      scanner,
      [0, -0.02, 0],
    );
    kit.mesh(kit.box(0.03, 0.03, 0.22), m.alu, scanner, [0, 0, 0]);
    const beamMat = kit.keep(
      new T.MeshBasicMaterial({
        color: kit.accent.clone(),
        transparent: true,
        opacity: 0,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    solo(
      kit.mesh(
        kit.keep(new T.CircleGeometry(0.1, kit.seg(24))).rotateX(-Math.PI / 2),
        beamMat,
        scanner,
        [0, -0.025, 0],
      ),
    );
    const rack = kit.group(root, [2.68, TOP, 0]);
    kit.mesh(kit.box(0.36, 0.06, 0.62, 0.02), m.dark, rack, [0, 0.03, 0]);
    kit.part(rack, [0.5, 0.3, 0.3], [0, 0, 0], 4.5);

    // The vials: glass, the dose rising inside, and a cap that lights once the vial has passed.
    const J = 8;
    const VIAL = 0.22;
    const BASE = TOP + 0.08;
    const glass = inst(kit.cyl(0.065, 0.065, VIAL, 16, true), m.glass, J);
    const doseGeo = kit.cyl(0.056, 0.056, 1, 14);
    doseGeo.translate(0, 0.5, 0);
    const doseMat = kit.std({
      color: "#1a1a1a",
      emissive: kit.accent.clone(),
      emissiveIntensity: 0.7,
      roughness: 0.2,
    });
    const doses = inst(doseGeo, doseMat, J);
    const capMat = kit.keep(new T.MeshBasicMaterial({ color: "#ffffff" }));
    const caps = inst(kit.cyl(0.07, 0.07, 0.045, 16), capMat, J);
    for (let j = 0; j < J; j++) caps.setColorAt(j, col.setRGB(0, 0, 0));
    root.add(doses, glass, caps);
    const RACK = 12;
    const racked = inst(kit.cyl(0.05, 0.05, 0.04, 12), capMat, RACK);
    for (let r = 0; r < RACK; r++) racked.setColorAt(r, col.setRGB(0, 0, 0));
    root.add(racked);
    const waiting = new T.Color("#5a4020");
    const passed = kit.accent.clone().multiplyScalar(1.4);

    // Lipid particles falling from the nozzle into the vial being filled.
    const P = kit.count(14, 6);
    const dropMat = kit.keep(new T.MeshBasicMaterial({ color: kit.accent.clone() }));
    const drops = inst(kit.keep(new T.SphereGeometry(0.014, 8, 6)), dropMat, P);
    root.add(drops);
    const jitter = Array.from({ length: P }, () => [kit.rand() - 0.5, kit.rand() - 0.5]);

    return {
      root,
      size: 3.0,
      centre: [0.1, 1.35, 0],
      setting: "floor",
      look: [1.2, 0.3],
      layout: { kind: "grid", spacing: [6.6, 3.0], count: 400, jitter: 0, yaw: "same" },
      update(time, _dt, run, p) {
        const go = ramp(p, 0.16, 0.3);
        const c = clock(time, 0.2 * kit.speed * run) + 8 * Math.max(0, (p - 0.2) / 0.8);
        const n = Math.floor(c);
        const u = c - n;
        common(c, go, run);
        lay(30 * c);
        bottles(go);

        // The belt indexes one vial along while the stations rest, and rests while they work.
        const cc = n + ramp(u, 0.72, 1);
        q.identity();
        let level = 0;
        for (let j = 0; j < J; j++) {
          const o = mod(cc - j + 1.5, J) - 1.5;
          const vis = go * ramp(o, -1.5, -0.9) * (1 - ramp(o, 5.7, 6.4));
          const fill = o >= 1 ? 1 : o < 0 ? 0 : ramp(u, 0.1, 0.62);
          const pass = o >= 4 ? 1 : o < 3 ? 0 : ramp(u, 0.5, 0.58);
          if (o >= 0 && o < 1) level = fill;
          const x = LOAD + o * PITCH;
          const s = Math.max(1e-4, vis);
          sc.setScalar(s);
          glass.setMatrixAt(j, mm.compose(v.set(x, BASE + (VIAL / 2) * s, 0), q, sc));
          sc.set(s, Math.max(1e-4, s * (0.02 + 0.17 * fill)), s);
          doses.setMatrixAt(j, mm.compose(v.set(x, BASE + 0.012, 0), q, sc));
          sc.setScalar(s);
          caps.setMatrixAt(j, mm.compose(v.set(x, BASE + (VIAL + 0.022) * s, 0), q, sc));
          caps.setColorAt(j, col.copy(waiting).lerp(passed, pass).multiplyScalar(power.v));
        }
        glass.instanceMatrix.needsUpdate = true;
        doses.instanceMatrix.needsUpdate = true;
        caps.instanceMatrix.needsUpdate = true;
        if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
        doseMat.emissiveIntensity = 0.7 * power.v;

        // Particles stream while the vial fills, landing on the rising dose.
        const pour = ramp(u, 0.08, 0.14) * (1 - ramp(u, 0.56, 0.62)) * go;
        const surface = BASE + 0.012 + 0.19 * level;
        for (let i = 0; i < P; i++) {
          const t = mod(c * 7 + i / P, 1);
          const [jx, jz] = jitter[i] as number[];
          const top = NOZ - 0.06;
          v.set(
            LOAD + (jx as number) * 0.05 * t,
            top - t * (top - surface),
            (jz as number) * 0.05 * t,
          );
          sc.setScalar(Math.max(1e-4, pour * ramp(t, 0, 0.1) * (1 - ramp(t, 0.85, 1))));
          drops.setMatrixAt(i, mm.compose(v, q, sc));
        }
        drops.instanceMatrix.needsUpdate = true;
        dropMat.color.copy(kit.accent).multiplyScalar(1.5 * power.v);

        // The test: the scanner rings down over the vial and back, and the readout fills on a pass.
        const scan = ramp(u, 0.12, 0.35) - ramp(u, 0.4, 0.62);
        scanner.position.y = 0.5 - 0.32 * scan;
        beamMat.opacity = 0.5 * power.v * ramp(u, 0.1, 0.16) * (1 - ramp(u, 0.58, 0.64)) * go;
        const ok = ramp(u, 0.5, 0.58) * (1 - ramp(u, 0.86, 0.98));
        bar.scale.set(1, 1, Math.max(1e-3, ok));
        bar.position.z = -0.15 * (1 - ok);

        // The rack fills with the passed candidates, three rows of four, as the story goes on.
        const out = RACK * ramp(p, 0.5, 0.96);
        for (let r = 0; r < RACK; r++) {
          const s = Math.max(1e-4, Math.min(1, out - r));
          v.set(2.68 + ((r % 3) - 1) * 0.11, TOP + 0.08, ((r / 3) | 0) * 0.13 - 0.2);
          sc.setScalar(s);
          racked.setMatrixAt(r, mm.compose(v, q, sc));
          racked.setColorAt(r, col.copy(passed).multiplyScalar(0.7 * power.v));
        }
        racked.instanceMatrix.needsUpdate = true;
        if (racked.instanceColor) racked.instanceColor.needsUpdate = true;
      },
    };
  }

  /** The beat of a booted cell, faint as it first lights and full once it is alive. */
  function mixBeat(boot: number, beat: number) {
    return 1 + (beat - 1) * boot;
  }

  /** The parts both lines share: the screen, the fibre's pulses and the light of the materials. */
  function common(c: number, go: number, run: number) {
    power.v = kit.fade * (0.3 + 0.7 * run);
    seqTex.offset.y = c * 0.12;
    seqMat.emissiveIntensity = 0.9 * power.v;
    rungMat.color.setScalar(power.v);
    ballMat.color.set("#9fb6cc").multiplyScalar(power.v);
    pulseMat.color.copy(kit.accent).multiplyScalar(1.4 * power.v);
    q.identity();
    for (let i = 0; i < PULSES; i++) {
      const t = mod(c * 3 + i / PULSES, 1);
      fibre.getPointAt(t, v);
      sc.setScalar(Math.max(1e-4, go * Math.sin(Math.PI * t)));
      pulses.setMatrixAt(i, mm.compose(v, q, sc));
    }
    pulses.instanceMatrix.needsUpdate = true;
  }

  /** Each reagent bottle lights as its base is written. */
  function bottles(go: number) {
    for (let b = 0; b < 4; b++)
      (bottleMats[b] as THREE.MeshStandardMaterial).emissiveIntensity =
        power.v * (0.25 + 2.2 * go * (lit[b] as number));
  }
}
