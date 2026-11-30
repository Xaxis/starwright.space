/**
 * Earth from orbit, changed by the climb. The story opens low over one region (`look`) as it is
 * today, with the first real unit of the change marked in the record's colour, then pulls back to
 * the whole planet at the params' end state:
 *
 * - solar: the sunniest deserts filling with panel fields, glinting by day and glowing at dusk;
 * - grid: lines of light between the continents, power pulsing from the deserts to the cities;
 * - lights: city lights by night, and new lights where villages join the grid;
 * - ice: sea ice and caps spreading back from the poles;
 * - green: dry and cleared land turning to forest and grassland;
 * - rings: an orbital ring of industry over the equator, its arc built round, tethered to the ground;
 * - reefs: the shallows along tropical coasts, bleached white today, turning back to colour;
 * - desal: plants on desert coasts, their water piped inland to farms that turn green;
 * - ships: ships on the main sea lanes, their smoky wakes giving way to clean ones;
 * - heat: the heat each city releases, a glow from deep red to white, with flux towers marked;
 * - veil: a thin bright veil high in the air, spreading from the region round the latitudes and
 *   then toward the poles, brightest where sunlight glances through it near the limb;
 * - sites: archive (a vault in the Arctic ice, its copies drawn out to sites round the world and
 *   one beamed off toward the Moon) or dawn (three desert data centres a third of the world apart,
 *   each lighting as dawn reaches it and dimming at dusk, while the Earth turns once under a
 *   camera held to the Sun);
 * - act: what the story does over the look. offload: heavy work leaving each city for the ring
 *   in orbit, the city's light dimming as a line rises from it and work flows up, its hottest heat
 *   fading back toward red; shares: each country's share of the heat budget (the land nearest its
 *   seat) lit in turn; traffic: each city's streets carrying moving light; storm: a solar storm's
 *   aurora flaring round both magnetic poles and spreading toward the equator, the grid's
 *   substations surging and holding; corridors: parcels round the region turning green and
 *   joining, then reserves along the world's wildlife corridors lighting and the corridors
 *   drawing through them; spine: one cold line along the sea floor, then the rest in turn, a ring
 *   linking the continents; capital: money from the finance centres reaching each sunny desert
 *   ahead of its panels, the flow thickening; fields: today's farmland, 44 percent of habitable
 *   land, crops in the great farming regions and pasture elsewhere, given back to forest and grass
 *   as the green share grows (pasture first, then the crop regions from their edges in), the fields
 *   left growing greener as yields rise;
 * - look: the region the story starts on (villages: central Africa at night, where most of the
 *   new lights arrive).
 *
 * Units are Earth radii. Earth turns slowly and the camera rides with it, so the region stays in
 * view while day and night sweep across it. Records that share a look still differ: a seed made
 * of the params and the story moves the opening view a few degrees, turns the Sun a little and
 * picks which way the camera swings as it pulls back.
 */
import type * as THREE from "three";
import { lin, makeEarth, map } from "../lib/bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../lib/glsl.ts";
import { rng } from "../lib/particles.ts";
import {
  choice,
  grow,
  ll,
  makeBackdrop,
  mix,
  pixelScale,
  ramp,
  share,
  storyBeats,
} from "../lib/space/kit.ts";
import { makeDots } from "../lib/space/points.ts";
import { makeRibbons, type Ribbons } from "../lib/space/ribbons.ts";
import { makeFlow, makeGlows, makeLinks } from "../lib/systems/glow.ts";
import { makeClock } from "../lib/systems/grow.ts";
import type { Kind, KindContext, View } from "../types.ts";

type Look = "deserts" | "oceans" | "cities" | "poles" | "forests" | "farms" | "coasts" | "villages";
const LOOKS: readonly Look[] = [
  "deserts",
  "oceans",
  "cities",
  "poles",
  "forests",
  "farms",
  "coasts",
  "villages",
];

/** Each region: longitude, latitude, and how far round the Sun sits from it (degrees; 0 noon). */
const REGION: Record<Look, [number, number, number]> = {
  deserts: [14, 22, 55],
  oceans: [-32, 22, 40],
  cities: [16, 34, 118],
  poles: [-42, 70, 25],
  forests: [-60, -6, 35],
  farms: [-92, 40, 45],
  coasts: [42, 18, 45],
  villages: [22, 3, 140],
};

/** Grid hubs (longitude, latitude): the sunny deserts and the cities they serve. */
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

/** Land boxes (longitude, latitude ranges) mostly dark today, where new lights arrive. */
const NEW_LIGHTS: [number, number, number, number][] = [
  [-12, 10, 6, 15],
  [12, 40, -10, 12],
  [15, 34, -28, -12],
  [30, 45, 4, 14],
  [90, 105, 15, 25],
];

/**
 * Desalination on desert coasts: where a plant stands (longitude, latitude) and the farmland its
 * water reaches inland.
 */
const DESAL: [number, number, number, number][] = [
  [39.1, 21.6, 41.8, 23.3], // Jeddah, the Red Sea
  [49.7, 26.9, 47.3, 24.1], // Jubail to Al-Kharj
  [54.4, 24.4, 53.6, 22.9], // Abu Dhabi to Liwa
  [58.4, 23.6, 56.6, 22.4], // Muscat
  [44.9, 12.8, 44.2, 14.8], // Aden
  [43.1, 11.6, 41.8, 10.2], // Djibouti
  [37.2, 19.6, 34.8, 18.3], // Port Sudan
  [33.8, 27.2, 32.4, 25.4], // Hurghada
  [34.6, 31.7, 34.8, 30.4], // Ashkelon to the Negev
  [15.1, 32.4, 13.6, 30.6], // Misrata
  [0.6, 35.7, 1.4, 33.9], // Oran
  [-9.6, 30.4, -7.6, 30.8], // Agadir and the Souss
  [-16.0, 18.1, -13.8, 19.0], // Nouakchott
  [69.7, 22.5, 71.6, 24.3], // Kutch
  [14.5, -22.9, 16.8, -22.0], // Walvis Bay
  [-70.4, -23.6, -68.6, -23.0], // Antofagasta
  [-110.9, 27.9, -109.3, 29.6], // Guaymas to Sonora
  [115.8, -31.9, 118.0, -31.3], // Perth to the wheatbelt
  [137.6, -33.0, 139.0, -31.9], // Whyalla
];

/** The main sea lanes, as waypoints over water (longitude, latitude). */
const ROUTES: [number, number][][] = [
  // The Channel to New York.
  [
    [-5, 49],
    [-20, 47],
    [-40, 43],
    [-60, 41],
    [-73.5, 40.2],
  ],
  // The Mediterranean, Suez and the Indian Ocean to Singapore.
  [
    [-6, 35.9],
    [5, 37.5],
    [15, 36.5],
    [25, 34],
    [32.4, 31.6],
    [32.6, 29.8],
    [34.5, 27.5],
    [38.5, 21],
    [42.5, 14.5],
    [44, 12],
    [52, 12.5],
    [65, 10],
    [78, 6],
    [86, 5.8],
    [95, 6.2],
    [99, 3.5],
    [103.8, 1.2],
  ],
  // Singapore to Shanghai.
  [
    [103.8, 1.2],
    [108, 6],
    [112, 12],
    [114.5, 20],
    [118, 24],
    [122.5, 30.5],
  ],
  // Across the Pacific, Shanghai to Los Angeles.
  [
    [122.5, 30.5],
    [135, 32],
    [150, 36],
    [170, 40],
    [-170, 41],
    [-150, 40],
    [-135, 37],
    [-118.5, 33.4],
  ],
  // Panama to Los Angeles.
  [
    [-79.6, 8.6],
    [-87, 11],
    [-96, 14],
    [-106, 19],
    [-113.5, 25],
    [-118.5, 33.4],
  ],
  // Gibraltar to Panama, by the Caribbean.
  [
    [-6, 35.9],
    [-20, 31],
    [-40, 24],
    [-60, 18],
    [-70, 15],
    [-79.6, 9.4],
  ],
  // Round the Cape, Singapore to the Channel.
  [
    [103.8, 1.2],
    [95, -5],
    [80, -15],
    [60, -25],
    [45, -33],
    [30, -36],
    [18.5, -35.5],
    [10, -25],
    [5, -5],
    [-18, 10],
    [-19, 22],
    [-12, 38],
    [-8, 45],
    [-5, 49],
  ],
  // The Gulf to the Arabian Sea.
  [
    [51, 26.5],
    [55, 26.6],
    [57, 25.5],
    [60, 22],
    [62, 15],
    [65, 10],
  ],
  // Brazil to the Channel.
  [
    [-45, -24.5],
    [-36, -14],
    [-30, -2],
    [-24, 12],
    [-18, 28],
    [-12, 40],
    [-5, 49],
  ],
  // Australia to Japan.
  [
    [151.5, -33],
    [154, -24],
    [153, -12],
    [140, 5],
    [136, 20],
    [139.8, 34.8],
  ],
];

/** Large cities, where the heat census puts its flux towers (longitude, latitude). */
const CITIES: [number, number][] = [
  [-0.1, 51.5],
  [2.35, 48.9],
  [13.4, 52.5],
  [12.5, 41.9],
  [-3.7, 40.4],
  [31.2, 30.0],
  [29.0, 41.0],
  [37.6, 55.8],
  [3.4, 6.5],
  [36.8, -1.3],
  [28.0, -26.2],
  [46.7, 24.7],
  [51.4, 35.7],
  [72.9, 19.1],
  [77.2, 28.6],
  [88.4, 22.6],
  [90.4, 23.8],
  [100.5, 13.8],
  [103.8, 1.35],
  [106.8, -6.2],
  [116.4, 39.9],
  [121.5, 31.2],
  [113.3, 23.1],
  [127.0, 37.6],
  [139.7, 35.7],
  [151.2, -33.9],
  [-46.6, -23.5],
  [-58.4, -34.6],
  [-99.1, 19.4],
  [-74.0, 40.7],
  [-87.6, 41.9],
  [-118.2, 34.0],
  [-79.4, 43.7],
];

