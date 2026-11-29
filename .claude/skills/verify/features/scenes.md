# Scenes

Explore every rung, capability and invention in 3D: one shared WebGL2 canvas, a kind per scene, each telling a story along a 0 to 1 progress.

<!-- covers: scene:*, page:/lab, page:/lab/[kind] -->

## Sub-features

- engine: `web/components/scene/engine.ts`, one renderer (log depth, ACES, bloom), adapts resolution to frame time, keeps the drawing buffer on software renderers, picks parts under the pointer (`pick`). The camera follows each kind's `pose(progress)` on a critically damped spring in target, direction and log distance, plus a slow held-camera drift (about 1.7 degrees over 26 s) on the scene's clock; reduced motion snaps to the pose with no drift. The controls' distance limits include the camera's current distance, so a long zoom glides rather than snapping.
- motion: `web/components/scene/motion.ts`, pure and tested (`web/test/motion.test.ts`): the spring (`damp`), the eased leg (`glide`) and the pacer, which plays a story beat to beat, resting `REST` (2.4 s) on each, the rests taken out of the travel so a story keeps about its duration.
- Scene3D: claims the canvas when in view, otherwise shows a still (the still stays under the canvas, which is hidden until its scene is live and then fades in over it, so the scene it left never flashes in the new place); Explore in 3D opens a full-screen dialog with orbit controls; the story bar plays, pauses and scrubs by beats (arrow keys step); each beat's caption and meter settle in with `story-in` (none under reduced motion).
- kinds: ladder (the hero climb), globe, orbit, moon, swarm, mercury, launch, habitat, reactor, lattice, cell, machine (16 shapes), field, network, replicator, compute, tower (picking opens capability pages; `focus` dims all but one area).
- lab: `/lab/<kind>?params=<json>&story=invention|capability&colour=<hex>` shows any kind with its params checked against `core/src/scenes.ts`.
- params that draw one record's subject: orbit `debris` (clean-orbits, orbital-traffic, orbital-risk-permits), moon `night` (lunar-power), launch `beam` (noon-beam-launcher), habitat `loops` (closed-water-recycling, regolith-microbe-loop) and `slag` (spun-shell), globe `reefs` (ocean-health), `desal` (abundant-water), `ships` (clean-shipping) and `heat` (heat-census, planetary-coordination, heat-pricing, heat-budget), field `sky: grey` (sunless-winter-food), `replaces: pasture` (precision-fermentation), `pour` (complete-protein-brewery) and `beside: turbine` (winter-larder), launch `target` (impactor-train) and `land` (cheap-launch), swarm `coldK` (solar-scale-compute, thermal-cascade-swarm), `collector: leaf` (cascade-collector), `lane` (earth-daylight) and `shells` (swarm-station-keeping). lattice `structure: glass` (glasswing, bootstrap-glass), reactor `world: moon` with `vessel: crucible` (sun-still) or `kiln` (night-kiln). network `motif` (what travels and how nodes light: data, money, freight, care, alert, upgrade, unlock, ticks, results, sensing, clocks (flat only), beam, relay, delay, mentor, pipeline, replicate, tasks, rail, dividend, recycle, ages) and `layout` (web, hub, rings, tree, grid on flat; orbits on system or globe (earth-monitoring); swarm on system), globe `act` (offload, shares, traffic, storm, corridors, spine, capital, fields), globe `veil` (sunlight-reflection) and `sites` (archive: knowledge-archives; dawn: noon-chain). swarm `motif` (cone, cones, dividend, return, petals, limit, ring), mercury `motif` (crawlers, lake, freight, glare, terminator), ladder `thread` (long-horizon-finance). field `sky: night`, `beside: panel`, `rock` (shaded-sink, carbon-drawdown) and `crews` (gigawatt-guild, workforce-transition), replicator `world: desert` and `motif` (key, term, coupon, container, bench: lab on Earth fading to the Moon over the pilot beat), compute `checkpoint` (ai-safety). orbit `motif` (assembly, film, shop, factory, dock, fill, shuttle, trade, traffic, capture, permits, crosslinks) and `moon` (the Moon at true distance with a depot and lanes), moon `motif` (ice, harvester, masts, vault, claims, oxygen, refinery, settlement) and `farside` (with telescopes, a far-side base for the dish), launch `payload` (rock, glass, iron), habitat `loops` on a dome or cylinder, habitat `motif` (dock, councils, greenhouse on a torus; shield on a cylinder; regolith on a dome). Batch 2: compute `act` (fans, fibre, chain, glass, hot, satellites), field `replaces: furnace`, `beside: pans`, `retrofit`, `lights` (batch, trays, piped) and `pace: doublings`. machine `act` gives a shape the story of one record (44 records; only industrial-printing, thin-film-collectors and low-energy-desalination draw a shape's default); `grep -rn "act: " data` lists which.

## How to reach it

- Any page with a scene: home (ladder), `/ladder/<id>`, `/capabilities/<id>`, `/inventions/<id>`, `/tower`, `/domains/<id>` (tower focused), `/builder` (ladder driven by the year).
- `/lab` redirects to `/lab/ladder`; the lab header links every kind.

## How to check it

Static: `pnpm test` (web/test/scenes.test.ts: every kind data may ask for loads and default-exports a kind; lab defaults pass `sceneProblems`). `pnpm lint` checks every record's scene params.

