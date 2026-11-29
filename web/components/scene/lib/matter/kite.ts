/**
 * Nanotubes grown by the kite mechanism, laid on a moving tape (the lattice kind's act kite).
 *
 * Close: one tube's hexagonal wall growing ring by ring behind its catalyst particle, which rides
 * the gas stream at the tube's open end while carbon feed reaches it. Then the channel, schematic
 * at millimetres: a stripe of catalyst across a quartz floor, a laminar stream of gas over it, and
 * tubes rising from the stripe to fly downstream on the stream, each behind its catalyst, until
 * growth stops and the tube settles straight onto the tape that advances under it, overlapping the
 * tubes landed before. Last, the hall: the tapes' tubes gathered into ribbons that are tightened
 * and relaxed in step over rollers, packed by solvent jets and wound onto spools, line by line.
 *
 * Units: close, a carbon to carbon bond (0.142 nanometres) is 1, and the tube is a (12,0) zigzag
 * tube some 0.94 nanometres across; in the channel and the hall a unit is a millimetre, and a tube
 * is drawn as a bright hairline, far wider than its true nanometre width. The channel's tubes grow
 * to 100, ten centimetres, the record's length. Growth is shown sped up.
 */
import type * as THREE from "three";
import type { KindContext, KindWorld } from "../../types.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import {
  Bin,
  flight,
  glowPoints,
  LIGHT,
  lin,
  makeBackdrop,
  pixelScale,
  ramp,
  rng,
  type Shot,
  solid,
  storyBeats,
} from "./common.ts";

/** A zigzag (n,0) tube along x: four rings to each 3-bond period, a bond between neighbours. */
function zigzag(n: number, from: number, to: number) {
  const R = (n * Math.sqrt(3)) / (2 * Math.PI);
  const atoms: number[] = [];
  const rings: { x: number; off: number }[] = [];
  for (let c = Math.floor(from / 3); c * 3 < to; c++)
    for (const [dx, off] of [
      [0, 0],
      [0.5, 0.5],
      [1.5, 0.5],
      [2, 0],
    ] as const)
      rings.push({ x: c * 3 + dx, off });
  const at = (r: number, k: number) => r * n + (((k % n) + n) % n);
  rings.forEach((ring) => {
    for (let k = 0; k < n; k++) {
      const a = ((k + ring.off) / n) * Math.PI * 2;
      atoms.push(ring.x, Math.cos(a) * R, Math.sin(a) * R);
    }
  });
  const bonds: number[] = [];
  for (let r = 0; r + 1 < rings.length; r++) {
    const kind = r % 4;
    for (let k = 0; k < n; k++) {
      if (kind === 1 || kind === 3) bonds.push(at(r, k), at(r + 1, k));
      // An angled pair: each atom of the first ring to the two of the next that flank it.
      else if (kind === 0) bonds.push(at(r, k), at(r + 1, k), at(r, k), at(r + 1, k - 1));
      else bonds.push(at(r, k), at(r + 1, k), at(r, k), at(r + 1, k + 1));
    }
  }
  return { R, atoms: new Float32Array(atoms), bonds };
}

