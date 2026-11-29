/**
 * A vapour loom in place of the printer (act loom): a coating drum turning in open space, where
 * the vacuum is free. A heliostat mirror below turns to send sunlight up into a row of crucibles,
 * fed with silicon and aluminium wire from two spools; the melts glow and give off vapour that
 * rises onto the underside of the drum. The coating builds up round the drum's front as it turns,
 * and at the top it peels away as a sheet of film, thinner than foil, that streams off behind the
 * drum and curls away into the sunlight, catching it as it twists. The fleet is looms spread
 * through space, each weaving its own sheet.
 */
import type * as THREE from "three";
import { type Kit, type Model, phase, ramp } from "./kit.ts";

/** The drum's radius and length, where the crucibles sit below it, and the film's width. */
const R = 0.5;
const DL = 1.6;
const CY = -1.05;
const FW = DL - 0.16;
/** Segments along the sheet, and along the drum's coated arc. */
const NS = 160;
const ARC = 48;

export default function loom(kit: Kit): Model {
  const { T, m } = kit;
  const root = new T.Group();
  const turn = phase();
  const solo = <O extends THREE.Object3D>(o: O) => {
    kit.solo(o);
    o.userData.noGhost = true;
    return o;
  };

  // The frame: two end plates carrying the drum's bearings, joined by beams, and a strut down to
  // the crucible table and the mirror's post.
  const frame = kit.group(root);
  for (const s of [-1, 1]) {
    const x = s * (DL / 2 + 0.14);
    kit.mesh(kit.box(0.06, 1.5, 1.1, 0.02), m.dark, frame, [x, -0.35, 0]);
    kit.mesh(
      kit.cyl(0.13, 0.13, 0.1, 24),
      m.steel,
      frame,
      [x - s * 0.06, 0, 0],
      [0, 0, Math.PI / 2],
    );
    kit.mesh(kit.box(0.04, 0.04, 0.9), m.strip, frame, [x + s * 0.035, -0.35, 0]);
  }
  for (const [y, z] of [
    [0.38, -0.5],
    [-1.08, -0.5],
    [-1.08, 0.5],
  ] as [number, number][])
    kit.mesh(kit.box(DL + 0.34, 0.06, 0.06), m.alu, frame, [0, y, z]);
  kit.mesh(kit.box(DL + 0.2, 0.04, 0.5, 0.01), m.dark, frame, [0, CY - 0.1, 0]);
  // The arm out to the mirror's pivot, in front of the crucibles and below the drum.
  kit.mesh(
    kit.tube(
      [
        [-0.55, -1.08, 0.5],
        [-0.75, -1.0, 0.95],
        [-0.9, -0.82, 1.22],
      ],
      0.03,
      16,
      8,
    ),
    m.alu,
    frame,
  );
  kit.part(frame, [0, -0.4, -0.5], [0, 0, 0], 0);

  // The drum: polished steel, turning so its top runs away from the crucibles' near side.
  const drumRig = kit.group(root);
  const drum = kit.group(drumRig);
  kit.spinner(drum, "x");
  // Metal, but not mirror-bright: in space the only light is the Sun, so a pure mirror reads black.
  const rimMat = kit.std({ color: "#c9cdd3", metalness: 0.7, roughness: 0.25 });
  kit.mesh(kit.cyl(R, R, DL, kit.seg(64)), rimMat, drum, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) {
    kit.mesh(
      kit.cyl(R + 0.03, R + 0.03, 0.04, kit.seg(64)),
      m.dark,
      drum,
      [s * (DL / 2), 0, 0],
      [0, 0, Math.PI / 2],
    );
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      kit.mesh(kit.box(0.02, 0.06, 0.06), m.steel, drum, [
        s * (DL / 2 + 0.025),
        Math.cos(a) * (R - 0.08),
        Math.sin(a) * (R - 0.08),
      ]);
    }
  }
  kit.part(drumRig, [0, 0.9, 0], [0.6, 0, 0], 1);

  // The film as it builds on the drum: a thin shell over the arc from the bottom, where the vapour
  // lands, round the front to the top, where it peels. It grows from the bottom as it is laid.
  const filmTex = kit.canvas(64, 256, (g) => {
    g.fillStyle = "#b9bec8";
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) {
      const y = kit.rand() * 256;
      g.fillStyle = `rgba(255,255,255,${0.15 + kit.rand() * 0.3})`;
      g.fillRect(0, y, 64, 1 + kit.rand() * 2);
    }
  });
  filmTex.wrapT = T.RepeatWrapping;
  filmTex.repeat.set(1, 14);
  const filmMat = kit.std({
    color: "#e6e9ef",
    map: filmTex,
    metalness: 0.6,
    roughness: 0.3,
    side: T.DoubleSide,
    emissive: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.6),
    emissiveIntensity: 0,
  });
  const shellMat = kit.std({
    color: "#e6e9ef",
    metalness: 0.6,
    roughness: 0.3,
    emissive: filmMat.emissive,
    emissiveIntensity: 0,
  });
  const shellGeo = kit.keep(
    new T.CylinderGeometry(R + 0.006, R + 0.006, FW, ARC, 1, true, -Math.PI / 2, Math.PI).rotateZ(
      -Math.PI / 2,
    ),
  );
  const shell = kit.mesh(shellGeo, shellMat, root);
  shell.userData.noGhost = true;

  // The sheet: a strip leaving the drum's top, running back and curling up and away, twisting a
  // little so the sunlight runs along it. Its leading end grows as it is drawn out.
  const path = new T.CatmullRomCurve3(
    [
      [0, R + 0.006, 0.02],
      [0, R + 0.02, -0.5],
      [0, R + 0.25, -1.4],
      [-0.4, R + 0.95, -3.0],
      [-1.8, 2.3, -6.4],
      [-5, 4.2, -12.5],
      [-10.5, 6.4, -21],
    ].map(([x, y, z]) => new T.Vector3(x, y, z)),
  );
  const pts = path.getSpacedPoints(NS);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const tan = new T.Vector3();
  const side = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    path.getTangentAt(t, tan);
    side.crossVectors(tan, up).normalize();
    // Twist about the run of the sheet, more the farther it is from the drum.
    side.applyAxisAngle(tan, 0.9 * t * t);
    const c = pts[i] as THREE.Vector3;
    const w = (FW / 2) * (1 + 0.15 * t);
    pos.push(c.x - side.x * w, c.y - side.y * w, c.z - side.z * w);
    pos.push(c.x + side.x * w, c.y + side.y * w, c.z + side.z * w);
    uv.push(0, t, 1, t);
    if (i < NS) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const sheetGeo = kit.keep(new T.BufferGeometry());
  sheetGeo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  sheetGeo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  sheetGeo.setIndex(idx);
  sheetGeo.computeVertexNormals();
  sheetGeo.setDrawRange(0, 0);
  const sheet = kit.mesh(sheetGeo, filmMat, root);
  sheet.userData.noGhost = true;
  const pathLen = path.getLength();

  // The crucibles: graphite cups whose melts glow white-hot, and the vapour rising off them.
  const cups = kit.group(root, [0, CY, 0]);
  const meltMat = kit.std({
    color: "#3a2a20",
    emissive: "#ffc68a",
    emissiveIntensity: 0,
    roughness: 0.3,
  });
  const fall = kit.canvas(
    8,
    128,
    (g) => {
      const l = g.createLinearGradient(0, 0, 0, 128);
      l.addColorStop(0, "#000000");
      l.addColorStop(0.6, "#4a4a4a");
      l.addColorStop(1, "#ffffff");
      g.fillStyle = l;
      g.fillRect(0, 0, 8, 128);
    },
    false,
  );
  const plumeMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffd9b0",
      alphaMap: fall,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const glows: THREE.Sprite[] = [];
  const PLUME = -R - CY - 0.1;
  for (const x of [-0.5, 0, 0.5]) {
    kit.mesh(kit.cyl(0.13, 0.1, 0.13, 24), m.dark, cups, [x, 0, 0]);
    kit.mesh(kit.cyl(0.11, 0.11, 0.01, 24), meltMat, cups, [x, 0.06, 0]);
    kit.mesh(kit.cyl(0.36, 0.1, PLUME, 32, true), plumeMat, cups, [
      x,
      0.07 + PLUME / 2,
      0,
    ]).userData.noGhost = true;
    glows.push(solo(kit.glow(new T.Color("#ffb878"), 0.7, cups, [x, 0.1, 0], 0)));
  }
  kit.part(cups, [0, -0.6, 0.3], [0, 0, 0], 2);

  // Two spools pay wire, silicon and aluminium, into the end crucibles.
  const spools: THREE.Group[] = [];
  for (const [s, colour] of [
    [-1, "#5d6b84"],
    [1, "#d5d9de"],
  ] as [number, string][]) {
    const rig = kit.group(root, [s * 1.18, CY + 0.05, 0.05]);
    const reel = kit.group(rig);
    kit.spinner(reel, "x");
    kit.mesh(
      kit.cyl(0.12, 0.12, 0.16, 24),
      kit.std({ color: colour, metalness: 0.6, roughness: 0.4 }),
      reel,
      [0, 0, 0],
      [0, 0, Math.PI / 2],
    );
    for (const e of [-0.09, 0.09])
      kit.mesh(kit.cyl(0.17, 0.17, 0.02, 24), m.dark, reel, [e, 0, 0], [0, 0, Math.PI / 2]);
    kit.mesh(
      kit.tube(
        [
          [-s * 0.02, 0.12, 0],
          [-s * 0.3, 0.16, 0],
          [-s * 0.6, 0.08, 0],
        ],
        0.008,
        12,
        6,
      ),
      m.copper,
      rig,
    );
    kit.part(rig, [s * 0.6, -0.3, 0.3], [0, 0, 0], 2.5);
    spools.push(reel);
  }

  // The heliostat: a dish on an arm, in front of the crucibles and low enough to shine under the
  // drum, that turns to send the sunlight down onto the melts.
  const M = new T.Vector3(-0.9, -0.72, 1.3);
  const mirrorRig = kit.group(root, [M.x, M.y, M.z]);
  const mirror = kit.group(mirrorRig);
  kit.live(mirror);
  kit.mesh(
    kit.lathe(
      Array.from({ length: 9 }, (_, i) => {
        const r = (i / 8) * 0.48;
        return [r, r * r * 0.35] as [number, number];
      }),
      48,
    ),
    kit.std({ color: "#e8ecf2", metalness: 1, roughness: 0.08, side: T.DoubleSide }),
    mirror,
  );
  kit.mesh(kit.cyl(0.05, 0.05, 0.1, 12), m.dark, mirror, [0, -0.04, 0]);
  kit.part(mirrorRig, [-0.3, -0.4, 0.5], [0.5, 0, 0], 3);
  const toCups = new T.Vector3(0, CY + 0.06, 0).sub(M).normalize();
  const n = new T.Vector3();
  const yAxis = new T.Vector3(0, 1, 0);

  // The reflected sunlight: a faint cone from the dish to the crucibles.
  const beamLen = new T.Vector3(0, CY + 0.06, 0).distanceTo(M);
  const beamMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#fff2d6",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  const beam = solo(
    kit.mesh(kit.cyl(0.14, 0.42, beamLen, 32, true).translate(0, beamLen / 2, 0), beamMat, root, [
      M.x,
      M.y,
      M.z,
    ]),
  );
  beam.quaternion.setFromUnitVectors(yAxis, toCups);

  return {
    root,
    size: 1.7,
    centre: [0, -0.55, 0],
    setting: "space",
    look: [0.75, 0.16],
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 13,
      count: 220,
      jitter: 0.3,
      yaw: 0.35,
      height: [-8, 8],
      tumble: 0.1,
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The drum turns with its top running back; the film moves at the drum's surface speed.
      const a = turn(time, 0.35 * kit.speed * run) + 0.9 * p;
      drum.rotation.x = -a;
      for (const s of spools) s.rotation.x = -a * 0.6;
      filmTex.offset.y = (-a * R * 14) / pathLen;

      // The dish faces halfway between the Sun and the crucibles, so it sends the light to them.
      n.copy(kit.sun).normalize().add(toCups).normalize();
      mirror.quaternion.setFromUnitVectors(yAxis, n);
      const sunlit = ramp(p, 0.14, 0.26);
      beamMat.opacity = 0.09 * sunlit * kit.fade;

      // The melts heat, then give off vapour onto the drum.
      const hot = ramp(p, 0.18, 0.32);
      meltMat.emissiveIntensity = 2.4 * hot * power;
      for (let i = 0; i < glows.length; i++) {
        const g = glows[i] as (typeof glows)[number];
        g.material.opacity = 0.5 * hot * power * (0.9 + 0.1 * Math.sin(time * 3.1 + i * 2));
      }
      const vapour = ramp(p, 0.24, 0.34);
      plumeMat.opacity = 0.16 * vapour * power;

      // The coating builds round the drum from the bottom to the top, then peels into the sheet.
      const coat = ramp(p, 0.24, 0.4);
      const k = Math.round(coat * ARC);
      shellGeo.setDrawRange((ARC - k) * 6, k * 6);
      shell.visible = k > 0;
      const out = ramp(p, 0.34, 0.7);
      sheetGeo.setDrawRange(0, Math.round(out * NS) * 6);
      const lit = 0.1 * power;
      filmMat.emissiveIntensity = lit;
      shellMat.emissiveIntensity = lit;
    },
  };
}