const OVERLAY_VERT = /* glsl */ `
${VERT_HEAD}
varying vec2 vUv;
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vObj = normalize(position);
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;

/**
 * Panel fields, forests and ice painted over Earth's own map, under its clouds. Panels fill the
 * sunniest deserts cell by cell (a third of a degree each), with gaps between fields; forests take
 * dry and cleared land patch by patch; ice spreads back from the poles with ragged edges.
 */
const OVERLAY_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform sampler2D uDay;
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform vec3 uCam;
uniform float uTime;
uniform float uGreen;
uniform float uIce;
uniform float uSolar;
uniform vec3 cPower;
uniform vec3 uHere;   // the region the story starts on: change begins there and spreads
uniform float uReefOn;
uniform float uReefs;    // share of the reefs alive again
uniform float uDesal;    // the desalination clock: farms green once their water arrives
uniform vec4 uFarms[20]; // each farm's direction, and when its water arrives
varying vec2 vUv;
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
${NOISE}
float blob(vec2 ll, vec2 c, vec2 r) {
  return 1.0 - smoothstep(0.55, 1.0, length((ll - c) / r));
}
// The sunniest deserts, as soft ellipses: centre and half-widths in degrees.
float sunny(vec2 ll) {
  float d = blob(ll, vec2(8.0, 23.0), vec2(22.0, 7.5));
  d = max(d, blob(ll, vec2(46.0, 22.5), vec2(9.0, 5.5)));
  d = max(d, blob(ll, vec2(128.0, -24.0), vec2(10.0, 5.0)));
  d = max(d, blob(ll, vec2(-69.6, -23.0), vec2(1.6, 4.0)));
  d = max(d, blob(ll, vec2(-112.0, 34.0), vec2(5.0, 3.0)));
  d = max(d, blob(ll, vec2(101.0, 41.5), vec2(9.0, 3.0)));
  d = max(d, blob(ll, vec2(20.0, -23.5), vec2(5.0, 4.0)));
  d = max(d, blob(ll, vec2(71.0, 26.5), vec2(3.0, 2.5)));
  return d;
}
#ifdef FIELDS
uniform float uFields;   // the share of farmland given back
uniform float uYield;    // how far yields have risen, 0 to 1
// The great farming regions, as soft ellipses: centre and half-widths in degrees.
float farmland(vec2 ll) {
  float d = blob(ll, vec2(-93.0, 41.0), vec2(13.0, 6.0));
  d = max(d, blob(ll, vec2(-101.0, 48.0), vec2(12.0, 4.0)));
  d = max(d, blob(ll, vec2(-61.0, -33.0), vec2(6.0, 5.0)));
  d = max(d, blob(ll, vec2(-50.0, -16.0), vec2(8.0, 6.0)));
  d = max(d, blob(ll, vec2(8.0, 49.0), vec2(14.0, 5.0)));
  d = max(d, blob(ll, vec2(36.0, 49.0), vec2(14.0, 4.5)));
  d = max(d, blob(ll, vec2(68.0, 52.0), vec2(10.0, 3.0)));
  d = max(d, blob(ll, vec2(80.0, 26.0), vec2(9.0, 4.5)));
  d = max(d, blob(ll, vec2(116.0, 35.0), vec2(5.0, 5.0)));
  d = max(d, blob(ll, vec2(113.0, 29.0), vec2(5.0, 3.0)));
  d = max(d, blob(ll, vec2(5.0, 12.0), vec2(18.0, 2.5)));
  d = max(d, blob(ll, vec2(145.0, -33.0), vec2(5.0, 4.0)));
  return d;
}
#endif
void main() {
  vec3 albedo = texture2D(uDay, vUv).rgb;
  vec2 ll = vec2(vUv.x * 360.0 - 180.0, vUv.y * 180.0 - 90.0);
  float land = step(0.06, albedo.r + albedo.g - albedo.b * 0.6);
  float n1 = vnoise(vObj * 70.0);
  float n2 = vnoise(vObj * 9.0);
  vec3 N = normalize(vN);
  vec3 L = normalize(uSun);
  vec3 V = normalize(uCam - vWorld);
  float mu = dot(N, L);
  // Panels: blocks a degree across, each a grid of fields, in parks that follow the sand; each
  // block is built once the share passes its own draw, the nearest to the region first.
  float sand = smoothstep(0.28, 0.5, albedo.r) * step(albedo.b * 1.15, albedo.r);
  float sun = sunny(ll) * land * sand;
  float park = smoothstep(0.3, 0.6, vnoise(vObj * 18.0));
  vec2 cell = floor(ll);
  vec2 inCell = fract(ll);
  float near = clamp(acos(clamp(dot(vObj, uHere), -1.0, 1.0)) / 1.2, 0.0, 1.0);
  float draw = mix(hash13(vec3(cell, 7.0)), near, 0.55);
  vec2 sub = fract(inCell * 5.0);
  float margin = step(0.05, sub.x) * step(sub.x, 0.95) * step(0.08, sub.y) * step(sub.y, 0.92);
  // A block fills row by row from its southern edge as the share passes its draw, rather than
  // appearing whole.
  float fill = clamp((uSolar * sun * mix(0.6, 1.0, park) - draw) * 14.0, 0.0, 1.0);
  float panel = step(inCell.y, fill) * step(0.001, fill) * mix(0.35, 1.0, margin) * step(0.001, uSolar);
  float rows = 0.8 + 0.2 * step(0.5, fract(inCell.y * 60.0));
  vec3 glass = vec3(0.006, 0.012, 0.035) * rows;
  vec3 H = normalize(L + V);
  float glint = pow(max(dot(N, H), 0.0), 220.0) * 2.5;
  float fres = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 3.0);
  // Forest takes dry and cleared land, never bare sand or the panel fields.
  float bright = albedo.r + albedo.g + albedo.b;
  float dry = smoothstep(0.005, 0.09, albedo.r - albedo.g * 0.92) * land * (1.0 - step(0.55, albedo.b));
  dry *= 1.0 - smoothstep(0.75, 1.05, bright);
  dry *= 1.0 - step(0.5, panel);
  float grown = mix(n1 * 0.45 + n2 * 0.55, 1.0 - near, 0.3);
  float cover = dry * smoothstep(1.0 - uGreen - 0.02, 1.0 - uGreen + 0.02, grown) * step(0.001, uGreen);
  vec3 forest = mix(vec3(0.018, 0.07, 0.02), vec3(0.06, 0.13, 0.03), n1);
  // Ice.
  float edge = (n2 - 0.5) * 9.0 + (n1 - 0.5) * 3.0;
  // Sea ice spreads over the water; on land only the high ice sheets thicken.
  float northLat = mix(80.0, 64.0, uIce);
  float southLat = mix(-68.0, -57.0, uIce);
  float ice = smoothstep(northLat - 1.5, northLat + 1.5, ll.y + edge);
  ice += smoothstep(-southLat - 1.5, -southLat + 1.5, -ll.y + edge);
  ice *= mix(1.0 - land, 1.0, step(mix(80.0, 70.0, uIce), abs(ll.y) + edge * 0.5));
  ice = clamp(ice, 0.0, 1.0) * step(0.001, uIce);
  vec3 iceCol = mix(vec3(0.62, 0.72, 0.82), vec3(0.88, 0.92, 0.96), n1);
  // Reefs: patches in the shallows along tropical coasts (water with land within about half a
  // degree), bleached white today, each turning back to colour once the share passes its draw.
  float reef = 0.0;
  vec3 reefCol = vec3(0.0);
  if (uReefOn > 0.5) {
    float shore = 0.0;
    for (int k = 0; k < 8; k++) {
      float t = float(k) * 0.7853982;
      vec3 s = texture2D(uDay, vUv + vec2(cos(t) / 360.0, sin(t) / 180.0) * 0.8).rgb;
      shore = max(shore, step(0.06, s.r + s.g - s.b * 0.6));
    }
    float tropic = 1.0 - smoothstep(24.0, 30.0, abs(ll.y));
    float patchy = smoothstep(0.3, 0.55, vnoise(vObj * 150.0)) * (0.7 + 0.3 * n1);
    reef = (1.0 - land) * shore * tropic * patchy;
    float rdraw = mix(hash13(vec3(floor(ll * 2.0), 3.0)), near, 0.55);
    float alive = smoothstep(rdraw - 0.03, rdraw + 0.03, uReefs);
    vec3 bleached = vec3(0.72, 0.76, 0.76);
    // Living shallows read turquoise from orbit, with the warm flecks of coral among them.
    vec3 healthy = mix(vec3(0.0, 0.5, 0.52), vec3(0.06, 0.66, 0.5), n1);
    healthy = mix(healthy, vec3(0.62, 0.34, 0.24), smoothstep(0.7, 0.9, vnoise(vObj * 420.0)) * 0.5);
    reefCol = mix(bleached, healthy, alive);
  }
  // Farms watered from the coast: centre-pivot circles spreading out from each pipeline's end.
  float farm = 0.0;
  if (uDesal > 0.0) {
    vec2 q = fract(ll * 2.0) - 0.5;
    float pivot = 1.0 - smoothstep(0.38, 0.46, length(q));
    for (int i = 0; i < 20; i++) {
      vec4 f = uFarms[i];
      float wet = clamp((uDesal - f.w) / 0.12, 0.0, 1.0);
      float deg = acos(clamp(dot(vObj, f.xyz), -1.0, 1.0)) * 57.29578;
      float r = 2.4 * sqrt(max(wet, 0.0));
      farm = max(farm, (1.0 - smoothstep(r * 0.65, r + 1e-3, deg)) * step(0.001, wet));
    }
    farm *= pivot * land * (1.0 - step(0.5, panel));
  }
  vec3 crop = mix(vec3(0.03, 0.12, 0.02), vec3(0.07, 0.19, 0.03), n1);
  vec3 col = mix(forest, iceCol, ice);
  col = mix(col, crop, farm);
  col = mix(col, reefCol, reef);
  float a = max(max(cover * 0.92, ice * 0.95), max(farm * 0.92, reef * 0.9));
#ifdef FIELDS
  // Farming takes some 44 percent of the world's habitable land, pasture most of it (the record's
  // own figures): two-degree blocks of habitable ground are farmed by draw, so that 44 percent of
  // it is, nearly all of it in the great crop regions and 0.38 of it elsewhere. The crop regions
  // are sown in strips, fields half a degree across; the rest is pasture, in parcels a degree
  // across.
  // The map's land test reads dark cropland as water, so habitable ground here is ground greener or
  // redder than it is blue, short of the sand, the ice and the far north and south.
  float soil = step(albedo.b * 1.3, max(albedo.r, albedo.g));
  float habitable = soil * (1.0 - sand) * (1.0 - ice) * (1.0 - step(0.5, panel));
  habitable *= 1.0 - smoothstep(58.0, 62.0, abs(ll.y));
  float cropland = smoothstep(0.15, 0.35, farmland(ll));
  float tilled = step(hash13(vec3(floor(ll * 0.5), 3.0)), mix(0.38, 0.95, cropland)) * habitable;
  float isCrop = step(0.5, cropland);
  float k = mix(1.0, 2.0, isCrop);
  vec2 fc = floor(ll * k);
  vec2 fq = fract(ll * k);
  float hedge = step(0.04, fq.x) * step(fq.x, 0.96) * step(0.04, fq.y) * step(fq.y, 0.96);
  float strips = 2.0 + floor(hash13(vec3(fc, 9.0)) * 3.0);
  float strip = step(0.5, fract(fq.x * strips));
  // Each gives way to forest and grass once the share passes its draw: pasture first, then the
  // cropland regions from their edges in, so the wild returns round the fields that stay.
  float h = hash13(vec3(fc, 11.0));
  float fdraw = mix(h * 0.6, 0.4 + 0.6 * mix(h, cropland, 0.5), isCrop);
  float gone = smoothstep(fdraw - 0.03, fdraw + 0.03, uFields);
  // Those still farmed grow greener as yields rise.
  vec3 grain = mix(vec3(0.3, 0.24, 0.08), vec3(0.1, 0.22, 0.04), strip);
  grain = mix(grain, grain * vec3(0.8, 1.2, 0.7) + vec3(0.0, 0.03, 0.0), uYield);
  vec3 graze = mix(vec3(0.17, 0.17, 0.07), vec3(0.21, 0.19, 0.09), n1);
  vec3 wild = mix(vec3(0.02, 0.065, 0.02), vec3(0.06, 0.1, 0.03), n1);
  float fieldA = tilled * hedge;
  col = mix(col, mix(mix(graze, grain, isCrop), wild, gone), fieldA);
  a = max(a, fieldA * 0.88);
#endif
  vec3 lit = col * (max(mu, 0.0) * 1.25 + 0.012);
  // Panels over the rest: dark glass, the Sun's glint, and a warm glow of delivered power at dusk.
  float dusk = 1.0 - smoothstep(-0.25, 0.2, mu);
  vec3 pv = glass * (max(mu, 0.0) * 1.25 + 0.02) + vec3(1.0, 0.9, 0.72) * glint * smoothstep(-0.05, 0.2, mu);
  pv += vec3(0.05, 0.1, 0.22) * fres * max(mu, 0.0);
  pv += cPower * dusk * (0.5 + 0.5 * sin(uTime * 1.2 + draw * 30.0)) * 0.35;
  lit = mix(lit, pv, panel);
  a = max(a, panel * 0.95);
  float cloud = smoothstep(0.15, 0.95, texture2D(uClouds, vUv + vec2(uTime * 0.0006, 0.0)).r) * 0.8;
  a *= 1.0 - cloud * 0.85;
  if (a < 0.003) discard;
  gl_FragColor = vec4(lit, a);
  ${FRAG_TAIL}
}`;

