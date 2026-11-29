/**
 * A protein fibre drawn from a broth (the lattice kind's act spin), the way silk is spun.
 *
 * Close: the chains of a silk-like protein, each a few short motifs repeated, a run of alanines
 * (the crystal-forming block) then a glycine-rich stretch. Below, in the concentrated dope, they
 * lie in loose coils; drawn upward, they stretch out along the pull and pack side by side, and
 * where the alanine runs of neighbouring chains meet they lock into small beta-sheet crystals,
 * held in a matrix of the glycine-rich stretches, aligned but not crystalline. Then the spinning
 * line: dope extruded from a spinneret into a bath, the fibre drawn out of it and stretched between
 * two rollers turning at different speeds, then wound; last, a hall of such lines fed from the
 * fermenters that brewed the protein.
 *
 * Units: close, a nanometre: a residue rises 0.35 along an extended strand, strands in a sheet sit
 * 0.47 apart and sheets 0.53 and 1.06 apart in turn, as in poly-alanine. The line and the hall are
 * in millimetres, schematic, and the fibre is drawn as a bright line far wider than its tens of
 * micrometres. The draw runs on the clock, slowed down to be seen.
 */
import type * as THREE from "three";
import type { KindContext, KindWorld } from "../../types.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import {
  Bin,
  flight,
  glowPoints,
  lin,
  makeBackdrop,
  onSphere,
  pixelScale,
  ramp,
  rng,
  type Shot,
  solid,
  storyBeats,
} from "./common.ts";

/** A chain: four repeats of six alanines and ten glycine-rich residues. */
const ALA = 6;
const GLY = 10;
const REPEAT = ALA + GLY;
const REPEATS = 4;
const RESIDUES = REPEAT * REPEATS;
/** Rise per residue, extended (alanine strand) and in the looser glycine-rich stretch. */
const RISE_A = 0.35;
const RISE_G = 0.28;
const PERIOD = ALA * RISE_A + GLY * RISE_G;
const CHAIN = PERIOD * REPEATS;
/** Three chains follow each other up each place in the fibre's cross-section. */
const FOLLOW = 3;
const CYCLE = FOLLOW * (CHAIN + 0.6);
/** Draw speed on the clock, nanometres a second. */
const DRAW = 0.9;

