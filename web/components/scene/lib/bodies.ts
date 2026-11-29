/**
 * The worlds every scene shares: Earth (day, night lights, clouds, air), the Sun, the Moon,
 * Mercury and the sky. Distances in scenes are in Earth radii unless a kind says otherwise.
 */
import type * as THREE from "three";
import type { KindContext } from "../types.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "./glsl.ts";

const cache = new Map<string, THREE.Texture>();

/** A map from public/maps/, loaded once per page and shared by every scene. */
export function map(ctx: KindContext, name: string): THREE.Texture {
  const hit = cache.get(name);
  if (hit) return hit;
  const T = ctx.three;
  const tex = new T.TextureLoader().load(`/maps/${name}`, () => ctx.redraw());
  tex.colorSpace =
    name.includes("night") || name.includes("clouds") ? T.NoColorSpace : T.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(name, tex);
  return tex;
}

/** Linear-light colour from #rrggbb, scaled. */
export function lin(ctx: KindContext, hex: string, k = 1): THREE.Color {
  return new ctx.three.Color(hex).multiplyScalar(k);
}

const EARTH_VERT = /* glsl */ `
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

const EARTH_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform vec3 uCam;
uniform float uTime;
uniform float uSolar;   // share of the sunniest deserts covered in panels, 0 to 1
uniform float uLights;  // night lights' strength
uniform vec3 cPower;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
${NOISE}
float blob(vec2 ll, vec2 c, vec2 r) {
  return 1.0 - smoothstep(0.55, 1.0, length((ll - c) / r));
}
// The sunniest deserts, as soft ellipses (centre and half-widths in degrees): where panels go.
// The same parks the globe kind draws, so the Earth reads the same in every scene.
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
void main() {
  vec3 N = normalize(vN);
  vec3 L = normalize(uSun);
  vec3 V = normalize(uCam - vWorld);
  vec3 H = normalize(L + V);
  float mu = dot(N, L);
  float day = smoothstep(-0.12, 0.18, mu);
  vec3 albedo = texture2D(uDay, vUv).rgb;
  float cloud = texture2D(uClouds, vUv + vec2(uTime * 0.0006, 0.0)).r;
  cloud = smoothstep(0.15, 0.95, cloud) * 0.8;
  vec2 ll = vec2(vUv.x * 360.0 - 180.0, vUv.y * 180.0 - 90.0);
  float land = step(0.06, albedo.r + albedo.g - albedo.b * 0.6);
  // Panels: blocks a degree across in parks that follow the sand, each a grid of fields, each
  // filling row by row from its southern edge once the share passes its own draw.
  float panel = 0.0;
  float draw = 0.0;
  if (uSolar > 0.001) {
    float sand = smoothstep(0.28, 0.5, albedo.r) * step(albedo.b * 1.15, albedo.r);
    float sun = sunny(ll) * land * sand;
    float park = smoothstep(0.3, 0.6, vnoise(vObj * 18.0));
    vec2 cell = floor(ll);
    vec2 inCell = fract(ll);
    draw = hash13(vec3(cell, 7.0));
    vec2 sub = fract(inCell * 5.0);
    float margin = step(0.05, sub.x) * step(sub.x, 0.95) * step(0.08, sub.y) * step(sub.y, 0.92);
    float fill = clamp((uSolar * sun * mix(0.6, 1.0, park) - draw * 0.9) * 14.0, 0.0, 1.0);
    panel = step(inCell.y, fill) * step(0.001, fill) * mix(0.35, 1.0, margin);
    albedo = mix(albedo, vec3(0.006, 0.012, 0.035) * (0.8 + 0.2 * step(0.5, fract(inCell.y * 60.0))), panel);
  }
  vec3 lit = albedo * (max(mu, 0.0) * 1.25 + 0.015);
  // Sun glint on water and on glass.
  float water = 1.0 - land;
  float spec = pow(max(dot(N, H), 0.0), 60.0) * water * 0.35 + pow(max(dot(N, H), 0.0), 220.0) * panel * 2.5;
  lit += vec3(1.0, 0.92, 0.75) * spec * day;
  // A warm band where the Sun is low: the ground at dawn and dusk.
  float low = smoothstep(-0.16, 0.0, mu) * (1.0 - smoothstep(0.0, 0.3, mu));
  lit += vec3(1.0, 0.45, 0.18) * low * 0.035 * land;
  // Clouds over everything, lit by the Sun, catching the low Sun's colour at the terminator.
  vec3 cloudLit = mix(vec3(1.0, 0.6, 0.36), vec3(1.0), smoothstep(0.0, 0.35, mu));
  lit = mix(lit, cloudLit * (max(mu, 0.0) * 1.1 + 0.01), cloud * 0.85);
  // Night: city lights, and the panel fields' delivered power as a warm glow at dusk.
  float night = 1.0 - day;
  vec3 lights = texture2D(uNight, vUv).rgb;
  lit += lights * vec3(1.0, 0.72, 0.38) * night * uLights * (1.0 - cloud * 0.6) * 1.6;
  float dusk = 1.0 - smoothstep(-0.25, 0.2, mu);
  lit += cPower * panel * dusk * (0.5 + 0.5 * sin(uTime * 1.2 + draw * 30.0)) * 0.35;
  // The air at the limb: blue by day, warm along the terminator.
  float rim = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 3.0);
  vec3 air = mix(vec3(1.0, 0.5, 0.25), vec3(0.32, 0.55, 1.0), smoothstep(-0.1, 0.35, mu));
  lit += air * rim * (0.15 + 0.85 * smoothstep(-0.3, 0.5, mu)) * 0.9;
  gl_FragColor = vec4(lit, 1.0);
  ${FRAG_TAIL}
}`;

