/**
 * A mass driver: a straight track of coils on a world's surface, slugs racing up it in packets,
 * then flung off into space as a spreading stream. Shared by the Moon, Mercury and launch scenes.
 *
 * The track is laid coil by coil, each growing into place. While it is short, test slugs run up the
 * part that is laid and stop at its end; only a finished track throws them to space, since a slug
 * leaves at the speed the whole length of coils gives it.
 *
 * What it throws: rock (packets of slugs spreading into a stream), glass (flakes that flash as they
 * tumble, spreading wide) or iron (single iron-jacketed slugs in file, one every few seconds, each
 * leaving the end of the track as the next one starts up it).
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { type Bag, type Materials, makeTrack, type Shapes } from "./craft.ts";
import { type Flow, makeDots, makeFlow } from "./points.ts";
import { makeRibbons, type Ribbons } from "./ribbons.ts";

export interface Driver {
  group: THREE.Group;
  /** Share of the track's coils laid, 0 to 1. */
  laid(share: number): void;
  /** Whether slugs fly, 0 to 1. */
  firing(on: number): void;
  /** Share of the full cadence launching, 0 to 1 (1 unless set): packets join one by one. */
  rate(share: number): void;
  update(time: number, pixel: number): void;
  dispose(): void;
}

export interface DriverOptions {
  /** The track's ends, just above the surface. */
  a: THREE.Vector3;
  b: THREE.Vector3;
  /** Where the stream goes once it leaves the track, and how it bows. */
  to: THREE.Vector3;
  bend: THREE.Vector3;
  coils: number;
  coilSize: number;
  /** Slug size on the track, and the stream's width at its far end. */
  slug: number;
  width: number;
  /** Launches: 0 to 1, more packets in flight and faster. */
  cadence: number;
  colour: string;
  accent: string;
  seed: number;
  /** Points in the stream, before detail. */
  count?: number;
  /** What it throws (rock unless set). */
  payload?: Payload;
}

export type Payload = "rock" | "glass" | "iron";

