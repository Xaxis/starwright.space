/**
 * One protein, then the process that uses it at scale: the lattice kind's story for a protein
 * whose subject is its fold rather than a fibre.
 *
 * fold (a screen for hazardous proteins): the chain is made residue by residue, its helices form
 * and pack into a bundle; a ghost of a known hazard fold comes alongside and is laid over it, and as
 * the shapes match, the active site lights. Then the camera pulls back over a field of orders being
 * screened one after another, a few flagged.
 *
 * bind (lanmodulin separating rare earths): the protein is loose until a rare earth ion reaches its
 * binding loop; then it folds and the loop closes round the ion, while the next element along
 * drifts past and is let go. Then a column packed with the protein, the mixed elements moving down
 * it in bands that pull apart, and a ring of such columns.
 *
 * Units: a residue is 0.38 (3.8 angstroms); the protein is about 3 across. The chain's motion is
 * schematic (each residue eases from its loose place to its folded one), but the helices' geometry
 * (3.6 residues a turn, 1.5 angstroms a residue) and the helix-loop-helix that binds the ion are real.
 */
import type * as THREE from "three";
import type { KindContext, KindWorld } from "../../types.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import {
  Bin,
  flight,
  glowPoints,
  LIGHT,
  lin,
  makeBackdrop,
  onSphere,
  pixelScale,
  ramp,
  rng,
  type Shot,
  storyBeats,
} from "./common.ts";

type V = [number, number, number];

interface Chain {
  n: number;
  /** Loose (unfolded) and folded positions, xyz per residue. */
  loose: Float32Array;
  folded: Float32Array;
  /** Each residue's helix, or -1 in a loop. */
  helix: Int8Array;
  /** 0 hydrophobic, 1 polar, 2 charged. */
  kind: Uint8Array;
  /** 1 for the residues of the active site or the binding loop. */
  site: Uint8Array;
}

const RISE = 0.15;
const RADIUS = 0.23;
const TURN = (100 * Math.PI) / 180;

/** Residues of an alpha helix along an axis, starting at a phase. */
function helixAlong(start: V, dir: V, len: number, phase: number): V[] {
  const l = Math.hypot(...dir) || 1;
  const d: V = [dir[0] / l, dir[1] / l, dir[2] / l];
  const ref: V = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u: V = [
    d[1] * ref[2] - d[2] * ref[1],
    d[2] * ref[0] - d[0] * ref[2],
    d[0] * ref[1] - d[1] * ref[0],
  ];
  const lu = Math.hypot(...u) || 1;
  u[0] /= lu;
  u[1] /= lu;
  u[2] /= lu;
  const v: V = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const out: V[] = [];
  for (let j = 0; j < len; j++) {
    const a = phase + j * TURN;
    out.push([
      start[0] + d[0] * j * RISE + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * RADIUS,
      start[1] + d[1] * j * RISE + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * RADIUS,
      start[2] + d[2] * j * RISE + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * RADIUS,
    ]);
  }
  return out;
}

/** A loop of n residues from a to b, bowed out by bow. */
/** A loop from a to b, bowed out toward bow just enough that its residues sit one residue's
 * length apart along it: as many residues as the gap needs, never fewer than two. */
function loop(a: V, b: V, bow: V): V[] {
  const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.38));
  const lb = Math.hypot(...bow) || 1;
  const M = 160;
  // The bowed curve, finely sampled, with the distance along it at each sample.
  const curve = (k: number) => {
    const q: V[] = [];
    const along = [0];
    for (let j = 0; j <= M; j++) {
      const t = j / M;
      const s = (Math.sin(t * Math.PI) * k) / lb;
      q.push([
        a[0] + (b[0] - a[0]) * t + bow[0] * s,
        a[1] + (b[1] - a[1]) * t + bow[1] * s,
        a[2] + (b[2] - a[2]) * t + bow[2] * s,
      ]);
      if (j) {
        const u = q[j - 1] as V;
        const v = q[j] as V;
        along.push((along[j - 1] as number) + Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]));
      }
    }
    return { q, along };
  };
  let lo = 0;
  let hi = 4;
  for (let i = 0; i < 30; i++) {
    const k = (lo + hi) / 2;
    if ((curve(k).along[M] as number) < (n + 1) * 0.38) lo = k;
    else hi = k;
  }
  // Residues at equal steps along it.
  const { q, along } = curve(lo);
  const total = along[M] as number;
  const out: V[] = [];
  let j = 0;
  for (let r = 1; r <= n; r++) {
    const want = (total * r) / (n + 1);
    while (j < M - 1 && (along[j + 1] as number) < want) j++;
    const u = q[j] as V;
    const v = q[j + 1] as V;
    const f =
      (want - (along[j] as number)) / ((along[j + 1] as number) - (along[j] as number) || 1);
    out.push([u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f, u[2] + (v[2] - u[2]) * f]);
  }
  return out;
}

