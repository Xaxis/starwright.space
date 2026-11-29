/**
 * A habitat people live in, cut open so its inside shows. The story opens on the first section
 * being built, then completes the hull, lets the air and light in, greens the land and spins it
 * up to gravity:
 *
 * - type: cylinder (an O'Neill cylinder: three land strips, three windows, mirrors throwing
 *   sunlight in), torus (a Stanford torus: a ring on spokes, its mirror overhead), dome (a glass
 *   dome on the Moon with gardens, a reactor and a spinning centrifuge), sphere (a Bernal sphere
 *   with farm rings at its poles) or ship (a cycler: a spinning ring on a spine of tanks,
 *   radiators and engines);
 * - spin: how fast it turns at the end (each turns once complete);
 * - green: how much of its land is fields and forest at the end;
 * - loops (dome or cylinder): its water and air shown cycling, the loops closing as the story goes
 *   and the make-up water from outside thinning to a trickle. In a dome, a water main round the
 *   floor through a recycler and air rising over the middle and sinking at the cold glass; in a
 *   cylinder, water down each land strip and back through a recycler at one end, and air rising
 *   off the warm land toward the axis and sinking again over the cold windows;
 * - slag: the hull is cast as it is built, molten rock poured into a form already spinning at its
 *   working rate, glowing at the front and cooling behind it;
 * - motif: what the story shows beyond the build. Torus: dock, a despun docking ring on the hub,
 *   the first thing built, a return ship waiting at one berth from the first frame to the last
 *   while other ships come and go; councils, the ring's neighbourhoods lighting up and linked to
 *   each other and to the council at the hub; greenhouse, the ring built of separate greenhouse
 *   modules, crops on the outer floor growing toward the hub (the spin presses them outward, so
 *   their up is inward) under grow lights hung from the ring's inner side. Cylinder: shield, cast
 *   rock spreading over the hull's land strips, cosmic rays that crossed the inside before it
 *   stopping at the rock after. Dome: regolith, a reactor beside the recycler where microbes fed
 *   on the base's waste leach metal from regolith brought in through the berm; waste, plants and
 *   reactor trade water and gas round one loop, and the metal stacks up as ingots; the camera comes
 *   in over the loop as it closes.
 *
 * Units are the habitat's own; the Earth hangs far off in the black for scale. Every part grows
 * into place rather than appearing: end caps close like an iris, spokes reach out from the hub,
 * mirrors unfurl from their hinges, houses rise from their footings.
 */

import type * as THREE from "three";
import { makeEarth } from "../lib/bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../lib/glsl.ts";
import { rng } from "../lib/particles.ts";
import { Bag, growable, materials, shapes } from "../lib/space/craft.ts";
import {
  addSunlight,
  choice,
  farAway,
  flag,
  grower,
  makeBackdrop,
  mix,
  pixelScale,
  ramp,
  type Shot,
  share,
  shotPath,
  storyBeats,
} from "../lib/space/kit.ts";
import { makeDots, makeFlow } from "../lib/space/points.ts";
import { makeRibbons } from "../lib/space/ribbons.ts";
import { makeWorld } from "../lib/space/rock.ts";
import { makeShell, type Shell } from "../lib/space/shell.ts";
import type { Kind } from "../types.ts";

type HabType = "cylinder" | "torus" | "dome" | "sphere" | "ship";
const TYPES: readonly HabType[] = ["cylinder", "torus", "dome", "sphere", "ship"];
type HabMotif = "dock" | "councils" | "shield" | "greenhouse" | "regolith";
const MOTIFS: readonly HabMotif[] = ["dock", "councils", "shield", "greenhouse", "regolith"];

const GLASS_VERT = /* glsl */ `
${VERT_HEAD}
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vN;
varying vec3 vW;
void main() {
  vUv = uv;
  vPos = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  ${VERT_TAIL}
}`;

/** A dome's glass: a fresnel sheen on a frame of struts, cut open toward the reader. */
const GLASS_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uCam;
uniform vec3 uSun;
uniform vec3 uCut;
uniform float uCutCos;
uniform float uBuilt;
uniform float uHeight;
uniform vec3 cAccent;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vN;
varying vec3 vW;
void main() {
  // Built from the ground up.
  if (vPos.y > uBuilt * uHeight + 0.01) discard;
  float edge = uCutCos > 1.0 ? -1.0 : dot(normalize(vPos.xz), normalize(uCut.xz)) - uCutCos;
  if (edge > 0.0 && vPos.y > 0.04) discard;
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  float fres = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 3.0);
  vec2 g = vec2(vUv.x * 48.0, vUv.y * 16.0);
  vec2 f = abs(fract(g + vec2(0.5 * floor(g.y), 0.0)) - 0.5);
  float strut = smoothstep(0.42, 0.48, max(f.x, f.y));
  float spec = pow(max(dot(N, normalize(normalize(uSun) + V)), 0.0), 80.0);
  vec3 c = vec3(0.5, 0.7, 0.9) * fres * 0.5 + vec3(0.75, 0.78, 0.82) * strut * (0.25 + 0.75 * max(dot(N, normalize(uSun)), 0.0)) + vec3(1.0) * spec * 1.5;
  c += cAccent * smoothstep(-0.04, 0.0, edge) * 2.0 * step(0.04, vPos.y);
  float a = clamp(0.08 + fres * 0.55 + strut * 0.8 + spec, 0.0, 1.0);
  gl_FragColor = vec4(c, a);
  ${FRAG_TAIL}
}`;

/** A mirror: black space in it, the Sun's glare where the angle is right, a fine frame. */
const MIRROR_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uCam;
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(uSun);
  float rl = dot(reflect(-V, N), L);
  float glare = pow(max(rl, 0.0), 30.0) + pow(max(rl, 0.0), 4.0) * 0.12;
  float fres = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 4.0);
  vec2 g = fract(vUv * vec2(2.0, 6.0));
  float frame = max(step(0.97, g.x), step(0.985, g.y));
  vec3 c = vec3(0.02, 0.026, 0.04) + vec3(0.2, 0.26, 0.38) * fres + vec3(1.0, 0.95, 0.85) * glare * 2.5;
  c = mix(c, vec3(0.22, 0.23, 0.25) * (0.2 + 0.8 * max(dot(N, L), 0.0)), frame);
  gl_FragColor = vec4(c, 1.0);
  ${FRAG_TAIL}
}`;

interface Build {
  shots: Shot[];
  /** The spinning part. */
  spinner: THREE.Object3D;
  shells: Shell[];
  /** Where the construction front is: the frame it is drawn in, and a point near it for each of
   * the robots working there. */
  front: {
    parent: THREE.Object3D;
    at(j: number, time: number, built: number, out: THREE.Vector3): void;
  };
  /** Per frame: the story's share built (0 to 1) and progress. */
  step(built: number, p: number, time: number, pixel: number): void;
  dispose(): void;
}

/** Robots welding at the construction front. */
const DRONES = 28;

/** With a shield, the share of the cylinder's length in cast rock: laid once the hull is whole. */
const shieldCast = (p: number) => ramp(p, 0.42, 0.85);

/** A robot near the front of a ring being built round its circle (torus or ship), in the ring's
 * frame: just behind the front, circling the tube. */
function ringFront(R: number, tube: number) {
  return (j: number, time: number, built: number, out: THREE.Vector3) => {
    const th = (built - 0.5) * Math.PI * 2 - 0.03 * (j % 4) - 0.01;
    const psi = j * 2.1 + time * (0.25 + (j % 3) * 0.08);
    const rr = R + tube * 1.25 * Math.cos(psi);
    out.set(Math.cos(th) * rr, tube * 1.25 * Math.sin(psi), Math.sin(th) * rr);
  };
}

