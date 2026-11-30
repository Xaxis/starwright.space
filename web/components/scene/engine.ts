/**
 * One WebGL canvas for the whole page. Browsers allow only a handful of live WebGL contexts, and a
 * page here may hold many scenes, so the canvas moves to whichever scene the reader is looking at;
 * the others keep a still picture of their last frame. Loaded on demand: the page's text reads
 * before any of this arrives.
 *
 * Checks and tools read canvas.dataset: kind (the scene shown), idle ("1" once the frame asked for
 * is drawn and nothing moves) and progress.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { fadeBloomEdges } from "./bloom.ts";
import { KINDS, type KindName } from "./kinds/index.ts";
import { createPacer, damp } from "./motion.ts";
import type { Beat, KindWorld, Params, Picked, View } from "./types.ts";

export interface ShowOptions {
  kind: KindName;
  params: Params;
  colour: string;
  data?: unknown;
  /** Where the story starts, 0 to 1. */
  progress?: number;
  /** Play the story on its own (the hero) or wait for the reader. */
  autoplay?: boolean;
  /** Seconds the whole story takes when it plays. */
  duration?: number;
}

export interface Engine {
  canvas: HTMLCanvasElement;
  /** Builds a scene, replacing the one shown. Resolves once its first frame is drawn. */
  show(o: ShowOptions): Promise<KindWorld>;
  attach(host: HTMLElement): void;
  /** Lets the reader turn and zoom the camera. */
  setInteractive(on: boolean): void;
  setVisible(on: boolean): void;
  /** What lies under a point of the canvas, given in CSS pixels from its top left. */
  pick(x: number, y: number): Picked | undefined;
  setProgress(p: number): void;
  play(): void;
  pause(): void;
  playing(): boolean;
  beats(): Beat[];
  resetView(): void;
  /** The current frame as a data URL, for the still picture a scene keeps when the canvas leaves. */
  snapshot(): string;
  on(f: (e: { progress: number; playing: boolean }) => void): () => void;
  dispose(): void;
}

