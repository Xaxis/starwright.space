/**
 * Light the systems scenes are made of, drawn by the GPU: points that switch on as a clock passes
 * them (a field's status lights, a network's nodes), particles flowing along arcs (parts on their
 * way to a new copy, packets on a link) and lines whose pulses run along them (links, beams,
 * lineage). Each point keeps a minimum size in pixels, so a light a metre across still glows from
 * a kilometre up, and each is additive, so the bloom pass turns crowds of them into a haze.
 *
 * Arrivals read as events: a light flares as it comes on and settles to its own glow, and a link
 * flashes along its length when its drawing tip reaches the far end. Both windows scale with the
 * thing's own window on the clock, so they look the same whatever unit a kind's clock counts in.
 *
 * A light or a link can also turn: change colour over its own window later on the clock (a lock
 * opening, a key upgraded, a result in), flaring again as it does. A link's new colour runs along it
 * from one end, so the change reads as something passing through. Callers that never turn compile
 * without it.
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { glowTexture } from "../bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import type { GrowClock } from "./grow.ts";

const DOT_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform sampler2D uDot;
varying vec3 vColour;
varying float vAlpha;
void main() {
  float a = texture2D(uDot, gl_PointCoord).r * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColour * a, a);
  ${FRAG_TAIL}
}`;

const LIGHTS_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec2 aGrow;
attribute vec3 aColour;
attribute float aSeed;
attribute float aScale;
#ifdef TURN
attribute vec2 aTurn;
attribute vec3 aTurnColour;
uniform float uTurnFlare;
#endif
uniform float uBuilt;
uniform float uTime;
uniform float uSize;
uniform float uPixel;
uniform float uMin;
uniform float uMax;
uniform float uTwinkle;
uniform float uGain;
uniform float uFlare;
uniform float uHaze;
varying vec3 vColour;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float t0 = aGrow.x + aGrow.y * 0.6;
  float t1 = aGrow.x + aGrow.y * 1.4 + 1e-4;
  float on = smoothstep(t0, t1, uBuilt);
  // The flare: brightest as the light finishes coming on, gone after two and a half windows. Lights
  // a kind keeps on from before its clock starts (a negative start) do not flare.
  float flare = uFlare * on * (1.0 - smoothstep(t1, t1 + aGrow.y * 2.5 + 1e-4, uBuilt)) * step(0.0, aGrow.x);
  vec3 colour = aColour;
#ifdef TURN
  // A light with a turn (a start of zero or more) eases to its second colour and flares again.
  // A point that never turns carries (-1, -1); smoothstep with its edges reversed is undefined.
  if (aTurn.x >= 0.0) {
    float u0 = aTurn.x;
    float u1 = aTurn.x + aTurn.y + 1e-4;
    float turned = smoothstep(u0, u1, uBuilt);
    colour = mix(aColour, aTurnColour, turned);
    flare = max(flare, uTurnFlare * turned * (1.0 - smoothstep(u1, u1 + aTurn.y * 2.5 + 1e-4, uBuilt)));
  }
#endif
  float tw = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (0.8 + aSeed * 2.5) + aSeed * 61.0));
  float raw = uPixel * uSize * aScale * (1.0 + flare * 0.7) / max(-mv.z, 1e-6);
  // A light held at the minimum size gives back the light it does not cover (down to uHaze), so a
  // far crowd reads as a haze rather than a white blot.
  float fade = mix(1.0, clamp(raw / uMin, 0.0, 1.0), 1.0 - uHaze);
  vAlpha = on * fade;
  vColour = colour * tw * uGain * (1.0 + flare * 1.6);
  gl_PointSize = clamp(raw, uMin, uMax) * step(0.001, on);
  ${VERT_TAIL}
}`;

export interface Glows {
  points: THREE.Points;
  uniforms: {
    uGain: { value: number };
    uSize: { value: number };
    uMin: { value: number };
    uMax: { value: number };
    uFlare: { value: number };
    uHaze: { value: number };
    uTwinkle: { value: number };
  };
  /** Pixel scale for sizes: call each frame with the canvas height in device pixels. */
  update(pixelHeight: number): void;
  dispose(): void;
}