No browser: `tools/glslang.sh` once, then `cd web && node --test test/glsl.test.ts` (about 90 s) compiles every record's shaders. `cd web && node --test test/stories.test.ts` (about 2 minutes, one core) builds every stage, capability and invention scene in Node with stubbed canvas, images and PMREM, at detail 0.3 and 1. It walks each story and fails on a throw, a pose that is not a number (or near <= 0, far < near), a transform, instance matrix or uniform that is NaN, and anything visible that differs between opening the page at a point and scrubbing there with the clock held at 0, as reduced motion holds it. Hidden parts (material off, opacity 0, or shrunk below 2e-3) don't count. It cannot see shaders, light or framing; that is still the motion probe's job. Proven by injecting each fault into a copy: a NaN pose in orbit, a NaN uniform in network and a dt-driven turn in machine each failed it.

Runtime, one run per kind (the box is shared: batch points, small sizes):

```sh
S=$SCRATCH/shots; mkdir -p $S
heavy node tools/shot.ts http://localhost:4527/ $S/hero.png --size 800x500 --progress 0,0.43,0.86,1
heavy node tools/shot.ts 'http://localhost:4527/lab/reactor?params=%7B%22type%22%3A%22stellarator%22%7D' $S/reactor.png --size 900x600 --progress 0,0.5,1
heavy node tools/shot.ts http://localhost:4527/tower $S/tower.png --size 1100x750 --progress 0.3,1
```

Full screen: `heavy node tools/explore.ts http://localhost:4527/ http://localhost:4527/inventions/cold-spine` (see [tools](tools.md)). The view once opened black: the scene's in-view watcher re-ran on `open`, released the canvas and claimed it back into the page behind the dialog.

Motion, without pictures: `tools/motion.ts` steps a page's story 0 to 1 under reduced motion and compares each frame with the last.

```sh
heavy node tools/motion.ts http://localhost:4527/ http://localhost:4527/capabilities/clean-orbits http://localhost:4527/inventions/noon-beam-launcher --steps 40
```

Proves it when: every line has `"pops":[]`, `still` under about 0.15, `lit.min` above 0 (the hero's darkest frames are a small Earth in black space at true scale, near 0.02), `change` above 0.05 and `"errors":[]` (console errors included, so a shader that fails to compile shows). Playing (`.story-play`) never moves progress backward and rests on each beat; under a loaded SwiftShader frames can take seconds, and each frame advances at most 0.1 s of story.

Pictures: each printed line has `"kind":"<kind>"`, `"idle":"1"`, the requested `progress` and `"errors":[]`, and each PNG shows the scene's subject at that point of the story: today's Earth at night, then the Earth and Moon, then the swarm, then the closed swarm around the Sun for the hero; a lit tower with labelled floors and coloured spokes.

## Gotchas

- A glow that lights a whole flat face at once flashes the frame: bloom spreads it. The print layer in `lib/systems/grow.ts` lights only upright faces for that reason; a 64 by 36 m slab inside the 1.1 m layer lit whole and made the fab fields flash at p 0.15.
- Screenshots run on SwiftShader with reduced motion: one settled frame per change, at detail 0.3 and a capped pixel ratio. Real GPUs draw about three times the points; judge composition, not density.
- `--motion` keeps rendering; under heavy load the screenshot itself can time out.
- Points smaller than a pixel fade with their size (`lib/particles.ts`); a scene that looks empty from far away may need its camera closer, not brighter points.
- The sky follows the camera and stays inside its far plane on its own (`makeSky`).
- The dev server reads data once at startup (`web/lib/data.ts` caches it): restart it after changing data, or a probe sees the old params.
- `pose` must be a smooth function of progress (the engine adds the easing); `lib/space/kit.ts` `shotPath` is a monotone C1 curve through its shots and `lib/systems/kit.ts` `crowd` blends between whole counts, so framing a growing crowd never jumps.
- A scene that never goes idle (`data-idle` stays "0", the motion probe times out) is usually OrbitControls clamping the camera every frame: a pose whose `near` or `far` is on the wrong side of the camera's distance. The engine now ignores change events from its own `controls.update` and keeps the limits a little outside the current distance, but a kind should still give `near` and `far` relative to its distance.
- Shader `pow()` and `sqrt()` of a negative base is undefined in GLSL ES; ANGLE on Windows (most Chrome users) returns NaN, and bloom spreads it into black or white blocks that SwiftShader never shows. `web/test/shaders.test.ts` fails on any base that does not start with `max(`, `clamp(`, `abs(`, `fract(`, `smoothstep(`, `exp(` or `length(`; write a square as `x * x`. The same test fails on a GLSL variable or parameter named with a reserved word (`cast`, `filter`, `sample`, `input`, `half`...), which compiles nowhere. `web/test/glsl.test.ts` compiles every shader every record's scene uses (538 distinct programs): it hands each scene to a real three.js WebGLRenderer over a stand-in WebGL 2 context, keeps the sources three.js assembles (prefixes, chunks, onBeforeCompile patches), and compiles them with glslang as GLSL ES 3.00. It needs `tools/glslang.sh` once per install (pinned 16.6.0, into web/node_modules/.cache) and skips without it. It found nothing on the round 3 tree; injected into a copy, a `cast` variable, an undeclared name and a vec2 assigned to a vec3 each failed it with the record named. glslang 16 predeclares `average`, which three.js defines, so the test renames it first. It cannot see driver quirks (ANGLE's NaN from pow) or a uniform the code never sets; the motion probe's `errors` remains the check in a real browser.
- Story state must follow progress alone. The engine holds time at 0 under reduced motion but still passes the real dt, and draws only when the reader moves something, so anything eased with dt or summed frame by frame stops part way and depends on the path the reader took. Ambient loops (an arm picking parts, a twinkle) may follow time, but nothing that says how far the story has got may (round 3's review found a burrow laying every shell after five minutes open, and a licence cycle that never renewed under reduced motion). `stories.test.ts` catches the dt and frame-history half; the wall-time half needs review.
- Under reduced motion the controls do not coast, and the loop draws only while playing or on the reader's input, so a held full-screen scene goes idle (`data-idle` "1") between drags.
