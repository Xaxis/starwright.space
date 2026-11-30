/**
 * Bloom's blur reads past the frame's edge as the edge texel, so a bright source at the edge is
 * counted again for every tap that falls outside: its glow doubles as it crosses the edge, a whole
 * flash as the Sun or a bright stream comes into the frame. Fading the bright pass to nothing over a
 * thin band at the edge lets a source's glow grow smoothly as it comes in. The band is wider top
 * and bottom so it is about as wide on screen as at the sides on a landscape frame.
 */
const ANCHOR = "gl_FragColor = mix( outputColor, texel, alpha );";

export function fadeBloomEdges(fragmentShader: string): string {
  if (!fragmentShader.includes(ANCHOR))
    throw new Error("three's bloom high-pass shader changed: the edge fade no longer applies");
  return fragmentShader.replace(
    ANCHOR,
    `${ANCHOR}
  vec2 band = vec2(0.0375, 0.06);
  vec2 edge = smoothstep(vec2(0.0), band, vUv) * smoothstep(vec2(0.0), band, 1.0 - vUv);
  gl_FragColor *= edge.x * edge.y;`,
  );
}
