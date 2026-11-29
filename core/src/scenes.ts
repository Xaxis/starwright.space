/**
 * What each 3D scene kind accepts. Data picks a kind and sets these knobs; web/components/scene/kinds
 * draws them. Every kind also tells a story along its progress, 0 to 1: a capability's scene grows
 * from what exists today to its target, and an invention's through the phases of its path, from the
 * bench to civilization scale. Shares are 0 to 1; a number may also be "{id}", a model value.
 */
import { z } from "zod";
import type { SceneKind } from "./schema.ts";

const share = z.union([z.number().min(0).max(1), z.string().regex(/^\{[a-z0-9-]+\}$/)]);
const count = (max: number) => z.number().int().min(1).max(max);

export const SCENE_PARAMS = {
  ladder: z.strictObject({ at: z.number().int().min(0).max(7).optional() }),
  globe: z.strictObject({
    solar: share.optional(),
    grid: share.optional(),
    lights: share.optional(),
    /** Ice, forests and farms restored or grown; 1 is the most the scene draws. */
    ice: share.optional(),
    green: share.optional(),
    /** A ring of industry in orbit, seen from the ground. */
    rings: share.optional(),
    /** Reef shallows on tropical coasts, bleached today; the share alive again by the end. */
    reefs: share.optional(),
    /** Plants on desert coasts piping water inland to farms that turn green; 1 is every site. */
    desal: share.optional(),
    /** Ships on the main sea lanes; the share whose smoky wakes have turned clean by the end. */
    ships: share.optional(),
    /** Each city's waste heat as a glow, deep red to white, with flux towers; the share measured. */
    heat: share.optional(),
    /** What the camera looks at first. */
    look: z.enum(["deserts", "oceans", "cities", "poles", "forests", "farms", "coasts"]).optional(),
  }),
  orbit: z.strictObject({
    stations: share.optional(),
    collectors: share.optional(),
    radiators: share.optional(),
    beams: z.boolean().optional(),
    elevator: z.boolean().optional(),
    depots: share.optional(),
    /** How crowded low orbit starts with dead satellites, stages and fragments; the story clears
     * it, the pieces dragged down to burn up. */
    debris: share.optional(),
  }),
  moon: z.strictObject({
    bases: share.optional(),
    mines: share.optional(),
    driver: z.boolean().optional(),
    domes: share.optional(),
    telescopes: z.boolean().optional(),
    /** Ride a near-side base into the lunar night: the terminator sweeps across, its mirrors fold
     * and its heat stores glow. */
    night: z.boolean().optional(),
  }),
  swarm: z.strictObject({
    built: share.optional(),
    radiusAu: z.number().min(0.1).max(2).optional(),
    mercury: z.boolean().optional(),
    /** The collector the story opens on: a flat film, or a leaf whose dish folds light onto a hot core. */
    collector: z.enum(["film", "leaf"]).optional(),
    /** Draws the computers' cold outer shell at the radius where it radiates at this temperature, in kelvin. */
    coldK: z.number().min(120).max(400).optional(),
    /** Inside Earth's orbit: the planets move at their true rates and the Daylight Lane turns with Earth. */
    lane: z.boolean().optional(),
    /** Concentric layers, each collector on its own track, trimming its orbit with light. */
    shells: count(6).optional(),
  }),
  mercury: z.strictObject({ mined: share.optional(), drivers: count(12).optional() }),
  replicator: z.strictObject({
    unit: z.enum(["cube", "arm", "cell", "fab"]).optional(),
    generations: count(12).optional(),
    /** The share of its own parts each copy makes; the rest arrives from outside. */
    closure: share.optional(),
  }),
  reactor: z.strictObject({
    type: z.enum(["tokamak", "stellarator", "laser", "fission", "geothermal", "thermal"]),
    glow: share.optional(),
    /** Where the plant and its fleet stand: Earth's land (default), or Moon regolith under a black sky with the Earth low on the horizon. */
    world: z.enum(["earth", "moon"]).optional(),
    /** Thermal only: a salt bath with electrodes (default), a crucible under a mirror field and a vapour dome, or a kiln of fused rock buried under soil and heated by a mirror. */
    vessel: z.enum(["bath", "crucible", "kiln"]).optional(),
  }),
  lattice: z.strictObject({
    structure: z.enum([
      "nanotube",
      "graphene",
      "diamond",
      "metal",
      "perovskite",
      "silicate",
      "glass",
      "polymer",
      "protein",
      "ice",
    ]),
    defects: share.optional(),
  }),
  machine: z.strictObject({
    shape: z.enum([
      "turbine",
      "chip",
      "motor",
      "engine",
      "panel",
      "battery",
      "arm",
      "printer",
      "tether",
      "electrolyser",
      "membrane",
      "telescope",
      "antenna",
      "drone",
      "vehicle",
      "sail",
    ]),
    spin: share.optional(),
    /** What the machine does in its story beyond its base shape; each value belongs to one shape, and a record without it draws the shape's own story. */
    act: z
      .enum([
        "dna",
        "vials",
        "frame",
        "glint",
        "ribbon",
        "freight",
        "test",
        "mirror",
        "fence",
        "relay",
        "sorbent",
        "rebuild",
        "protein",
        "cracker",
        "reader",
        "glass",
        "lathe",
        "coil",
      ])
      .optional(),
  }),
  field: z.strictObject({
    unit: z.enum([
      "panel",
      "mirror",
      "turbine",
      "greenhouse",
      "tank",
      "fab",
      "rack",
      "house",
      "tower",
      "well",
      "farm",
      "kelp",
    ]),
    count: count(20000).optional(),
    terrain: z.enum(["desert", "sea", "plain", "ice", "regolith", "city"]).optional(),
    /** The sky under a dimmed Sun: a low grey deck, the Sun a pale smudge, flat dim light. */
    sky: z.enum(["clear", "grey"]).optional(),
    /** Plain only: grazed pasture with its herds recedes as the field spreads, the land behind it turning back to meadow. */
    replaces: z.enum(["pasture"]).optional(),
    /** Each finished copy sends its product down its row's pipe, a stream of food base running to the road. */
    pour: z.boolean().optional(),
    /** A wind farm stands behind the field and grows with it; when gusts turn its blades faster the copies fill faster. */
    beside: z.enum(["turbine"]).optional(),
  }),
  network: z.strictObject({
    nodes: count(5000).optional(),
    clusters: count(40).optional(),
    links: share.optional(),
    pulses: share.optional(),
    shape: z.enum(["globe", "flat", "system"]).optional(),
  }),
  cell: z.strictObject({
    type: z.enum(["microbe", "plant", "animal", "algae", "neuron"]),
    organelles: share.optional(),
    divide: z.boolean().optional(),
    glow: share.optional(),
  }),
  habitat: z.strictObject({
    type: z.enum(["cylinder", "torus", "dome", "sphere", "ship"]),
    spin: share.optional(),
    green: share.optional(),
    /** Dome only: water and air loops cycling through it, closing over the story, the make-up
     * water thinning to a trickle. */
    loops: z.boolean().optional(),
    /** The hull is cast as it is built: molten slag glowing at the front, the form spinning at its
     * working rate from the first pour. */
    slag: z.boolean().optional(),
  }),
  launch: z.strictObject({
    method: z.enum(["rocket", "mass-driver", "tether", "elevator", "loop", "sail"]),
    cadence: share.optional(),
    world: z.enum(["earth", "moon", "mercury", "asteroid"]).optional(),
    /** Rockets only: each climbs on a microwave beam from an antenna field beside the pads. */
    beam: z.boolean().optional(),
    /** Rockets only: interceptors climb to an incoming body far out, each hit walking its predicted track further off the Earth. */
    target: z.boolean().optional(),
    /** Rockets only: each booster flies back after staging and lands on its pad. */
    land: z.boolean().optional(),
  }),
  compute: z.strictObject({
    kind: z.enum(["datacentre", "wafer", "swarm", "quantum", "optical"]),
    racks: count(5000).optional(),
    radiators: share.optional(),
    orbit: z.boolean().optional(),
  }),
} satisfies Record<SceneKind, z.ZodType>;

export function sceneProblems(kind: SceneKind, params: unknown): string[] {
  const r = SCENE_PARAMS[kind].safeParse(params);
  return r.success
    ? []
    : r.error.issues.map((i) => `scene.params.${i.path.join(".")}: ${i.message}`);
}