/** Curtains of aurora around the magnetic pole. */
const AURORA_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uTime;
uniform float uOn;
varying vec2 vUv;
${NOISE}
void main() {
  float a = vUv.x * 6.2831853;
  float band = vnoise(vec3(cos(a) * 3.0, sin(a) * 3.0, uTime * 0.15)) * 0.7 + vnoise(vec3(a * 9.0, 0.0, uTime * 0.4)) * 0.3;
  float folds = 0.75 + 0.25 * sin(a * 40.0 + band * 9.0 + uTime * 0.6);
  float h = vUv.y;
  float fade = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.25, 1.0, h));
  vec3 c = mix(vec3(0.1, 1.0, 0.45), vec3(0.75, 0.25, 1.0), smoothstep(0.35, 1.0, h));
  float k = fade * folds * smoothstep(0.2, 0.7, band) * uOn;
  gl_FragColor = vec4(c * k * 1.4, k);
  ${FRAG_TAIL}
}`;

/**
 * The heat each city releases, drawn from the night lights spread over about a degree (heat leaves
 * a city wider than its lights), from deep red to white; added only where the census has reached.
 */
const HEAT_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform sampler2D uNightMap;
uniform vec3 uSun;
uniform vec3 uHere;
uniform float uHeat;
#ifdef COOL
uniform float uCool;
#endif
#ifdef SHARES
uniform vec3 uSeats[30];
uniform float uSeatAt[30];
#endif
varying vec2 vUv;
varying vec3 vN;
varying vec3 vObj;
${NOISE}
void main() {
  float sum = texture2D(uNightMap, vUv).r * 2.0;
  for (int k = 0; k < 8; k++) {
    float t = float(k) * 0.7853982;
    vec2 o = vec2(cos(t) / 360.0, sin(t) / 180.0);
    sum += texture2D(uNightMap, vUv + o * 0.8).r;
    sum += texture2D(uNightMap, vUv + o * 1.8).r * 0.6;
  }
  float k = clamp(sum / 14.8 * 3.2, 0.0, 1.0);
  vec2 ll = vec2(vUv.x * 360.0 - 180.0, vUv.y * 180.0 - 90.0);
  float near = clamp(acos(clamp(dot(vObj, uHere), -1.0, 1.0)) / 1.4, 0.0, 1.0);
  float draw = mix(hash13(vec3(floor(ll / 3.0), 11.0)), near, 0.6);
#ifdef SHARES
  // Each country's share, the land nearer its seat than any other, lit in turn.
  float nearest = -2.0;
  for (int i = 0; i < 30; i++) {
    float d = dot(normalize(vObj), uSeats[i]);
    if (d > nearest) {
      nearest = d;
      draw = uSeatAt[i];
    }
  }
#endif
  float measured = smoothstep(draw - 0.025, draw + 0.025, uHeat);
  vec3 c = mix(vec3(0.2, 0.01, 0.0), vec3(1.0, 0.26, 0.03), smoothstep(0.03, 0.4, k));
  c = mix(c, vec3(1.0, 0.93, 0.82), smoothstep(0.5, 0.95, k));
  float night = 1.0 - smoothstep(-0.12, 0.18, dot(normalize(vN), normalize(uSun)));
  float glow = smoothstep(0.01, 0.12, k) * measured * (0.35 + 0.65 * night);
#ifdef SHARES
  // A share flares as it is lit, then settles.
  glow *= 1.0 + 1.6 * measured * (1.0 - smoothstep(0.0, 0.08, uHeat - draw));
#endif
#ifdef COOL
  // The costliest heat, the hottest cores, leaves first: white fades back toward red.
  glow *= 1.0 - uCool * 0.65 * smoothstep(0.35, 0.9, k);
#endif
  if (glow < 0.003) discard;
  gl_FragColor = vec4(c * glow * 0.9, glow);
  ${FRAG_TAIL}
}`;

/**
 * The veil: a thin shell just above the air, lit only by day. It spreads from where it is released,
 * quickly round the latitudes and slowly toward the poles, as winds carry the high air. Small
 * particles scatter light mostly forward and the path through a shell is longest at the edge of
 * the disk, so it shows most at the limb and where sunlight glances through it toward the camera.
 */
