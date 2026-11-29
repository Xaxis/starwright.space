/**
 * The whole climb in one shot, in powers of ten. The story opens close over today's Earth at
 * night, its cities lit and dawn breaking at the limb; swings into the morning as panels fill the
 * deserts, new towns light up and a grid ties the continents together; pulls back as Earth's
 * orbits fill with industry and the Moon's driver throws its rock to the factories at L5; then out
 * past the Moon to the inner solar system, where the first collectors ring the Sun, Mercury is
 * mined to build more, and the swarm widens into a band and closes into a shell that glows with
 * the heat it sheds, a lane of daylight kept open toward Earth.
 *
 * With `thread`, a gold thread of capital climbs the rungs with the story: from a city at night
 * across to the deserts' panels, up to the geostationary ring, out to the factories at L5, to the
 * swarm's first ring, to Mercury's mines and up onto the shell, each length drawn out as its rung
 * is reached.
 *
 * Distances are in Earth radii and true to scale: the Moon at 60, the Sun 109 across at 23,481.
 * Mercury, the planets' markers and the swarm's collectors are drawn far larger than life.
 * Progress runs 0 to 1 across the ladder's rungs, one rung per beat, evenly spaced.
 */
import type * as THREE from "three";
import { glowTexture, lin, makeEarth, makeRock, makeSky, makeSun } from "../lib/bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../lib/glsl.ts";
import { makeRing, rng } from "../lib/particles.ts";
import { pixelScale } from "../lib/space/kit.ts";
import { makeDots, makeFlow, makeOrbiting, type PointSet } from "../lib/space/points.ts";
import { makeRibbons } from "../lib/space/ribbons.ts";
import { clamp01, mix, ramp, viewDistance } from "../lib/systems/kit.ts";
import type { Beat, Kind, View } from "../types.ts";

export interface LadderData {
  beats: Beat[];
  /** The swarm's radius around the Sun, AU. */
  swarmAu: number;
}

const AU = 23481;
const SUN_R = 109.2;
const MOON_D = 60.3;
const MOON_R = 0.273;
const GEO = 6.62;
const TILT = (23.44 * Math.PI) / 180;
/** Where the Moon sits on its orbit, radians about y from +x: behind Earth from the Type I shot. */
const MOON_ANGLE = 0.04;
/** Mercury's place on its orbit, radians about y from +x: in front of the Sun from the late shots. */
const MERCURY_ANGLE = 0.9;
/** Earth's turn as the story opens, so dawn is breaking over Arabia and night lies on Africa. */
const SPIN0 = 1.0;
/** The globe turns slowly (radians a second), so the deserts the story names stay in view through
 * its first beats whether it plays or not. The geostationary ring turns with it. */
const SPIN_RATE = 0.015;
/** The swarm's collectors at its radius, radians a second: the same pace as the swarm kind's. */
const SWARM_SPEED = 0.006;
/** Half the angle of the cap the swarm keeps clear toward Earth (the Daylight Lane). */
const LANE = (25 * Math.PI) / 180;

/** The grid's hubs and links: the same network the globe kind draws. */
const HUBS: [number, number][] = [
  [8, 23], // Sahara
  [46, 23], // Arabia
  [130, -25], // Australia
  [-70, -23], // Atacama
  [-112, 34], // US southwest
  [100, 41], // Gobi
  [2, 48], // Europe
  [77, 28], // India
  [116, 39], // China
  [-74, 40], // US east
  [139, 35], // Japan
  [-46, -23], // Brazil
  [28, -26], // southern Africa
  [37, 55], // Russia
  [3, 7], // West Africa
];
const LINKS: [number, number][] = [
  [0, 6],
  [0, 1],
  [1, 7],
  [7, 8],
  [5, 8],
  [8, 10],
  [6, 9],
  [4, 9],
  [3, 11],
  [0, 12],
  [6, 13],
  [5, 13],
  [2, 10],
  [9, 11],
  [12, 1],
  [0, 14],
  [14, 11],
  [4, 10],
  [3, 4],
  [2, 7],
];
/** Land mostly dark today (longitude and latitude ranges), where new towns light up. */
const NEW_LIGHTS: [number, number, number, number][] = [
  [-12, 10, 6, 15],
  [12, 40, -10, 12],
  [15, 34, -28, -12],
  [30, 45, 4, 14],
  [90, 105, 15, 25],
];
/** Spaceports near the equator, where launches climb toward the geostationary ring. */
const PORTS: [number, number][] = [
  [-52.8, 5.2],
  [40.2, -3],
  [80.2, 13.7],
  [110.9, 19.6],
  [-80.6, 28.5],
];

