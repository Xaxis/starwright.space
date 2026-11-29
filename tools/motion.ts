/**
 * Measures how a scene's story moves, without anyone looking at pictures. For each URL it steps the
 * first live scene's story from 0 to 1, draws one settled frame per step (reduced motion: the
 * camera snaps to the story's pose and nothing else moves), and compares each frame with the one
 * before. Chromium runs on SwiftShader (tools/lib/chromium.ts), so run it under
 * ~/.claude/claude-core/bin/heavy.
 *
 *   node tools/motion.ts URL... [--steps 40] [--size 480x300] [--detail]
 *
 * Each URL prints one JSON line:
 *   lit       the share of sampled pixels that are not black: min (and where), and mean
 *   bright    the brightest frame's mean brightness (0 to 1) and where, and the largest share of
 *             the frame that is near white: a frame washed out by glare or bloom
 *   flashes   brightness spikes or dips that last three steps or fewer: the frame's mean moves by
 *             more than 0.08 against both frames around it, then comes back
 *   step      how much of the frame changes from one step to the next (share of pixels whose
 *             brightness moves by more than 24 of 255): median and max, and where the max is, and
 *             the largest step in the story's last tenth (ending): a calm ending sits near or
 *             under the median
 *   pops      steps that change far more than the story's usual step (over 4 times the median
 *             and over 0.12 of the frame): something appearing at once, or the camera jumping
 *   still     the longest run of steps in which under 0.2 percent of the frame changes, as a share
 *             of the story: a stretch where the scrubbed story shows nothing happening
 *   change    how much of the frame differs between the story's first and last steps
 *   ms        the median time to draw one step
 *   with --detail, also every step's change (diffs) and every frame's mean brightness (means)
 * It exits 1 if a page has no live scene with a story, or throws.
 */
import { chromium } from "playwright-core";
import { CHROMIUM_ARGS } from "./lib/chromium.ts";
import { flashesIn } from "./lib/flashes.ts";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const steps = Math.max(4, Number(opt("steps") ?? 40));
const detail = args.includes("--detail");
if (detail) args.splice(args.indexOf("--detail"), 1);
const [w, h] = (opt("size") ?? "480x300").split("x").map(Number);
const urls = args;
if (urls.length === 0) {
  console.error("usage: node tools/motion.ts URL... [--steps 40] [--size 480x300] [--detail]");
  process.exit(2);
}

const GW = 96;
const GH = 60;

/** Runs in the page: the canvas's brightness on a small grid. */
function sample(size: [number, number]): number[] | null {
  const c = document.querySelector<HTMLCanvasElement>("canvas.scene-canvas");
  if (!c) return null;
  const g = document.createElement("canvas");
  [g.width, g.height] = size;
  const x = g.getContext("2d");
  if (!x) return null;
  x.drawImage(c, 0, 0, g.width, g.height);
  const d = x.getImageData(0, 0, g.width, g.height).data;
  const out: number[] = [];
  for (let i = 0; i < d.length; i += 4)
    out.push(0.2126 * (d[i] ?? 0) + 0.7152 * (d[i + 1] ?? 0) + 0.0722 * (d[i + 2] ?? 0));
  return out;
}

const changed = (a: number[], b: number[]) => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs((a[i] ?? 0) - (b[i] ?? 0)) > 24) n++;
  return n / a.length;
};
const litShare = (a: number[]) => a.filter((v) => v > 20).length / a.length;
const whiteShare = (a: number[]) => a.filter((v) => v > 235).length / a.length;
const meanOf = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
const median = (xs: number[]) => {
  const s = [...xs].sort((p, q) => p - q);
  return s.length ? (s[Math.floor(s.length / 2)] ?? 0) : 0;
};
const r3 = (x: number) => Number(x.toFixed(3));

const browser = await chromium.launch({ headless: true, args: CHROMIUM_ARGS });
let ok = true;
for (const url of urls) {
  const page = await browser.newPage({
    viewport: { width: w ?? 480, height: h ?? 300 },
    reducedMotion: "reduce",
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e).split("\n")[0] ?? ""));
  // A shader that fails to compile shows only in the console.
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().split("\n")[0] ?? "");
  });
  try {
    await page.goto(url, { waitUntil: "load", timeout: 300_000 });
    await page.locator(".scene-stage").first().scrollIntoViewIfNeeded({ timeout: 120_000 });
    const slider = page.locator(".scene[data-mode='live'] .story-track input").first();
    await slider.waitFor({ timeout: 300_000 });
    const kind = await page.evaluate(
      () => document.querySelector<HTMLCanvasElement>("canvas.scene-canvas")?.dataset.kind,
    );
    const frames: number[][] = [];
    const ms: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const p = i / steps;
      const t0 = Date.now();
      await slider.evaluate((el, x) => {
        const input = el as HTMLInputElement;
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        set?.call(input, String(x));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }, p);
      await page.waitForFunction(
        (x) => {
          const c = document.querySelector<HTMLCanvasElement>("canvas.scene-canvas");
          return !!c && c.dataset.idle === "1" && Math.abs(Number(c.dataset.progress) - x) < 0.002;
        },
        p,
        { timeout: 120_000 },
      );
      ms.push(Date.now() - t0);
      const f = await page.evaluate(sample, [GW, GH] as [number, number]);
      if (!f) throw new Error("no canvas to sample");
      frames.push(f);
    }
    const lits = frames.map(litShare);
    const means = frames.map((f) => meanOf(f) / 255);
    const whites = frames.map(whiteShare);
    const brightAt = means.indexOf(Math.max(...means));
    const diffs = frames.slice(1).map((f, i) => changed(frames[i] as number[], f));
    const med = median(diffs);
    const maxAt = diffs.indexOf(Math.max(...diffs));
    const ending = Math.max(...diffs.slice(-Math.max(1, Math.round(steps / 10))));
    const pops = diffs
      .map((d, i) => ({ at: r3((i + 1) / steps), step: r3(d) }))
      .filter((x) => x.step > 0.12 && x.step > 4 * Math.max(med, 0.005));
    let run = 0;
    let longest = 0;
    for (const d of diffs) {
      run = d < 0.002 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    console.log(
      JSON.stringify({
        url,
        kind,
        lit: {
          min: r3(Math.min(...lits)),
          minAt: r3(lits.indexOf(Math.min(...lits)) / steps),
          mean: r3(lits.reduce((a, b) => a + b, 0) / lits.length),
        },
        bright: {
          max: r3(means[brightAt] ?? 0),
          maxAt: r3(brightAt / steps),
          white: r3(Math.max(...whites)),
        },
        flashes: flashesIn(means, steps),
        step: {
          median: r3(med),
          max: r3(diffs[maxAt] ?? 0),
          maxAt: r3((maxAt + 1) / steps),
          ending: r3(ending),
        },
        pops,
        still: r3(longest / steps),
        change: r3(changed(frames[0] as number[], frames[frames.length - 1] as number[])),
        ms: median(ms),
        errors,
        ...(detail ? { diffs: diffs.map(r3), means: means.map(r3) } : {}),
      }),
    );
  } catch (e) {
    ok = false;
    console.log(JSON.stringify({ url, error: String(e).split("\n")[0], errors }));
  }
  await page.close();
}
await browser.close();
process.exit(ok ? 0 : 1);