const ramp01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function makeDriver(
  ctx: KindContext,
  s: Shapes,
  m: Materials,
  bag: Bag,
  o: DriverOptions,
): Driver {
  const T = ctx.three;
  const group = new T.Group();
  const coils = makeTrack(ctx, s, m, bag, o.coils, o.a.distanceTo(o.b), o.coilSize);
  const coilAt = new T.Matrix4();
  const coilQ = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2);
  const coilP = new T.Vector3();
  const coilS = new T.Vector3();
  const length = o.a.distanceTo(o.b);
  /** Coil i at share k of its size, risen from the bed. */
  const sizeCoil = (i: number, k: number) => {
    const g = Math.max(1e-4, k);
    coilP.set((i / (o.coils - 1)) * length, o.coilSize * 0.6 * g, 0);
    coils.setMatrixAt(i, coilAt.compose(coilP, coilQ, coilS.setScalar(o.coilSize * g)));
    coils.instanceMatrix.needsUpdate = true;
  };
  let front = -1;
  let on = 0;
  let laid = 1;
  const holder = new T.Group();
  holder.position.copy(o.a);
  holder.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), o.b.clone().sub(o.a).normalize());
  holder.add(coils);
  group.add(holder);
  const rail: Ribbons = makeRibbons(ctx, [{ points: [o.a, o.b] }], {
    colour: o.accent,
    width: 1.1,
    pulses: 4,
    speed: 1.5,
    base: 0.8,
  });
  group.add(rail.mesh);
  const payload = o.payload ?? "rock";
  const glass = payload === "glass";
  const packets = Math.round(3 + o.cadence * 9);
  const run: Flow = makeFlow(ctx, {
    count: 40 * packets,
    colour: "#fff2d0",
    colourB: "#ffffff",
    size: o.slug,
    minPx: 1.8,
    maxPx: 6,
    rate: 0.25 + o.cadence * 0.35,
    width: 0,
    seed: o.seed,
    accel: 2.4,
    packets,
    gain: 1.7,
  });
  run.from.copy(o.a);
  run.to.copy(o.b);
  // Glass leaves as a haze of fine flakes, wider and many more of them, each flashing as it turns.
  const fling: Flow = makeFlow(ctx, {
    count: (o.count ?? 900) * (glass ? 1.8 : 1),
    colour: glass ? "#dff4ff" : o.colour,
    colourB: glass ? "#ffffff" : o.accent,
    size: o.slug * (glass ? 1.4 : 2.5),
    minPx: glass ? 1.1 : 1.3,
    maxPx: 5,
    rate: 0.035 + o.cadence * 0.03,
    width: o.width * (glass ? 1.7 : 1),
    fan: 1,
    seed: o.seed + 1,
    packets: glass ? 0 : Math.round(12 + o.cadence * 40),
    gain: glass ? 1.1 : 1.4,
    glint: glass ? 5 : 0,
  });
  fling.from.copy(o.b);
  fling.to.copy(o.to);
  fling.bend.copy(o.bend);
  group.add(run.points, fling.points);

  // Iron: one slug at a time up the track, a short iron-jacketed cylinder, and the ones already
  // thrown strung out along the stream behind it, each where the last left off. Positions are
  // set here rather than in the shader, so a slug leaves the track's end just as its bead appears.
  const iron = payload === "iron" ? makeIron() : undefined;
  if (iron) run.points.visible = fling.points.visible = false;
  function makeIron() {
    /** Seconds between slugs: three at full cadence, six at none. */
    const gap = 6 - 3 * o.cadence;
    /** Slugs in flight along the drawn stream. */
    const strung = 16;
    const slugMesh = new T.Mesh(s.cyl, m.dark);
    slugMesh.scale.set(o.coilSize * 0.45, o.coilSize * 1.3, o.coilSize * 0.45);
    slugMesh.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      o.b.clone().sub(o.a).normalize(),
    );
    group.add(slugMesh);
    const beads = makeDots(ctx, {
      positions: new Float32Array((strung + 1) * 3),
      born: new Float32Array(strung + 1),
      colour: "#e6edf5",
      colourB: o.accent,
      size: o.slug * 1.6,
      minPx: 2,
      maxPx: 7,
      gain: 1.8,
      twinkle: 0,
    });
    group.add(beads.points);
    const at = new T.Vector3();
    // Through the middle of the coils, which stand a little above the track's line.
    const lift = new T.Vector3(0, o.coilSize * 0.6, 0).applyQuaternion(holder.quaternion);
    const mid = o.a.clone();
    const u1 = new T.Vector3();
    const u2 = new T.Vector3();
    return {
      update(time: number, pixel: number) {
        const u = time / gap + 0.37;
        const k = u - Math.floor(u);
        // On the track: the slug speeds up as the coils push it, and on a short test track it
        // runs only the length laid.
        const st = k ** 2.4;
        const onTrack = on * (1 - ramp01((st - laid) / 0.03));
        at.copy(o.a).lerp(o.b, Math.min(st, laid)).add(lift);
        slugMesh.position.copy(at);
        slugMesh.visible = onTrack > 0.01;
        slugMesh.scale.setScalar(o.coilSize).multiply(u1.set(0.45, 1.3 * onTrack + 1e-3, 0.45));
        beads.move(0, at.x, at.y, at.z);
        beads.setOn(0, onTrack);
        // Thrown: each earlier slug a step further along the curve, the stream's points only once
        // the whole track is laid.
        const flying = on * ramp01((laid - 0.9) / 0.1);
        mid.copy(o.b).add(o.to).multiplyScalar(0.5).add(o.bend);
        for (let j = 0; j < strung; j++) {
          const f = (k + j) / strung;
          u1.copy(o.b).lerp(mid, f);
          u2.copy(mid).lerp(o.to, f);
          u1.lerp(u2, f);
          beads.move(j + 1, u1.x, u1.y, u1.z);
          beads.setOn(j + 1, flying * ramp01(f / 0.02) * (1 - ramp01((f - 0.85) / 0.15)));
        }
        beads.update(time, pixel);
      },
      dispose() {
        beads.dispose();
      },
    };
  }

  return {
    group,
    laid(share) {
      laid = Math.min(1, Math.max(0, share));
      const f = o.coils * laid;
      const whole = Math.min(o.coils, Math.floor(f));
      // The coil being laid grows into place; the last one that was is set whole again (beyond
      // the count, it is hidden anyway).
      if (front >= 0 && front !== whole) sizeCoil(front, 1);
      front = whole < o.coils ? whole : -1;
      if (front >= 0) sizeCoil(front, f - whole);
      coils.count = Math.min(o.coils, whole + 1);
      rail.reveal.value = laid * 1.02;
      run.len.value = laid * 1.02;
      fling.on.value = on * ramp01((laid - 0.9) / 0.1);
    },
    firing(k) {
      on = k;
      run.on.value = k;
      fling.on.value = k * ramp01((laid - 0.9) / 0.1);
    },
    rate(share) {
      run.share.value = share;
      fling.share.value = share;
    },
    update(time, pixel) {
      rail.update(time);
      if (iron) iron.update(time, pixel);
      else {
        run.update(time, pixel);
        fling.update(time, pixel);
      }
    },
    dispose() {
      rail.dispose();
      run.dispose();
      fling.dispose();
      iron?.dispose();
    },
  };
}
