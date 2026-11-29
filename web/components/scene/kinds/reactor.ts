/**
 * A power source from first light to a fleet. The story starts close on the machine, cold, its
 * field or beams or drill just coming alive; it lights (a tokamak's or stellarator's plasma, a laser
 * shot igniting its target, a fission core going critical in Cherenkov blue, water running through
 * rock hot enough to glow, a vessel of melt heating to white), then the camera pulls back to the
 * plant built round it and rises over the land as copies spread and the grid joins them.
 *
 * On the Moon (world moon) the site is grey regolith under a black sky with the Earth low over the
 * horizon, and a thermal plant takes its heat from the Sun: a crucible fed by a field of mirrors,
 * or a kiln of fused rock under a blanket of soil that a mirror charges by day and that glows on
 * through the night. A salt bath can be split into a row of compartments, each cathode growing its
 * own metal (vessel cathodes); a geothermal well can be a branched probe in a magma body, a shell of
 * black glass growing round it (bore magma).
 *
 * Units: the machine is about 2 across at the origin; the fleet spreads over some 3,500.
 * Progress: ignition by 0.3, the plant to 0.6, the fleet to 1. Glow scales how bright it burns.
 */
import {
  Bin,
  flight,
  lin,
  makeBackdrop,
  pixelScale,
  ramp,
  type Shot,
  share,
  storyBeats,
} from "../lib/matter/common.ts";
import { makeSite } from "../lib/matter/plant.ts";
import { type Bore, makeMachine, type ReactorType, type Vessel } from "../lib/matter/reactors.ts";
import { makeGroundSky, makeSkyEarth, SKIES } from "../lib/systems/sky.ts";
import type { Kind } from "../types.ts";

const TYPES: ReactorType[] = [
  "tokamak",
  "stellarator",
  "laser",
  "fission",
  "geothermal",
  "thermal",
];
const VESSELS: Vessel[] = ["bath", "crucible", "kiln", "cathodes"];
/** Toward the key light every matter material is lit from (LIGHT in common.ts): the Sun here. */
const SUN: [number, number, number] = [-0.45, 0.8, 0.55];
const SUN_LEN = Math.hypot(...SUN);