export function spinScene(ctx: KindContext): KindWorld {
  const T = ctx.three;
  const bin = new Bin();
  const { scene, camera } = ctx;
  const accent = lin(ctx, ctx.colour);
  const rand = rng(359);
  const back = makeBackdrop(ctx, bin, {
    top: "#0b1020",
    bottom: "#020306",
    haze: ctx.colour,
    amount: 0.05,
  });
  scene.add(back.mesh);

  // --- The chains ------------------------------------------------------------------------------------
  // Places in the fibre's cross-section: seven strands to a sheet, five sheets.
  const slots: [number, number][] = [];
  let z = 0;
  const sheetZ: number[] = [];
  for (let s = 0; s < 5; s++) {
    sheetZ.push(z);
    z += s % 2 ? 1.06 : 0.53;
  }
  const zMid = ((sheetZ[0] as number) + (sheetZ[4] as number)) / 2;
  for (let s = 0; s < 5; s++)
    for (let i = 0; i < 7; i++) slots.push([(i - 3) * 0.47, (sheetZ[s] as number) - zMid]);
  // Each residue: its slot's place, which chain of the three, its index, and its coil offset.
  const n = slots.length * FOLLOW * RESIDUES;
  const aSlot = new Float32Array(n * 4);
  const aCoil = new Float32Array(n * 3);
  let k = 0;
  slots.forEach(([x, zz], si) => {
    for (let c = 0; c < FOLLOW; c++) {
      // A loose coil: a stiff random walk, a residue's length a step, centred on the chain.
      const walk: [number, number, number][] = [[0, 0, 0]];
      let d = onSphere(rand);
      for (let r = 1; r < RESIDUES; r++) {
        const q = onSphere(rand);
        d = [d[0] * 0.7 + q[0] * 0.7, d[1] * 0.7 + q[1] * 0.7, d[2] * 0.7 + q[2] * 0.7];
        const l = Math.hypot(...d) || 1;
        d = [d[0] / l, d[1] / l, d[2] / l];
        const p = walk[r - 1] as [number, number, number];
        walk.push([p[0] + d[0] * 0.38, p[1] + d[1] * 0.38, p[2] + d[2] * 0.38]);
      }
      const m = walk.reduce(
        (s, p) => [s[0] + p[0] / RESIDUES, s[1] + p[1] / RESIDUES, s[2] + p[2] / RESIDUES],
        [0, 0, 0],
      );
      for (let r = 0; r < RESIDUES; r++) {
        const w = walk[r] as [number, number, number];
        aSlot.set([x, zz, c + si * 0.001, r], k * 4);
        aCoil.set(
          [w[0] - (m[0] as number), w[1] - (m[1] as number), w[2] - (m[2] as number)],
          k * 3,
        );
        k++;
      }
    }
  });
  const chainU = {
    uShow: { value: 1 },
    uDraw: { value: 0 },
    cAccent: { value: accent },
    cGly: { value: lin(ctx, "#7f8fb0") },
  };
  const chains = glowPoints(ctx, bin, {
    count: 0,
    seed: 367,
    colour: "#e8eef8",
    size: 0.24,
    maxPx: 10,
    attributes: { aSlot: { array: aSlot, size: 4 }, aCoil: { array: aCoil, size: 3 } },
    uniforms: chainU,
    decl: /* glsl */ `
      attribute vec4 aSlot;
      attribute vec3 aCoil;
      uniform float uShow;
      uniform float uDraw;
      uniform vec3 cAccent;
      uniform vec3 cGly;`,
    body: /* glsl */ `
      float r = aSlot.w;
      float rep = floor(r / ${REPEAT.toFixed(1)});
      float j = r - rep * ${REPEAT.toFixed(1)};
      float ala = step(j, ${(ALA - 0.5).toFixed(1)});
      // Height along the chain when drawn straight.
      float along = rep * ${PERIOD.toFixed(3)} + (ala > 0.5 ? j * ${RISE_A.toFixed(2)} : ${(ALA * RISE_A).toFixed(3)} + (j - ${ALA.toFixed(1)}) * ${RISE_G.toFixed(2)});
      // The chain rises with the draw; when it leaves the top it comes round again at the bottom.
      float cyc = uTime * ${DRAW.toFixed(2)} / ${CYCLE.toFixed(3)} + floor(aSlot.z) / ${FOLLOW.toFixed(1)};
      float lap = floor(cyc);
      float base = -${(CYCLE * 0.62).toFixed(2)} + fract(cyc) * ${CYCLE.toFixed(3)};
      float y = base + along - ${(CHAIN / 2).toFixed(3)};
      // How far drawn: coiled in the dope below, straight and packed above, once drawing starts.
      float a = smoothstep(-12.0, 3.0, base) * uDraw;
      // Where the alanine runs of neighbouring chains meet, a crystal forms, in some places only.
      vec2 cell = vec2(step(0.1, aSlot.x), step(0.0, aSlot.y));
      float isle = step(0.35, hash13(vec3(cell * 3.1 + rep, lap * 7.0 + floor(aSlot.z) * 13.0)));
      float xtal = ala * isle * smoothstep(0.6, 1.0, a);
      // The glycine-rich stretches stay a little wavy, aligned but not ordered.
      float wav = (1.0 - ala) * 0.12 * sin(r * 2.3 + floor(aSlot.z) * 1.7);
      // A strand in a sheet pleats a little either side of its line.
      float pleat = ala * 0.05 * (mod(j, 2.0) * 2.0 - 1.0);
      vec3 straight = vec3(aSlot.x + wav * (1.0 - xtal), y, aSlot.y + pleat + wav * 0.5 * (1.0 - xtal));
      // Coiled, the chain's place is wider and drifts; the coil itself turns slowly.
      vec3 spread = vec3(aSlot.x * 3.2, 0.0, aSlot.y * 3.2) + vec3(sin(uTime * 0.2 + aSlot.x * 9.0), 0.0, cos(uTime * 0.17 + aSlot.y * 7.0)) * 0.6;
      vec3 coiled = spread + vec3(0.0, base, 0.0) + aCoil * 1.4;
      pos = mix(coiled, straight, a);
      col = ala > 0.5 ? mix(vec3(0.85, 0.88, 0.95), cAccent * 1.4, xtal) : cGly;
      alpha = (0.45 + 0.4 * ala + 0.3 * xtal) * uShow * smoothstep(-26.0, -18.0, y) * smoothstep(20.0, 14.0, y);
      size = 1.0 + 0.4 * xtal;`,
  });
  scene.add(chains.points);
  // Water and small molecules of the dope, thinning out above as the fibre forms.
  const dope = glowPoints(ctx, bin, {
    count: 1600,
    seed: 373,
    colour: "#6fb8d8",
    size: 0.12,
    maxPx: 4,
    uniforms: { uShow: chainU.uShow },
    decl: "uniform float uShow;",
    body: /* glsl */ `
      vec3 p = (aSeed.xyz - 0.5) * vec3(26.0, 40.0, 26.0);
      p += vec3(sin(uTime * 0.6 + aSeed2.x * 20.0), cos(uTime * 0.5 + aSeed2.y * 20.0), sin(uTime * 0.7 + aSeed2.z * 20.0)) * 0.4;
      pos = p;
      // Squeezed out of the fibre as it forms: few within the drawn part.
      float inFibre = smoothstep(-2.0, 6.0, p.y) * smoothstep(3.5, 2.0, length(p.xz));
      alpha = 0.25 * aSeed2.w * (1.0 - inFibre) * smoothstep(20.0, 10.0, abs(p.y)) * uShow;`,
  });
  scene.add(dope.points);

  // --- The spinning line, in millimetres -----------------------------------------------------------
  // The fibre rises out of the bath through the origin, where the close view was.
  const line = new T.Group();
  scene.add(line);
  const lineU = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uFog: { value: 1500 },
    cAccent: { value: accent },
  };
  const metal = solid(ctx, bin, { colour: "#8a919c", rim: "#9fd8ff", gloss: 0.9 });
  const dark = solid(ctx, bin, { colour: "#2a2e36", rim: "#9fd8ff", gloss: 0.5 });
  // Path: spinneret in the bath, along it to a guide, up out of it, over two rollers, up to the winder.
  const path: [number, number][] = [
    [-240, -20],
    [-10, -20],
    [0, -10],
    [0, 48],
    [12, 60],
    [90, 60],
    [100, 64],
    [150, 136],
  ];
  const rollerGeo = bin.add(new T.CylinderGeometry(12, 12, 30, 32));
  rollerGeo.rotateX(Math.PI / 2);
  const POSITIONS = 6;
  const PGAP = 110;
  const bathGeo = bin.add(new T.BoxGeometry(300, 50, 60));
  bathGeo.translate(-110, -25, 0);
  const bathMat = bin.add(
    new T.ShaderMaterial({
      vertexShader: `${VERT_HEAD}\nvarying vec3 vW; varying vec3 vN;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
      fragmentShader: `${FRAG_HEAD}\nuniform float uOn; uniform float uFog; varying vec3 vW; varying vec3 vN;\nvoid main(){ float mu = abs(dot(normalize(vN), normalize(cameraPosition - vW))); vec3 c = vec3(0.25, 0.55, 0.7) * (0.04 + 0.35 * pow(clamp(1.0 - mu, 0.0, 1.0), 3.0)) + vec3(0.4, 0.7, 0.85) * 0.12 * step(0.9, vN.y); c *= uOn * exp(-length(cameraPosition - vW) / uFog); gl_FragColor = vec4(c, 1.0); ${FRAG_TAIL} }`,
      uniforms: lineU,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  const winders: THREE.Mesh[] = [];
  const headGeo = bin.add(new T.BoxGeometry(16, 40, 20));
  const winderGeo = bin.add(new T.CylinderGeometry(1, 1, 26, 32));
  for (let q = 0; q < POSITIONS; q++) {
    const zq = -q * PGAP;
    const bath = new T.Mesh(bathGeo, bathMat);
    bath.position.z = zq;
    line.add(bath);
    const head = new T.Mesh(headGeo, metal);
    head.position.set(-250, 0, zq);
    line.add(head);
    // The two rollers the fibre runs over; the second turns faster, which draws it.
    for (const x of [12, 90]) {
      const r = new T.Mesh(rollerGeo, metal);
      r.position.set(x, 48, zq);
      line.add(r);
    }
    const w = new T.Mesh(winderGeo, dark);
    w.rotation.x = Math.PI / 2;
    w.position.set(150, 150, zq);
    line.add(w);
    winders.push(w);
  }
  // The fibres: a strip of points along each path, moving along it, thinner past the draw.
  const PER = ctx.detail < 0.5 ? 500 : 900;
  const fp = new Float32Array(POSITIONS * PER * 2);
  for (let q = 0; q < POSITIONS; q++)
    for (let i = 0; i < PER; i++) fp.set([i / PER, -q * PGAP], (q * PER + i) * 2);
  const seg = path
    .slice(1)
    .map((b, i) =>
      Math.hypot(b[0] - (path[i] as [number, number])[0], b[1] - (path[i] as [number, number])[1]),
    );
  const total = seg.reduce((s, x) => s + x, 0);
  // Where each corner of the path falls, as a share of its length.
  const cum = [0];
  for (const x of seg) cum.push((cum[cum.length - 1] as number) + x / total);
  // Past the second roller the fibre moves three times as fast (a draw ratio of three), so the
  // same length of it is spread three times as far: s is along the fibre, u along the path.
  const c5 = cum[5] as number;
  const m5 = (3 * c5) / (1 + 2 * c5);
  const pathGlsl = path.map(([x, y]) => `vec2(${x.toFixed(1)}, ${y.toFixed(1)})`);
  let pick = `vec2 q = ${pathGlsl[path.length - 1]};`;
  for (let i = path.length - 2; i >= 0; i--)
    pick += `\n      if (u < ${(cum[i + 1] as number).toFixed(4)}) q = mix(${pathGlsl[i]}, ${pathGlsl[i + 1]}, (u - ${(cum[i] as number).toFixed(4)}) / ${((cum[i + 1] as number) - (cum[i] as number)).toFixed(4)});`;
  const fibre = glowPoints(ctx, bin, {
    count: 0,
    seed: 379,
    colour: "#ffffff",
    size: 1.6,
    maxPx: 4,
    attributes: { aF: { array: fp, size: 2 } },
    uniforms: lineU,
    decl: "attribute vec2 aF; uniform float uOn; uniform float uFog; uniform vec3 cAccent;",
    body: /* glsl */ `
      // Faster past the second roller: the draw stretches it several times its length.
      float s = fract(aF.x + uTime * 0.01);
      float u = s < ${m5.toFixed(4)} ? s * ${(c5 / m5).toFixed(4)} : ${c5.toFixed(4)} + (s - ${m5.toFixed(4)}) * ${((1 - c5) / (1 - m5)).toFixed(4)};
      ${pick}
      pos = vec3(q, aF.y);
      float drawn = step(${c5.toFixed(4)}, u);
      col = mix(vec3(0.85, 0.9, 1.0), cAccent * 1.3, step(${(cum[2] as number).toFixed(4)}, u));
      size = mix(1.0, 0.55, drawn);
      alpha = uOn * (0.5 + 0.3 * aSeed.x) * exp(-length(cameraPosition - pos) / uFog);`,
  });
  line.add(fibre.points);
  // The fermenters behind the hall, where the protein was brewed.
  const tankGeo = bin.add(new T.CylinderGeometry(70, 70, 260, 40));
  for (let t = 0; t < 3; t++) {
    const tank = new T.Mesh(tankGeo, metal);
    tank.position.set(-520, 80, -t * 190 - 80);
    line.add(tank);
  }

  // --- The camera ------------------------------------------------------------------------------------
  const shots: Shot[] = [
    { at: 0, d: 24, target: [0, -2, 0], az: 1.25, el: 0.18 },
    { at: 0.3, d: 28, target: [0, 1, 0], az: 1.45, el: 0.2 },
    { at: 0.5, d: 300, target: [-60, 20, 0], az: 1.7, el: 0.3 },
    { at: 0.72, d: 520, target: [-80, 20, -200], az: 1.95, el: 0.4 },
    { at: 1, d: 1300, target: [-150, 0, -280], az: 2.2, el: 0.5 },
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
      (back.uniforms.uTime as THREE.IUniform).value = time;
      const camD = camera.position.length();
      const show = 1 - ramp(camD, 40, 110);
      chainU.uShow.value = show;
      // The draw starts: the dope flowing up becomes a fibre.
      chainU.uDraw.value = ramp(p, 0.03, 0.2);
      chains.points.visible = show > 0.002;
      dope.points.visible = show > 0.002;
      chains.update(time, p, pixels);
      dope.update(time, p, pixels);
      lineU.uTime.value = time;
      lineU.uOn.value = ramp(camD, 40, 140);
      lineU.uFog.value = Math.max(1500, camD * 2.5);
      line.visible = lineU.uOn.value > 0.002;
      fibre.update(time, p, pixels);
      const wound = 1 + 14 * ramp(p, 0.5, 1);
      for (const w of winders) w.scale.set(wound, 1, wound);
    },
    dispose() {
      bin.dispose();
    },
  };
}
