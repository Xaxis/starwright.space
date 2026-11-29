/**
 * A swarm of collectors around the Sun. The story opens on the first collector, a sheet of film
 * catching sunlight with the Sun beyond it, then pulls back as its copies unfold around it, form a
 * ring on the Sun's equator, widen into a band and close into a shell:
 *
 * - built: the share of the Sun's light the swarm catches at the end; as it closes the Sun dims
 *   and the shell glows in the infrared with the heat it sheds;
 * - radiusAu: the swarm's radius; inside Earth's orbit it keeps the Daylight Lane, a cap 25
 *   degrees across (as seen from the Sun) where collectors turn edge-on so Earth keeps its light;
 * - mercury: Mercury mined to feed it, streams of new collectors spiralling out to the shell;
 * - collector: what the story opens on, a flat film (the default) or a Cascade leaf, a film mirror
 *   folding sunlight onto a white-hot core at its focus;
 * - coldK: a colder shell of computers outside the swarm, running on its waste heat; the
 *   temperature its outer face radiates at sets its radius, since it sheds the Sun's whole output;
 * - lane: follow the Daylight Lane: the camera rides round the Sun with Earth, so the Lane holds
 *   still while the swarm streams through it, and ends beyond Earth looking down the Lane at an
 *   undimmed Sun;
 * - shells: the swarm laid out in this many ordered shells, each collector on its own track, the
 *   films trimming their attitude by switching the reflectance of their edge cells.
 *
 * Units are hundredths of an AU. Orbits are true to scale; the Sun is drawn three times its size,
 * the planets and collectors far larger, so they read.
 */

import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { glowTexture, makeRock, makeSun } from "../lib/bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../lib/glsl.ts";
import { makeRing, rng } from "../lib/particles.ts";
import { Bag, shapes } from "../lib/space/craft.ts";
import {
  choice,
  flag,
  grow,
  makeBackdrop,
  num,
  pixelScale,
  ramp,
  type Shot,
  share,
  shotPath,
  storyBeats,
} from "../lib/space/kit.ts";
import { makeDots, makeFlow, makeOrbiting } from "../lib/space/points.ts";
import type { Kind } from "../types.ts";

const AU = 100;
/** The collectors' pace at the swarm's radius, radians a second. Negative: the points' shader
 * turns positive speeds clockwise seen from the north, against the planets. */
const SPEED = -0.006;
/** Half the angle of the Daylight Lane's cap, as seen from the Sun. */
const LANE = (25 * Math.PI) / 180;
/** The Sun's output (W), Stefan-Boltzmann's constant and the AU (m): a shell that sheds all of the
 * first from its outer face at temperature T has a radius of sqrt(L / (4 pi sigma T^4)). */
const SUN_L = 3.828e26;
const SIGMA = 5.670374e-8;
const AU_M = 1.495979e11;
/** The Cascade leaf's focal length, in dish radii: the core sits this far in front of the dish. */
const FOCAL = 0.9;
const RIM = 1 / (4 * FOCAL);