export interface GlowOptions {
  /** x, y, z per point. */
  position: Float32Array;
  /** start, length per point, on the clock. */
  grow: Float32Array;
  /** r, g, b per point (linear, may exceed 1), or one colour for all. */
  colour: Float32Array | THREE.Color;
  /** Size in scene units at distance 1, and the pixel clamp. */
  size: number;
  /** A multiple of size per point (a hub larger than its town), 1 when left out. */
  scale?: Float32Array;
  min?: number;
  max?: number;
  twinkle?: number;
  gain?: number;
  /** How brightly a light flares as it comes on, before settling: 0 none, 1 about two and a half
   * times its glow. */
  flare?: number;
  /** The least a light held at the minimum size keeps of its brightness: 1 (all of it) keeps a
   * metre-wide light bright from any distance; lower lets a far crowd fade to a haze. */
  haze?: number;
  /** A later change of colour per point. */
  turn?: GlowTurn;
}

export interface GlowTurn {
  /** start, length per point, on the clock; a negative start never turns. */
  at: Float32Array;
  /** The colour each point turns to (a black one fades it out), or one colour for all. */
  colour: Float32Array | THREE.Color;
  /** How brightly a light flares as it turns, as for `flare`; 0.5 when left out. */
  flare?: number;
}

/** One colour per point, from an array already made or a single colour. */
function perPoint(c: Float32Array | THREE.Color, n: number): Float32Array {
  if (c instanceof Float32Array) return c;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) out.set([c.r, c.g, c.b], i * 3);
  return out;
}

