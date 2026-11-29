/**
 * A sail sentinel in place of the sail (act sentinel): a great square sail that holds a station
 * sunward of the Earth, watching the Sun. It faces the Sun at a tilt, with the small Earth hanging
 * beyond it, off the line to the Sun because its station is displaced from that line. On the
 * sunward side, a boom carries the instruments that meet the solar wind before it reaches the
 * Earth. The Sun's gravity pulls the sail a little sunward of its station. Each time, vanes at
 * the boom tips turn it more face-on to the light, and the stronger push carries it back. The
 * station is marked by a faint ring. Once it is working, its readings run home to the Earth as
 * pulses. The fleet is sentinels at stations of their own, all facing the Sun.
 */
import type * as THREE from "three";
import { makeEarth } from "../bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, type Model, mix, phase, ramp } from "./kit.ts";

/** Half the side of the square sail, and how far the corners reach. */
const HALF = 5;
const DIAG = HALF * Math.SQRT2;
/** How far the pull draws it off its station before the vanes bring it back. */
const PULL = 0.45;
/** The Earth's angular radius as drawn, a little larger than from a station this far out. */
const EARTH = 0.004;
const mod = (a: number, b: number) => ((a % b) + b) % b;

export default function sentinel(kit: Kit): Model {
  const { T, m, ctx } = kit;
  const root = new T.Group();
  const look: [number, number] = [0.6, 0.15];
  // The stage puts the Sun along this direction (stage.ts).
  const sun = new T.Vector3(
    Math.cos(0.35) * Math.cos(look[0] - 0.95),
    Math.sin(0.35),
    Math.cos(0.35) * Math.sin(look[0] - 0.95),
  );
  // The Earth, as seen from a station displaced from the line to the Sun: some 30 degrees off
  // the direction straight away from the Sun.
  const ea = look[0] - 0.4 + Math.PI;
  const toEarth = new T.Vector3(
    Math.cos(-0.26) * Math.cos(ea),
    Math.sin(-0.26),
    Math.cos(-0.26) * Math.sin(ea),
  );
  // Across the sunlight, for laying out the solar wind round the line to the Sun.
  const across = new T.Vector3().crossVectors(sun, new T.Vector3(0, 1, 0)).normalize();

  // drift carries the sail off its station and back; frame turns it to the Sun.
  const drift = kit.group(root);
  const frame = kit.group(drift);
  kit.live(frame);
  const face = new T.Vector3();
  const yUp = new T.Vector3(0, 1, 0);
  const tilt = (a: number) => {
    // Turned a radians off the Sun, round toward the side the camera passes on, so the face
    // stays in view as the story moves round it.
    const az = look[0] - 0.95 + a;
    face.set(Math.cos(0.43) * Math.cos(az), Math.sin(0.43), Math.cos(0.43) * Math.sin(az));
    frame.quaternion.setFromUnitVectors(yUp, face);
  };
  tilt(0.6);

  // The craft at the hub, and the boom that carries the instruments sunward.
  const bus = kit.group(frame);
  kit.mesh(kit.box(0.9, 0.5, 0.9, 0.05), m.gold, bus, [0, -0.3, 0]);
  kit.mesh(kit.cyl(0.5, 0.5, 0.16, 32), m.dark, bus, [0, 0, 0]);
  const cells = kit.std({ color: "#13244a", metalness: 0.4, roughness: 0.25 });
  kit.mesh(kit.box(1.6, 0.03, 0.5, 0.01), cells, bus, [0, -0.58, 0]);
  kit.part(bus, [-0.5, -0.6, 0.4], [0, 0.6, 0], 0);
  const mast = kit.group(frame, [0, 0.08, 0]);
  kit.mesh(kit.cyl(0.03, 0.03, 1.9, 8).translate(0, 0.95, 0), m.alu, mast);
  // A magnetometer partway out, away from the craft's own fields, and a cup at the tip that
  // faces the Sun and counts the wind's particles.
  kit.mesh(kit.box(0.16, 0.12, 0.16, 0.02), m.paint, mast, [0, 1.15, 0]);
  kit.mesh(kit.cyl(0.2, 0.12, 0.2, 24, true), m.steel, mast, [0, 1.95, 0]);
  const cup = kit.mesh(new T.SphereGeometry(0.05, 10, 8), m.accent, mast, [0, 1.85, 0]);
  cup.userData.noGhost = true;
  kit.part(mast, [0, 0.9, 0], [0.5, 0, 0], 1);

  // The sail: four triangles of aluminised film between four booms, billowing a little away
  // from the Sun under the light's push. It deploys from the hub.
  const deploy = kit.group(frame);
  const grid = kit.canvas(256, 256, (g) => {
    g.fillStyle = "#f2f4f7";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "rgba(120,130,150,0.45)";
    g.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      g.beginPath();
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32, 256);
      g.moveTo(0, i * 32);
      g.lineTo(256, i * 32);
      g.stroke();
    }
  });
  grid.wrapS = grid.wrapT = T.RepeatWrapping;
  const film = kit.std({
    map: grid,
    color: "#d5d9e0",
    metalness: 1,
    roughness: 0.34,
    side: T.DoubleSide,
  });
  const res = kit.detail < 1 ? 10 : 18;
  const corners: [number, number][] = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    corners.push([Math.cos(a) * DIAG, Math.sin(a) * DIAG]);
  }
  for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k] as [number, number];
    const [bx, bz] = corners[(k + 1) % 4] as [number, number];
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const id = (i: number, j: number) => (i * (2 * res + 3 - i)) / 2 + j;
    for (let i = 0; i <= res; i++) {
      for (let j = 0; j <= res - i; j++) {
        const s = i / res;
        const t = j / res;
        const billow = s * t * (1 - s - t) * 6.75;
        const x = s * ax + t * bx;
        const z = s * az + t * bz;
        pos.push(x, -0.5 * billow, z);
        uv.push(x / 4, z / 4);
      }
    }
    for (let i = 0; i < res; i++) {
      for (let j = 0; j < res - i; j++) {
        idx.push(id(i, j), id(i + 1, j), id(i, j + 1));
        if (j < res - i - 1) idx.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const q = kit.mesh(kit.keep(g), film, deploy);
    q.userData.noGhost = true;
  }
  const rod = kit
    .cyl(0.04, 0.06, 1, 10)
    .rotateZ(Math.PI / 2)
    .translate(0.5, 0, 0);
  const vanes: THREE.Group[] = [];
  const vaneMat = kit.std({ color: "#e8ebf0", metalness: 1, roughness: 0.3, side: T.DoubleSide });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const b = kit.group(deploy, [0, 0.02, 0], [0, -a, 0]);
    kit.mesh(rod, m.alu, b).scale.set(DIAG, 1, 1);
    // A vane at the tip, on a gimbal that turns about the boom.
    const tip = kit.group(frame, [0, 0, 0], [0, -a, 0]);
    const gimbal = kit.group(tip);
    kit.mesh(
      new T.PlaneGeometry(1.1, 0.8).translate(0.6, 0, 0),
      vaneMat,
      gimbal,
      [0, 0, 0],
      [-Math.PI / 2, 0, 0],
    ).userData.noGhost = true;
    kit.mesh(new T.SphereGeometry(0.06, 10, 8), m.accent, gimbal).userData.noGhost = true;
    vanes.push(gimbal);
    // The boom deployer's housing, where the boom and its film come out of the hub.
    const dock = kit.mesh(
      kit.box(0.26, 0.18, 0.18, 0.03),
      m.dark,
      frame,
      [Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55],
      [0, -a, 0],
    );
    kit.part(dock, [Math.cos(a) * 0.9, 0.3, Math.sin(a) * 0.9], [0, 1, 0], 1.5 + k * 0.3);
  }

  // The station: a faint ring round the sail where it belongs, and the line home to the Earth.
  const markMat = kit.keep(
    new T.MeshBasicMaterial({
      color: kit.accent,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const ring = kit.mesh(
    kit.keep(new T.TorusGeometry(DIAG + 2.2, 0.02, 6, kit.seg(160, 48))),
    markMat,
    root,
  );
  ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), sun);
  kit.solo(ring);
  ring.userData.noGhost = true;

  // The readings going home: pulses that run out along the line to the Earth.
  const LINK = 600;
  const linkU = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uLine: { value: 0 },
    cColour: { value: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.3) },
  };
  const linkGeo = kit.cyl(0.03, 0.03, 1, 6, true).translate(0, 0.5, 0);
  const link = kit.mesh(
    linkGeo,
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: /* glsl */ `
          ${VERT_HEAD}
          varying float vA;
          void main() {
            vA = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            ${VERT_TAIL}
          }`,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uTime;
          uniform float uOn;
          uniform float uLine;
          uniform vec3 cColour;
          varying float vA;
          void main() {
            float d = vA * ${LINK.toFixed(1)};
            // Packets of readings a few units long, running outward.
            float f = fract(d * 0.06 - uTime);
            float pulse = smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.3, 0.45, f));
            float near = 1.0 - smoothstep(0.0, 0.7, vA);
            float k = (uLine * 0.12 + uOn * pulse) * near;
            gl_FragColor = vec4(cColour * k, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: linkU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
    root,
  );
  link.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), toEarth);
  link.scale.set(1, LINK, 1);
  link.frustumCulled = false;
  kit.solo(link);
  link.userData.noGhost = true;

  // The solar wind: faint streaks streaming outward from the Sun past the sail.
  const N = kit.count(70, 24);
  const windMat = kit.keep(
    new T.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const wind = new T.InstancedMesh(
    kit.keep(new T.CylinderGeometry(0.012, 0.012, 1, 4, 1, true)),
    windMat,
    N,
  );
  wind.frustumCulled = false;
  kit.keep(wind);
  kit.solo(wind);
  wind.userData.noGhost = true;
  root.add(wind);
  const side = new T.Vector3().crossVectors(sun, across).normalize();
  const streaks = Array.from({ length: N }, () => {
    const a = kit.rand() * Math.PI * 2;
    const r = 2 + Math.sqrt(kit.rand()) * 16;
    return { u: kit.rand(), x: Math.cos(a) * r, y: Math.sin(a) * r, len: 1.2 + kit.rand() * 1.8 };
  });
  const along = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), sun);
  const windTint = new T.Color("#ffe3c4");
  const col = new T.Color();
  for (let i = 0; i < N; i++) wind.setColorAt(i, col.setRGB(0, 0, 0));
  const mm = new T.Matrix4();
  const v = new T.Vector3();
  const sc = new T.Vector3();

  // The Earth, far off: drawn round the eye along its direction, so it keeps its place in the sky
  // however the camera moves.
  const earthAt = new T.Vector3();
  const sunPos = new T.Vector3();
  const earth = makeEarth(ctx, { sun: sunPos });
  ctx.scene.add(earth.group);
  const eye = new T.Vector3();

  const turnVanes = phase();
  const flow = phase();
  const hold = phase();
  return {
    root,
    size: DIAG + 0.8,
    reach: (p) => Math.max(2.2, (DIAG + 0.8) * ramp(p, 0.08, 0.44)),
    centre: [0, 0, 0],
    setting: "space",
    look,
    lookFar: 0.3,
    layout: {
      kind: "volume",
      spacing: 46,
      count: 14,
      jitter: 0.3,
      yaw: "same",
      height: [-18, 18],
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // The sail deploys from the hub, booms and film together.
      const u = Math.max(0.04, ramp(p, 0.08, 0.44));
      deploy.scale.setScalar(u);
      // The vanes grow out with the booms they ride on, so none hangs full size before its boom.
      const vane = Math.max(1e-3, ramp(p, 0.08, 0.2));
      for (let k = 0; k < vanes.length; k++) {
        const g = vanes[k] as THREE.Group;
        const tip = g.parent as THREE.Object3D;
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        tip.position.set(Math.cos(a) * DIAG * u, 0.02, Math.sin(a) * DIAG * u);
        g.scale.setScalar(vane);
      }
      // Holding station: the pull draws it sunward a little; then the vanes turn it more face-on
      // to the light, the push grows, and it settles back. One cycle of that repeats.
      const c = mod(hold(time, 0.05 * kit.speed * run) + ramp(p, 0.3, 1), 1);
      const off = ramp(c, 0, 0.62) - ramp(c, 0.6, 1);
      const fix = Math.sin(Math.PI * Math.min(1, Math.max(0, (c - 0.52) / 0.48))) ** 2;
      const keep = ramp(p, 0.3, 0.45);
      drift.position.copy(sun).multiplyScalar(PULL * off * keep);
      tilt(0.6 - 0.1 * fix * keep);
      const sway = turnVanes(time, kit.speed) * 0.6;
      for (let k = 0; k < vanes.length; k++)
        (vanes[k] as THREE.Group).rotation.x =
          (0.5 * fix * keep + 0.05 * Math.sin(sway + k)) * (k % 2 ? -1 : 1);
      markMat.opacity = 0.5 * kit.fade * ramp(p, 0.28, 0.42) * (0.6 + 0.4 * off);

      // The wind runs whether or not anyone watches; it shows once the instruments are on.
      const w = flow(time, 0.35 * kit.speed) + p * 2;
      const seen = 0.5 * kit.fade * ramp(p, 0.14, 0.34);
      for (let i = 0; i < N; i++) {
        const s = streaks[i] as (typeof streaks)[number];
        const f = mod(s.u + w, 1);
        const k = ramp(f, 0, 0.15) * (1 - ramp(f, 0.75, 1));
        v.copy(sun)
          .multiplyScalar(mix(22, -26, f))
          .addScaledVector(across, s.x)
          .addScaledVector(side, s.y);
        // Each streak also thins away at the ends of its run, where it wraps round.
        sc.set(Math.max(1e-4, k), s.len * Math.max(1e-4, k), Math.max(1e-4, k));
        wind.setMatrixAt(i, mm.compose(v, along, sc));
        wind.setColorAt(i, col.copy(windTint).multiplyScalar(k * seen));
      }
      wind.instanceMatrix.needsUpdate = true;
      if (wind.instanceColor) wind.instanceColor.needsUpdate = true;

      // From the pilot station on, its readings run home.
      linkU.uTime.value = time * 0.5 * kit.speed + p * 6;
      linkU.uOn.value = power * ramp(p, 0.38, 0.5);
      linkU.uLine.value = kit.fade * ramp(p, 0.28, 0.42);

      ctx.camera.getWorldPosition(eye);
      const far = eye.distanceTo(root.position) * 40 + 400;
      earthAt.copy(eye).addScaledVector(toEarth, far);
      earth.group.position.copy(earthAt);
      earth.group.scale.setScalar(far * EARTH);
      sunPos.copy(earthAt).addScaledVector(kit.sun, far * 1000);
      earth.update(time * 0.2, ctx.camera);
    },
    dispose() {
      earth.dispose();
      ctx.scene.remove(earth.group);
    },
  };
}
