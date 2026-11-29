/**
 * The Sun as a lens, in place of the telescope (acts lens and focal). Light from a star directly
 * behind the Sun bends round it and comes to a focus on a line that begins about 550 times the
 * Earth's distance out. A small telescope on that line, looking back, sees the star's light as a
 * thin ring round the Sun. Farther out, the ring stands a little off the Sun's edge: its radius
 * grows as the square root of the distance, while the Sun shrinks as the distance itself. Off
 * the line, the ring breaks into two arcs on opposite sides, and they close as the telescope
 * moves onto it.
 *
 * lens (a link to other stars): the relay assembles, sails out past 550 AU with the Sun
 * shrinking behind its tube, and the ring forms out of the corona's glare, first as two arcs,
 * then whole. At the end it passes what it hears home by laser.
 *
 * focal (the focal line relay): seen from higher, on its line, which runs faintly through it.
 * The ring is lost in the glare until the coronagraph's mask slides over the Sun's disc. Then it
 * shows bright, flickers with a distant probe's signal, and the relay sends the signal home.
 *
 * The Sun, the ring and the mask are drawn far out along one direction from the eye, so they hold
 * their place in the sky as the camera moves. They are drawn far larger than they would look, as
 * the telescope would see them magnified.
 */
import { makeSun } from "../bodies.ts";
import { FRAG_HEAD, FRAG_TAIL, VERT_HEAD, VERT_TAIL } from "../glsl.ts";
import { type Kit, type Model, mix, ramp } from "./kit.ts";

/** The Sun's angular radius as drawn, seen from 550 AU, where the focal line begins. */
const SUN = 0.026;
/** How far out the ring's quad reaches, in solar radii. */
const K = 1.9;

/** A quad that always faces the eye, sized in world units by uSize. */
const FACING = /* glsl */ `
  ${VERT_HEAD}
  uniform float uSize;
  varying vec2 vQ;
  void main() {
    vQ = position.xy * 2.0;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += vQ * uSize;
    gl_Position = projectionMatrix * mv;
    ${VERT_TAIL}
  }`;

