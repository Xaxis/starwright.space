/**
 * One machine, from the bench to civilization scale. The story opens close on the machine in an
 * exploded view, its outline drawn in light where each part belongs; the parts fly home one after
 * another, and the machine starts to work. From the middle of the story it multiplies: a copy,
 * then a few, then a fleet in powers of ten, while the camera pulls back until the copies reach
 * the horizon. Every shape is its own model, built in lib/machine/ from three's primitives.
 *
 * Params: shape (which machine), spin (how fast its main motion runs, 0 to 1) and act (what the
 * machine does in a record's story beyond its base shape; each shape's builder dispatches it).
 */
import type * as THREE from "three";
import { makeFleet } from "../lib/machine/fleet.ts";
import {
  type Assembler,
  assembler,
  type Kit,
  type Model,
  makeKit,
  mix,
  ramp,
} from "../lib/machine/kit.ts";
import { SHAPES, type Shape } from "../lib/machine/shapes.ts";
import { makeStage } from "../lib/machine/stage.ts";
import type { Beat, Kind, View } from "../types.ts";

/**
 * When the machine is whole, when it runs at full work, when the copies begin, when their growth
 * starts to ease, and when the last of them has landed, so the closing frame rests on the fleet.
 */
const BUILT = 0.24;
const RUNNING: [number, number] = [0.12, 0.42];
const MULTIPLY = 0.46;
const SETTLE = 0.8;
const WHOLE = 0.97;