/** n residues leading on from p, one residue apart, toward dir: a free end of the chain. */
function tail(p: V, dir: V, n: number): V[] {
  const l = Math.hypot(...dir) || 1;
  return Array.from(
    { length: n },
    (_, k) =>
      [
        p[0] + (dir[0] / l) * 0.38 * (k + 1),
        p[1] + (dir[1] / l) * 0.38 * (k + 1),
        p[2] + (dir[2] / l) * 0.38 * (k + 1),
      ] as V,
  );
}

/** A loose chain: a random walk with some stiffness, each step one residue, centred. */
function coil(n: number, rand: () => number): V[] {
  const out: V[] = [[0, 0, 0]];
  let d: V = [1, 0, 0];
  for (let i = 1; i < n; i++) {
    const r = onSphere(rand);
    d = [d[0] * 0.75 + r[0] * 0.6, d[1] * 0.75 + r[1] * 0.6, d[2] * 0.75 + r[2] * 0.6];
    const l = Math.hypot(...d) || 1;
    d = [d[0] / l, d[1] / l, d[2] / l];
    const p = out[i - 1] as V;
    out.push([p[0] + d[0] * 0.38, p[1] + d[1] * 0.38, p[2] + d[2] * 0.38]);
  }
  const c = out.reduce(
    (s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n] as V,
    [0, 0, 0],
  );
  return out.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]] as V);
}

/** A four-helix bundle, antiparallel, its active site a pocket at the top between helices 1 and 3. */
function bundle(rand: () => number): Chain {
  const pts: V[] = [];
  const hx: number[] = [];
  const corners: [number, number][] = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  const L = 14;
  const span = (L - 1) * RISE;
  corners.forEach(([x, z], h) => {
    const up = h % 2 === 0;
    const start: V = [x, up ? -span / 2 : span / 2, z];
    const dir: V = [0, up ? 1 : -1, 0];
    const res = helixAlong(start, dir, L, h * 1.3);
    if (h > 0) {
      const prev = pts[pts.length - 1] as V;
      for (const q of loop(prev, res[0] as V, [x * 0.4, up ? -0.45 : 0.45, z * 0.4])) {
        pts.push(q);
        hx.push(-1);
      }
    }
    for (const q of res) {
      pts.push(q);
      hx.push(h);
    }
  });
  // Free ends, three residues each.
  const head = tail(pts[0] as V, [-1, -0.4, -0.2], 3).reverse();
  pts.unshift(...head);
  hx.unshift(-1, -1, -1);
  for (const q of tail(pts[pts.length - 1] as V, [-0.6, -0.3, 0.4], 3)) {
    pts.push(q);
    hx.push(-1);
  }
  const n = pts.length;
  const sitePt: V = [0, span / 2 - 0.2, 0];
  const kind = new Uint8Array(n);
  const site = new Uint8Array(n);
  pts.forEach((p, i) => {
    // Residues facing the bundle's core are hydrophobic; the rest polar or charged.
    const r = Math.hypot(p[0], p[2]);
    kind[i] = r < 0.62 ? 0 : rand() < 0.6 ? 1 : 2;
    site[i] = Math.hypot(p[0] - sitePt[0], p[1] - sitePt[1], p[2] - sitePt[2]) < 0.55 ? 1 : 0;
  });
  return pack(pts, hx, kind, site, rand);
}

