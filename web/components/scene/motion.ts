/**
 * How the story moves, kept apart from three.js so it can be tested: the spring the camera follows
 * its pose on, and the pacer that plays a story from beat to beat.
 */

/** Roughly the seconds the story's camera takes to close most of the way to a new pose. */
export const SETTLE = 0.45;

/**
 * One step of a critically damped spring toward a goal: position and velocity after dt seconds.
 * It eases in and out and never overshoots, and it is stable at any frame time (after Unity's
 * SmoothDamp, from Game Programming Gems 4).
 */
export function damp(
  x: number,
  goal: number,
  v: number,
  dt: number,
  settle = SETTLE,
): [number, number] {
  const w = 2 / settle;
  const k = w * dt;
  const e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
  const off = x - goal;
  const tmp = (v + w * off) * dt;
  return [goal + (off + tmp) * e, (v - w * tmp) * e];
}

/** 0 to 1 over 0 to 1 at constant speed, easing in over the first share r and out over the last. */
export function glide(u: number, r: number): number {
  if (r <= 0) return u;
  const v = 1 / (1 - r);
  if (u < r) return (0.5 * v * u * u) / r;
  if (u > 1 - r) {
    const w = 1 - u;
    return 1 - (0.5 * v * w * w) / r;
  }
  return 0.5 * v * r + v * (u - r);
}

/** Seconds a playing story rests on each beat. */
export const REST = 2.4;

export interface Pacer {
  /** Forget the leg in flight (the reader moved the story, or play began again). */
  reset(restFirst?: boolean): void;
  /** Advances a playing story by dt seconds from progress; returns the new progress and whether it
   * has reached the end. */
  step(progress: number, dt: number): { progress: number; done: boolean };
}

/**
 * Plays a story from beat to beat: it glides to the next beat, easing out of one and into the
 * next, then rests there long enough to read it. The rests come out of the travel, so a story
 * still takes about its duration (travel never drops below 0.6 of it).
 */
export function createPacer(stops: () => number[], duration: () => number): Pacer {
  let leg: { from: number; to: number; t: number; time: number } | undefined;
  let rest = 0;
  const ends = () => {
    const at = stops().filter((a) => a > 1e-4 && a < 1 - 1e-4);
    return [...new Set(at)].sort((a, b) => a - b).concat(1);
  };
  const travel = (span: number, n: number) => {
    const moving = Math.max(duration() * 0.6, duration() - REST * n);
    return Math.max(0.8, moving * span);
  };
  return {
    reset(restFirst = false) {
      leg = undefined;
      rest = restFirst ? REST : 0;
    },
    step(progress, dt) {
      if (rest > 0) {
        rest -= dt;
        return { progress, done: false };
      }
      if (!leg) {
        const e = ends();
        const to = e.find((a) => a > progress + 1e-4) ?? 1;
        leg = { from: progress, to, t: 0, time: travel(to - progress, e.length - 1) };
      }
      leg.t += dt;
      const u = Math.min(1, leg.t / leg.time);
      let p = leg.from + (leg.to - leg.from) * glide(u, Math.min(0.5, 1.1 / leg.time));
      if (u < 1) return { progress: p, done: false };
      p = leg.to;
      leg = undefined;
      if (p >= 1) return { progress: 1, done: true };
      rest = REST;
      return { progress: p, done: false };
    },
  };
}