/**
 * One camera per beat: distance (Earth radii), how far the target has moved from Earth toward the
 * Sun, azimuth and elevation (radians; the Sun lies along -x), and how far the subject sits right
 * of centre as a share of the distance, leaving room for the hero's title.
 */
type Shot = [number, number, number, number, number];
const SHOTS: Shot[] = [
  [4.6, 0, -1.1, 0.3, 0.22], // today: Earth at night, its cities lit, dawn at the right limb
  [3.4, 0, -2.0, 0.42, 0.22], // abundance: morning over Arabia, panels in the deserts, the grid
  [22, 0, -2.1, 0.5, 0.22], // the heat ceiling: launches climb, low orbit and the ring fill
  [80, 0, -2.25, 0.4, 0.25], // Type I: Earth's industry, the Moon's driver arcing to L5
  [2.3 * AU, 0.6, -1.7, 0.7, 0.1], // a planet's sunlight: Earth a dot, the first ring round the Sun
  [1.8 * AU, 1, -1.2, 0.52, 0.15], // the inner system at work: Mercury mined, the band widening
  [2.2 * AU, 1, -0.95, 0.44, 0.2], // Type II: the shell nearly closed, the Sun dimmed
  [2.6 * AU, 1, -0.75, 0.34, 0.22], // the whole Sun: the closed shell glowing, a lane toward Earth
];

/** The swarm's visible fill at each beat: the first ring, a band, nearly closed, closed. */
const FILL = [0, 0, 0, 0, 0.07, 0.25, 0.8, 1];

/**
 * A smooth curve through values at 0, 1, 2 and so on. Between two values it never overshoots
 * (Steffen's tangents), and its slope is continuous, so the camera glides through a beat rather
 * than stopping at it; the engine's playback eases in and out of the beats.
 */