const machine: Kind = (ctx) => {
  const T = ctx.three;
  const kit = makeKit(ctx);
  const shape =
    (String(ctx.params.shape ?? "turbine") as Shape) in SHAPES
      ? (ctx.params.shape as Shape)
      : "turbine";
  const model = SHAPES[shape](kit);
  ctx.scene.add(model.root);

  const [az0, el0] = model.look ?? [0.85, 0.3];
  const s = model.size;
  const centre = new T.Vector3(...model.centre);
  const azF = az0 + 1.05;
  const elF =
    model.lookFar ??
    (model.setting === "space" ? 0.38 : model.layout.kind === "volume" ? 0.16 : 0.2);
  // Copies stretch away from the final camera, so the far shot looks across them.
  const fwd = new T.Vector2(-Math.cos(azF), -Math.sin(azF));
  const fleet = makeFleet(kit, model.root, model.layout, fwd);
  ctx.scene.add(fleet.group);
  const stage = makeStage(kit, model.setting, s, az0, model.ownSun);
  const assemble = assembler(kit);
  const ghost = makeGhost(kit, model, assemble);

  /**
   * Copies showing at progress p: none, then one, a few, tens, hundreds, in powers of the most.
   * Each step multiplies the count by the same factor until SETTLE; after it the factor eases to
   * one, so the last rings, which fill most of the wide frame, arrive slowly and then stop.
   */
  const u0 = (SETTLE - MULTIPLY) / (WHOLE - MULTIPLY);
  const rate = 2 / (1 + u0);
  const copies = (p: number) => {
    if (p <= MULTIPLY) return 0;
    const u = Math.min(1, (p - MULTIPLY) / (WHOLE - MULTIPLY));
    const v = u - u0;
    const e = v <= 0 ? rate * u : rate * (u - (v * v) / (2 * (1 - u0)));
    return Math.max(0, (fleet.whole + 1) ** e - 1);
  };
  const far = (p: number) => {
    const reach = fleet.reach(copies(p));
    return model.layout.kind === "line" ? reach * 0.9 + s * 3 : reach * 0.95 + s * 2.2;
  };

  // The camera's path: keys every quarter of the story, joined smoothly. The first stands back far
  // enough to hold every part while they are still flown out.
  const open = fitExploded(kit, model, centre, az0 - 0.3, el0 + 0.1);
  const start = model.reach?.(0) ?? model.start ?? s;
  const early = model.reach?.(0.25) ?? mix(start, s, 0.6);
  const keys = [
    {
      d: Math.max(3.3 * start, open),
      az: az0 - 0.3,
      el: el0 + 0.1,
      ahead: 0,
      drop: 0,
    },
    { d: 2.7 * early, az: az0 + 0.1, el: el0, ahead: 0, drop: 0 },
    { d: 3.0 * s, az: az0 + 0.45, el: el0 + 0.04, ahead: 0, drop: 0 },
    {
      d: Math.max(3.4 * s, far(0.75)),
      az: az0 + 0.8,
      el: mix(el0, elF, 0.7),
      ahead: 0.2,
      drop: 0.5,
    },
    { d: Math.max(4 * s, far(1)), az: azF, el: elF, ahead: 0.38, drop: 0.8 },
  ];
  const cr = (a: number, b: number, c: number, d: number, u: number) =>
    0.5 *
    (2 * b +
      (c - a) * u +
      (2 * a - 5 * b + 4 * c - d) * u * u +
      (3 * b - a - 3 * c + d) * u * u * u);
  // Past either end the keys are mirrored, so the path sets off from the first key and arrives at
  // the last with no speed: the opening and closing frames are held, not passed through.
  const last = keys.length - 1;
  const at = (p: number, f: (k: (typeof keys)[number]) => number) => {
    const x = Math.min(0.99999, Math.max(0, p)) * last;
    const i = Math.floor(x);
    const u = x - i;
    const k = (j: number) => {
      const m = j < 0 ? -j : j > last ? 2 * last - j : j;
      return f(keys[m] as (typeof keys)[number]);
    };
    return cr(k(i - 1), k(i), k(i + 1), k(i + 2), u);
  };
  const target = new T.Vector3();
  const pos = new T.Vector3();
  const pose = (p: number): View => {
    // A machine that grows through the story (a sail unfurling) never outgrows the frame.
    const d = Math.max(Math.exp(at(p, (k) => Math.log(k.d))), 2.6 * (model.reach?.(p) ?? 0));
    const az = at(p, (k) => k.az);
    const el = at(p, (k) => k.el);
    const ahead = at(p, (k) => k.ahead);
    const drop =
      model.setting === "space"
        ? 0
        : Math.min(
            1,
            Math.max(
              0,
              at(p, (k) => k.drop),
            ),
          );
    target.copy(centre);
    target.y *= 1 - drop * 0.6;
    if (model.layout.kind !== "line") target.x += fwd.x * d * ahead;
    if (model.layout.kind !== "line") target.z += fwd.y * d * ahead;
    pos
      .set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
      .multiplyScalar(d)
      .add(target);
    if (model.setting !== "space") pos.y = Math.max(pos.y, s * 0.15);
    return {
      position: [pos.x, pos.y, pos.z],
      target: [target.x, target.y, target.z],
      near: s * 0.8,
      far: Math.max(d * 3, s * 12),
    };
  };

  const beats = ((ctx.data as { beats?: Omit<Beat, "at">[] } | undefined)?.beats ?? []).map(
    (b, i, all) => ({
      ...b,
      at: all.length > 1 ? i / (all.length - 1) : 0,
    }),
  );

  const look = new T.Vector3();
  return {
    view: pose(0),
    beats,
    pose,
    update(time, dt, p) {
      const a = ramp(p, 0.01, BUILT);
      assemble.set(a, time);
      const run = ramp(p, RUNNING[0], RUNNING[1]);
      kit.fade = 1 - 0.6 * ramp(p, MULTIPLY + 0.05, WHOLE);
      // Its lamps and light strips glow low while it is in pieces and come up as it starts work.
      const power = kit.fade * (0.3 + 0.7 * run);
      kit.m.accent.emissiveIntensity = 3 * power;
      kit.m.strip.emissiveIntensity = 1.3 * power;
      kit.m.lamp.emissiveIntensity = 4 * power;
      model.update(time, dt, run, p);
      model.root.updateMatrixWorld(true);
      ghost.set(a, time);
      fleet.show(copies(p));
      fleet.update();
      ctx.camera.getWorldPosition(look);
      stage.update(
        ctx.camera,
        look.distanceTo(centre),
        ramp(p, MULTIPLY + 0.1, WHOLE),
        model.daylight?.(p) ?? 1,
      );
    },
    dispose() {
      model.dispose?.();
      model.root.traverse(
        (o) => (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose(),
      );
      fleet.dispose();
      ghost.dispose();
      stage.dispose();
      kit.dispose();
    },
  };
};

/**
 * How far a camera looking at the centre from azimuth az and elevation el must stand for every
 * part, flown out as the story opens, to sit inside the frame with a margin (for the camera's slow
 * drift, and for panels a little narrower than 16:10). Measured once, from the parts' geometry.
 */
function fitExploded(kit: Kit, model: Model, centre: THREE.Vector3, az: number, el: number) {
  const { T } = kit;
  model.root.updateMatrixWorld(true);
  const dir = new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), dir).normalize();
  const up = new T.Vector3().crossVectors(dir, right);
  // Half the 40 degree field of view, less a margin; the width allows an aspect of 1.45.
  const ty = Math.tan((20 * Math.PI) / 180) * 0.85;
  const tx = ty * 1.45;
  const q = new T.Vector3();
  const off = new T.Vector3();
  const box = new T.Box3();
  const inst = new T.Matrix4();
  const world = new T.Matrix4();
  const turn = new T.Matrix3();
  let need = 0;
  const fit = (mesh: THREE.Mesh, at?: THREE.Matrix4) => {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box
      .copy(g.boundingBox as THREE.Box3)
      .applyMatrix4(at ? world.multiplyMatrices(mesh.matrixWorld, at) : mesh.matrixWorld);
    for (let i = 0; i < 8; i++) {
      q.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      )
        .add(off)
        .sub(centre);
      const z = q.dot(dir);
      need = Math.max(need, z + Math.abs(q.dot(up)) / ty, z + Math.abs(q.dot(right)) / tx);
    }
  };
  // A part flown out carries any parts inside it, so offsets add up the chain of parts.
  const flown = new Map<THREE.Object3D, THREE.Vector3>();
  for (const part of kit.parts) {
    const frame = turn.setFromMatrix4((part.obj.parent ?? model.root).matrixWorld);
    flown.set(part.obj, part.from.clone().applyMatrix3(frame));
  }
  const lift = (o: THREE.Object3D) => {
    let any = false;
    off.set(0, 0, 0);
    for (let a: THREE.Object3D | null = o; a; a = a.parent) {
      const v = flown.get(a);
      if (v) {
        off.add(v);
        any = true;
      }
    }
    return any;
  };
  model.root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh || o.userData.solo || !lift(o)) return;
    if (!mesh.isInstancedMesh) return fit(mesh);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, inst);
      fit(mesh, inst);
    }
  });
  for (const slot of kit.slots) {
    lift(slot.mesh);
    off.add(q.copy(slot.from).applyMatrix3(turn.setFromMatrix4(slot.mesh.matrixWorld)));
    fit(slot.mesh, inst.compose(slot.pos, slot.quat, slot.scale));
  }
  return need;
}

