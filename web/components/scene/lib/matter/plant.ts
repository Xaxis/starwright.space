/**
 * Where a reactor goes once it works: the ground at night, a power plant built round the machine
 * (a glass hall, a turbine hall with its windows lit, a cooling tower and its plume), and then a
 * fleet of plants spreading over the land, their cores glowing and the grid between them lighting
 * up as each one joins. On the Moon the ground is cratered grey regolith in sunlight with no air to
 * haze it; there is no water to cool with, so the plants shed their heat from radiator panels, and
 * no towns grow up beside them.
 */
import type * as THREE from "three";
import type { KindContext } from "../../types.ts";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Bin, glowPoints, LIGHT, lin, type Points, ramp, rng } from "./common.ts";

/**
 * Walls with rows of windows, some lit; instanced or not. With grow, each instance rises out of the
 * ground from its own birth (an aBorn attribute against uFleet), its local y measured up from base,
 * so a fleet builds itself on the GPU without the CPU touching a matrix.
 */
function buildingMat(
  ctx: KindContext,
  bin: Bin,
  colour: string,
  lights: string,
  fog: { value: number },
  day: { value: number },
  grow?: { base: number; fleet: { value: number } },
) {
  const T = ctx.three;
  const uniforms = {
    cBase: { value: lin(ctx, colour) },
    cLight: { value: lin(ctx, lights) },
    cFog: { value: lin(ctx, "#070a12") },
    uFog: fog,
    uDay: day,
    uOn: { value: 1 },
    uFleet: grow?.fleet ?? { value: 1 },
  };
  const mat = bin.add(
    new T.ShaderMaterial({
      defines: grow ? { GROW_BASE: grow.base.toFixed(3) } : {},
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        #ifdef GROW_BASE
        attribute float aBorn;
        uniform float uFleet;
        #endif
        varying vec3 vW;
        varying vec3 vN;
        void main() {
          #ifdef USE_INSTANCING
          mat4 m = modelMatrix * instanceMatrix;
          #else
          mat4 m = modelMatrix;
          #endif
          vec3 lp = position;
          #ifdef GROW_BASE
          // Rising from its footing as it is built; not drawn at all before, so no flat lid lies
          // on the ground to fight it.
          float g = smoothstep(aBorn, aBorn + 0.05, uFleet);
          lp.y = GROW_BASE + (lp.y - GROW_BASE) * g;
          lp *= step(0.001, g);
          #endif
          vec4 w = m * vec4(lp, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(m) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        ${NOISE}
        ${LIGHT}
        uniform vec3 cBase;
        uniform vec3 cLight;
        uniform vec3 cFog;
        uniform float uFog;
        uniform float uDay;
        uniform float uOn;
        varying vec3 vW;
        varying vec3 vN;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          vec3 c = lit(cBase, N, V, vec3(0.05, 0.07, 0.1)) * 0.6 * uDay;
          // Strip windows high on an industrial wall, a share of them lit.
          if (abs(N.y) < 0.5) {
            vec2 w = vec2(vW.x + vW.z, vW.y) * vec2(0.7, 0.55);
            vec2 f = abs(fract(w) - 0.5);
            float win = step(f.x, 0.44) * step(f.y, 0.09) * step(0.5, fract(w.y * 0.5));
            float on = step(0.35, hash13(vec3(floor(w), floor(vW.x * 0.05))));
            c += cLight * win * on * uOn;
          }
          float d = length(cameraPosition - vW);
          c = mix(c, cFog, 1.0 - exp(-d / uFog));
          gl_FragColor = vec4(c, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms,
    }),
  );
  return { mat, on: uniforms.uOn };
}

/** A hyperbolic cooling tower, base at y 0. */
function towerGeometry(T: typeof THREE): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = t * 9;
    const r = 1.9 + 1.4 * ((t - 0.72) / 0.72) ** 2;
    pts.push(new T.Vector2(r, y));
  }
  return new T.LatheGeometry(pts, 40);
}

/** A radiator: a row of upright panels on a spine, base at y 0, about as big as a cooling tower. */
function radiatorGeometry(T: typeof THREE): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const panel = new T.BoxGeometry(0.12, 4.5, 3.2).toNonIndexed();
  for (let k = 0; k < 4; k++) {
    const g = panel.clone();
    g.translate((k - 1.5) * 1.6, 2.25, 0);
    pos.push(...(g.getAttribute("position").array as Float32Array));
    nrm.push(...(g.getAttribute("normal").array as Float32Array));
    g.dispose();
  }
  panel.dispose();
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new T.Float32BufferAttribute(nrm, 3));
  return out;
}