export function makeGlows(ctx: KindContext, clock: GrowClock, o: GlowOptions): Glows {
  const T = ctx.three;
  const n = Math.floor(o.position.length / 3);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(o.position, 3));
  geo.setAttribute("aGrow", new T.BufferAttribute(o.grow, 2));
  geo.setAttribute("aColour", new T.BufferAttribute(perPoint(o.colour, n), 3));
  if (o.turn) {
    geo.setAttribute("aTurn", new T.BufferAttribute(o.turn.at, 2));
    geo.setAttribute("aTurnColour", new T.BufferAttribute(perPoint(o.turn.colour, n), 3));
  }
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) seed[i] = (((i * 0.6180339887) % 1) + (i % 7) * 0.13) % 1;
  geo.setAttribute("aSeed", new T.BufferAttribute(seed, 1));
  geo.setAttribute("aScale", new T.BufferAttribute(o.scale ?? new Float32Array(n).fill(1), 1));
  const uniforms = {
    uBuilt: clock.uBuilt,
    uTime: clock.uTime,
    uSize: { value: o.size },
    uPixel: { value: 1 },
    uMin: { value: o.min ?? 1.5 },
    uMax: { value: o.max ?? 40 },
    uTwinkle: { value: o.twinkle ?? 0.3 },
    uGain: { value: o.gain ?? 1 },
    uFlare: { value: o.flare ?? 0.5 },
    uHaze: { value: o.haze ?? 1 },
    uTurnFlare: { value: o.turn?.flare ?? 0.5 },
    uDot: { value: glowTexture(ctx) },
  };
  const mat = new T.ShaderMaterial({
    vertexShader: LIGHTS_VERT,
    fragmentShader: DOT_FRAG,
    uniforms,
    defines: o.turn ? { TURN: "" } : {},
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    uniforms,
    update(h) {
      uniforms.uPixel.value = h * 0.5;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * The path every flow and link follows, in GLSL: a quadratic arc from a to b that bows by lift (up
 * for ARC_UP; outward from the origin for ARC_SPHERE, where a and b sit on a sphere around it).
 */
const PATH = /* glsl */ `
vec3 pathAt(vec3 a, vec3 b, float lift, float s) {
#if defined(ARC_SPHERE)
  float ra = length(a);
  float rb = length(b);
  vec3 d = normalize(mix(a, b, s) + 1e-6);
  return d * (mix(ra, rb, s) + lift * 4.0 * s * (1.0 - s));
#else
  vec3 mid = (a + b) * 0.5 + vec3(0.0, lift, 0.0);
  return mix(mix(a, mid, s), mix(mid, b, s), s);
#endif
}
`;

const FLOW_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec4 aFlow;    // lift, phase, speed, size
attribute vec2 aWindow;  // the clock's window while this particle runs
attribute vec3 aColour;
uniform float uClock;
uniform float uTime;
uniform float uRate;
uniform float uPixel;
uniform float uMin;
uniform float uMax;
uniform float uFade;
varying vec3 vColour;
varying float vAlpha;
${PATH}
void main() {
  float s = fract(aFlow.y + uTime * uRate * aFlow.z);
  vec3 p = pathAt(aFrom, aTo, aFlow.x, s);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float fl = (uFade > 0.0 ? uFade : (aWindow.y - aWindow.x) * 0.28) + 1e-4;
  float w0 = smoothstep(aWindow.x, aWindow.x + fl, uClock);
  float w1 = 1.0 - smoothstep(aWindow.y - fl, aWindow.y, uClock);
  float live = w0 * w1;
  vAlpha = live * smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.85, 1.0, s));
  vColour = aColour;
  gl_PointSize = clamp(uPixel * aFlow.w / max(-mv.z, 1e-6), uMin, uMax) * step(0.001, live);
  ${VERT_TAIL}
}`;

export interface FlowSpec {
  from: Float32Array;
  to: Float32Array;
  /** lift, phase (0 to 1), speed (a multiple of the rate), size (scene units at distance 1). */
  flow: Float32Array;
  window: Float32Array;
  colour: Float32Array;
}

export interface Flow {
  points: THREE.Points;
  uniforms: {
    uClock: { value: number };
    uRate: { value: number };
    uMin: { value: number };
    uMax: { value: number };
    uFade: { value: number };
  };
  update(time: number, pixelHeight: number): void;
  dispose(): void;
}

/**
 * Particles along arcs, each running while uClock is inside its window. They fade in and out over
 * `fade` of the clock at each end of their window, or over 28 percent of the window when left out,
 * so a batch that starts together (a replicator's next generation of parts) eases in rather than
 * appearing in one step. A long-running stream wants a fixed fade, or it would take most of the
 * story to appear.
 */
export function makeFlow(
  ctx: KindContext,
  f: FlowSpec,
  o: { rate: number; sphere?: boolean; min?: number; max?: number; fade?: number },
): Flow {
  const T = ctx.three;
  const n = Math.floor(f.from.length / 3);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("aFrom", new T.BufferAttribute(f.from, 3));
  geo.setAttribute("aTo", new T.BufferAttribute(f.to, 3));
  geo.setAttribute("aFlow", new T.BufferAttribute(f.flow, 4));
  geo.setAttribute("aWindow", new T.BufferAttribute(f.window, 2));
  geo.setAttribute("aColour", new T.BufferAttribute(f.colour, 3));
  const uniforms = {
    uClock: { value: 0 },
    uTime: { value: 0 },
    uRate: { value: o.rate },
    uPixel: { value: 1 },
    uMin: { value: o.min ?? 1.2 },
    uMax: { value: o.max ?? 24 },
    uFade: { value: o.fade ?? 0 },
    uDot: { value: glowTexture(ctx) },
  };
  const mat = new T.ShaderMaterial({
    vertexShader: FLOW_VERT,
    fragmentShader: DOT_FRAG,
    uniforms,
    defines: o.sphere ? { ARC_SPHERE: "" } : {},
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    uniforms,
    update(time, h) {
      uniforms.uTime.value = time;
      uniforms.uPixel.value = h * 0.5;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

const LINK_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec3 aFrom;
attribute vec3 aTo;
attribute vec4 aLink;   // lift, along (0 to 1), seed, weight
attribute vec2 aBorn;   // start on the clock, time to draw
uniform float uClock;
varying float vAlong;
varying float vDrawn;
varying float vSeed;
varying float vWeight;
varying float vFlash;
#ifdef TURN
attribute vec2 aTurn;   // start on the clock, time to run along (negative: from the far end)
varying float vTurn;
varying float vBack;
#endif
${PATH}
void main() {
#ifdef TURN
  // How far along the link its new colour has run: below 0 before the turn, past 1 once done.
  vTurn = aTurn.x < 0.0 ? -1.0 : (uClock - aTurn.x) / max(abs(aTurn.y), 1e-4) * 1.2 - 0.1;
  vBack = step(aTurn.y, 0.0);
#endif
  vec3 p = pathAt(aFrom, aTo, aLink.x, aLink.y);
  vAlong = aLink.y;
  float u = (uClock - aBorn.x) / max(aBorn.y, 1e-4);
  vDrawn = clamp(u, 0.0, 1.0);
  // Once drawn, the whole link flashes and settles over two and a half drawing times.
  vFlash = smoothstep(0.85, 1.0, u) * (1.0 - smoothstep(1.0, 3.5, u));
  vSeed = aLink.z;
  vWeight = aLink.w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  ${VERT_TAIL}
}`;

const LINK_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uTime;
uniform float uPulses;
uniform float uSpeed;
uniform float uGain;
uniform float uFlash;
uniform vec3 cLine;
uniform vec3 cPulse;
varying float vAlong;
varying float vDrawn;
varying float vSeed;
varying float vWeight;
varying float vFlash;
#ifdef TURN
uniform vec3 cLine2;
uniform vec3 cPulse2;
varying float vTurn;
varying float vBack;
#endif
void main() {
  if (vAlong > vDrawn) discard;
  // The drawing tip glows, fading as it reaches the far end; pulses run along a finished link.
  float tip = smoothstep(vDrawn - 0.12, vDrawn, vAlong) * (1.0 - smoothstep(0.9, 1.0, vDrawn));
  float ph = vAlong * 2.0 - uTime * uSpeed * (0.6 + vSeed) + vSeed * 17.0;
  float pulse = pow(max(0.5 + 0.5 * sin(ph * 6.2832), 0.0), 14.0) * uPulses * step(0.5, fract(vSeed * 7.3) + uPulses * 0.6);
  // The flash is brightest at the far end, so the link reads as answered.
  float flash = uFlash * vFlash * (0.55 + 0.45 * vAlong);
  vec3 line = cLine;
  vec3 pc = cPulse;
  float front = 0.0;
#ifdef TURN
  // The new colour runs along the link, its leading edge glowing as it goes.
  float at = mix(vAlong, 1.0 - vAlong, vBack);
  float turned = smoothstep(at - 0.04, at + 0.04, vTurn);
  line = mix(cLine, cLine2, turned);
  pc = mix(cPulse, cPulse2, turned);
  front = (1.0 - smoothstep(0.0, 0.1, abs(vTurn - at))) * step(vTurn, 1.1);
#endif
  vec3 c = line * (0.35 + 0.65 * vWeight) + pc * (pulse * 2.6 + tip * 2.0 + flash * 1.4 + front * 2.2);
  float a = (0.25 + 0.75 * vWeight) * uGain;
  gl_FragColor = vec4(c * a, a);
  ${FRAG_TAIL}
}`;

export interface LinkSpec {
  from: Float32Array;
  to: Float32Array;
  /** lift, seed (0 to 1), weight (0 to 1) per link. */
  link: Float32Array;
  /** start, time to draw, per link, on the clock. */
  born: Float32Array;
  /** Segments per link. */
  segments: Uint8Array | number[];
}

export interface Links {
  lines: THREE.LineSegments;
  uniforms: {
    uClock: { value: number };
    uPulses: { value: number };
    uSpeed: { value: number };
    uGain: { value: number };
    uFlash: { value: number };
    cLine: { value: THREE.Color };
    cPulse: { value: THREE.Color };
  };
  update(time: number): void;
  dispose(): void;
}

export interface LinkTurn {
  /** start, time to run along, per link, on the clock; a negative start never turns, a negative
   * time runs the new colour from the far end back. */
  at: Float32Array;
  line: THREE.Color;
  pulse: THREE.Color;
}

/**
 * Links as arcs that draw themselves when the clock reaches them, flash as they connect (`flash`,
 * 0 for none), then carry pulses; with `turn`, each later changes colour along its length.
 */
export function makeLinks(
  ctx: KindContext,
  l: LinkSpec,
  o: {
    line: THREE.Color;
    pulse: THREE.Color;
    pulses: number;
    speed?: number;
    gain?: number;
    flash?: number;
    sphere?: boolean;
    turn?: LinkTurn;
  },
): Links {
  const T = ctx.three;
  const n = l.segments.length;
  let verts = 0;
  for (let i = 0; i < n; i++) verts += (l.segments[i] as number) * 2;
  const from = new Float32Array(verts * 3);
  const to = new Float32Array(verts * 3);
  const link = new Float32Array(verts * 4);
  const born = new Float32Array(verts * 2);
  const turn = o.turn ? new Float32Array(verts * 2) : undefined;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const segs = l.segments[i] as number;
    for (let s = 0; s < segs; s++) {
      for (const t of [s / segs, (s + 1) / segs]) {
        from.set(l.from.subarray(i * 3, i * 3 + 3), v * 3);
        to.set(l.to.subarray(i * 3, i * 3 + 3), v * 3);
        link[v * 4] = l.link[i * 3] as number;
        link[v * 4 + 1] = t;
        link[v * 4 + 2] = l.link[i * 3 + 1] as number;
        link[v * 4 + 3] = l.link[i * 3 + 2] as number;
        born[v * 2] = l.born[i * 2] as number;
        born[v * 2 + 1] = l.born[i * 2 + 1] as number;
        if (turn && o.turn) turn.set(o.turn.at.subarray(i * 2, i * 2 + 2), v * 2);
        v++;
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(verts * 3), 3));
  geo.setAttribute("aFrom", new T.BufferAttribute(from, 3));
  geo.setAttribute("aTo", new T.BufferAttribute(to, 3));
  geo.setAttribute("aLink", new T.BufferAttribute(link, 4));
  geo.setAttribute("aBorn", new T.BufferAttribute(born, 2));
  if (turn) geo.setAttribute("aTurn", new T.BufferAttribute(turn, 2));
  const uniforms = {
    uClock: { value: 0 },
    uTime: { value: 0 },
    uPulses: { value: o.pulses },
    uSpeed: { value: o.speed ?? 0.4 },
    uGain: { value: o.gain ?? 1 },
    uFlash: { value: o.flash ?? 0.6 },
    cLine: { value: o.line },
    cPulse: { value: o.pulse },
    cLine2: { value: o.turn?.line ?? o.line },
    cPulse2: { value: o.turn?.pulse ?? o.pulse },
  };
  const defines: Record<string, string> = {};
  if (o.sphere) defines.ARC_SPHERE = "";
  if (o.turn) defines.TURN = "";
  const mat = new T.ShaderMaterial({
    vertexShader: LINK_VERT,
    fragmentShader: LINK_FRAG,
    uniforms,
    defines,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const lines = new T.LineSegments(geo, mat);
  lines.frustumCulled = false;
  return {
    lines,
    uniforms,
    update(time) {
      uniforms.uTime.value = time;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
