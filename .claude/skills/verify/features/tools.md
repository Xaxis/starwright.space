# Tools

Check the writing, look at scenes, render the share card and icons, and deploy.

<!-- covers: cli:style, cli:shot, cli:explore, cli:motion, cli:layout, cli:og, cli:icons, cli:deploy -->

## Sub-features

- style: `node tools/style.ts` fails on em or spaced en dashes in tracked files and on model numbers copied by hand into data prose.
- shot: `tools/shot.ts URL OUT.png [--size WxH] [--progress a,b,c] [--full] [--motion]` screenshots a page, optionally at points of its scene's story.
- motion: `tools/motion.ts URL... [--steps 40] [--size 480x300] [--detail]` steps each page's first live story 0 to 1 under reduced motion and prints, per page, how much of the frame each step changes (median, max, and the largest step in the last tenth, `ending`), pops, still stretches, the darkest frame and where, the brightest frame and its near-white share, brightness flashes of three steps or fewer (`tools/lib/flashes.ts`, tested in `web/test/flashes.test.ts`), with `--detail` every step's change and every frame's mean, the story's total change, the draw time and page and console errors (see [scenes](scenes.md)).
- layout: `tools/layout.ts BASE PATH... [--widths 360,1280]` opens each page at a phone and a desktop width and prints, per page, anything that runs past the page edge outside a scrolling box, the h1 count, skipped heading levels, unnamed links, buttons and inputs, and images without alt. Exit 1 on any failure. Proof: every line `"pass":true` for `/ /ladder /ladder/k08 /capabilities /capabilities/<id> /inventions /inventions/<id> /domains/<id> /tower /builder /numbers /sources /about /start /explore /no-such-page`.
- explore: `tools/explore.ts URL...` opens each page's "Explore in 3D", checks the canvas is in the full-screen view and lit, closes it and checks the canvas is back on the page; exits 1 if any page fails.
- og: `tools/og.ts [url] [progress]` writes web/app/opengraph-image.png (1200 x 630) and its alt text from the hero.
- icons: `tools/icons.ts` renders web/app/icon.svg into apple-icon.png and favicon.ico.
- deploy: `tools/deploy.sh` deploys HEAD to Vercel project `starwright` and proves it live; `--check [SHA]` only proves.

## How to reach it

- From the repo root: `node tools/style.ts`; the others under `~/.claude/claude-core/bin/heavy node tools/<tool>.ts`; `tools/deploy.sh`.

## How to check it

Static: biome and types cover tools/ through `pnpm lint`.

Runtime:

```sh
node tools/style.ts; echo "exit $?"
heavy node tools/shot.ts http://localhost:4527/ $SCRATCH/home.png --size 800x500
heavy node tools/explore.ts http://localhost:4527/ http://localhost:4527/inventions/cold-spine; echo "exit $?"
heavy node tools/icons.ts && file web/app/favicon.ico web/app/apple-icon.png
heavy node tools/og.ts http://localhost:4527 && file web/app/opengraph-image.png
tools/deploy.sh --check
```

Proves it when: style prints `style ok (N files)`; shot prints a JSON line with the scene's dataset and writes a PNG that shows the page; explore prints `"pass":true` for each URL with `opened.inDialog` true and `closed.inDialog` false, and exits 0; icons gives a 3-icon ICO and a 180 x 180 PNG; og gives a 1200 x 630 PNG showing the headline over the swarm; `deploy.sh --check` ends `site ok: <sha> is live at https://...` with every sitemap page 200.

## Gotchas

- The scene lab (`/lab/[kind]`) is the only page rendered on request, so it is the only one that reads `data/` inside a Vercel function. `core/src/load.ts` finds the workspace root by walking up to `pnpm-workspace.yaml`, so `web/next.config.ts` traces that file with `data/` and `core/src/`; without it every lab URL answered 500 in production while every sitemap page passed. `tools/deploy.sh` now fetches `/lab/machine` and fails on anything but 200.
- The deploy also fails if a sitemap page shows an unfilled `{id}` outside scripts and styles. Proven against bd098a1's pages, where it lists the 11 that leaked (solar-scale-compute's caption, ten ledger notes).

- `tools/deploy.sh` without `--check` ships to production: run it only to deploy. It deploys HEAD, not the working tree.
- `VERCEL_TOKEN` comes from `.env` (git-ignored); never put it on a command line.
- The live site is starwright.space (www redirects to it); the deploy checks it and the project's vercel.app address. `STARWRIGHT_APEX=` (empty) deploys without the custom domain.