const SHELL_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uOn;
uniform float uGain;
uniform float uFace;
uniform float uBand;
uniform float uNear;
uniform vec3 uTint;
uniform vec3 uCam;
uniform vec3 uGap;
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
void main() {
  float mu = abs(dot(normalize(vN), normalize(uCam - vW)));
  float limb = pow(clamp(1.0 - mu, 0.0, 1.0), 2.0);
  float gl = length(uGap);
  float open = gl > 0.0 ? smoothstep(gl - 0.02, gl + 0.01, dot(normalize(vL), uGap / gl)) : 0.0;
  // Built from the equator out: only latitudes below the band's edge glow.
  float band = 1.0 - smoothstep(uBand - 0.08, uBand + 0.03, abs(normalize(vL).y));
  vec3 c = uTint * (uFace + 0.9 * limb);
  // A shell much larger than the swarm fades where it passes close to the camera, so flying out
  // through it shows its far side first and its near side only as the camera draws away. The
  // glow goes as k squared, so the root keeps that fade-in even.
  float near = uNear > 0.0 ? sqrt(smoothstep(0.05, 2.1, distance(vW, uCam) / uNear)) : 1.0;
  float k = uOn * uGain * (1.0 - open) * band * near;
  gl_FragColor = vec4(c * k, k * (max(0.1, uFace) + 0.6 * limb));
  ${FRAG_TAIL}
}`;
const SHELL_VERT = /* glsl */ `
${VERT_HEAD}
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
void main() {
  vN = normalize(mat3(modelMatrix) * normal);
  vL = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;

/** A collector: gold film catching the Sun on its face, a lattice of cells, heat glowing behind. */
const FILM_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aPhase;
varying vec3 vN;
varying vec3 vW;
varying vec3 vLocal;
varying float vPhase;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  n = mat3(instanceMatrix) * n;
  #endif
  vLocal = position;
  vPhase = aPhase;
  vN = normalize(mat3(modelMatrix) * n);
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;
const FILM_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uCam;
uniform float uHeat;
uniform float uTrim;
uniform float uTime;
varying vec3 vN;
varying vec3 vW;
varying vec3 vLocal;
varying float vPhase;
void main() {
  vec3 N = normalize(vN);
  vec3 L = normalize(-vW);
  vec3 V = normalize(uCam - vW);
  float facing = dot(N, L);
  vec2 q = vLocal.xz * 16.0;
  vec2 g = abs(fract(q + vec2(0.5 * floor(q.y), 0.0)) - 0.5);
  float line = smoothstep(0.44, 0.5, max(g.x, g.y));
  float fres = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 3.0);
  vec3 film = mix(vec3(0.9, 0.58, 0.22), vec3(0.55, 0.45, 0.9), fres * 0.6) * (0.08 + 0.5 * max(facing, 0.0));
  film += vec3(1.0, 0.92, 0.8) * pow(max(dot(reflect(-L, N), V), 0.0), 60.0) * 1.2;
  // Trimming by light: cells toward one edge switch to absorbing, so sunlight pushes the other,
  // brighter edge harder and the film tips; the dark edge swaps over as the film swings back.
  vec2 cell = floor(q + vec2(0.5 * floor(q.y), 0.0));
  float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float side = -vLocal.z * 2.0 * sin(uTime * 0.25 + vPhase);
  film *= 1.0 - 0.75 * uTrim * step(h, smoothstep(0.1, 0.8, side) * 0.9);
  film *= 1.0 - line * 0.55;
  vec3 back = vec3(0.03, 0.028, 0.026) + vec3(1.0, 0.22, 0.05) * uHeat * (0.5 + 0.5 * (1.0 - line));
  // The thin film's edge blends its two faces rather than flipping between them.
  gl_FragColor = vec4(mix(back, film, smoothstep(-0.05, 0.05, facing)), 1.0);
  ${FRAG_TAIL}
}`;

/** A Cascade leaf's dish: a film mirror, its concave face to the Sun, reflecting the hot core. */
const LEAF_VERT = /* glsl */ `
${VERT_HEAD}
uniform float uFocal;
varying vec3 vN;
varying vec3 vW;
varying vec3 vLocal;
varying vec3 vCore;
void main() {
  vec4 p = vec4(position, 1.0);
  vec4 core = vec4(0.0, uFocal, 0.0, 1.0);
  // The paraboloid's normal on its concave side, from its shape rather than the mesh's winding.
  vec3 n = normalize(vec3(-position.x / (2.0 * uFocal), 1.0, -position.z / (2.0 * uFocal)));
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  core = instanceMatrix * core;
  n = mat3(instanceMatrix) * n;
  #endif
  vLocal = position;
  vN = normalize(mat3(modelMatrix) * n);
  vCore = (modelMatrix * core).xyz;
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;
const LEAF_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uCam;
varying vec3 vN;
varying vec3 vW;
varying vec3 vLocal;
varying vec3 vCore;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  vec3 L = normalize(-vW);
  vec3 C = normalize(vCore - vW);
  // The gores the film was folded from, and the rings it was folded along.
  float r = length(vLocal.xz);
  float a = atan(vLocal.z, vLocal.x);
  float gore = 1.0 - smoothstep(0.0, 0.025, abs(fract(a * 1.909859 + 0.5) - 0.5)) * step(0.06, r);
  float fold = 1.0 - smoothstep(0.0, 0.012, abs(fract(r * 3.0 + 0.5) - 0.5) / 3.0);
  float seam = max(gore, fold);
  // The mirror face: a little sunlight scattered by the film, the white-hot core seen in it, and
  // the Sun's own glint where the camera sits in the reflected beam.
  vec3 R = reflect(-V, N);
  vec3 face = vec3(0.78, 0.8, 0.84) * (0.03 + 0.14 * max(dot(N, L), 0.0));
  face += vec3(1.0, 0.86, 0.62) * (pow(max(dot(R, C), 0.0), 24.0) * 1.6 + 0.06 * max(dot(N, C), 0.0));
  face += vec3(1.0, 0.95, 0.85) * pow(max(dot(reflect(-L, N), V), 0.0), 300.0) * 2.0;
  face *= 1.0 - 0.45 * seam;
  // The back lies in the dish's own shadow, cool and dark.
  vec3 back = vec3(0.035, 0.034, 0.036) * (1.0 - 0.3 * seam);
  float front = smoothstep(-0.05, 0.05, dot(N, V));
  gl_FragColor = vec4(mix(back, face, front), 1.0);
  ${FRAG_TAIL}
}`;
/** The sunlight the dish folds onto its core: a faint cone, brightening toward its apex. */
const CONE_VERT = /* glsl */ `
${VERT_HEAD}
varying float vT;
varying float vOn;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  #endif
  #ifdef USE_INSTANCING_COLOR
  vOn = instanceColor.r;
  #else
  vOn = 1.0;
  #endif
  vT = clamp((position.y - ${RIM.toFixed(5)}) / ${(FOCAL - RIM).toFixed(5)}, 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * p;
  ${VERT_TAIL}
}`;
const CONE_FRAG = /* glsl */ `
${FRAG_HEAD}
varying float vT;
varying float vOn;
void main() {
  float a = (0.025 + 0.3 * vT * vT * vT) * vOn;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * a, a);
  ${FRAG_TAIL}
}`;

const swarm: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera } = ctx;
  const built = share(ctx, "built", 0.5);
  const R = num(ctx, "radiusAu", 0.6, 0.1, 2) * AU;
  const feed = flag(ctx, "mercury", false);
  const leaf = choice(ctx, "collector", ["film", "leaf"], "film") === "leaf";
  const lane = R < AU * 0.95;
  const follow = lane && flag(ctx, "lane", false);
  const ordered = ctx.params.shells !== undefined;
  const nShells = Math.round(num(ctx, "shells", 1, 1, 6));
  // The cold shell's radius follows from its temperature; one hotter than the swarm itself could
  // not sit outside it, so it is kept clear of the swarm.
  const coldK = ctx.params.coldK === undefined ? 0 : num(ctx, "coldK", 170, 120, 400);
  const coldR =
    coldK > 0
      ? Math.max(R * 1.4, (Math.sqrt(SUN_L / (4 * Math.PI * SIGMA)) / (coldK * coldK) / AU_M) * AU)
      : 0;
  const accent = ctx.colour;
  const bag = new Bag();
  const origin = new T.Vector3();
  const yAxis = new T.Vector3(0, 1, 0);
  const beats = storyBeats(ctx);

  const sky = makeBackdrop(ctx);
  const sun = makeSun(ctx, 1.4);
  scene.add(sun.group);
  // Following the Lane, the camera rides round the Sun with Earth, and everything the story frames
  // but the swarm rides in this group with it: the planets, held where they are for a story's
  // length, Mercury and its streams, and the first collectors. The swarm keeps its own faster
  // pace, so it streams through the Lane. The story's camera is set in this group, so it depends
  // on progress alone; time only turns the group. Without the Lane it never turns.
  const frame = new T.Group();
  scene.add(frame);

  // Orbits of the inner planets, and Jupiter's when a cold shell reaches out past it.
  const ringAu = coldR > 0 ? [0.387, 0.723, 1, 1.524, 5.2] : [0.387, 0.723, 1, 1.524];
  const rings = ringAu.map((a) => makeRing(ctx, a * AU, "#8fa3c8", 0));
  for (const r of rings) scene.add(r.line);
  // Mercury, Venus and Earth, held still: the swarm turns, they barely move in a story's time.
  const planetAu = [0.387, 0.723, 1];
  // Following the Lane, the first collectors sit by it, so Mercury is placed a radian behind them,
  // its bright forges and streams clear of the camera's path from them (its phase is free).
  const planetTh = [follow ? 0.6 : 1.25, 3.9, 2.1];
  // Earth's pace round the Sun, on the swarm's clock (which runs at SPEED where the swarm is).
  const earthW = -SPEED * (R / AU) ** 1.5;
  const place = (out: THREE.Vector3, i: number) => {
    const th = planetTh[i] as number;
    const a = (planetAu[i] as number) * AU;
    return out.set(Math.cos(th) * a, 0, -Math.sin(th) * a);
  };
  const planets = planetAu.map((_, i) => {
    const d = makeDots(ctx, {
      positions: [0, 0, 0],
      colour: ["#d8c8b4", "#ffeac2", "#8fbfff"][i] as string,
      size: 0.9,
      minPx: 3,
      maxPx: 9,
      gain: 1.6,
      twinkle: 0,
    });
    place(d.points.position, i);
    frame.add(d.points);
    return d;
  });
  const earthAt = planets[2]?.points.position.clone().normalize() ?? new T.Vector3(1, 0, 0);
  // Earth's direction in the world, which turns with the group.
  const earthDir = earthAt.clone();

  // --- The swarm --------------------------------------------------------------------------------
  const shell = makeOrbiting(ctx, {
    count: 90000,
    rMin: R * 0.95,
    rMax: R * 1.05,
    tilt: Math.PI / 2,
    colour: "#ffe2a0",
    colourB: "#fff7e0",
    size: 0.22,
    minPx: 1.2,
    maxPx: 5,
    speed: SPEED,
    ref: R,
    seed: 19,
    gain: 0.95,
    glint: ordered ? 3.5 : 2,
    // A ring on the Sun's equator first, widening into a band, then the shell.
    born: ({ inc, u }) => (Math.abs(inc) / (Math.PI / 2)) ** 0.7 * 0.75 + u * 0.25,
  });
  // Ordered shells: each layer a set of orbital planes whose poles spread evenly over the sky (a
  // golden spiral, equatorial planes first), each plane a track of evenly spaced collectors that
  // fills in order, so the swarm still grows from a ring to a shell but every collector has its
  // place. The layers sit a twentieth of the radius apart.
  const shellAt = Array.from(
    { length: ordered ? nShells : 0 },
    (_, k) => R * (1 + (k - (nShells - 1) / 2) * 0.05),
  );
  if (ordered) {
    const geo = shell.points.geometry;
    const orbit = geo.getAttribute("aOrbit") as THREE.BufferAttribute;
    const born = geo.getAttribute("aBorn") as THREE.BufferAttribute;
    const n = orbit.count;
    const per = Math.ceil(n / nShells);
    const planes = Math.max(12, Math.round(Math.sqrt(per / 3)));
    const along = Math.ceil(per / planes);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(i / per);
      const j = i - k * per;
      const m = Math.floor(j / along);
      const q = j - m * along;
      const inc = Math.acos(Math.max(0, 1 - (m + 0.5) / planes));
      const node = (m * 2.399963 + k * 0.7) % (Math.PI * 2);
      const phase = ((q + (m % 2) * 0.5) / along) * Math.PI * 2;
      orbit.setXYZW(i, shellAt[k] as number, inc, node, phase);
      born.setX(
        i,
        Math.min(0.985, (inc / (Math.PI / 2)) ** 0.7 * 0.75 + (q / along) * 0.24 + k * 0.004),
      );
    }
    orbit.needsUpdate = true;
    born.needsUpdate = true;
  }
  scene.add(shell.points);
  const gold = new T.Color("#ffe2a0");
  const ember = new T.Color("#ff6a2a");
  const cA = shell.uniforms.cA as { value: THREE.Color };
  // The Lane: collectors inside the cap toward Earth turn edge-on, so they neither catch the light
  // aimed at Earth nor glow with heat toward it.
  const gap = shell.uniforms.uGap as { value: THREE.Vector3 };
  if (lane) gap.value.copy(earthAt).multiplyScalar(Math.cos(LANE));

  // The heat the closed shell sheds, seen as an infrared glow at its limb, one glow per layer.
  const shellU = {
    uOn: { value: 0 },
    uGain: { value: ordered ? 1 / nShells ** 0.6 : 1 },
    uFace: { value: 0.07 },
    uBand: { value: 2 },
    uNear: { value: 0 },
    uTint: { value: new T.Vector3(1, 0.3, 0.1) },
    uCam: { value: new T.Vector3() },
    uGap: { value: gap.value.clone() },
  };
  const glowMat = (u: typeof shellU) =>
    bag.add(
      new T.ShaderMaterial({
        vertexShader: SHELL_VERT,
        fragmentShader: SHELL_FRAG,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
  const shellMat = glowMat(shellU);
  for (const rad of ordered ? shellAt.map((x) => x * 1.01) : [R * 1.04]) {
    scene.add(new T.Mesh(bag.add(new T.SphereGeometry(rad, 96, 48)), shellMat));
  }

  // --- The cold shell: computers on the swarm's waste heat, faint and deep red ------------------
  const cold =
    coldR > 0
      ? makeOrbiting(ctx, {
          count: 60000,
          rMin: coldR * 0.985,
          rMax: coldR * 1.015,
          tilt: Math.PI / 2,
          colour: "#c8402a",
          colourB: "#ff7a4a",
          size: 0.6,
          minPx: 1.2,
          maxPx: 3,
          speed: SPEED,
          ref: R,
          seed: 41,
          gain: 0.9,
          glint: 0.6,
          // Built as arcs on the equator first, like the swarm inside it.
          born: ({ inc, u }) => (Math.abs(inc) / (Math.PI / 2)) ** 0.7 * 0.7 + u * 0.3,
        })
      : null;
  const coldU = {
    uOn: { value: 0 },
    uGain: { value: 0.9 },
    // Its face glows where it is built, a belt widening from the equator like its points, so it
    // reads as a shell from inside as well as out and comes up gradually, never all at once.
    uFace: { value: 0.7 },
    uBand: { value: 0 },
    uNear: { value: coldR },
    uTint: { value: new T.Vector3(0.8, 0.18, 0.08) },
    uCam: shellU.uCam,
    uGap: { value: new T.Vector3() },
  };
  if (cold) {
    scene.add(cold.points);
    scene.add(new T.Mesh(bag.add(new T.SphereGeometry(coldR * 1.02, 96, 48)), glowMat(coldU)));
  }

  // --- The first collectors, modelled ------------------------------------------------------------
  const s = shapes(ctx, bag);
  const HERO = 40;
  // Following the Lane, the first collectors sit just behind its trailing edge.
  const heroAngle = follow ? (planetTh[2] as number) - LANE - 0.07 : 0.35;
  const heroPos = new T.Vector3(Math.cos(heroAngle) * R, 0, -Math.sin(heroAngle) * R);
  const r = rng(23);
  const heroSize = R * 0.012;
  // Each one's place, attitude, size and the moment it unfolds; the first is there from the start.
  const film = Array.from({ length: HERO }, (_, i) => {
    const a = heroAngle + (i === 0 ? 0 : (r() - 0.5) * 0.12);
    const h = i === 0 ? 0 : (r() - 0.5) * R * 0.05;
    const rad = R * (i === 0 ? 1 : 0.97 + r() * 0.06);
    const p = new T.Vector3(Math.cos(a) * rad, h, -Math.sin(a) * rad);
    // Each faces the Sun, its film toward it, a little off so they catch the light differently.
    const toSun = p.clone().negate().normalize();
    toSun.x += (r() - 0.5) * 0.4;
    toSun.y += (r() - 0.5) * 0.4;
    const q = new T.Quaternion().setFromUnitVectors(yAxis, toSun.normalize());
    const k = heroSize * (i === 0 ? 1 : 0.6 + r() * 0.5);
    // A leaf holds the frame alone a little longer before its copies come.
    const born = i === 0 ? -1 : (leaf ? 0.1 : 0.02) + (i / HERO) * 0.3 + r() * 0.02;
    return { p, q, k, born, phase: r() * Math.PI * 2 };
  });
  const mat4 = new T.Matrix4();
  const qt = new T.Quaternion();
  const trim = new T.Quaternion();
  const tilt = new T.Vector3(1, 0, 0);
  const sc = new T.Vector3();
  const lit = new T.Color();

  // Films: a hex of gold film, each with its own phase for the trim.
  const hexGeo = bag.add(s.hex.clone());
  hexGeo.setAttribute(
    "aPhase",
    new T.InstancedBufferAttribute(
      Float32Array.from(film, (f) => f.phase),
      1,
    ),
  );
  const filmU = {
    uCam: { value: new T.Vector3() },
    uHeat: { value: 0.8 },
    uTrim: { value: ordered ? 1 : 0 },
    uTime: { value: 0 },
  };
  const filmMat = bag.add(
    new T.ShaderMaterial({ vertexShader: FILM_VERT, fragmentShader: FILM_FRAG, uniforms: filmU }),
  );
  const films = new T.InstancedMesh(hexGeo, filmMat, HERO);
  films.instanceMatrix.setUsage(T.DynamicDrawUsage);
  bag.add({ dispose: () => films.dispose() });
  films.visible = !leaf;
  frame.add(films);

  // Cascade leaves: the dish, the core at its focus, the cone of light it folds onto the core,
  // the struts that hold the core and the radiators edge-on to the Sun that shed the last heat.
  const profile = Array.from({ length: 17 }, (_, i) => new T.Vector2(i / 16, (i / 16) ** 2 * RIM));
  const dishGeo = bag.add(new T.LatheGeometry(profile, 48));
  const coreGeo = bag.add(new T.SphereGeometry(0.05, 16, 12).translate(0, FOCAL, 0));
  const coneGeo = bag.add(
    new T.ConeGeometry(1, FOCAL - RIM, 48, 1, true).translate(0, (FOCAL + RIM) / 2, 0),
  );
  const radGeo = bag.add(new T.PlaneGeometry(0.62, 0.14).translate(0, FOCAL, 0));
  const strutGeo = bag.add(
    mergeGeometries(
      [0, 1, 2].map((j) => {
        const a = (j / 3) * Math.PI * 2;
        const foot = new T.Vector3(Math.cos(a), RIM, Math.sin(a));
        const top = new T.Vector3(0, FOCAL, 0);
        const g = new T.CylinderGeometry(0.006, 0.006, foot.distanceTo(top), 5);
        g.applyQuaternion(
          new T.Quaternion().setFromUnitVectors(yAxis, top.clone().sub(foot).normalize()),
        );
        g.translate((foot.x + top.x) / 2, (foot.y + top.y) / 2, (foot.z + top.z) / 2);
        return g;
      }),
    ),
  );
  const leafU = { uCam: filmU.uCam, uFocal: { value: FOCAL } };
  const leafMat = bag.add(
    new T.ShaderMaterial({
      vertexShader: LEAF_VERT,
      fragmentShader: LEAF_FRAG,
      uniforms: leafU,
      side: T.DoubleSide,
    }),
  );
  const coneMat = bag.add(
    new T.ShaderMaterial({
      vertexShader: CONE_VERT,
      fragmentShader: CONE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  );
  const coreMat = bag.add(new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.85, 1.35) }));
  const radMat = bag.add(
    new T.MeshBasicMaterial({ color: new T.Color(0.42, 0.09, 0.035), side: T.DoubleSide }),
  );
  const strutMat = bag.add(new T.MeshBasicMaterial({ color: new T.Color(0.14, 0.13, 0.12) }));
  const leafParts = leaf
    ? [
        new T.InstancedMesh(dishGeo, leafMat, HERO),
        new T.InstancedMesh(coreGeo, coreMat, HERO),
        new T.InstancedMesh(coneGeo, coneMat, HERO),
        new T.InstancedMesh(radGeo, radMat, HERO),
        new T.InstancedMesh(strutGeo, strutMat, HERO),
      ]
    : [];
  for (const m of leafParts) {
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    bag.add({ dispose: () => m.dispose() });
    frame.add(m);
  }
  // The cores and their cones of light take a brightness each, so each lights as its dish opens.
  const [, cores, cones] = leafParts;
  cores?.setColorAt(0, lit.setScalar(1));
  cones?.setColorAt(0, lit);
  const hero = film[0] as (typeof film)[number];
  const heroAxis = yAxis.clone().applyQuaternion(hero.q);
  // The first leaf's core glows enough to light the frame around it.
  const coreGlow = new T.Sprite(
    bag.add(
      new T.SpriteMaterial({
        map: glowTexture(ctx),
        color: new T.Color(1.4, 1.05, 0.7),
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.85,
      }),
    ),
  );
  coreGlow.position.copy(hero.p).addScaledVector(heroAxis, FOCAL * hero.k * 0.5);
  coreGlow.scale.setScalar(hero.k * 0.5);
  coreGlow.visible = leaf;
  frame.add(coreGlow);
  // Every leaf's core shines once its dish is open, so from afar the leaves read as sparks.
  const sparkAt: number[] = [];
  for (const f of film) {
    const c = yAxis
      .clone()
      .applyQuaternion(f.q)
      .multiplyScalar(FOCAL * f.k * 0.5)
      .add(f.p);
    sparkAt.push(c.x, c.y, c.z);
  }
  const sparks = makeDots(ctx, {
    positions: sparkAt,
    // The first leaf has its own glow up close; its spark takes over once the camera pulls away.
    born: film.map((f) => (f.born < 0 ? 0.3 : f.born + 0.05)),
    colour: "#fff1d8",
    colourB: "#ffd9a0",
    size: heroSize * 0.12,
    minPx: 2,
    maxPx: 14,
    gain: 1.5,
    twinkle: 0.1,
  });
  sparks.points.visible = leaf;
  frame.add(sparks.points);

  // --- Mercury, feeding the swarm ----------------------------------------------------------------
  const mercury = makeRock(ctx, "mercury.jpg", 0.55, origin);
  const mercPos = (planets[0] as (typeof planets)[number]).points.position;
  mercury.mesh.position.copy(mercPos);
  mercury.mesh.visible = feed;
  frame.add(mercury.mesh);
  // The streams land clear of the Lane (each stays more than 35 degrees from Earth, as seen from the
  // Sun) and of the camera's path, which leaves the first collector toward the Sun: flown through,
  // a stream's near grains would fill the frame. By default they land out from Mercury and behind
  // the first collector; following the Lane, where the first collector sits at its trailing edge,
  // all behind it, away from Earth. Measured against every design's camera, the nearest stays
  // further from the camera than the camera is from what it frames.
  const land = follow ? [-0.6, -1.1, -1.6] : [0.9, 1.1, -0.7];
  const feeds = land.map((da, i) => {
    const f = makeFlow(ctx, {
      count: 1400,
      colour: "#ffcf8a",
      colourB: accent,
      size: 0.25,
      minPx: 1.2,
      maxPx: 4,
      rate: 0.03 + i * 0.008,
      width: R * 0.03,
      fan: 0.6,
      seed: 31 + i,
      gain: 1.3,
    });
    const a = heroAngle + da;
    f.from.copy(mercPos);
    f.to.set(Math.cos(a) * R, (i - 1) * R * 0.12, -Math.sin(a) * R);
    f.bend.copy(
      f.to
        .clone()
        .sub(mercPos)
        .cross(yAxis)
        .setLength(R * 0.25),
    );
    f.on.value = 0;
    f.points.visible = feed;
    frame.add(f.points);
    return f;
  });
  // The forges round Mercury, glowing.
  const forgeMat = bag.add(
    new T.SpriteMaterial({
      map: glowTexture(ctx),
      color: new T.Color(accent).multiplyScalar(1.6),
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0,
    }),
  );
  const forge = new T.Sprite(forgeMat);
  forge.position.copy(mercPos);
  forge.scale.setScalar(4);
  forge.visible = feed;
  frame.add(forge);

  // --- Camera ----------------------------------------------------------------------------------
  const heroOut = heroPos.clone().normalize();
  const outAz = Math.atan2(heroOut.z, heroOut.x);
  const ahead = new T.Vector3(Math.sin(outAz), 0, -Math.cos(outAz));
  let az0: number;
  let el0: number;
  let start: [number, number, number];
  let d0: number;
  if (leaf) {
    // On the sunward side of the first leaf, a little above: into the dish, its core at the focus.
    const off = heroOut
      .clone()
      .multiplyScalar(-0.5)
      .addScaledVector(ahead, 0.75)
      .add(new T.Vector3(0, 0.42, 0))
      .normalize();
    const c = hero.p.clone().addScaledVector(heroAxis, FOCAL * hero.k * 0.5 * 0.55);
    az0 = Math.atan2(off.z, off.x);
    el0 = Math.asin(off.y);
    start = [c.x, c.y, c.z];
    d0 = hero.k * 0.5 * 4.2;
  } else {
    // Behind the first film, a little to one side: it stands against the Sun, its back glowing
    // with the heat it sheds, and the Sun stays in the frame as the camera pulls back past its
    // copies.
    const off = heroOut
      .clone()
      .multiplyScalar(0.92)
      .addScaledVector(ahead, 0.32)
      .add(new T.Vector3(0, 0.12, 0))
      .normalize();
    az0 = Math.atan2(off.z, off.x);
    el0 = Math.asin(off.y);
    start = [heroPos.x, heroPos.y, heroPos.z];
    d0 = heroSize * 4.2;
  }
  const mid: [number, number, number] = [heroPos.x * 0.55, 0, heroPos.z * 0.55];
  const earthAz = Math.atan2(earthAt.z, earthAt.x);
  const design: Shot[] = [{ at: 0, d: d0, az: az0, el: el0, target: start }];
  // The leaf opens on its mirror, the Sun behind the camera, so the camera first circles it to its
  // far side, where the Sun comes in behind the dish and its core, then pulls back outside the
  // ring as its copies open. Across ordered shells the camera keeps outside them, where their
  // tracks would otherwise crowd the lens.
  if (leaf) {
    const near: [number, number, number] = [heroPos.x * 0.85, 0, heroPos.z * 0.85];
    design.push(
      { at: 0.15, d: hero.k * 0.5 * 7, az: outAz - 0.45, el: 0.25, target: start },
      { at: 0.35, d: R * 0.45, az: outAz - 0.3, el: 0.42, target: near },
    );
  } else if (ordered) {
    const over: [number, number, number] = [heroPos.x * 0.8, 0, heroPos.z * 0.8];
    design.push({ at: 0.3, d: R * 0.55, az: outAz - 0.3, el: 0.45, target: over });
  } else {
    design.push({ at: 0.3, d: R * 0.35, az: outAz - 0.5, el: 0.3, target: mid });
  }
  if (follow) {
    // Out to the Lane's side, where it runs from the Sun through the band to Earth, then round
    // onto its axis beyond Earth, looking back down it at the Sun.
    const lean: [number, number, number] = [earthAt.x * R * 0.45, 0, earthAt.z * R * 0.45];
    design.push(
      { at: 0.65, d: R * 3, az: earthAz + 0.9, el: 0.35, target: lean },
      { at: 1, d: AU * 1.9, az: earthAz + 0.12, el: 0.13, target: [0, 0, 0] },
    );
  } else if (cold) {
    // Out past the bright swarm and soon through the cold shell, so most of the pull-back shows
    // the cold shell from outside, its rim coming into the frame round the swarm.
    design.push(
      { at: 0.52, d: R * 2.2, az: outAz - 0.15, el: 0.5, target: [0, 0, 0] },
      { at: 0.7, d: coldR * 1.7, az: outAz - 0.05, el: 0.48, target: [0, 0, 0] },
      { at: 1, d: coldR * 3.1, az: outAz + 0.1, el: 0.38, target: [0, 0, 0] },
    );
  } else {
    design.push(
      { at: 0.65, d: R * 1.7, az: outAz - 0.12, el: 0.46, target: [0, 0, 0] },
      { at: 1, d: R * 2.8, az: outAz + 0.08, el: 0.4, target: [0, 0, 0] },
    );
  }
  for (const k of design) {
    while (k.az - az0 > Math.PI) k.az -= Math.PI * 2;
    while (az0 - k.az > Math.PI) k.az += Math.PI * 2;
  }
  // Following the Lane, the camera turns with the group, so Earth, the Lane and the first
  // collectors hold their places in the frame while the swarm streams through.
  let riding = 0;
  const pose = shotPath(T, design, (pos, tgt) => {
    if (riding !== 0) {
      pos.applyAxisAngle(yAxis, riding);
      tgt.applyAxisAngle(yAxis, riding);
    }
    // Narrow screens back off so the swarm fits across.
    const k = Math.max(1, 1.3 / (camera.aspect || 1.6));
    if (k > 1) pos.sub(tgt).multiplyScalar(k).add(tgt);
  });

  const size = new T.Vector2();
  const fromSun = new T.Vector3();
  let shownAt = Number.NaN;
  return {
    view: pose(0),
    beats,
    pose,
    update(time, _dt, p) {
      const px = pixelScale(ctx, size);
      if (follow) {
        riding = earthW * time;
        frame.rotation.y = riding;
        earthDir.copy(earthAt).applyAxisAngle(yAxis, riding);
        gap.value.copy(earthDir).multiplyScalar(Math.cos(LANE));
        shellU.uGap.value.copy(gap.value);
      }
      const share = built * grow(p, 0.0006);
      shell.built.value = share;
      cA.value.copy(gold).lerp(ember, ramp(share, 0.6, 1) * 0.75);
      shell.update(time, px);
      // The first collectors unfold one by one around the first, each trimming its attitude
      // with light, a slow sway; a leaf's mirror must point closely, so it sways least, and its
      // core lights once its dish is open.
      filmU.uTime.value = time;
      if (shownAt !== p || time > 0) {
        shownAt = p;
        const swing = leaf ? 0.012 : ordered ? 0.07 : 0.04;
        for (let i = 0; i < HERO; i++) {
          const f = film[i] as (typeof film)[number];
          const g = f.born < 0 ? 1 : ramp(p, f.born, f.born + 0.06);
          trim.setFromAxisAngle(tilt, Math.sin(time * 0.25 + f.phase) * swing);
          qt.copy(f.q).multiply(trim);
          if (leaf) {
            const k = f.k * 0.5 * Math.max(g, 1e-4);
            mat4.compose(f.p, qt, sc.set(k, k, k));
            for (const m of leafParts) m.setMatrixAt(i, mat4);
            lit.setScalar(ramp(g, 0.7, 1));
            cores?.setColorAt(i, lit);
            cones?.setColorAt(i, lit);
          } else {
            const k = f.k * Math.max(g, 1e-4);
            films.setMatrixAt(i, mat4.compose(f.p, qt, sc.set(k, f.k * 0.004 * g + 1e-6, k)));
          }
        }
        films.instanceMatrix.needsUpdate = true;
        for (const m of leafParts) {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
      }
      camera.getWorldPosition(filmU.uCam.value);
      if (leaf) {
        sparks.built.value = p;
        sparks.update(time, px);
      }
      // As the swarm closes the Sun dims, except seen down the Lane, and the shell glows with
      // the heat it sheds.
      const closing = ramp(share, 0.45, 1);
      fromSun.copy(camera.position).normalize();
      const inLane = lane
        ? ramp(fromSun.dot(earthDir), Math.cos(LANE) - 0.02, Math.cos(LANE) + 0.01)
        : 0;
      sun.dim.value = 0.93 * closing ** 1.4 * (1 - inLane);
      sun.update(time, camera);
      shellU.uOn.value = closing ** 1.6;
      camera.getWorldPosition(shellU.uCam.value);
      // The cold shell grows as the swarm closes, from the heat the swarm sends it.
      if (cold) {
        const warmed = built * ramp(p, 0.2, 0.95) ** 1.1;
        cold.built.value = warmed;
        cold.update(time, px);
        coldU.uOn.value = warmed ** 0.8;
        // The latitude its points are born to (see their born order); the camera crosses the shell
        // above it, through orbits not yet filled.
        const edge = Math.min(1, Math.max(0, (warmed - 0.15) / 0.7)) ** (1 / 0.7);
        coldU.uBand.value = Math.sin((Math.PI / 2) * edge);
      }
      for (const d of planets) d.update(time, px);
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i] as (typeof rings)[number];
        ring.opacity.value = 0.18 * (i < 4 ? ramp(p, 0.15, 0.5) : ramp(p, 0.6, 0.9));
      }
      // Mercury's streams reach out to the shell as the mining starts, and ease off as it closes.
      mercury.update(camera);
      const mining = ramp(p, 0.05, 0.3) * (1 - 0.6 * ramp(share, 0.9, 1));
      forgeMat.opacity = ramp(p, 0, 0.2);
      for (const f of feeds) {
        f.on.value = mining;
        f.len.value = 1.05 * ramp(p, 0.05, 0.32);
        f.update(time, px);
      }
    },
    dispose() {
      sky.dispose();
      sun.dispose();
      for (const ring of rings) ring.dispose();
      for (const d of planets) d.dispose();
      shell.dispose();
      cold?.dispose();
      sparks.dispose();
      mercury.dispose();
      for (const f of feeds) f.dispose();
      bag.dispose();
    },
  };
};

export default swarm;