export interface Site {
  group: THREE.Group;
  update(time: number, plant: number, fleet: number, pixels: number, camD: number): void;
}

export interface SiteOptions {
  floor: number;
  /** The hall's half width, round the machine; 0 for none (geothermal's plant stands on the rock). */
  hall: number;
  tower: boolean;
  core: string;
  /** See through the ground round a buried section: its centre x, z and radius. */
  xray?: [number, number, number];
  /** On the Moon: regolith, no air, radiators for towers and no towns. */
  moon?: boolean;
  /** How much daylight falls on the site, 0 to 1 (1 if left out). */
  day?: { value: number };
}

export function makeSite(ctx: KindContext, bin: Bin, o: SiteOptions): Site {
  const T = ctx.three;
  const g = new T.Group();
  const fog = { value: 800 };
  const rand = rng(97);
  const accent = ctx.colour;
  const moon = !!o.moon;
  const day = o.day ?? { value: 1 };

  // The ground: dark land with fields, fading to the horizon.
  const groundU = {
    uFog: fog,
    uDay: day,
    cFog: { value: lin(ctx, "#070a12") },
    uXray: { value: new T.Vector3(...(o.xray ?? [0, 0, 0])) },
    uShow: { value: 1 },
  };
  // The Moon's ground reaches to its near horizon, sharp against the black sky with no air between.
  const ground = new T.Mesh(
    bin.add(new T.CircleGeometry(moon ? 2e5 : 9000, 96)),
    bin.add(
      new T.ShaderMaterial({
        defines: moon ? { MOON: 1, CRATER_OCTAVES: ctx.detail < 1 ? 3 : 4 } : {},
        vertexShader: `${VERT_HEAD}\nvarying vec3 vW;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          ${NOISE}
          uniform float uFog;
          uniform float uDay;
          uniform vec3 cFog;
          uniform vec3 uXray;
          uniform float uShow;
          varying vec3 vW;
          #ifdef MOON
          // One size of craters: a cell of a grid may hold one, its bowl sunk about a fifth of its
          // width and its rim raised. Returns the ground's slope there, faded out once a crater is
          // smaller than a pixel so the far ground does not shimmer.
          vec2 craters(vec2 p, float salt) {
            float fade = 1.0 - smoothstep(0.15, 0.5, length(fwidth(p)));
            if (fade <= 0.0) return vec2(0.0);
            vec2 ip = floor(p);
            vec2 g = vec2(0.0);
            for (int i = -1; i <= 1; i++)
              for (int j = -1; j <= 1; j++) {
                vec2 c = ip + vec2(float(i), float(j));
                vec3 h = hash33(vec3(c, salt));
                if (h.z < 0.4) continue;
                float R = 0.12 + 0.35 * (h.z - 0.4) * (h.z - 0.4) * 4.0;
                vec2 q = p - c - h.xy;
                float l = max(length(q), 1e-4);
                float d = l / R;
                float e = d - 1.0;
                float s = d < 1.0 ? 0.8 * d : -2.2 * e * exp(-e * e * 11.0);
                g += s * q / l;
              }
            return g * fade;
          }
          #endif
          void main() {
            #ifdef MOON
            // Regolith: grey dust with darker and brighter patches, cratered at every size and lit
            // from the key light's side; night leaves it under earthshine. The ground the plant
            // stands on has been graded, so only pebble-sized pits are left there.
            float graded = smoothstep(6.0, 14.0, length(vW.xz));
            vec2 slope = craters(vW.xz * 0.004, 1.0) + craters(vW.xz * 0.03, 2.0) + craters(vW.xz * 0.25, 3.0) * graded;
            #if CRATER_OCTAVES > 3
            slope += craters(vW.xz * 2.0, 4.0);
            #endif
            vec3 Nm = normalize(vec3(-slope.x, 1.0, -slope.y));
            vec3 Lm = normalize(vec3(-0.45, 0.8, 0.55));
            float sh = max(dot(Nm, Lm), 0.0) / Lm.y;
            float m = vnoise(vec3(vW.xz * 0.0015, 5.0)) * 0.7 + vnoise(vec3(vW.xz * 0.02, 6.0)) * 0.3;
            vec3 rock = mix(vec3(0.06, 0.058, 0.055), vec3(0.13, 0.125, 0.118), m);
            vec3 c = rock * sh * mix(0.25, 1.0, uDay);
            float a = 1.0;
            #else
            float n = vnoise(vec3(vW.xz * 0.004, 0.0)) * 0.6 + vnoise(vec3(vW.xz * 0.03, 1.0)) * 0.4;
            vec2 f = abs(fract(vW.xz * 0.012 + n * 0.3) - 0.5);
            float field = smoothstep(0.47, 0.5, max(f.x, f.y));
            vec3 c = mix(vec3(0.028, 0.034, 0.03), vec3(0.05, 0.055, 0.045), n) + vec3(0.02) * field;
            float d = length(cameraPosition - vW);
            c = mix(c, cFog, 1.0 - exp(-d / uFog));
            // Over a buried section the ground turns to glass, its rim lit.
            float x = uXray.z > 0.0 ? length(vW.xz - uXray.xy) / uXray.z : 2.0;
            float a = mix(0.06, 1.0, smoothstep(0.75, 1.0, x));
            c += vec3(0.5, 0.3, 0.15) * 0.25 * smoothstep(0.08, 0.0, abs(x - 0.88));
            #endif
            a *= uShow;
            if (a < 0.002) discard;
            gl_FragColor = vec4(c, a);
            ${FRAG_TAIL}
          }`,
        uniforms: groundU,
        transparent: !!o.xray,
        depthWrite: !o.xray,
      }),
    ),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = o.floor - 0.002;
  g.add(ground);

  // The plant round the machine. Each building rises out of the ground in its turn (the glass
  // hall first, the cooling tower last), so the site builds rather than appears.
  const plant = new T.Group();
  g.add(plant);
  const rising: {
    mesh: THREE.Object3D;
    y0: number;
    h: number;
    sy: number;
    a: number;
    b: number;
  }[] = [];
  /** A mesh whose base sits at y0 and whose centre is h / 2 above it (h 0: its origin is its base). */
  const rise = (mesh: THREE.Object3D, y0: number, h: number, a: number, b: number) => {
    rising.push({ mesh, y0, h, sy: mesh.scale.y, a, b });
    plant.add(mesh);
  };
  let glass: THREE.ShaderMaterial | undefined;
  const glassU = { uOn: { value: 0 }, cColour: { value: lin(ctx, "#9fc4ff") } };
  if (o.hall > 0) {
    const W = o.hall * 2;
    const H = o.hall * 1.35;
    const box = bin.add(new T.BoxGeometry(W, H, W));
    glass = bin.add(
      new T.ShaderMaterial({
        vertexShader: `${VERT_HEAD}\nvarying vec3 vW; varying vec3 vN;\nvoid main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; ${VERT_TAIL} }`,
        fragmentShader: `${FRAG_HEAD}\nuniform float uOn; uniform vec3 cColour; varying vec3 vW; varying vec3 vN;\nvoid main(){ if (vN.y > 0.5) discard; float mu = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(cColour * (0.015 + 0.05 * pow(max(1.0 - mu, 0.0), 3.0)) * uOn, 1.0); ${FRAG_TAIL} }`,
        uniforms: glassU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
    const hall = new T.Mesh(box, glass);
    const frame = new T.LineSegments(
      bin.add(new T.EdgesGeometry(box)),
      bin.add(
        new T.ShaderMaterial({
          vertexShader: `${VERT_HEAD}\nvoid main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); ${VERT_TAIL} }`,
          fragmentShader: `${FRAG_HEAD}\nuniform float uOn; uniform vec3 cColour; void main(){ gl_FragColor = vec4(cColour * 0.5 * uOn, 1.0); ${FRAG_TAIL} }`,
          uniforms: glassU,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      ),
    );
    rise(hall, o.floor, H, 0, 0.4);
    rise(frame, o.floor, H, 0, 0.4);
  }
  const bm = buildingMat(ctx, bin, "#8c929c", accent, fog, day);
  // Cooling towers are bare concrete, and radiators bare panels: no windows.
  const concrete = buildingMat(ctx, bin, moon ? "#c4c8ce" : "#9a9ea6", accent, fog, day);
  concrete.on.value = 0;
  const hallW = Math.max(o.hall, 2.5);
  const turbine = new T.Mesh(
    bin.add(new T.BoxGeometry(hallW * 2.6, hallW * 0.9, hallW * 1.1)),
    bm.mat,
  );
  turbine.position.set(hallW * 0.4, 0, -hallW * 2.4);
  rise(turbine, o.floor, hallW * 0.9, 0.12, 0.55);
  const annex = new T.Mesh(
    bin.add(new T.BoxGeometry(hallW * 0.9, hallW * 1.6, hallW * 0.9)),
    bm.mat,
  );
  annex.position.set(-hallW * 1.8, 0, -hallW * 1.2);
  rise(annex, o.floor, hallW * 1.6, 0.25, 0.7);
  const towerGeo = bin.add(moon ? radiatorGeometry(T) : towerGeometry(T));
  let plume: Points | undefined;
  if (moon) {
    // The plant's heat leaves from radiators beside the turbine hall, edge on to the Sun.
    const rad = new T.Mesh(towerGeo, concrete.mat);
    rad.position.set(hallW * 3.2, o.floor, -hallW * 2.2);
    rad.scale.setScalar(hallW / 3.2);
    rise(rad, o.floor, 0, 0.35, 0.9);
  } else if (o.tower) {
    const tower = new T.Mesh(towerGeo, concrete.mat);
    // Behind the halls as the camera first sees them, so it frames the plant rather than hiding it.
    tower.position.set(hallW * 3.4, o.floor, -hallW * 2.6);
    tower.scale.setScalar(hallW / 3.2);
    rise(tower, o.floor, 0, 0.35, 0.9);
    const top = tower.position.clone().add(new T.Vector3(0, 9 * (hallW / 3.2), 0));
    plume = glowPoints(ctx, bin, {
      count: 700,
      seed: 71,
      colour: "#c8d0dc",
      size: hallW * 0.9,
      maxPx: 40,
      additive: false,
      uniforms: { uOn: { value: 0 }, uTop: { value: top }, uS: { value: hallW / 3.2 } },
      decl: "uniform float uOn; uniform vec3 uTop; uniform float uS;",
      // The plume thickens from the lip upward as the tower starts to draw, rather than all at once.
      body: /* glsl */ `
        float s = fract(aSeed.x + uTime * 0.05);
        pos = uTop + vec3((aSeed.y - 0.5) * 2.5 * (1.0 + s * 2.0) + s * 6.0, s * 14.0, (aSeed.z - 0.5) * 2.5 * (1.0 + s * 2.0)) * uS;
        alpha = smoothstep(s * 0.8, s * 0.8 + 0.2, uOn) * 0.1 * (1.0 - s) * smoothstep(0.0, 0.08, s);
        col = mix(vec3(0.75, 0.8, 0.88), cColour, 0.3);
        size = 0.5 + s * 1.5;`,
    });
    plant.add(plume.points);
  }
  // Lamps round the site, switching on one by one as it is finished, and flickering a little.
  const lampPos = new Float32Array(60 * 3);
  for (let i = 0; i < 60; i++) {
    const a = rand() * Math.PI * 2;
    const r = hallW * (1.6 + rand() * 3.5);
    lampPos.set([Math.cos(a) * r, o.floor + 0.3, Math.sin(a) * r], i * 3);
  }
  const lamps = glowPoints(ctx, bin, {
    count: 60,
    seed: 73,
    colour: "#ffd9a0",
    size: hallW * 0.07,
    maxPx: 6,
    attributes: { aPos: { array: lampPos, size: 3 } },
    uniforms: { uOn: { value: 0 } },
    decl: "attribute vec3 aPos; uniform float uOn;",
    body: /* glsl */ `
      pos = aPos;
      float on = smoothstep(aSeed.y * 0.7, aSeed.y * 0.7 + 0.3, uOn);
      alpha = on * (0.5 + 0.5 * aSeed.x) * (0.85 + 0.15 * sin(uTime * (1.5 + aSeed.z * 3.0) + aSeed.w * 40.0));`,
  });
  plant.add(lamps.points);

  // The fleet: plants spreading over the land, the grid joining them.
  const n = Math.round(70 + 160 * ctx.detail);
  const sites: { x: number; z: number; born: number }[] = [];
  for (let i = 0; i < n; i++) {
    const r = 60 + 1700 * Math.sqrt(rand());
    const a = rand() * Math.PI * 2;
    // Births run to 0.9, so the last plant is up, lit and wired by the story's end.
    const b = ((r / 1760) * 0.75 + rand() * 0.25) * 0.9;
    sites.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, born: b });
  }
  sites.sort((p, q) => p.born - q.born);
  // Each building rises on the GPU from its site's birth: matrices are written once, here.
  const fleetU = { value: 0 };
  const hallGrow = buildingMat(ctx, bin, "#8c929c", accent, fog, day, {
    base: -0.5,
    fleet: fleetU,
  });
  const towerGrow = buildingMat(ctx, bin, moon ? "#c4c8ce" : "#9a9ea6", accent, fog, day, {
    base: 0,
    fleet: fleetU,
  });
  towerGrow.on.value = 0;
  const hallBox = bin.add(new T.BoxGeometry(1, 1, 1));
  const fleetTower = bin.add(towerGeo.clone());
  const born = new Float32Array(n);
  sites.forEach((s, i) => {
    born[i] = s.born;
  });
  hallBox.setAttribute("aBorn", new T.InstancedBufferAttribute(born, 1));
  fleetTower.setAttribute("aBorn", new T.InstancedBufferAttribute(born, 1));
  const halls = bin.add(new T.InstancedMesh(hallBox, hallGrow.mat, n));
  const towers = bin.add(new T.InstancedMesh(fleetTower, towerGrow.mat, n));
  const dummy = new T.Object3D();
  const corePos = new Float32Array(n * 3);
  sites.forEach((s, i) => {
    const k = 0.8 + rand() * 0.5;
    dummy.position.set(s.x, o.floor + 3 * k, s.z);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(9 * k, 6 * k, 9 * k);
    dummy.updateMatrix();
    halls.setMatrixAt(i, dummy.matrix);
    dummy.position.set(s.x + 9 * k, o.floor, s.z + 4 * k);
    dummy.scale.setScalar(moon ? k * 0.7 : o.tower ? k * 0.9 : k * 0.5);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
    corePos.set([s.x, o.floor + 7 * k, s.z], i * 3);
  });
  halls.frustumCulled = false;
  towers.frustumCulled = false;
  g.add(halls);
  const hasTowers = o.tower || moon;
  if (hasTowers) g.add(towers);
  const cores = glowPoints(ctx, bin, {
    count: n,
    seed: 79,
    colour: o.core,
    size: 16,
    maxPx: 14,
    attributes: { aPos: { array: corePos, size: 3 }, aBorn: { array: born, size: 1 } },
    uniforms: { uFleet: fleetU },
    decl: "attribute vec3 aPos; attribute float aBorn; uniform float uFleet;",
    // A core lights once its hall is up.
    body: /* glsl */ `
      pos = aPos;
      float on = smoothstep(aBorn + 0.03, aBorn + 0.06, uFleet);
      alpha = on * (0.7 + 0.3 * sin(uTime * 2.0 + aSeed.x * 20.0));
      size = 1.0 + 0.5 * aSeed.y;`,
  });
  g.add(cores.points);
  // Each plant's yard lights and the town that grows up beside it.
  const per = Math.round(14 + 20 * ctx.detail);
  const townPos = new Float32Array(n * per * 3);
  const townBorn = new Float32Array(n * per);
  sites.forEach((s, i) => {
    for (let k = 0; k < per; k++) {
      const a = rand() * Math.PI * 2;
      const r = 10 + rand() ** 2 * 70;
      townPos.set([s.x + Math.cos(a) * r, o.floor + 1, s.z + Math.sin(a) * r], (i * per + k) * 3);
      // The town fills in outward from the plant over the years after it opens.
      townBorn[i * per + k] = s.born + 0.02 + (r / 80) * 0.05 + rand() * 0.02;
    }
  });
  const town = glowPoints(ctx, bin, {
    count: 0,
    seed: 83,
    colour: "#ffcf8a",
    size: 4,
    maxPx: 5,
    attributes: { aPos: { array: townPos, size: 3 }, aBorn: { array: townBorn, size: 1 } },
    uniforms: { uFleet: fleetU },
    decl: "attribute vec3 aPos; attribute float aBorn; uniform float uFleet;",
    body: "pos = aPos; alpha = smoothstep(aBorn, aBorn + 0.03, uFleet) * (0.35 + 0.65 * aSeed.x);",
  });
  if (!moon) g.add(town.points);
  // The grid: each new plant wires itself to the nearest one already built, the line reaching out
  // from the old plant to the new one as it is strung.
  const linePos: number[] = [];
  const lineBorn: number[] = [];
  const lineAlong: number[] = [];
  const lineT: number[] = [];
  sites.forEach((s, i) => {
    let best = -1;
    let bd = Number.POSITIVE_INFINITY;
    for (let j = 0; j < i; j++) {
      const t = sites[j] as (typeof sites)[number];
      const d = Math.hypot(t.x - s.x, t.z - s.z);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    const to = best >= 0 ? (sites[best] as (typeof sites)[number]) : { x: 0, z: 0 };
    if (best < 0) bd = Math.hypot(s.x, s.z);
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      for (const t of [k / steps, (k + 1) / steps]) {
        const x = s.x + (to.x - s.x) * t;
        const z = s.z + (to.z - s.z) * t;
        // Lines sag between pylons on Earth; on the Moon the cable lies on the ground.
        linePos.push(x, o.floor + (moon ? 0.6 : 2 + Math.sin(t * Math.PI) * bd * 0.02), z);
        lineBorn.push(s.born);
        lineAlong.push(t * bd * 0.02);
        lineT.push(1 - t);
      }
    }
  });
  const lineGeo = bin.add(new T.BufferGeometry());
  lineGeo.setAttribute("position", new T.Float32BufferAttribute(linePos, 3));
  lineGeo.setAttribute("aBorn", new T.Float32BufferAttribute(lineBorn, 1));
  lineGeo.setAttribute("aAlong", new T.Float32BufferAttribute(lineAlong, 1));
  lineGeo.setAttribute("aT", new T.Float32BufferAttribute(lineT, 1));
  const gridU = { uFleet: fleetU, uTime: { value: 0 }, cColour: { value: lin(ctx, accent) } };
  const grid = new T.LineSegments(
    lineGeo,
    bin.add(
      new T.ShaderMaterial({
        vertexShader: `${VERT_HEAD}\nattribute float aBorn; attribute float aAlong; attribute float aT; varying float vBorn; varying float vAlong; varying float vT;\nvoid main(){ vBorn = aBorn; vAlong = aAlong; vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); ${VERT_TAIL} }`,
        fragmentShader: `${FRAG_HEAD}\nuniform float uFleet; uniform float uTime; uniform vec3 cColour; varying float vBorn; varying float vAlong; varying float vT;\nvoid main(){ float reach = smoothstep(vBorn, vBorn + 0.05, uFleet); if (vT > reach * 1.001) discard; float head = smoothstep(reach - 0.15, reach, vT) * (1.0 - reach); float pulse = pow(max(0.5 + 0.5 * sin((vAlong - uTime * 0.6) * 6.2832), 0.0), 6.0); gl_FragColor = vec4(cColour * (0.1 + 0.9 * pulse + 1.5 * head) * smoothstep(0.0, 0.02, reach), 1.0); ${FRAG_TAIL} }`,
        uniforms: gridU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  grid.frustumCulled = false;
  g.add(grid);

  return {
    group: g,
    update(time, plantOn, fleet, pixels, camD) {
      // No air on the Moon to haze the distance.
      fog.value = moon ? 1e9 : Math.max(60, camD * 2.2);
      // Over a buried section, the land itself arrives with the plant.
      if (o.xray) groundU.uShow.value = plantOn;
      glassU.uOn.value = ramp(plantOn, 0, 0.4);
      plant.visible = plantOn > 0.001;
      for (const b of rising) {
        const k = ramp(plantOn, b.a, b.b);
        b.mesh.visible = k > 0.001;
        b.mesh.scale.y = b.sy * Math.max(0.001, k);
        b.mesh.position.y = b.y0 + (b.h / 2) * k;
      }
      if (plume) {
        (plume.uniforms.uOn as THREE.IUniform).value = ramp(plantOn, 0.8, 1);
        plume.update(time, fleet, pixels);
      }
      (lamps.uniforms.uOn as THREE.IUniform).value = ramp(plantOn, 0.45, 1);
      lamps.update(time, fleet, pixels);
      fleetU.value = fleet;
      halls.visible = fleet > 0.001;
      towers.visible = fleet > 0.001 && hasTowers;
      cores.update(time, fleet, pixels);
      if (!moon) town.update(time, fleet, pixels);
      gridU.uTime.value = time;
      grid.visible = fleet > 0.001;
    },
  };
}
