/**
 * Checks each page's layout and basic accessibility without anyone looking at it: at a phone width
 * (360) and a desktop width (1280) it reports anything that runs off the side of the page, the
 * heading outline, and controls or images with no name. Chromium runs on SwiftShader
 * (tools/lib/chromium.ts), so run it under ~/.claude/claude-core/bin/heavy.
 *
 *   node tools/layout.ts BASE PATH... [--widths 360,1280]
 *
 * Each page and width prints one JSON line:
 *   over     the outermost elements that reach past the page's edge, outside any scrolling or
 *            clipping box (the page scrolls sideways on a phone)
 *   h1       how many level-one headings the page has (one is right)
 *   skips    headings that skip a level (an h2 followed by an h4)
 *   unnamed  links, buttons and inputs with no accessible name
 *   noalt    images with no alt attribute
 * It exits 1 if any page fails one of these, or does not load.
 */
import { chromium } from "playwright-core";
import { CHROMIUM_ARGS } from "./lib/chromium.ts";

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const widths = (opt("widths") ?? "360,1280").split(",").map(Number);
const [base, ...paths] = args;
if (!base || paths.length === 0) {
  console.error("usage: node tools/layout.ts BASE PATH... [--widths 360,1280]");
  process.exit(2);
}

/** Runs in the page. */
function inspect() {
  const W = document.documentElement.clientWidth;
  const out = (b: DOMRect) => b.right > W + 0.5 || b.left < -0.5;
  // An element inside a box that scrolls or clips does not widen the page. The page's own clipping
  // does not count: text cut off at the screen's edge is still lost.
  const contained = (el: Element) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o !== "visible") return true;
    }
    return false;
  };
  const over: string[] = [];
  for (const el of document.querySelectorAll("body *")) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 || b.height === 0 || !out(b)) continue;
    // The skip link waits off screen until it has focus.
    if (el.closest(".skip") || getComputedStyle(el).position === "fixed") continue;
    const parent = el.parentElement?.getBoundingClientRect();
    if (parent && out(parent)) continue;
    if (contained(el)) continue;
    const cls = [...el.classList].join(".");
    over.push(
      `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""} ${Math.round(b.left)} to ${Math.round(b.right)}`,
    );
  }
  const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) =>
    Number(h.tagName[1]),
  );
  const unnamed = [
    ...document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea"),
  ]
    .filter((e) => {
      if (e.closest("[aria-hidden='true']") || (e as HTMLInputElement).type === "hidden")
        return false;
      const labels = (e as HTMLInputElement).labels;
      return !(
        e.getAttribute("aria-label") ||
        e.getAttribute("aria-labelledby") ||
        e.getAttribute("title") ||
        e.textContent?.trim() ||
        (labels && labels.length > 0) ||
        e.querySelector("img[alt]:not([alt=''])")
      );
    })
    .map((e) => e.outerHTML.slice(0, 90));
  return {
    wide: document.documentElement.scrollWidth > W,
    over: over.slice(0, 8),
    h1: heads.filter((h) => h === 1).length,
    skips: heads.filter((h, i) => i > 0 && h > (heads[i - 1] ?? 1) + 1).length,
    unnamed: unnamed.slice(0, 6),
    noalt: document.querySelectorAll("img:not([alt])").length,
  };
}

const browser = await chromium.launch({ headless: true, args: CHROMIUM_ARGS });
let ok = true;
for (const width of widths) {
  for (const path of paths) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      reducedMotion: "reduce",
    });
    try {
      await page.goto(new URL(path, base).href, { waitUntil: "load", timeout: 300_000 });
      const r = await page.evaluate(inspect);
      const pass =
        !r.wide &&
        r.over.length === 0 &&
        r.h1 === 1 &&
        r.skips === 0 &&
        r.unnamed.length === 0 &&
        r.noalt === 0;
      if (!pass) ok = false;
      console.log(JSON.stringify({ path, width, pass, ...r }));
    } catch (e) {
      ok = false;
      console.log(JSON.stringify({ path, width, error: String(e).split("\n")[0] }));
    }
    await page.close();
  }
}
await browser.close();
process.exit(ok ? 0 : 1);