const REDUCED =
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function webgl2(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

export function createEngine(): Engine {
  const canvas = document.createElement("canvas");
  canvas.className = "scene-canvas";
  canvas.setAttribute("aria-hidden", "true");
  // A software renderer (SwiftShader, or a machine without a GPU) draws every pixel on the CPU:
  // fewer points, no multisampling and a lower resolution keep it usable. It also keeps its last
  // frame, since an idle scene (reduced motion) draws only once and a software compositor may read
  // the canvas again after the buffer has been cleared.
  const software = /swiftshader|llvmpipe|software/i.test(gpuName());
  canvas.dataset.software = software ? "1" : "0";
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !software,
    powerPreference: "high-performance",
    preserveDrawingBuffer: software,
    // The climb spans a city's lights to the whole Sun: one depth buffer has to hold both.
    logarithmicDepthBuffer: true,
  });
  renderer.setClearColor("#04050a");
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 1e5);
  let scene = new THREE.Scene();
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: software ? 0 : 4 }),
  );
  const pass = new RenderPass(scene, camera);
  composer.addPass(pass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.45, 0.82);
  bloom.materialHighPassFilter.fragmentShader = fadeBloomEdges(
    bloom.materialHighPassFilter.fragmentShader,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const controls = new OrbitControls(camera, canvas);
  // No coasting under reduced motion: the camera stops where the reader lets go, so nothing moves
  // between their inputs and the loop can rest.
  controls.enableDamping = !REDUCED;
  controls.dampingFactor = 0.08;
  controls.enabled = false;
  controls.enablePan = false;
  /** The reader has taken the camera: the story's own camera stops steering it. */
  let taken = false;
  controls.addEventListener("start", () => {
    taken = true;
    request();
  });
  // A change the reader makes asks for a frame. One the engine's own update makes, inside a frame
  // (a distance clamp, the last of the damping), must not: that fed itself, and a scene whose pose
  // sat outside its zoom limits redrew forever and never went idle.
  let drawing = false;
  controls.addEventListener("change", () => {
    if (!drawing) request();
  });

  let world: KindWorld | undefined;
  let host: HTMLElement | undefined;
  let visible = true;
  let playing = false;
  let progress = 0;
  let duration = 40;
  let time = 0;
  let raf = 0;
  let last = 0;
  let width = 0;
  let height = 0;
  let build = 0;
  /** The device's own ratio, capped: what the scene is drawn at before any slow frames. */
  const deviceCap = software ? 0.75 : 2;
  /** Lowered while frames run slow, so a weak GPU loses sharpness rather than smoothness. */
  let dprCap = deviceCap;
  let frameTime = 1 / 60;
  let sinceResize = 0;
  function adapt(dt: number) {
    if (!dt) return;
    frameTime += (dt - frameTime) * 0.08;
    sinceResize++;
    const dpr = renderer.getPixelRatio();
    if (frameTime > 1 / 30 && sinceResize > 45 && dpr > 0.5) {
      dprCap = Math.max(0.5, dpr - 0.25);
      sinceResize = 0;
      frameTime = 1 / 40;
      resize();
    }
  }
  const listeners = new Set<(e: { progress: number; playing: boolean }) => void>();
  const emit = () => {
    for (const f of listeners) f({ progress, playing });
  };

  function resize() {
    if (!host) return;
    const r = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    const natural = Math.min(window.devicePixelRatio || 1, w < 800 ? 1.5 : 1.75, deviceCap);
    const dpr = Math.min(natural, dprCap);
    if (w !== width || h !== height || renderer.getPixelRatio() !== dpr) {
      width = w;
      height = h;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      // Bloom blurs a fixed number of texels, so its halo's reach on screen goes as one over its
      // resolution. Sized at the device's own ratio, not the adapted one, it reaches as far after a
      // slow device lowers the ratio as before; sized with the scene, every halo widened at once,
      // a whole-frame flash part way through the story.
      bloom.setSize(Math.round(w * natural), Math.round(h * natural));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }
  const observer = new ResizeObserver(() => {
    resize();
    request();
  });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pacer = createPacer(
    () => (world?.beats ?? []).map((b) => b.at),
    () => duration,
  );
  /**
   * The story's camera follows its pose on a critically damped spring, in three parts: what it
   * looks at, the direction it looks from, and the logarithm of its distance. So it eases in and
   * out of every move, swings around its subject rather than cutting through it, and a zoom from a
   * city to the whole Sun takes as long per factor of ten at every scale.
   */
  const rig = {
    target: new THREE.Vector3(),
    dir: new THREE.Vector3(0, 0, 1),
    logD: 0,
    vTarget: new THREE.Vector3(),
    vDir: new THREE.Vector3(),
    vLogD: 0,
  };
  const goalTarget = new THREE.Vector3();
  const goalDir = new THREE.Vector3();
  /** Puts the rig where the camera is now, at rest. */
  function syncRig() {
    rig.target.copy(controls.target);
    goalDir.subVectors(camera.position, controls.target);
    const d = goalDir.length();
    if (d > 0) rig.dir.copy(goalDir).divideScalar(d);
    rig.logD = Math.log(Math.max(d, 1e-9));
    rig.vTarget.set(0, 0, 0);
    rig.vDir.set(0, 0, 0);
    rig.vLogD = 0;
  }
  /** Moves the camera toward a view; dt 0 puts it there at once. */
  function apply(view: View, dt: number) {
    goalTarget.set(...view.target);
    goalDir.set(...view.position).sub(goalTarget);
    const d = Math.max(goalDir.length(), 1e-9);
    goalDir.divideScalar(d);
    // A slow drift around the subject, so a paused scene still breathes like a held camera. It
    // runs on the scene's clock, which reduced motion stops at zero, and stops when the reader
    // takes the camera.
    if (time > 0) {
      const a = 0.03 * Math.sin((time * 2 * Math.PI) / 26);
      const c = Math.cos(a);
      const s = Math.sin(a);
      goalDir.set(goalDir.x * c - goalDir.z * s, goalDir.y, goalDir.x * s + goalDir.z * c);
      goalDir.y += 0.012 * Math.sin((time * 2 * Math.PI) / 17);
      goalDir.normalize();
    }
    const logD = Math.log(d);
    if (!dt) {
      rig.target.copy(goalTarget);
      rig.dir.copy(goalDir);
      rig.logD = logD;
      rig.vTarget.set(0, 0, 0);
      rig.vDir.set(0, 0, 0);
      rig.vLogD = 0;
    } else {
      for (const a of ["x", "y", "z"] as const) {
        [rig.target[a], rig.vTarget[a]] = damp(rig.target[a], goalTarget[a], rig.vTarget[a], dt);
        [rig.dir[a], rig.vDir[a]] = damp(rig.dir[a], goalDir[a], rig.vDir[a], dt);
      }
      [rig.logD, rig.vLogD] = damp(rig.logD, logD, rig.vLogD, dt);
      // Nearly opposite directions average to nothing: take the new one rather than flip through it.
      if (rig.dir.lengthSq() < 1e-6) rig.dir.copy(goalDir);
      rig.dir.normalize();
    }
    controls.target.copy(rig.target);
    const now = Math.exp(rig.logD);
    camera.position.copy(rig.dir).multiplyScalar(now).add(rig.target);
    // The controls hold the camera between these every frame, even when the reader is not
    // steering: they include where the camera is, so a long zoom glides rather than snapping.
    // A little room past the camera, so rounding never clamps it.
    controls.minDistance = Math.min(view.near, now * 0.999);
    controls.maxDistance = Math.max(view.far, now * 1.001);
  }

  function draw(now: number) {
    raf = 0;
    if (!world) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (playing) {
      const next = pacer.step(progress, dt);
      progress = next.progress;
      if (next.done) {
        playing = false;
        emit();
      }
    }
    if (!REDUCED) time += dt;
    adapt(dt);
    // Reduced motion jumps straight to the story's camera rather than gliding there.
    if (world.pose && !taken) apply(world.pose(progress), REDUCED ? 0 : dt);
    drawing = true;
    controls.update(dt);
    drawing = false;
    if (taken) syncRig();
    camera.near = Math.max(1e-4, camera.position.distanceTo(controls.target) * 0.002);
    camera.far = camera.near * 1e6;
    camera.updateProjectionMatrix();
    world.update(time, dt, progress);
    composer.render();
    canvas.dataset.progress = progress.toFixed(4);
    if (playing) emit();
    // Under reduced motion only playback keeps drawing; the reader's own drags ask for their frames
    // (OrbitControls updates on each input, and its change event requests one).
    const moving = !REDUCED || playing;
    if (visible && moving) raf = requestAnimationFrame(draw);
    canvas.dataset.idle = raf ? "0" : "1";
  }
  function request() {
    if (!raf && visible && world) {
      canvas.dataset.idle = "0";
      last = 0;
      raf = requestAnimationFrame(draw);
    }
  }

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    canvas.dataset.lost = "1";
  });

  const engine: Engine = {
    canvas,
    async show(o) {
      const mine = ++build;
      const load = KINDS[o.kind];
      if (!load) throw new Error(`no scene kind "${o.kind}"`);
      const make = (await load()).default;
      if (mine !== build) return world as KindWorld;
      world?.dispose();
      scene = new THREE.Scene();
      pass.scene = scene;
      const small = typeof window !== "undefined" && window.innerWidth < 700;
      world = make({
        three: THREE,
        scene,
        camera,
        renderer,
        params: o.params,
        colour: o.colour,
        data: o.data,
        detail: software ? 0.3 : small ? 0.5 : 1,
        redraw: () => request(),
      });
      canvas.dataset.kind = o.kind;
      duration = o.duration ?? 40;
      progress = o.progress ?? 0;
      playing = !!o.autoplay && !REDUCED;
      // A story that starts on its own lets the first caption be read before it moves.
      pacer.reset(playing);
      taken = false;
      time = 0;
      apply(world.pose ? world.pose(progress) : world.view, 0);
      emit();
      request();
      return world;
    },
    attach(h) {
      if (host) observer.unobserve(host);
      host = h;
      h.prepend(canvas);
      observer.observe(h);
      resize();
      request();
    },
    setInteractive(on) {
      controls.enabled = on;
      if (!on) taken = false;
      request();
    },
    pick(x, y) {
      if (!world?.pick || !width || !height) return undefined;
      pointer.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      return world.pick(raycaster);
    },
    setVisible(on) {
      visible = on;
      if (on) request();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    setProgress(p) {
      progress = Math.min(1, Math.max(0, p));
      pacer.reset();
      taken = false;
      emit();
      request();
    },
    play() {
      if (progress >= 1) progress = 0;
      pacer.reset();
      playing = true;
      taken = false;
      emit();
      request();
    },
    pause() {
      playing = false;
      emit();
      request();
    },
    playing: () => playing,
    beats: () => world?.beats ?? [],
    resetView() {
      // The story's own camera glides back, unless motion is reduced.
      taken = false;
      if (world && (REDUCED || !world.pose))
        apply(world.pose ? world.pose(progress) : world.view, 0);
      request();
    },
    snapshot() {
      if (!world) return "";
      composer.render();
      return canvas.toDataURL("image/webp", 0.82);
    },
    on(f) {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    dispose() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      world?.dispose();
      controls.dispose();
      composer.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
  return engine;
}

/** The page's one engine, made the first time a scene asks for it. */
let shared: Engine | undefined;
export function theEngine(): Engine {
  shared ??= createEngine();
  return shared;
}

/** The GPU's name, from a throwaway context, or "" where the browser hides it. */
function gpuName(): string {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return "";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
}
