/**
 * A chip whose logic gives back the energy it switches with, in place of the processor (acts
 * pendulum and resonator). On the die, rows of gates sit along clock lines. A resonant power clock
 * swings charge out along every line into the gates and draws it back again, so the light runs
 * out, slows, turns and returns, like a pendulum's bob, instead of streaming one way and being
 * thrown off as heat. The energy rocks between the clock and the gates; the little lost on each
 * swing shows as a faint warm glow over the die.
 *
 * In the pendulum act the clock is an inductor coil on the board beside the package, its field
 * loops brightening as the gates empty into it. In the resonator act the clock is a row of tiny
 * acoustic resonators along the die's own edge, one per line, each bowing as it rings. The fleet
 * is a hall of boards, every die rocking at its own phase.
 */
import type * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, mix, phase, ramp } from "./kit.ts";

type Mode = "coil" | "acoustic";

/** A box placed in a merged mesh, with the values its shader reads per vertex. */
type Piece = {
  w: number;
  h: number;
  d: number;
  at: [number, number, number];
  attrs: Record<string, number | ((x: number, y: number, z: number) => number)>;
  segs?: [number, number, number];
};

export default function adiabatic(kit: Kit, mode: Mode): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const coil = mode === "coil";
  // The die's side, how many clock lines cross it and how many gates hang off each.
  const D = coil ? 1.6 : 2.3;
  const LINES = coil ? 10 : 12;
  const GATES = coil ? 12 : 16;
  // The lines run from the clock's edge (s = 0) to the far edge (s = 1) along the die's local x.
  const x0 = coil ? -D / 2 + 0.1 : -D / 2 + 0.36;
  const x1 = D / 2 - 0.1;
  const L = x1 - x0;
  const lineZ = (i: number) => -D / 2 + 0.16 + ((D - 0.32) * (i + 0.5)) / LINES;

  const merge = (pieces: Piece[]) => {
    const geos = pieces.map((pc) => {
      const g = new T.BoxGeometry(pc.w, pc.h, pc.d, ...(pc.segs ?? [1, 1, 1]));
      g.translate(...pc.at);
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (const [name, val] of Object.entries(pc.attrs)) {
        const a = new Float32Array(pos.count);
        for (let k = 0; k < pos.count; k++)
          a[k] = typeof val === "number" ? val : val(pos.getX(k), pos.getY(k), pos.getZ(k));
        g.setAttribute(name, new T.BufferAttribute(a, 1));
      }
      return g;
    });
    const out = mergeGeometries(geos) as THREE.BufferGeometry;
    for (const g of geos) g.dispose();
    return kit.keep(out);
  };

  // The clock, shared by every shader: its phase, how far it swings, and the small lag from line
  // to line as the clock reaches them in turn.
  const clockU = {
    uTheta: { value: 0 },
    uAmp: { value: 0 },
    uLag: { value: 0.35 },
    uOn: { value: 0 },
    cColour: { value: kit.accent.clone() },
  };
  const FRONT = /* glsl */ `
    float frontAt(float row) {
      return uAmp * (0.5 - 0.5 * cos(uTheta + vPh - row * uLag));
    }`;
  // Each copy in the hall swings at its own phase, as separate chips with their own clocks would.
  // Every part of one copy stands in the same cell of the fleet's grid, so they share a phase; the
  // machine in front, not instanced, keeps phase zero, in step with the bobs drawn from script.
  const SPACING = coil ? 5.8 : 3.9;
  const PHASE = /* glsl */ `
    float copyPhase() {
      #ifdef USE_INSTANCING
      vec2 cell = floor(instanceMatrix[3].xz / ${SPACING.toFixed(2)} + 0.5);
      return 6.2832 * fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      #else
      return 0.0;
      #endif
    }`;
  const UNIFORMS = /* glsl */ `
    uniform float uTheta;
    uniform float uAmp;
    uniform float uLag;
    uniform float uOn;
    uniform vec3 cColour;
    varying float vPh;`;

  // The board, the package and the die.
  const silicon = kit.std({ color: "#1b2331", roughness: 0.32, metalness: 0.45 });
  if (coil) {
    const board = kit.group(root);
    const pcb = kit.std({ color: "#0f2a20", roughness: 0.6, metalness: 0.1 });
    kit.mesh(kit.box(5.2, 0.08, 5.2, 0.02), pcb, board, [0, 0.04, 0.3]);
    // A few parts round the package, so the board reads as a board.
    const smd: [number, number][] = [
      [-1.8, -1.2],
      [-1.6, 0.9],
      [1.7, -1.0],
      [1.8, 0.8],
      [-0.9, -1.75],
      [0.9, -1.8],
      [-1.75, 2.0],
      [1.7, 2.1],
    ];
    for (const [k, [x, z]] of smd.entries())
      kit.mesh(kit.box(0.16, 0.06, 0.09, 0.01), k % 2 ? m.dark : m.paint, board, [x, 0.11, z]);
    kit.part(board, [0, -0.3, 0], [0, 0, 0], 0);
    const pkg = kit.group(root);
    kit.mesh(
      kit.box(2.3, 0.1, 2.3, 0.02),
      kit.std({ color: "#20232a", roughness: 0.5 }),
      pkg,
      [0, 0.13, 0],
    );
    kit.part(pkg, [0, 0.6, 0], [0, 0, 0.2], 1);
  } else {
    const pkg = kit.group(root);
    const ceramic = kit.std({ color: "#d8d3c6", roughness: 0.65, metalness: 0 });
    kit.mesh(kit.box(3.3, 0.14, 3.3, 0.03), ceramic, pkg, [0, 0.09, 0]);
    kit.mesh(kit.box(2.5, 0.006, 2.5), m.gold, pkg, [0, 0.163, 0]);
    // The package's bond pads, round the cavity.
    const pads: Piece[] = [];
    for (let side = 0; side < 4; side++)
      for (let k = 0; k < 9; k++) {
        const u = -1.1 + (2.2 * (k + 0.5)) / 9;
        const at: [number, number, number] =
          side === 0
            ? [u, 0.162, 1.42]
            : side === 1
              ? [u, 0.162, -1.42]
              : side === 2
                ? [1.42, 0.162, u]
                : [-1.42, 0.162, u];
        pads.push({
          w: side < 2 ? 0.12 : 0.18,
          h: 0.006,
          d: side < 2 ? 0.18 : 0.12,
          at,
          attrs: {},
        });
      }
    kit.mesh(merge(pads), m.gold, pkg);
    kit.part(pkg, [0, 0.5, 0], [0, 0, 0.15], 1);
  }
  const top = coil ? 0.18 : 0.166;
  // The die is built along its own x and turned so its clock edge faces the coil, or the camera.
  const dieRig = kit.group(root, [0, top, 0], [0, coil ? Math.PI / 2 : Math.PI, 0]);
  const die = kit.group(dieRig);
  kit.mesh(kit.box(D, 0.06, D, 0.01), silicon, die, [0, 0.03, 0]);

  // The gates: one merged mesh, each gate carrying how far along its line it sits.
  const gates: Piece[] = [];
  const lines: Piece[] = [];
  for (let i = 0; i < LINES; i++) {
    const z = lineZ(i);
    const row = i / LINES;
    lines.push({
      w: L,
      h: 0.004,
      d: 0.016,
      at: [(x0 + x1) / 2, 0.063, z],
      attrs: { aS: (x) => (x - x0) / L, aRow: row },
    });
    for (let j = 0; j < GATES; j++) {
      const s = (j + 0.5) / GATES;
      gates.push({
        w: (L / GATES) * 0.62,
        h: 0.022,
        d: ((D - 0.32) / LINES) * 0.42,
        at: [x0 + s * L, 0.071, z + ((D - 0.32) / LINES) * 0.3],
        attrs: { aS: s, aRow: row },
      });
    }
  }
  const gateMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        attribute float aS;
        attribute float aRow;
        varying float vS;
        varying float vRow;
        varying float vShade;
        varying float vPh;
        ${PHASE}
        void main() {
          vS = aS;
          vRow = aRow;
          vPh = copyPhase();
          vShade = 0.45 + 0.55 * max(normal.y, 0.0);
          ${LOCAL}
          gl_Position = projectionMatrix * modelViewMatrix * local;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        ${UNIFORMS}
        varying float vS;
        varying float vRow;
        varying float vShade;
        ${FRONT}
        void main() {
          float front = frontAt(vRow);
          // A gate holds charge while the swing reaches past it, and gives it back as it recedes.
          float charged = 1.0 - smoothstep(front - 0.07, front + 0.005, vS);
          vec3 c = vec3(0.07, 0.08, 0.1) * vShade + cColour * charged * (0.35 + 0.75 * vShade) * uOn;
          gl_FragColor = vec4(c, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: clockU,
    }),
  );
  kit.mesh(merge(gates), gateMat, die);
  const lineMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        attribute float aS;
        attribute float aRow;
        varying float vS;
        varying float vRow;
        varying float vPh;
        ${PHASE}
        void main() {
          vS = aS;
          vRow = aRow;
          vPh = copyPhase();
          ${LOCAL}
          gl_Position = projectionMatrix * modelViewMatrix * local;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        ${UNIFORMS}
        varying float vS;
        varying float vRow;
        ${FRONT}
        void main() {
          float front = frontAt(vRow);
          float fill = 1.0 - smoothstep(front - 0.02, front + 0.02, vS);
          float e = vS - front;
          float bob = exp(-e * e * 900.0) * smoothstep(0.0, 0.05, uAmp);
          gl_FragColor = vec4(cColour * (0.2 + 0.25 * fill + 1.6 * bob) * uOn, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: clockU,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const lineMesh = kit.mesh(merge(lines), lineMat, die);
  lineMesh.userData.noGhost = true;
  // A bright bob on each line, at the swing's front, for bloom to catch.
  const bobs: THREE.Sprite[] = [];
  for (let i = 0; i < LINES; i++) {
    const b = kit.glow(kit.accent.clone(), 0.16, die, [x0, 0.08, lineZ(i)], 0);
    kit.solo(b);
    b.userData.noGhost = true;
    bobs.push(b);
  }
  kit.part(dieRig, [0, 0.9, 0], [0, 0.5, 0], 2);

  // The clock itself.
  const fieldMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone(),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const coilCopper = kit.std({
    color: "#d07a3c",
    roughness: 0.3,
    metalness: 1,
    emissive: kit.accent,
    emissiveIntensity: 0,
  });
  const busMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone(),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const resU = { ...clockU, uBow: { value: 0.026 } };
  if (coil) {
    // An air-core inductor standing on the board, wired to the package edge by a wide trace.
    const CZ = 1.85;
    const ind = kit.group(root, [0, 0.08, CZ]);
    const TURNS = 7;
    const pts: [number, number, number][] = [];
    for (let k = 0; k <= TURNS * 24; k++) {
      const t = k / (TURNS * 24);
      const a = t * TURNS * Math.PI * 2;
      pts.push([Math.cos(a) * 0.26, 0.1 + t * 0.6, Math.sin(a) * 0.26]);
    }
    kit.mesh(kit.tube(pts, 0.024, TURNS * 40, 6), coilCopper, ind);
    kit.mesh(
      kit.tube(
        [
          [0.26, 0.1, 0],
          [0.3, 0.04, -0.1],
          [0.2, 0.01, -0.34],
        ],
        0.024,
        10,
        6,
      ),
      coilCopper,
      ind,
    );
    kit.mesh(
      kit.tube(
        [
          [0.26, 0.7, 0],
          [0.36, 0.5, -0.12],
          [0.34, 0.1, -0.3],
          [-0.15, 0.01, -0.36],
        ],
        0.024,
        16,
        6,
      ),
      coilCopper,
      ind,
    );
    kit.mesh(kit.cyl(0.34, 0.34, 0.02, 32), m.dark, ind, [0, 0.01, 0]);
    // The field the coil holds while the gates are empty: loops up through it and round outside.
    for (let k = 0; k < 4; k++) {
      const az = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const loop: [number, number, number][] = [];
      for (let j = 0; j < 24; j++) {
        const al = (j / 24) * Math.PI * 2;
        const rr = 0.36 + 0.32 * Math.cos(al);
        loop.push([Math.cos(az) * rr, 0.4 + 0.46 * Math.sin(al), Math.sin(az) * rr]);
      }
      const f = kit.mesh(kit.tube(loop, 0.008, 48, 4, true), fieldMat, ind);
      f.userData.noGhost = true;
    }
    kit.part(ind, [0, 0.9, 0.5], [0, 0.6, 0], 3);
    const bus = kit.group(root);
    kit.mesh(kit.box(0.5, 0.012, 0.5), m.copper, bus, [0, 0.086, 1.38]);
    const glowBus = kit.mesh(kit.box(0.44, 0.004, 0.46), busMat, bus, [0, 0.095, 1.38]);
    glowBus.userData.noGhost = true;
    kit.part(bus, [0, 0.3, 0.2], [0, 0, 0], 2.5);
  } else {
    // A row of resonators along the die's clock edge, one per line: each a beam held at both ends
    // over its electrode, bowing as it rings. Built along the die's local frame.
    const beams: Piece[] = [];
    const anchors: Piece[] = [];
    const pads: Piece[] = [];
    const BL = ((D - 0.32) / LINES) * 0.8;
    const rx = -D / 2 + 0.18;
    for (let i = 0; i < LINES; i++) {
      const z = lineZ(i);
      const row = i / LINES;
      beams.push({
        w: 0.1,
        h: 0.012,
        d: BL,
        at: [rx, 0.092, z],
        attrs: { aRow: row, aU: (_x, _y, zz) => (zz - z) / BL + 0.5 },
        segs: [1, 1, 12],
      });
      for (const e of [-1, 1])
        anchors.push({ w: 0.1, h: 0.03, d: 0.02, at: [rx, 0.075, z + (e * BL) / 2], attrs: {} });
      pads.push({ w: 0.08, h: 0.004, d: BL * 0.8, at: [rx, 0.062, z], attrs: {} });
      // The short link from each resonator to its line.
      pads.push({
        w: x0 - rx - 0.04,
        h: 0.004,
        d: 0.012,
        at: [(rx + x0) / 2 + 0.02, 0.062, z],
        attrs: {},
      });
    }
    kit.mesh(merge(pads), m.gold, die);
    kit.mesh(merge(anchors), m.steel, die);
    const resMat = kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          attribute float aRow;
          attribute float aU;
          uniform float uTheta;
          uniform float uLag;
          uniform float uAmp;
          uniform float uBow;
          varying float vShade;
          varying float vStrain;
          ${PHASE}
          void main() {
            vec3 p = position;
            // The first bending mode of a beam held at both ends, at the clock's own phase.
            float bend = sin(3.14159 * clamp(aU, 0.0, 1.0));
            float ring = cos(uTheta + copyPhase() - aRow * uLag);
            p.y += uBow * uAmp * ring * bend;
            vShade = 0.45 + 0.55 * max(normal.y, 0.0);
            vStrain = abs(ring) * bend * uAmp;
            vec4 local = vec4(p, 1.0);
            #ifdef USE_INSTANCING
            local = instanceMatrix * local;
            #endif
            gl_Position = projectionMatrix * modelViewMatrix * local;
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uOn;
          uniform vec3 cColour;
          varying float vShade;
          varying float vStrain;
          void main() {
            vec3 c = vec3(0.62, 0.65, 0.7) * vShade * 0.8 + cColour * vStrain * 0.9 * uOn;
            gl_FragColor = vec4(c, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: resU,
      }),
    );
    const res = kit.mesh(merge(beams), resMat, die);
    res.userData.noGhost = true;
    // Gold wires from the die's edge pads down to the package.
    const wires = kit.group(root);
    const wireGeo: THREE.BufferGeometry[] = [];
    for (let side = 0; side < 4; side++)
      for (let k = 0; k < 9; k++) {
        const u = -1.1 + (2.2 * (k + 0.5)) / 9;
        const inner = D / 2 - 0.05;
        const outer = 1.42;
        const p = (r: number, y: number): [number, number, number] =>
          side === 0
            ? [u * 0.92, y, r]
            : side === 1
              ? [u * 0.92, y, -r]
              : side === 2
                ? [r, y, u * 0.92]
                : [-r, y, u * 0.92];
        const pts = [
          p(inner, top + 0.062),
          p(inner + 0.06, top + 0.2),
          p((inner + outer) / 2 + 0.05, top + 0.14),
          p(outer, 0.166),
        ];
        const curve = new T.CatmullRomCurve3(pts.map((x) => new T.Vector3(...x)));
        wireGeo.push(new T.TubeGeometry(curve, 10, 0.006, 4, false));
      }
    kit.mesh(
      kit.keep(mergeGeometries(wireGeo) as THREE.BufferGeometry),
      m.gold,
      wires,
    ).userData.noGhost = true;
    for (const g of wireGeo) g.dispose();
    kit.part(wires, [0, 0.45, 0], [0, 0, 0], 3);
  }

  // What each swing loses, as a faint warm glow over the die.
  const heat = kit.glow(new T.Color("#ff8a3c"), D * 1.3, root, [0, top + 0.12, 0], 0);
  kit.solo(heat);
  heat.userData.noGhost = true;

  const clock = phase();
  return {
    root,
    size: coil ? 2.5 : 2.3,
    centre: coil ? [0, 0.3, 0.45] : [0.15, 0.2, 0],
    setting: "floor",
    look: coil ? [0.4, 0.5] : [-0.25, 0.86],
    lookFar: coil ? 0.5 : 0.55,
    layout: coil
      ? { kind: "grid", spacing: [5.8, 5.8], count: 480, jitter: 0, yaw: "same" }
      : { kind: "grid", spacing: [3.9, 3.9], count: 600, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The swing starts small once the chip is whole and grows to full reach.
      const amp = ramp(p, 0.2, 0.36);
      const th = Math.PI * 2 * (clock(time, 0.55 * kit.speed * run) + 2 * p);
      clockU.uTheta.value = th;
      clockU.uAmp.value = amp;
      clockU.uOn.value = power;
      for (let i = 0; i < LINES; i++) {
        const front = amp * (0.5 - 0.5 * Math.cos(th - (i / LINES) * clockU.uLag.value));
        const b = bobs[i] as THREE.Sprite;
        b.position.x = x0 + front * L;
        b.material.opacity = 0.55 * power * ramp(amp, 0, 0.3);
      }
      // The clock holds the energy while the gates are empty, and the current through the link is
      // greatest halfway through each swing.
      const held = amp * (0.5 + 0.5 * Math.cos(th));
      const current = amp * Math.abs(Math.sin(th));
      fieldMat.opacity = 0.42 * held * power;
      coilCopper.emissiveIntensity = 0.35 * held * power;
      busMat.opacity = 0.5 * current * power;
      // The loss: a heavy share at first, a sliver once the clock recovers nearly all of it.
      const loss = coil ? mix(0.6, 0.1, ramp(p, 0.45, 0.85)) : mix(0.45, 0.12, ramp(p, 0.3, 0.7));
      heat.material.opacity = 0.32 * loss * amp * (0.55 + 0.45 * current) * kit.fade;
    },
  };
}