const AIR_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uSun;
uniform vec3 uCam;
varying vec3 vN;
varying vec3 vWorld;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vWorld);
  vec3 S = normalize(uSun);
  float edge = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 4.0);
  float m = dot(N, S);
  float lit = smoothstep(-0.35, 0.6, m);
  // Blue where the Sun is high, sunset colours where the air is lit edge-on.
  vec3 c = mix(vec3(1.0, 0.48, 0.2), vec3(0.35, 0.6, 1.0), smoothstep(-0.12, 0.4, m));
  // Looking toward the Sun past the limb, the air scatters forward and the thin crescent glows.
  float fwd = pow(max(dot(-V, S), 0.0), 6.0);
  gl_FragColor = vec4(c * edge * lit * (1.6 + 1.8 * fwd), edge * lit);
  ${FRAG_TAIL}
}`;

export interface EarthOptions {
  /** World position of the Sun, for the light's direction. */
  sun: THREE.Vector3;
}

export interface Earth {
  group: THREE.Group;
  /** The part that turns with the ground: add anything fixed to the surface here. */
  spin: THREE.Group;
  uniforms: {
    uSolar: { value: number };
    uLights: { value: number };
    uTime: { value: number };
    uCam: { value: THREE.Vector3 };
    uSun: { value: THREE.Vector3 };
  };
  /** Spin the globe and keep the shaders' camera and Sun current. */
  update(time: number, camera: THREE.Camera): void;
  dispose(): void;
}

/** Earth at radius 1, its axis tilted, turning. */
export function makeEarth(ctx: KindContext, o: EarthOptions): Earth {
  const T = ctx.three;
  const seg = ctx.detail < 1 ? 64 : 128;
  const geo = new T.SphereGeometry(1, seg, seg / 2);
  const uniforms = {
    uDay: { value: map(ctx, "earth-day.jpg") },
    uNight: { value: map(ctx, "earth-night.jpg") },
    uClouds: { value: map(ctx, "earth-clouds.jpg") },
    uSun: { value: o.sun.clone() },
    uCam: { value: new T.Vector3() },
    uTime: { value: 0 },
    uSolar: { value: 0 },
    uLights: { value: 1 },
    cPower: { value: lin(ctx, "#ffb347", 1.2) },
  };
  const mat = new T.ShaderMaterial({
    vertexShader: EARTH_VERT,
    fragmentShader: EARTH_FRAG,
    uniforms,
  });
  const globe = new T.Mesh(geo, mat);
  const airGeo = new T.SphereGeometry(1.025, 64, 32);
  const airMat = new T.ShaderMaterial({
    vertexShader: EARTH_VERT,
    fragmentShader: AIR_FRAG,
    uniforms: { uSun: uniforms.uSun, uCam: uniforms.uCam },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.BackSide,
  });
  const air = new T.Mesh(airGeo, airMat);
  const tilt = new T.Group();
  tilt.rotation.z = (23.44 * Math.PI) / 180;
  // Kinds reach the spinning part as group.children[0].children[0]: keep it first in the tilt.
  const spin = new T.Group();
  spin.add(globe);
  tilt.add(spin, air);
  const group = new T.Group();
  group.add(tilt);
  const w = new T.Vector3();
  return {
    group,
    spin,
    uniforms,
    update(time, camera) {
      spin.rotation.y = time * 0.05;
      uniforms.uTime.value = time;
      camera.getWorldPosition(uniforms.uCam.value);
      group.getWorldPosition(w);
      uniforms.uSun.value.copy(o.sun).sub(w);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      airGeo.dispose();
      airMat.dispose();
    },
  };
}

const SUN_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uTime;
uniform float uDim;
varying vec3 vN;
varying vec3 vObj;
varying vec3 vWorld;
uniform vec3 uCam;
${NOISE}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vWorld);
  float mu = clamp(dot(N, V), 0.0, 1.0);
  // Granules that boil slowly, inside larger cells that drift.
  float gran = fbm(vObj * 9.0 + uTime * 0.05) * 0.6 + fbm(vObj * 31.0 - uTime * 0.08) * 0.4;
  // Darker and redder toward the limb, as the Sun's edge is.
  float limb = 0.4 + 0.6 * pow(max(mu, 0.0), 0.55);
  vec3 c = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.86, 0.58), gran * (0.55 + 0.45 * mu)) * limb;
  gl_FragColor = vec4(c * (2.6 * (1.0 - uDim) + 0.25), 1.0);
  ${FRAG_TAIL}
}`;

