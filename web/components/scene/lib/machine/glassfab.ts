/**
 * A vacuum chamber in place of the chip (act glass), for a fab that draws circuits on glass. A
 * steel-framed box with glass walls stands on its table; a turbo pump at its side pulls it down,
 * the gauge's needle falling and the chamber's light turning from amber to the record's colour.
 * Then a laser head on a gantry above traces circuit after circuit across the coated sheet inside:
 * it moves to each line's start with the beam off, burns along it, and the line it leaves cools from
 * white heat to copper. The fleet is a hall of chambers.
 */
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, LOCAL, type Model, phase, ramp } from "./kit.ts";

/** The sheet, its canvas, and how many circuit lines are drawn on it. */
const SW = 2.2;
const SD = 1.4;
const CW = 512;
const CH = 320;
const P = 12;
const SHEET_Y = 0.882;

type Pt = [number, number];

/** Manhattan routes between pads, each a list of canvas points, row by row and each starting near
 * where the last one ended, so the head's moves between lines are short. */
function routes(kit: Kit): Pt[][] {
  const r = kit.rand;
  const out: Pt[][] = [];
  for (let i = 0; i < P; i++) {
    const row = 26 + i * ((CH - 52) / (P - 1));
    const x0 = 24 + r() * 120;
    const x1 = CW - 24 - r() * 120;
    const y1 = Math.min(CH - 22, Math.max(22, row + (r() - 0.5) * 90));
    const xm = x0 + (0.3 + 0.4 * r()) * (x1 - x0);
    const pts: Pt[] = [
      [x0, row],
      [xm, row],
      [xm, y1],
      [x1, y1],
    ];
    out.push(i % 2 ? pts.reverse() : pts);
  }
  return out;
}

const length = (pts: Pt[]) => {
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    n += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return n;
};

/** The point a share t of the way along a route. */
function along(pts: Pt[], total: number, t: number, out: Pt): Pt {
  let left = Math.min(1, Math.max(0, t)) * total;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= len || i === pts.length - 1) {
      const k = len > 0 ? Math.min(1, left / len) : 0;
      out[0] = a[0] + (b[0] - a[0]) * k;
      out[1] = a[1] + (b[1] - a[1]) * k;
      return out;
    }
    left -= len;
  }
  return out;
}