export default function sunlens(kit: Kit, mode: "lens" | "focal"): Model {
  const { T, m, ctx } = kit;
  const focal = mode === "focal";
  const root = new T.Group();
  const look: [number, number] = focal ? [2.2, 0.3] : [0.5, 0.1];
  // Where the Sun stands in the sky: above the relay as the camera comes round behind it, so the
  // craft does not hide it, and in frame from the middle of the story to the end.
  const sa = look[0] + (focal ? 0.65 : 0.75);
  const se = focal ? 0.09 : -0.1;
  const S = new T.Vector3(Math.cos(se) * Math.cos(sa), Math.sin(se), Math.cos(se) * Math.sin(sa))
    .negate()
    .normalize();
  const up = new T.Vector3(0, 1, 0);
  const side = new T.Vector3().crossVectors(S, up).normalize();
  const lift = new T.Vector3().crossVectors(side, S).normalize();

  // The relay: a small telescope looking back at the Sun along +z, its bus behind, a nuclear
  // power source out on a boom (sunlight is too weak this far out), and a laser terminal for home.
  const relay = kit.group(root);
  relay.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), S);
  const white = kit.std({ color: "#dfe2e6", roughness: 0.55, metalness: 0.1 });
  const inner = kit.std({ color: "#050506", roughness: 0.9, side: T.BackSide });
  const tube = kit.group(relay);
  kit.mesh(kit.cyl(0.42, 0.42, 1.6, 40, true).rotateX(Math.PI / 2), white, tube);
  kit.mesh(kit.cyl(0.4, 0.4, 1.58, 40, true).rotateX(Math.PI / 2), inner, tube);
  kit.mesh(
    kit.cyl(0.36, 0.36, 0.05, 40).rotateX(Math.PI / 2),
    kit.std({ color: "#e6e8ec", metalness: 1, roughness: 0.12 }),
    tube,
    [0, 0, -0.72],
  );
  kit.mesh(
    kit.keep(new T.TorusGeometry(0.43, 0.025, 8, kit.seg(40, 16))),
    m.strip,
    tube,
    [0, 0, 0.8],
  );
  kit.part(tube, [0, 0.2, 1.2], [0.3, 0, 0], 1);
  // A baffle that keeps the Sun's direct light off the optics.
  const baffle = kit.mesh(
    kit.cyl(0.55, 0.45, 0.5, 40, true).rotateX(Math.PI / 2),
    white,
    relay,
    [0, 0, 1.05],
  );
  kit.part(baffle, [0, 0.3, 1.0], [0, 0, 0], 2);
  const bus = kit.group(relay, [0, 0, -1.15]);
  kit.mesh(kit.box(0.95, 0.7, 0.7, 0.05), m.gold, bus);
  kit.mesh(kit.box(0.97, 0.06, 0.72), m.dark, bus, [0, 0.36, 0]);
  kit.mesh(new T.SphereGeometry(0.04, 8, 6), m.accent, bus, [0.38, 0.38, 0.3]);
  kit.part(bus, [0, -0.6, -0.8], [0, 0.5, 0], 0);
  const rtg = kit.group(relay, [0.48, 0, -1.15]);
  kit.mesh(
    kit
      .cyl(0.025, 0.025, 1.3, 8)
      .rotateZ(Math.PI / 2)
      .translate(0.65, 0, 0),
    m.alu,
    rtg,
  );
  const fins = kit.group(rtg, [1.45, 0, 0]);
  kit.mesh(kit.cyl(0.13, 0.13, 0.7, 16).rotateZ(Math.PI / 2), m.dark, fins);
  for (let k = 0; k < 6; k++)
    kit.mesh(kit.box(0.66, 0.02, 0.16), m.dark, fins, [0, 0, 0], [(k * Math.PI) / 6, 0, 0]);
  kit.part(rtg, [0.9, 0.2, 0], [0.5, 0, 0], 3);
  const laser = kit.group(relay, [-0.56, 0.2, 0.15]);
  kit.mesh(kit.cyl(0.11, 0.11, 0.46, 20).rotateX(Math.PI / 2), m.steel, laser);
  const lensGlow = kit.mesh(
    kit.cyl(0.08, 0.08, 0.02, 20).rotateX(Math.PI / 2),
    m.accent,
    laser,
    [0, 0, 0.24],
  );
  lensGlow.userData.noGhost = true;
  kit.part(laser, [-0.7, 0.3, 0.4], [0, 0.4, 0], 2.6);

  // The Sun, its ring and the coronagraph's mask, far out along S.
  const sun = makeSun(ctx, 1);
  ctx.scene.add(sun.group);
  const ringU = {
    uSize: { value: 1 },
    uE: { value: 1 },
    uD: { value: 0 },
    uHalf: { value: 1 },
    uPhi: { value: 0.6 },
    uOn: { value: 0 },
    uFlick: { value: 1 },
    cColour: { value: new T.Color("#dfe9ff").lerp(kit.accent, 0.25).multiplyScalar(1.7) },
  };
  const quad = kit.keep(new T.PlaneGeometry(1, 1));
  const ring = new T.Mesh(
    quad,
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: FACING,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          uniform float uE;
          uniform float uD;
          uniform float uHalf;
          uniform float uPhi;
          uniform float uOn;
          uniform float uFlick;
          uniform vec3 cColour;
          varying vec2 vQ;
          void main() {
            float r = length(vQ) * ${K.toFixed(2)};
            float a = atan(vQ.y, vQ.x);
            float c = cos(a - uPhi);
            // Off the line there are two images: the nearer arc a little outside the ring's
            // radius and brighter, the far one inside it and fainter.
            float rr = uE + uD * clamp(c * 4.0, -1.0, 1.0);
            float e = (r - rr) / 0.035;
            float band = exp(-e * e);
            float arc = smoothstep(uHalf - 0.12, uHalf + 0.02, abs(c));
            float k = band * arc * mix(0.55, 1.0, smoothstep(-0.3, 0.3, c));
            gl_FragColor = vec4(cColour * k * uOn * uFlick, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: ringU,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  ring.frustumCulled = false;
  ctx.scene.add(ring);
  const maskU = { uSize: { value: 1 } };
  const mask = new T.Mesh(
    quad,
    kit.keep(
      new T.ShaderMaterial({
        vertexShader: FACING,
        fragmentShader: /* glsl */ `
          ${FRAG_HEAD}
          varying vec2 vQ;
          void main() {
            if (length(vQ) > 1.0) discard;
            gl_FragColor = vec4(0.004, 0.004, 0.006, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: maskU,
      }),
    ),
  );
  mask.frustumCulled = false;
  mask.visible = focal;
  ctx.scene.add(mask);
  // The Sun's light on the relay, from the Sun as drawn. The stage's own key light stays too, as
  // a fill that keeps the craft readable against the dark.
  const light = new T.DirectionalLight("#fff1dc", 1.3);
  ctx.scene.add(light, light.target);

  // The laser home, which aims just off the Sun, where the Earth lies at this distance; and for
  // the focal act, the focal line itself, faint, running out through the relay.
  const lineMat = (u: Record<string, { value: unknown }>, len: number) =>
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
          uniform float uPulse;
          uniform vec3 cColour;
          varying float vA;
          void main() {
            float d = abs(vA) * ${len.toFixed(1)};
            float f = fract(d * 0.08 - uTime);
            float pulse = smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.3, 0.45, f));
            float fade = 1.0 - smoothstep(0.05, 1.0, abs(vA));
            gl_FragColor = vec4(cColour * (0.25 + uPulse * pulse) * fade * uOn, 1.0);
            ${FRAG_TAIL}
          }`,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
  const HOME = 260;
  const homeU = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uPulse: { value: 3 },
    cColour: { value: kit.accent.clone().lerp(new T.Color("#ffffff"), 0.3) },
  };
  const home = kit.mesh(
    kit.cyl(0.03, 0.03, 1, 6, true).translate(0, 0.5, 0),
    lineMat(homeU, HOME),
    root,
  );
  home.quaternion.setFromUnitVectors(up, S.clone().addScaledVector(lift, 0.004).normalize());
  home.scale.set(1, HOME, 1);
  const LINE = 160;
  const lineU = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uPulse: { value: 0 },
    cColour: { value: kit.accent.clone().multiplyScalar(0.5) },
  };
  const line = kit.mesh(kit.cyl(0.015, 0.015, 2, 6, true), lineMat(lineU, LINE), root);
  line.quaternion.setFromUnitVectors(up, S);
  line.scale.set(1, LINE, 1);
  line.visible = focal;
  for (const o of [home, line]) {
    o.frustumCulled = false;
    kit.solo(o);
    o.userData.noGhost = true;
  }

  const eye = new T.Vector3();
  const at = new T.Vector3();
  const from = new T.Vector3();
  return {
    root,
    size: 2.2,
    centre: [0, 0, 0],
    setting: "space",
    // The Sun this act draws is the only one in its sky.
    ownSun: true,
    look,
    lookFar: focal ? 0.36 : 0.14,
    layout: {
      kind: "volume",
      spacing: 34,
      count: 30,
      jitter: 0.3,
      yaw: "same",
      height: [-14, 14],
    },
    update(time, _dt, run, p) {
      const power = kit.fade * (0.3 + 0.7 * run);
      // Distance from the Sun in AU: the lens act sails out along the line; the relay of the
      // focal act already holds its place on it.
      const z = focal ? 650 : mix(420, 800, ramp(p, 0.1, 0.9));
      const alpha = (SUN * 550) / z;
      // How well it sits on the line: two short arcs while it is off it, a whole ring once on.
      const align = focal ? ramp(p, 0.06, 0.3) : ramp(p, 0.55, 0.85);
      ringU.uE.value = Math.sqrt(z / 550);
      ringU.uD.value = 0.14 * (1 - align);
      ringU.uHalf.value = mix(Math.cos(0.45), -0.25, align);
      // Nearer than 550 AU the bent light meets inside the Sun, so there is no ring to see yet.
      const formed = focal ? 1 : ramp(z, 545, 600);
      const clear = focal ? ramp(p, 0.36, 0.55) : 0;
      ringU.uOn.value = formed * (focal ? 0.45 + 0.85 * clear : 0.35 + 0.75 * align);
      // The probe's signal comes through the lens: the ring brightens and dims with its bits.
      const sig = focal ? ramp(p, 0.45, 0.52) * (1 - ramp(p, 0.75, 0.85)) : 0;
      const tt = time * 1.5 * kit.speed + p * 30;
      const n = Math.floor(tt);
      const h = Math.sin(n * 12.9898) * 43758.5453;
      const bit = h - Math.floor(h) > 0.45 ? 1 : 0;
      const f = tt - n;
      ringU.uFlick.value = 1 + sig * (bit * 0.5 * ramp(f, 0, 0.2) * (1 - ramp(f, 0.6, 1)) - 0.2);
      // The coronagraph's mask slides in from outside the glare and covers the disc; with the
      // disc covered, the glare round it falls away.
      const slide = focal ? ramp(p, 0.26, 0.44) : 0;
      sun.dim.value = focal ? 0.8 * ramp(p, 0.34, 0.54) : 0;

      ctx.camera.getWorldPosition(eye);
      const L = eye.distanceTo(root.position) * 50 + 600;
      at.copy(eye).addScaledVector(S, L);
      sun.group.position.copy(at);
      sun.group.scale.setScalar(L * alpha);
      const Lr = L * (1 - 4 * alpha);
      ring.position.copy(eye).addScaledVector(S, Lr);
      ringU.uSize.value = Lr * alpha * K;
      const Lm = L * (1 - 6 * alpha);
      mask.position
        .copy(eye)
        .addScaledVector(S, Lm)
        .addScaledVector(side, Lm * alpha * 6.5 * (1 - slide))
        .addScaledVector(lift, Lm * alpha * 2 * (1 - slide));
      maskU.uSize.value = Lm * alpha * 1.04;
      sun.update(time, ctx.camera);
      light.position.copy(root.position).addScaledVector(S, 50);
      light.target.position.copy(root.position);

      // Home: from the laser terminal, once the relay has something to send.
      relay.updateMatrixWorld();
      laser.getWorldPosition(from);
      home.position.copy(from).sub(root.position);
      homeU.uTime.value = time * 0.6 * kit.speed + p * 8;
      homeU.uOn.value = power * (focal ? ramp(p, 0.58, 0.7) : ramp(p, 0.8, 0.9));
      lineU.uOn.value = kit.fade * ramp(p, 0.1, 0.3);
    },
    dispose() {
      sun.dispose();
      ctx.scene.remove(sun.group, ring, mask, light, light.target);
    },
  };
}
