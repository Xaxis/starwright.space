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
  ladder: z.strictObject({
    at: z.number().int().min(0).max(7).optional(),
    /** A gold thread of capital climbing through the rungs. */
    thread: z.boolean().optional(),
  }),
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
    /** A faint bright veil high over the day side, sunlight glancing off it; 1 is the most drawn. */
    veil: share.optional(),
    /** Marked sites and what links them: archive (a vault in the Arctic ice, copies spreading to
     * sites round the world and one beamed toward the Moon) or dawn (three desert data centres,
     * each lighting as dawn reaches it while the Earth turns once under a camera held to the Sun). */
    sites: z.enum(["archive", "dawn"]).optional(),
    /** What the camera looks at first; villages is central Africa at night, where most of the new
     * lights arrive. */
    look: z
      .enum(["deserts", "oceans", "cities", "poles", "forests", "farms", "coasts", "villages"])
      .optional(),
    /** What the story does over the look: offload (heavy work leaving each city for the ring in
     * orbit, the city's heat dimming as it goes), shares (each country's share of the heat budget
     * lit in turn), traffic (streets moving on power from the grid), storm (a solar storm's aurora
     * spreading from both poles while the grid's lights hold), corridors (protected patches
     * lighting one by one and joining into corridors), spine (one cold line along a sea floor,
     * then a ring of them linking the continents), capital (money flowing from finance centres to
     * the sunniest deserts ahead of their panels), fields (today's farmland as a patchwork, fields
     * retiring to forest and grass as the green share grows, those left deepening as yields rise). */
    act: z
      .enum(["offload", "shares", "traffic", "storm", "corridors", "spine", "capital", "fields"])
      .optional(),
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
    /** What the story opens close on, in place of the first unit, before it pulls back: robots
     * joining a lattice strut by strut (assembly), a film line unrolling bright ribbons that are
     * cut and folded into collectors (film), a machine shop turning lunar metal and glass into
     * bearings and mirrors (shop), a free-flying factory sending its products home in capsules
     * that glow as they re-enter (factory), a tanker docking at a depot to fill a lander bound for
     * the Moon (dock), depots whose tanks fill a step as each quarter's contracts come due (fill),
     * a tug shuttling between a depot in low orbit and the Moon (shuttle), depots in orbit and on
     * the Moon trading propellant both ways (trade), every tracked object's orbit lit with the
     * most crowded altitudes glowing brightest (traffic), a tug catching a dead satellite and
     * dragging it down (capture), debris retired riskiest first under permits, the permitted
     * craft marked (permits), or a satellite in a laser mesh, its crosslinks to its neighbours lit
     * one by one and a beam down toward a ground station (crosslinks). */
    motif: z
      .enum([
        "assembly",
        "film",
        "shop",
        "factory",
        "dock",
        "fill",
        "shuttle",
        "trade",
        "traffic",
        "capture",
        "permits",
        "crosslinks",
      ])
      .optional(),
    /** The Moon at its true distance with a depot on it and the lanes out to it; the story ends
     * looking out along them from beyond the Earth. */
    moon: z.boolean().optional(),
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
    /** A crater at the south pole the story opens in, the Sun on its horizon and its floor in
     * permanent shadow: rovers drawing ice from the floor (ice), one rover's dome sealed over the
     * floor, frost building on its cold trap and a cable up to the sunlit rim (harvester), slim
     * masts on the rim catching the Sun and signalling rovers below (masts), a small robotic vault
     * in the floor (vault), or claims on the ridges and in the craters, lighting as they are filed
     * and fading when they lapse (claims). Or: oxygen plants on the rim of a polar crater, regolith
     * fed in and tanks filling (oxygen); a refinery on a sunlit plain, regolith in and ingots,
     * glass and oxygen tanks out (refinery); a base growing into a town of domes, farms and plants
     * that could carry on alone (settlement). */
    motif: z
      .enum(["ice", "harvester", "masts", "vault", "claims", "oxygen", "refinery", "settlement"])
      .optional(),
    /** With telescopes: the far end is a base on the far side instead of the dish, the relays
     * linking it to the pole and to a base on the near side. */
    farside: z.boolean().optional(),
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
    /** The story's subject: a clear cone of sunlight to Earth, cones to Venus, Earth and Mars, the
     * swarm's output shared out as power, failed collectors sailed home to Mercury's forges, or
     * petals unfolding as they leave Mercury and spiral out to their places, or the closed shell at
     * the limit, every collector glowing deep red, or the first ring growing as new collectors sail
     * out to it from Mercury (ring). */
    motif: z.enum(["cone", "cones", "dividend", "return", "petals", "limit", "ring"]).optional(),
  }),
  mercury: z.strictObject({
    mined: share.optional(),
    drivers: count(12).optional(),
    /** The story's subject: the crawler line at the dawn terminator, one magma lake cell close up,
     * the drivers' freight followed out from Mercury, mirror fields in the glare, the Sun on a
     * level horizon beyond them, or the first mines strung along the terminator, the camera on the
     * line between night and day (terminator). */
    motif: z.enum(["crawlers", "lake", "freight", "glare", "terminator"]).optional(),
  }),
  replicator: z.strictObject({
    unit: z.enum(["cube", "arm", "cell", "fab"]).optional(),
    generations: count(12).optional(),
    /** The share of its own parts each copy makes; the rest arrives from outside. */
    closure: share.optional(),
    /** Fab only: where the seed lands, the Moon (default) or a desert on Earth. */
    world: z.enum(["moon", "desert"]).optional(),
    /** key: each new copy stands dark until its key arrives from the register; term: each branch lit only while its licence is valid, renewed in turn; coupon: each lit copy sends its share of output home; container (cube only): each copy is a shipping container on a rural site, the first opening into its workshop, its sides folding down into decks, the next taking shape beside it; bench (fab): the story opens in a lab on Earth on the one-tonne bench loop casting its own frames, then the ten-tonne loop beside it, and over the pilot beat the lab gives way to the Moon, where the seed lands and the colony spreads. */
    motif: z.enum(["key", "term", "coupon", "container", "bench"]).optional(),
  }),
  reactor: z.strictObject({
    type: z.enum(["tokamak", "stellarator", "laser", "fission", "geothermal", "thermal"]),
    glow: share.optional(),
    /** Where the plant and its fleet stand: Earth's land (default), or Moon regolith under a black sky with the Earth low on the horizon. */
    world: z.enum(["earth", "moon"]).optional(),
    /** Thermal only: a salt bath with electrodes (default), a crucible under a mirror field and a vapour dome, a kiln of fused rock buried under soil and heated by a mirror, or a row of cathodes in one salt bath, each growing a different metal. */
    vessel: z.enum(["bath", "crucible", "kiln", "cathodes"]).optional(),
    /** Geothermal only: a well drilled to hot rock (default), or a branched probe in a magma margin wrapped in a growing shell of black glass. */
    bore: z.enum(["well", "magma"]).optional(),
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
    /** What happens beyond assembling: a protein chain folding into a shape the screen matches (fold), a folded protein closing round one ion while another passes it by (bind), a row of tips lifting hydrogen off a silicon surface in one pattern (etch), a superconductor's defects pinning magnetic flux lines (pin), protein chains crystallising and lining up as a fibre is drawn from a broth (spin), nanotubes growing from catalysts on a gas stream like kites and settling straight onto a moving tape (kite). */
    act: z.enum(["fold", "bind", "etch", "pin", "spin", "kite"]).optional(),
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
        "turbofan",
        "hall",
        "spool",
        "swing",
        "smelt",
        "cooker",
        "sequencer",
        "pendulum",
        "resonator",
        "wake",
        "lens",
        "focal",
        "bucket",
        "flake",
        "sentinel",
        "tow",
        "ballute",
        "burrow",
        "moisture",
        "ceiling",
        "film",
        "vent",
        "brine",
        "flow",
        "loom",
        "teach",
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
    /** grey: the sky under a dimmed Sun, a low deck, the Sun a pale smudge, flat dim light; night:
     * a night sky, each finished copy floodlit with lit windows. */
    sky: z.enum(["clear", "grey", "night"]).optional(),
    /** What the field replaces as it spreads. pasture (plain only): grazed pasture with its herds
     * recedes, the land behind turning back to meadow; furnace: blast furnaces and their smoke stand
     * where the field will go, going cold and coming down. */
    replaces: z.enum(["pasture", "furnace"]).optional(),
    /** Each finished copy sends its product down its row's pipe, a stream of food base running to the road. */
    pour: z.boolean().optional(),
    /** What stands beside the field and grows with it. turbine: a wind farm, the copies filling
     * faster when gusts turn its blades; panel: a solar field, the copies filling by day; pans: a
     * chain of evaporation pans beside a desalination plant, the brine thickening pan to pan, each
     * pan's mineral its own colour. */
    beside: z.enum(["turbine", "panel", "pans"]).optional(),
    /** Crushed basalt: dark strips under each panel row's drip edge, or rock spread over the fields around other units, laid as the field spreads. */
    rock: z.boolean().optional(),
    /** Crews at the build front, each worker with apprentices, more of them at work as the field grows. */
    crews: z.boolean().optional(),
    /** Every copy stands from the start, venting; the story fits each with capture and its plume clears. */
    retrofit: z.boolean().optional(),
    /** How the copies' lights run: each lit only while it runs a batch (batch); grow lights coming on
     * tray by tray as each tray goes in (trays); sunlight piped down glowing light guides from a roof
     * collector into every tray (piped). */
    lights: z.enum(["batch", "trays", "piped"]).optional(),
    /** The field grows in doublings, each a quick burst and then a pause, as the price ceiling steps down. */
    pace: z.enum(["doublings"]).optional(),
  }),
  network: z.strictObject({
    nodes: count(5000).optional(),
    clusters: count(40).optional(),
    links: share.optional(),
    pulses: share.optional(),
    shape: z.enum(["globe", "flat", "system"]).optional(),
    /** What the network carries and how it lights: data (the default), money, freight, care
     * between two kinds of node, an alert spreading from one place and answered, links upgraded
     * one by one, locked nodes opening, beacons ticking in step, results that pass or fail,
     * measurements from stations and satellites, or review clocks running down together (flat;
     * elsewhere data). beam: one beam from orbit lighting every receiver under it at once (globe);
     * relay: tanker bases on ocean islands, airliners on the routes between them, each met by a
     * tanker that flies alongside for a stretch (globe). delay: decisions flashing fast inside
     * each world and crossing slowly between them, each crossing as long as light takes (system);
     * mentor: a population there dim from the start, some lighting up as they are found, each
     * linked to a mentor, the links share setting how many are found and how many link to each
     * other; pipeline: a branching graph's stages lighting in turn, candidates ranked by
     * brightness, one path carried through to the result (tree); replicate: nodes that brighten a
     * step each time someone elsewhere confirms them; tasks: people and tasks as two kinds of
     * node, each person linked to a task, each task glowing once its work is checked. Globe only:
     * cities joined by lines laid on the ground, fast trains pulsing along them (rail); the Moon
     * beside the Earth, royalties flowing from it to one fund that pays every hub and each hub its
     * people (dividend). recycle: scrap flowing in steel grey from each city's people to its
     * refinery and new goods flowing back out; ages: people coloured by age, the older share
     * growing over the story, each person who turns old linked to a young one nearby they care
     * for and to a workplace. A motif that does not fit the shape or layout draws the plain web. */
    motif: z
      .enum([
        "data",
        "money",
        "freight",
        "care",
        "alert",
        "upgrade",
        "unlock",
        "ticks",
        "results",
        "sensing",
        "clocks",
        "beam",
        "relay",
        "delay",
        "mentor",
        "pipeline",
        "replicate",
        "tasks",
        "rail",
        "dividend",
        "recycle",
        "ages",
      ])
      .optional(),
    /** How the nodes are arranged: clusters (web, the default); flat only: one centre with the
     * rest around it (hub), two linked rings of seats (rings), a branching graph (tree), a board
     * (grid); orbits: objects on their own orbits round the Sun (system) or satellites round the
     * Earth (globe); system only: a swarm of collectors near the Sun (swarm). A layout that does
     * not fit the shape draws web. */
    layout: z.enum(["web", "hub", "rings", "tree", "grid", "orbits", "swarm"]).optional(),
  }),
  cell: z.strictObject({
    type: z.enum(["microbe", "plant", "animal", "algae", "neuron"]),
    organelles: share.optional(),
    divide: z.boolean().optional(),
    glow: share.optional(),
    /** What the cell is shown doing: an aged cell restored (restore) or stepped back in pulses (reprogram), particle strikes and their DNA breaks repaired (repair), microbes leaching metal from a rock grain (leach), a synthetic chromosome assembling in an empty cell (assemble), carboxysome shells forming in a chloroplast (shells), muscle cells lining up and fusing into long fibres with many nuclei while fat cells fill with droplets (fuse), cells growing in rows along fine hollow fibres that carry their food (fibres). */
    act: z
      .enum(["restore", "reprogram", "repair", "leach", "assemble", "shells", "fuse", "fibres"])
      .optional(),
  }),
  habitat: z.strictObject({
    type: z.enum(["cylinder", "torus", "dome", "sphere", "ship"]),
    spin: share.optional(),
    green: share.optional(),
    /** Dome or cylinder: water and air loops cycling through it, closing over the story, the make-up
     * water thinning to a trickle. */
    loops: z.boolean().optional(),
    /** The hull is cast as it is built: molten slag glowing at the front, the form spinning at its
     * working rate from the first pour. */
    slag: z.boolean().optional(),
    /** What the story shows beyond the build: torus only, the hub's docking ring with a return
     * ship always waiting at one berth (dock) or its neighbourhoods linked to the councils they
     * run (councils) or the ring built of separate greenhouse modules, crops under grow light
     * pressed to the outer floor (greenhouse); cylinder only, cast-rock shielding stopping cosmic
     * rays (shield); dome only, a regolith reactor beside the recycler, regolith fed in from
     * outside, waste, plants and reactor trading water, gas and metal round one loop, the metal
     * stacking up as ingots (regolith). */
    motif: z.enum(["dock", "councils", "shield", "greenhouse", "regolith"]).optional(),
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
    /** Mass driver only: what it throws: slugs of rock (rock, the default), glass flakes that
     * glint as they stream sunward toward the point between Earth and Sun (glass), or
     * iron-jacketed slugs, one every few seconds (iron). */
    payload: z.enum(["rock", "glass", "iron"]).optional(),
  }),
  compute: z.strictObject({
    kind: z.enum(["datacentre", "wafer", "swarm", "quantum", "optical"]),
    racks: count(5000).optional(),
    radiators: share.optional(),
    orbit: z.boolean().optional(),
    /** Datacentre only: every hall's output passes a checkpoint before it leaves for the world. */
    checkpoint: z.boolean().optional(),
    /** What the scene acts out beyond its kind. Optical: two fans of laser stripes crossing on a
     * detector array, the wells filling before each readout (fans). Quantum: a few glass fibres carry
     * the control pulses down where coax bundles ran (fibre). Wafer: one wafer carried through a
     * chain of sealed chambers, each beam writing as it passes (chain), or transistors drawn layer by
     * layer on a square sheet of glass (glass), or in orbit, a compute wafer at 600 K on its own
     * small radiator beside a cool module whose radiator is about eleven times larger (hot). Swarm:
     * compute satellites, a bus with solar wings to the Sun and radiators edge-on, in place of
     * leaves (satellites). */
    act: z.enum(["fans", "fibre", "chain", "glass", "hot", "satellites"]).optional(),
  }),
} satisfies Record<SceneKind, z.ZodType>;

export function sceneProblems(kind: SceneKind, params: unknown): string[] {
  const r = SCENE_PARAMS[kind].safeParse(params);
  return r.success
    ? []
    : r.error.issues.map((i) => `scene.params.${i.path.join(".")}: ${i.message}`);
}