const BALL_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec3 aA;
attribute vec3 aB;
uniform float uF;
uniform float uR;
varying vec3 vW;
varying vec3 vN;
varying float vNew;
void main() {
  // An atom (aA == aB) is a ball; a bond is a rod between its two atoms. Each appears as the
  // growing end passes it.
  float on = smoothstep(max(aA.x, aB.x), max(aA.x, aB.x) + 1.2, uF);
  vec3 d = aB - aA;
  float l = length(d);
  vec3 p;
  vec3 n;
  if (l < 1e-4) {
    p = aA + position * uR * on;
    n = normal;
  } else {
    vec3 ax = d / l;
    vec3 u = normalize(cross(ax, abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 v = cross(ax, u);
    // The rod geometry runs along y from -0.5 to 0.5.
    p = aA + d * (position.y + 0.5) + (u * position.x + v * position.z) * 0.09 * on;
    n = u * normal.x + v * normal.z;
  }
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vNew = exp(-(uF - max(aA.x, aB.x)) / 3.0) * step(0.001, on);
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;

const BALL_FRAG = /* glsl */ `
${FRAG_HEAD}
${LIGHT}
uniform vec3 cAccent;
uniform float uShow;
varying vec3 vW;
varying vec3 vN;
varying float vNew;
void main() {
  vec3 N = normalize(vN);
  vec3 c = lit(vec3(0.62, 0.68, 0.76), N, normalize(cameraPosition - vW), cAccent * 0.6);
  // Carbon just added glows from the catalyst's heat.
  c += vec3(1.0, 0.55, 0.2) * vNew * 1.2;
  gl_FragColor = vec4(c * uShow, 1.0);
  ${FRAG_TAIL}
}`;

/** The channel's lanes: where each tube starts across the stripe, and when in its cycle. */
const LANES = 41;
const HALF_W = 20;
/** Seconds of a lane's cycle: growing, settling, then carried off on the tape. */
const GROW = 25;
const SETTLE = 4;
const CYCLE = 34;
/** Tube growth and tape speed, millimetres a second of the sped-up clock. */
const SPEED = 4;
/** How high a tube flies on the stream. */
const FLY = 3;
const TAPE0 = 6;
const TAPE1 = 175;

export function kiteScene(ctx: KindContext): KindWorld {
  const T = ctx.three;
  const bin = new Bin();
  const { scene, camera } = ctx;
  const accent = lin(ctx, ctx.colour);
  const rand = rng(331);
  const back = makeBackdrop(ctx, bin, {
    top: "#0b1020",
    bottom: "#020306",
    haze: ctx.colour,
    amount: 0.05,
  });
  scene.add(back.mesh);

  // --- One tube, close ---------------------------------------------------------------------------
  const tube = zigzag(12, -90, 40);
  const nAtoms = tube.atoms.length / 3;
  const A: number[] = [];
  const B: number[] = [];
  for (let i = 0; i < nAtoms; i++) {
    const p = [tube.atoms[i * 3], tube.atoms[i * 3 + 1], tube.atoms[i * 3 + 2]] as number[];
    A.push(...p);
    B.push(...p);
  }
  const balls = { a: A, b: B };
  const rods = { a: [] as number[], b: [] as number[] };
  for (let k = 0; k < tube.bonds.length; k += 2) {
    const i = tube.bonds[k] as number;
    const j = tube.bonds[k + 1] as number;
    rods.a.push(
      tube.atoms[i * 3] as number,
      tube.atoms[i * 3 + 1] as number,
      tube.atoms[i * 3 + 2] as number,
    );
    rods.b.push(
      tube.atoms[j * 3] as number,
      tube.atoms[j * 3 + 1] as number,
      tube.atoms[j * 3 + 2] as number,
    );
  }
  const ballU = {
    uF: { value: 0 },
    uR: { value: 0.26 },
    uShow: { value: 1 },
    cAccent: { value: accent },
  };
  const ballMat = bin.add(
    new T.ShaderMaterial({ vertexShader: BALL_VERT, fragmentShader: BALL_FRAG, uniforms: ballU }),
  );
  const instanced = (base: THREE.BufferGeometry, set: { a: number[]; b: number[] }) => {
    const g = bin.add(new T.InstancedBufferGeometry());
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("normal", base.getAttribute("normal"));
    g.setAttribute("aA", new T.InstancedBufferAttribute(new Float32Array(set.a), 3));
    g.setAttribute("aB", new T.InstancedBufferAttribute(new Float32Array(set.b), 3));
    g.instanceCount = set.a.length / 3;
    const m = new T.Mesh(g, ballMat);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const ballMesh = instanced(
    bin.add(new T.IcosahedronGeometry(1, ctx.detail < 0.5 ? 1 : 2)),
    balls,
  );
  const rodMesh = instanced(bin.add(new T.CylinderGeometry(1, 1, 1, 8, 1, true)), rods);

  // The catalyst: a nanoparticle of iron a little wider than the tube, hot, at its open end.
  const cat = new T.Mesh(
    bin.add(new T.IcosahedronGeometry(tube.R * 1.12, 3)),
    solid(ctx, bin, { colour: "#5a4a40", rim: "#ff9a50", gloss: 0.8, emit: "#ff6a20" }),
  );
  scene.add(cat);
  const feedU = { uF: { value: 0 }, uShow: { value: 1 } };
  // The gas stream past the tube, and carbon feed molecules reaching the catalyst and splitting.
  const gas = glowPoints(ctx, bin, {
    count: 1400,
    seed: 337,
    colour: "#9fd8ff",
    size: 0.3,
    maxPx: 8,
    uniforms: { ...feedU, cAccent: { value: accent } },
    decl: "uniform float uF; uniform float uShow; uniform vec3 cAccent;",
    body: /* glsl */ `
      if (aSeed2.w < 0.75) {
        // Passing by on the stream, faster away from the tube.
        float y = (aSeed.y - 0.5) * 40.0;
        float z = (aSeed.z - 0.5) * 40.0;
        float x = uF - 60.0 + fract(aSeed.x + uTime * 0.05 * (0.6 + 0.4 * aSeed2.x)) * 90.0;
        pos = vec3(x, y, z);
        alpha = 0.35 * smoothstep(${(tube.R + 1).toFixed(1)}, ${(tube.R + 4).toFixed(1)}, length(vec2(y, z)));
      } else {
        // A feed molecule: in to the catalyst's face, then gone into it.
        float t = fract(aSeed.x + uTime * 0.25);
        vec3 from = vec3(uF - 8.0 + aSeed.y * 22.0, (aSeed.z - 0.5) * 24.0, (aSeed2.x - 0.5) * 24.0);
        vec3 to = vec3(uF + ${(tube.R * 0.6).toFixed(2)}, 0.0, 0.0) + normalize(from - vec3(uF, 0.0, 0.0)) * ${(tube.R * 1.1).toFixed(2)};
        pos = mix(from, to, t);
        col = mix(cColour, vec3(1.0, 0.7, 0.4), t);
        alpha = 0.7 * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.92, t);
      }
      alpha *= uShow;`,
  });
  scene.add(gas.points);

  // --- The channel, in millimetres ---------------------------------------------------------------------
  // Placed so a lane's tip, flying, is near where the close view was.
  const channel = new T.Group();
  channel.position.set(-70, -FLY, 0);
  scene.add(channel);
  const chU = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uFog: { value: 400 },
    cAccent: { value: accent },
    cQuartz: { value: lin(ctx, "#a8c4d8") },
    cTape: { value: lin(ctx, "#2a2d34") },
  };
  // The quartz floor and the tape: the tape's surface carries the tubes landed on it.
  const floorMat = bin.add(
    new T.ShaderMaterial({
      vertexShader: `${VERT_HEAD}\nvarying vec3 vW; varying vec3 vL;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vL = position; gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        ${NOISE}
        uniform float uTime;
        uniform float uOn;
        uniform float uFog;
        uniform vec3 cAccent;
        uniform vec3 cQuartz;
        uniform vec3 cTape;
        varying vec3 vW;
        varying vec3 vL;
        void main() {
          float x = vL.x;
          float z = vL.z;
          float onTape = step(${TAPE0.toFixed(1)}, x) * step(x, ${TAPE1.toFixed(1)}) * step(abs(z), ${(HALF_W + 1).toFixed(1)});
          vec3 c = cQuartz * 0.05;
          // The tape, advancing: faint cross marks move with it.
          float tx = x - uTime * ${SPEED.toFixed(1)};
          float mark = smoothstep(0.15, 0.0, abs(fract(tx / 8.0) - 0.5) - 0.45);
          vec3 tape = cTape * (0.6 + 0.4 * mark);
          // The tubes it carries: hairlines along it, one per lane, each a stretch of the tape
          // that comes and goes as tubes land and are carried off; the more, the brighter.
          float lane = (z + ${HALF_W.toFixed(1)}) / ${((2 * HALF_W) / (LANES - 1)).toFixed(4)};
          float near = abs(fract(lane + 0.5) - 0.5);
          float pxl = max(fwidth(lane), 1e-3);
          float line = smoothstep(pxl * 1.5, 0.0, near);
          float id = floor(lane + 0.5);
          float seg = step(0.35, vnoise(vec3(tx / 60.0, id * 1.7, 0.0)));
          tape += cAccent * line * seg * 0.55 * smoothstep(${(TAPE0 + 4).toFixed(1)}, ${(TAPE0 + 30).toFixed(1)}, x);
          tape = mix(tape, cTape * 0.8 + cAccent * 0.12, smoothstep(0.4, 1.5, pxl));
          c = mix(c, tape, onTape);
          // The catalyst stripe across the floor, glowing hot.
          c += vec3(1.0, 0.55, 0.2) * smoothstep(0.6, 0.0, abs(x)) * step(abs(z), ${HALF_W.toFixed(1)}) * 0.8;
          c *= uOn * exp(-length(cameraPosition - vW) / uFog);
          gl_FragColor = vec4(c, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: chU,
    }),
  );
  const floorGeo = bin.add(new T.PlaneGeometry(260, 2 * HALF_W + 10, 1, 1));
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(70, -0.01, 0);
  const floor = new T.Mesh(floorGeo, floorMat);
  channel.add(floor);

  // The flying tubes: each lane's current tube and the one before it, drawn as line strips built
  // in the vertex shader from the lane's cycle.
  const SEG = 48;
  const pos: number[] = [];
  const lane: number[] = [];
  for (let l = 0; l < LANES; l++) {
    const z = -HALF_W + (l * 2 * HALF_W) / (LANES - 1);
    const phase = rand();
    const life = 0.8 + 0.2 * rand();
    for (const prev of [0, 1])
      for (let s = 0; s < SEG; s++)
        for (const u of [s / SEG, (s + 1) / SEG]) {
          pos.push(u, 0, 0);
          lane.push(z, phase, prev, life);
        }
  }
  const lineGeo = bin.add(new T.BufferGeometry());
  lineGeo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  lineGeo.setAttribute("aLane", new T.Float32BufferAttribute(lane, 4));
  const tubes = new T.LineSegments(
    lineGeo,
    bin.add(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          attribute vec4 aLane;
          uniform float uTime;
          uniform float uFog;
          varying float vA;
          varying float vTip;
          void main() {
            float c = uTime / ${CYCLE.toFixed(1)} + aLane.y;
            float age = (fract(c) + aLane.z) * ${CYCLE.toFixed(1)};
            float grow = ${GROW.toFixed(1)} * aLane.w;
            float len = ${SPEED.toFixed(1)} * min(age, grow);
            float down = smoothstep(grow, grow + ${SETTLE.toFixed(1)}, age);
            float carried = ${SPEED.toFixed(1)} * max(0.0, age - grow - ${(SETTLE / 2).toFixed(1)});
            float u = position.x;
            float x = carried + u * len;
            // Flying: up off the stripe within the first few millimetres, then level on the stream,
            // swaying a little; settling, it comes down straight onto the tape.
            float lift = smoothstep(0.0, 6.0, u * len);
            float sway = 0.25 * sin(uTime * 0.9 + aLane.y * 30.0 + u * 5.0) * u;
            float y = (${FLY.toFixed(1)} * lift + sway) * (1.0 - down) + 0.02;
            vec3 p = vec3(x, y, aLane.x + 0.15 * sin(uTime * 0.5 + aLane.y * 20.0 + u * 3.0) * u * (1.0 - down));
            vec4 w = modelMatrix * vec4(p, 1.0);
            vA = step(0.5, len) * smoothstep(${TAPE1.toFixed(1)}, ${(TAPE1 - 25).toFixed(1)}, x) * exp(-length(cameraPosition - w.xyz) / uFog);
            vTip = smoothstep(0.9, 1.0, u) * (1.0 - step(grow, age));
            gl_Position = projectionMatrix * viewMatrix * w;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uOn;
          uniform vec3 cAccent;
          varying float vA;
          varying float vTip;
          void main() {
            vec3 c = mix(cAccent * 0.9 + 0.15, vec3(1.0, 0.6, 0.25), vTip);
            gl_FragColor = vec4(c * vA * uOn, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: chU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  tubes.frustumCulled = false;
  channel.add(tubes);
  // The stream itself: laminar layers over the floor, fastest in the middle of the channel's height.
  const stream = glowPoints(ctx, bin, {
    count: 2600,
    seed: 347,
    colour: "#9fd8ff",
    size: 0.35,
    maxPx: 4,
    uniforms: { uOn: chU.uOn, uFog: chU.uFog },
    decl: "uniform float uOn; uniform float uFog;",
    body: /* glsl */ `
      float h = aSeed.y;
      float v = 4.0 * h * (1.0 - h);
      float x = -20.0 + fract(aSeed.x + uTime * 0.02 * (0.2 + v)) * 220.0;
      pos = vec3(x, h * 10.0, (aSeed.z - 0.5) * ${(2 * HALF_W + 6).toFixed(1)});
      alpha = uOn * 0.18 * v * smoothstep(-20.0, -5.0, x) * smoothstep(200.0, 170.0, x);
      vec4 w = modelMatrix * vec4(pos, 1.0);
      alpha *= exp(-length(cameraPosition - w.xyz) / uFog);`,
  });
  channel.add(stream.points);

  // --- The hall ------------------------------------------------------------------------------------------
  // Lines side by side, each a channel, its tape's ribbon over two rollers, solvent jets and a spool.
  const LINES = 7;
  const GAP = 80;
  const hall = new T.Group();
  hall.position.copy(channel.position);
  scene.add(hall);
  const hallU = { uOn: { value: 0 } };
  const metal = solid(ctx, bin, { colour: "#8a919c", rim: "#9fd8ff", gloss: 0.9 });
  const spoolMat = solid(ctx, bin, { colour: "#20242c", rim: "#9fd8ff", gloss: 0.6 });
  const rollerGeo = bin.add(new T.CylinderGeometry(3, 3, 2 * HALF_W + 6, 24));
  rollerGeo.rotateX(Math.PI / 2);
  const spoolGeo = bin.add(new T.CylinderGeometry(1, 1, 2 * HALF_W, 40));
  spoolGeo.rotateX(Math.PI / 2);
  const flangeGeo = bin.add(new T.CylinderGeometry(22, 22, 1.5, 40));
  flangeGeo.rotateX(Math.PI / 2);
  const rollers: THREE.Mesh[] = [];
  const spools: THREE.Mesh[] = [];
  const ribbonPts: number[] = [];
  for (let k = 0; k < LINES; k++) {
    const z = (k - (LINES - 1) / 2) * GAP;
    for (const [x, y] of [
      [195, 4],
      [215, -2],
    ] as const) {
      const r = new T.Mesh(rollerGeo, metal);
      r.position.set(x, y, z);
      hall.add(r);
      rollers.push(r);
    }
    const sp = new T.Mesh(spoolGeo, spoolMat);
    sp.position.set(250, 10, z);
    hall.add(sp);
    spools.push(sp);
    for (const dz of [-HALF_W - 1, HALF_W + 1]) {
      const f = new T.Mesh(flangeGeo, metal);
      f.position.set(250, 10, z + dz);
      hall.add(f);
    }
    // The other lines' channels: floors like the first, drawn by the same material.
    if (z !== 0) {
      const fl = new T.Mesh(floorGeo, floorMat);
      fl.position.set(0, 0, z);
      hall.add(fl);
    }
    ribbonPts.push(z);
  }
  // Ribbons from each tape's end over the rollers to the spool, and the jets packing them.
  const RIB = 64;
  const rb: number[] = [];
  const rl: number[] = [];
  for (const z of ribbonPts)
    for (let s = 0; s < RIB; s++)
      for (const side of [-1, 1]) {
        rb.push(s / (RIB - 1), side, 0);
        rl.push(z);
      }
  const ribGeo = bin.add(new T.BufferGeometry());
  ribGeo.setAttribute("position", new T.Float32BufferAttribute(rb, 3));
  ribGeo.setAttribute("aZ", new T.Float32BufferAttribute(rl, 1));
  const idx: number[] = [];
  ribbonPts.forEach((_, k) => {
    for (let s = 0; s < RIB - 1; s++) {
      const a = (k * RIB + s) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  ribGeo.setIndex(idx);
  const ribU = {
    uTime: chU.uTime,
    uOn: hallU.uOn,
    uWind: { value: 0 },
    cAccent: { value: accent },
  };
  const ribbon = new T.Mesh(
    ribGeo,
    bin.add(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          attribute float aZ;
          uniform float uTime;
          uniform float uWind;
          varying float vU;
          void main() {
            float u = position.x;
            // Tape end, over the top of the first roller, under the second, up onto the spool.
            vec2 k0 = vec2(${TAPE1.toFixed(1)}, 0.0);
            vec2 k1 = vec2(195.0, 7.0 + 0.6 * sin(uTime * 1.2));
            vec2 k2 = vec2(215.0, -5.0 - 0.6 * sin(uTime * 1.2));
            vec2 k3 = vec2(250.0, 10.0 - 1.0 - uWind);
            vec2 q = u < 0.33 ? mix(k0, k1, u / 0.33) : (u < 0.66 ? mix(k1, k2, (u - 0.33) / 0.33) : mix(k2, k3, (u - 0.66) / 0.34));
            // Gathered from the tape's width to a ribbon a few millimetres wide.
            float w = mix(${HALF_W.toFixed(1)}, 3.0, smoothstep(0.0, 0.5, u));
            vU = u;
            vec4 wp = modelMatrix * vec4(q.x, q.y, aZ + position.y * w, 1.0);
            gl_Position = projectionMatrix * viewMatrix * wp;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uOn;
          uniform vec3 cAccent;
          varying float vU;
          void main() {
            gl_FragColor = vec4((cAccent * 0.35 + 0.05) * (0.6 + 0.6 * vU) * uOn, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: ribU,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  ribbon.frustumCulled = false;
  hall.add(ribbon);
  const jets = glowPoints(ctx, bin, {
    count: 900,
    seed: 353,
    colour: "#c8f0ff",
    size: 0.6,
    maxPx: 5,
    uniforms: { uOn: hallU.uOn },
    decl: "uniform float uOn;",
    body: /* glsl */ `
      float line = floor(aSeed.w * ${LINES.toFixed(1)});
      float z = (line - ${((LINES - 1) / 2).toFixed(1)}) * ${GAP.toFixed(1)};
      float t = fract(aSeed.x + uTime * 1.5);
      float side = aSeed.y < 0.5 ? -1.0 : 1.0;
      pos = vec3(228.0 + (aSeed.z - 0.5) * 3.0, mix(10.0, 1.5, t), z + side * mix(9.0, 2.0, t));
      alpha = uOn * 0.4 * (1.0 - t);`,
  });
  hall.add(jets.points);

  // --- The camera ------------------------------------------------------------------------------------
  // Close on the catalyst as the tube grows, then up and back over the channel, then the hall.
  const shots: Shot[] = [
    { at: 0, d: 26, target: [0, 0, 0], az: 1.2, el: 0.3 },
    { at: 0.3, d: 32, target: [0, 0, 0], az: 1.5, el: 0.35 },
    { at: 0.5, d: 150, target: [20, -FLY, 0], az: 1.75, el: 0.55 },
    { at: 0.72, d: 230, target: [60, -FLY, 0], az: 1.95, el: 0.55 },
    { at: 1, d: 640, target: [140, -FLY, 0], az: 2.25, el: 0.62 },
  ];
  const base = flight(T, shots);
  // While close, the camera rides with the catalyst as it moves off along the stream.
  const front = (p: number) => 30 * ramp(p, 0.02, 0.32);
  const pose = (p: number) => {
    const v = base(p);
    const f = front(p) * (1 - ramp(p, 0.3, 0.42));
    v.position[0] += f;
    v.target[0] += f;
    return v;
  };
  const beats = storyBeats(ctx);
  const px = new T.Vector2();
  return {
    view: pose(0),
    beats,
    pose,
    update(time, _dt, p) {
      const pixels = pixelScale(ctx, px);
      (back.uniforms.uTime as THREE.IUniform).value = time;
      const F = front(p);
      cat.position.set(F + tube.R * 0.6, 0, 0);
      const camD = camera.position.distanceTo(cat.position);
      const show = 1 - ramp(camD, 45, 90);
      ballU.uF.value = F;
      ballU.uShow.value = show;
      ballMesh.visible = show > 0.002;
      rodMesh.visible = show > 0.002;
      cat.rotation.set(time * 0.05, time * 0.07, 0);
      cat.scale.setScalar(Math.max(1e-3, show));
      cat.visible = show > 0.002;
      feedU.uF.value = F;
      feedU.uShow.value = show;
      gas.update(time, p, pixels);
      chU.uTime.value = time;
      chU.uOn.value = ramp(camD, 30, 90);
      chU.uFog.value = Math.max(300, camD * 2.5);
      floor.visible = chU.uOn.value > 0.002;
      tubes.visible = floor.visible;
      stream.update(time, p, pixels);
      stream.points.visible = floor.visible;
      hallU.uOn.value = ramp(p, 0.55, 0.72);
      hall.visible = hallU.uOn.value > 0.002;
      ribU.uWind.value = 10 * ramp(p, 0.6, 1);
      // The spool's axis is its local z; it fattens as the ribbon winds on.
      for (const s of spools) s.scale.set(1 + 10 * ramp(p, 0.6, 1), 1 + 10 * ramp(p, 0.6, 1), 1);
      for (const [i, r] of rollers.entries())
        r.position.y = (i % 2 ? -2 : 4) + (i % 2 ? -0.6 : 0.6) * Math.sin(time * 1.2);
      jets.update(time, p, pixels);
    },
    dispose() {
      bin.dispose();
    },
  };
}
