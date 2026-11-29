/**
 * One square of collector film in hard sunlight near the Sun, in place of the solar table (act
 * film). The film is a few micrometres of glass-like material in a light perimeter frame, held
 * from a small hub at its back; it is thin enough that the Sun shows through it, and when it turns
 * edge-on it all but disappears. Beside the hub, on a short arm, two witness coupons sit in the
 * same light: one of polymer film and one of the rock-made film. Through the story the polymer
 * coupon yellows, browns and crazes, as polymers do in sunlight, while the rock-made coupon and
 * the collector itself stay clear. The fleet is the swarm: squares turning in the light to the
 * edge of sight.
 */
import type * as THREE from "three";
import { makeSun } from "../bodies.ts";
import { type Kit, type Model, ramp } from "./kit.ts";

/** The film's side, and the Sun's angular radius seen from inside Venus's orbit, where the swarm
 * flies: about 1.7 times as wide as it looks from Earth. */
const SIDE = 2.4;
const ALPHA = 0.0078;

export default function film(kit: Kit): Model {
  const { T, m, ctx } = kit;
  const root = new T.Group();
  const look: [number, number] = [0.6, 0.16];
  // The Sun stands behind the film as the middle shots see it, a little up and to the side, so
  // the film is seen against it and the light comes through.
  const mid = look[0] + 0.45;
  const S = new T.Vector3(-Math.cos(mid + 0.32), 0, -Math.sin(mid + 0.32)).normalize();

  // The square turns in a gimbal on the hub; the fleet's squares turn with it.
  const turn = kit.group(root);
  kit.live(turn);
  const sheet = kit.group(turn);
  const geo = kit.keep(new T.PlaneGeometry(SIDE, SIDE, 24, 24));
  // A faint billow, deepest at the centre, so the light runs across the film as it turns.
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (SIDE / 2);
    const y = pos.getY(i) / (SIDE / 2);
    pos.setZ(i, 0.05 * (1 - x * x) * (1 - y * y));
  }
  geo.computeVertexNormals();
  const filmMat = kit.keep(
    new T.MeshPhysicalMaterial({
      color: "#33405e",
      metalness: 0.25,
      roughness: 0.16,
      iridescence: 1,
      iridescenceIOR: 1.5,
      iridescenceThicknessMinimum: 900,
      iridescenceThicknessMaximum: 2600,
      emissive: "#ffd9a8",
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.8,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  );
  const face = kit.mesh(geo, filmMat, sheet);
  face.userData.noGhost = true;
  face.renderOrder = 3;
  // A short flight: the film is most of the frame, and a long one would sweep the whole picture.
  kit.part(sheet, [0, 0, 0.35], [0, 0, 0.3], 2);

  // The frame: four light edges and corner tabs, and two cords from the corners to the hub.
  const frame = kit.group(turn);
  const h = SIDE / 2;
  for (const [x, y, rot] of [
    [0, h, 0],
    [0, -h, 0],
    [h, 0, Math.PI / 2],
    [-h, 0, Math.PI / 2],
  ] as [number, number, number][])
    kit.mesh(kit.cyl(0.012, 0.012, SIDE, 6), m.alu, frame, [x, y, 0], [0, 0, rot + Math.PI / 2]);
  for (const [x, y] of [
    [h, h],
    [-h, h],
    [h, -h],
    [-h, -h],
  ] as [number, number][])
    kit.mesh(kit.box(0.07, 0.07, 0.02), m.strip, frame, [x, y, 0]);
  kit.part(frame, [0, 0, -0.3], [0, 0, -0.25], 1);
  const hub = kit.group(turn, [0, 0, -0.32]);
  kit.mesh(kit.box(0.26, 0.26, 0.18, 0.02), m.dark, hub);
  kit.mesh(kit.box(0.27, 0.02, 0.19), m.strip, hub, [0, 0.06, 0]);
  kit.mesh(kit.cyl(0.03, 0.03, 0.32, 8), m.steel, hub, [0, 0, 0.17], [Math.PI / 2, 0, 0]);
  for (const [x, y] of [
    [h, h],
    [-h, -h],
  ] as [number, number][]) {
    kit.mesh(
      kit.tube(
        [
          [0, 0, 0],
          [x * 0.5, y * 0.5, 0.18],
          [x, y, 0.32],
        ],
        0.004,
        8,
        4,
      ),
      m.steel,
      hub,
    );
  }
  kit.part(hub, [0, 0, -0.5], [0, 0.4, 0], 0);

  // The witness coupons, on an arm out from the hub past the film's lower edge.
  const arm = kit.group(hub, [0, 0, 0]);
  kit.mesh(kit.cyl(0.012, 0.012, 1.0, 6), m.alu, arm, [0.5, -h - 0.2, 0], [0, 0, Math.PI / 2]);
  kit.mesh(kit.cyl(0.012, 0.012, h + 0.2, 6), m.alu, arm, [0, (-h - 0.2) / 2, 0]);
  const polymer = kit.std({
    color: "#d39a3c",
    roughness: 0.3,
    transparent: true,
    opacity: 0.88,
    side: T.DoubleSide,
  });
  const fresh = new T.Color("#d39a3c");
  const aged = new T.Color("#3b2410");
  const glassC = kit.keep(
    new T.MeshPhysicalMaterial({
      color: "#9fb4d8",
      metalness: 0.2,
      roughness: 0.1,
      iridescence: 1,
      iridescenceThicknessMinimum: 900,
      iridescenceThicknessMaximum: 2600,
      transparent: true,
      opacity: 0.75,
      side: T.DoubleSide,
    }),
  );
  const coupon = (mat: THREE.Material, x: number) => {
    const c = kit.mesh(kit.keep(new T.PlaneGeometry(0.32, 0.32)), mat, arm, [x, -h - 0.42, 0]);
    kit.mesh(kit.box(0.34, 0.025, 0.02), m.alu, arm, [x, -h - 0.25, 0]);
    return c;
  };
  coupon(polymer, 0.62);
  coupon(glassC, 1.0);
  // Crazing: a web of cracks over the polymer coupon, fading in as it ages.
  const cracks = kit.canvas(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(20,10,4,0.95)";
    g.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) {
      let x = kit.rand() * 128;
      let y = kit.rand() * 128;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (kit.rand() - 0.5) * 40;
        y += (kit.rand() - 0.5) * 40;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
  const crackMat = kit.keep(
    new T.MeshBasicMaterial({
      map: cracks,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  kit.mesh(kit.keep(new T.PlaneGeometry(0.32, 0.32)), crackMat, arm, [0.62, -h - 0.42, 0.003]);
  kit.part(arm, [0.4, -0.4, 0], [0, 0, 0.3], 3);

  // Sunlight and the solar wind streaming past, out from the Sun.
  const NW = kit.count(60, 24);
  const windMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffe6c4",
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const wind = kit.keep(
    new T.InstancedMesh(kit.keep(new T.BoxGeometry(0.006, 0.006, 1)), windMat, NW),
  );
  kit.solo(wind);
  wind.userData.noGhost = true;
  wind.frustumCulled = false;
  root.add(wind);
  const along = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), S);
  const side = new T.Vector3().crossVectors(S, new T.Vector3(0, 1, 0)).normalize();
  const lift = new T.Vector3().crossVectors(side, S).normalize();
  const wSeeds = Array.from({ length: NW }, () => [kit.rand(), kit.rand(), kit.rand()]);

  // The Sun, far out along S from the eye at its true size, and its light.
  const sun = makeSun(ctx, 1);
  ctx.scene.add(sun.group);
  const light = new T.DirectionalLight("#fff4e6", 2.2);
  ctx.scene.add(light, light.target);

  const mm = new T.Matrix4();
  const v = new T.Vector3();
  const sc = new T.Vector3();
  const eye = new T.Vector3();
  const n = new T.Vector3();
  const q = new T.Quaternion();

  return {
    root,
    size: 1.8,
    centre: [0, -0.15, 0],
    setting: "space",
    look,
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 9,
      count: 420,
      jitter: 0.35,
      yaw: "random",
      height: [-6, 6],
      tumble: 0.3,
    },
    // Its own Sun lights it; the stage's light stays as a dim fill from the dark side.
    daylight: () => 0.4,
    ownSun: true,
    update(time, _dt, run, p) {
      // A slow turn, quickening a little as it runs, so it passes edge-on now and then.
      turn.rotation.y = 0.5 + p * 2.6 + Math.sin(time * 0.11 * kit.speed) * 0.25 * run;
      turn.rotation.x = 0.18 * Math.sin(p * 3.1 + 0.4);
      // Light through the film: brightest where it faces the Sun straight on, from either side.
      n.set(0, 0, 1).applyQuaternion(turn.getWorldQuaternion(q));
      filmMat.emissiveIntensity = 0.28 * Math.abs(n.dot(S)) * kit.fade;

      // The polymer coupon ages through the story; the rock-made one does not.
      const age = ramp(p, 0.14, 0.6);
      polymer.color.copy(fresh).lerp(aged, age);
      polymer.roughness = 0.3 + 0.5 * age;
      crackMat.opacity = 0.9 * ramp(p, 0.3, 0.62);

      for (let i = 0; i < NW; i++) {
        const [a, b, d] = wSeeds[i] as number[];
        const s = (time * 0.35 * kit.speed + p * 6 + (a as number)) % 1;
        v.copy(S)
          .multiplyScalar(5 - s * 10)
          .addScaledVector(side, ((b as number) - 0.5) * 6)
          .addScaledVector(lift, ((d as number) - 0.5) * 4);
        const k = ramp(s, 0, 0.15) * (1 - ramp(s, 0.8, 1));
        // Thin and short at both ends, so a streak wraps round unseen.
        sc.set(Math.max(1e-4, k), Math.max(1e-4, k), Math.max(1e-4, 0.8 * k));
        wind.setMatrixAt(i, mm.compose(v, along, sc));
      }
      wind.instanceMatrix.needsUpdate = true;
      windMat.opacity = 0.22 * ramp(p, 0.06, 0.2) * kit.fade;

      // The Sun keeps its place in the sky however the camera moves.
      ctx.camera.getWorldPosition(eye);
      const L = eye.distanceTo(root.position) * 40 + 400;
      sun.group.position.copy(eye).addScaledVector(S, L);
      sun.group.scale.setScalar(L * ALPHA);
      sun.update(time, ctx.camera);
      light.position.copy(root.position).addScaledVector(S, 30);
      light.target.position.copy(root.position);
    },
    dispose() {
      sun.dispose();
      ctx.scene.remove(sun.group, light, light.target);
    },
  };
}