const VEIL_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uSun;
uniform vec3 uCam;
uniform vec3 uHere;
uniform float uVeil;
uniform float uTime;
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
${NOISE}
void main() {
  vec3 N = normalize(vN);
  vec3 L = normalize(uSun);
  vec3 V = normalize(uCam - vWorld);
  float day = smoothstep(-0.1, 0.3, dot(N, L));
  float dLat = asin(clamp(vObj.y, -1.0, 1.0)) - asin(clamp(uHere.y, -1.0, 1.0));
  vec2 a = normalize(vObj.xz + 1e-5);
  vec2 b = normalize(uHere.xz + 1e-5);
  float dLon = acos(clamp(dot(a, b), -1.0, 1.0));
  float reach = mix(0.2, 4.2, uVeil);
  float cover = 1.0 - smoothstep(reach * 0.55, reach, length(vec2(dLat * 2.4, dLon * 0.42)));
  // Thin and uneven, drawn out in streaks along the latitudes.
  float n = fbm(vec3(vObj.x * 2.5 + uTime * 0.004, vObj.y * 11.0, vObj.z * 2.5));
  float thick = cover * clamp(0.35 + 1.1 * n, 0.0, 1.4) * smoothstep(0.0, 0.25, uVeil);
  float limb = pow(clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0), 2.2);
  float glance = pow(clamp(dot(-L, V) * 0.5 + 0.5, 0.0, 1.0), 6.0);
  float light = day * (0.3 + 1.3 * limb + 1.6 * glance);
  vec3 c = vec3(0.82, 0.9, 1.0) * thick * light * 0.2;
  if (max(c.r, max(c.g, c.b)) < 0.002) discard;
  // Additive blending multiplies by alpha, so alpha stays 1: an alpha of the colour's own size
  // would square it, and a faint veil would vanish.
  gl_FragColor = vec4(c, 1.0);
  ${FRAG_TAIL}
}`;

/**
 * Lines that draw themselves from their start over a window of a ribbon set's share, rather than
 * fading in whole: the points past each line's tip are folded onto the tip, where they draw
 * nothing. Lines are only rewritten when their drawn share changes.
 */
function drawOn(
  T: typeof THREE,
  ribbons: Ribbons,
  lines: { points: THREE.Vector3[]; born: number }[],
  span: number,
): (built: number) => void {
  const shown = new Float32Array(lines.length).fill(-1);
  const pts = lines.map((l) => l.points.map(() => new T.Vector3()));
  const tip = new T.Vector3();
  return (built) => {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] as (typeof lines)[number];
      const f = Math.min(1, Math.max(0, (built - line.born) / span));
      if (f === shown[i]) continue;
      shown[i] = f;
      const src = line.points;
      const out = pts[i] as THREE.Vector3[];
      const m = src.length - 1;
      const x = f * m;
      const j = Math.min(m - 1, Math.floor(x));
      tip.copy(src[j] as THREE.Vector3).lerp(src[j + 1] as THREE.Vector3, x - j);
      for (let k = 0; k <= m; k++)
        (out[k] as THREE.Vector3).copy(k <= j ? (src[k] as THREE.Vector3) : tip);
      ribbons.set(i, out);
    }
  };
}

/** A sea lane's waypoints filled in along great circles, a point every two degrees or so. */
function alongRoute(T: typeof THREE, route: [number, number][]): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < route.length - 1; i++) {
    const a = ll(T, ...(route[i] as [number, number]));
    const b = ll(T, ...(route[i + 1] as [number, number]));
    const n = Math.max(1, Math.ceil((a.angleTo(b) * 180) / Math.PI / 2));
    for (let k = 0; k < n; k++)
      out.push(
        a
          .clone()
          .lerp(b, k / n)
          .normalize()
          .multiplyScalar(1.0018),
      );
  }
  const last = route[route.length - 1] as [number, number];
  out.push(ll(T, last[0], last[1], 1.0018));
  return out;
}

/** Params that add a layer: left out of the seed, so adding one does not move a record's view. */
const LAYERS = ["reefs", "desal", "ships", "heat", "veil", "sites", "act"];

const ACTS = [
  "none",
  "offload",
  "shares",
  "traffic",
  "storm",
  "corridors",
  "spine",
  "capital",
  "fields",
] as const;
/** Shares: a seat in each of thirty countries that use the most energy (longitude, latitude); each
 * country's share is drawn over the land nearer its seat than any other. */
const SEATS: [number, number][] = [
  [104, 35], // China
  [-98, 39], // United States
  [79, 22], // India
  [45, 55], // Russia
  [138, 36], // Japan
  [10, 51], // Germany
  [-79, 45], // Canada
  [-50, -12], // Brazil
  [53, 32], // Iran
  [128, 36.5], // South Korea
  [45, 24], // Saudi Arabia
  [113, -2], // Indonesia
  [-102, 23], // Mexico
  [2, 47], // France
  [-2, 53], // United Kingdom
  [134, -25], // Australia
  [35, 39], // Turkey
  [12, 43], // Italy
  [25, -29], // South Africa
  [8, 9], // Nigeria
  [30, 27], // Egypt
  [70, 30], // Pakistan
  [101, 15], // Thailand
  [-64, -34], // Argentina
  [-4, 40], // Spain
  [19, 52], // Poland
  [106, 16], // Vietnam
  [31, 49], // Ukraine
  [67, 48], // Kazakhstan
  [102, 4], // Malaysia
];
/** Corridors: the paths of large wildlife corridors and the reserves along them. */
const CORRIDORS: [number, number][][] = [
  // Yellowstone to Yukon.
  [
    [-110.5, 44.6],
    [-114, 48.7],
    [-117, 51.5],
    [-123, 56],
    [-130, 61],
    [-135, 64],
  ],
  // The Appalachian ranges.
  [
    [-84, 34.5],
    [-81.5, 36],
    [-79.5, 38],
    [-77, 40.5],
    [-74.5, 42],
    [-71.5, 44],
    [-69, 46],
  ],
  // The Mississippi flyway.
  [
    [-95, 47],
    [-93, 44.5],
    [-91, 42],
    [-90.5, 39],
    [-89.5, 36],
    [-91, 33],
    [-90, 30],
  ],
  // The Mesoamerican Biological Corridor.
  [
    [-92, 17],
    [-89, 16.5],
    [-87, 14.5],
    [-85, 12],
    [-84, 10],
    [-80, 8.5],
    [-78, 8],
  ],
  // The Andes from Vilcabamba to Amboro.
  [
    [-73, -13],
    [-70, -14],
    [-68, -15.5],
    [-65, -17],
    [-63.5, -17.5],
  ],
  // The Atlantic Forest's Serra do Mar.
  [
    [-40, -15],
    [-41, -20],
    [-44, -23],
    [-47, -24.5],
    [-49, -26.5],
  ],
  // The Great Green Wall across the Sahel.
  [
    [-16, 15],
    [-8, 15],
    [0, 14],
    [8, 14],
    [16, 14],
    [24, 14],
    [33, 14],
    [38, 13],
  ],
  // Kavango-Zambezi.
  [
    [19, -18],
    [22, -18],
    [24, -17.8],
    [25.8, -17.9],
    [27, -18.5],
  ],
  // The European Green Belt, along the old Iron Curtain.
  [
    [29, 69],
    [30, 65],
    [28, 61],
    [24, 56],
    [14, 54],
    [11, 51],
    [13, 49],
    [16, 48],
    [18, 46],
    [22, 44],
    [26, 42],
  ],
  // The Terai Arc.
  [
    [78, 30],
    [80, 29],
    [83, 27.6],
    [85, 27.4],
    [88, 26.6],
  ],
  // The Great Eastern Ranges.
  [
    [146, -38],
    [149, -35.5],
    [151, -32],
    [152, -29],
    [153, -26],
  ],
  // The Heart of Borneo.
  [
    [113, 1],
    [115, 1.5],
    [116.5, 3],
  ],
];
/** Capital: finance centres (longitude, latitude). */
const FINANCE: [number, number][] = [
  [-74, 40.7], // New York
  [-0.1, 51.5], // London
  [8.7, 50.1], // Frankfurt
  [139.7, 35.7], // Tokyo
  [121.5, 31.2], // Shanghai
  [114.2, 22.3], // Hong Kong
  [103.8, 1.35], // Singapore
];

const SITES = ["none", "archive", "dawn"] as const;
/** The Arctic vault, on Svalbard, and the sites its copies go to: longitude, latitude. */
const VAULT: [number, number] = [15.6, 78.2];
const COPIES: [number, number][] = [
  [-75.7, 45.4],
  [-3.7, 40.4],
  [77.2, 28.6],
  [139.7, 35.7],
  [-47.9, -15.8],
  [28.2, -25.7],
  [149.1, -35.3],
];
/** Three desert data centres about a third of the world apart: Sahara, Mojave, central Australia. */
const DESERT_DC: [number, number][] = [
  [10, 27],
  [-116, 35],
  [128, -27],
];

/** A number from the record: its params and its story's words. */
function recordSeed(ctx: KindContext): number {
  const framing = Object.fromEntries(
    Object.entries(ctx.params).filter(([key]) => !LAYERS.includes(key)),
  );
  const text =
    JSON.stringify(framing) +
    storyBeats(ctx)
      .map((b) => b.title + b.caption)
      .join("|");
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const globe: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera } = ctx;
  const look = choice(ctx, "look", LOOKS, "deserts");
  const solar = share(ctx, "solar", 0);
  const grid = share(ctx, "grid", 0);
  const lights = share(ctx, "lights", 0.8);
  const ice = share(ctx, "ice", 0);
  const green = share(ctx, "green", 0);
  const rings = share(ctx, "rings", 0);
  const reefs = share(ctx, "reefs", 0);
  const desal = share(ctx, "desal", 0);
  const ships = share(ctx, "ships", 0);
  const heat = share(ctx, "heat", 0);
  const veil = share(ctx, "veil", 0);
  const marked = choice(ctx, "sites", SITES, "none");
  const act = choice(ctx, "act", ACTS, "none");
  const own = rng(recordSeed(ctx));
  const [lon0, lat0, sun0] = REGION[look];
  // Within a few degrees of the look's region, so the opening still shows what the look names.
  const lon = lon0 + (own() - 0.5) * 10;
  const lat = lat0 + (own() - 0.5) * 6;
  const sunJitter = (own() - 0.5) * 20;
  // Dawn opens with the region just before sunrise, the Sun 100 degrees to its east.
  const sunAngle = marked === "dawn" ? 100 : sun0 + sunJitter;
  const swing = own() < 0.5 ? -1 : 1;
  const accent = ctx.colour;

  // The Earth's frame: tilted, turning. The Sun is placed relative to where the region starts.
  const TILT = (23.44 * Math.PI) / 180;
  const SPIN = 0.25;
  const tiltQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), TILT);
  const region0 = ll(T, lon, lat).applyQuaternion(tiltQ);
  const flat = new T.Vector3(region0.x, 0, region0.z).normalize();
  if (flat.lengthSq() < 0.5) flat.set(1, 0, 0);
  const sunPos = flat
    .applyAxisAngle(new T.Vector3(0, 1, 0), (sunAngle * Math.PI) / 180)
    .multiplyScalar(23481);

  const sky = makeBackdrop(ctx);
  const earth = makeEarth(ctx, { sun: sunPos });
  scene.add(earth.group);
  const tilt = new T.Group();
  tilt.rotation.z = TILT;
  const spin = new T.Group();
  tilt.add(spin);
  earth.group.add(tilt);

  // Forests and ice, painted over the map.
  const seg = ctx.detail < 1 ? 64 : 128;
  const overGeo = new T.SphereGeometry(1.0012, seg, seg / 2);
  const overU = {
    uDay: { value: map(ctx, "earth-day.jpg") },
    uClouds: { value: map(ctx, "earth-clouds.jpg") },
    uSun: earth.uniforms.uSun,
    uCam: earth.uniforms.uCam,
    uTime: { value: 0 },
    uGreen: { value: 0 },
    uIce: { value: 0 },
    uSolar: { value: 0 },
    cPower: { value: lin(ctx, "#ffb347", 1.2) },
    uHere: { value: ll(T, lon, lat) },
    uReefOn: { value: reefs > 0 ? 1 : 0 },
    uReefs: { value: 0 },
    uDesal: { value: 0 },
    uFarms: { value: Array.from({ length: 20 }, () => new T.Vector4(0, 1, 0, 99)) },
  };
  const fieldsU = { uFields: { value: 0 }, uYield: { value: 0 } };
  const overMat = new T.ShaderMaterial({
    vertexShader: OVERLAY_VERT,
    fragmentShader: OVERLAY_FRAG,
    uniforms: { ...overU, ...(act === "fields" ? fieldsU : {}) },
    defines: act === "fields" ? { FIELDS: "" } : {},
    transparent: true,
    depthWrite: false,
  });
  const over = new T.Mesh(overGeo, overMat);
  over.visible = green > 0 || ice > 0 || solar > 0 || reefs > 0 || desal > 0 || act === "fields";
  spin.add(over);

  // The grid: arcs between hubs, the nearest to the region first.
  const here = ll(T, lon, lat);
  // Each line runs from its end nearer the region, so power spreads outward from where the story
  // starts.
  const links = LINKS.map(([a, b]) => {
    const P = ll(T, ...(HUBS[a] as [number, number]));
    const Q = ll(T, ...(HUBS[b] as [number, number]));
    const [A, B] = P.angleTo(here) <= Q.angleTo(here) ? [P, Q] : [Q, P];
    return { A, B, near: A.clone().add(B).normalize().angleTo(here) };
  }).sort((x, y) => x.near - y.near);
  const gridLines = links.map(({ A, B }, i) => {
    const pts = [];
    const steps = 40;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const p = A.clone().lerp(B, t).normalize();
      pts.push(p.multiplyScalar(1.004 + 0.05 * Math.sin(Math.PI * t) * A.distanceTo(B)));
    }
    return { points: pts, born: (i / links.length) * 0.97, seed: i * 0.31 };
  });
  const gridR = makeRibbons(ctx, gridLines, {
    colour: "#ffb45e",
    pulse: accent,
    width: 1.3,
    pulses: 3,
    speed: 0.35,
    base: 0.55,
  });
  gridR.mesh.visible = grid > 0;
  spin.add(gridR.mesh);
  const drawGrid = drawOn(T, gridR, gridLines, 0.06);

  // Desalination: plants on desert coasts, the nearest to the region first, each piping its water
  // inland (the line draws itself, then pulses toward the farm), where the farm turns green.
  const sites = DESAL.map(([pLon, pLat, fLon, fLat]) => ({
    plant: ll(T, pLon, pLat, 1.002),
    farm: ll(T, fLon, fLat),
  })).sort((x, y) => x.plant.angleTo(here) - y.plant.angleTo(here));
  const PIPE_DRAW = 0.06;
  const pipeLines = sites.map((site, i) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 16; k++)
      pts.push(
        site.plant
          .clone()
          .lerp(site.farm, k / 16)
          .normalize()
          .multiplyScalar(1.0025),
      );
    return { points: pts, born: (i / sites.length) * 0.8, seed: i * 0.37 };
  });
  sites.forEach((site, i) => {
    (overU.uFarms.value[i] as THREE.Vector4).set(
      site.farm.x,
      site.farm.y,
      site.farm.z,
      (pipeLines[i]?.born ?? 0) + PIPE_DRAW,
    );
  });
  const pipes = makeRibbons(ctx, pipeLines, {
    colour: "#5fc4ff",
    pulse: "#e6faff",
    width: 1.5,
    pulses: 3,
    speed: 0.5,
    base: 0.6,
  });
  pipes.mesh.visible = desal > 0;
  spin.add(pipes.mesh);
  const drawPipes = drawOn(T, pipes, pipeLines, PIPE_DRAW);
  const plants = makeDots(ctx, {
    positions: sites.flatMap((site) => [site.plant.x, site.plant.y, site.plant.z]),
    born: pipeLines.map((l) => l.born),
    colour: "#e6faff",
    colourB: "#7fd6ff",
    size: 0.012,
    minPx: 2.2,
    maxPx: 8,
    gain: 1.8,
    twinkle: 0.2,
  });
  plants.points.visible = desal > 0;
  spin.add(plants.points);

  // Ships on the main sea lanes. Each ship is a wake behind a head that runs its lane; as the share
  // of clean ships grows, each one's long smoky wake fades and a short clean one takes its place.
  const laneLines = ROUTES.map((route, i) => ({ points: alongRoute(T, route), seed: i * 0.29 }));
  const fleet = laneLines.flatMap((lane, i) => {
    const count = Math.max(3, Math.round(lane.points.length / 6));
    return Array.from({ length: count }, (_, k) => ({
      points: lane.points,
      seed: (k + own()) / count + i * 0.013,
      clean: own() * 0.97,
    }));
  });
  const lanes = makeRibbons(ctx, laneLines, {
    colour: "#3d5f7f",
    pulse: "#7fa8cc",
    width: 0.9,
    pulses: 2,
    speed: 0.02,
    base: 0.6,
  });
  const SHIP_RATE = 0.004;
  const smoky = makeRibbons(
    ctx,
    fleet.map((f) => ({ points: f.points, seed: f.seed, born: 1 - f.clean - 0.03 })),
    {
      colour: "#c98b52",
      pulse: "#e0a060",
      width: 2.4,
      pulses: 1,
      speed: 0.1,
      base: 0.8,
      travel: { rate: SHIP_RATE, trail: 0.09 },
    },
  );
  const cleanShips = makeRibbons(
    ctx,
    fleet.map((f) => ({ points: f.points, seed: f.seed, born: f.clean })),
    {
      colour: "#d8f2ff",
      pulse: accent,
      width: 1.5,
      pulses: 1,
      speed: 0.1,
      base: 1.1,
      travel: { rate: SHIP_RATE, trail: 0.035 },
    },
  );
  for (const r of [lanes, smoky, cleanShips]) {
    r.mesh.visible = ships > 0;
    spin.add(r.mesh);
  }

  // The heat census: each city's heat as a glow, reaching out from the region, and a few flux
  // towers at each large city lit as the census reaches it.
  const heatGeo = new T.SphereGeometry(1.002, seg, seg / 2);
  // Shares: each seat's turn, the nearest the region first.
  const seatVecs = SEATS.map(([a, b]) => ll(T, a, b));
  const seatRank = seatVecs
    .map((v, i) => ({ i, d: v.angleTo(here) }))
    .sort((x, y) => x.d - y.d)
    .map((x) => x.i);
  const seatAt = new Array<number>(SEATS.length).fill(0);
  seatRank.forEach((i, k) => {
    seatAt[i] = 0.08 + (0.84 * k) / (SEATS.length - 1);
  });
  const cool = { value: 0 };
  const heatU = {
    uNightMap: { value: map(ctx, "earth-night.jpg") },
    uSun: earth.uniforms.uSun,
    uHere: { value: ll(T, lon, lat) },
    uHeat: { value: 0 },
    ...(act === "offload" ? { uCool: cool } : {}),
    ...(act === "shares" ? { uSeats: { value: seatVecs }, uSeatAt: { value: seatAt } } : {}),
  };
  const heatMat = new T.ShaderMaterial({
    vertexShader: OVERLAY_VERT,
    fragmentShader: HEAT_FRAG,
    uniforms: heatU,
    defines: {
      ...(act === "offload" ? { COOL: "" } : {}),
      ...(act === "shares" ? { SHARES: "" } : {}),
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const heatMesh = new T.Mesh(heatGeo, heatMat);
  // Shares are drawn on the heat layer, so it shows whatever the heat share.
  const heatShown = heat > 0 || act === "shares";
  heatMesh.visible = heatShown;
  spin.add(heatMesh);

  // The veil, released over the region first.
  const veilGeo = new T.SphereGeometry(1.008, seg, seg / 2);
  const veilU = {
    uSun: earth.uniforms.uSun,
    uCam: earth.uniforms.uCam,
    uHere: { value: ll(T, lon, lat) },
    uVeil: { value: 0 },
    uTime: { value: 0 },
  };
  const veilMat = new T.ShaderMaterial({
    vertexShader: OVERLAY_VERT,
    fragmentShader: VEIL_FRAG,
    uniforms: veilU,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const veilMesh = new T.Mesh(veilGeo, veilMat);
  veilMesh.visible = veil > 0;
  spin.add(veilMesh);
  const towerPos: number[] = [];
  const towerBorn: number[] = [];
  for (const [cLon, cLat] of CITIES) {
    const c = ll(T, cLon, cLat);
    const at = Math.min(0.95, Math.max(0, mix(own(), c.angleTo(here) / 1.4, 0.6) - 0.02));
    for (let k = 0; k < 3; k++) {
      const p = ll(T, cLon + (own() - 0.5) * 1.2, cLat + (own() - 0.5) * 0.8, 1.003);
      towerPos.push(p.x, p.y, p.z);
      towerBorn.push(at + k * 0.01);
    }
  }
  const towers = makeDots(ctx, {
    positions: towerPos,
    born: towerBorn,
    colour: "#ffffff",
    colourB: "#ffe7c2",
    size: 0.003,
    minPx: 1.4,
    maxPx: 3.5,
    gain: 1.8,
    twinkle: 0.5,
  });
  // The census's flux towers belong to the census, not to a share's turn.
  towers.points.visible = heat > 0 && act !== "shares";
  spin.add(towers.points);

  // New lights where villages join the grid, shown only on the night side.
  const r = rng(29);
  const nl: number[] = [];
  const nlBorn: number[] = [];
  // Towns, each a cluster of lights, scattered over the dark land.
  const towns = Math.round(260 * ctx.detail);
  for (let t = 0; t < towns; t++) {
    const box = NEW_LIGHTS[t % NEW_LIGHTS.length] as [number, number, number, number];
    const cLon = mix(box[0], box[1], r());
    const cLat = mix(box[2], box[3], r());
    const born = r() * 0.97;
    const n = 3 + Math.floor(r() ** 2 * 14);
    for (let i = 0; i < n; i++) {
      const p = ll(T, cLon + (r() - 0.5) * 0.9, cLat + (r() - 0.5) * 0.9, 1.002);
      nl.push(p.x, p.y, p.z);
      nlBorn.push(Math.min(0.99, born + r() * 0.02));
    }
  }
  const newLights = makeDots(ctx, {
    positions: nl,
    born: nlBorn,
    colour: "#ffc27a",
    colourB: "#ffe2b0",
    size: 0.0035,
    minPx: 1.2,
    maxPx: 3,
    gain: 1.6,
    twinkle: 0.35,
    night: earth.uniforms.uSun.value,
  });
  newLights.points.visible = lights > 0.7;
  spin.add(newLights.points);

  // The ring of industry over the equator, its stationary arc tethered to the ground.
  const ringR = 1.13;
  const ringGroup = new T.Group();
  ringGroup.visible = rings > 0;
  spin.add(ringGroup);
  const startLon = (lon * Math.PI) / 180;
  const ringPts = [];
  for (let i = 0; i <= 256; i++) {
    const a = startLon + (i / 256) * Math.PI * 2;
    ringPts.push(new T.Vector3(Math.cos(a) * ringR, 0, -Math.sin(a) * ringR));
  }
  const tethers = [];
  for (let i = 0; i < 24; i++) {
    const a = startLon + ((i + 0.5) / 24) * Math.PI * 2;
    const top = new T.Vector3(Math.cos(a) * ringR, 0, -Math.sin(a) * ringR);
    tethers.push({
      points: [top.clone().multiplyScalar(1.002 / ringR), top],
      born: (i + 0.5) / 24,
    });
  }
  const ringLine = makeRibbons(ctx, [{ points: ringPts }], {
    colour: "#ffd9a6",
    pulse: accent,
    width: 1.8,
    pulses: 14,
    speed: 0.05,
    base: 0.8,
  });
  const ringTethers = makeRibbons(ctx, tethers, {
    colour: "#9fc0ff",
    pulse: "#ffffff",
    width: 0.8,
    pulses: 2,
    speed: 0.6,
  });
  const fac: number[] = [];
  const facBorn: number[] = [];
  const facScale: number[] = [];
  const nFac = Math.round(3000 * ctx.detail);
  for (let i = 0; i < nFac; i++) {
    const t = r();
    const a = startLon + t * Math.PI * 2;
    const rr = ringR + (r() - 0.5) * 0.008;
    fac.push(Math.cos(a) * rr, (r() - 0.5) * 0.008, -Math.sin(a) * rr);
    facBorn.push(t * 0.98);
    facScale.push(0.5 + r() * 1.5);
  }
  const factories = makeDots(ctx, {
    positions: fac,
    born: facBorn,
    scales: facScale,
    colour: "#fff1d6",
    colourB: accent,
    size: 0.006,
    minPx: 1.2,
    maxPx: 6,
    gain: 1.5,
    twinkle: 0.4,
  });
  ringGroup.add(ringLine.mesh, ringTethers.mesh, factories.points);

  // Aurora round the magnetic pole, when the story looks at the poles.
  // A storm lights both ovals whatever the look.
  let aurora:
    | {
        geo: { dispose(): void };
        mat: { dispose(): void };
        u: { uTime: { value: number }; uOn: { value: number } };
        ovals: THREE.Mesh[];
      }
    | undefined;
  if (look === "poles" || act === "storm") {
    const geo = new T.CylinderGeometry(0.36, 0.4, 0.09, 160, 1, true);
    const u = { uTime: { value: 0 }, uOn: { value: 1 } };
    const mat = new T.ShaderMaterial({
      vertexShader: OVERLAY_VERT,
      fragmentShader: AURORA_FRAG,
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    });
    const mesh = new T.Mesh(geo, mat);
    // The geomagnetic pole sits about ten degrees from the axis, toward Canada.
    const holder = new T.Group();
    holder.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), ll(T, -72, 80));
    mesh.position.y = 0.93;
    holder.add(mesh);
    spin.add(holder);
    aurora = { geo, mat, u, ovals: [mesh] };
    if (act === "storm") {
      // The southern oval, round the south geomagnetic pole.
      const southern = new T.Mesh(geo, mat);
      const holderS = new T.Group();
      holderS.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), ll(T, 107, -80));
      southern.position.y = 0.93;
      holderS.add(southern);
      spin.add(holderS);
      aurora.ovals.push(southern);
    }
  }

  // The first unit, marked: a ring in the record's colour on the region, fading as the change spreads.
  const markPts = [];
  const markC = marked === "archive" ? ll(T, VAULT[0], VAULT[1]) : ll(T, lon, lat);
  const e1 = new T.Vector3(0, 1, 0).cross(markC).normalize();
  const e2 = markC.clone().cross(e1).normalize();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    markPts.push(
      markC
        .clone()
        .addScaledVector(e1, Math.cos(a) * 0.05)
        .addScaledVector(e2, Math.sin(a) * 0.05)
        .normalize()
        .multiplyScalar(1.006),
    );
  }
  const mark = makeRibbons(ctx, [{ points: markPts }], {
    colour: accent,
    width: 1.4,
    pulses: 2,
    speed: 0.25,
    base: 0.9,
  });
  spin.add(mark.mesh);

  // --- Sites ------------------------------------------------------------------------------------
  const siteClock = makeClock(ctx);
  const siteParts: {
    update(time: number, px: number, p: number): void;
    dispose(): void;
  }[] = [];
  /** Dawn: the Earth turns once over the story, under a camera held to the Sun. */
  const turnOnce = (p: number) => (marked === "dawn" ? Math.PI * 2 * ramp(p, 0, 1) : 0);
  const axisW = new T.Vector3(0, 1, 0).applyQuaternion(tiltQ);
  const white = lin(ctx, "#ffffff");
  const tint = lin(ctx, accent);
  if (marked === "archive") {
    const vault = ll(T, VAULT[0], VAULT[1], 1.003);
    const dests = COPIES.map(([a, b]) => ll(T, a, b, 1.003)).sort(
      (x, y) => x.angleTo(vault) - y.angleTo(vault),
    );
    // The Moon lies near the ecliptic, so the copy beamed to it leaves the pole sideways, out of
    // the frame.
    const moon = ll(T, VAULT[0] + 75, 12, 3.2);
    const ends = [...dests, moon];
    const when = (i: number) => (i < dests.length ? 0.22 + (0.5 * i) / dests.length : 0.8);
    const copies = makeLinks(
      ctx,
      {
        from: new Float32Array(ends.flatMap(() => vault.toArray())),
        to: new Float32Array(ends.flatMap((e) => e.toArray())),
        link: new Float32Array(
          ends.flatMap((e, i) => [
            i < dests.length ? 0.04 + 0.16 * e.distanceTo(vault) : 0,
            (i * 0.37) % 1,
            1,
          ]),
        ),
        born: new Float32Array(ends.flatMap((_, i) => [when(i), i < dests.length ? 0.06 : 0.1])),
        segments: ends.map(() => 40),
      },
      {
        line: tint.clone().multiplyScalar(0.55),
        pulse: white.clone().lerp(tint, 0.3).multiplyScalar(1.6),
        pulses: 0.6,
        speed: 0.4,
        gain: 0.9,
        flash: 0.9,
        sphere: true,
      },
    );
    const at = [vault, ...dests];
    const lights = makeGlows(ctx, siteClock, {
      position: new Float32Array(at.flatMap((v) => v.toArray())),
      grow: new Float32Array(
        at.flatMap((_, i) => (i === 0 ? [0, 0.04] : [when(i - 1) + 0.06, 0.03])),
      ),
      colour: white.clone().lerp(tint, 0.35).multiplyScalar(1.8),
      size: 0.012,
      scale: new Float32Array(at.map((_, i) => (i === 0 ? 2.6 : 1.4))),
      min: 2.5,
      max: 26,
      twinkle: 0.2,
      flare: 0.9,
    });
    // Packets: the copy itself, flowing out along each line once it is drawn.
    const pk = ends.flatMap((e, i) => [0, 1, 2].map((j) => ({ e, i, j })));
    const packets = makeFlow(
      ctx,
      {
        from: new Float32Array(pk.flatMap(() => vault.toArray())),
        to: new Float32Array(pk.flatMap(({ e }) => e.toArray())),
        flow: new Float32Array(
          pk.flatMap(({ e, i, j }) => [
            i < dests.length ? 0.04 + 0.16 * e.distanceTo(vault) : 0,
            j / 3 + i * 0.11,
            1,
            0.012,
          ]),
        ),
        window: new Float32Array(
          pk.flatMap(({ i }) => [when(i) + (i < dests.length ? 0.06 : 0.1), 9]),
        ),
        colour: new Float32Array(
          pk.flatMap(() => white.clone().lerp(tint, 0.4).multiplyScalar(2).toArray()),
        ),
      },
      { rate: 0.12, sphere: true, min: 1.5, max: 8, fade: 0.03 },
    );
    spin.add(copies.lines, packets.points, lights.points);
    siteParts.push({
      update: (time, px, p) => {
        siteClock.uBuilt.value = p;
        siteClock.uTime.value = time;
        copies.uniforms.uClock.value = p;
        copies.update(time);
        packets.uniforms.uClock.value = p;
        packets.update(time, px);
        lights.update(px);
      },
      dispose: () => {
        copies.dispose();
        packets.dispose();
        lights.dispose();
      },
    });
  } else if (marked === "dawn") {
    const sunDir = sunPos.clone().normalize();
    const dcs = DESERT_DC.map(([a, b]) => ll(T, a, b, 1.003));
    const w = new T.Vector3();
    const up = new T.Vector3(0, 1, 0);
    /**
     * How much daylight a site has at a point of the story: the true Sun angle as Earth turns. The
     * story's one turn is the only turn (the wall-clock spin is held for dawn), so the lights and
     * the handover links, timed from this, stay together however long the page is open.
     */
    const dayAt = (site: THREE.Vector3, p: number) =>
      ramp(
        w.copy(site).normalize().applyAxisAngle(up, turnOnce(p)).applyQuaternion(tiltQ).dot(sunDir),
        -0.04,
        0.1,
      );
    const dawnAt = dcs.map((d) => {
      // The rising crossing: a centre already in daylight at the start waits for its next dawn.
      for (let k = 1; k <= 400; k++)
        if (dayAt(d, k / 400) > 0.5 && dayAt(d, (k - 1) / 400) <= 0.5) return k / 400;
      return 1;
    });
    const order = dcs
      .map((_, i) => i)
      .sort((a, b) => (dawnAt[a] as number) - (dawnAt[b] as number));
    // Each centre: one bright hall and a ring of smaller lights, its panels and racks.
    const campus = dcs.map((d) => {
      e1.set(0, 1, 0).cross(d).normalize();
      e2.copy(d).cross(e1).normalize();
      const pts = [d.clone()];
      for (let k = 0; k < 11; k++) {
        const a = (Math.PI * 2 * k) / 11;
        pts.push(
          d
            .clone()
            .addScaledVector(e1, Math.cos(a) * 0.012)
            .addScaledVector(e2, Math.sin(a) * 0.012)
            .normalize()
            .multiplyScalar(1.003),
        );
      }
      const g = makeGlows(ctx, siteClock, {
        position: new Float32Array(pts.flatMap((v) => v.toArray())),
        grow: new Float32Array(pts.flatMap(() => [-1, 0.02])),
        colour: white.clone().lerp(tint, 0.45).multiplyScalar(1.6),
        size: 0.008,
        scale: new Float32Array(pts.map((_, i) => (i === 0 ? 3 : 1))),
        min: 1.8,
        max: 24,
        twinkle: 0.15,
        flare: 0,
      });
      spin.add(g.points);
      return g;
    });
    // At each dawn the work hands over: a line from the centre still in daylight to the one just lit.
    const hand = order.map((i, k) => ({
      from: order[(k + order.length - 1) % order.length] as number,
      to: i,
    }));
    const handover = makeLinks(
      ctx,
      {
        from: new Float32Array(hand.flatMap((h) => (dcs[h.from] as THREE.Vector3).toArray())),
        to: new Float32Array(hand.flatMap((h) => (dcs[h.to] as THREE.Vector3).toArray())),
        link: new Float32Array(
          hand.flatMap((h, k) => [
            0.05 + 0.2 * (dcs[h.from] as THREE.Vector3).distanceTo(dcs[h.to] as THREE.Vector3),
            k * 0.31,
            1,
          ]),
        ),
        born: new Float32Array(
          hand.flatMap((h) => [Math.max(0, (dawnAt[h.to] as number) - 0.05), 0.05]),
        ),
        segments: hand.map(() => 40),
      },
      {
        line: tint.clone().multiplyScalar(0.5),
        pulse: white.clone().lerp(tint, 0.3).multiplyScalar(1.6),
        pulses: 0.7,
        speed: 0.35,
        gain: 0.85,
        flash: 1,
        sphere: true,
      },
    );
    spin.add(handover.lines);
    siteParts.push({
      update: (time, px, p) => {
        siteClock.uBuilt.value = p;
        siteClock.uTime.value = time;
        handover.uniforms.uClock.value = p;
        handover.update(time);
        dcs.forEach((d, i) => {
          // Idle at night; lit by day; brightest in the minutes after dawn.
          const day = dayAt(d, p);
          const rise = Math.max(0, day - dayAt(d, Math.max(0, p - 0.05)));
          const g = campus[i] as (typeof campus)[number];
          g.uniforms.uGain.value = 0.2 + 0.9 * day + 2.2 * rise;
          g.update(px);
        });
      },
      dispose: () => {
        for (const g of campus) g.dispose();
        handover.dispose();
      },
    });
  }

  // --- Acts --------------------------------------------------------------------------------------
  const actClock = makeClock(ctx);
  if (act !== "none")
    siteParts.push({
      update: (time, _px, p) => {
        actClock.uBuilt.value = p;
        actClock.uTime.value = time;
      },
      dispose: () => {},
    });
  /** Lights at points, each on from its start (below zero: from before the story), and later
   * turning to another colour where asked. */
  const actGlows = (
    at: THREE.Vector3[],
    born: number[],
    colour: THREE.Color,
    size: number,
    o: { flare?: number; turnAt?: number[]; turnTo?: THREE.Color } = {},
  ) => {
    const g = makeGlows(ctx, actClock, {
      position: new Float32Array(at.flatMap((v) => v.toArray())),
      grow: new Float32Array(born.flatMap((b) => [b, 0.03])),
      colour,
      size,
      min: 1.6,
      max: 24,
      twinkle: 0.2,
      flare: o.flare ?? 0.9,
      turn:
        o.turnAt && o.turnTo
          ? {
              at: new Float32Array(o.turnAt.flatMap((t) => [t, 0.06])),
              colour: o.turnTo,
              flare: 0.3,
            }
          : undefined,
    });
    spin.add(g.points);
    siteParts.push({ update: (_t, px) => g.update(px), dispose: () => g.dispose() });
  };
  type End = { a: THREE.Vector3; b: THREE.Vector3; at: number; len: number; lift: number };
  /** Arcs over the sphere that draw themselves from each start, flash and carry pulses. */
  const actLinks = (
    ends: End[],
    line: THREE.Color,
    pulse: THREE.Color,
    o: { pulses?: number; speed?: number; flash?: number } = {},
  ) => {
    const l = makeLinks(
      ctx,
      {
        from: new Float32Array(ends.flatMap((e) => e.a.toArray())),
        to: new Float32Array(ends.flatMap((e) => e.b.toArray())),
        link: new Float32Array(ends.flatMap((e, i) => [e.lift, (i * 0.37) % 1, 1])),
        born: new Float32Array(ends.flatMap((e) => [e.at, e.len])),
        segments: ends.map((e) => Math.max(4, Math.min(40, Math.round(e.a.angleTo(e.b) * 60)))),
      },
      {
        line,
        pulse,
        pulses: o.pulses ?? 0.5,
        speed: o.speed ?? 0.4,
        gain: 0.85,
        flash: o.flash ?? 0.8,
        sphere: true,
      },
    );
    spin.add(l.lines);
    siteParts.push({
      update: (time, _px, p) => {
        l.uniforms.uClock.value = p;
        l.update(time);
      },
      dispose: () => l.dispose(),
    });
  };
  /** Packets running along arcs from each start to the end of the story. */
  const actFlow = (
    ends: { a: THREE.Vector3; b: THREE.Vector3; lift: number; from: number }[],
    colour: THREE.Color,
    size: number,
  ) => {
    const f = makeFlow(
      ctx,
      {
        from: new Float32Array(ends.flatMap((e) => e.a.toArray())),
        to: new Float32Array(ends.flatMap((e) => e.b.toArray())),
        flow: new Float32Array(ends.flatMap((e, i) => [e.lift, (i * 0.618) % 1, 1, size])),
        window: new Float32Array(ends.flatMap((e) => [e.from, 9])),
        colour: new Float32Array(ends.flatMap(() => colour.toArray())),
      },
      { rate: 0.12, sphere: true, min: 1.5, max: 8, fade: 0.03 },
    );
    spin.add(f.points);
    siteParts.push({
      update: (time, px, p) => {
        f.uniforms.uClock.value = p;
        f.update(time, px);
      },
      dispose: () => f.dispose(),
    });
  };
  /** Lines along routes, each drawing itself from its start over `span` of the story. */
  const actRibbons = (
    lines: { points: THREE.Vector3[]; born: number }[],
    colour: string,
    pulse: string,
    span: number,
    width: number,
  ) => {
    const r = makeRibbons(ctx, lines, { colour, pulse, width, pulses: 2, speed: 0.25, base: 0.8 });
    const draw = drawOn(T, r, lines, span);
    spin.add(r.mesh);
    siteParts.push({
      update: (time, _px, p) => {
        r.built.value = p;
        draw(p);
        r.update(time);
      },
      dispose: () => r.dispose(),
    });
  };
  /** Places, nearest the region first. */
  const byNear = (pts: [number, number][], r = 1.004) =>
    pts.map(([a, b]) => ll(T, a, b, r)).sort((x, y) => x.angleTo(here) - y.angleTo(here));
  /** A route's points, from its end nearer the region, and how near it comes. */
  const routeFrom = (route: [number, number][]) => {
    const pts = alongRoute(T, route);
    const d0 = (pts[0] as THREE.Vector3).angleTo(here);
    const d1 = (pts[pts.length - 1] as THREE.Vector3).angleTo(here);
    if (d1 < d0) pts.reverse();
    return { pts, near: Math.min(...pts.map((v) => v.angleTo(here))) };
  };
  if (act === "offload") {
    // Heavy work leaves each city for the ring in orbit, the nearest cities first: the city's light
    // dims, a line rises to the ring over the equator at its longitude, work flows up it, and a new
    // light takes its place in orbit.
    const cities = byNear(CITIES);
    const leave = cities.map((_, i) => 0.22 + (0.62 * i) / Math.max(1, cities.length - 1));
    const tops = cities.map((c) => new T.Vector3(c.x, 0, c.z).normalize().multiplyScalar(ringR));
    const hot = lin(ctx, "#ffb27a", 1.8);
    actGlows(
      cities,
      cities.map(() => -1),
      hot,
      0.02,
      { turnAt: leave, turnTo: hot.clone().multiplyScalar(0.3) },
    );
    actLinks(
      cities.map((c, i) => ({
        a: c,
        b: tops[i] as THREE.Vector3,
        at: (leave[i] as number) - 0.05,
        len: 0.05,
        lift: 0.02,
      })),
      hot.clone().multiplyScalar(0.25),
      white.clone().lerp(hot, 0.4).multiplyScalar(1.4),
      { pulses: 0, flash: 1 },
    );
    actFlow(
      cities.map((c, i) => ({
        a: c,
        b: tops[i] as THREE.Vector3,
        lift: 0.02,
        from: leave[i] as number,
      })),
      hot,
      0.008,
    );
    actGlows(
      tops,
      leave.map((t) => t + 0.01),
      white.clone().lerp(hot, 0.3).multiplyScalar(1.6),
      0.01,
      { flare: 1.2 },
    );
  } else if (act === "shares") {
    // A light on each country's seat as its share is lit.
    actGlows(
      seatVecs.map((v) => v.clone().multiplyScalar(1.004)),
      seatAt.map((t) => t - 0.01),
      tint.clone().lerp(white, 0.3).multiplyScalar(1.6),
      0.012,
      { flare: 1.3 },
    );
  } else if (act === "traffic") {
    // Each city's streets: roads out from its centre carrying moving light, the nearest city first.
    const cities = byNear(CITIES);
    const ends: End[] = [];
    cities.forEach((c, i) => {
      const at = 0.06 + (0.74 * i) / Math.max(1, cities.length - 1);
      e1.set(0, 1, 0).cross(c).normalize();
      e2.copy(c).cross(e1).normalize();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * (k + 0.3 * own())) / 8;
        const len = 0.008 + 0.01 * own();
        const tip = c
          .clone()
          .addScaledVector(e1, Math.cos(a) * len)
          .addScaledVector(e2, Math.sin(a) * len)
          .normalize()
          .multiplyScalar(1.004);
        ends.push({ a: c, b: tip, at: at + 0.006 * k, len: 0.04, lift: 0 });
      }
    });
    actLinks(ends, lin(ctx, "#9fd8ff", 0.5), lin(ctx, "#e8f6ff", 2), {
      pulses: 1,
      speed: 1.2,
      flash: 0.6,
    });
  } else if (act === "storm") {
    // The grid holds: each substation surges as the storm arrives, then settles to its own light.
    const subs = byNear(HUBS, 1.004);
    const surge = subs.map(() => 0.36 + 0.08 * own());
    actGlows(subs, surge, lin(ctx, "#d8fbff", 2.4), 0.012, {
      flare: 1.4,
      turnAt: surge.map((t) => t + 0.1),
      turnTo: tint.clone().lerp(white, 0.3).multiplyScalar(1.3),
    });
  } else if (act === "corridors") {
    // Parcels round the region turn green one by one, each joining the nearest parcel lit before
    // it; then reserves along the world's corridors light, the nearest first, and each corridor
    // draws through its reserves.
    const leaf = lin(ctx, "#7be08a", 1.6);
    const parcels = Array.from({ length: 48 }, () =>
      ll(T, lon + (own() - 0.5) * 16, lat + (own() - 0.5) * 9, 1.003),
    ).sort((x, y) => x.angleTo(here) - y.angleTo(here));
    const parcelAt = parcels.map((_, i) => 0.05 + (0.4 * i) / (parcels.length - 1));
    actGlows(parcels, parcelAt, leaf, 0.008, { flare: 1 });
    actLinks(
      parcels.slice(1).map((v, k) => {
        const i = k + 1;
        let near = parcels[0] as THREE.Vector3;
        for (const q of parcels.slice(0, i)) if (q.angleTo(v) < near.angleTo(v)) near = q;
        return { a: near, b: v, at: (parcelAt[i] as number) + 0.01, len: 0.03, lift: 0.002 };
      }),
      leaf.clone().multiplyScalar(0.35),
      leaf.clone().lerp(white, 0.4).multiplyScalar(1.3),
      { pulses: 0.3, speed: 0.3 },
    );
    const routes = CORRIDORS.map(routeFrom).sort((x, y) => x.near - y.near);
    const lines = routes.map((r, i) => ({
      points: r.pts,
      born: 0.32 + (0.58 * i) / Math.max(1, routes.length - 1),
    }));
    const reserves: THREE.Vector3[] = [];
    const reserveAt: number[] = [];
    lines.forEach((l) => {
      l.points.forEach((v, k) => {
        reserves.push(v);
        reserveAt.push(l.born - 0.1 + (0.1 * k) / l.points.length);
      });
    });
    actGlows(reserves, reserveAt, leaf.clone().multiplyScalar(0.9), 0.007, { flare: 1 });
    actRibbons(lines, "#8fe39a", "#e6ffe9", 0.1, 1.8);
  } else if (act === "spine") {
    // One cold line along the sea floor, the route nearest the region, drawn slowly; then the rest
    // in turn, a ring linking the continents. Each landing glows cold as its line arrives.
    const routes = ROUTES.map(routeFrom).sort((x, y) => x.near - y.near);
    const first = [{ points: (routes[0] as (typeof routes)[number]).pts, born: 0.08 }];
    const rest = routes.slice(1).map((r, i) => ({
      points: r.pts,
      born: 0.45 + (0.42 * i) / Math.max(1, routes.length - 2),
    }));
    actRibbons(first, "#cdeeff", "#ffffff", 0.3, 2);
    actRibbons(rest, "#bfe8ff", "#ffffff", 0.1, 1.6);
    const landings: THREE.Vector3[] = [];
    const landAt: number[] = [];
    for (const [l, span] of [
      ...first.map((l) => [l, 0.3] as const),
      ...rest.map((l) => [l, 0.1] as const),
    ]) {
      landings.push(l.points[0] as THREE.Vector3, l.points[l.points.length - 1] as THREE.Vector3);
      landAt.push(l.born, l.born + span);
    }
    actGlows(landings, landAt, lin(ctx, "#d6f2ff", 1.8), 0.01, { flare: 1.2 });
  } else if (act === "capital") {
    // Money from the three nearest finance centres reaches each sunny desert ahead of its panels,
    // the desert nearest the region first; the flow to each thickens as capital gets cheaper.
    const deserts = byNear(HUBS.slice(0, 6), 1.003);
    const banks = FINANCE.map(([a, b]) => ll(T, a, b, 1.003));
    const arrive = deserts.map((_, i) => 0.1 + (0.6 * i) / Math.max(1, deserts.length - 1));
    const ends: End[] = [];
    const flows: { a: THREE.Vector3; b: THREE.Vector3; lift: number; from: number }[] = [];
    deserts.forEach((d, i) => {
      const from = [...banks].sort((x, y) => x.angleTo(d) - y.angleTo(d)).slice(0, 3);
      from.forEach((b, j) => {
        const lift = 0.05 + 0.18 * b.distanceTo(d);
        const t = arrive[i] as number;
        ends.push({ a: b, b: d, at: t - 0.07 + 0.02 * j, len: 0.07, lift });
        for (let k = 0; k < 4; k++) flows.push({ a: b, b: d, lift, from: t + 0.08 * k });
      });
    });
    const gold = lin(ctx, "#ffcf6b", 1.6);
    actLinks(
      ends,
      gold.clone().multiplyScalar(0.3),
      white.clone().lerp(gold, 0.5).multiplyScalar(1.4),
      {
        pulses: 0.3,
        flash: 1,
      },
    );
    actFlow(flows, gold.clone().multiplyScalar(1.3), 0.01);
    actGlows(
      deserts,
      arrive.map((t) => t + 0.02),
      gold,
      0.016,
      { flare: 1.3 },
    );
    actGlows(
      banks,
      banks.map(() => -1),
      white.clone().lerp(gold, 0.5).multiplyScalar(1.4),
      0.01,
    );
  }

  // --- The camera rides with the turning Earth --------------------------------------------------
  let spinAngle = 0;
  const bodyQ = new T.Quaternion();
  const yAxis = new T.Vector3(0, 1, 0);
  const far = rings > 0 ? 4.3 : 3.5;
  /**
   * Camera keys: distance, camera offset in longitude and latitude, target latitude offset and
   * height, at the story's start, middle and end. The path runs through all three as one smooth
   * curve (a quadratic in the eased progress), so it never pauses between beats; the engine adds
   * the rests.
   */
  interface Key {
    d: number;
    dLon: number;
    dLat: number;
    tLat: number;
    tH: number;
  }
  const keys: [Key, Key, Key] = [
    { d: 1.72, dLon: 3 * swing, dLat: -15, tLat: 5, tH: 1 },
    { d: 2.6, dLon: 10 * swing, dLat: -18, tLat: 0, tH: 0.6 },
    { d: far, dLon: 16 * swing, dLat: -10, tLat: 0, tH: 0 },
  ];
  /** Through a at 0, m at a half and b at 1. */
  const through = (a: number, m: number, b: number, e: number) => {
    const q = 2 * m - (a + b) / 2;
    return a * (1 - e) * (1 - e) + 2 * q * e * (1 - e) + b * e * e;
  };
  const cam = new T.Vector3();
  const tgt = new T.Vector3();
  /** ll, into a vector already made: pose runs every frame. */
  const place = (out: THREE.Vector3, lonD: number, latD: number, r: number) => {
    const a = (lonD * Math.PI) / 180;
    const b = (latD * Math.PI) / 180;
    return out.set(Math.cos(b) * Math.cos(a) * r, Math.sin(b) * r, -Math.cos(b) * Math.sin(a) * r);
  };
  const [A, M, B] = keys;
  const pose = (p: number): View => {
    const e = ramp(p, 0, 1);
    const d = Math.exp(through(Math.log(A.d), Math.log(M.d), Math.log(B.d), e));
    const cLon = lon + through(A.dLon, M.dLon, B.dLon, e);
    const cLat = Math.max(-80, Math.min(80, lat + through(A.dLat, M.dLat, B.dLat, e)));
    const tLat = lat + through(A.tLat, M.tLat, B.tLat, e);
    const tH = through(A.tH, M.tH, B.tH, e);
    bodyQ.setFromAxisAngle(yAxis, spinAngle).premultiply(tiltQ);
    place(cam, cLon, cLat, d).applyQuaternion(bodyQ);
    place(tgt, lon, tLat, tH).applyQuaternion(bodyQ);
    return {
      position: [cam.x, cam.y, cam.z],
      target: [tgt.x, tgt.y, tgt.z],
      near: 0.15,
      far: 9,
    };
  };

  const size = new T.Vector2();
  return {
    view: pose(0),
    beats: storyBeats(ctx),
    pose,
    update(time, _dt, p) {
      const et = time * SPIN;
      spinAngle = marked === "dawn" ? 0 : et * 0.05;
      spin.rotation.y = spinAngle;
      earth.update(et, camera);
      const px = pixelScale(ctx, size);
      // Dawn: the whole Earth turns under the camera, which keeps to the Sun.
      if (marked === "dawn") earth.group.quaternion.setFromAxisAngle(axisW, turnOnce(p));
      for (const s of siteParts) s.update(time, px, p);
      // Earth's own panels stay off: the overlay draws the fields.
      earth.uniforms.uSolar.value = 0;
      overU.uSolar.value = solar * grow(p, 0.025);
      earth.uniforms.uLights.value = mix(Math.min(lights, 0.7), lights, ramp(p, 0, 0.8));
      overU.uTime.value = et;
      overU.uGreen.value = green * grow(p, 0.05);
      if (act === "fields") {
        // As much farmland given back as the green share, over the story's middle.
        fieldsU.uFields.value = green * ramp(p, 0.12, 0.92);
        fieldsU.uYield.value = ramp(p, 0.1, 0.9);
      }
      overU.uIce.value = ice * grow(p, 0.08);
      gridR.built.value = grid * grow(p, 1.02 / links.length);
      if (grid > 0) drawGrid(gridR.built.value);
      gridR.update(time);
      if (reefs > 0) overU.uReefs.value = reefs * grow(p, 0.06);
      if (desal > 0) {
        // The first plant, its pipeline and its green farm are there at the opening.
        const d = desal * grow(p, 0.2);
        overU.uDesal.value = d;
        pipes.built.value = d;
        drawPipes(d);
        pipes.update(time);
        plants.built.value = d;
        plants.update(time, px);
      }
      if (ships > 0) {
        const clean = ships * grow(p, 0.03);
        cleanShips.built.value = clean;
        smoky.built.value = 1 - clean;
        lanes.update(time);
        smoky.update(time);
        cleanShips.update(time);
      }
      if (veil > 0) {
        veilU.uVeil.value = veil * grow(p, 0.05);
        veilU.uTime.value = et;
      }
      if (heatShown) {
        // Shares light one after another at an even pace; the census grows from the region.
        heatU.uHeat.value = act === "shares" ? mix(0.04, 1, p) : heat * grow(p, 0.14);
        towers.built.value = heatU.uHeat.value;
        towers.update(time, px);
        cool.value = ramp(p, 0.25, 0.9);
      }
      newLights.built.value = ramp(lights, 0.7, 1) * ramp(p, 0.05, 1);
      newLights.update(time, px);
      const arc = rings * grow(p, 0.06);
      ringLine.reveal.value = arc;
      ringLine.update(time);
      ringTethers.built.value = arc;
      ringTethers.update(time);
      factories.built.value = arc;
      factories.update(time, px);
      if (aurora) {
        aurora.u.uTime.value = time;
        if (act === "storm") {
          // Quiet ovals, then the storm: they flare and spread toward the equator, and ease back.
          const s = ramp(p, 0.3, 0.45) * (1 - 0.6 * ramp(p, 0.75, 1));
          aurora.u.uOn.value = 0.45 + 1.5 * s;
          const r = 1 + 0.75 * s;
          for (const m of aurora.ovals) {
            m.scale.set(r, 1, r);
            m.position.y = Math.sqrt(Math.max(0, 1 - (0.38 * r) ** 2)) * 1.005;
          }
        } else aurora.u.uOn.value = 0.6 + 0.4 * ramp(p, 0, 1);
      }
      mark.on.value = 1 - ramp(p, 0.15, 0.55);
      mark.update(time);
    },
    dispose() {
      sky.dispose();
      earth.dispose();
      overGeo.dispose();
      overMat.dispose();
      gridR.dispose();
      pipes.dispose();
      plants.dispose();
      lanes.dispose();
      smoky.dispose();
      cleanShips.dispose();
      heatGeo.dispose();
      heatMat.dispose();
      veilGeo.dispose();
      veilMat.dispose();
      towers.dispose();
      newLights.dispose();
      ringLine.dispose();
      ringTethers.dispose();
      factories.dispose();
      aurora?.geo.dispose();
      aurora?.mat.dispose();
      mark.dispose();
      for (const s of siteParts) s.dispose();
    },
  };
};

export default globe;