const reactor: Kind = (ctx) => {
  const T = ctx.three;
  const bin = new Bin();
  const { scene, camera } = ctx;
  const type = (
    TYPES.includes(ctx.params.type as ReactorType) ? ctx.params.type : "tokamak"
  ) as ReactorType;
  const glow = share(ctx.params.glow, 0.8);
  const moon = ctx.params.world === "moon";
  const vessel = (
    type === "thermal" && VESSELS.includes(ctx.params.vessel as Vessel) ? ctx.params.vessel : "bath"
  ) as Vessel;
  const bore: Bore = type === "geothermal" && ctx.params.bore === "magma" ? "magma" : "well";
  const sun = SUN.map((x) => x / SUN_LEN) as [number, number, number];
  // A kiln's site goes from day into the lunar night; everything else stays as it starts.
  const day = { value: 1 };

  // The sky: a night haze on Earth; on the Moon, black and starry, its Sun where the key light is.
  const back = moon
    ? undefined
    : makeBackdrop(ctx, bin, { top: "#0a1020", bottom: "#05070d", haze: ctx.colour, amount: 0.04 });
  if (back) scene.add(back.mesh);
  const sky = moon
    ? makeGroundSky(ctx, {
        ...(SKIES.regolith as NonNullable<typeof SKIES.regolith>),
        sunAz: Math.atan2(sun[2], sun[0]),
        sunEl: Math.asin(sun[1]),
      })
    : undefined;
  if (sky) scene.add(sky.mesh);
  // The Earth low over the horizon, where the camera looks through the story.
  const earth = sky ? makeSkyEarth(ctx, sky, 4.75, 0.05) : undefined;
  if (earth) scene.add(earth.group);
  const machine = makeMachine(ctx, bin, type, glow, { vessel, bore, sun, day });
  scene.add(machine.group);
  const geo = type === "geothermal";
  const site = makeSite(ctx, bin, {
    floor: machine.floor,
    // On the Moon there is no hall round the machine: a crucible's mirrors need the open sky.
    hall: geo || moon ? 0 : machine.radius * 1.7,
    tower: !moon && type !== "geothermal" && type !== "thermal",
    core: machine.core,
    xray: geo ? [0, 3, 9] : undefined,
    moon,
    day,
  });
  scene.add(site.group);
  // A faint light of the machine's own colour on the floor under it once it burns.
  const pool = new T.Mesh(
    bin.add(new T.CircleGeometry(machine.radius * 2.2, 48)),
    bin.add(
      new T.MeshBasicMaterial({
        color: lin(ctx, machine.core, 0.08),
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = machine.floor + 0.004;
  if (!geo) scene.add(pool);
  const poolK = 0.25;

  // The camera: close on the machine, closer as it lights, back to the plant, up over the fleet.
  // Its last leg follows: the view turns to the fleet only as fast as it backs away, so the plant
  // sinks down the frame and the reader keeps it while the first copies rise round it.
  const r = machine.radius;
  const f = machine.floor;
  // On the Moon the camera stays lower, so the black sky and the Earth stay in the frame.
  const shots: Shot[] = geo
    ? [
        { at: 0, d: 10.5, target: [0, -1.6, 0], az: 1.25, el: 0.3 },
        { at: 0.3, d: 9.5, target: [0, -1.9, 0], az: 1.1, el: 0.24 },
        { at: 0.6, d: 30, target: [0, -1, -3], az: 1.0, el: 0.4 },
        { at: 1, d: 1900, target: [0, 0, -500], az: 1.2, el: 0.36, follow: true },
      ]
    : moon
      ? [
          { at: 0, d: r * 3.3, target: [0, machine.centre, 0], az: 1.25, el: 0.2 },
          { at: 0.3, d: r * 3.0, target: [0, machine.centre, 0], az: 1.45, el: 0.17 },
          { at: 0.6, d: r * 18, target: [r * 0.6, f + r * 1.5, -r * 1.5], az: 1.75, el: 0.22 },
          { at: 1, d: 1900, target: [0, f, -400], az: 1.95, el: 0.25, follow: true },
        ]
      : [
          { at: 0, d: r * 3.3, target: [0, machine.centre, 0], az: 1.1, el: 0.32 },
          { at: 0.3, d: r * 3.0, target: [0, machine.centre, 0], az: 1.45, el: 0.26 },
          { at: 0.6, d: r * 18, target: [r * 0.6, f + r * 1.5, -r * 1.5], az: 1.85, el: 0.42 },
          { at: 1, d: 1900, target: [0, f, -400], az: 2.2, el: 0.36, follow: true },
        ];
  const pose = flight(T, shots);
  const beats = storyBeats(ctx);
  const px = new T.Vector2();

  return {
    view: pose(0),
    beats,
    pose,
    update(time, _dt, p) {
      const pixels = pixelScale(ctx, px);
      if (back) (back.uniforms.uTime as { value: number }).value = time;
      sky?.update(camera, time);
      earth?.update(time, camera);
      // Night falls on the kiln once it is charged (the mirror stops with the Sun); earthshine
      // keeps a quarter of the light.
      day.value = vessel === "kiln" ? 1 - 0.75 * ramp(p, 0.24, 0.4) : 1;
      const heat = geo ? ramp(p, 0.14, 0.32) : ramp(p, 0.03, 0.28);
      machine.update(time, heat, p, pixels);
      (pool.material as InstanceType<typeof T.MeshBasicMaterial>).opacity = heat * glow * poolK;
      site.update(time, ramp(p, 0.33, 0.58), ramp(p, 0.6, 0.98), pixels, camera.position.length());
    },
    dispose() {
      earth?.dispose();
      sky?.dispose();
      bin.dispose();
    },
  };
};

export default reactor;