function through(ys: number[]): (f: number) => number {
  const n = ys.length;
  const m = ys.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = (ys[i] as number) - (ys[i - 1] as number);
    const b = (ys[i + 1] as number) - (ys[i] as number);
    return (
      (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.25 * Math.abs(a + b))
    );
  });
  return (f) => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
    const t = clamp01(f - i);
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * (ys[i] as number) +
      (t3 - 2 * t2 + t) * (m[i] as number) +
      (3 * t2 - 2 * t3) * (ys[i + 1] as number) +
      (t3 - t2) * (m[i + 1] as number)
    );
  };
}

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
/** The closed swarm's heat, seen as an infrared glow at its limb, clear in the Daylight Lane. */
const SHELL_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uOn;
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
  vec3 c = vec3(1.0, 0.3, 0.1) * (0.07 + 0.9 * limb);
  float k = uOn * (1.0 - open);
  gl_FragColor = vec4(c * k, k * (0.1 + 0.6 * limb));
  ${FRAG_TAIL}
}`;

const ladder: Kind = (ctx) => {
  const T = ctx.three;
  const data = (ctx.data ?? { beats: [], swarmAu: 0.6 }) as LadderData;
  const { scene, camera } = ctx;
  const accent = ctx.colour;
  const n = Math.max(2, data.beats.length);
  /** Progress of beat i, on the ladder's own eight rungs whatever the page passed. */
  const at = (i: number) => i / 7;
  const R = Math.min(2, Math.max(0.1, Number(data.swarmAu) || 0.6)) * AU;
  // A page with fewer beats than rungs (a capability's three) rests each beat on a rung, where a
  // shot is composed, never partway through a pull back: the first on today, the last on the
  // closed swarm, one between on the rung the record names (its `at`), others spread evenly.
  const named = Number(ctx.params.at);
  const rungOf = (i: number) => {
    if (n >= 8) return (i * 7) / (n - 1);
    if (n === 3 && i === 1 && named >= 1 && named <= 6) return Math.round(named);
    return Math.round((i * 7) / (n - 1));
  };
  /** The Lane is kept only while the swarm lies inside Earth's orbit. */
  const lane = R < 0.95 * AU;

  // The Sun sits at -AU on x, so Earth's day side faces -x; Earth is the origin, for precision
  // where the camera is close.
  const sunPos = new T.Vector3(-AU, 0, 0);
  const toEarth = new T.Vector3(1, 0, 0);
  const sky = makeSky(ctx, 4e6);
  scene.add(sky.mesh);
  const sun = makeSun(ctx, SUN_R);
  sun.group.position.copy(sunPos);
  scene.add(sun.group);
  const earth = makeEarth(ctx, { sun: sunPos });
  scene.add(earth.group);
  const glow = glowTexture(ctx);
  const sprite = (colour: string, k: number, scale: number) => {
    const mat = new T.SpriteMaterial({
      map: glow,
      color: lin(ctx, colour, k),
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0,
    });
    const s = new T.Sprite(mat);
    s.scale.setScalar(scale);
    return s;
  };
  const sprites: THREE.Sprite[] = [];

  // --- Abundance on Earth: panels in the deserts, the grid, new towns lit -----------------------
  const ll = (lon: number, lat: number, r = 1) => {
    const a = (lon * Math.PI) / 180;
    const b = (lat * Math.PI) / 180;
    return new T.Vector3(
      Math.cos(b) * Math.cos(a) * r,
      Math.sin(b) * r,
      -Math.cos(b) * Math.sin(a) * r,
    );
  };
  // Lines nearest the morning shot's deserts first, so the grid grows out from where it is seen.
  const here = ll(38, 26);
  const links = LINKS.map(([a, b]) => {
    const A = ll(...(HUBS[a] as [number, number]));
    const B = ll(...(HUBS[b] as [number, number]));
    return { A, B, near: A.clone().add(B).normalize().angleTo(here) };
  }).sort((x, y) => x.near - y.near);
  const grid = makeRibbons(
    ctx,
    links.map(({ A, B }, i) => {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 40; s++) {
        const t = s / 40;
        const p = A.clone().lerp(B, t).normalize();
        pts.push(p.multiplyScalar(1.004 + 0.05 * Math.sin(Math.PI * t) * A.distanceTo(B)));
      }
      return { points: pts, born: (i / links.length) * 0.95, seed: i * 0.31 };
    }),
    { colour: "#ffb45e", pulse: accent, width: 1.3, pulses: 3, speed: 0.35, base: 0.55 },
  );
  grid.built.value = 0;
  earth.spin.add(grid.mesh);
  const tr = rng(29);
  const townPos: number[] = [];
  const townBorn: number[] = [];
  const nTowns = Math.round(260 * ctx.detail);
  for (let t = 0; t < nTowns; t++) {
    const box = NEW_LIGHTS[t % NEW_LIGHTS.length] as [number, number, number, number];
    const cLon = mix(box[0], box[1], tr());
    const cLat = mix(box[2], box[3], tr());
    const born = tr() * 0.97;
    const k = 3 + Math.floor(tr() ** 2 * 14);
    for (let i = 0; i < k; i++) {
      const p = ll(cLon + (tr() - 0.5) * 0.9, cLat + (tr() - 0.5) * 0.9, 1.002);
      townPos.push(p.x, p.y, p.z);
      townBorn.push(Math.min(0.99, born + tr() * 0.02));
    }
  }
  const towns = makeDots(ctx, {
    positions: townPos,
    born: townBorn,
    colour: "#ffc27a",
    colourB: "#ffe2b0",
    size: 0.0035,
    minPx: 1.2,
    maxPx: 3,
    gain: 1.6,
    twinkle: 0.35,
    night: earth.uniforms.uSun.value,
  });
  towns.built.value = 0;
  earth.spin.add(towns.points);

  // --- The heat ceiling and Type I: Earth's orbits fill ------------------------------------------
  // Every orbit keeps Kepler's pace from one reference: the geostationary ring turns with the
  // ground, low orbit laps it fifteen times as fast. Speeds are negative because the points'
  // shader turns positive ones clockwise seen from the north, against the planets.
  const orbiting = (o: Parameters<typeof makeOrbiting>[1]) => {
    const set = makeOrbiting(ctx, o);
    set.built.value = 0;
    return set;
  };
  const low = orbiting({
    count: 7000,
    rMin: 1.05,
    rMax: 1.3,
    tilt: 1.45,
    colour: "#cfe3ff",
    colourB: "#ffffff",
    size: 0.004,
    minPx: 1.2,
    maxPx: 3,
    speed: -SPIN_RATE,
    ref: GEO,
    seed: 3,
    bias: 1.6,
    gain: 1.1,
    glint: 1.2,
  });
  const ring = orbiting({
    count: 6000,
    rMin: GEO - 0.06,
    rMax: GEO + 0.06,
    tilt: 0.012,
    colour: "#ffe2a8",
    colourB: "#fff6dc",
    size: 0.03,
    minPx: 1.2,
    maxPx: 4,
    speed: -SPIN_RATE,
    ref: GEO,
    seed: 5,
    gain: 1.3,
    glint: 2,
  });
  const radiators = orbiting({
    count: 2500,
    rMin: 1.6,
    rMax: 9,
    tilt: 0.35,
    colour: "#ff6a3d",
    colourB: "#ffb070",
    size: 0.05,
    minPx: 1.2,
    maxPx: 4,
    speed: -SPIN_RATE,
    ref: GEO,
    seed: 7,
    gain: 1.1,
    glint: 0.3,
  });
  const industry = new T.Group();
  industry.rotation.z = TILT;
  industry.add(low.points, ring.points, radiators.points);
  scene.add(industry);
  // Launches from the spaceports, climbing east to the ring above them; they turn with the ground.
  const launches = PORTS.map(([lon, lat], i) => {
    const f = makeFlow(ctx, {
      count: 260,
      colour: "#fff0d0",
      colourB: accent,
      size: 0.02,
      minPx: 1.2,
      maxPx: 3,
      rate: 0.1 + i * 0.013,
      width: 0.18,
      fan: 1,
      packets: 5,
      accel: 1.7,
      seed: 41 + i,
      gain: 1.4,
    });
    f.from.copy(ll(lon, lat, 1.003));
    f.to.copy(ll(lon + 24, 0, GEO));
    f.bend.copy(ll(lon + 6, lat * 0.5, 1)).multiplyScalar(1.6);
    earth.spin.add(f.points);
    return f;
  });

  // The Moon, and the mass driver throwing its regolith up to the factories at L5.
  const moon = makeRock(ctx, "moon.jpg", MOON_R, sunPos);
  const moonAt = new T.Vector3(Math.cos(MOON_ANGLE) * MOON_D, 0, -Math.sin(MOON_ANGLE) * MOON_D);
  moon.mesh.position.copy(moonAt);
  // Locked to Earth: the near side faces home.
  moon.mesh.rotation.y = MOON_ANGLE + Math.PI;
  scene.add(moon.mesh);
  // L5 trails the Moon by sixty degrees on its orbit.
  const l5a = MOON_ANGLE - Math.PI / 3;
  const l5At = new T.Vector3(Math.cos(l5a) * MOON_D, 0, -Math.sin(l5a) * MOON_D);
  const driver = makeFlow(ctx, {
    count: 2200,
    colour: "#fff2d0",
    colourB: accent,
    size: 0.12,
    minPx: 1.2,
    maxPx: 3.5,
    rate: 0.04,
    width: 1.0,
    fan: 0.4,
    packets: 24,
    seed: 11,
    gain: 1.3,
  });
  driver.from
    .copy(l5At)
    .sub(moonAt)
    .setLength(MOON_R * 1.1)
    .add(moonAt);
  driver.to.copy(l5At);
  // The arc bows outward along the Moon's orbit, and a little up.
  driver.bend
    .copy(moonAt)
    .add(l5At)
    .setLength(MOON_D * (1 - Math.cos(Math.PI / 6)) + 2)
    .add(new T.Vector3(0, 2.5, 0));
  driver.on.value = 0;
  scene.add(driver.points);
  const l5 = orbiting({
    count: 2500,
    rMin: 0.4,
    rMax: 4,
    tilt: Math.PI / 2,
    colour: "#ffd9a0",
    colourB: "#fff1d6",
    size: 0.18,
    minPx: 1.2,
    maxPx: 4,
    speed: 0.06,
    ref: 1,
    seed: 13,
    bias: 2,
    gain: 1.2,
  });
  l5.points.position.copy(l5At);
  scene.add(l5.points);
  const l5Glow = sprite(accent, 1.2, 9);
  l5Glow.position.copy(l5At);
  const mineGlow = sprite(accent, 1.6, 1.4);
  mineGlow.position.copy(driver.from);
  sprites.push(l5Glow, mineGlow);

  // --- The inner solar system --------------------------------------------------------------------
  const orbits = new T.Group();
  orbits.position.copy(sunPos);
  const rings = [0.387, 0.723, 1, 1.524].map((a) => makeRing(ctx, a * AU, "#8fa3c8", 0));
  for (const r of rings) orbits.add(r.line);
  scene.add(orbits);
  const onOrbit = (a: number, angle: number) =>
    new T.Vector3(Math.cos(angle) * a * AU, 0, -Math.sin(angle) * a * AU).add(sunPos);
  const mercuryAt = onOrbit(0.387, MERCURY_ANGLE);
  // The planets as markers once their discs are too small to see: sized so a far one still
  // fills a few pixels.
  const marker = (pos: THREE.Vector3, colour: string) => {
    const d = makeDots(ctx, {
      positions: [pos.x, pos.y, pos.z],
      colour,
      size: 0.006 * AU,
      minPx: 2.5,
      maxPx: 5,
      gain: 0,
      twinkle: 0,
    });
    scene.add(d.points);
    return d;
  };
  const markers = {
    earth: marker(new T.Vector3(), "#8fbfff"),
    mercury: marker(mercuryAt, "#d8c8b4"),
    venus: marker(onOrbit(0.723, 3.9), "#ffeac2"),
    mars: marker(onOrbit(1.524, 2.6), "#ff9b6b"),
  };
  const mercury = makeRock(ctx, "mercury.jpg", 0.383 * 30, sunPos);
  mercury.mesh.position.copy(mercuryAt);
  scene.add(mercury.mesh);
  const forge = sprite(accent, 1.6, 0.03 * AU);
  forge.position.copy(mercuryAt);
  // The light filling the inner system (sunlight on its dust), which the closing swarm catches.
  const zodiacal = sprite("#ffcf96", 0.35, 0.9 * AU);
  zodiacal.position.copy(sunPos);
  sprites.push(forge, zodiacal);
  for (const s of sprites) scene.add(s);

  // Mercury's metal, streaming out to the swarm's orbit.
  const up = new T.Vector3(0, 1, 0);
  const feeds = [0.55, 1.2, -0.6].map((da, i) => {
    const f = makeFlow(ctx, {
      count: 1400,
      colour: "#ffcf8a",
      colourB: accent,
      size: 0.0025 * AU,
      minPx: 1.2,
      maxPx: 4,
      rate: 0.03 + i * 0.008,
      width: R * 0.03,
      fan: 0.6,
      seed: 31 + i,
      gain: 1.3,
    });
    const a = MERCURY_ANGLE + da;
    f.from.copy(mercuryAt);
    f.to.set(Math.cos(a) * R, (i - 1) * R * 0.12, -Math.sin(a) * R).add(sunPos);
    f.bend
      .copy(f.to)
      .sub(mercuryAt)
      .cross(up)
      .setLength(R * 0.25);
    f.on.value = 0;
    scene.add(f.points);
    return f;
  });

  // The swarm: a ring on the Sun's equator first, widening into a band, then the shell.
  const swarm = makeOrbiting(ctx, {
    count: 90000,
    rMin: R * 0.95,
    rMax: R * 1.05,
    tilt: Math.PI / 2,
    colour: "#ffe2a0",
    colourB: "#fff7e0",
    size: 0.0022 * AU,
    minPx: 1.2,
    maxPx: 5,
    speed: -SWARM_SPEED,
    ref: R,
    seed: 19,
    gain: 0.95,
    glint: 2,
    born: ({ inc, u }) => (Math.abs(inc) / (Math.PI / 2)) ** 0.7 * 0.75 + u * 0.25,
  });
  swarm.built.value = 0;
  swarm.points.position.copy(sunPos);
  scene.add(swarm.points);
  const gap = swarm.uniforms.uGap as { value: THREE.Vector3 };
  if (lane) gap.value.copy(toEarth).multiplyScalar(Math.cos(LANE));
  const gold = new T.Color("#ffe2a0");
  const ember = new T.Color("#ff6a2a");
  const cA = swarm.uniforms.cA as { value: THREE.Color };
  const shellGeo = new T.SphereGeometry(R * 1.04, 96, 48);
  const shellU = {
    uOn: { value: 0 },
    uCam: { value: new T.Vector3() },
    uGap: { value: gap.value.clone() },
  };
  const shellMat = new T.ShaderMaterial({
    vertexShader: SHELL_VERT,
    fragmentShader: SHELL_FRAG,
    uniforms: shellU,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
  const shell = new T.Mesh(shellGeo, shellMat);
  shell.position.copy(sunPos);
  scene.add(shell);

  // --- The thread of capital ---------------------------------------------------------------------
  // One length per rung, each drawn out from its start as the story reaches the rung, pulses
  // running up it. The lengths on Earth turn with it; the one up from the geostationary ring
  // follows its turning end.
  const thread = ctx.params.thread === true;
  const bow = (a: THREE.Vector3, b: THREE.Vector3, lift: THREE.Vector3, n = 32) => {
    const mid = a.clone().add(b).multiplyScalar(0.5).add(lift);
    return Array.from({ length: n + 1 }, (_, j) => {
      const t = j / n;
      return a
        .clone()
        .multiplyScalar((1 - t) * (1 - t))
        .addScaledVector(mid, 2 * (1 - t) * t)
        .addScaledVector(b, t * t);
    });
  };
  const city = ll(2, 48, 1.012);
  const desert = ll(46, 23, 1.012);
  const overhead = ll(46, 0, GEO);
  const across = Array.from({ length: 41 }, (_, j) =>
    city
      .clone()
      .lerp(desert, j / 40)
      .setLength(1.012 + 0.04 * Math.sin((Math.PI * j) / 40)),
  );
  const ringAt = (th: number, lat: number) =>
    new T.Vector3(
      Math.cos(lat) * Math.cos(th) * R,
      Math.sin(lat) * R,
      -Math.cos(lat) * Math.sin(th) * R,
    ).add(sunPos);
  const firstRing = ringAt(0.5, 0);
  const shellTop = ringAt(1.6, 0.9);
  const upGeo = bow(overhead, l5At, new T.Vector3(0, 8, 0));
  const lengthsOf: THREE.Vector3[][] = [
    across,
    bow(desert, overhead, desert.clone().setLength(1.6)),
    upGeo,
    bow(l5At, firstRing, new T.Vector3(0, 0.06 * AU, 0)),
    bow(firstRing, mercuryAt, new T.Vector3(0, 0.05 * AU, 0)),
    bow(mercuryAt, shellTop, new T.Vector3(0.1 * AU, 0, 0)),
  ];
  const threads = (thread ? lengthsOf : []).map((pts, i) => {
    const r = makeRibbons(ctx, [{ points: pts, seed: i * 0.37 }], {
      colour: "#ffe08a",
      pulse: "#ffffff",
      width: 1.5,
      pulses: 2,
      speed: 0.3,
      base: 0.7,
    });
    r.reveal.value = 0;
    r.on.value = 0;
    r.mesh.visible = false;
    if (i < 2) earth.spin.add(r.mesh);
    else scene.add(r.mesh);
    return r;
  });
  const geoWorld = new T.Vector3();
  const upGeoNow = upGeo.map((v) => v.clone());

  // --- The camera's path: one shot per beat, a smooth curve through them -------------------------
  // A wider swarm needs the late shots further out.
  const wide = Math.min(3, Math.max(0.6, R / (0.6 * AU)));
  const shots = SHOTS.map(
    ([d, tw, a, e, pn], i): Shot => [
      i >= 5 ? d * wide : i === 4 ? d * Math.max(1, wide) : d,
      tw,
      a,
      e,
      pn,
    ],
  );
  const logD = through(shots.map((s) => Math.log(s[0])));
  const az = through(shots.map((s) => s[2]));
  const el = through(shots.map((s) => s[3]));
  const pan = through(shots.map((s) => s[4]));
  const fill = through(FILL);
  const yAxis = new T.Vector3(0, 1, 0);
  const look = new T.Vector3();
  const right = new T.Vector3();
  const target = new T.Vector3();
  const pos = new T.Vector3();
  const pose = (p: number): View => {
    const f = clamp01(p) * 7;
    const i = Math.min(6, Math.floor(f));
    const A = shots[i] as Shot;
    const B = shots[i + 1] as Shot;
    const d = Math.exp(logD(f));
    // The target moves toward the Sun in step with the distance, not the beat: early in the pull
    // back Earth stays in frame, and the Sun comes in once the camera is far enough to hold both.
    const u = Math.abs(B[0] - A[0]) > 1e-6 ? clamp01((d - A[0]) / (B[0] - A[0])) : f - i;
    target.set(0, 0, 0).lerp(sunPos, mix(A[1], B[1], u));
    // Narrow screens back off so the subject fits across, and keep it centred: there is no title
    // beside it there.
    const aspect = camera.aspect || 1.6;
    const dd = d * Math.max(1, 1.3 / aspect);
    const pn = pan(f) * clamp01((aspect - 0.9) / 0.7);
    const a = az(f);
    const e = el(f);
    look.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
    right.crossVectors(yAxis, look).normalize();
    target.addScaledVector(right, -dd * pn);
    pos.copy(target).addScaledVector(look, dd);
    return {
      position: [pos.x, pos.y, pos.z],
      target: [target.x, target.y, target.z],
      near: Math.max(1.4, dd * 0.2),
      far: Math.max(6, dd * 6),
    };
  };

  const size = new T.Vector2();
  const fromSun = new T.Vector3();
  const pointSets: PointSet[] = [
    towns,
    low,
    ring,
    radiators,
    driver,
    l5,
    swarm,
    ...launches,
    ...feeds,
    ...Object.values(markers),
  ];
  return {
    view: pose(0),
    beats: data.beats.map((b, i) => ({ ...b, at: rungOf(i) / 7 })),
    pose,
    update(time, _dt, p) {
      const px = pixelScale(ctx, size);
      // How far out the camera is, as a power of ten: what is drawn as a disc and what as a dot.
      const lv = Math.log10(viewDistance(camera));
      earth.update((SPIN0 + SPIN_RATE * time) / 0.05, camera);
      sun.update(time, camera);
      moon.update(camera);
      mercury.update(camera);

      // Abundance: panels spread over the deserts, the grid's lines come on one by one from the
      // deserts in view, and towns light up where the night is dark today.
      earth.uniforms.uSolar.value = ramp(p, at(0) + 0.02, at(1));
      grid.built.value = ramp(p, at(0) + 0.03, at(1) + 0.01);
      grid.update(time);
      towns.built.value = ramp(p, at(0) + 0.02, at(1) + 0.02);

      // The heat ceiling and Type I: launches climb, the orbits fill, the Moon's driver runs.
      low.built.value = ramp(p, at(1) + 0.01, at(3));
      ring.built.value = ramp(p, at(1) + 0.04, at(3) + 0.02);
      radiators.built.value = ramp(p, at(2) - 0.03, at(3) + 0.05);
      const launching = ramp(p, at(1) + 0.03, at(2)) * (1 - 0.5 * ramp(p, at(3), at(4)));
      for (const f of launches) f.on.value = launching;
      driver.on.value = ramp(p, at(2) + 0.03, at(3) - 0.02);
      driver.len.value = 1.05 * ramp(p, at(2) + 0.03, at(3) - 0.01);
      l5.built.value = ramp(p, at(2) + 0.05, at(3) + 0.03);
      l5Glow.material.opacity = 0.5 * ramp(p, at(2) + 0.06, at(3) + 0.03);
      mineGlow.material.opacity = 0.8 * driver.on.value;

      // The inner system: orbits and markers take over as the bodies shrink out of sight.
      const far = ramp(lv, 3.0, 3.9);
      for (const r of rings) r.opacity.value = 0.2 * far;
      markers.earth.gain.value = 1.6 * ramp(lv, 2.4, 3.1);
      markers.mercury.gain.value = 1.3 * far;
      markers.venus.gain.value = 1.3 * far;
      markers.mars.gain.value = 1.3 * far;
      // The swarm grows across the last rungs, ring, band, shell; Mercury is mined to build it.
      const share = Math.max(0, fill(clamp01(p) * 7));
      swarm.built.value = share;
      cA.value.copy(gold).lerp(ember, ramp(share, 0.6, 1) * 0.75);
      const mining = ramp(p, at(4) + 0.03, at(5)) * (1 - 0.6 * ramp(p, at(6), at(7)));
      for (const f of feeds) {
        f.on.value = mining;
        f.len.value = 1.05 * ramp(p, at(4) + 0.03, at(5) - 0.02);
      }
      forge.material.opacity = 0.7 * ramp(p, at(4) + 0.02, at(5)) * far;
      // As it closes the Sun dims, except seen down the Lane, and the shell glows with its heat.
      const closing = ramp(share, 0.45, 1);
      fromSun.copy(camera.position).sub(sunPos).normalize();
      const inLane = lane
        ? ramp(fromSun.dot(toEarth), Math.cos(LANE) - 0.02, Math.cos(LANE) + 0.01)
        : 0;
      sun.dim.value = 0.93 * closing ** 1.4 * (1 - inLane);
      shellU.uOn.value = closing ** 1.6;
      camera.getWorldPosition(shellU.uCam.value);
      zodiacal.material.opacity = 0.3 * ramp(lv, 3.3, 4.2) * (1 - 0.9 * closing);
      if (thread) {
        // The length up from the ring starts where the ring's point over the desert is now.
        earth.spin.updateWorldMatrix(true, false);
        geoWorld.copy(overhead).applyMatrix4(earth.spin.matrixWorld);
        const a = upGeo[0] as THREE.Vector3;
        const shift = geoWorld.sub(a);
        const n = upGeo.length - 1;
        for (let j = 0; j <= n; j++)
          (upGeoNow[j] as THREE.Vector3)
            .copy(upGeo[j] as THREE.Vector3)
            .addScaledVector(shift, 1 - j / n);
        threads[2]?.set(0, upGeoNow);
        threads.forEach((r, i) => {
          const k = ramp(p, at(i) + 0.015, at(i + 1));
          r.reveal.value = k * 1.02;
          r.on.value = ramp(k, 0, 0.08);
          r.mesh.visible = k > 0;
          r.update(time);
        });
      }
      for (const s of pointSets) s.update(time, px);
    },
    dispose() {
      sky.dispose();
      sun.dispose();
      earth.dispose();
      grid.dispose();
      for (const s of pointSets) s.dispose();
      moon.dispose();
      mercury.dispose();
      for (const r of rings) r.dispose();
      for (const r of threads) r.dispose();
      for (const s of sprites) s.material.dispose();
      shellGeo.dispose();
      shellMat.dispose();
    },
  };
};

export default ladder;