const SUN_VERT = EARTH_VERT;

/** The corona: a camera-facing disc of soft streamers a few solar radii out, drifting slowly. */
const CORONA_VERT = /* glsl */ `
${VERT_HEAD}
uniform float uReach;
varying vec2 vQ;
void main() {
  vQ = position.xy * 2.0;
  // Built in view space, so it faces the camera from anywhere without being turned each frame.
  float s = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += vQ * uReach * s;
  gl_Position = projectionMatrix * mv;
  ${VERT_TAIL}
}`;
const CORONA_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform float uTime;
uniform float uDim;
uniform float uK;     // the quad's half-width in solar radii
varying vec2 vQ;
${NOISE}
void main() {
  float r = length(vQ) * uK;
  if (r > uK) discard;
  vec2 d = normalize(vQ + 1e-6);
  float n = vnoise(vec3(d * 3.0, uTime * 0.02)) * 0.6 + vnoise(vec3(d * 11.0, uTime * 0.04 + r * 0.25)) * 0.4;
  float rays = 0.4 + 1.2 * smoothstep(0.4, 0.8, n);
  float k = rays * pow(max(r, 1.0), -2.7) * (1.0 - smoothstep(uK * 0.55, uK, r));
  vec3 c = mix(vec3(1.0, 0.55, 0.25), vec3(1.0, 0.86, 0.66), clamp(2.0 - r, 0.0, 1.0));
  gl_FragColor = vec4(c * k * 0.9 * (1.0 - 0.92 * uDim), 1.0);
  ${FRAG_TAIL}
}`;

export interface Sun {
  group: THREE.Group;
  /** 0 bright, 1 the swarm has caught nearly all its light. */
  dim: { value: number };
  update(time: number, camera: THREE.Camera): void;
  dispose(): void;
}

/** The Sun at a radius in scene units, with a corona and a glow that scale with it. */
export function makeSun(ctx: KindContext, radius: number): Sun {
  const T = ctx.three;
  const geo = new T.SphereGeometry(radius, 64, 32);
  const uniforms = { uTime: { value: 0 }, uDim: { value: 0 }, uCam: { value: new T.Vector3() } };
  const mat = new T.ShaderMaterial({ vertexShader: SUN_VERT, fragmentShader: SUN_FRAG, uniforms });
  const body = new T.Mesh(geo, mat);
  const K = 4;
  const coronaGeo = new T.PlaneGeometry(1, 1);
  const coronaMat = new T.ShaderMaterial({
    vertexShader: CORONA_VERT,
    fragmentShader: CORONA_FRAG,
    uniforms: {
      uTime: uniforms.uTime,
      uDim: uniforms.uDim,
      uK: { value: K },
      uReach: { value: radius * K },
    },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const corona = new T.Mesh(coronaGeo, coronaMat);
  corona.frustumCulled = false;
  const glowTex = glowTexture(ctx);
  const glowMat = new T.SpriteMaterial({
    map: glowTex,
    color: lin(ctx, "#ffb46b", 1.4),
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const glow = new T.Sprite(glowMat);
  glow.scale.setScalar(radius * 9);
  const group = new T.Group();
  group.add(body, corona, glow);
  const at = new T.Vector3();
  const scale = new T.Vector3();
  return {
    group,
    dim: uniforms.uDim,
    update(time, camera) {
      uniforms.uTime.value = time;
      camera.getWorldPosition(uniforms.uCam.value);
      // From far off the glow keeps a least size on screen (0.06 radians across), as glare
      // does, so a Sun seen from out past Mars still reads as the brightest thing in the sky and
      // its dimming as a swarm closes can be seen. Nearer than about 0.7 AU the glow is already
      // larger than that, so the views from Mercury, the swarm scenes and the system map, where
      // the Sun is near or drawn large, are unchanged.
      group.getWorldPosition(at);
      group.getWorldScale(scale);
      const far = (at.distanceTo(uniforms.uCam.value) * 0.06) / Math.max(scale.x, 1e-9);
      glow.scale.setScalar(Math.max(radius * 9, far));
      const glare = Math.min(1, Math.max(0, (far / (radius * 9) - 1) / 2));
      glowMat.opacity = (1 - 0.85 * uniforms.uDim.value) * (1 - 0.2 * glare);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      coronaGeo.dispose();
      coronaMat.dispose();
      glowMat.dispose();
    },
  };
}

let glowTex: THREE.Texture | undefined;
/** A soft round falloff, for glows and point sprites. */
export function glowTexture(ctx: KindContext): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.12, "rgba(255,255,255,0.55)");
  r.addColorStop(0.35, "rgba(255,255,255,0.12)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  glowTex = new ctx.three.CanvasTexture(c);
  return glowTex;
}

/** A textured, lit sphere: the Moon or Mercury. */
export function makeRock(
  ctx: KindContext,
  name: "moon.jpg" | "mercury.jpg",
  radius: number,
  sun: THREE.Vector3,
): { mesh: THREE.Mesh; update(camera: THREE.Camera): void; dispose(): void } {
  const T = ctx.three;
  const geo = new T.SphereGeometry(radius, 96, 48);
  const uniforms = { uMap: { value: map(ctx, name) }, uSun: { value: sun.clone() } };
  const mat = new T.ShaderMaterial({
    vertexShader: EARTH_VERT,
    fragmentShader: /* glsl */ `
      ${FRAG_HEAD}
      uniform sampler2D uMap;
      uniform vec3 uSun;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vWorld;
      void main() {
        vec3 c = texture2D(uMap, vUv).rgb;
        vec3 N = normalize(vN);
        float i = dot(N, normalize(uSun - vWorld));
        float e = max(dot(N, normalize(cameraPosition - vWorld)), 0.0);
        // Dust on an airless world scatters light back the way it came: the full disc is nearly
        // flat to the limb (lunar-Lambert), not shaded like a smooth ball, and the terminator is
        // sharp but not cut.
        float m = max(i, 0.0);
        float b = 0.3 * m + 0.7 * 2.0 * m / (m + e + 1e-3);
        b *= smoothstep(-0.02, 0.06, i);
        gl_FragColor = vec4(c * (b * 1.2 + 0.02), 1.0);
        ${FRAG_TAIL}
      }`,
    uniforms,
  });
  const mesh = new T.Mesh(geo, mat);
  return {
    mesh,
    update() {
      uniforms.uSun.value.copy(sun);
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** The Milky Way and the stars, on a sphere far behind everything. */
export function makeSky(ctx: KindContext, radius: number): { mesh: THREE.Mesh; dispose(): void } {
  const T = ctx.three;
  const geo = new T.SphereGeometry(radius, 48, 24);
  const mat = new T.ShaderMaterial({
    vertexShader: EARTH_VERT,
    fragmentShader: /* glsl */ `
      ${FRAG_HEAD}
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(uMap, vec2(1.0 - vUv.x, vUv.y)).rgb;
        gl_FragColor = vec4(c * c * 0.55, 1.0);
        ${FRAG_TAIL}
      }`,
    uniforms: { uMap: { value: map(ctx, "stars.jpg") } },
    side: T.BackSide,
    depthWrite: false,
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  // The sky follows the camera and sits just inside its far plane, which moves with the zoom.
  mesh.onBeforeRender = (_r, _s, cam) => {
    mesh.position.copy(cam.position);
    mesh.scale.setScalar(((cam as THREE.PerspectiveCamera).far * 0.5) / radius);
    mesh.updateMatrixWorld();
  };
  return {
    mesh,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
