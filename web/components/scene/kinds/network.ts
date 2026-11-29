/**
 * A network: people, places, institutions or worlds as points of light, linking up. The story
 * opens on a few nodes joining one another, then clusters light up and reach for each other until
 * a dense web carries pulses everywhere. It is laid on Earth's night side (globe), on a dark map
 * of a continent (flat), or across the inner solar system, worlds as clusters with links routed
 * around the Sun (system).
 *
 * Params: nodes (up to 5,000), clusters (up to 40), links (0 to 1: how densely nodes and clusters
 * connect beyond the minimum that joins them), pulses (0 to 1: how much traffic runs), shape, and
 * two that give a record its own subject:
 *
 * - motif, what the network carries and how it lights. data (the default): packets both ways.
 *   money: gold paid out from each hub, crossing in step, every node pulsing as it lands. freight:
 *   convoys of loads on the trunks (on the system shape, streams spiralling in from the belt).
 *   care: carers and the people they care for as two kinds of node, help going out and word
 *   coming back. alert: the web built and quiet, then one place flares red, the alert spreads and
 *   an answer follows it out. upgrade: an old web whose nodes and links change colour as a wave
 *   passes, each node gaining a sleeve. unlock: locked hubs there from the start, opening one by
 *   one, their links spreading after. ticks: beacons flashing in step and a ship fixing its place
 *   from the four nearest. results: nodes waiting grey, then passing or failing. sensing: stations
 *   blinking on their own, measurements flowing in. clocks: a ring round each node running down,
 *   all at once, each finished review flying to the centre. On the globe, beam: one beam from
 *   orbit lighting every receiver under it at once, the rest of the world after; relay: tanker
 *   bases on ocean islands and airliners on the routes between them, each met by a tanker that
 *   flies alongside it for a stretch.
 * - layout, how the nodes stand. web (the default): clusters. On the flat shape: hub (one centre,
 *   the rest round it), rings (two circles of seats, the second for people not yet born), tree (a
 *   branching graph from one root, level by level) and grid (a board of nodes); rings, tree and
 *   grid stand on a bare board, not a map. On the system shape: orbits (every node an object on
 *   its own orbit round the Sun, found largest first) and swarm (a ring of collectors near the
 *   Sun, a command sweeping round it). On the globe: orbits adds satellites over the ground web.
 *
 * Over fifty records use this kind, so each draws its own layout from a seed made of its params and
 * its story: the city the globe's web starts from, the outline of the flat map's continent, where
 * the worlds stand on their orbits, and the way the camera swings as it pulls back. The motifs and
 * layouts draw their own randomness apart from the web's, so a record that sets neither draws
 * exactly what it drew before they existed.
 */
import type * as THREE from "three";
import { makeEarth, makeRock, makeSky, makeSun } from "../lib/bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../lib/glsl.ts";
import { makeOrbiters, makeRing, rng } from "../lib/particles.ts";
import { choice } from "../lib/space/kit.ts";
import {
  type Glows,
  type LinkSpec,
  type Links,
  makeFlow,
  makeGlows,
  makeLinks,
} from "../lib/systems/glow.ts";
import { makeClock } from "../lib/systems/grow.ts";
import { logMix, mix, orbitView, ramp, storyBeats, type V3 } from "../lib/systems/kit.ts";
import type { Kind, KindContext, View } from "../types.ts";

type Shape = "globe" | "flat" | "system";
const MOTIFS = [
  "data",
  "money",
  "freight",
  "care",
  "alert",
  "upgrade",
  "unlock",
  "ticks",
  "results",
  "sensing",
  "clocks",
  "beam",
  "relay",
] as const;
const LAYOUTS = ["web", "hub", "rings", "tree", "grid", "orbits", "swarm"] as const;
type Layout = (typeof LAYOUTS)[number];
/** The layouts each shape draws; any other falls back to web. */
const FITS: Record<Shape, readonly Layout[]> = {
  globe: ["web", "orbits"],
  flat: ["web", "hub", "rings", "tree", "grid"],
  system: ["web", "orbits", "swarm"],
};

/** Cities the globe's clusters gather around, as longitude and latitude. */
const CITIES: [number, number][] = [
  [36.8, -1.3],
  [3.4, 6.5],
  [31.2, 30.0],
  [38.7, 9.0],
  [28.0, -26.2],
  [15.3, -4.3],
  [-0.2, 5.6],
  [-17.4, 14.7],
  [72.9, 19.1],
  [77.2, 28.6],
  [90.4, 23.8],
  [88.4, 22.6],
  [74.3, 31.5],
  [67.0, 24.9],
  [46.7, 24.7],
  [51.4, 35.7],
  [29.0, 41.0],
  [37.6, 55.8],
  [-0.1, 51.5],
  [2.35, 48.9],
  [13.4, 52.5],
  [-3.7, 40.4],
  [100.5, 13.8],
  [103.8, 1.35],
  [106.8, -6.2],
  [106.7, 10.8],
  [121.0, 14.6],
  [121.5, 31.2],
  [116.4, 39.9],
  [127.0, 37.6],
  [139.7, 35.7],
  [151.2, -33.9],
  [-46.6, -23.5],
  [-58.4, -34.6],
  [-70.7, -33.4],
  [-77.0, -12.0],
  [-74.1, 4.7],
  [-99.1, 19.4],
  [-118.2, 34.0],
  [-87.6, 41.9],
  [-74.0, 40.7],
  [-79.4, 43.7],
];

/**
 * Airfields on islands and coasts along the ocean routes, the relay motif's tanker bases, and some
 * of the great airports those routes join.
 */
const OCEAN_BASES: [number, number][] = [
  [-25.7, 37.7],
  [-22.6, 64.0],
  [-64.7, 32.4],
  [-23.5, 15.0],
  [-14.4, -7.9],
  [-157.9, 21.3],
  [144.8, 13.4],
  [166.6, 19.3],
  [178.4, -17.8],
  [-149.6, -17.5],
  [-149.9, 61.2],
  [57.5, -20.2],
  [55.5, -4.7],
  [73.5, 4.2],
  [96.8, -12.2],
  [-15.4, 28.1],
  [-0.1, 51.5],
  [-74.0, 40.7],
  [-118.2, 34.0],
  [139.7, 35.7],
  [151.2, -33.9],
  [103.8, 1.35],
  [55.3, 25.3],
  [-46.6, -23.5],
  [28.0, -26.2],
];

/**
 * Satellite orbit planes over the globe: inclination and the longitude of the ascending node, in
 * degrees. Constellations at 53 degrees, a sun-synchronous plane just past polar, a polar one.
 */
const PLANES: [number, number][] = [
  [53, 0],
  [53, 60],
  [53, 120],
  [97.6, 30],
  [86.4, 95],
  [70, 150],
];