/**
 * The machine's outline in light, drawn where each part belongs. Each part's outline breathes
 * while it waits, brightens as the part closes in, and dissolves into it as it lands, so the
 * reader sees the machine fill in one part at a time. An outline hangs from its part's parent at
 * the part's home, and follows whatever moves inside the part (a print head dropping to the bed),
 * so it always shows where the part will be. Call set after the machine's matrices are current.
 */
function makeGhost(kit: Kit, model: Model, assemble: Assembler) {
  const { T } = kit;
  model.root.updateMatrixWorld(true);
  const colour = kit.accent.clone().multiplyScalar(1.6);
  type Line = { line: THREE.LineSegments; mesh: THREE.Mesh };
  type Ghost = {
    part: (typeof kit.parts)[number];
    home: THREE.Matrix4;
    mat: THREE.LineBasicMaterial;
    lines: Line[];
    k: number;
  };
  const ghosts = new Map<THREE.Object3D, Ghost>();
  const owner = new Map(kit.parts.map((x) => [x.obj, x]));
  const found: [THREE.Mesh, (typeof kit.parts)[number]][] = [];
  model.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (
      !m.isMesh ||
      (m as THREE.InstancedMesh).isInstancedMesh ||
      o.userData.solo ||
      o.userData.noGhost
    )
      return;
    let part: (typeof kit.parts)[number] | undefined;
    for (let a: THREE.Object3D | null = o; a && !part; a = a.parent) part = owner.get(a);
    if (part) found.push([m, part]);
  });
  for (const [mesh, part] of found) {
    let g = ghosts.get(part.obj);
    if (!g) {
      g = {
        part,
        home: part.obj.matrix.clone(),
        mat: kit.keep(
          new T.LineBasicMaterial({
            color: colour,
            transparent: true,
            opacity: 0,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
        lines: [],
        k: ghosts.size,
      };
      ghosts.set(part.obj, g);
    }
    const line = new T.LineSegments(kit.keep(new T.EdgesGeometry(mesh.geometry, 32)), g.mat);
    line.matrixAutoUpdate = false;
    kit.solo(line);
    (part.obj.parent ?? model.root).add(line);
    g.lines.push({ line, mesh });
  }
  const all = [...ghosts.values()];
  const within = new T.Matrix4();
  return {
    set(a: number, time: number) {
      for (const g of all) {
        // x runs from 0 when the part sets off to 1 as it lands.
        const x = assemble.journey(g.part.order, a);
        const wait = 0.26 * (1 - ramp(x, 0.45, 1)) * (0.8 + 0.2 * Math.sin(time * 1.7 + g.k * 1.9));
        const near = Math.sin(Math.PI * Math.min(1, Math.max(0, (x - 0.55) / 0.45))) ** 2;
        g.mat.opacity = wait + 0.42 * near;
        g.mat.visible = g.mat.opacity > 0.002;
        if (!g.mat.visible) continue;
        // Home in the parent's frame, times where the mesh now sits within its part.
        within.copy(g.part.obj.matrixWorld).invert().premultiply(g.home);
        for (const l of g.lines) l.line.matrix.multiplyMatrices(within, l.mesh.matrixWorld);
      }
    },
    dispose() {},
  };
}

export default machine;
