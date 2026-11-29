/**
 * A high-bypass turbofan on an outdoor test stand, running on fuel made from sunlight and air (act
 * turbofan, for the engine shape). The nacelle and the core's cowl are cut away on the near side,
 * so the fan, the compressor, the annular combustor and the turbines show inside, with the cut
 * faces painted as a drawing would. Beside the stand stands what makes the fuel: solar panels,
 * a direct air capture unit drawing air in through its fans, a synthesis column and a tank, and
 * the fuel line runs from the tank up the stand and down the pylon to the engine's fuel ring.
 *
 * The story: the engine and its plant fly together; the plant wakes, captured air runs to the
 * column and fuel fills the tank; fuel runs up the line to the engine while the starter turns the
 * fan; the combustor lights and the engine spools up, air streaming through the bypass and the hot
 * core. The fleet is a flight line of engines, each on its own sunlight-and-air fuel.
 */
import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FRAG_HEAD, FRAG_TAIL, NOISE, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, phase, ramp, type Vec } from "./kit.ts";

/** Height of the engine's centreline above the ground. */
const AXIS = 2.35;
/** The cutaway: centred on the near side and a little above it, this wide (radians). */
const CUT_AT = -0.35;
const CUT = 1.7;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function turbofan(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const look: [number, number] = [0.55, 0.22];

  // The engine is drawn about its own y axis (the front at +y) and turned so that axis runs
  // along world x, intake toward +x.
  const eng = kit.group(root, [0, AXIS, 0], [0, 0, -Math.PI / 2]);
  const v2 = (pts: [number, number][]) => pts.map(([r, y]) => new T.Vector2(r, y));
  const phi0 = CUT_AT + CUT / 2;
  const phiLen = Math.PI * 2 - CUT;
  const cutLathe = (pts: [number, number][], seg: number) =>
    kit.keep(new T.LatheGeometry(v2(pts), kit.seg(seg, 16), phi0, phiLen));
  const fullLathe = (pts: [number, number][], seg: number) =>
    kit.keep(new T.LatheGeometry(v2(pts), kit.seg(seg, 12)));
  // The cut faces of a cutaway wall: its profile laid flat in the plane at each edge of the cut.
  const caps = (pts: [number, number][], parent: THREE.Object3D) => {
    const shape = new T.Shape(v2(pts));
    const geo = kit.keep(new T.ShapeGeometry(shape));
    for (const a of [phi0, phi0 + phiLen]) {
      const cap = kit.mesh(geo, m.trim, parent);
      cap.rotation.y = a - Math.PI / 2;
    }
  };
  const faceMat = (o: THREE.MeshStandardMaterialParameters) =>
    kit.std({ side: T.DoubleSide, ...o });

  // Blade rows: thin plates round the axis, each turned to its stagger, merged into one mesh.
  const mat4 = new T.Matrix4();
  const qa = new T.Quaternion();
  const qb = new T.Quaternion();
  const ex = new T.Vector3(1, 0, 0);
  const ey = new T.Vector3(0, 1, 0);
  const pos = new T.Vector3();
  const one = new T.Vector3(1, 1, 1);
  const rows = (
    stages: [number, number, number][],
    count: number,
    chord: number,
    stagger: number,
  ) => {
    const n = kit.count(count, 10);
    const geos: THREE.BufferGeometry[] = [];
    for (const [y, hub, tip] of stages) {
      for (let i = 0; i < n; i++) {
        const g = new T.PlaneGeometry(tip - hub, chord);
        const a = (i / n) * Math.PI * 2;
        qa.setFromAxisAngle(ex, stagger);
        qb.setFromAxisAngle(ey, a);
        pos.set(((hub + tip) / 2) * Math.cos(a), y, -((hub + tip) / 2) * Math.sin(a));
        g.applyMatrix4(mat4.compose(pos, qb.multiply(qa), one));
        geos.push(g);
      }
    }
    const out = mergeGeometries(geos) ?? new T.BufferGeometry();
    for (const g of geos) g.dispose();
    return kit.keep(out);
  };

  // The nacelle: a smooth white barrel with a polished lip, its wall cut open on the near side.
  const nacelleP: [number, number][] = [
    [1.02, -0.95],
    [1.12, -0.5],
    [1.19, 0.2],
    [1.2, 0.8],
    [1.17, 1.3],
    [1.1, 1.52],
    [1.04, 1.6],
    [0.98, 1.58],
    [0.95, 1.5],
    [0.97, 1.25],
    [0.99, 1.0],
    [0.99, 0.6],
    [0.98, 0.1],
    [0.96, -0.5],
    [0.95, -0.95],
    [1.02, -0.95],
  ];
  const nacelle = kit.group(eng);
  kit.mesh(
    cutLathe(nacelleP, 72),
    faceMat({ color: "#e9ebee", roughness: 0.35, metalness: 0.1 }),
    nacelle,
  );
  kit.mesh(
    cutLathe(
      [
        [1.1, 1.52],
        [1.04, 1.6],
        [0.98, 1.58],
        [0.95, 1.5],
      ],
      72,
    ),
    faceMat({ color: "#d9dde2", roughness: 0.15, metalness: 1 }),
    nacelle,
    [0, 0.002, 0],
  );
  caps(nacelleP, nacelle);
  kit.part(nacelle, [-0.65, 0.08, 0.05], [0.06, 0, 0.05], 7);

  // Behind the fan, the outlet guide vanes span the bypass duct between the core and the case.
  const ogv = kit.group(eng);
  kit.mesh(rows([[0.68, 0.57, 0.97]], 26, 0.16, 0.12), m.alu, ogv).userData.noGhost = true;
  kit.part(ogv, [0, 0.6, 0], [0, 0.4, 0], 5.5);

  // The core's cowl, from the splitter behind the fan to the core nozzle, also cut away.
  const cowlP: [number, number][] = [
    [0.5, 0.95],
    [0.56, 0.7],
    [0.6, 0.2],
    [0.58, -0.4],
    [0.5, -1.0],
    [0.4, -1.55],
    [0.36, -1.55],
    [0.45, -1.0],
    [0.5, -0.4],
    [0.5, 0.2],
    [0.47, 0.7],
    [0.46, 0.9],
    [0.5, 0.95],
  ];
  const cowl = kit.group(eng);
  kit.mesh(
    cutLathe(cowlP, 56),
    faceMat({ color: "#b8bec6", roughness: 0.32, metalness: 0.85 }),
    cowl,
  );
  caps(cowlP, cowl);
  kit.part(cowl, [0.3, -0.1, -0.7], [0, 0.3, 0], 2);

  // The low-pressure spool: the fan and booster at the front, the low-pressure turbine at the back,
  // on one shaft. Each half flies in on its own and turns inside a group of its own.
  const bladeMat = kit.std({
    color: "#7d8590",
    roughness: 0.3,
    metalness: 0.9,
    side: T.DoubleSide,
  });
  const hotLPT = kit.std({
    color: "#8a8178",
    side: T.DoubleSide,
    roughness: 0.4,
    metalness: 0.85,
    emissive: new T.Color("#ff6a2a"),
    emissiveIntensity: 0,
  });
  const hotHPT = kit.std({
    color: "#8a7d72",
    side: T.DoubleSide,
    roughness: 0.4,
    metalness: 0.85,
    emissive: new T.Color("#ff7a30"),
    emissiveIntensity: 0,
  });
  const front = kit.group(eng);
  const fanSpin = kit.group(front);
  kit.spinner(fanSpin, "y");
  // Wide-chord fan blades, twisted from root to tip.
  {
    const n = kit.count(20, 14);
    const st = 6;
    const posA: number[] = [];
    const idx: number[] = [];
    for (let b = 0; b < n; b++) {
      const a = (b / n) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const base = posA.length / 3;
      for (let i = 0; i <= st; i++) {
        const t = i / st;
        const r = 0.29 + (0.975 - 0.29) * t;
        const s = 0.45 + 0.6 * t;
        const c = 0.2 + 0.1 * t;
        const y0 = 1.08 - 0.03 * t;
        for (const side of [1, -1]) {
          // Chord in the blade's own frame: along the axis and round it, tilted by the stagger.
          const ly = y0 + side * Math.cos(s) * c * 0.5;
          const lz = side * Math.sin(s) * c * 0.5;
          posA.push(r * ca + lz * sa, ly, -r * sa + lz * ca);
        }
        if (i < st) {
          const k = base + i * 2;
          idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(posA, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    kit.mesh(kit.keep(g), bladeMat, fanSpin);
  }
  // The spinner, with a white swirl that shows it turning.
  const swirl = kit.canvas(256, 64, (g) => {
    g.fillStyle = "#23272d";
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#f2f2f0";
    g.beginPath();
    g.moveTo(0, 64);
    g.lineTo(18, 64);
    g.lineTo(146, 0);
    g.lineTo(128, 0);
    g.closePath();
    g.fill();
  });
  kit.mesh(
    fullLathe(
      [
        [0.3, 0.95],
        [0.29, 1.1],
        [0.24, 1.26],
        [0.15, 1.39],
        [0.06, 1.46],
        [0, 1.48],
      ],
      40,
    ),
    kit.std({ map: swirl, color: "#ffffff", roughness: 0.3, metalness: 0.6 }),
    fanSpin,
  );
  // Booster drum and its three blade rows, inside the core's inlet.
  kit.mesh(kit.cyl(0.33, 0.3, 0.32, 32), m.dark, fanSpin, [0, 0.79, 0]);
  kit.mesh(
    rows(
      [
        [0.86, 0.33, 0.45],
        [0.77, 0.33, 0.45],
        [0.68, 0.32, 0.44],
      ],
      30,
      0.05,
      0.7,
    ),
    bladeMat,
    fanSpin,
  ).userData.noGhost = true;
  kit.part(front, [0, 1.0, 0], [0, 0.5, 0], 6);

  const back = kit.group(eng);
  const lptSpin = kit.group(back);
  kit.spinner(lptSpin, "y");
  kit.mesh(kit.cyl(0.3, 0.27, 0.5, 32), m.dark, lptSpin, [0, -1.0, 0]);
  kit.mesh(
    rows(
      [
        [-0.8, 0.29, 0.39],
        [-0.9, 0.29, 0.41],
        [-1.0, 0.29, 0.42],
        [-1.1, 0.29, 0.43],
        [-1.2, 0.29, 0.43],
      ],
      40,
      0.06,
      -0.8,
    ),
    hotLPT,
    lptSpin,
  ).userData.noGhost = true;
  // The shaft that joins the fan to its turbine, through the middle of the core.
  kit.mesh(kit.cyl(0.05, 0.05, 2.1, 12), m.steel, lptSpin, [0, -0.2, 0]);
  // The exhaust plug behind the turbine.
  kit.mesh(
    fullLathe(
      [
        [0, -2.05],
        [0.16, -1.8],
        [0.26, -1.5],
        [0.3, -1.25],
      ],
      32,
    ),
    m.dark,
    back,
  );
  kit.part(back, [0, -1.0, 0], [0, -0.4, 0], 3);

  // The high-pressure spool: the compressor narrowing toward the combustor, and its turbine.
  const hp = kit.group(eng);
  const hpSpin = kit.group(hp);
  kit.spinner(hpSpin, "y");
  kit.mesh(
    fullLathe(
      [
        [0.25, -0.72],
        [0.27, -0.58],
        [0.27, -0.2],
        [0.25, 0.2],
        [0.24, 0.52],
      ],
      32,
    ),
    m.steel,
    hpSpin,
  );
  const hpc: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    hpc.push([0.5 - 0.085 * i, 0.24 + 0.03 * t, 0.4 - 0.09 * t]);
  }
  kit.mesh(rows(hpc, 28, 0.045, 0.75), bladeMat, hpSpin).userData.noGhost = true;
  kit.mesh(
    rows(
      [
        [-0.6, 0.27, 0.37],
        [-0.69, 0.27, 0.38],
      ],
      34,
      0.06,
      -0.9,
    ),
    hotHPT,
    hpSpin,
  ).userData.noGhost = true;
  kit.part(hp, [0, -0.4, 0.7], [0, 0.3, 0], 4);

  // The annular combustor, its liner glowing once it lights, and the fuel ring with its nozzles.
  const liner = kit.std({
    color: "#9a8f86",
    roughness: 0.5,
    metalness: 0.7,
    emissive: new T.Color("#ff8a3a").lerp(kit.accent, 0.2),
    emissiveIntensity: 0,
  });
  const fuelGlow = new T.Color("#ffb347");
  const manifold = kit.std({
    color: "#c79a4a",
    roughness: 0.3,
    metalness: 0.9,
    emissive: fuelGlow,
    emissiveIntensity: 0,
  });
  const burner = kit.group(eng);
  kit.mesh(
    fullLathe(
      [
        [0.32, -0.2],
        [0.38, -0.24],
        [0.4, -0.32],
        [0.4, -0.5],
        [0.37, -0.56],
        [0.28, -0.56],
        [0.25, -0.5],
        [0.25, -0.3],
        [0.27, -0.23],
        [0.32, -0.2],
      ],
      48,
    ),
    liner,
    burner,
  );
  const ring = kit.mesh(
    kit.keep(new T.TorusGeometry(0.46, 0.016, 6, kit.seg(64, 24))),
    manifold,
    burner,
    [0, -0.21, 0],
    [Math.PI / 2, 0, 0],
  );
  ring.userData.noGhost = true;
  {
    const n = kit.count(16, 10);
    const geos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const g = new T.CylinderGeometry(0.012, 0.012, 0.13, 6);
      g.applyMatrix4(
        mat4.compose(
          pos.set(0.395 * Math.cos(a), -0.21, -0.395 * Math.sin(a)),
          qb
            .setFromAxisAngle(ey, a)
            .multiply(qa.setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2)),
          one,
        ),
      );
      geos.push(g);
    }
    kit.mesh(kit.keep(mergeGeometries(geos) ?? new T.BufferGeometry()), manifold, burner);
    for (const g of geos) g.dispose();
  }
  kit.part(burner, [0, -0.1, 0.9], [0, 0, 0.2], 4.5);
  // The combustor's glow, seen through the cut.
  const flame = kit.glow(
    new T.Color("#ff9a4a").lerp(kit.accent, 0.25),
    1.1,
    eng,
    [-0.1, -0.4, 0.3],
    0,
  );
  kit.solo(flame);
  flame.userData.noGhost = true;

  // The exhaust: a faint warm veil from the core and a fainter cool one from the bypass. A jet's
  // exhaust is nearly clear, so this is only the shimmer the eye catches.
  const hazeU = { uTime: { value: 0 }, uOn: { value: 0 } };
  const hazeMat = (core: boolean) =>
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying vec3 vP;
          varying float vFace;
          void main() {
            vP = position;
            ${LOCAL}
            vec3 nrm = normal;
            #ifdef USE_INSTANCING
            nrm = mat3(instanceMatrix) * nrm;
            #endif
            vec4 wp = modelMatrix * local;
            vFace = abs(dot(normalize(mat3(modelMatrix) * nrm), normalize(cameraPosition - wp.xyz)));
            gl_Position = projectionMatrix * viewMatrix * wp;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uTime;
          uniform float uOn;
          varying vec3 vP;
          varying float vFace;
          ${NOISE}
          void main() {
            float s = clamp((${core ? "-1.55" : "-0.95"} - vP.y) / 3.6, 0.0, 1.0);
            float fade = (1.0 - s) * (1.0 - s);
            float flick = 0.7 + 0.6 * vnoise(vec3(vP.x * 3.0, vP.y * 2.0 + uTime * 6.0, vP.z * 3.0));
            vec3 tint = ${core ? "vec3(1.0, 0.62, 0.32)" : "vec3(0.62, 0.78, 1.0)"};
            float k = fade * flick * pow(max(vFace, 0.0), 1.5) * uOn * ${core ? "0.32" : "0.08"};
            gl_FragColor = vec4(tint * k, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: hazeU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
    );
  const haze = kit.group(eng);
  const coreVeil: [number, number][] = [];
  const fanVeil: [number, number][] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    coreVeil.push([0.37 + 0.3 * t, -1.55 - 3.6 * t]);
    fanVeil.push([0.97 + 0.22 * t, -0.95 - 3.6 * t]);
  }
  kit.mesh(fullLathe(coreVeil.reverse(), 32), hazeMat(true), haze).userData.noGhost = true;
  kit.mesh(fullLathe(fanVeil.reverse(), 40), hazeMat(false), haze).userData.noGhost = true;

  // The test stand: a gantry behind the engine, arms reaching over it, and the pylon it hangs from.
  const stand = kit.group(root);
  const beam = (a: Vec, b: Vec, r: number) =>
    kit.mesh(
      kit.tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], r, 2, 6),
      m.dark,
      stand,
    );
  for (const x of [-0.95, 0.95]) {
    beam([x, 0, -1.6], [x, 4.35, -1.6], 0.07);
    beam([x, 4.3, -1.6], [x * 0.55, 4.3, 0], 0.06);
    beam([x, 1.2, -1.6], [x * 0.55, 4.3, -0.4], 0.035);
    kit.mesh(kit.box(0.4, 0.06, 0.4), m.dark, stand, [x, 0.03, -1.6]);
  }
  beam([-0.95, 4.35, -1.6], [0.95, 4.35, -1.6], 0.07);
  beam([-0.52, 4.3, 0], [0.52, 4.3, 0], 0.06);
  kit.part(stand, [0, 0.5, -0.5], [0, 0, 0], 0);
  const pylon = kit.group(root);
  kit.mesh(
    kit.box(1.5, 0.78, 0.2, 0.05),
    kit.std({ color: "#dfe2e6", roughness: 0.4, metalness: 0.2 }),
    pylon,
    [0.2, 3.93, 0],
  );
  kit.mesh(kit.box(0.5, 0.08, 0.5, 0.02), m.dark, pylon, [0.2, 4.29, 0]);
  kit.part(pylon, [0, 0.6, 0], [0.2, 0, 0], 1);

  // What makes the fuel: panels for power, an air capture unit, a synthesis column, a tank.
  const sunAz = look[0] - 0.95;
  const plant = kit.group(root);
  const cells = kit.canvas(128, 192, (g) => {
    g.fillStyle = "#0d1a33";
    g.fillRect(0, 0, 128, 192);
    g.fillStyle = "#1b2d52";
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 4; x++) g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
    g.fillStyle = "#8f9aae";
    for (let y = 0; y < 6; y++) g.fillRect(0, y * 32 + 15, 128, 1);
  });
  const cellMat = kit.std({ map: cells, color: "#ffffff", roughness: 0.25, metalness: 0.3 });
  const panels: THREE.Group[] = [];
  for (const [x, z] of [
    [4.1, -0.95],
    [4.1, -2.15],
  ] as [number, number][]) {
    const pg = kit.group(plant, [x, 0, z]);
    kit.mesh(kit.cyl(0.035, 0.035, 0.6, 8), m.alu, pg, [0, 0.3, 0]);
    // Tilted toward the Sun the stage sets, a little steeper than flat.
    const face = kit.group(pg, [0, 0.62, 0], [0, -sunAz, 0]);
    const tilt = kit.group(face, [0, 0, 0], [0, 0, 0.96]);
    kit.mesh(kit.box(0.04, 0.98, 1.05), m.alu, tilt);
    kit.mesh(
      kit.keep(new T.PlaneGeometry(1.0, 0.94)),
      cellMat,
      tilt,
      [0.022, 0, 0],
      [0, Math.PI / 2, 0],
    );
    panels.push(pg);
  }
  kit.part(panels[0] as THREE.Group, [0.25, 0.7, 0.2], [0, 0, 0.2], 8);
  kit.part(panels[1] as THREE.Group, [0.25, 0.75, -0.2], [0, 0, 0.2], 8.3);

  const dac = kit.group(plant, [3.05, 0, -2.5]);
  kit.mesh(
    kit.box(1.3, 0.76, 0.72, 0.04),
    kit.std({ color: "#d6d8d4", roughness: 0.55, metalness: 0.1 }),
    dac,
    [0, 0.38, 0],
  );
  // Louvres where the air leaves the unit.
  for (let k = 0; k < 4; k++)
    kit.mesh(kit.box(0.02, 0.5, 0.74), m.dark, dac, [-0.5 + k * 0.33, 0.38, 0]);
  const fans: THREE.Group[] = [];
  for (const x of [-0.38, 0, 0.38]) {
    kit.mesh(kit.cyl(0.17, 0.17, 0.08, 32, true), m.dark, dac, [x, 0.8, 0]);
    const f = kit.group(dac, [x, 0.8, 0]);
    for (let b = 0; b < 5; b++) {
      const arm = kit.group(f, [0, 0, 0], [0, (b * Math.PI * 2) / 5, 0]);
      kit.mesh(kit.box(0.14, 0.008, 0.05), m.alu, arm, [0.08, 0, 0], [0.4, 0, 0]);
    }
    kit.spinner(f, "y");
    fans.push(f);
  }
  kit.part(dac, [0.1, 0.5, -0.6], [0, 0.3, 0], 9);

  const column = kit.group(plant, [3.4, 0, -1.25]);
  kit.mesh(kit.cyl(0.19, 0.19, 1.2, 28), m.steel, column, [0, 0.6, 0]);
  kit.mesh(kit.cyl(0.2, 0.2, 0.05, 28), m.dark, column, [0, 1.2, 0]);
  const columnGlow = kit.std({ color: "#111111", emissive: kit.accent, emissiveIntensity: 0 });
  kit.mesh(kit.cyl(0.195, 0.195, 0.5, 28, true), columnGlow, column, [0, 0.62, 0]);
  kit.part(column, [0.4, 0.4, 0.1], [0, 0, 0.25], 10);

  const tank = kit.group(plant, [2.45, 0, -1.25]);
  kit.mesh(
    kit.cyl(0.3, 0.3, 0.95, 32),
    kit.std({ color: "#eef0f2", roughness: 0.35, metalness: 0.2 }),
    tank,
    [0, 0.42, 0],
    [0, 0, Math.PI / 2],
  );
  for (const x of [-0.48, 0.48])
    kit
      .mesh(
        kit.keep(new T.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
        m.steel,
        tank,
        [x, 0.42, 0],
        [0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2],
      )
      .scale.set(1, 0.35, 1);
  for (const x of [-0.3, 0.3]) kit.mesh(kit.box(0.08, 0.16, 0.5), m.dark, tank, [x, 0.08, 0]);
  // A sight glass on the tank's near side shows the fuel rising in it.
  kit.mesh(
    kit.box(0.5, 0.36, 0.02),
    kit.std({ color: "#1a1d22", roughness: 0.2 }),
    tank,
    [0, 0.42, 0.29],
  );
  const level = kit.group(tank, [0, 0.25, 0.302]);
  const fuelFill = kit.mesh(
    kit.box(0.46, 0.32, 0.01),
    kit.std({ color: "#3a2a10", emissive: fuelGlow, emissiveIntensity: 0.9 }),
    level,
    [0, 0.16, 0],
  );
  fuelFill.userData.noGhost = true;
  // Every engine on the flight line shows its own tank filling.
  kit.live(level);
  kit.part(tank, [-0.1, 0.6, 0.3], [0, 0, 0.2], 11);

  // Pipes: air capture to column, column to tank, and the long fuel line to the engine.
  const pipes = kit.group(root);
  const linePts: Vec[] = [
    [1.98, 0.3, -1.25],
    [1.55, 0.1, -1.4],
    [1.12, 0.1, -1.6],
    [1.04, 0.5, -1.62],
    [1.04, 3.6, -1.62],
    [1.0, 4.18, -1.5],
    [0.62, 4.2, -0.6],
    [0.45, 4.15, -0.05],
    [0.35, 3.9, 0],
    [0.3, 3.4, 0],
  ];
  const fuelCurve = new T.CatmullRomCurve3(
    linePts.map((p) => new T.Vector3(...p)),
    false,
    "catmullrom",
    0.2,
  );
  kit.mesh(kit.tube(linePts, 0.028, 96, 8), m.copper, pipes);
  const airPts: Vec[] = [
    [3.25, 0.45, -2.13],
    [3.3, 0.35, -1.75],
    [3.34, 0.25, -1.45],
  ];
  const airCurve = new T.CatmullRomCurve3(
    airPts.map((p) => new T.Vector3(...p)),
    false,
    "catmullrom",
    0.2,
  );
  kit.mesh(kit.tube(airPts, 0.03, 16, 8), m.alu, pipes);
  kit.mesh(
    kit.tube(
      [
        [3.21, 0.3, -1.25],
        [3.05, 0.36, -1.25],
        [2.92, 0.42, -1.25],
      ],
      0.03,
      8,
      8,
    ),
    m.alu,
    pipes,
  );
  // Power from the panels to the column and the capture unit.
  kit.mesh(
    kit.tube(
      [
        [4.1, 0.05, -0.95],
        [3.9, 0.03, -1.25],
        [3.55, 0.05, -1.25],
      ],
      0.015,
      12,
      6,
    ),
    m.rubber,
    pipes,
  );
  kit.mesh(
    kit.tube(
      [
        [4.1, 0.05, -2.15],
        [3.85, 0.03, -2.4],
        [3.7, 0.12, -2.5],
      ],
      0.015,
      12,
      6,
    ),
    m.rubber,
    pipes,
  );
  kit.part(pipes, [0, 0.35, 0], [0, 0, 0], 12);

  kit.shadow(2.3, 1.4, root, [0, 0.005, 0], 0.6);
  kit.shadow(1.6, 1.3, root, [3.2, 0.006, -1.7], 0.5);

  // Beads of fuel running up the line, and of captured air running to the column.
  const beadMat = kit.std({ color: "#2a1c08", emissive: fuelGlow, emissiveIntensity: 2.2 });
  const airBeadMat = kit.std({
    color: "#1a2430",
    emissive: new T.Color("#bfe3ff"),
    emissiveIntensity: 1.4,
  });
  const NB = kit.count(26, 14);
  const NA = 6;
  const beads = new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.045, 10, 6)), beadMat, NB);
  const airBeads = new T.InstancedMesh(kit.keep(new T.SphereGeometry(0.04, 8, 6)), airBeadMat, NA);
  for (const b of [beads, airBeads]) {
    b.frustumCulled = false;
    kit.keep(b);
    kit.solo(b);
    b.userData.noGhost = true;
    root.add(b);
  }

  // Air streaming into the intake and out through the bypass and the hot core, and air drawn
  // down into the capture unit's fans.
  const NS = kit.count(64, 24);
  const ND = 9;
  const streakMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const streaks = new T.InstancedMesh(
    kit.keep(new T.BoxGeometry(1, 0.012, 0.012)),
    streakMat,
    NS + ND,
  );
  streaks.frustumCulled = false;
  kit.keep(streaks);
  kit.solo(streaks);
  streaks.userData.noGhost = true;
  root.add(streaks);
  const lanes = Array.from({ length: NS }, () => ({
    r: 0.15 + kit.rand() * 1.75,
    a: kit.rand() * Math.PI * 2,
    o: kit.rand(),
  }));
  const drops = Array.from({ length: ND }, (_, j) => ({
    x: -0.38 + (j % 3) * 0.38,
    o: kit.rand(),
  }));
  const col = new T.Color();
  const cool = new T.Color("#a9c8ff");
  const warm = new T.Color("#ffab66");
  for (let j = 0; j < NS + ND; j++) streaks.setColorAt(j, col.setRGB(0, 0, 0));
  const mm = new T.Matrix4();
  const q = new T.Quaternion();
  const down = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2);
  const sv = new T.Vector3();
  const v = new T.Vector3();
  const coreR = (x: number) =>
    x > 0.9
      ? 0.42
      : x > -0.2
        ? 0.42 - 0.09 * ((0.9 - x) / 1.1)
        : x > -0.75
          ? 0.33
          : 0.33 + 0.06 * Math.min(1, (-0.75 - x) / 0.8);

  const lp = phase();
  const hpClock = phase();
  const air = phase();
  const fuelClock = phase();
  const dacClock = phase();

  return {
    root,
    size: 3.4,
    centre: [1.0, 1.7, -0.7],
    setting: "ground",
    look,
    lookFar: 0.2,
    layout: { kind: "grid", spacing: [10, 7.5], count: 300, jitter: 0.02, yaw: "same" },
    update(time, _dt, run, p) {
      const glow = kit.fade;
      // The plant wakes first: captured air to the column, fuel into the tank.
      const capture = ramp(p, 0.14, 0.24);
      const made = ramp(p, 0.18, 0.26);
      const fill = ramp(p, 0.18, 0.32);
      // Then fuel runs up the line while the starter turns the fan, and the combustor lights.
      const reach = ramp(p, 0.24, 0.32);
      const fed = ramp(p, 0.3, 0.33);
      const spool = 0.18 * ramp(p, 0.22, 0.3) + 0.82 * ramp(p, 0.31, 0.44);
      const lit = ramp(p, 0.31, 0.37);
      const speed = kit.speed;

      // Spools: the fan turns about a turn a second at full power, the core faster.
      const lpA = lp(time, 6.5 * speed * spool) + 2.5 * ramp(p, 0.22, 1);
      fanSpin.rotation.y = lpA;
      lptSpin.rotation.y = lpA;
      hpSpin.rotation.y = hpClock(time, 10 * speed * spool) + 4 * ramp(p, 0.22, 1);
      const dacA = dacClock(time, 5 * speed * run);
      for (let i = 0; i < fans.length; i++) {
        const f = fans[i] as (typeof fans)[number];
        f.rotation.y = dacA * (1 + 0.07 * i) + i;
      }

      const flick = 0.9 + 0.1 * Math.sin(time * 23 + p * 50) * Math.sin(time * 7.3);
      liner.emissiveIntensity = 2.4 * lit * flick * glow;
      hotHPT.emissiveIntensity = 0.7 * lit * glow;
      hotLPT.emissiveIntensity = 0.25 * lit * glow;
      flame.material.opacity = 0.5 * lit * flick * glow;
      manifold.emissiveIntensity = 1.2 * fed * glow;
      columnGlow.emissiveIntensity = 1.6 * made * glow * (0.85 + 0.15 * Math.sin(time * 1.3));
      level.scale.y = Math.max(0.02, 0.12 + 0.8 * fill);
      hazeU.uTime.value = time + p * 3;
      hazeU.uOn.value = lit * spool * glow;

      // Fuel beads run up the line behind a front that reaches the engine as it lights.
      const cf = fuelClock(time, 0.22 * speed * run) + 2.5 * p;
      for (let j = 0; j < NB; j++) {
        const u = mod(cf + j / NB, 1);
        const s = ramp(reach * 1.04 - u, 0, 0.04) * ramp(u, 0, 0.03) * (1 - ramp(u, 0.97, 1));
        fuelCurve.getPointAt(u, v);
        sv.setScalar(Math.max(1e-4, s));
        beads.setMatrixAt(j, mm.compose(v, q, sv));
      }
      beads.instanceMatrix.needsUpdate = true;
      beadMat.emissiveIntensity = 2.2 * glow;
      const ca = dacA * 0.05 + 1.3 * p;
      for (let j = 0; j < NA; j++) {
        const u = mod(ca + j / NA, 1);
        const s = capture * ramp(u, 0, 0.1) * (1 - ramp(u, 0.85, 1));
        airCurve.getPointAt(u, v);
        sv.setScalar(Math.max(1e-4, s));
        airBeads.setMatrixAt(j, mm.compose(v, q, sv));
      }
      airBeads.instanceMatrix.needsUpdate = true;

      // Air through the engine. A streak follows its lane in, through and out, and fades at
      // both ends of its trip.
      const airRun = air(time, 0.5 * speed * spool);
      const ac = airRun + 1.5 * p;
      const len = 0.15 + 0.55 * spool;
      for (let j = 0; j < NS; j++) {
        const ln = lanes[j] as (typeof lanes)[number];
        const s = mod(ac + ln.o, 1);
        const x = 6.5 - 13 * s;
        // Lanes far out pass round the nacelle; the rest close in on the core or the bypass duct
        // ahead of the lip, so no lane jumps as it enters.
        const enters = ln.r < 1.35;
        const rin = 0.36 + 0.6 * (ln.r / 1.35);
        const core = enters && rin < 0.52;
        const rt = core ? 0.42 : Math.min(0.94, Math.max(0.62, rin));
        let r: number;
        if (!enters) r = ln.r + 0.25 * Math.exp(-((x - 0.3) * (x - 0.3)) / 2);
        else if (x > 1.6) r = rt + (ln.r - rt) * ramp(x, 1.6, 6.5);
        else if (core) r = x > -1.55 ? coreR(x) : 0.39 + 0.05 * (-1.55 - x);
        else r = x > -0.95 ? rt : rt * (1 - 0.04 * Math.min(1, (-0.95 - x) / 2));
        v.set(x, AXIS + r * Math.sin(ln.a), r * Math.cos(ln.a));
        sv.set(len, 1, 1);
        streaks.setMatrixAt(j, mm.compose(v, q.identity(), sv));
        const ends = ramp(s, 0, 0.12) * (1 - ramp(s, 0.85, 1));
        const hot = core && x < -0.3;
        col.copy(hot ? warm : cool).multiplyScalar(spool * ends * (hot ? 0.9 : 0.4) * glow);
        streaks.setColorAt(j, col);
      }
      // Air drawn down into the capture unit.
      const dc = dacA * 0.06 + p;
      for (let j = 0; j < ND; j++) {
        const d = drops[j] as (typeof drops)[number];
        const s = mod(dc + d.o, 1);
        v.set(3.05 + d.x, 2.0 - 1.15 * s, -2.5 + 0.12 * Math.sin(j * 2.1));
        sv.set(0.18, 1, 1);
        streaks.setMatrixAt(NS + j, mm.compose(v, down, sv));
        col
          .copy(cool)
          .multiplyScalar(capture * ramp(s, 0, 0.2) * (1 - ramp(s, 0.75, 1)) * 0.45 * glow);
        streaks.setColorAt(NS + j, col);
      }
      streaks.instanceMatrix.needsUpdate = true;
      if (streaks.instanceColor) streaks.instanceColor.needsUpdate = true;
    },
  };
}