const habitat: Kind = (ctx) => {
  const T = ctx.three;
  const { scene, camera } = ctx;
  const type = choice(ctx, "type", TYPES, "cylinder");
  const spin = share(ctx, "spin", 0.5);
  const green = share(ctx, "green", 0.6);
  const loops = flag(ctx, "loops", false);
  const slag = flag(ctx, "slag", false);
  const motif = choice<HabMotif | "none">(ctx, "motif", MOTIFS, "none");
  // Each motif belongs to one shape; on any other it draws nothing extra.
  const dock = type === "torus" && motif === "dock";
  const councils = type === "torus" && motif === "councils";
  const shield = type === "cylinder" && motif === "shield";
  const greenhouse = type === "torus" && motif === "greenhouse";
  const leach = type === "dome" && motif === "regolith";
  const accent = ctx.colour;
  const bag = new Bag();
  const s = shapes(ctx, bag);
  const m = materials(ctx, bag);
  const r = rng(301);

  const sunDir = new T.Vector3(-0.62, 0.5, 0.6).normalize();
  const sky = makeBackdrop(ctx);
  addSunlight(ctx, sunDir, 2.4, 0.2);
  const mirrorU = { uCam: { value: new T.Vector3() }, uSun: { value: sunDir } };
  const mirror = bag.add(
    new T.ShaderMaterial({
      vertexShader: GLASS_VERT,
      fragmentShader: MIRROR_FRAG,
      uniforms: mirrorU,
      side: T.DoubleSide,
    }),
  );
  // Radiators: pale panels, cool on a habitat that is not making much heat.
  const radiator = bag.add(
    new T.MeshStandardMaterial({
      color: "#a7adb5",
      roughness: 0.55,
      metalness: 0.2,
      side: T.DoubleSide,
    }),
  );
  /** The cut faces this way in the world: toward where the story's camera mostly is. */
  const cutWorld = new T.Vector3(0.12, 0.42, 1).normalize();
  const sunFar = sunDir.clone().multiplyScalar(1e6);

  // The Earth far off, for scale and for home.
  const earth = makeEarth(ctx, { sun: sunFar });
  scene.add(earth.group);
  // Seen from the Moon (dome) it is a small disc high in the sky; a cycler is seen leaving it, the
  // planet behind the ship as large as it looks from about the geostationary distance (the ship
  // passes in front of it as the camera pulls back); the other habitats see it from about the
  // Moon's distance.
  const placeEarth =
    type === "dome"
      ? farAway(ctx, earth.group, new T.Vector3(0.5, 0.55, -1), 2000, 33)
      : type === "ship"
        ? farAway(ctx, earth.group, new T.Vector3(-0.533, -0.481, -0.696), 3000, 520)
        : farAway(ctx, earth.group, new T.Vector3(0.9, -0.25, -1), 30000, 400);

  const mesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    p: [number, number, number],
    sc: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
  ) => {
    const x = new T.Mesh(geo, mat);
    x.position.set(...p);
    x.scale.set(...sc);
    x.rotation.set(...rot);
    return x;
  };

  // --- The builds ---------------------------------------------------------------------------------
  const builds: Record<HabType, () => Build> = {
    cylinder() {
      const hab = new T.Group();
      hab.rotation.z = Math.PI / 2;
      scene.add(hab);
      const spinner = new T.Group();
      hab.add(spinner);
      const half = 3;
      const shell = makeShell(ctx, new T.CylinderGeometry(1, 1, half * 2, 144, 36, true), 0, {
        size: half,
        scale: 10,
        sun: sunDir,
      });
      shell.uniforms.uCutLen.value = half * 0.7;
      spinner.add(shell.outer, shell.inner);
      const caps = [half, -half].map((y) => mesh(s.cyl, m.hull, [0, y, 0], [2, 0.02, 2]));
      const spindles = [half, -half].map((y) =>
        mesh(s.cyl, m.dark, [0, y + Math.sign(y) * 0.35, 0], [0.22, 0.7, 0.22]),
      );
      spinner.add(...caps, ...spindles);
      const capGrow = caps.map((c) => grower(c));
      // Each spindle grows out from its cap.
      const spindleGrow = spindles.map((x) => grower(x, "y", x.position.y > 0 ? -0.5 : 0.5));
      // Mirrors over the three window strips, hinged at the sunward end.
      const mirrors = [0, 1, 2].map((k) => {
        const th = 2 * Math.PI * (k / 3 + 0.25);
        const radial = new T.Vector3(Math.sin(th), 0, Math.cos(th));
        const tilt = 0.42;
        const len = half * 2;
        const hinge = radial.clone().add(new T.Vector3(0, half, 0));
        const along = new T.Vector3(0, Math.cos(tilt), 0).addScaledVector(radial, Math.sin(tilt));
        const x = mesh(s.box, mirror, [0, 0, 0], [1.0, len, 0.008]);
        x.position.copy(hinge).addScaledVector(along, len / 2);
        x.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), along);
        x.rotateY(th);
        spinner.add(x);
        // A mirror unfurls from its hinge, along its length.
        return grower(x, "y", -0.5);
      });
      // Cosmic rays from every direction. Before the rock goes on, each crosses the hull and the
      // land inside; where the rock has been cast, it stops in it with a flash.
      const rays = shield
        ? (() => {
            const RAYS = 18;
            const rr = rng(311);
            // They strike the hull's two edges as the camera sees it (its +z here is toward the
            // camera and the cut), from above, below and behind, never from the camera's side.
            const ray = Array.from({ length: RAYS }, (_, i) => {
              const phi = (i % 2 ? 1 : -1) * Math.PI * 0.5 + (rr() - 0.5) * 1.2 - 0.25;
              const y = (rr() * 2 - 1) * half * 0.85;
              const radial = new T.Vector3(Math.sin(phi), 0, Math.cos(phi));
              const skin = radial.clone().multiplyScalar(1.01).setY(y);
              const d = radial
                .clone()
                .add(new T.Vector3(rr() - 0.5, rr() - 0.5, rr() - 0.5).multiplyScalar(0.9))
                .normalize();
              d.z = Math.min(d.z, 0.15);
              d.normalize();
              return {
                y,
                from: skin.clone().addScaledVector(d, 2.6),
                skin,
                inside: skin.clone().addScaledVector(d, -1.4),
                pts: [new T.Vector3(), new T.Vector3()],
              };
            });
            const lines = makeRibbons(
              ctx,
              ray.map((_, i) => ({ points: [new T.Vector3(), new T.Vector3()], seed: i * 0.377 })),
              {
                colour: "#d8c8ff",
                pulse: "#ffffff",
                width: 1,
                base: 1,
                pulses: 1,
                speed: 0,
                travel: { rate: 0.45, trail: 0.4 },
              },
            );
            hab.add(lines.mesh);
            const hits = makeDots(ctx, {
              positions: ray.flatMap((x) => [x.skin.x, x.skin.y, x.skin.z]),
              born: new Float32Array(RAYS).fill(-1),
              colour: "#efe6ff",
              colourB: accent,
              size: 0.05,
              minPx: 2,
              maxPx: 9,
              gain: 2,
              twinkle: 0.8,
            });
            hab.add(hits.points);
            return {
              step(p: number, time: number, px: number) {
                const cast = shieldCast(p);
                ray.forEach((x, i) => {
                  const k = ramp(half * cast - Math.abs(x.y), -0.1, 0.1);
                  (x.pts[0] as THREE.Vector3).copy(x.from);
                  (x.pts[1] as THREE.Vector3).copy(x.inside).lerp(x.skin, k);
                  lines.set(i, x.pts);
                  hits.setOn(i, k);
                });
                shell.uniforms.uRock.value = cast;
                lines.update(time);
                hits.update(time, px);
              },
              dispose() {
                lines.dispose();
                hits.dispose();
              },
            };
          })()
        : undefined;
      // With loops: water down one side of each land strip and back up the other, through a
      // recycler on the axis at the -y end; air cells rising off the warm land toward the axis and
      // sinking again over the cold windows; make-up water piped in through the end cap, thinning
      // as the loops close.
      const cycle = loops
        ? (() => {
            const LAND = [0, 1, 2].map((k) => (Math.PI * 2 * k) / 3 + Math.PI / 6);
            const at = (th: number, rad: number, y: number) =>
              new T.Vector3(Math.sin(th) * rad, y, Math.cos(th) * rad);
            const end = -half + 0.3;
            const tanks = [0, 1, 2].map((i) => {
              const a = (i / 3) * Math.PI * 2 + 0.4;
              const x = mesh(
                s.cyl,
                m.tank,
                [Math.cos(a) * 0.16, -half + 0.2, Math.sin(a) * 0.16],
                [0.13, 0.3, 0.13],
              );
              spinner.add(x);
              return grower(x, "y", -0.5);
            });
            const run = (th: number, y0: number, y1: number, n: number) =>
              Array.from({ length: n }, (_, i) => at(th, 0.955, mix(y0, y1, i / (n - 1))));
            const water = makeRibbons(
              ctx,
              LAND.map((th, k) => {
                const yA = -half * 0.92;
                const yB = half * 0.92;
                const w = 0.22;
                const pts = [
                  ...run(th - w, yA, yB, 40),
                  ...Array.from({ length: 6 }, (_, i) =>
                    at(th - w + (2 * w * (i + 1)) / 7, 0.955, yB),
                  ),
                  ...run(th + w, yB, yA, 40),
                  // In to the recycler on the axis and out again.
                  ...Array.from({ length: 8 }, (_, i) =>
                    at(th + w * (1 - i / 7), mix(0.955, 0.25, i / 7), mix(yA, end, i / 7)),
                  ),
                  ...Array.from({ length: 8 }, (_, i) =>
                    at(th - w * (i / 7), mix(0.25, 0.955, i / 7), mix(end, yA, i / 7)),
                  ),
                ];
                return { points: pts, seed: k * 0.31 };
              }),
              {
                colour: "#4cc3ff",
                pulse: "#d8f4ff",
                width: 1.6,
                pulses: 10,
                speed: 0.04,
                base: 0.5,
              },
            );
            // Each cell: out along the floor to the land's middle and up toward the axis, across,
            // then down over the window and back along the floor.
            const cells = LAND.flatMap((th) => [-1.6, 0, 1.6].map((y) => ({ th, y })));
            const air = makeRibbons(
              ctx,
              cells.map(({ th, y }, i) => {
                const mid = th + Math.PI / 6;
                const pts = Array.from({ length: 49 }, (_, j) => {
                  const t = (j / 48) * Math.PI * 2;
                  return at(mid - (Math.PI / 6) * Math.sin(t), 0.62 + 0.3 * Math.cos(t), y);
                });
                return { points: pts, born: (i / cells.length) * 0.6, seed: i * 0.29 };
              }),
              {
                colour: "#bff5d8",
                pulse: "#ffffff",
                width: 1.2,
                pulses: 3,
                speed: 0.07,
                base: 0.26,
              },
            );
            const makeUp = makeFlow(ctx, {
              count: 160,
              colour: "#9fe0ff",
              colourB: "#e8f8ff",
              size: 0.03,
              minPx: 1.5,
              maxPx: 5,
              rate: 0.08,
              width: 0.02,
              seed: 313,
              gain: 1.6,
            });
            makeUp.from.set(0.5, -half - 1.6, 0.3);
            makeUp.to.set(0, end, 0);
            makeUp.bend.set(0.3, 0, 0);
            spinner.add(water.mesh, air.mesh, makeUp.points);
            return {
              // As in a dome: the recycler goes in first, the water is piped round from it and the
              // air starts moving once the hull is sealed, and the make-up stream thins as the
              // loops close.
              step(p: number, time: number, px: number) {
                tanks.forEach((g, i) => {
                  g(ramp(p, 0.18 + i * 0.04, 0.3 + i * 0.04));
                });
                water.reveal.value = 1.02 * ramp(p, 0.28, 0.8);
                water.update(time);
                air.built.value = 0.62 * ramp(p, 0.42, 0.8) + 0.02;
                air.on.value = ramp(p, 0.4, 0.5);
                air.update(time);
                makeUp.on.value = ramp(p, 0.26, 0.36);
                makeUp.share.value = 1 - 0.88 * ramp(p, 0.5, 0.95);
                makeUp.update(time, px);
              },
              dispose() {
                water.dispose();
                air.dispose();
                makeUp.dispose();
              },
            };
          })()
        : undefined;
      return {
        shots: [
          { at: 0, d: 2.9, az: 1.25, el: 0.32, target: [0, 0, 0] },
          { at: 0.4, d: 6.2, az: 1.38, el: 0.36, target: [0, 0, 0] },
          { at: 1, d: 12.5, az: 1.18, el: 0.42, target: [-1.2, 0, 0] },
        ],
        spinner,
        shells: [shell],
        // Two fronts, the hull growing both ways from its middle ring.
        front: {
          parent: shell.outer,
          at(j, time, built, out) {
            const a = j * 2.4 + time * (0.08 + (j % 5) * 0.025);
            const r = 1.05 + 0.04 * Math.sin(time * 0.7 + j);
            const y = (j % 2 ? 1 : -1) * half * built + 0.05 * Math.sin(time * 0.5 + j * 1.7);
            out.set(Math.sin(a) * r, y, Math.cos(a) * r);
          },
        },
        step(built, p, time, px) {
          shell.uniforms.uBuilt.value = built;
          // The end caps close as the hull reaches them, then the spindles go on.
          for (const g of capGrow) g(ramp(p, 0.4, 0.53));
          for (const g of spindleGrow) g(ramp(p, 0.48, 0.6));
          mirrors.forEach((g, i) => {
            g(ramp(p, 0.5 + i * 0.05, 0.68 + i * 0.05));
          });
          rays?.step(p, time, px);
          cycle?.step(p, time, px);
        },
        dispose() {
          shell.dispose();
          rays?.dispose();
          cycle?.dispose();
        },
      };
    },

    torus() {
      const hab = new T.Group();
      hab.rotation.x = 0.18;
      scene.add(hab);
      const spinner = new T.Group();
      hab.add(spinner);
      const R = 2;
      const geo = new T.TorusGeometry(R, 0.22, 40, 240);
      geo.rotateX(Math.PI / 2);
      const shell = makeShell(ctx, geo, 1, { size: R, scale: 10, sun: sunDir });
      for (const x of [shell.outer, shell.inner]) x.rotation.y = Math.PI / 2;
      spinner.add(shell.outer, shell.inner);
      const hub = mesh(s.ball, m.hull, [0, 0, 0], [0.6, 0.6, 0.6]);
      const spindle = mesh(s.cyl, m.dark, [0, 0, 0], [0.12, 2.4, 0.12]);
      const spokes = Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 12;
        const x = mesh(
          s.cyl,
          m.hull,
          [Math.cos(a) * (R / 2 + 0.1), 0, Math.sin(a) * (R / 2 + 0.1)],
          [0.07, R - 0.45, 0.07],
        );
        x.rotation.set(0, -a, Math.PI / 2);
        // Its local +y points at the hub: it grows outward from there.
        return { x0: x, g: grower(x, "y", 0.5), a };
      });
      const fins = [-1, 1].map((k) => mesh(s.box, radiator, [0, k * 0.8, 0], [0.7, 0.22, 0.01]));
      spinner.add(hub, spindle, ...fins);
      for (const sp of spokes) spinner.add(sp.x0);
      // The mirror overhead, holding still while the ring turns.
      const annulus = bag.add(new T.RingGeometry(R * 0.45, R * 1.05, 120, 1).rotateX(-Math.PI / 2));
      const disc = mesh(annulus, mirror, [0, 1.5, -2.7], [0.8, 0.8, 0.8], [-0.85, 0, 0]);
      hab.add(disc);
      const hubGrow = grower(hub);
      const spindleGrow = grower(spindle, "y");
      const finGrow = fins.map((f) => grower(f, "x"));
      const discGrow = grower(disc);

      // The docking ring: on the hub's axis above the spindle, held still while the ring turns
      // (so ships can berth), the first thing built. A return ship waits at berth 0 throughout;
      // other ships come down the axis to their berths and leave again.
      const port = dock
        ? (() => {
            const Y = 1.3;
            const RAD = 0.42;
            hab.add(
              mesh(s.ring, m.hull, [0, Y, 0], [RAD * 2, RAD * 2, RAD * 2], [Math.PI / 2, 0, 0]),
            );
            hab.add(mesh(s.cyl, m.dark, [0, Y - 0.04, 0], [0.18, 0.12, 0.18]));
            const BERTHS = 6;
            const berth = (i: number) => {
              const a = (i / BERTHS) * Math.PI * 2 + 0.3;
              return new T.Vector3(Math.cos(a) * RAD, Y + 0.05, Math.sin(a) * RAD);
            };
            for (let i = 0; i < BERTHS; i++) {
              const b = berth(i);
              hab.add(mesh(s.cyl, m.dark, [b.x, b.y - 0.02, b.z], [0.09, 0.04, 0.09]));
            }
            const ship = (len: number, lamp: boolean) => {
              const g = new T.Group();
              g.add(mesh(s.cyl, m.hull, [0, len * 0.5, 0], [len * 0.22, len, len * 0.22]));
              g.add(mesh(s.cone, m.hull, [0, len * 1.1, 0], [len * 0.22, len * 0.2, len * 0.22]));
              g.add(mesh(s.box, m.panel, [0, len * 0.45, 0], [len * 1.1, len * 0.22, 0.004]));
              if (lamp)
                g.add(mesh(s.ball, m.accent, [len * 0.12, len * 0.85, 0], [0.025, 0.025, 0.025]));
              hab.add(g);
              return g;
            };
            // Berth 0 faces the camera's side of the hub.
            const home = ship(0.34, true);
            home.position.copy(berth(0));
            const traffic = [2, 3, 5].map((b, k) => ({
              g: ship(0.24, false),
              at: berth(b),
              arrive: 0.16 + k * 0.2,
            }));
            return {
              step(p: number) {
                for (const t of traffic) {
                  const leave = t.arrive + 0.24;
                  // Down the axis from far above, a stay at the berth, then away up the axis.
                  const off =
                    1.8 * (1 - ramp(p, t.arrive, t.arrive + 0.1)) +
                    1.8 * ramp(p, leave, leave + 0.1);
                  t.g.position.copy(t.at);
                  t.g.position.y += off;
                  const shown =
                    ramp(p, t.arrive - 0.04, t.arrive + 0.02) *
                    (1 - ramp(p, leave + 0.06, leave + 0.1));
                  t.g.scale.setScalar(Math.max(1e-4, shown));
                }
              },
            };
          })()
        : undefined;

      // The neighbourhoods: six towns on the ring's floor, one between each pair of spokes, each
      // linked to the next and to the council at the hub, messages running along the links.
      const towns = councils
        ? (() => {
            const HOODS = 6;
            const PER = 16;
            const rr = rng(331);
            const hoodA = (k: number) => (k / HOODS) * Math.PI * 2 + Math.PI / 12 + Math.PI / 6;
            const hoodAt = (k: number, y: number, rad = R + 0.06) =>
              new T.Vector3(Math.cos(hoodA(k)) * rad, y, Math.sin(hoodA(k)) * rad);
            const born = (k: number) => 0.3 + k * 0.075;
            const pts: number[] = [];
            const pb: number[] = [];
            for (let k = 0; k < HOODS; k++)
              for (let j = 0; j < PER; j++) {
                const a = hoodA(k) + (rr() - 0.5) * 0.26;
                const rad = R + 0.06 + (rr() - 0.5) * 0.1;
                pts.push(Math.cos(a) * rad, -0.16 + rr() * 0.02, Math.sin(a) * rad);
                pb.push(born(k) + rr() * 0.04);
              }
            const lamps = makeDots(ctx, {
              positions: pts,
              born: pb,
              colour: "#ffd08a",
              colourB: "#fff2dc",
              size: 0.018,
              minPx: 1.4,
              maxPx: 5,
              gain: 1.8,
              twinkle: 0.3,
            });
            spinner.add(lamps.points);
            const links: { points: THREE.Vector3[]; born: number }[] = [];
            for (let k = 0; k < HOODS; k++) {
              // Along the ring to the next town, through the tube.
              const arc: THREE.Vector3[] = [];
              for (let j = 0; j <= 10; j++) {
                const a = mix(hoodA(k), hoodA(k + 1), j / 10);
                arc.push(new T.Vector3(Math.cos(a) * R, -0.08, Math.sin(a) * R));
              }
              links.push({ points: arc, born: born(k + 1) + 0.05 });
              // Up its spoke's side to the council at the hub.
              links.push({
                points: [hoodAt(k, -0.06, R - 0.05), new T.Vector3(0, 0, 0)],
                born: born(k) + 0.08,
              });
            }
            const lines = makeRibbons(ctx, links, {
              colour: accent,
              pulse: "#fff4dc",
              width: 1,
              pulses: 2,
              speed: 0.3,
              base: 0.5,
            });
            spinner.add(lines.mesh);
            const hall = makeDots(ctx, {
              positions: [0, 0.32, 0],
              born: [0.36],
              colour: accent,
              colourB: "#ffffff",
              size: 0.12,
              minPx: 3,
              maxPx: 14,
              gain: 2,
              twinkle: 0.2,
            });
            spinner.add(hall.points);
            return {
              step(p: number, time: number, px: number) {
                lamps.built.value = p;
                lines.built.value = p;
                hall.built.value = p;
                lamps.update(time, px);
                lines.update(time);
                hall.update(time, px);
              },
              dispose() {
                lamps.dispose();
                lines.dispose();
                hall.dispose();
              },
            };
          })()
        : undefined;
      // The greenhouse: collars where its modules join, crops on the outer floor growing toward
      // the hub, grow lights hung from the ring's inner side. Each module's parts come once the
      // ring's front has passed it, as the spokes do.
      const reached = (a: number) =>
        (((Math.PI / 2 - a + Math.PI * 3) % (Math.PI * 2)) / (Math.PI * 2)) % 1;
      const farm = greenhouse
        ? (() => {
            const MODS = 12;
            const span = (Math.PI * 2) / MODS;
            const collars = Array.from({ length: MODS }, (_, k) => {
              const a = k * span;
              const x = mesh(
                s.ring,
                m.dark,
                [Math.cos(a) * R, 0, Math.sin(a) * R],
                [0.54, 0.54, 0.54],
              );
              x.quaternion.setFromUnitVectors(
                new T.Vector3(0, 0, 1),
                new T.Vector3(-Math.sin(a), 0, Math.cos(a)),
              );
              spinner.add(x);
              return { g: grower(x), at: reached(a) };
            });
            const cropMat = bag.add(
              new T.MeshStandardMaterial({
                color: "#5fcf58",
                roughness: 0.7,
                emissive: "#2f8f3a",
                emissiveIntensity: 0.55,
              }),
            );
            const PER = 14;
            const ROWS = [-0.08, 0, 0.08];
            const crops = new T.InstancedMesh(s.cone, cropMat, MODS * PER * ROWS.length);
            bag.add({ dispose: () => crops.dispose() });
            const cropAt: number[] = [];
            const up = new T.Vector3(0, 1, 0);
            const cq = new T.Quaternion();
            const cm = new T.Matrix4();
            const cs = new T.Vector3(0.03, 0.09, 0.03);
            let n = 0;
            for (let k = 0; k < MODS; k++)
              for (const y of ROWS)
                for (let j = 0; j < PER; j++) {
                  const a = k * span + ((j + 0.5) / PER) * span * 0.9;
                  const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
                  // Up is toward the hub: the spin presses everything out against the floor.
                  cq.setFromUnitVectors(up, out.clone().negate());
                  crops.setMatrixAt(n++, cm.compose(out.multiplyScalar(R + 0.16).setY(y), cq, cs));
                  cropAt.push(reached(a));
                }
            spinner.add(crops);
            const cropGrow = growable(T, crops, -0.5);
            const lampPos: number[] = [];
            const lampAt: number[] = [];
            for (let k = 0; k < MODS; k++)
              for (let j = 0; j < 4; j++) {
                const a = k * span + ((j + 0.5) / 4) * span * 0.9;
                lampPos.push(
                  Math.cos(a) * (R - 0.13),
                  (j % 2 ? 1 : -1) * 0.05,
                  Math.sin(a) * (R - 0.13),
                );
                lampAt.push(reached(a));
              }
            const lamps = makeDots(ctx, {
              positions: lampPos,
              born: new Float32Array(lampAt.length).fill(-1),
              colour: "#ff5ad0",
              colourB: "#b47aff",
              size: 0.03,
              minPx: 1.8,
              maxPx: 7,
              gain: 2,
              twinkle: 0.15,
            });
            spinner.add(lamps.points);
            return {
              step(built: number, p: number, time: number, px: number) {
                for (const c of collars)
                  c.g(Math.max(ramp(built - c.at, 0, 0.05), ramp(built, 0.96, 1)));
                cropAt.forEach((at, i) => {
                  cropGrow.set(i, ramp(p, 0.3 + 0.4 * at, 0.45 + 0.4 * at));
                });
                lampAt.forEach((at, i) => {
                  lamps.setOn(
                    i,
                    Math.max(ramp(built - at, 0.02, 0.06), ramp(built, 0.96, 1)) *
                      ramp(p, 0.22, 0.32),
                  );
                });
                lamps.update(time, px);
              },
              dispose() {
                lamps.dispose();
              },
            };
          })()
        : undefined;
      return {
        shots: dock
          ? [
              { at: 0, d: 1.7, az: 1.7, el: 0.5, target: [0, 1.25, 0.22] },
              { at: 0.4, d: 4.4, az: 1.6, el: 0.45, target: [0, 0.5, 0.6] },
              { at: 1, d: 9.2, az: 1.45, el: 0.5, target: [0, 0.35, -0.3] },
            ]
          : [
              { at: 0, d: 1.5, az: 1.75, el: 0.38, target: [-0.38, 0.05, 1.96] },
              { at: 0.4, d: 4.4, az: 1.6, el: 0.42, target: [0, 0, 0.8] },
              { at: 1, d: 9.2, az: 1.45, el: 0.5, target: [0, 0.35, -0.3] },
            ],
        spinner,
        shells: [shell],
        front: { parent: shell.outer, at: ringFront(R, 0.22) },
        step(built, p, time, px) {
          shell.uniforms.uBuilt.value = built;
          // With a dock, the hub and its axis are the first section, there from the start.
          hubGrow(dock ? 1 : ramp(p, 0.01, 0.09));
          spindleGrow(dock ? 1 : ramp(p, 0.03, 0.13));
          port?.step(p);
          towns?.step(p, time, px);
          farm?.step(built, p, time, px);
          // A spoke reaches out from the hub once the ring has come round to it.
          for (const { g, a } of spokes) {
            const at = reached(a);
            g(ramp(p, 0.06, 0.14) * Math.max(ramp(built - at, 0, 0.07), ramp(built, 0.96, 1)));
          }
          for (const g of finGrow) g(ramp(p, 0.26, 0.4));
          discGrow(ramp(p, 0.5, 0.68));
        },
        dispose() {
          shell.dispose();
          towns?.dispose();
          farm?.dispose();
        },
      };
    },

    sphere() {
      const hab = new T.Group();
      hab.rotation.z = 0.35;
      scene.add(hab);
      const spinner = new T.Group();
      hab.add(spinner);
      const R = 1.6;
      const shell = makeShell(ctx, new T.SphereGeometry(R, 120, 80), 2, {
        size: R,
        scale: 12,
        sun: sunDir,
      });
      spinner.add(shell.outer, shell.inner);
      const rings = [2.35, -2.35].map((y) => {
        const geo = new T.TorusGeometry(1.25, 0.2, 32, 160);
        geo.rotateX(Math.PI / 2);
        const sh = makeShell(ctx, geo, 1, { size: 1.25, scale: 8, sun: sunDir });
        for (const x of [sh.outer, sh.inner]) x.position.y = y;
        spinner.add(sh.outer, sh.inner);
        return sh;
      });
      const spindle = mesh(s.cyl, m.dark, [0, 0, 0], [0.16, 6.4, 0.16]);
      const fins = [-1, 1].map((k) => mesh(s.box, radiator, [0, k * 3.4, 0], [1.1, 0.35, 0.01]));
      spinner.add(spindle, ...fins);
      const spindleGrow = grower(spindle, "y");
      const finGrow = fins.map((f) => grower(f, "x"));
      return {
        shots: [
          { at: 0, d: 3.2, az: 1.45, el: 0.12, target: [0, 0, 1] },
          { at: 0.4, d: 6.2, az: 1.4, el: 0.32, target: [0, 0, 0] },
          { at: 1, d: 10.5, az: 1.3, el: 0.4, target: [0, 0, 0] },
        ],
        spinner,
        shells: [shell, ...rings],
        // Two fronts, north and south, closing toward the poles.
        front: {
          parent: shell.outer,
          at(j, time, built, out) {
            const lat = (j % 2 ? 1 : -1) * built * 1.5708;
            const a = j * 2.4 + time * (0.08 + (j % 5) * 0.025);
            const r = R * 1.04;
            out.set(
              Math.cos(lat) * Math.cos(a) * r,
              Math.sin(lat) * r,
              Math.cos(lat) * Math.sin(a) * r,
            );
          },
        },
        step(built, p) {
          shell.uniforms.uBuilt.value = built;
          rings.forEach((sh, i) => {
            sh.uniforms.uBuilt.value = Math.max(0.001, ramp(p, 0.45 + i * 0.1, 0.7 + i * 0.1));
            sh.outer.visible = sh.inner.visible = p > 0.45 + i * 0.1;
          });
          spindleGrow(ramp(p, 0.02, 0.14));
          for (const g of finGrow) g(ramp(p, 0.26, 0.4));
        },
        dispose() {
          shell.dispose();
          for (const sh of rings) sh.dispose();
        },
      };
    },

    ship() {
      const hab = new T.Group();
      hab.rotation.y = 0.25;
      scene.add(hab);
      const holder = new T.Group();
      holder.rotation.z = -Math.PI / 2;
      holder.position.x = 1.4;
      hab.add(holder);
      const spinner = new T.Group();
      holder.add(spinner);
      const R = 1.0;
      const geo = new T.TorusGeometry(R, 0.13, 32, 200);
      geo.rotateX(Math.PI / 2);
      const shell = makeShell(ctx, geo, 1, { size: R, scale: 8, sun: sunDir });
      for (const x of [shell.outer, shell.inner]) x.rotation.y = Math.PI / 2;
      spinner.add(shell.outer, shell.inner);
      const spokes = [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2;
        const x = mesh(
          s.cyl,
          m.hull,
          [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5],
          [0.05, R - 0.12, 0.05],
        );
        x.rotation.set(0, -a, Math.PI / 2);
        return x;
      });
      spinner.add(...spokes);
      const spokeGrow = spokes.map((x) => grower(x, "y", 0.5));
      const spine = mesh(s.cyl, m.dark, [-0.6, 0, 0], [0.12, 5.4, 0.12], [0, 0, Math.PI / 2]);
      const hub = mesh(s.cyl, m.dark, [1.4, 0, 0], [0.32, 0.5, 0.32], [0, 0, Math.PI / 2]);
      const tanks = [-0.1, 0.35, -0.55].flatMap((x) =>
        [-1, 1].map((k) => mesh(s.ball, m.tank, [x, k * 0.2, 0], [0.4, 0.4, 0.4])),
      );
      const radiators = [-1, 1].map((k) =>
        mesh(s.box, radiator, [-1.55, 0, k * 0.55], [1.4, 0.01, 0.7]),
      );
      const arrays = [-1, 1].map((k) => mesh(s.box, m.panel, [0.75, k * 0.7, 0], [0.5, 0.9, 0.01]));
      const engines = [-0.18, 0, 0.18].map((z) =>
        mesh(s.cone, m.dark, [-3.35, 0, z], [0.16, 0.3, 0.16], [0, 0, Math.PI / 2]),
      );
      hab.add(spine, hub, ...tanks, ...radiators, ...arrays, ...engines);
      const flames = makeDots(ctx, {
        positions: [-0.18, 0, 0.18].flatMap((z) => [-3.55, 0, z]),
        colour: "#bfe0ff",
        colourB: accent,
        size: 0.14,
        minPx: 4,
        maxPx: 26,
        gain: 2.2,
        twinkle: 0.4,
      });
      hab.add(flames.points);
      // The parts bolted to the spine in turn: tanks swell, radiators and arrays unfold from it.
      const parts = [
        grower(hub),
        ...tanks.map((x) => grower(x)),
        ...radiators.map((x) => grower(x, "z", x.position.z > 0 ? -0.5 : 0.5)),
        ...arrays.map((x) => grower(x, "y", x.position.y > 0 ? -0.5 : 0.5)),
        ...engines.map((x) => grower(x)),
      ];
      return {
        shots: [
          { at: 0, d: 2.6, az: 0.55, el: 0.3, target: [1.36, 0, -0.35] },
          { at: 0.4, d: 4.8, az: 0.75, el: 0.34, target: [0.9, 0, -0.2] },
          { at: 1, d: 7.8, az: 0.95, el: 0.38, target: [0, 0, 0] },
        ],
        spinner,
        shells: [shell],
        front: { parent: shell.outer, at: ringFront(R, 0.13) },
        step(built, p, time, px) {
          shell.uniforms.uBuilt.value = built;
          spokeGrow.forEach((g, i) => {
            g(Math.max(ramp(built - i / 4, 0, 0.08), ramp(built, 0.96, 1)));
          });
          parts.forEach((g, i) => {
            const at = 0.08 + (i / parts.length) * 0.4;
            g(i === 0 ? 1 : ramp(p, at - 0.04, at + 0.05));
          });
          flames.built.value = ramp(p, 0.5, 0.6);
          flames.update(time, px);
        },
        dispose() {
          shell.dispose();
          flames.dispose();
        },
      };
    },

    dome() {
      // A dome on the Moon: a slice of the surface below, the dome and what it holds above.
      const ground = makeWorld(ctx, { map: "moon.jpg", radius: 60, sun: sunFar, gain: 0.62 });
      ground.mesh.position.y = -60;
      ground.mesh.rotation.set(0.3, 0.8, 0);
      scene.add(ground.mesh);
      const hab = new T.Group();
      scene.add(hab);
      const R = 1.5;
      const floor = makeShell(ctx, new T.CircleGeometry(R * 0.98, 96).rotateX(-Math.PI / 2), 3, {
        size: R,
        scale: 14,
        sun: sunDir,
      });
      (floor.inner.material as THREE.ShaderMaterial).side = T.DoubleSide;
      floor.inner.position.y = 0.012;
      hab.add(floor.inner);
      // A berm of regolith banked round the foot of the dome.
      const bermGeo = bag.add(
        new T.LatheGeometry(
          [
            [R * 0.97, 0.16],
            [R * 1.02, 0.15],
            [R * 1.12, 0.09],
            [R * 1.25, 0.02],
            [R * 1.32, -0.02],
          ].map(([x, y]) => new T.Vector2(x, y)),
          120,
        ),
      );
      const regolith = bag.add(
        new T.MeshStandardMaterial({
          color: "#6f6a64",
          roughness: 1,
          metalness: 0,
          side: T.DoubleSide,
        }),
      );
      const berm = new T.Mesh(bermGeo, regolith);
      const reactor = mesh(s.cyl, m.hull, [0, 0.2, 0], [0.22, 0.4, 0.22]);
      const core = mesh(s.ball, m.accent, [0, 0.42, 0], [0.12, 0.12, 0.12]);
      hab.add(berm, reactor, core);
      // Houses and labs in rings round the reactor, lit inside.
      const HOUSES = 36;
      const houses = new T.InstancedMesh(s.box, m.hull, HOUSES);
      bag.add({ dispose: () => houses.dispose() });
      const mat4 = new T.Matrix4();
      const housePos: number[] = [];
      for (let i = 0; i < HOUSES; i++) {
        const ring = i < 14 ? 0.55 : 1.05;
        const a = (i / (i < 14 ? 14 : 22)) * Math.PI * 2 + r() * 0.1;
        const h = 0.06 + r() * 0.1;
        const pos = new T.Vector3(Math.cos(a) * ring, h / 2 + 0.012, Math.sin(a) * ring);
        mat4.compose(
          pos,
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -a),
          new T.Vector3(0.12, h, 0.08),
        );
        houses.setMatrixAt(i, mat4);
        housePos.push(pos.x * 1.02, h + 0.02, pos.z * 1.02);
      }
      hab.add(houses);
      const houseGrow = growable(T, houses, -0.5);
      const windows = makeDots(ctx, {
        positions: housePos,
        born: housePos.filter((_, i) => i % 3 === 0).map((_, i) => i / HOUSES),
        colour: "#ffd08a",
        colourB: "#fff3dc",
        size: 0.02,
        minPx: 2,
        maxPx: 8,
        gain: 2,
        twinkle: 0.3,
      });
      hab.add(windows.points);
      // The centrifuge, where people sleep at a fuller weight.
      const spinner = new T.Group();
      spinner.position.y = 0.72;
      hab.add(spinner);
      const ringGeo = bag.add(new T.TorusGeometry(0.75, 0.035, 12, 120).rotateX(Math.PI / 2));
      const ringMesh = new T.Mesh(ringGeo, m.hull);
      const pods = [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2;
        return mesh(
          s.box,
          m.hull,
          [Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75],
          [0.16, 0.1, 0.12],
          [0, -a, 0],
        );
      });
      const hubPost = mesh(s.cyl, m.dark, [0, -0.15, 0], [0.04, 0.3, 0.04]);
      spinner.add(ringMesh, ...pods);
      hab.add(hubPost);
      const ringGrow = grower(ringMesh);
      const podGrow = pods.map((x) => grower(x));
      const postGrow = grower(hubPost, "y", -0.5);
      // The loops: a water main round the floor through the recycler, convection cells of air
      // rising over the warm middle and sinking at the cold glass, and the make-up water piped
      // in from outside through the berm. Built only for a dome that shows them.
      // The recycler stands at the back on the left, round the floor from where the centre
      // reactor would hide it from the camera at any point on its way.
      const recyclerAt = new T.Vector3(-0.66, 0, -0.45);
      const loopRig = loops
        ? (() => {
            const tanks = [0, 1, 2].map((i) => {
              const a = (i / 3) * Math.PI * 2 + 0.4;
              const x = mesh(
                s.cyl,
                m.tank,
                [recyclerAt.x + Math.cos(a) * 0.07, 0.092, recyclerAt.z + Math.sin(a) * 0.07],
                [0.075, 0.16, 0.075],
              );
              hab.add(x);
              return grower(x, "y", -0.5);
            });
            const waterPts: THREE.Vector3[] = [];
            const a0 = Math.atan2(recyclerAt.z, recyclerAt.x);
            for (let k = 0; k <= 120; k++) {
              const a = a0 + (k / 120) * Math.PI * 2;
              waterPts.push(new T.Vector3(Math.cos(a) * 0.8, 0.035, Math.sin(a) * 0.8));
            }
            const water = makeRibbons(ctx, [{ points: waterPts }], {
              colour: "#4cc3ff",
              pulse: "#d8f4ff",
              width: 1.7,
              pulses: 12,
              speed: 0.05,
              base: 0.5,
            });
            const air = makeRibbons(
              ctx,
              [0.5, 2.6, 4.7].map((phi, i) => {
                const out = new T.Vector3(Math.cos(phi), 0, Math.sin(phi));
                const pts: THREE.Vector3[] = [];
                // Up the inner side, out over the top, down the outer side, back along the floor.
                for (let k = 0; k <= 64; k++) {
                  const th = Math.PI + (k / 64) * Math.PI * 2;
                  const rr = 0.9 - 0.42 * Math.cos(th - Math.PI);
                  const y = 0.6 - 0.42 * Math.sin(th);
                  pts.push(out.clone().multiplyScalar(rr).setY(y));
                }
                return { points: pts, born: i * 0.3, seed: i * 0.31 };
              }),
              {
                colour: "#bff5d8",
                pulse: "#ffffff",
                width: 1.3,
                pulses: 4,
                speed: 0.07,
                base: 0.26,
              },
            );
            const makeUp = makeFlow(ctx, {
              count: 160,
              colour: "#9fe0ff",
              colourB: "#e8f8ff",
              size: 0.02,
              minPx: 1.5,
              maxPx: 5,
              rate: 0.08,
              width: 0.012,
              seed: 311,
              gain: 1.6,
            });
            makeUp.from.copy(recyclerAt).normalize().multiplyScalar(2.1).setY(0.02);
            makeUp.to.copy(recyclerAt).setY(0.06);
            makeUp.bend.set(0, 0.12, 0);
            hab.add(water.mesh, air.mesh, makeUp.points);
            return {
              // The recycler goes in once the first houses are up; the water main is laid round
              // from it and the air starts moving once the dome is sealed; as the loop closes the
              // make-up stream from outside thins to a trickle.
              step(p: number, time: number, px: number) {
                tanks.forEach((g, i) => {
                  g(ramp(p, 0.18 + i * 0.04, 0.3 + i * 0.04));
                });
                water.reveal.value = 1.02 * ramp(p, 0.28, 0.8);
                water.update(time);
                air.built.value = 0.62 * ramp(p, 0.42, 0.8) + 0.02;
                air.on.value = ramp(p, 0.4, 0.5);
                air.update(time);
                makeUp.on.value = ramp(p, 0.26, 0.36);
                makeUp.share.value = 1 - 0.88 * ramp(p, 0.5, 0.95);
                makeUp.update(time, px);
              },
              dispose() {
                water.dispose();
                air.dispose();
                makeUp.dispose();
              },
            };
          })()
        : undefined;
      // The glass.
      // With regolith: the reactor at the back on the right, across from the recycler, regolith
      // carried in to it through the berm, the loop from the recycler to it, on to the plants and
      // back, and its metal leg out to a pile of ingots.
      const leachRig = leach
        ? (() => {
            const at = new T.Vector3(0.45, 0, -0.66);
            const drum = mesh(s.cyl, m.tank, [at.x, 0.09, at.z], [0.17, 0.18, 0.17]);
            const hopper = mesh(
              s.cone,
              m.dark,
              [at.x, 0.23, at.z],
              [0.13, 0.09, 0.13],
              [Math.PI, 0, 0],
            );
            hab.add(drum, hopper);
            const drumGrow = grower(drum, "y", -0.5);
            const hopperGrow = grower(hopper);
            const glow = makeDots(ctx, {
              positions: [at.x, 0.12, at.z + 0.09],
              born: [-1],
              colour: "#b8ff6a",
              colourB: "#efffc8",
              size: 0.05,
              minPx: 2.5,
              maxPx: 10,
              gain: 2,
              twinkle: 0.25,
            });
            hab.add(glow.points);
            const feed = makeFlow(ctx, {
              count: 140,
              colour: "#a08f78",
              colourB: "#d8c8b0",
              size: 0.02,
              minPx: 1.5,
              maxPx: 5,
              rate: 0.07,
              width: 0.012,
              seed: 331,
              gain: 1.4,
            });
            feed.from.copy(at).normalize().multiplyScalar(2.1).setY(0.03);
            feed.to.set(at.x, 0.27, at.z);
            feed.bend.set(0, 0.25, 0);
            hab.add(feed.points);
            // The loop's three stops and the arcs between them, raised over the floor.
            const recycler = recyclerAt.clone().setY(0.1);
            const reactorTop = new T.Vector3(at.x, 0.2, at.z);
            const plants = new T.Vector3(-0.05, 0.04, 0.32);
            const pile = new T.Vector3(0.82, 0, -0.32);
            const arc = (a: THREE.Vector3, b: THREE.Vector3, lift: number) =>
              Array.from({ length: 25 }, (_, i) => {
                const t = i / 24;
                return a
                  .clone()
                  .lerp(b, t)
                  .setY(mix(a.y, b.y, t) + lift * 4 * t * (1 - t));
              });
            const legs = [
              { points: arc(recycler, reactorTop, 0.2), colour: "#d8b070", born: 0.33 },
              { points: arc(reactorTop, plants, 0.25), colour: "#4cc3ff", born: 0.41 },
              { points: arc(plants, recycler, 0.22), colour: "#bff5d8", born: 0.49 },
              {
                points: arc(reactorTop, pile.clone().setY(0.08), 0.12),
                colour: "#ffb070",
                born: 0.37,
              },
            ].map((l, i) => {
              const r = makeRibbons(ctx, [{ points: l.points, born: l.born, seed: i * 0.3 }], {
                colour: l.colour,
                pulse: "#ffffff",
                width: 1.6,
                pulses: 4,
                speed: 0.25,
                base: 0.45,
              });
              hab.add(r.mesh);
              return r;
            });
            const stops = makeDots(ctx, {
              positions: [recycler, plants].flatMap((v) => [v.x, v.y + 0.04, v.z]),
              born: [0.33, 0.41],
              colour: "#9fffb0",
              colourB: "#ffffff",
              size: 0.035,
              minPx: 2,
              maxPx: 8,
              gain: 1.8,
              twinkle: 0.2,
            });
            hab.add(stops.points);
            // The ingots, stacked crosswise as the metal comes out.
            const metal = bag.add(
              new T.MeshStandardMaterial({ color: "#c49a6c", metalness: 0.85, roughness: 0.35 }),
            );
            const INGOTS = 12;
            const ingots = new T.InstancedMesh(s.box, metal, INGOTS);
            bag.add({ dispose: () => ingots.dispose() });
            const im = new T.Matrix4();
            const iq = new T.Quaternion();
            for (let i = 0; i < INGOTS; i++) {
              const layer = Math.floor(i / 3);
              const j = (i % 3) - 1;
              iq.setFromAxisAngle(new T.Vector3(0, 1, 0), layer % 2 ? Math.PI / 2 : 0);
              const off = new T.Vector3(0, 0, j * 0.045).applyQuaternion(iq);
              im.compose(
                pile
                  .clone()
                  .add(off)
                  .setY(0.018 + layer * 0.032),
                iq,
                new T.Vector3(0.13, 0.03, 0.04),
              );
              ingots.setMatrixAt(i, im);
            }
            hab.add(ingots);
            const ingotGrow = growable(T, ingots);
            return {
              // The reactor goes in after the recycler; regolith starts coming in, then the loop
              // closes stop by stop and the metal piles up for the rest of the story.
              step(p: number, time: number, px: number) {
                drumGrow(ramp(p, 0.15, 0.25));
                hopperGrow(ramp(p, 0.21, 0.27));
                glow.setOn(0, ramp(p, 0.25, 0.31) * (0.85 + 0.15 * Math.sin(time * 2.2)));
                glow.update(time, px);
                feed.on.value = ramp(p, 0.25, 0.35);
                feed.update(time, px);
                for (const r of legs) {
                  r.built.value = p;
                  r.update(time);
                }
                stops.built.value = p;
                stops.update(time, px);
                for (let i = 0; i < INGOTS; i++)
                  ingotGrow.set(i, ramp(p, 0.4 + i * 0.035, 0.43 + i * 0.035));
              },
              dispose() {
                glow.dispose();
                feed.dispose();
                for (const r of legs) r.dispose();
                stops.dispose();
              },
            };
          })()
        : undefined;
      const glassGeo = bag.add(new T.SphereGeometry(R, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2));
      const glassU = {
        uCam: { value: new T.Vector3() },
        uSun: { value: sunDir },
        uCut: { value: cutWorld.clone() },
        uCutCos: { value: 2 },
        uBuilt: { value: 1 },
        uHeight: { value: R },
        cAccent: { value: new T.Color(accent) },
      };
      const glassMat = bag.add(
        new T.ShaderMaterial({
          vertexShader: GLASS_VERT,
          fragmentShader: GLASS_FRAG,
          uniforms: glassU,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      );
      const glass = new T.Mesh(glassGeo, glassMat);
      glass.renderOrder = 2;
      hab.add(glass);
      return {
        shots: [
          { at: 0, d: 2.6, az: 1.42, el: 0.32, target: [0, 0.35, 0] },
          // With the regolith reactor the camera comes in over the loop as it closes, looking
          // down past the centrifuge onto the recycler, the reactor, the plants and the ingots,
          // then draws back to the whole dome in time to rest there for the last tenth.
          ...((leach
            ? [
                { at: 0.5, d: 1.9, az: 1.3, el: 0.95, target: [0.05, 0.1, -0.3] },
                { at: 0.9, d: 6.2, az: 1.15, el: 0.36, target: [0, 0.5, 0] },
              ]
            : [{ at: 0.45, d: 4, az: 1.3, el: 0.42, target: [0, 0.3, 0] }]) as Shot[]),
          { at: 1, d: 6.2, az: 1.15, el: 0.36, target: [0, 0.5, 0] },
        ],
        spinner,
        shells: [floor],
        // The glass goes up from the ground in rings; the robots work round the top edge.
        front: {
          parent: glass,
          at(j, time, built, out) {
            const y = Math.min(R * 0.98, built * R);
            const a = j * 2.4 + time * (0.06 + (j % 5) * 0.02);
            const r = Math.sqrt(Math.max(0, R * R - y * y)) * 1.03 + 0.02;
            out.set(Math.cos(a) * r, y + 0.02 * Math.sin(time * 0.9 + j), Math.sin(a) * r);
          },
        },
        step(built, p, time, px) {
          // Houses go up one after another round the reactor, each rising from its footing.
          const nh = Math.max(2, HOUSES * ramp(p, 0.05, 0.65));
          for (let i = 0; i < HOUSES; i++) houseGrow.set(i, ramp(nh - i, 0, 1));
          windows.built.value = ramp(p, 0.35, 0.9);
          windows.update(time, px);
          postGrow(ramp(p, 0.22, 0.3));
          ringGrow(ramp(p, 0.28, 0.4));
          podGrow.forEach((g, i) => {
            g(ramp(p, 0.36 + i * 0.03, 0.44 + i * 0.03));
          });
          glassU.uCutCos.value = floor.uniforms.uCutCos.value;
          camera.getWorldPosition(glassU.uCam.value);
          ground.update(time, camera);
          // Relief scaled to this large a world, so the craters near the dome read.
          ground.uniforms.uBump.value = 25;
          glassU.uBuilt.value = built;
          loopRig?.step(p, time, px);
          leachRig?.step(p, time, px);
        },
        dispose() {
          floor.dispose();
          windows.dispose();
          ground.dispose();
          loopRig?.dispose();
          leachRig?.dispose();
        },
      };
    },
  };

  const b = builds[type]();
  const pose = shotPath(T, b.shots);
  // The robots at the front: welding sparks that flicker as they work, gone once the hull is whole.
  const drones = makeDots(ctx, {
    positions: new Float32Array(DRONES * 3),
    born: new Float32Array(DRONES),
    colour: "#ffe2b8",
    colourB: accent,
    size: type === "ship" ? 0.012 : 0.02,
    minPx: 1.5,
    maxPx: 5,
    gain: 1.8,
    twinkle: 0.7,
  });
  b.front.parent.add(drones.points);
  const dv = new T.Vector3();
  let angle = 0;
  let last = 0;
  const size = new T.Vector2();
  const cutCos = type === "sphere" ? 0.72 : type === "dome" ? 0.5 : 0.55;
  return {
    view: pose(0),
    beats: storyBeats(ctx),
    pose,
    update(time, _dt, p) {
      camera.getWorldPosition(mirrorU.uCam.value);
      placeEarth();
      earth.update(time * 0.3, camera);
      // The hull goes up section by section; it spins up to gravity only once it is whole. Until
      // then it turns very slowly, as a craft under construction rolls to share out the Sun's heat.
      const built = mix(0.07, 1, ramp(p, 0, 0.5));
      // A cast hull's form spins at its working rate from the first pour: the spin is what casts it.
      const omega = slag ? spin * 0.45 : Math.max(0.012, spin * 0.45 * ramp(p, 0.45, 0.75));
      angle += omega * Math.max(0, time - last);
      last = time;
      b.spinner.rotation.y = angle;
      const open = ramp(p, 0.15, 0.42);
      const lights = ramp(p, 0.45, 0.9);
      const g = green * mix(0.03, 1, ramp(p, 0.25, 0.9));
      for (const sh of b.shells) {
        sh.uniforms.uTime.value = time;
        sh.uniforms.uGreen.value = g;
        sh.uniforms.uLights.value = lights;
        sh.uniforms.uCutCos.value = open > 0 ? mix(1, cutCos, open) : 2;
        // The last pour cools once the hull is whole.
        sh.uniforms.uSlag.value = slag ? 1 - ramp(p, 0.5, 0.66) : 0;
        sh.aim(cutWorld, camera);
      }
      const px = pixelScale(ctx, size);
      b.step(built, p, time, px);
      const working = 1 - ramp(built, 0.95, 1);
      for (let j = 0; j < DRONES; j++) {
        b.front.at(j, time, built, dv);
        drones.move(j, dv.x, dv.y, dv.z);
        drones.setOn(j, working);
      }
      drones.update(time, px);
    },
    dispose() {
      sky.dispose();
      earth.dispose();
      drones.dispose();
      b.dispose();
      bag.dispose();
    },
  };
};

export default habitat;