/** A number from the record: its params and its story's words, so two records never share a seed. */
function recordSeed(ctx: KindContext): number {
  const beats = storyBeats(ctx);
  const text = JSON.stringify(ctx.params) + beats.map((b) => b.title + b.caption).join("|");
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The worlds other than Earth, lit by a Sun at the origin: a little noise so each reads as itself. */
const WORLD_VERT = /* glsl */ `
${VERT_HEAD}
varying vec3 vObj;
varying vec3 vN;
varying vec3 vWorld;
void main() {
  vObj = normalize(position);
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;

const WORLD_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 cA;
uniform vec3 cB;
uniform float uBands;   // 1 for a cloud-banded world (Venus), 0 for rock
uniform float uCaps;    // polar caps (Mars)
uniform vec3 uCam;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vWorld;
${NOISE}
void main() {
  float n = fbm(vObj * 3.2 + 4.0);
  float m = mix(smoothstep(0.38, 0.62, n), 0.5 + 0.5 * sin(vObj.y * 9.0 + n * 5.0), uBands);
  vec3 c = mix(cA, cB, m);
  c = mix(c, vec3(0.85, 0.86, 0.88), uCaps * smoothstep(0.86, 0.92, abs(vObj.y) + (n - 0.5) * 0.08));
  vec3 N = normalize(vN);
  vec3 L = normalize(-vWorld);
  vec3 V = normalize(uCam - vWorld);
  float mu = dot(N, L);
  vec3 lit = c * (max(mu, 0.0) * 1.3 + 0.02);
  float rim = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.0);
  lit += c * rim * smoothstep(-0.2, 0.4, mu) * uBands * 0.6;
  gl_FragColor = vec4(lit, 1.0);
  ${FRAG_TAIL}
}`;

/** The beam: a cone of light from the satellite (h 0) down to the ground it lights (h 1). */
const BEAM_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aH;
varying float vH;
void main() {
  vH = aH;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  ${VERT_TAIL}
}`;

const BEAM_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uOn;
uniform vec3 cBeam;
varying float vH;
void main() {
  vec3 c = cBeam * uOn * (0.01 + 0.07 * vH * vH);
  gl_FragColor = vec4(c, uOn);
  ${FRAG_TAIL}
}`;

/**
 * A clock face round a reviewing node: the lit arc is the time left, running down; a finished
 * review closes into a full pale ring that flashes once.
 */
const GAUGE_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aAng;
attribute vec3 aWin;   // when the face appears, when its clock starts, when it ends
varying float vAng;
varying vec3 vWin;
void main() {
  vAng = aAng;
  vWin = aWin;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  ${VERT_TAIL}
}`;

const GAUGE_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uClock;
uniform vec3 cRun;
uniform vec3 cDone;
varying float vAng;
varying vec3 vWin;
void main() {
  float on = smoothstep(vWin.x, vWin.x + 0.04, uClock);
  float left = 1.0 - clamp((uClock - vWin.y) / max(vWin.z - vWin.y, 1e-4), 0.0, 1.0);
  float done = smoothstep(vWin.z, vWin.z + 0.03, uClock);
  float arc = 1.0 - smoothstep(left - 0.01, left, vAng);
  float flash = done * (1.0 - smoothstep(vWin.z + 0.03, vWin.z + 0.12, uClock));
  vec3 c = cRun * (0.12 + arc) * (1.0 - done) + cDone * done * (0.55 + flash * 2.0);
  gl_FragColor = vec4(c * on, on);
  ${FRAG_TAIL}
}`;

const network: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera, renderer } = ctx;
  const shape: Shape = (["globe", "flat", "system"] as const).includes(ctx.params.shape as Shape)
    ? (ctx.params.shape as Shape)
    : "globe";
  // Beam and relay fly over the globe's sphere and clock faces lie in the flat map's plane, so
  // on any other shape those records fall back to the plain web.
  const parsed = choice(ctx, "motif", MOTIFS, "data");
  const motif =
    ((parsed === "beam" || parsed === "relay") && shape !== "globe") ||
    (parsed === "clocks" && shape !== "flat")
      ? "data"
      : parsed;
  const asked = choice(ctx, "layout", LAYOUTS, "web");
  const layout: Layout = FITS[shape].includes(asked) ? asked : "web";
  const neo = layout === "orbits" && shape === "system";
  const beam = motif === "beam";
  /** Beam: the angular radius of the ground the first beam lights. */
  const footprint = 0.33;
  const want = Math.max(4, Math.min(5000, Math.round(Number(ctx.params.nodes ?? 300)) || 300));
  const n = Math.max(4, Math.min(want, Math.round(5000 * ctx.detail)));
  const asks = Math.max(1, Math.min(40, n, Math.round(Number(ctx.params.clusters ?? 6)) || 6));
  // Rings count the seats in each of two circles; a swarm needs Earth and two groups at least.
  const C =
    layout === "rings"
      ? Math.max(2, Math.min(40, n, asks * 2))
      : layout === "swarm"
        ? Math.max(3, asks)
        : asks;
  const share = (x: unknown, d: number) => Math.max(0, Math.min(1, Number(x ?? d)));
  const linkShare = share(ctx.params.links, 0.4);
  const pulseShare = share(ctx.params.pulses, 0.6);
  const seed = recordSeed(ctx);
  const rand = rng(97 + (seed % 100_000));
  const gauss = () => {
    const u = Math.max(1e-9, rand());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
  // The motifs' and layouts' own randomness, so the web's sequence above stays as it was.
  const own = rng((seed ^ 0x2545f491) >>> 0);
  const ownGauss = () => {
    const u = Math.max(1e-9, own());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * own());
  };
  const clock = makeClock(ctx);
  const accent = new T.Color(ctx.colour);
  const white = new T.Color("#ffffff");
  const tone = (hex: string, k = 1) => new T.Color(hex).multiplyScalar(k);

  // --- Clusters: a few large ones and many small, revealed one after another ---------------------
  const weights = Array.from({ length: C }, (_, c) => 1 / (c + 1) ** 0.75);
  const wsum = weights.reduce((a, b) => a + b, 0);
  const sizes = weights.map((w) => Math.max(1, Math.floor((w / wsum) * n)));
  let spare = n - sizes.reduce((a, b) => a + b, 0);
  for (let c = 0; spare > 0; c = (c + 1) % C, spare--) sizes[c] = (sizes[c] as number) + 1;
  if (layout === "rings" || layout === "swarm") {
    // Seats are equal, and so are a swarm's groups; Earth keeps a few ground stations.
    const lead = layout === "swarm" ? Math.max(1, Math.round(n * 0.02)) : 0;
    const groups = layout === "swarm" ? C - 1 : C;
    const rest = n - lead;
    for (let c = 0; c < C; c++) {
      const g = layout === "swarm" ? c - 1 : c;
      sizes[c] =
        layout === "swarm" && c === 0
          ? lead
          : Math.floor(rest / groups) + (g < rest % groups ? 1 : 0);
    }
  } else if (neo) {
    // Every node but the worlds is an object on its own orbit, kept under Earth's cluster.
    for (let c = 0; c < C; c++) sizes[c] = c === 0 ? n - (C - 1) : 1;
  }
  /** When each cluster starts, on the story's clock (0 to about 1). */
  const tStart = sizes.map((_, c) => (c === 0 ? 0 : 0.1 + 0.6 * (c / Math.max(1, C - 1)) ** 0.85));

  // Where each cluster sits, and how widely its nodes spread.
  const centres: THREE.Vector3[] = [];
  const spreads: number[] = [];
  const sysBodies: { name: string; at: THREE.Vector3; r: number }[] = [];
  const auScene = (a: number) => Math.sqrt(a) * 4;
  const ll = (lon: number, lat: number) => {
    const a = (lon * Math.PI) / 180;
    const b = (lat * Math.PI) / 180;
    return new T.Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a));
  };
  /** Rings: seats in the first circle; the rest are the second. */
  const seatsA = Math.ceil(C / 2);
  const ringA = new T.Vector3(-0.62, 0, 0);
  const ringB = new T.Vector3(0.62, 0, 0);
  /** Tree: each cluster's parent (-1 for the root). */
  const parentOf: number[] = [];
  /** Swarm: the ring's radius and the angle the command starts from. */
  const swarmR = auScene(0.3);
  let swarm0 = 0;
  if (shape === "globe") {
    // Start from the record's own city, spread the clusters over the world (each next city the
    // farthest from those chosen), then light them in order of distance from the first, so the web
    // spreads outward from it.
    const cities = (motif === "relay" ? OCEAN_BASES : CITIES).map((c) => ll(c[0], c[1]));
    const left = cities.slice();
    const chosen = left.splice(seed % cities.length, 1);
    while (chosen.length < Math.min(C, cities.length)) {
      let bi = 0;
      let bd = -1;
      left.forEach((v, k) => {
        const d = Math.min(...chosen.map((q) => q.angleTo(v))) + rand() * 0.15;
        if (d > bd) {
          bd = d;
          bi = k;
        }
      });
      chosen.push(left.splice(bi, 1)[0] as THREE.Vector3);
    }
    const start = chosen[0] as THREE.Vector3;
    const order = [start, ...chosen.slice(1).sort((a, b) => a.angleTo(start) - b.angleTo(start))];
    for (let c = 0; c < C; c++) {
      const base = order[c % order.length] as THREE.Vector3;
      // More clusters than cities: put the extras near a city, offset a little.
      const v =
        c < order.length
          ? base.clone()
          : base
              .clone()
              .add(new T.Vector3(gauss(), gauss(), gauss()).multiplyScalar(0.08))
              .normalize();
      centres.push(v);
      // A tanker base is an airfield, not a city: its few lights stay close.
      const wide = motif === "relay" ? 0.35 : 1;
      spreads.push(wide * (0.025 + 0.06 * Math.sqrt((sizes[c] as number) / Math.max(...sizes))));
    }
  } else if (shape === "flat" && layout === "web") {
    const pts: THREE.Vector3[] = [new T.Vector3(0.12, 0, 0.05)];
    let tries = 0;
    while (pts.length < C && tries < 5000) {
      tries++;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 1.05;
      const p = new T.Vector3(Math.cos(a) * r * 1.25, 0, Math.sin(a) * r * 0.85);
      const gap = 0.5 / Math.sqrt(C);
      if (pts.every((q) => q.distanceTo(p) > gap)) pts.push(p);
    }
    while (pts.length < C) pts.push(new T.Vector3((rand() - 0.5) * 2, 0, (rand() - 0.5) * 1.6));
    const sorted = [
      pts[0] as THREE.Vector3,
      ...pts.slice(1).sort((a, b) => a.length() - b.length()),
    ];
    for (let c = 0; c < C; c++) {
      centres.push(sorted[c] as THREE.Vector3);
      spreads.push(0.03 + 0.08 * Math.sqrt((sizes[c] as number) / Math.max(...sizes)));
    }
  } else if (layout === "hub") {
    // One centre, and the rest spaced round it, a little irregular, in order round the circle so
    // they light in a sweep.
    const a0 = own() * Math.PI * 2;
    const k = Math.max(1, C - 1);
    for (let c = 0; c < C; c++) {
      if (c === 0) centres.push(new T.Vector3(0, 0, 0));
      else {
        const a = a0 + (Math.PI * 2 * (c - 1 + (own() - 0.5) * 0.5)) / k;
        const r = 0.6 + 0.4 * own();
        centres.push(new T.Vector3(Math.cos(a) * r * 1.25, 0, Math.sin(a) * r * 0.85));
      }
      spreads.push(0.03 + 0.08 * Math.sqrt((sizes[c] as number) / Math.max(...sizes)));
    }
  } else if (layout === "rings") {
    // Each first-circle seat faces its partner across the gap, so the links between the circles
    // run side by side like rungs.
    const seatsB = C - seatsA;
    for (let c = 0; c < C; c++) {
      const inA = c < seatsA;
      const i = inA ? c : c - seatsA;
      const a = (Math.PI * 2 * i) / (inA ? seatsA : seatsB);
      const at = inA
        ? new T.Vector3(ringA.x + Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36)
        : new T.Vector3(ringB.x - Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36);
      centres.push(at);
      spreads.push(0.05);
      tStart[c] = inA
        ? 0.14 * (i / Math.max(1, seatsA - 1))
        : 0.34 + 0.34 * (i / Math.max(1, seatsB - 1));
    }
  } else if (layout === "tree") {
    // Levels out from one root, each wider than the last; each node's parent is the one before it
    // in angle, so no two branches cross.
    const D = C <= 3 ? 2 : C <= 9 ? 3 : C <= 22 ? 4 : 5;
    const rest = C - 1;
    const w = Array.from({ length: D - 1 }, (_, l) => 2 ** (l + 1));
    const ws = w.reduce((a, b) => a + b, 0);
    const per = [1];
    let used = 0;
    for (let l = 1; l < D; l++) {
      const s =
        l === D - 1
          ? rest - used
          : Math.max(
              l === 1 ? Math.min(2, rest) : 1,
              Math.round((rest * (w[l - 1] as number)) / ws),
            );
      per.push(Math.max(0, s));
      used += Math.max(0, s);
    }
    const a0 = own() * Math.PI * 2;
    let c = 0;
    let prevFirst = 0;
    for (let l = 0; l < per.length; l++) {
      const s = per[l] as number;
      const here = c;
      for (let i = 0; i < s; i++, c++) {
        const r = l / Math.max(1, D - 1);
        const a = a0 + (Math.PI * 2 * (i + 0.5 + (own() - 0.5) * 0.25)) / Math.max(1, s);
        centres.push(new T.Vector3(Math.cos(a) * r * 1.2, 0, Math.sin(a) * r * 0.82));
        spreads.push(0.02 + 0.05 * Math.sqrt((sizes[c] as number) / Math.max(...sizes)));
        const up = per[l - 1] ?? 0;
        parentOf.push(l === 0 ? -1 : prevFirst + Math.floor(((i + 0.5) * up) / s));
        tStart[c] = l === 0 ? 0 : 0.62 * (l / (D - 1)) + 0.07 * (i / s);
      }
      prevFirst = here;
    }
  } else if (shape === "system") {
    // The inner solar system, distances squeezed (the square root of AU) so it fits one view.
    const body = (name: string, a: number, angle: number, r: number) => {
      const b = {
        name,
        at: new T.Vector3(Math.cos(angle) * auScene(a), 0, Math.sin(angle) * auScene(a)),
        r,
      };
      sysBodies.push(b);
      return b;
    };
    // Where the worlds stand on their orbits differs from record to record, within a range that
    // keeps no two of them straight across the Sun from each other.
    const jit = () => (rand() - 0.5) * 0.7;
    const earth = body("earth", 1, 0.5 + jit(), 0.16);
    const moon = {
      name: "moon",
      at: earth.at.clone().add(new T.Vector3(0.42, 0.05, -0.2)),
      r: 0.05,
    };
    sysBodies.push(moon);
    const anchors = [
      earth,
      moon,
      body("mars", 1.52, 1.5 + jit(), 0.1),
      body("ceres", 2.77, 2.4 + jit(), 0.04),
      body("venus", 0.72, -0.4 + jit(), 0.15),
      body("mercury", 0.39, -1.6 + jit(), 0.07),
    ];
    if (layout === "swarm") {
      // Earth sends the command; the collectors' groups stand round a ring near the Sun, the first
      // nearest Earth, and the rest in order round it.
      swarm0 = Math.atan2(earth.at.z, earth.at.x) + 0.2;
      for (let c = 0; c < C; c++) {
        if (c === 0) {
          centres.push(earth.at);
          spreads.push(earth.r * 1.8 + 0.06);
        } else {
          const a = swarm0 + (Math.PI * 2 * (c - 1)) / (C - 1);
          centres.push(new T.Vector3(Math.cos(a) * swarmR, 0, Math.sin(a) * swarmR));
          spreads.push(0.12);
          tStart[c] = 0.05 + 0.22 * ((c - 1) / Math.max(1, C - 2));
        }
      }
    } else {
      for (let c = 0; c < C; c++) {
        let at: THREE.Vector3;
        let r: number;
        if (c < anchors.length) {
          at = (anchors[c] as { at: THREE.Vector3 }).at;
          r = (anchors[c] as { r: number }).r;
        } else if (motif === "freight") {
          // Freight's outposts are mines in the belt, the cargo's source.
          const ang = own() * Math.PI * 2;
          const a = 2.3 + 0.8 * own();
          at = new T.Vector3(
            Math.cos(ang) * auScene(a),
            (own() - 0.5) * 0.3,
            Math.sin(ang) * auScene(a),
          );
          r = 0.03;
        } else {
          // Habitats and outposts: on the worlds' orbits and through the belt.
          const a = [1, 1.52, 0.72, 2.2, 2.6, 3.0, 1][c % 7] as number;
          const ang = rand() * Math.PI * 2;
          at = new T.Vector3(
            Math.cos(ang) * auScene(a),
            (rand() - 0.5) * 0.3,
            Math.sin(ang) * auScene(a),
          );
          r = 0.03;
        }
        centres.push(at);
        spreads.push(r * 1.8 + 0.12 * Math.sqrt((sizes[c] as number) / Math.max(...sizes)));
      }
    }
  }

  // --- Nodes --------------------------------------------------------------------------------
  const pos = new Float32Array(n * 3);
  const born = new Float32Array(n);
  const owner = new Int32Array(n);
  const first = new Int32Array(C);
  /** A multiple of each node's size (orbits: the object's own size). */
  const nodeScale = new Float32Array(n).fill(1);
  /** Care: the carers (the rest are the people they care for). */
  const carer = new Uint8Array(n);
  const tmp = new T.Vector3();
  const e1 = new T.Vector3();
  const e2 = new T.Vector3();
  /** Grid: each node's lattice cell, the node in each cell, and the lattice's width. */
  const cellOf = new Int32Array(n);
  const nodeInCell = new Map<number, number>();
  let cols = 1;
  if (layout === "grid") {
    // A board: nodes on a lattice, split into regions round centres spread evenly over it (each
    // next the farthest from those chosen), the first in a corner, the rest in order of distance
    // from it, so the board lights across from one side.
    cols = Math.max(2, Math.round(Math.sqrt(n * 1.55)));
    const rows = Math.ceil(n / cols);
    const step = Math.min(2.5 / (cols - 1), 1.6 / Math.max(1, rows - 1));
    const cx = (k: number) => ((k % cols) - (cols - 1) / 2) * step;
    const cz = (k: number) => (Math.floor(k / cols) - (rows - 1) / 2) * step;
    const sx = own() < 0.5 ? -1 : 1;
    const sz = own() < 0.5 ? -1 : 1;
    let corner = 0;
    let cd = Number.POSITIVE_INFINITY;
    for (let k = 0; k < n; k++) {
      const d = Math.hypot(cx(k) - sx * 1.4, cz(k) - sz * 0.9);
      if (d < cd) {
        cd = d;
        corner = k;
      }
    }
    const gap = (a: number, b: number) => Math.hypot(cx(a) - cx(b), cz(a) - cz(b));
    const picks = [corner];
    const near = new Float32Array(n).fill(Number.POSITIVE_INFINITY);
    while (picks.length < C) {
      const last = picks[picks.length - 1] as number;
      let bi = 0;
      let bd = -1;
      for (let k = 0; k < n; k++) {
        near[k] = Math.min(near[k] as number, gap(k, last));
        if ((near[k] as number) > bd) {
          bd = near[k] as number;
          bi = k;
        }
      }
      picks.push(bi);
    }
    picks.sort((a, b) => gap(a, corner) - gap(b, corner));
    const members: number[][] = picks.map(() => []);
    for (let k = 0; k < n; k++) {
      let bc = 0;
      let bd = Number.POSITIVE_INFINITY;
      picks.forEach((p, c) => {
        const d = gap(k, p);
        if (d < bd) {
          bd = d;
          bc = c;
        }
      });
      (members[bc] as number[]).push(k);
    }
    const far = Math.max(...picks.map((p) => gap(p, corner)), 1e-6);
    let i = 0;
    for (let c = 0; c < C; c++) {
      const p = picks[c] as number;
      const list = (members[c] as number[]).sort((a, b) => gap(a, p) - gap(b, p));
      first[c] = i;
      sizes[c] = list.length;
      tStart[c] = c === 0 ? 0 : 0.7 * (gap(p, corner) / far) ** 0.9;
      centres.push(new T.Vector3(cx(p), 0, cz(p)));
      spreads.push(step * Math.sqrt(list.length) * 0.12);
      list.forEach((k, j) => {
        pos.set([cx(k), 0.004, cz(k)], i * 3);
        owner[i] = c;
        cellOf[i] = k;
        nodeInCell.set(k, i);
        born[i] =
          c === 0 && j < 4 ? j * 0.004 : (tStart[c] as number) + 0.3 * (j / list.length) ** 0.9;
        i++;
      });
    }
  } else {
    let i = 0;
    for (let c = 0; c < C; c++) {
      first[c] = i;
      const ctr = centres[c] as THREE.Vector3;
      const size = sizes[c] as number;
      const sp = spreads[c] as number;
      for (let j = 0; j < size; j++, i++) {
        if (shape === "globe") {
          e1.set(0, 1, 0).cross(ctr).normalize();
          e2.copy(ctr).cross(e1).normalize();
          const k = j === 0 ? 0 : 1;
          tmp
            .copy(ctr)
            .addScaledVector(e1, gauss() * sp * k)
            .addScaledVector(e2, gauss() * sp * k)
            .normalize()
            .multiplyScalar(1.004);
        } else if (layout === "rings") {
          // A seat's people stand outside its circle, fanned along it.
          const mid = c < seatsA ? ringA : ringB;
          e1.copy(ctr).sub(mid).normalize();
          e2.set(-e1.z, 0, e1.x);
          const k = j === 0 ? 0 : 1;
          tmp
            .copy(ctr)
            .addScaledVector(e1, k * (0.025 + Math.abs(ownGauss()) * 0.07))
            .addScaledVector(e2, k * ownGauss() * 0.035);
          tmp.y = 0.004;
        } else if (shape === "flat") {
          const k = j === 0 ? 0 : 1;
          tmp.set(ctr.x + gauss() * sp * k, 0.004, ctr.z + gauss() * sp * k * 0.8);
        } else if (neo && c === 0 && j > 0) {
          // A near-Earth object: perihelion inside 1.3 AU, its place on the orbit drawn from the
          // time it spends there (slow far out, quick near the Sun).
          const q = 0.35 + 0.95 * own();
          const Q = q + 0.2 + 3.3 * own() ** 1.4;
          const a = (q + Q) / 2;
          const e = (Q - q) / (Q + q);
          const M = own() * Math.PI * 2;
          let E = M;
          for (let it = 0; it < 6; it++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
          const r = a * (1 - e * Math.cos(E));
          const nu =
            2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
          const ang = own() * Math.PI * 2 + nu;
          const inc = Math.abs(ownGauss()) * 0.14;
          const R = auScene(r);
          tmp.set(Math.cos(ang) * R, Math.sin(ang - own() * 6.28) * R * inc, Math.sin(ang) * R);
        } else if (layout === "swarm" && c > 0) {
          // Collectors in a thin ring, each group's spread meeting its neighbours'.
          const a =
            Math.atan2(ctr.z, ctr.x) + (j === 0 ? 0 : ownGauss() * ((Math.PI / (C - 1)) * 0.6));
          const r = swarmR + (j === 0 ? 0 : ownGauss() * 0.07);
          tmp.set(Math.cos(a) * r, j === 0 ? 0 : ownGauss() * 0.012, Math.sin(a) * r);
        } else {
          const body = sysBodies.find((b) => b.at === ctr);
          const r0 = body ? body.r * 1.3 : 0.02;
          const a = rand() * Math.PI * 2;
          const rr = j === 0 ? 0 : r0 + Math.abs(gauss()) * sp;
          tmp.set(ctr.x + Math.cos(a) * rr, ctr.y + gauss() * rr * 0.25, ctr.z + Math.sin(a) * rr);
        }
        pos.set([tmp.x, tmp.y, tmp.z], i * 3);
        owner[i] = c;
        born[i] = c === 0 && j < 4 ? j * 0.004 : (tStart[c] as number) + 0.3 * (j / size) ** 0.9;
        if (neo && c === 0 && j > 0) {
          // Found largest first: the big ones early, the small ones through to the end, so by
          // the last beat no large one is left unknown.
          const rank = j / size;
          born[i] = 0.04 + 0.86 * rank ** 0.85 + own() * 0.03;
          nodeScale[i] = 0.45 + 1.8 * (1 - rank) ** 3;
        }
        if (layout === "swarm" && c > 0) born[i] = (tStart[c] as number) + 0.14 * (j / size) ** 0.9;
      }
    }
  }
  if (motif === "care") {
    // Each cluster's hub cares for its people, with about one carer for every three others.
    for (let i = 0; i < n; i++) carer[i] = first[owner[i] as number] === i || own() < 0.28 ? 1 : 0;
  }
  // An alert or an upgrade needs the web standing before it starts. Squeezing the whole build
  // into the first stretch evenly would light the first cluster, under the close camera, several
  // times faster than the web usually builds: a cut. So it opens at the usual pace and slows,
  // standing by 0.42.
  if (motif === "alert" || motif === "upgrade") {
    const settle = (b: number) => 0.02 + (0.4 * (1 - Math.exp(-b / 0.4))) / (1 - Math.exp(-2.5));
    for (let i = 0; i < n; i++) born[i] = settle(born[i] as number);
    for (let c = 0; c < C; c++) tStart[c] = settle(tStart[c] as number);
  }
  // Unlock: the first lock opens a moment into the story, and its cluster follows it.
  if (motif === "unlock")
    for (let j = 0; j < (sizes[0] as number); j++) {
      const i = (first[0] as number) + j;
      born[i] = (born[i] as number) + 0.1;
    }
  const maxSize = Math.max(...sizes);
  const nodeAt = (i: number) =>
    tmp.set(pos[i * 3] as number, pos[i * 3 + 1] as number, pos[i * 3 + 2] as number);
  const dist = (a: number, b: number) =>
    Math.hypot(
      (pos[a * 3] as number) - (pos[b * 3] as number),
      (pos[a * 3 + 1] as number) - (pos[b * 3 + 1] as number),
      (pos[a * 3 + 2] as number) - (pos[b * 3 + 2] as number),
    );

  if (beam) {
    // Every receiver under the beam lights within moments of it, outward from its middle; the rest
    // of the world joins afterwards.
    const mid = centres[0] as THREE.Vector3;
    for (let i = 0; i < n; i++) {
      const a = nodeAt(i).angleTo(mid);
      born[i] =
        a < footprint
          ? 0.3 + 0.15 * (a / footprint) + 0.01 * own()
          : 0.48 + (born[i] as number) * 0.5;
    }
  }

  // --- Links: each node to its nearest earlier neighbour (so every cluster is one tree), extras
  // by the links share, and trunks joining each cluster to the nearest one already lit.
  /** lead: the trunk that reaches a new cluster, whose hub lights as it arrives. */
  type L = { a: number; b: number; w: number; lead?: boolean; stream?: boolean };
  const local: L[] = [];
  const trunk: L[] = [];
  if (layout === "grid") {
    // Along the lattice: each node to the neighbour one step nearer its region's centre, and by
    // the links share to a second neighbour, so the regions read as boards of wiring.
    for (let i = 0; i < n; i++) {
      const c = owner[i] as number;
      if (first[c] === i) continue;
      const k = cellOf[i] as number;
      const col = k % cols;
      const nbrs = [col > 0 ? k - 1 : -1, col < cols - 1 ? k + 1 : -1, k - cols, k + cols]
        .map((q) => (q >= 0 ? nodeInCell.get(q) : undefined))
        .filter((q): q is number => q !== undefined && q < i && owner[q] === c)
        .sort((a, b) => a - b);
      if (motif === "care") {
        // Care: each person to the nearest carer placed before them in the region.
        let carerAt = first[c] as number;
        for (let k = Math.max(carerAt, i - 400); k < i; k++)
          if (carer[k] && dist(i, k) < dist(i, carerAt)) carerAt = k;
        local.push({ a: carerAt, b: i, w: 0.55 });
        continue;
      }
      const best = nbrs[0] ?? first[c];
      local.push({ a: best as number, b: i, w: 0.55 });
      const second = nbrs[1];
      if (second !== undefined && own() < linkShare) local.push({ a: second, b: i, w: 0.4 });
    }
  } else {
    for (let c = 0; c < C; c++) {
      // Objects on their own orbits are tracked, not linked.
      // Receivers under a beam need no links: the beam reaches each.
      if ((neo && c === 0) || beam) continue;
      const f = first[c] as number;
      const size = sizes[c] as number;
      for (let j = 1; j < size; j++) {
        const i = f + j;
        let best = f;
        let second = -1;
        let bd = Number.POSITIVE_INFINITY;
        let sd = Number.POSITIVE_INFINITY;
        // Large clusters: look among a window of recent nodes, enough to find a near one.
        const from = Math.max(f, i - 400);
        for (let k = from; k < i; k++) {
          // Care: everyone links to a carer.
          if (motif === "care" && !carer[k]) continue;
          const d = dist(i, k);
          if (d < bd) {
            sd = bd;
            second = best;
            bd = d;
            best = k;
          } else if (d < sd) {
            sd = d;
            second = k;
          }
        }
        local.push({ a: best, b: i, w: 0.55 });
        if (second >= 0 && second !== best && rand() < linkShare)
          local.push({ a: second, b: i, w: 0.4 });
        if (best !== f && rand() < linkShare * 0.35) local.push({ a: f, b: i, w: 0.7 });
      }
    }
  }
  const hub = (c: number) => first[c] as number;
  if (layout === "hub") {
    // Every cluster's trunk runs to the centre; a few neighbours round the circle link as well.
    for (let c = 1; c < C; c++) {
      trunk.push({ a: hub(0), b: hub(c), w: 1, lead: true });
      if (c > 1 && own() < linkShare * 0.35) trunk.push({ a: hub(c - 1), b: hub(c), w: 0.7 });
    }
  } else if (layout === "rings") {
    // Each circle closes round its seats; each second-circle seat is reached from its partner.
    const seatsB = C - seatsA;
    for (let i = 1; i < seatsA; i++) trunk.push({ a: hub(i - 1), b: hub(i), w: 1, lead: true });
    if (seatsA > 2) trunk.push({ a: hub(seatsA - 1), b: hub(0), w: 0.8 });
    for (let i = 0; i < seatsB; i++)
      trunk.push({ a: hub(Math.min(i, seatsA - 1)), b: hub(seatsA + i), w: 0.9, lead: true });
    for (let i = 1; i < seatsB; i++)
      trunk.push({ a: hub(seatsA + i - 1), b: hub(seatsA + i), w: 0.8 });
    if (seatsB > 2) trunk.push({ a: hub(C - 1), b: hub(seatsA), w: 0.8 });
  } else if (layout === "tree") {
    // Parent to child, and by the links share a second parent beside the first, as a part needs
    // more than one input.
    for (let c = 1; c < C; c++) {
      const p = parentOf[c] as number;
      trunk.push({ a: hub(p), b: hub(c), w: 1, lead: true });
      const q = p + (own() < 0.5 ? -1 : 1);
      if (q > 0 && q < c && parentOf[q] === parentOf[p] && own() < linkShare * 0.5)
        trunk.push({ a: hub(q), b: hub(c), w: 0.6 });
    }
  } else {
    for (let c = 1; c < C; c++) {
      const near = Array.from({ length: c }, (_, k) => k).sort(
        (x, y) =>
          (centres[x] as THREE.Vector3).distanceTo(centres[c] as THREE.Vector3) -
          (centres[y] as THREE.Vector3).distanceTo(centres[c] as THREE.Vector3),
      );
      trunk.push({ a: hub(near[0] as number), b: hub(c), w: 1, lead: true });
      for (let e = 1; e < Math.min(near.length, 4); e++) {
        if (rand() < linkShare * 0.8) trunk.push({ a: hub(near[e] as number), b: hub(c), w: 0.8 });
      }
    }
  }
  if (motif === "freight" && shape === "system") {
    // Cargo streams from the belt (Ceres and the mines) in to Earth, the Moon and Mars, each
    // sweeping round the Sun as it falls inward.
    const belt = Array.from({ length: C }, (_, c) => c).filter((c) => c === 3 || c >= 6);
    const targets = [0, 1, 2].filter((c) => c < C);
    if (belt.length > 0 && targets.length > 0) {
      const streams = 6 + Math.round(pulseShare * 12);
      for (let s = 0; s < streams; s++) {
        const c = belt[s % belt.length] as number;
        const src = hub(c) + Math.floor(own() * (sizes[c] as number));
        trunk.push({ a: src, b: hub(targets[s % targets.length] as number), w: 0.5, stream: true });
      }
    }
  }

  // --- When each node turns, for the motifs that change the web after it stands ------------------
  const o0 = hub(0);
  const sphere = shape === "globe";
  const away = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (sphere) {
      e1.set(pos[o0 * 3] as number, pos[o0 * 3 + 1] as number, pos[o0 * 3 + 2] as number);
      away[i] = nodeAt(i).angleTo(e1);
    } else away[i] = dist(i, o0);
  }
  let farthest = 1e-6;
  for (let i = 0; i < n; i++) farthest = Math.max(farthest, away[i] as number);
  /** When the motif turns each node, or -1. */
  const turnAt = new Float32Array(n).fill(-1);
  /** Alert: when the alert reaches each node. */
  const alarmAt = new Float32Array(n).fill(-1);
  /** Results: which nodes pass. */
  const pass = new Uint8Array(n).fill(1);
  /** Per cluster: when its hub turns, or -1. */
  const hubTurn = new Float32Array(C).fill(-1);
  /** Clocks: when each review's clock starts and ends. */
  const review: [number, number][] = [];
  const toward = (i: number) => (away[i] as number) / farthest;
  if (motif === "alert") {
    for (let i = 0; i < n; i++) {
      alarmAt[i] = 0.44 + 0.2 * toward(i);
      turnAt[i] = 0.64 + 0.3 * toward(i);
    }
    for (let c = 0; c < C; c++) hubTurn[c] = turnAt[hub(c)] as number;
  } else if (motif === "upgrade") {
    for (let i = 0; i < n; i++) turnAt[i] = 0.44 + 0.48 * toward(i) + own() * 0.03;
    for (let c = 0; c < C; c++) hubTurn[c] = turnAt[hub(c)] as number;
  } else if (motif === "results") {
    if (layout === "tree") {
      // One path passes, from the root to a leaf on the outermost level; every other branch fails.
      const leaves = Array.from({ length: C }, (_, c) => c).filter(
        (c) => !parentOf.includes(c) && c > 0,
      );
      const deep = leaves.filter((c) => (centres[c] as THREE.Vector3).length() >= 0.7);
      const pick = (deep.length ? deep : leaves)[
        Math.floor(own() * (deep.length || leaves.length))
      ];
      const path = new Set<number>();
      for (let c = pick ?? 0; c >= 0; c = parentOf[c] ?? -1) path.add(c);
      for (let i = 0; i < n; i++) {
        const c = owner[i] as number;
        pass[i] = path.has(c) ? 1 : 0;
        turnAt[i] = (born[i] as number) + 0.05 + 0.1 * own();
      }
      for (let c = 0; c < C; c++) hubTurn[c] = (tStart[c] as number) + 0.16;
    } else {
      for (let i = 0; i < n; i++) {
        pass[i] = own() < 0.32 ? 1 : 0;
        turnAt[i] = (born[i] as number) + 0.04 + 0.16 * own();
      }
      for (let c = 0; c < C; c++) hubTurn[c] = turnAt[hub(c)] as number;
    }
  } else if (motif === "unlock") {
    for (let c = 0; c < C; c++) hubTurn[c] = Math.max(0.1, (born[hub(c)] as number) - 0.01);
  } else if (motif === "clocks") {
    // Every review starts at once; each takes its own time.
    for (let c = 1; c < C; c++) tStart[c] = 0.1 + 0.02 * (c / Math.max(1, C - 1));
    for (let i = 0; i < n; i++) {
      const c = owner[i] as number;
      const j = i - hub(c);
      if (c > 0) born[i] = (tStart[c] as number) + 0.3 * (j / (sizes[c] as number)) ** 0.9;
    }
    let last = 0;
    review.push([0, 0]);
    for (let c = 1; c < C; c++) {
      const end = 0.2 + 0.3 + 0.32 * own();
      review.push([0.2, end]);
      hubTurn[c] = end;
      last = Math.max(last, end);
    }
    hubTurn[0] = last + 0.04;
  }
  if (layout === "swarm") {
    // The command sweeps round the ring from the group nearest Earth: each collector winks as it
    // passes and keeps a brighter light after.
    for (let i = 0; i < n; i++) {
      if (owner[i] === 0) continue;
      const a = Math.atan2(pos[i * 3 + 2] as number, pos[i * 3] as number) - swarm0;
      const k = (((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
      // A motif's own turn (an alert's answer, an upgrade) keeps its timing.
      if ((turnAt[i] as number) < 0) turnAt[i] = 0.42 + 0.48 * k;
    }
    for (let c = 1; c < C; c++)
      if ((hubTurn[c] as number) < 0) hubTurn[c] = turnAt[hub(c)] as number;
  }
  if (layout === "tree") {
    // A node in a recipe graph brightens once its builders have confirmed it, unless the motif
    // turns it.
    for (let c = 0; c < C; c++)
      if ((hubTurn[c] as number) < 0) hubTurn[c] = (tStart[c] as number) + 0.3;
  }
  const turning = turnAt.some((t) => t >= 0);
  const hubsTurning = hubTurn.some((t) => t >= 0);

  const build = (list: L[], isTrunk: boolean): LinkSpec => {
    const m = list.length;
    const from = new Float32Array(m * 3);
    const to = new Float32Array(m * 3);
    const link = new Float32Array(m * 3);
    const when = new Float32Array(m * 2);
    const segs = new Uint8Array(m);
    list.forEach((l, k) => {
      from.set(nodeAt(l.a).toArray(), k * 3);
      to.set(nodeAt(l.b).toArray(), k * 3);
      const d = dist(l.a, l.b);
      const lift =
        shape === "globe"
          ? (isTrunk ? 0.04 : 0.002) + d * (isTrunk ? 0.22 : 0.12)
          : shape === "flat"
            ? d * (isTrunk ? 0.32 : 0.18)
            : l.stream
              ? d * 0.04
              : d * (isTrunk ? 0.16 : 0.25);
      link.set([lift, rand(), l.w], k * 3);
      // A lead trunk sets out from the lit web and the new hub lights as it arrives; every other
      // link draws once both its ends are lit.
      const draw = isTrunk ? 0.07 : 0.025;
      const start = l.lead
        ? Math.max((born[l.a] as number) + 0.01, (born[l.b] as number) - draw)
        : Math.max(born[l.a] as number, born[l.b] as number) + 0.004;
      when.set([start, draw], k * 2);
      segs[k] = isTrunk ? 28 : d > 0.08 ? 8 : 4;
    });
    return { from, to, link, born: when, segments: segs };
  };
  const localSpec = build(local, false);
  const trunkSpec = build(trunk, true);
  /** The links in `keep` only, from a spec already built. */
  const subset = (spec: LinkSpec, keep: number[]): LinkSpec => ({
    from: new Float32Array(keep.flatMap((k) => [...spec.from.subarray(k * 3, k * 3 + 3)])),
    to: new Float32Array(keep.flatMap((k) => [...spec.to.subarray(k * 3, k * 3 + 3)])),
    link: new Float32Array(keep.flatMap((k) => [...spec.link.subarray(k * 3, k * 3 + 3)])),
    born: new Float32Array(keep.flatMap((k) => [...spec.born.subarray(k * 2, k * 2 + 2)])),
    segments: keep.map((k) => spec.segments[k] as number),
  });
  /**
   * When each link turns: its new colour runs from the end that turned first to the other (a
   * negative length runs it from the far end), or -1 when its motif leaves links alone.
   */
  const linkTurn = (list: L[], isTrunk: boolean): Float32Array => {
    const out = new Float32Array(list.length * 2).fill(-1);
    list.forEach((l, k) => {
      let at: [number, number] | undefined;
      const ta = turnAt[l.a] as number;
      const tb = turnAt[l.b] as number;
      if (motif === "alert" || motif === "upgrade")
        at = ta <= tb ? [ta, Math.max(0.02, tb - ta)] : [tb, -Math.max(0.02, ta - tb)];
      else if (motif === "results") at = [tb, isTrunk ? 0.05 : 0.03];
      else if (motif === "clocks" && isTrunk && l.lead) {
        const end = review[owner[l.b] as number]?.[1] ?? -1;
        at = [end, -0.05];
      }
      if (at) out.set(at, k * 2);
    });
    return out;
  };

  // The links' colours: freight runs on plain roads (the loads are the traffic), an upgrade starts
  // in an old amber, results start grey.
  const old = tone("#c08a4e", 0.9);
  const pending = tone("#9aa4b4", 0.8);
  const gold = tone("#ffcf6b");
  const warm = tone("#ffb877");
  const cyan = tone("#9ff0ff");
  const alarm = tone("#ff4a36");
  const baseLine =
    motif === "upgrade"
      ? old
      : motif === "results"
        ? pending
        : motif === "freight"
          ? accent.clone().lerp(tone("#8e939c"), 0.55)
          : accent;
  const pulseTint =
    motif === "money"
      ? gold
      : motif === "care"
        ? warm
        : motif === "sensing"
          ? cyan
          : motif === "upgrade"
            ? old
            : white;
  const quiet = motif === "freight" || motif === "ticks" || motif === "clocks" || motif === "relay";
  const linkSets: Links[] = [];
  const addLinks = (
    spec: LinkSpec,
    list: L[],
    isTrunk: boolean,
    turnTo?: { line: THREE.Color; pulse: THREE.Color },
    keep?: number[],
  ) => {
    const s = keep ? subset(spec, keep) : spec;
    if (s.segments.length === 0 && keep) return;
    const at = turnTo ? linkTurn(keep ? keep.map((k) => list[k] as L) : list, isTrunk) : undefined;
    const line = isTrunk
      ? baseLine.clone().lerp(white, 0.2).multiplyScalar(0.55)
      : baseLine.clone().multiplyScalar(0.45);
    const pulse = isTrunk
      ? white.clone().lerp(accent, 0.3).lerp(pulseTint, 0.6).multiplyScalar(1.5)
      : accent.clone().lerp(white, 0.3).lerp(pulseTint, 0.6).multiplyScalar(1.3);
    linkSets.push(
      makeLinks(ctx, s, {
        line,
        pulse,
        pulses: quiet ? 0 : pulseShare,
        speed: isTrunk ? (shape === "system" ? 0.12 : 0.3) : 0.5,
        gain: isTrunk ? 0.9 : 0.75,
        sphere: isTrunk ? sphere || shape === "system" : sphere,
        turn: at && turnTo ? { at, ...turnTo } : undefined,
      }),
    );
  };
  if (motif === "data" && pulseTint === white) {
    // The default web, exactly as it has always been drawn.
    linkSets.push(
      makeLinks(ctx, localSpec, {
        line: accent.clone().multiplyScalar(0.45),
        pulse: accent.clone().lerp(new T.Color("#ffffff"), 0.3).multiplyScalar(1.3),
        pulses: pulseShare,
        speed: 0.5,
        gain: 0.75,
        sphere,
      }),
    );
    // Trunks between worlds bow away from the Sun, as light would be relayed around it.
    linkSets.push(
      makeLinks(ctx, trunkSpec, {
        line: accent.clone().lerp(new T.Color("#ffffff"), 0.2).multiplyScalar(0.55),
        pulse: new T.Color("#ffffff").lerp(accent, 0.3).multiplyScalar(1.5),
        pulses: pulseShare,
        speed: shape === "system" ? 0.12 : 0.3,
        gain: 0.9,
        sphere: sphere || shape === "system",
      }),
    );
  } else if (motif === "results") {
    // Passing links light up as their result comes in; failing ones fade.
    const bright = {
      line: accent.clone().multiplyScalar(0.7),
      pulse: accent.clone().lerp(white, 0.4).multiplyScalar(1.6),
    };
    const dim = {
      line: pending.clone().multiplyScalar(0.12),
      pulse: pending.clone().multiplyScalar(0.3),
    };
    for (const [spec, list, isTrunk] of [
      [localSpec, local, false],
      [trunkSpec, trunk, true],
    ] as const) {
      const yes = list.flatMap((l, k) => (pass[l.b] ? [k] : []));
      const no = list.flatMap((l, k) => (pass[l.b] ? [] : [k]));
      addLinks(spec, list, isTrunk, bright, yes);
      addLinks(spec, list, isTrunk, dim, no);
    }
  } else {
    const turnTo =
      motif === "upgrade"
        ? {
            line: accent.clone().multiplyScalar(0.5),
            pulse: accent.clone().lerp(white, 0.3).multiplyScalar(1.4),
          }
        : motif === "alert"
          ? {
              line: accent.clone().lerp(white, 0.3).multiplyScalar(0.6),
              pulse: white.clone().lerp(accent, 0.3).multiplyScalar(1.6),
            }
          : motif === "clocks"
            ? {
                line: accent.clone().lerp(white, 0.5).multiplyScalar(0.9),
                pulse: white.clone().multiplyScalar(1.6),
              }
            : undefined;
    addLinks(localSpec, local, false, motif === "clocks" ? undefined : turnTo);
    addLinks(trunkSpec, trunk, true, turnTo);
  }

  // Packets: bright points riding the trunks (and some local links), both ways.
  const flowRate = motif === "ticks" ? 0.2 : shape === "system" ? 0.06 : 0.16;
  /** Money and ticks cross in step, from this point of their run when time stands still. */
  const inStep = 0.45;
  const packets = (() => {
    const from: number[] = [];
    const to: number[] = [];
    const flow: number[] = [];
    const win: number[] = [];
    const col: number[] = [];
    const scale = shape === "system" ? 0.03 : shape === "flat" ? 0.008 : 0.012;
    const hot = new T.Color("#ffffff").lerp(accent, 0.35).multiplyScalar(2.2);
    const pushAt = (
      a: ArrayLike<number>,
      b: ArrayLike<number>,
      lift: number,
      c: THREE.Color,
      phase: number,
      speed: number,
      size: number,
      w0: number,
      w1: number,
    ) => {
      from.push(a[0] as number, a[1] as number, a[2] as number);
      to.push(b[0] as number, b[1] as number, b[2] as number);
      flow.push(lift, phase, speed, size);
      win.push(w0, w1);
      col.push(c.r, c.g, c.b);
    };
    const push = (
      spec: LinkSpec,
      k: number,
      back: boolean,
      c: THREE.Color,
      phase: number,
      speed: number,
      size: number,
      w0: number,
      w1 = 9,
    ) => {
      const a = spec.from.subarray(k * 3, k * 3 + 3);
      const b = spec.to.subarray(k * 3, k * 3 + 3);
      pushAt(back ? b : a, back ? a : b, spec.link[k * 3] as number, c, phase, speed, size, w0, w1);
    };
    const ready = (spec: LinkSpec, k: number) =>
      (spec.born[k * 2] as number) + (spec.born[k * 2 + 1] as number);
    const perTrunk = 1 + Math.round(pulseShare * 4);
    if (motif === "money") {
      // Paid out from the hub, every payment crossing in step, so each lands with the rest.
      const c = gold.clone().multiplyScalar(2.2);
      trunk.forEach((_, k) => {
        push(trunkSpec, k, false, c, inStep, 1, scale * 1.4, ready(trunkSpec, k));
      });
      local.forEach((_, k) => {
        if (own() < pulseShare * 0.5)
          push(localSpec, k, false, c, inStep, 1, scale * 1.2, ready(localSpec, k));
      });
    } else if (motif === "freight") {
      // Convoys of loads, one each way on every trunk; on the system shape, steady streams fall
      // in from the belt.
      const load = tone("#ffb35c", 2);
      trunk.forEach((l, k) => {
        if (l.stream) {
          for (let j = 0; j < 6; j++)
            push(
              trunkSpec,
              k,
              false,
              load,
              (own() * 0.1 + j / 6) % 1,
              1,
              scale * 1.2,
              ready(trunkSpec, k),
            );
          return;
        }
        for (const back of [false, true]) {
          const p0 = own();
          for (let j = 0; j < 4; j++)
            push(
              trunkSpec,
              k,
              back,
              load,
              (p0 + j * 0.018) % 1,
              0.6,
              scale * 1.6,
              ready(trunkSpec, k),
            );
        }
      });
      local.forEach((_, k) => {
        if (own() < pulseShare * 0.3)
          push(
            localSpec,
            k,
            own() < 0.5,
            load.clone().multiplyScalar(0.7),
            own(),
            0.5 + own() * 0.5,
            scale * 1.2,
            ready(localSpec, k),
          );
      });
    } else if (motif === "care") {
      // Help goes out from the carer, and word comes back.
      const out = warm.clone().multiplyScalar(2);
      const back = accent.clone().lerp(white, 0.4).multiplyScalar(1.8);
      local.forEach((_, k) => {
        if (own() < pulseShare * 0.4) {
          push(localSpec, k, false, out, own(), 0.5 + own(), scale, ready(localSpec, k));
          push(localSpec, k, true, back, own(), 0.5 + own(), scale, ready(localSpec, k));
        }
      });
      trunk.forEach((_, k) => {
        for (let j = 0; j < perTrunk; j++)
          push(
            trunkSpec,
            k,
            j % 2 === 1,
            j % 2 ? back : out,
            own(),
            0.5 + own(),
            scale,
            ready(trunkSpec, k),
          );
      });
    } else if (motif === "alert") {
      // The alert runs out ahead in red; the answer follows it out once it is ready.
      const red = alarm.clone().multiplyScalar(2.4);
      trunk.forEach((l, k) => {
        const a0 = Math.max(ready(trunkSpec, k), alarmAt[l.a] as number);
        for (let j = 0; j < 2; j++)
          push(
            trunkSpec,
            k,
            false,
            red,
            own(),
            1 + own() * 0.5,
            scale * 1.2,
            a0,
            turnAt[l.b] as number,
          );
        for (let j = 0; j < perTrunk; j++)
          push(trunkSpec, k, false, hot, own(), 0.5 + own(), scale, turnAt[l.a] as number);
      });
      local.forEach((l, k) => {
        if (own() < pulseShare * 0.25)
          push(localSpec, k, false, hot, own(), 0.5 + own(), scale, turnAt[l.a] as number);
      });
    } else if (motif === "upgrade") {
      // The same traffic, in the old colour until its link turns, then the new.
      const was = old.clone().multiplyScalar(1.8);
      for (const [spec, list, many] of [
        [trunkSpec, trunk, perTrunk],
        [localSpec, local, 0],
      ] as const) {
        list.forEach((l, k) => {
          const count = many || (own() < pulseShare * 0.3 ? 1 : 0);
          const at = Math.max(turnAt[l.a] as number, turnAt[l.b] as number);
          for (let j = 0; j < count; j++) {
            const ph = own();
            const sp = 0.5 + own();
            push(spec, k, j % 2 === 1, was, ph, sp, scale, ready(spec, k), at);
            push(spec, k, j % 2 === 1, hot, ph, sp, scale, at);
          }
        });
      }
    } else if (motif === "ticks") {
      // Each beacon's tick leaves it as a pulse of light, every beacon in step.
      trunk.forEach((_, k) => {
        push(trunkSpec, k, false, hot, inStep, 1, scale, ready(trunkSpec, k));
        push(trunkSpec, k, true, hot, inStep, 1, scale, ready(trunkSpec, k));
      });
      local.forEach((_, k) => {
        push(localSpec, k, true, hot, inStep, 1, scale * 0.8, ready(localSpec, k));
      });
    } else if (motif === "sensing") {
      // Measurements flow in: from each station to its hub, and from the hubs on toward the first.
      const c = cyan.clone().multiplyScalar(2);
      trunk.forEach((_, k) => {
        for (let j = 0; j < perTrunk; j++)
          push(trunkSpec, k, true, c, own(), 0.5 + own(), scale, ready(trunkSpec, k));
      });
      local.forEach((_, k) => {
        if (own() < pulseShare * 0.5)
          push(localSpec, k, true, c, own(), 0.5 + own(), scale * 0.9, ready(localSpec, k));
      });
    } else if (motif === "relay") {
      // Airliners in a stream each way along every route, a fifth of the route apart. A tanker
      // leaves the base at the route's start and flies one fifth of the way alongside, five times
      // as fast along its short stretch as round the whole loop, so every tanker run meets one
      // airliner and flies with it before it peels away.
      const plane = white.clone().multiplyScalar(2.2);
      const tanker = warm.clone().multiplyScalar(2.2);
      const K = 5;
      const span = 1 / K;
      const s0 = 0.06;
      const p0 = new T.Vector3();
      const p1 = new T.Vector3();
      /** A point on a trunk's arc, as the flow shader draws it (the arc bowed out from the centre). */
      const onRoute = (k: number, s: number, out: THREE.Vector3) => {
        e1.fromArray(trunkSpec.from, k * 3);
        e2.fromArray(trunkSpec.to, k * 3);
        const lift = trunkSpec.link[k * 3] as number;
        const r = mix(e1.length(), e2.length(), s) + lift * 4 * s * (1 - s);
        return out
          .copy(e1)
          .lerp(e2, s)
          .normalize()
          .multiplyScalar(r * 1.003);
      };
      trunk.forEach((_, k) => {
        const lift = trunkSpec.link[k * 3] as number;
        for (const back of [false, true]) {
          const psi = own();
          for (let j = 0; j < K; j++)
            push(
              trunkSpec,
              k,
              back,
              plane,
              (s0 + (psi + j) * span) % 1,
              1,
              scale * 1.3,
              ready(trunkSpec, k),
            );
          onRoute(k, back ? 1 - s0 : s0, p0);
          onRoute(k, back ? 1 - s0 - span : s0 + span, p1);
          pushAt(
            p0.toArray(),
            p1.toArray(),
            lift * span * span,
            tanker,
            psi,
            K,
            scale * 1.1,
            ready(trunkSpec, k),
            9,
          );
        }
      });
    } else if (motif === "clocks") {
      // Nothing travels to the centre until a review is done; then its answer flies in.
      trunk.forEach((l, k) => {
        if (!l.lead) return;
        const end = review[owner[l.b] as number]?.[1] ?? 9;
        for (let j = 0; j < 2; j++)
          push(trunkSpec, k, true, hot, own(), 0.7 + own() * 0.6, scale * 1.3, end);
      });
      local.forEach((_, k) => {
        if (own() < pulseShare * 0.3)
          push(localSpec, k, own() < 0.5, hot, own(), 0.5 + own(), scale, ready(localSpec, k));
      });
    } else {
      // Data (and unlock and results): both ways, from a link's drawing on; a failed result's
      // traffic stops. Round one centre, what flows back (measurements, reports) runs cooler.
      const cool = cyan.clone().lerp(accent, 0.3).multiplyScalar(1.6);
      const end = (l: L) =>
        motif === "results" && !pass[l.b] ? (turnAt[l.b] as number) + 0.02 : 9;
      for (let k = 0; k < trunk.length; k++)
        for (let j = 0; j < perTrunk; j++) {
          const back = j % 2 === 1;
          push(
            trunkSpec,
            k,
            back,
            back && layout === "hub" ? cool : hot,
            rand(),
            0.5 + rand(),
            scale,
            ready(trunkSpec, k),
            end(trunk[k] as L),
          );
        }
      for (let k = 0; k < local.length; k++)
        if (rand() < pulseShare * 0.3)
          push(
            localSpec,
            k,
            false,
            hot,
            rand(),
            0.5 + rand(),
            scale,
            ready(localSpec, k),
            end(local[k] as L),
          );
    }
    return makeFlow(
      ctx,
      {
        from: new Float32Array(from),
        to: new Float32Array(to),
        flow: new Float32Array(flow),
        window: new Float32Array(win),
        colour: new Float32Array(col),
      },
      {
        rate: flowRate,
        sphere: sphere || shape === "system",
        min: 1.5,
        max: 10,
        fade: 0.03,
      },
    );
  })();

  // Nodes: hubs brighter and larger.
  const nodeGrow = new Float32Array(n * 2);
  const nodeCol = new Float32Array(n * 3);
  const nodeTurn = new Float32Array(n * 2).fill(-1);
  const nodeTurnCol = new Float32Array(n * 3);
  const c0 = new T.Color();
  const c1 = new T.Color();
  const future = accent.clone().lerp(tone("#e2dcff"), 0.6);
  const rock = tone("#d9d0c2").lerp(accent, 0.25);
  for (let i = 0; i < n; i++) {
    nodeGrow[i * 2] = born[i] as number;
    nodeGrow[i * 2 + 1] = 0.02;
    const isHub = first[owner[i] as number] === i;
    c0.copy(accent)
      .lerp(white, isHub ? 0.55 : rand() * 0.35)
      .multiplyScalar(isHub ? 2.4 : 1.2);
    c1.copy(c0);
    if (layout === "rings" && (owner[i] as number) >= seatsA) {
      // The second circle speaks for people not yet born: a paler light.
      c0.copy(future).multiplyScalar(isHub ? 2.2 : 0.9);
      c1.copy(c0);
    }
    if (neo && owner[i] === 0 && !isHub) c0.copy(rock).multiplyScalar(1.4);
    if (motif === "care" && carer[i])
      c0.copy(warm)
        .lerp(white, isHub ? 0.4 : 0.15)
        .multiplyScalar(isHub ? 2.2 : 1.4);
    if (motif === "ticks") c0.lerp(white, 0.4).multiplyScalar(1.3);
    if (motif === "alert") {
      c1.copy(c0).lerp(white, 0.3).multiplyScalar(1.35);
      c0.multiplyScalar(0.7);
    } else if (motif === "upgrade") {
      c0.copy(old)
        .lerp(white, isHub ? 0.4 : 0.1)
        .multiplyScalar(isHub ? 2 : 1.1);
    } else if (motif === "results") {
      c1.copy(
        pass[i]
          ? accent
              .clone()
              .lerp(white, 0.3)
              .multiplyScalar(isHub ? 2.6 : 1.8)
          : tone("#c2553c", 0.35),
      );
      c0.copy(pending).multiplyScalar(isHub ? 1.8 : 1);
    } else if (layout === "swarm") c1.copy(c0).lerp(white, 0.35).multiplyScalar(1.3);
    nodeCol.set([c0.r, c0.g, c0.b], i * 3);
    if ((turnAt[i] as number) >= 0) {
      nodeTurn.set([turnAt[i] as number, 0.025], i * 2);
      nodeTurnCol.set([c1.r, c1.g, c1.b], i * 3);
    }
  }
  const nodeSize = shape === "system" ? 0.022 : shape === "flat" ? 0.006 : 0.012;
  // A far crowd of thousands fades toward a haze instead of a white blot (a few dozen nodes keep
  // their full light); each node flares as it joins.
  const haze = neo ? 0.85 : Math.max(0.4, Math.min(1, 1.15 - n / 3000));
  const nodes = makeGlows(ctx, clock, {
    position: pos,
    grow: nodeGrow,
    colour: nodeCol,
    size: nodeSize,
    scale: neo ? nodeScale : undefined,
    min: 1.6,
    max: 18,
    twinkle: motif === "sensing" ? 0.85 : motif === "ticks" ? 0 : 0.35,
    flare: 0.7,
    haze,
    turn: turning
      ? { at: nodeTurn, colour: nodeTurnCol, flare: layout === "swarm" ? 1.4 : 0.8 }
      : undefined,
  });
  // Hubs as large as their clusters: a few great ones and many small, as networks grow.
  const hubPos = new Float32Array(C * 3);
  const hubGrow = new Float32Array(C * 2);
  const hubScale = new Float32Array(C);
  const hubCol = new Float32Array(C * 3);
  const hubTurnAt = new Float32Array(C * 2).fill(-1);
  const hubTurnCol = new Float32Array(C * 3);
  const hubBase = accent.clone().lerp(white, 0.4).multiplyScalar(1.6);
  const locked = tone("#8c7a64", 0.9);
  for (let c = 0; c < C; c++) {
    hubPos.set(pos.subarray(hub(c) * 3, hub(c) * 3 + 3), c * 3);
    hubGrow.set([born[hub(c)] as number, 0.04], c * 2);
    hubScale[c] = neo ? 1 : 0.55 + 0.9 * Math.sqrt((sizes[c] as number) / maxSize);
    c0.copy(hubBase);
    c1.copy(hubBase).lerp(white, 0.3).multiplyScalar(1.3);
    if (layout === "rings" && c >= seatsA) {
      c0.copy(future).lerp(white, 0.3).multiplyScalar(1.5);
      c1.copy(c0);
    }
    if (motif === "money") c0.lerp(gold, 0.5);
    if (motif === "freight" || motif === "care" || motif === "relay") c0.lerp(warm, 0.4);
    if (motif === "ticks") c0.lerp(white, 0.5);
    if (motif === "unlock") {
      // Locked from the start, opening in the record's colour.
      hubGrow.set([0.02 + 0.004 * c, 0.03], c * 2);
      c1.copy(hubBase).multiplyScalar(1.2);
      c0.copy(locked);
    } else if (motif === "upgrade") {
      c1.copy(hubBase);
      c0.copy(old).lerp(white, 0.3).multiplyScalar(1.4);
    } else if (motif === "alert") {
      c1.copy(hubBase).lerp(white, 0.3).multiplyScalar(1.2);
      c0.multiplyScalar(0.7);
    } else if (motif === "results") {
      const ok = pass[hub(c)];
      c1.copy(ok ? hubBase.clone().multiplyScalar(1.4) : tone("#c2553c", 0.4));
      c0.copy(pending).multiplyScalar(1.4);
      // The one design that passes all the way becomes the plant: the largest light at the end.
      if (layout === "tree" && ok && !parentOf.includes(c) && c > 0) hubScale[c] = 2;
    } else if (motif === "clocks") {
      c1.copy(c === 0 ? white.clone().lerp(accent, 0.3).multiplyScalar(2.2) : tone("#e8fff4", 1.5));
    }
    hubCol.set([c0.r, c0.g, c0.b], c * 3);
    if ((hubTurn[c] as number) >= 0) {
      hubTurnAt.set([hubTurn[c] as number, 0.03], c * 2);
      hubTurnCol.set([c1.r, c1.g, c1.b], c * 3);
    }
  }
  const hubs = makeGlows(ctx, clock, {
    position: hubPos,
    grow: hubGrow,
    colour: hubCol,
    size: nodeSize * 3.5,
    scale: hubScale,
    min: 3,
    max: 60,
    twinkle: motif === "ticks" ? 0 : 0.2,
    flare: 0.6,
    turn: hubsTurning
      ? {
          at: hubTurnAt,
          colour: hubTurnCol,
          flare: motif === "unlock" || motif === "clocks" ? 1.2 : 0.8,
        }
      : undefined,
  });

  const web = new T.Group();
  for (const s of linkSets) web.add(s.lines);
  web.add(packets.points, nodes.points, hubs.points);
  const extras: { update(time: number, px: number, t: number): void; dispose(): void }[] = [];
  const glowsExtra = (g: Glows) => {
    web.add(g.points);
    extras.push({ update: (_t, px) => g.update(px), dispose: () => g.dispose() });
  };

  if (motif === "upgrade") {
    // Each node gains a sleeve, a soft ring of light round it, as the wave passes.
    const grow = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) grow.set([(turnAt[i] as number) + 0.01, 0.03], i * 2);
    glowsExtra(
      makeGlows(ctx, clock, {
        position: pos,
        grow,
        colour: accent.clone().lerp(white, 0.2).multiplyScalar(0.45),
        size: nodeSize * 2.6,
        min: 3,
        max: 26,
        twinkle: 0.15,
        flare: 0.6,
        haze,
      }),
    );
  }
  if (motif === "alert") {
    // The alert: red over each node from when it arrives until the answer reaches it.
    const m = n + C;
    const at = new Float32Array(m * 3);
    const grow = new Float32Array(m * 2);
    const scale = new Float32Array(m);
    const off = new Float32Array(m * 2);
    for (let i = 0; i < m; i++) {
      const k = i < n ? i : hub(i - n);
      at.set(pos.subarray(k * 3, k * 3 + 3), i * 3);
      grow.set([alarmAt[k] as number, 0.02], i * 2);
      off.set([turnAt[k] as number, 0.04], i * 2);
      scale[i] = i < n ? 1.3 : 3.5 * (hubScale[i - n] as number);
    }
    glowsExtra(
      makeGlows(ctx, clock, {
        position: at,
        grow,
        colour: alarm.clone().multiplyScalar(1.8),
        size: nodeSize,
        scale,
        min: 1.8,
        max: 40,
        twinkle: 0.5,
        flare: 0.9,
        haze,
        turn: { at: off, colour: new T.Color(0, 0, 0), flare: 0 },
      }),
    );
  }
  if (motif === "ticks" && shape === "system") {
    // A ship between Earth's and Mars's orbits takes the four nearest beacons' ticks and fixes its
    // place from them.
    const e = centres[0] as THREE.Vector3;
    const a = Math.atan2(e.z, e.x) + 0.8;
    const ship = new T.Vector3(Math.cos(a) * auScene(1.25), 0.18, Math.sin(a) * auScene(1.25));
    const order = Array.from({ length: n }, (_, i) => i).sort(
      (x, y) => nodeAt(x).distanceTo(ship) - nodeAt(y).distanceTo(ship),
    );
    const four = order.slice(0, Math.min(4, n));
    // A beacon must be ticking before the ship can hear it.
    const heard = four.map((i, k) =>
      Math.min(0.86, Math.max(0.5 + 0.06 * k, (born[i] as number) + 0.03)),
    );
    const fixAt = Math.min(0.94, Math.max(0.78, ...heard.map((h) => h + 0.08)));
    const spec: LinkSpec = {
      from: new Float32Array(four.flatMap((i) => nodeAt(i).toArray())),
      to: new Float32Array(four.flatMap(() => ship.toArray())),
      link: new Float32Array(four.flatMap((_, k) => [0.2, k * 0.27, 0.9])),
      born: new Float32Array(heard.flatMap((h) => [h, 0.06])),
      segments: four.map(() => 28),
    };
    const fixLinks = makeLinks(ctx, spec, {
      line: white.clone().lerp(accent, 0.4).multiplyScalar(0.5),
      pulse: white.clone().multiplyScalar(1.6),
      pulses: 0,
      flash: 1,
      sphere: true,
    });
    web.add(fixLinks.lines);
    extras.push({
      update: (time, _px, t) => {
        fixLinks.uniforms.uClock.value = t;
        fixLinks.update(time);
      },
      dispose: () => fixLinks.dispose(),
    });
    glowsExtra(
      makeGlows(ctx, clock, {
        position: new Float32Array(ship.toArray()),
        grow: new Float32Array([0.38, 0.04]),
        colour: white.clone().lerp(accent, 0.5).multiplyScalar(1.2),
        size: nodeSize * 2.5,
        min: 3,
        max: 30,
        twinkle: 0,
        flare: 0.6,
        turn: {
          at: new Float32Array([fixAt, 0.04]),
          colour: white.clone().multiplyScalar(2.6),
          flare: 1.6,
        },
      }),
    );
  }
  if (beam) {
    // The beam: from a satellite high over the poleward side of the first continent (so the
    // camera, coming in from the equator side, sees it whole), a cone of light down onto the
    // ground, its edge a ring. It switches on just before the receivers under it light.
    const c = (centres[0] as THREE.Vector3).clone().normalize();
    const pole = new T.Vector3(0, 1, 0).addScaledVector(c, -c.y).normalize();
    if (c.y < 0) pole.negate();
    const apex = c.clone().multiplyScalar(1.75).addScaledVector(pole, 0.5);
    e1.set(0, 1, 0).cross(c).normalize();
    e2.copy(c).cross(e1).normalize();
    const rim = (k: number) => {
      const a = (Math.PI * 2 * k) / 72;
      return c
        .clone()
        .multiplyScalar(Math.cos(footprint))
        .addScaledVector(e1, Math.sin(footprint) * Math.cos(a))
        .addScaledVector(e2, Math.sin(footprint) * Math.sin(a))
        .normalize()
        .multiplyScalar(1.006);
    };
    const P: number[] = [];
    const H: number[] = [];
    const R: number[] = [];
    for (let k = 0; k < 72; k++) {
      const q0 = rim(k);
      const q1 = rim(k + 1);
      P.push(...apex.toArray(), ...q0.toArray(), ...q1.toArray());
      H.push(0, 1, 1);
      R.push(...q0.toArray(), ...q1.toArray());
    }
    const coneGeo = new T.BufferGeometry();
    coneGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(P), 3));
    coneGeo.setAttribute("aH", new T.BufferAttribute(new Float32Array(H), 1));
    const ringGeo = new T.BufferGeometry();
    ringGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(R), 3));
    ringGeo.setAttribute("aH", new T.BufferAttribute(new Float32Array(R.length / 3).fill(1), 1));
    const glow = white.clone().lerp(accent, 0.4);
    const coneU = { uOn: { value: 0 }, cBeam: { value: glow.clone().multiplyScalar(1.2) } };
    const ringU = { uOn: { value: 0 }, cBeam: { value: glow.clone().multiplyScalar(6) } };
    const mats = [coneU, ringU].map(
      (u) =>
        new T.ShaderMaterial({
          vertexShader: BEAM_VERT,
          fragmentShader: BEAM_FRAG,
          uniforms: u,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
        }),
    );
    const cone = new T.Mesh(coneGeo, mats[0]);
    const ring = new T.LineSegments(ringGeo, mats[1]);
    cone.frustumCulled = false;
    ring.frustumCulled = false;
    web.add(cone, ring);
    extras.push({
      update: (_time, _px, t) => {
        coneU.uOn.value = ramp(t, 0.14, 0.34);
        ringU.uOn.value = ramp(t, 0.26, 0.36) * (0.45 + 0.9 * (1 - ramp(t, 0.36, 0.56)));
      },
      dispose: () => {
        coneGeo.dispose();
        ringGeo.dispose();
        for (const m of mats) m.dispose();
      },
    });
    glowsExtra(
      makeGlows(ctx, clock, {
        position: new Float32Array(apex.toArray()),
        grow: new Float32Array([0.14, 0.04]),
        colour: white.clone().lerp(accent, 0.3).multiplyScalar(1.8),
        size: nodeSize * 3,
        min: 3,
        max: 22,
        twinkle: 0.2,
        flare: 0.8,
      }),
    );
  }
  if (motif === "clocks") {
    // A clock face round each reviewing agency.
    const segs = 48;
    const P: number[] = [];
    const ang: number[] = [];
    const winA: number[] = [];
    for (let c = 1; c < C; c++) {
      const h = nodeAt(hub(c)).clone();
      const [s, e] = review[c] as [number, number];
      for (const rr of [1, 1.14]) {
        const rad = (0.05 + 0.035 * Math.sqrt((sizes[c] as number) / maxSize)) * rr;
        for (let k = 0; k < segs; k++)
          for (const u of [k / segs, (k + 1) / segs]) {
            const th = Math.PI / 2 - u * Math.PI * 2;
            P.push(h.x + Math.cos(th) * rad, 0.006, h.z - Math.sin(th) * rad);
            ang.push(u);
            winA.push(born[hub(c)] as number, s, e);
          }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(new Float32Array(P), 3));
    geo.setAttribute("aAng", new T.BufferAttribute(new Float32Array(ang), 1));
    geo.setAttribute("aWin", new T.BufferAttribute(new Float32Array(winA), 3));
    const u = {
      uClock: { value: 0 },
      cRun: { value: accent.clone().lerp(white, 0.25).multiplyScalar(1.4) },
      cDone: { value: tone("#e8fff4", 0.9) },
    };
    const mat = new T.ShaderMaterial({
      vertexShader: GAUGE_VERT,
      fragmentShader: GAUGE_FRAG,
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const faces = new T.LineSegments(geo, mat);
    faces.frustumCulled = false;
    web.add(faces);
    extras.push({
      update: (_time, _px, t) => {
        u.uClock.value = t;
      },
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    });
  }

  // --- The setting --------------------------------------------------------------------------------
  const disposers: (() => void)[] = [];
  const sky = makeSky(ctx, 1);
  scene.add(sky.mesh);
  disposers.push(() => sky.dispose());
  let earth: ReturnType<typeof makeEarth> | undefined;
  let spin: THREE.Object3D | undefined;
  const sunAt = new T.Vector3(-0.62, 0.18, -0.76).multiplyScalar(2e4);
  const camDir = new T.Vector3(0.38, 0.34, 0.86).normalize();
  let spinStart = 0;
  const updaters: ((time: number, px: number) => void)[] = [];
  if (shape === "globe") {
    earth = makeEarth(ctx, { sun: sunAt });
    scene.add(earth.group);
    spin = earth.group.children[0]?.children[0];
    (spin ?? earth.group).add(web);
    disposers.push(() => earth?.dispose());
    // Turn the globe so the first cluster faces the camera at the start.
    const tilt = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 0, 1),
      (23.44 * Math.PI) / 180,
    );
    const c0v = centres[0] as THREE.Vector3;
    let best = -2;
    for (let a = 0; a < Math.PI * 2; a += 0.01) {
      const w = c0v
        .clone()
        .applyAxisAngle(new T.Vector3(0, 1, 0), a)
        .applyQuaternion(tilt);
      const d = w.dot(camDir);
      if (d > best) {
        best = d;
        spinStart = a;
      }
    }
    if (layout === "orbits") {
      // Satellites on their orbits over the ground web, plane after plane launched, each orbit a
      // faint ring; they keep to the equator's tilt and do not turn with the ground.
      const frame = earth.group.children[0] ?? earth.group;
      const per = Math.max(6, Math.round(16 * ctx.detail));
      PLANES.forEach(([inc, node], k) => {
        const plane = new T.Group();
        plane.quaternion
          .setFromAxisAngle(new T.Vector3(0, 1, 0), (node * Math.PI) / 180)
          .multiply(
            new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), (inc * Math.PI) / 180),
          );
        const turner = new T.Group();
        plane.add(turner);
        const r = 1.09 + 0.012 * k;
        const at = new Float32Array(per * 3);
        const grow = new Float32Array(per * 2);
        const t0 = 0.06 + 0.07 * k;
        for (let i = 0; i < per; i++) {
          const a = (Math.PI * 2 * i) / per + k * 0.4;
          at.set([Math.cos(a) * r, 0, Math.sin(a) * r], i * 3);
          grow.set([t0 + 0.1 * (i / per), 0.03], i * 2);
        }
        const sats = makeGlows(ctx, clock, {
          position: at,
          grow,
          colour: white.clone().lerp(accent, 0.3).multiplyScalar(1.6),
          size: 0.008,
          min: 1.6,
          max: 8,
          twinkle: 0.5,
          flare: 0.8,
        });
        const ring = makeRing(ctx, r, "#8fb8e8", 0);
        turner.add(sats.points);
        plane.add(ring.line);
        frame.add(plane);
        const rate = 0.05 * (1 + 0.08 * k);
        extras.push({
          update: (time, px, t) => {
            turner.rotation.y = -time * rate;
            ring.opacity.value = 0.22 * ramp(t, t0, t0 + 0.12);
            sats.update(px);
          },
          dispose: () => {
            sats.dispose();
            ring.dispose();
          },
        });
      });
    }
  } else if (shape === "flat") {
    // Each cluster pulls land up under it (so none sits in the sea) and, once it starts to light,
    // a soft pool of the record's colour spreads on the ground beneath it. Rings, trees and grids
    // stand on a bare board instead of a map.
    const blobs = centres.map((c, i) => new T.Vector3(c.x, c.z, (spreads[i] as number) * 3 + 0.08));
    const starts = centres.map((_, i) => tStart[i] as number);
    while (blobs.length < 40) blobs.push(new T.Vector3(99, 99, 0));
    while (starts.length < 40) starts.push(99);
    const mapGeo = new T.PlaneGeometry(6, 6, 1, 1);
    mapGeo.rotateX(-Math.PI / 2);
    const mapU = {
      uBlobs: { value: blobs },
      uStart: { value: starts },
      uClock: { value: 0 },
      uShift: { value: new T.Vector2(((seed >>> 8) % 997) / 37, ((seed >>> 18) % 991) / 41) },
      uLand: { value: layout === "web" || layout === "hub" ? 1 : 0 },
      cAccent: { value: accent },
    };
    const mapMat = new T.ShaderMaterial({
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform vec3 uBlobs[40];
        uniform float uStart[40];
        uniform float uClock;
        uniform vec2 uShift;
        uniform float uLand;
        uniform vec3 cAccent;
        varying vec3 vW;
        ${NOISE}
        void main() {
          vec2 p = vW.xz;
          // A continent of the record's own outline: broad noise, raised toward the middle.
          float land = fbm(vec3(p * 1.6 + uShift, 1.0)) + 0.32 * (1.0 - smoothstep(0.6, 1.7, length(p * vec2(0.85, 1.2))));
          float pool = 0.0;
          for (int i = 0; i < 40; i++) {
            vec3 b = uBlobs[i];
            float d = length(p - b.xy) / max(b.z, 1e-3);
            land += 0.25 * (1.0 - smoothstep(0.3, 1.0, d));
            float lit = smoothstep(uStart[i] - 0.05, uStart[i] + 0.25, uClock);
            pool += lit * exp(-d * d * 4.0);
          }
          // A board is all ground, with no coast.
          float shore = mix(1.0, smoothstep(0.6, 0.62, land), uLand);
          float coast = uLand * (1.0 - smoothstep(0.0, 0.012, abs(land - 0.61)));
          vec2 g = abs(fract(p * 10.0 + 0.5) - 0.5) / fwidth(p * 10.0);
          float grid = 1.0 - smoothstep(0.0, 1.2, min(g.x, g.y));
          vec3 sea = vec3(0.004, 0.008, 0.02);
          // A board is evenly lit, a little brighter than the land on average, with less grain.
          vec3 ground = vec3(0.014, 0.017, 0.024) * (mix(1.1, 0.7, uLand) + 0.6 * fbm(vec3(p * 9.0 + uShift, 2.0)) * mix(0.4, 1.0, uLand));
          vec3 c = mix(sea, ground, shore);
          pool = min(pool, 1.0);
          c += cAccent * coast * (0.06 + 0.08 * pool) + vec3(0.25, 0.35, 0.6) * grid * mix(0.03, 0.018, uLand) * (1.0 - shore * 0.5);
          c += cAccent * pool * 0.018 * (0.5 + 0.5 * shore);
          float edge = 1.0 - smoothstep(1.6, 2.8, length(p));
          gl_FragColor = vec4(c * edge, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: mapU,
    });
    const mapMesh = new T.Mesh(mapGeo, mapMat);
    scene.add(mapMesh);
    disposers.push(() => {
      mapGeo.dispose();
      mapMat.dispose();
    });
    updaters.push(() => {
      mapU.uClock.value = clock.uBuilt.value;
    });
    scene.add(web);
  } else {
    const sun = makeSun(ctx, 0.2);
    scene.add(sun.group);
    disposers.push(() => sun.dispose());
    updaters.push((time) => sun.update(time, camera));
    for (const a of [0.39, 0.72, 1, 1.52]) {
      const ring = makeRing(ctx, auScene(a), "#8fa3c8", 0.18);
      scene.add(ring.line);
      disposers.push(() => ring.dispose());
    }
    const belt = makeOrbiters(ctx, {
      count: Math.round(6000 * ctx.detail),
      rMin: auScene(2.15),
      rMax: auScene(3.3),
      tilt: 0.12,
      colour: "#b8a890",
      size: 0.012,
      speed: 0.004,
      ref: auScene(2.7),
      seed: 23,
      gain: 0.5,
    });
    belt.built.value = 1;
    scene.add(belt.points);
    disposers.push(() => belt.dispose());
    const sunPos = new T.Vector3();
    for (const b of sysBodies) {
      if (b.name === "earth") {
        const e = makeEarth(ctx, { sun: sunPos });
        e.group.scale.setScalar(b.r);
        e.group.position.copy(b.at);
        scene.add(e.group);
        disposers.push(() => e.dispose());
        updaters.push((time) => e.update(time, camera));
      } else if (b.name === "moon" || b.name === "mercury") {
        const r = makeRock(ctx, `${b.name}.jpg` as "moon.jpg" | "mercury.jpg", b.r, sunPos);
        r.mesh.position.copy(b.at);
        scene.add(r.mesh);
        disposers.push(() => r.dispose());
      } else {
        const geo = new T.SphereGeometry(b.r, 48, 24);
        const look =
          b.name === "mars"
            ? { a: "#b5552e", b: "#5e2a18", bands: 0, caps: 1 }
            : b.name === "venus"
              ? { a: "#e8d3a2", b: "#c9a66b", bands: 1, caps: 0 }
              : { a: "#8a8178", b: "#4e4842", bands: 0, caps: 0 };
        const u = {
          cA: { value: new T.Color(look.a) },
          cB: { value: new T.Color(look.b) },
          uBands: { value: look.bands },
          uCaps: { value: look.caps },
          uCam: { value: new T.Vector3() },
        };
        const mat = new T.ShaderMaterial({
          vertexShader: WORLD_VERT,
          fragmentShader: WORLD_FRAG,
          uniforms: u,
        });
        const mesh = new T.Mesh(geo, mat);
        mesh.position.copy(b.at);
        // Each turns slowly on its own axis, Venus backwards.
        const turnRate = b.name === "venus" ? -0.01 : 0.03;
        updaters.push((time) => {
          mesh.rotation.y = time * turnRate;
          camera.getWorldPosition(u.uCam.value);
        });
        scene.add(mesh);
        disposers.push(() => {
          geo.dispose();
          mat.dispose();
        });
      }
    }
    scene.add(web);
  }

  // --- The camera ---------------------------------------------------------------------------------
  const tiltQ = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(0, 0, 1),
    (23.44 * Math.PI) / 180,
  );
  // A motif's own changes are the motion to watch, so the globe turns less under them.
  const spinBy = motif === "data" ? 2.4 : 1.4;
  const turn = (p: number) => spinStart + ramp(p, 0, 1) * spinBy;
  // The record's own swing: which way the camera turns as it pulls back, and from where.
  const camRand = rng(seed ^ 0x5bd1e995);
  const swing = camRand() < 0.5 ? -1 : 1;
  const azFlat = 0.95 + (camRand() - 0.5) * 1.6;
  // A swarm's story is the ring, so the camera starts on its first group rather than on Earth.
  const e0 = centres[layout === "swarm" ? 1 : 0] as THREE.Vector3;
  const azSystem = Math.atan2(e0.z, e0.x) + swing * (0.3 + 0.3 * camRand());
  const yAxis = new T.Vector3(0, 1, 0);
  const axis = yAxis.clone().applyQuaternion(tiltQ);
  const w0 = new T.Vector3();
  const east = new T.Vector3();
  const north = new T.Vector3();
  const dir = new T.Vector3();
  const tgt = new T.Vector3();
  const cam = new T.Vector3();
  const pose = (p: number): View => {
    const k = ramp(p, 0, 0.8);
    if (shape === "globe") {
      w0.copy(e0).applyAxisAngle(yAxis, turn(p)).applyQuaternion(tiltQ);
      // Close: above the first cluster, on its equator side, looking across it toward the pole so
      // the curve of the Earth shows beyond it; far: the whole night side. The camera pulls back
      // on a sphere round the Earth's centre whose radius grows from the close view's, so however
      // far the start city is from the night side's middle it never passes through the planet.
      east.crossVectors(axis, w0).normalize();
      north.crossVectors(w0, east);
      const hemi = w0.dot(axis) >= 0 ? 1 : -1;
      cam
        .copy(w0)
        .multiplyScalar(1.2)
        .addScaledVector(north, -0.18 * hemi)
        .addScaledVector(east, 0.08 * swing);
      const r0 = cam.length();
      dir.copy(cam).divideScalar(r0).lerp(camDir, k).normalize();
      cam.copy(dir).multiplyScalar(logMix(r0, 3.9, k));
      tgt.copy(w0).multiplyScalar(1 - k);
      // Zoom limits as shares of the distance (always below and above it: a limit that clamps the
      // camera every frame keeps the scene from ever settling), and never close enough to enter
      // the planet.
      const dist = cam.distanceTo(tgt);
      return {
        position: [cam.x, cam.y, cam.z],
        target: [tgt.x, tgt.y, tgt.z],
        near: Math.min(dist * 0.9, Math.max(dist * 0.3, 1.08 - tgt.length())),
        far: dist * 3,
      };
    }
    const target: V3 = [e0.x * (1 - k), 0, e0.z * (1 - k)];
    const turnBy = swing * 0.75 * ramp(p, 0, 1);
    if (shape === "flat")
      return orbitView(target, logMix(0.3, 3.1, k), azFlat + turnBy, mix(0.38, 0.95, k), 0.15, 3);
    return orbitView(target, logMix(1.2, 21, k), azSystem + turnBy, mix(0.32, 0.85, k), 0.1, 3);
  };

  // Money and ticks pulse every node in step: as the payments land, as the beacons tick.
  const beat = (time: number) => {
    const s = (inStep + time * flowRate) % 1;
    if (motif === "money") return ramp(s, 0.8, 0.9) * (1 - ramp(s, 0.92, 1));
    // A tick flashes as its pulse leaves the beacon, at the start of the pulse's run.
    if (motif === "ticks") return Math.max(0, 1 - s * 10) ** 2;
    return 0;
  };

  const size = new T.Vector2();
  return {
    view: pose(0),
    beats: storyBeats(ctx),
    pose,
    update(time, _dt, p) {
      renderer.getSize(size);
      const px = size.y * renderer.getPixelRatio();
      const t = mix(0.05, 1.06, p);
      clock.uBuilt.value = t;
      clock.uTime.value = time;
      for (const s of linkSets) {
        s.uniforms.uClock.value = t;
        s.update(time);
      }
      packets.uniforms.uClock.value = t;
      packets.update(time, px);
      if (motif === "money" || motif === "ticks") {
        const b = time > 0 ? beat(time) : 0;
        nodes.uniforms.uGain.value = 1 + (motif === "ticks" ? 1.4 : 0.7) * b;
        hubs.uniforms.uGain.value = 1 + (motif === "ticks" ? 1 : 0.5) * b;
      }
      nodes.update(px);
      hubs.update(px);
      for (const x of extras) x.update(time, px, t);
      if (earth) {
        earth.update(time, camera);
        if (spin) spin.rotation.y = turn(p);
      }
      for (const u of updaters) u(time, px);
    },
    dispose() {
      for (const d of disposers) d();
      for (const s of linkSets) s.dispose();
      for (const x of extras) x.dispose();
      packets.dispose();
      nodes.dispose();
      hubs.dispose();
    },
  };
};

export default network;
