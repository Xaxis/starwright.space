/**
 * A clean-air ceiling in place of the solar table (act ceiling): the corner of a classroom or
 * office, its ceiling a grid of tiles, one of them a far-UVC tile. The room fills with a haze of
 * airborne motes rising from round the table where people sit. The tile comes on, glowing faintly
 * violet, and each mote that drifts up into the reach of its light flickers and is gone; as the
 * story runs the haze thins until the air below it is clear. The light that cleans the air is
 * invisible far ultraviolet, so the faint cone below the tile marks where it reaches, not a glow
 * anyone would see. The fleet is a hall of such ceilings, every tile glowing over its table.
 *
 * The ceiling and the walls are drawn from their inner side only, so once the camera rises above
 * the ceiling for the far shots it looks down through them into the rooms.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

/** The ceiling's height, half the room's width, and the tile's size and centre. */
const H = 2.7;
const S = 1.8;
const TILE = 0.6;
const TX = 0.3;
const TZ = 0.3;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function ceiling(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const clock = phase();
  const solo = <O extends THREE.Object3D>(o: O) => {
    kit.solo(o);
    o.userData.noGhost = true;
    return o;
  };

  // The ceiling: one plane facing down, its tiles and the grid that holds them painted on.
  const grid = kit.canvas(512, 512, (g) => {
    g.fillStyle = "#d8d6d0";
    g.fillRect(0, 0, 512, 512);
    const n = (2 * S) / TILE;
    const c = 512 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        // Mineral tiles have a faint speckle; each is a shade apart from its neighbours.
        const v = 206 + Math.floor(kit.rand() * 14);
        g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
        g.fillRect(i * c + 3, j * c + 3, c - 6, c - 6);
        for (let k = 0; k < 60; k++) {
          g.fillStyle = "rgba(120,118,110,0.35)";
          g.fillRect(i * c + 3 + kit.rand() * (c - 6), j * c + 3 + kit.rand() * (c - 6), 1.5, 1.5);
        }
      }
    g.fillStyle = "#9a9ca0";
    for (let i = 0; i <= n; i++) {
      g.fillRect(i * c - 3, 0, 6, 512);
      g.fillRect(0, i * c - 3, 512, 6);
    }
  });
  const ceilMat = kit.std({ map: grid, roughness: 0.92 });
  const ceil = kit.mesh(new T.PlaneGeometry(2 * S, 2 * S).rotateX(Math.PI / 2), ceilMat, root, [
    0,
    H,
    0,
  ]);
  kit.part(ceil, [0, 0.6, 0], [0, 0, 0], 0);

  // The far-UVC tile: a shallow housing set into the grid, its face a faint violet diffuser.
  const tile = kit.group(root, [TX, H, TZ]);
  kit.mesh(kit.box(TILE - 0.02, 0.06, TILE - 0.02, 0.01), m.alu, tile, [0, 0.0, 0]);
  const faceTex = kit.canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 70);
    r.addColorStop(0, "#ffffff");
    r.addColorStop(1, "#7a7a88");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    // The diffuser's fine louvres.
    g.fillStyle = "rgba(40,40,60,0.35)";
    for (let i = 8; i < 128; i += 10) g.fillRect(i, 6, 2, 116);
  });
  const faceMat = kit.std({
    map: faceTex,
    color: "#c9c4d8",
    emissive: "#8f63ff",
    emissiveMap: faceTex,
    emissiveIntensity: 0,
    roughness: 0.5,
  });
  kit.mesh(
    new T.PlaneGeometry(TILE - 0.1, TILE - 0.1).rotateX(Math.PI / 2),
    faceMat,
    tile,
    [0, -0.036, 0],
  );
  kit.part(tile, [0, 0.7, 0], [0, 0.6, 0], 2);

  // Where the light reaches: a faint violet cone, brightest at the tile, gone by head height.
  const fall = kit.canvas(
    8,
    128,
    (g) => {
      const l = g.createLinearGradient(0, 0, 0, 128);
      l.addColorStop(0, "#ffffff");
      l.addColorStop(0.5, "#5a5a5a");
      l.addColorStop(1, "#000000");
      g.fillStyle = l;
      g.fillRect(0, 0, 8, 128);
    },
    false,
  );
  const coneMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#8a5cff",
      alphaMap: fall,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const CONE = 1.5;
  kit.mesh(kit.cyl(TILE * 0.45, 1.8, CONE, 40, true), coneMat, root, [
    TX,
    H - 0.04 - CONE / 2,
    TZ,
  ]).userData.noGhost = true;
  const halo = kit.glow(new T.Color("#9a70ff"), 1.1, root, [TX, H - 0.08, TZ], 0);
  halo.userData.noGhost = true;

  // Two walls make the corner: a back wall with a whiteboard, a side wall with a door. Only the
  // close shots need them, so they stay out of the fleet and fade as the hall opens up.
  const wallMat = kit.std({ color: "#c9c6bf", roughness: 0.9, transparent: true, opacity: 1 });
  const trimMat = kit.std({ color: "#4a4d55", roughness: 0.7, transparent: true, opacity: 1 });
  const walls = solo(kit.group(root));
  const back = kit.group(walls, [0, 0, -S]);
  kit.mesh(new T.PlaneGeometry(2 * S, H), wallMat, back, [0, H / 2, 0]);
  kit.mesh(kit.box(2 * S, 0.1, 0.02), trimMat, back, [0, 0.05, 0.01]);
  kit.mesh(kit.box(1.5, 0.85, 0.03), trimMat, back, [0.3, 1.55, 0.02]);
  const boardMat = kit.std({ color: "#f4f4f0", roughness: 0.3, transparent: true, opacity: 1 });
  kit.mesh(kit.box(1.42, 0.77, 0.02), boardMat, back, [0.3, 1.55, 0.04]);
  const side = kit.group(walls, [-S, 0, 0], [0, Math.PI / 2, 0]);
  kit.mesh(new T.PlaneGeometry(2 * S, H), wallMat, side, [0, H / 2, 0]);
  kit.mesh(kit.box(2 * S, 0.1, 0.02), trimMat, side, [0, 0.05, 0.01]);
  kit.mesh(kit.box(0.95, 2.1, 0.03), trimMat, side, [-0.9, 1.05, 0.02]);
  for (const o of walls.children) for (const c of o.children) solo(c);
  kit.part(back, [0, 0, -0.6], [0, 0, 0], 1);
  kit.part(side, [-0.6, 0, 0], [0, 0, 0], 1.2);

  // The table and its chairs, where the people whose breath fills the air would sit.
  const wood = kit.std({ color: "#9b7550", roughness: 0.6 });
  const seat = kit.std({ color: "#39404c", roughness: 0.7 });
  const table = kit.group(root, [TX, 0, TZ]);
  kit.mesh(kit.box(1.5, 0.05, 0.85, 0.01), wood, table, [0, 0.74, 0]);
  for (const [x, z] of [
    [-0.68, -0.36],
    [0.68, -0.36],
    [-0.68, 0.36],
    [0.68, 0.36],
  ] as [number, number][])
    kit.mesh(kit.box(0.05, 0.72, 0.05), m.dark, table, [x, 0.36, z]);
  kit.part(table, [0, 0.8, 0], [0, 0.4, 0], 3);
  const chairs = kit.group(root, [TX, 0, TZ]);
  for (const [x, z, a] of [
    [-0.4, -0.7, 0],
    [0.4, -0.7, 0],
    [-0.4, 0.7, Math.PI],
    [0.4, 0.7, Math.PI],
  ] as [number, number, number][]) {
    const c = kit.group(chairs, [x, 0, z], [0, a, 0]);
    kit.mesh(kit.box(0.42, 0.05, 0.4, 0.01), seat, c, [0, 0.45, 0]);
    kit.mesh(kit.box(0.42, 0.45, 0.04, 0.01), seat, c, [0, 0.7, -0.19]);
    for (const [lx, lz] of [
      [-0.18, -0.17],
      [0.18, -0.17],
      [-0.18, 0.17],
      [0.18, 0.17],
    ] as [number, number][])
      kit.mesh(kit.box(0.03, 0.44, 0.03), m.dark, c, [lx, 0.22, lz]);
  }
  kit.part(chairs, [0.3, 0.6, 0.5], [0, -0.5, 0], 3.6);
  kit.shadow(1.1, 0.8, root, [TX, 0.005, TZ], 0.5);

  // The haze: motes rising from round the table, and a few soft clouds of it.
  const N = kit.count(240, 90);
  const motes = solo(
    kit.keep(
      new T.InstancedMesh(
        kit.keep(new T.SphereGeometry(1, 6, 4)),
        kit.keep(
          new T.MeshBasicMaterial({
            color: "#ffffff",
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
          }),
        ),
        N,
      ),
    ),
  );
  motes.frustumCulled = false;
  root.add(motes);
  const seeds = Array.from({ length: N }, () => [
    kit.rand(),
    kit.rand(),
    kit.rand(),
    kit.rand(),
    kit.rand(),
  ]);
  const clouds = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2;
    const s = kit.glow(
      new T.Color("#b9c0cc"),
      1.6 + 0.3 * (i % 3),
      root,
      [TX + Math.cos(a) * 0.9, 1.2 + 0.25 * (i % 3), TZ + Math.sin(a) * 0.8],
      0,
    );
    return solo(s);
  });
  const grey = new T.Color("#c8ced8");
  const violet = new T.Color("#b48cff");
  const col = new T.Color();
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const v = new T.Vector3();
  const sc = new T.Vector3();

  return {
    root,
    size: 2.6,
    centre: [0.1, 1.3, 0.1],
    setting: "floor",
    look: [0.5, 0.02],
    lookFar: 0.36,
    layout: { kind: "grid", spacing: [2 * S, 2 * S], count: 360, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      // The tile comes on as the room is finished, and stays on.
      const on = ramp(p, 0.2, 0.34) * kit.fade;
      faceMat.emissiveIntensity = 0.9 * on;
      coneMat.opacity = 0.07 * on;
      halo.material.opacity = 0.22 * on;

      // The share of the haze still in the air: it thins once the light is on.
      const left = 1 - 0.9 * ramp(p, 0.3, 0.8);
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i] as (typeof clouds)[number];
        c.material.opacity = 0.05 * left * (0.8 + 0.2 * Math.sin(time * 0.3 + i * 1.7));
      }

      // Each mote rises from head height near the table toward the ceiling on a lazy, curling
      // path. In the light's reach it flickers violet and is gone; motes leave the room as the air
      // clears, the last ones first.
      const c = clock(time, 0.05 + 0.05 * run) + 1.5 * p;
      const shown = left * N;
      for (let i = 0; i < N; i++) {
        const [a, b, d, e, f] = seeds[i] as number[];
        const u = mod(c * (0.7 + 0.6 * (e as number)) + (a as number), 1);
        const y = 0.95 + u * (H - 1.0);
        const r0 = 0.2 + 1.1 * (b as number);
        const t0 = (d as number) * Math.PI * 2;
        const x = TX + Math.cos(t0) * r0 + 0.22 * Math.sin(u * 4 + (f as number) * 6);
        const z = TZ + Math.sin(t0) * r0 * 0.8 + 0.22 * Math.cos(u * 3.3 + (e as number) * 6);
        // Every mote rises within the cone's footprint, so how far it has risen into the light
        // says how much of it is left; it only ever rises, so a mote once gone stays gone.
        const gone = ramp(ramp(y, H - 1.45, H - 0.55) * on, 0.15, 0.75);
        const flick = (gone * (1 - gone)) ** 0.5 * 2;
        const life = ramp(u, 0, 0.12) * (1 - ramp(u, 0.86, 1));
        const here = Math.min(1, Math.max(0, shown - i + 1) / 10) * life;
        col
          .copy(grey)
          .multiplyScalar(0.55 * (1 - gone))
          .lerp(violet, 0.6 * flick);
        col.multiplyScalar(here * kit.fade);
        motes.setColorAt(i, col);
        sc.setScalar(Math.max(1e-4, (0.016 + 0.014 * (f as number)) * (here > 0.002 ? 1 : 0)));
        motes.setMatrixAt(i, mm.compose(v.set(x, y, z), q, sc));
      }
      motes.instanceMatrix.needsUpdate = true;
      if (motes.instanceColor) motes.instanceColor.needsUpdate = true;

      // The walls give way to the hall as the copies spread, slowly: they fill much of the frame.
      const wall = 1 - ramp(p, 0.46, 0.76);
      wallMat.opacity = wall;
      trimMat.opacity = wall;
      boardMat.opacity = wall;
      walls.visible = wall > 0.002;
    },
  };
}