export default function glassfab(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const paths = routes(kit);
  const lengths = paths.map(length);

  // The table, with the gauge on its front.
  kit.mesh(kit.box(4.1, 0.72, 2.5, 0.04), m.dark, root, [0.25, 0.36, 0]);
  kit.mesh(kit.box(4.1, 0.03, 0.02), m.strip, root, [0.25, 0.6, 1.26]);
  kit.shadow(2.3, 1.4, root);

  // The chamber: base plate and stage, the coated sheet, glass walls, the frame and lid.
  const base = kit.group(root, [0, 0.72, 0]);
  kit.mesh(kit.box(3.0, 0.08, 2.0, 0.02), m.steel, base, [0, 0.04, 0]);
  kit.mesh(kit.box(2.5, 0.06, 1.6, 0.02), m.dark, base, [0, 0.11, 0]);
  kit.part(base, [0, -0.25, 0], [0, 0, 0], 0);

  const sheet = kit.group(root, [0, SHEET_Y, 0]);
  const sheetMat = kit.std({
    color: "#9fc4d6",
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.55,
  });
  kit.mesh(kit.box(SW, 0.02, SD), sheetMat, sheet, [0, -0.011, 0]);
  const tex = kit.canvas(
    CW,
    CH,
    (g) => {
      g.fillStyle = "#000";
      g.fillRect(0, 0, CW, CH);
      g.lineCap = "round";
      paths.forEach((pts, i) => {
        const total = lengths[i] as number;
        const seed = Math.round(((i + 0.5) / P) * 255);
        const dot = (x: number, y: number, a: number) => {
          g.fillStyle = `rgb(255,${Math.round(a * 255)},${seed})`;
          g.fillRect(x - 5, y - 5, 10, 10);
        };
        let run = 0;
        g.lineWidth = 3;
        for (let k = 1; k < pts.length; k++) {
          const [x0, y0] = pts[k - 1] as Pt;
          const [x1, y1] = pts[k] as Pt;
          const len = Math.hypot(x1 - x0, y1 - y0);
          const steps = Math.max(1, Math.ceil(len / 3));
          for (let s = 0; s < steps; s++) {
            const a = (run + (len * s) / steps) / total;
            g.strokeStyle = `rgb(255,${Math.round(a * 255)},${seed})`;
            g.beginPath();
            g.moveTo(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
            g.lineTo(x0 + ((x1 - x0) * (s + 1)) / steps, y0 + ((y1 - y0) * (s + 1)) / steps);
            g.stroke();
          }
          run += len;
        }
        const [sx, sy] = pts[0] as Pt;
        const [ex, ey] = pts[pts.length - 1] as Pt;
        dot(sx, sy, 0);
        dot(ex, ey, 1);
      });
    },
    false,
  );
  // The canvas holds data, not colour: no mipmaps, so distance never blends one line into another.
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearFilter;
  const ink = {
    uMap: { value: tex },
    uDone: { value: 0 },
    uOn: { value: 0 },
    cHot: { value: new T.Color("#ffffff").lerp(kit.accent, 0.25).multiplyScalar(3) },
    cCool: { value: new T.Color("#c07a40").lerp(kit.accent, 0.35).multiplyScalar(0.55) },
  };
  const inkMat = kit.keep(
    new T.ShaderMaterial({
      vertexShader: /* glsl */ `
        ${VERT_HEAD}
        varying vec2 vUv;
        void main() {
          vUv = uv;
          ${LOCAL}
          gl_Position = projectionMatrix * modelViewMatrix * local;
          ${VERT_TAIL}
        }`,
      fragmentShader: /* glsl */ `
        ${FRAG_HEAD}
        uniform sampler2D uMap;
        uniform float uDone;
        uniform float uOn;
        uniform vec3 cHot;
        uniform vec3 cCool;
        varying vec2 vUv;
        void main() {
          vec4 t = texture2D(uMap, vUv);
          if (t.r < 0.03) discard;
          float a = t.g / t.r;
          float idx = floor(t.b / t.r * ${P}.0);
          float slot = uDone - idx;
          float w = clamp((slot - 0.25) / 0.75, 0.0, 1.0);
          float written = slot >= 1.0 ? 1.0 : clamp((w - a) * 90.0 + 0.5, 0.0, 1.0);
          float behind = max(w - a, 0.0);
          float hot = slot > 0.25 && slot < 1.0 ? exp(-behind * behind * 500.0) : 0.0;
          vec3 c = mix(cCool, cHot, hot) * written * t.r;
          gl_FragColor = vec4(c * uOn, 1.0);
          ${FRAG_TAIL}
        }`,
      uniforms: ink,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const inkMesh = kit.mesh(
    new T.PlaneGeometry(SW, SD),
    inkMat,
    sheet,
    [0, 0.002, 0],
    [-Math.PI / 2, 0, 0],
  );
  inkMesh.renderOrder = 2;
  inkMesh.userData.noGhost = true;
  kit.part(sheet, [-0.4, 0.55, 0.3], [0, 0.3, 0], 1.5);

  // Walls, each flying out on its own side.
  const walls: [number, number, number, number, number, [number, number, number]][] = [
    [3.0, 0.62, 0.04, 0, 0.98, [0, 0, 0.6]],
    [3.0, 0.62, 0.04, 0, -0.98, [0, 0, -0.6]],
    [0.04, 0.62, 2.0, -1.48, 0, [-0.6, 0, 0]],
    [0.04, 0.62, 2.0, 1.48, 0, [0.6, 0, 0]],
  ];
  walls.forEach(([w, h, d, x, z, from], i) => {
    const wall = kit.mesh(kit.box(w, h, d), m.glass, root, [x, 1.11, z]);
    wall.userData.noGhost = true;
    kit.part(wall, from, [0, 0, 0], 2.5 + i * 0.2);
  });
  const frame = kit.group(root);
  for (const [x, z] of [
    [-1.48, -0.98],
    [1.48, -0.98],
    [-1.48, 0.98],
    [1.48, 0.98],
  ] as [number, number][])
    kit.mesh(kit.box(0.12, 0.72, 0.12, 0.02), m.steel, frame, [x, 1.11, z]);
  for (const z of [-0.98, 0.98])
    kit.mesh(kit.box(3.08, 0.1, 0.14, 0.02), m.steel, frame, [0, 1.47, z]);
  for (const x of [-1.48, 1.48])
    kit.mesh(kit.box(0.14, 0.1, 2.08, 0.02), m.steel, frame, [x, 1.47, 0]);
  const lid = kit.mesh(kit.box(2.86, 0.03, 1.86), m.glass, frame, [0, 1.47, 0]);
  lid.userData.noGhost = true;
  // The chamber's light along the inside of the frame: amber at air, the record's colour at vacuum.
  const glowMat = kit.std({ color: "#111111", emissive: "#ff9a3a", emissiveIntensity: 1.2 });
  for (const z of [-0.9, 0.9]) kit.mesh(kit.box(2.8, 0.02, 0.02), glowMat, frame, [0, 1.41, z]);
  kit.part(frame, [0, 0.7, 0], [0, 0, 0], 3.5);

  // The turbo pump beside it, its fan turning on top.
  const pump = kit.group(root, [2.12, 0.72, 0]);
  kit.mesh(kit.cyl(0.26, 0.26, 0.5, 32), m.alu, pump, [0, 0.25, 0]);
  kit.mesh(kit.cyl(0.29, 0.29, 0.05, 32), m.steel, pump, [0, 0.5, 0]);
  kit.mesh(kit.cyl(0.09, 0.09, 0.38, 20), m.steel, pump, [-0.45, 0.3, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.13, 0.13, 0.04, 24), m.steel, pump, [-0.62, 0.3, 0], [0, 0, Math.PI / 2]);
  const fan = kit.group(pump, [0, 0.54, 0]);
  kit.spinner(fan, "y");
  kit.mesh(kit.cyl(0.06, 0.06, 0.04, 16), m.dark, fan);
  for (let k = 0; k < 7; k++)
    kit.mesh(
      kit.box(0.2, 0.012, 0.06),
      m.dark,
      fan,
      [Math.cos((k / 7) * Math.PI * 2) * 0.13, 0, -Math.sin((k / 7) * Math.PI * 2) * 0.13],
      [0.4, (k / 7) * Math.PI * 2, 0],
    );
  kit.part(pump, [0.6, 0.3, 0], [0, 0.6, 0], 2);

  // The gauge on the table's front, and its lamp.
  const gauge = kit.group(root, [-1.25, 0.42, 1.255]);
  kit.mesh(kit.cyl(0.16, 0.16, 0.03, 32), m.paint, gauge, [0, 0, 0], [Math.PI / 2, 0, 0]);
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.16, 0.015, 8, kit.seg(32))),
    m.steel,
    gauge,
    [0, 0, 0.012],
  );
  const needle = kit.group(gauge, [0, 0, 0.02]);
  kit.live(needle);
  kit.mesh(kit.box(0.012, 0.13, 0.005).translate(0, 0.06, 0), m.rubber, needle);
  const lampMat = kit.std({ color: "#111111", emissive: "#ff9a3a", emissiveIntensity: 2 });
  kit.mesh(new T.SphereGeometry(0.035, 12, 10), lampMat, gauge, [0.3, 0, 0.01]);
  kit.part(gauge, [0, 0, 0.4], [0, 0, 0], 5);

  // The gantry over the lid, a bridge across it and the laser head riding the bridge.
  const gantry = kit.group(root);
  for (const z of [-0.8, 0.8])
    kit.mesh(kit.box(3.0, 0.06, 0.08, 0.01), m.alu, gantry, [0, 1.55, z]);
  const bridge = kit.group(gantry, [0, 1.62, 0]);
  kit.live(bridge);
  kit.mesh(kit.box(0.14, 0.1, 1.74, 0.02), m.paint, bridge);
  const head = kit.group(bridge, [0, 0, 0]);
  kit.live(head);
  kit.mesh(kit.box(0.24, 0.32, 0.24, 0.03), m.paint, head, [0, 0.16, 0]);
  kit.mesh(kit.box(0.25, 0.03, 0.25), m.strip, head, [0, 0.22, 0]);
  kit.mesh(kit.cyl(0.05, 0.035, 0.12, 16), m.dark, head, [0, -0.08, 0]);
  kit.part(gantry, [0, 0.65, -0.3], [0, 0, 0], 4.5);
  const beamLen = 1.62 - 0.14 - SHEET_Y;
  const beamMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.4),
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const beam = kit.mesh(kit.cyl(0.007, 0.007, beamLen, 8, true), beamMat, root);
  const spot = kit.glow(
    kit.accent.clone().lerp(new T.Color("#ffffff"), 0.5),
    0.22,
    root,
    [0, SHEET_Y + 0.01, 0],
    0,
  );
  for (const o of [beam, spot]) {
    kit.solo(o);
    o.userData.noGhost = true;
  }

  const spin = phase();
  const at: Pt = [0, 0];
  const from: Pt = [0, 0];
  const toWorld = (pt: Pt, out: Pt) => {
    out[0] = (pt[0] / CW - 0.5) * SW;
    out[1] = (pt[1] / CH - 0.5) * SD;
    return out;
  };
  const amber = new T.Color("#ff9a3a");
  const tint = new T.Color();

  return {
    root,
    size: 2.5,
    centre: [0.25, 0.95, 0],
    setting: "floor",
    look: [1.0, 0.5],
    lookFar: 0.3,
    layout: { kind: "grid", spacing: [5.2, 3.6], count: 500, jitter: 0, yaw: "same" },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      fan.rotation.y = spin(time, 9 * kit.speed * ramp(p, 0.16, 0.24)) + p * 30;

      // Pumping down: the needle falls from air to vacuum; the light turns.
      const vac = ramp(p, 0.18, 0.3);
      needle.rotation.z = 1.1 - 2.2 * vac;
      const c = tint.copy(amber).lerp(kit.accent, vac);
      glowMat.emissive.copy(c);
      glowMat.emissiveIntensity = 1.2 * power;
      lampMat.emissive.copy(c);
      lampMat.emissiveIntensity = 2 * power;

      // Writing: each line has a quarter of its turn to travel there and the rest to burn.
      // How much of the circuit is drawn: progress alone sets it.
      const done = ramp(p, 0.28, 0.94);
      const d = done * P;
      const i = Math.min(P - 1, Math.floor(d));
      const local = Math.min(1, d - i);
      const pts = paths[i] as Pt[];
      if (local < 0.25) {
        if (i > 0) toWorld(along(paths[i - 1] as Pt[], lengths[i - 1] as number, 1, from), from);
        else {
          from[0] = -SW * 0.62;
          from[1] = 0;
        }
        toWorld(along(pts, lengths[i] as number, 0, at), at);
        const k = ramp(local, 0, 0.25);
        at[0] = from[0] + (at[0] - from[0]) * k;
        at[1] = from[1] + (at[1] - from[1]) * k;
      } else toWorld(along(pts, lengths[i] as number, (local - 0.25) / 0.75, at), at);
      // Before the first line, the head waits at the side; after the last, it stays where it ended.
      const park = 1 - ramp(p, 0.24, 0.29);
      bridge.position.x = at[0] - park * 0.4;
      head.position.z = at[1];
      ink.uDone.value = d;
      ink.uOn.value = kit.fade;
      const on =
        done >= 1 ? 0 : ramp(local, 0.2, 0.28) * (1 - ramp(local, 0.92, 1)) * ramp(p, 0.28, 0.3);
      const flick = 0.85 + 0.15 * Math.sin(time * 41) * Math.sin(time * 23 + 1);
      beamMat.opacity = 0.9 * on * power * flick;
      beam.position.set(at[0], SHEET_Y + beamLen / 2, at[1]);
      spot.position.set(at[0], SHEET_Y + 0.012, at[1]);
      spot.material.opacity = 0.9 * on * power * flick;
    },
  };
}