/** The binding site of the ion: lanmodulin's EF hand, a 12-residue loop between two helices at
 * right angles, its side chains closing round the ion; a third helix packs behind them. */
const ION: V = [0, 0.9, 0];
function efHand(rand: () => number): Chain {
  const pts: V[] = [];
  const hx: number[] = [];
  const L = 12;
  // Its residues' carbons sit some 8 angstroms out; the side chains reach in to the ion.
  const r = 0.8;
  // The loop: most of a circle round the ion, open at the bottom where the helices leave it.
  const arc: V[] = [];
  for (let j = 0; j < 12; j++) {
    const a = -Math.PI / 2 - 0.55 - (j / 11) * (2 * Math.PI - 1.1);
    arc.push([
      ION[0] + Math.cos(a) * r,
      ION[1] + Math.sin(a) * r,
      ION[2] + 0.06 * Math.sin(j * 1.7),
    ]);
  }
  const e0 = arc[0] as V;
  const f0 = arc[11] as V;
  const eDir: V = [-0.7, -0.7, 0.1];
  // Each helix's axis stops 0.3 short of the loop, so with its residues 0.23 off the axis the
  // join is one residue long.
  const el = Math.hypot(...eDir);
  const back = (RISE * (L - 1) + 0.3) / el;
  const E = helixAlong(
    [e0[0] + eDir[0] * back, e0[1] + eDir[1] * back, e0[2] + eDir[2] * back],
    [-eDir[0], -eDir[1], -eDir[2]],
    L,
    0,
  );
  const fDir: V = [0.7, -0.7, 0.1];
  const fl = 0.3 / Math.hypot(...fDir);
  const F = helixAlong(
    [f0[0] + fDir[0] * fl, f0[1] + fDir[1] * fl, f0[2] + fDir[2] * fl],
    fDir,
    L,
    1.1,
  );
  const G = helixAlong([1.0, -1.6, -1.0], [-1, 0.25, 0], L, 2.2);
  for (const q of loop([-2.4, -1.9, 0.4], E[0] as V, [0, -0.2, 0.2])) {
    pts.push(q);
    hx.push(-1);
  }
  for (const q of E) {
    pts.push(q);
    hx.push(0);
  }
  for (const q of arc) {
    pts.push(q);
    hx.push(-1);
  }
  for (const q of F) {
    pts.push(q);
    hx.push(1);
  }
  for (const q of loop(F[L - 1] as V, G[0] as V, [0.3, -0.3, -0.3])) {
    pts.push(q);
    hx.push(-1);
  }
  for (const q of G) {
    pts.push(q);
    hx.push(2);
  }
  const n = pts.length;
  const kind = new Uint8Array(n);
  const site = new Uint8Array(n);
  const first = 2 + L;
  pts.forEach((_, i) => {
    // The loop's residues hold the ion with their carboxylates: charged.
    const inLoop = i >= first && i < first + 12;
    kind[i] = inLoop ? 2 : rand() < 0.45 ? 0 : rand() < 0.6 ? 1 : 2;
    site[i] = inLoop ? 1 : 0;
  });
  return pack(pts, hx, kind, site, rand);
}

function pack(
  pts: V[],
  hx: number[],
  kind: Uint8Array,
  site: Uint8Array,
  rand: () => number,
): Chain {
  const n = pts.length;
  const folded = new Float32Array(pts.flat());
  const loose = new Float32Array(coil(n, rand).flat());
  return { n, loose, folded, helix: new Int8Array(hx), kind, site };
}

const BEAD_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aSite;
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
varying float vSite;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  #ifdef USE_INSTANCING_COLOR
  vC = instanceColor;
  #else
  vC = vec3(0.8);
  #endif
  vSite = aSite;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;

const BEAD_FRAG = /* glsl */ `
${FRAG_HEAD}
${LIGHT}
uniform vec3 cSite;
uniform float uSite;
uniform float uShow;
uniform float uTime;
varying vec3 vW;
varying vec3 vN;
varying vec3 vC;
varying float vSite;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 c = lit(vC, N, V, vC * 0.4);
  c += cSite * vSite * uSite * (0.9 + 0.3 * sin(uTime * 3.0));
  gl_FragColor = vec4(c * uShow, 1.0);
  ${FRAG_TAIL}
}`;

/** The scene for a protein act: one chain close up, then the process at scale. */
export function proteinScene(ctx: KindContext, act: "fold" | "bind"): KindWorld {
  const T = ctx.three;
  const bin = new Bin();
  const { scene, camera } = ctx;
  const accent = lin(ctx, ctx.colour);
  const rand = rng(act === "fold" ? 271 : 277);
  const back = makeBackdrop(ctx, bin, {
    top: "#0b1020",
    bottom: "#020306",
    haze: ctx.colour,
    amount: 0.05,
  });
  scene.add(back.mesh);
  const chain = act === "fold" ? bundle(rand) : efHand(rand);
  const { n } = chain;
  const hazard = act === "fold";

  // --- The chain ---------------------------------------------------------------------------------
  const beadU = {
    cSite: { value: lin(ctx, hazard ? "#ff5a3a" : "#c07bff") },
    uSite: { value: 0 },
    uShow: { value: 1 },
    uTime: { value: 0 },
  };
  const beadMat = bin.add(
    new T.ShaderMaterial({ vertexShader: BEAD_VERT, fragmentShader: BEAD_FRAG, uniforms: beadU }),
  );
  const ballGeo = bin.add(new T.IcosahedronGeometry(1, ctx.detail < 0.5 ? 1 : 2));
  ballGeo.setAttribute("aSite", new T.InstancedBufferAttribute(new Float32Array(chain.site), 1));
  const beads = bin.add(new T.InstancedMesh(ballGeo, beadMat, n));
  const palette = ["#e0b05a", "#5fc8d8", "#e0607a"].map((c) => lin(ctx, c));
  for (let i = 0; i < n; i++) beads.setColorAt(i, palette[chain.kind[i] as number] as THREE.Color);
  beads.frustumCulled = false;
  scene.add(beads);
  const rodGeo = bin.add(new T.CylinderGeometry(1, 1, 1, 8, 1, true));
  rodGeo.setAttribute("aSite", new T.InstancedBufferAttribute(new Float32Array(n - 1), 1));
  const rods = bin.add(new T.InstancedMesh(rodGeo, beadMat, n - 1));
  const grey = lin(ctx, "#b9c2d0");
  for (let i = 0; i < n - 1; i++) rods.setColorAt(i, grey);
  rods.frustumCulled = false;
  scene.add(rods);

  // When each residue appears and folds. A screened order is made residue by residue; lanmodulin
  // is already whole, loose until an ion arrives.
  const bornAt = (i: number) => (hazard ? (i / n) * 0.12 : -1);
  const helixAt = (h: number) =>
    hazard ? [0.1 + h * 0.03, 0.2 + h * 0.03] : [0.12 + h * 0.03, 0.24 + h * 0.02];
  const collapse: [number, number] = hazard ? [0.16, 0.3] : [0.18, 0.3];
  // Each helix forms where it lies in the loose chain, then the helices pack.
  const centreOf = (arr: Float32Array, h: number): V => {
    let c: V = [0, 0, 0];
    let k = 0;
    for (let i = 0; i < n; i++)
      if (chain.helix[i] === h) {
        c = [
          c[0] + (arr[i * 3] as number),
          c[1] + (arr[i * 3 + 1] as number),
          c[2] + (arr[i * 3 + 2] as number),
        ];
        k++;
      }
    return k ? [c[0] / k, c[1] / k, c[2] / k] : c;
  };
  const helices = Math.max(...chain.helix) + 1;
  const looseC = Array.from({ length: helices }, (_, h) => centreOf(chain.loose, h));
  const foldC = Array.from({ length: helices }, (_, h) => centreOf(chain.folded, h));
  const P = new Float32Array(n * 3);
  const dummy = new T.Object3D();
  const a = new T.Vector3();
  const b = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  const place = (p: number, time: number) => {
    const k2 = ramp(p, collapse[0], collapse[1]);
    for (let i = 0; i < n; i++) {
      const h = chain.helix[i] as number;
      const k1 = h >= 0 ? ramp(p, helixAt(h)[0] as number, helixAt(h)[1] as number) : 0;
      // Loose chains jostle; a folded one holds still but for a small breathing.
      const jig = 0.06 * (1 - k2);
      for (let c = 0; c < 3; c++) {
        const L = chain.loose[i * 3 + c] as number;
        const F = chain.folded[i * 3 + c] as number;
        const H = h >= 0 ? (looseC[h]?.[c] ?? 0) + F - (foldC[h]?.[c] ?? 0) : L;
        const mid = L + (H - L) * k1;
        P[i * 3 + c] =
          mid + (F - mid) * k2 + jig * Math.sin(time * (1.3 + c * 0.4) + i * 1.7 + c * 2.1);
      }
    }
  };
  const draw = (p: number) => {
    for (let i = 0; i < n; i++) {
      const s = 0.17 * ramp(p, bornAt(i), bornAt(i) + 0.02);
      dummy.position.set(P[i * 3] as number, P[i * 3 + 1] as number, P[i * 3 + 2] as number);
      dummy.quaternion.identity();
      dummy.scale.setScalar(Math.max(1e-4, s));
      dummy.updateMatrix();
      beads.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < n - 1; i++) {
      a.set(P[i * 3] as number, P[i * 3 + 1] as number, P[i * 3 + 2] as number);
      b.set(P[i * 3 + 3] as number, P[i * 3 + 4] as number, P[i * 3 + 5] as number);
      const on = ramp(p, bornAt(i + 1), bornAt(i + 1) + 0.02);
      dummy.position.copy(a).add(b).multiplyScalar(0.5);
      b.sub(a);
      const l = b.length();
      dummy.quaternion.setFromUnitVectors(up, l > 1e-6 ? b.divideScalar(l) : up);
      dummy.scale.set(0.06 * on + 1e-4, Math.max(1e-4, l), 0.06 * on + 1e-4);
      dummy.updateMatrix();
      rods.setMatrixAt(i, dummy.matrix);
    }
    beads.instanceMatrix.needsUpdate = true;
    rods.instanceMatrix.needsUpdate = true;
  };

  // --- What the protein meets --------------------------------------------------------------------------
  // fold: the hazard fold's ghost, a backbone traced in points, brought over and laid on the chain.
  // bind: the rare earth ion it closes round, and its neighbour, which drifts by.
  const ghostPts = new Float32Array(chain.folded);
  const uGhost = { value: 0 };
  const uLay = { value: 0 };
  const uShow = { value: 1 };
  const uIon = { value: 0 };
  const uPass = { value: 0 };
  const extras = glowPoints(ctx, bin, {
    count: 0,
    seed: 281,
    colour: hazard ? "#ff7a5a" : "#c07bff",
    size: hazard ? 0.12 : 0.55,
    maxPx: hazard ? 10 : 48,
    attributes: {
      aP: {
        array: hazard ? ghostPts : new Float32Array([0, 0, 0, 1, 0, 0]),
        size: 3,
      },
    },
    uniforms: { uGhost, uLay, uShow, uIon, uPass, cAccent: { value: accent } },
    decl: "attribute vec3 aP; uniform float uGhost; uniform float uLay; uniform float uShow; uniform float uIon; uniform float uPass; uniform vec3 cAccent;",
    body: hazard
      ? /* glsl */ `
      // The ghost starts beside the chain, turned, and is laid over it as the screen compares.
      float a = (1.0 - uLay) * 1.2;
      vec3 q = vec3(aP.x * cos(a) - aP.z * sin(a), aP.y, aP.x * sin(a) + aP.z * cos(a));
      pos = q + vec3(4.2, 0.4, -0.6) * (1.0 - uLay);
      alpha = uGhost * (0.45 + 0.2 * sin(uTime * 2.0 + aSeed.x * 20.0)) * uShow;
      size = 1.0 + 0.6 * smoothstep(0.9, 1.0, uLay);`
      : /* glsl */ `
      if (aP.x < 0.5) {
        // The rare earth ion: in from the left to the loop, then held there.
        vec3 from = vec3(-6.0, 2.4, 3.0);
        pos = mix(from, vec3(${ION.join(", ")}), uIon) + vec3(sin(uTime * 1.4), cos(uTime * 1.1), sin(uTime * 0.9)) * 0.25 * (1.0 - uIon);
        alpha = (0.75 + 0.15 * sin(uTime * 3.0)) * uShow;
      } else {
        // Its neighbour in the series: it comes close to the closed loop and goes on by.
        vec3 p0 = vec3(6.0, 3.2, -2.0);
        vec3 p1 = vec3(1.1, 1.6, 0.9);
        vec3 p2 = vec3(-5.0, 4.5, -4.0);
        float k = uPass * 2.0;
        pos = k < 1.0 ? mix(p0, p1, smoothstep(0.0, 1.0, k)) : mix(p1, p2, smoothstep(1.0, 2.0, k));
        col = vec3(0.45, 0.85, 1.0);
        alpha = (0.65 + 0.15 * sin(uTime * 2.6)) * uShow;
      }`,
  });
  scene.add(extras.points);
  // An EF loop holds its ion with oxygens from loop positions 1, 3, 5, 7, 9 and 12: drawn as faint
  // dotted bonds from those residues in to the ion once the loop has closed.
  const uHold = { value: 0 };
  let holds: ReturnType<typeof glowPoints> | undefined;
  if (!hazard) {
    const loopIdx: number[] = [];
    for (let i = 0; i < n; i++) if (chain.site[i]) loopIdx.push(i);
    const dots: number[] = [];
    for (const k of [0, 2, 4, 6, 8, 11]) {
      const i = loopIdx[k] as number;
      for (let j = 0; j < 10; j++) {
        const t = 0.3 + (0.55 * j) / 9;
        for (let c = 0; c < 3; c++) {
          const f = chain.folded[i * 3 + c] as number;
          dots.push(f + ((ION[c] as number) - f) * t);
        }
      }
    }
    holds = glowPoints(ctx, bin, {
      count: 0,
      seed: 287,
      colour: "#e0b8ff",
      size: 0.07,
      maxPx: 6,
      attributes: { aP: { array: new Float32Array(dots), size: 3 } },
      uniforms: { uHold, uShow },
      decl: "attribute vec3 aP; uniform float uHold; uniform float uShow;",
      body: /* glsl */ `
        pos = aP;
        alpha = uHold * uShow * (0.5 + 0.2 * sin(uTime * 3.0 + aSeed.x * 6.0));`,
    });
    scene.add(holds.points);
  }

  // --- At scale ------------------------------------------------------------------------------------------
  const scale = new T.Group();
  scene.add(scale);
  const uGrow = { value: 0 };
  let scaled: ReturnType<typeof glowPoints>;
  let glass: THREE.InstancedMesh | undefined;
  const glassU = { uOn: { value: 0 }, cColour: { value: lin(ctx, "#9fc4ff") } };
  let farCentre: V = [0, 0, 0];
  let mid = 40;
  let far = 160;
  if (hazard) {
    // A field of orders, each a folded protein drawn in points, screened from the middle outward
    // as the scan reaches it: most pass (the accent), a few match a hazard fold and are flagged.
    const G = ctx.detail < 0.5 ? 8 : 12;
    const gap = 6;
    const sub: number[] = [];
    for (let i = 0; i < n; i += 2) sub.push(i);
    const pos: number[] = [];
    const info: number[] = [];
    const maxR = Math.hypot(G, G);
    for (let i = -G; i <= G; i++)
      for (let j = -G; j <= G; j++) {
        if (!i && !j) continue;
        const turn = rand() * Math.PI * 2;
        const flag = rand() < 0.05 ? 1 : 0;
        const at = Math.hypot(i, j) / maxR;
        for (const r of sub) {
          const x = chain.folded[r * 3] as number;
          const z = chain.folded[r * 3 + 2] as number;
          pos.push(
            i * gap + x * Math.cos(turn) - z * Math.sin(turn),
            (chain.folded[r * 3 + 1] as number) * 0.9,
            j * gap + x * Math.sin(turn) + z * Math.cos(turn),
          );
          info.push(at, flag);
        }
      }
    scaled = glowPoints(ctx, bin, {
      count: 0,
      seed: 283,
      colour: "#b9c2d0",
      size: 0.35,
      maxPx: 6,
      attributes: {
        aP: { array: new Float32Array(pos), size: 3 },
        aI: { array: new Float32Array(info), size: 2 },
      },
      uniforms: { uGrow, cAccent: { value: accent }, cFlag: { value: lin(ctx, "#ff5a3a") } },
      decl: "attribute vec3 aP; attribute vec2 aI; uniform float uGrow; uniform vec3 cAccent; uniform vec3 cFlag;",
      body: /* glsl */ `
        pos = aP;
        // An order appears, then is screened when the scan reaches it.
        float shown = smoothstep(aI.x - 0.15, aI.x - 0.05, uGrow * 1.15);
        float done = smoothstep(aI.x, aI.x + 0.04, uGrow);
        col = mix(cColour * 0.6, aI.y > 0.5 ? cFlag * 1.4 : cAccent, done);
        alpha = shown * (0.35 + 0.35 * done * (aI.y > 0.5 ? 0.8 + 0.4 * sin(uTime * 4.0) : 1.0));`,
    });
    scale.add(scaled.points);
    mid = 45;
    far = (2 * G + 1) * gap * 1.05;
  } else {
    // Columns packed with the protein, bound to beads; the mixed rare earths move down each in
    // bands that pull apart, the more tightly bound slower. Eight in a ring, as the ladder is built.
    const R = 7;
    const H = 46;
    const ring = 38;
    const cols: V[] = [];
    for (let c = 0; c < 8; c++) {
      const a2 = (c / 8) * Math.PI * 2 + Math.PI;
      cols.push([ring + Math.cos(a2) * ring, 0, Math.sin(a2) * ring]);
    }
    farCentre = [ring, 0, 0];
    const tube = bin.add(new T.CylinderGeometry(R, R, H, 40, 1, true));
    glass = bin.add(
      new T.InstancedMesh(
        tube,
        bin.add(
          new T.ShaderMaterial({
            vertexShader: `${VERT_HEAD}\nvarying vec3 vW; varying vec3 vN;\nvoid main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
            fragmentShader: `${FRAG_HEAD}\nuniform float uOn; uniform vec3 cColour; varying vec3 vW; varying vec3 vN;\nvoid main(){ float mu = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(cColour * (0.02 + 0.4 * pow(clamp(1.0 - mu, 0.0, 1.0), 3.0)) * uOn, 1.0); ${FRAG_TAIL} }`,
            uniforms: glassU,
            transparent: true,
            depthWrite: false,
            blending: T.AdditiveBlending,
            side: T.DoubleSide,
          }),
        ),
        8,
      ),
    );
    cols.forEach((c, i) => {
      dummy.position.set(...c);
      dummy.quaternion.identity();
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      glass?.setMatrixAt(i, dummy.matrix);
    });
    glass.frustumCulled = false;
    scale.add(glass);
    const per = ctx.detail < 0.5 ? 140 : 260;
    const pos: number[] = [];
    const info: number[] = [];
    cols.forEach((c, ci) => {
      for (let band = -1; band < 5; band++)
        for (let k = 0; k < per; k++) {
          const a2 = rand() * Math.PI * 2;
          const r = R * 0.92 * Math.sqrt(rand());
          pos.push(c[0] + Math.cos(a2) * r, rand(), c[2] + Math.sin(a2) * r);
          // band -1: the packed resin; 0 to 4: the elements. The first column leads.
          info.push(band, ci === 0 ? 0 : 0.15 + 0.1 * ci);
        }
    });
    scaled = glowPoints(ctx, bin, {
      count: 0,
      seed: 293,
      colour: "#c07bff",
      size: 0.6,
      maxPx: 6,
      attributes: {
        aP: { array: new Float32Array(pos), size: 3 },
        aI: { array: new Float32Array(info), size: 2 },
      },
      uniforms: {
        uGrow,
        cBand: {
          value: ["#c07bff", "#ff7ab8", "#7bd7ff", "#9dff7b", "#ffd27b"].map((c) => lin(ctx, c)),
        },
      },
      decl: "attribute vec3 aP; attribute vec2 aI; uniform float uGrow; uniform vec3 cBand[5];",
      body: /* glsl */ `
        float b = aI.x;
        float run = clamp((uGrow - aI.y) / (1.0 - aI.y), 0.0, 1.0);
        if (b < -0.5) {
          pos = vec3(aP.x, (aP.y - 0.5) * ${H.toFixed(1)}, aP.z);
          col = vec3(0.55, 0.6, 0.7);
          alpha = 0.12 * smoothstep(0.0, 0.1, uGrow + 0.1 - aI.y);
        } else {
          // Each element's band moves down at its own pace; they start together and part.
          float speed = 0.45 + 0.13 * b;
          float y = ${(H / 2 - 3).toFixed(1)} - run * speed * ${(H - 6).toFixed(1)};
          pos = vec3(aP.x, y + (aP.y - 0.5) * 2.2, aP.z);
          int k = int(b + 0.5);
          col = cBand[k];
          alpha = 0.7 * smoothstep(0.0, 0.05, run) * smoothstep(${(-H / 2).toFixed(1)}, ${(-H / 2 + 4).toFixed(1)}, y);
        }`,
    });
    scale.add(scaled.points);
    mid = 70;
    far = 230;
  }

  // --- The camera ------------------------------------------------------------------------------------
  const shots: Shot[] = hazard
    ? [
        { at: 0, d: 8.5, target: [0.6, 0, 0], az: 0.95, el: 0.35 },
        { at: 0.3, d: 9, target: [1.6, 0.2, -0.3], az: 1.15, el: 0.3 },
        { at: 0.46, d: 7.5, target: [0, 0.3, 0], az: 1.3, el: 0.35 },
        { at: 0.7, d: mid, target: [0, 0, 0], az: 1.55, el: 0.62 },
        { at: 1, d: far, target: [0, 0, 0], az: 1.9, el: 0.75 },
      ]
    : [
        { at: 0, d: 10, target: [-0.6, 0.6, 0.4], az: 0.95, el: 0.3 },
        { at: 0.3, d: 8, target: [0, 0.5, 0], az: 1.15, el: 0.28 },
        { at: 0.46, d: 9, target: [0.4, 1, 0], az: 1.3, el: 0.3 },
        { at: 0.7, d: mid, target: [0, 0, 0], az: 1.55, el: 0.35 },
        { at: 1, d: far, target: farCentre, az: 1.9, el: 0.55 },
      ];
  const pose = flight(T, shots);
  const beats = storyBeats(ctx);
  const px = new T.Vector2();

  return {
    view: pose(0),
    beats,
    pose,
    update(time, _dt, p) {
      const pixels = pixelScale(ctx, px);
      const camD = camera.position.distanceTo(new T.Vector3(...(shots[2]?.target ?? [0, 0, 0])));
      (back.uniforms.uTime as THREE.IUniform).value = time;
      // The protein fades as the camera leaves it.
      const show = 1 - ramp(camD, 14, 30);
      place(p, time);
      draw(p);
      beads.visible = show > 0.002;
      rods.visible = show > 0.002;
      beadU.uShow.value = show;
      beadU.uTime.value = time;
      uShow.value = show;
      if (hazard) {
        uGhost.value = ramp(p, 0.24, 0.32);
        uLay.value = ramp(p, 0.3, 0.42);
        // The active site lights as the shapes match.
        beadU.uSite.value = ramp(p, 0.4, 0.46);
      } else {
        uIon.value = ramp(p, 0.04, 0.24);
        uPass.value = ramp(p, 0.3, 0.5);
        // The loop holds the ion once it has closed.
        beadU.uSite.value = 0.5 * ramp(p, 0.24, 0.32);
      }
      extras.update(time, p, pixels);
      uHold.value = hazard ? 0 : ramp(p, 0.29, 0.35);
      holds?.update(time, p, pixels);
      uGrow.value = ramp(p, 0.5, 0.96);
      glassU.uOn.value = ramp(p, 0.46, 0.62);
      scale.visible = p > 0.44;
      scaled.update(time, p, pixels);
    },
    dispose() {
      bin.dispose();
    },
  };
}
