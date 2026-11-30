import assert from "node:assert/strict";
import { test } from "node:test";
import { LuminosityHighPassShader } from "three/addons/shaders/LuminosityHighPassShader.js";
import { fadeBloomEdges } from "../components/scene/bloom.ts";

test("the bloom edge fade lands in three's own high-pass shader", () => {
  const out = fadeBloomEdges(LuminosityHighPassShader.fragmentShader);
  assert.notEqual(out, LuminosityHighPassShader.fragmentShader);
  // The fade multiplies the pass's output after three sets it, inside main.
  const set = out.indexOf("gl_FragColor = mix( outputColor, texel, alpha );");
  const fade = out.indexOf("gl_FragColor *= edge.x * edge.y;");
  assert.ok(set > 0 && fade > set && fade < out.lastIndexOf("}"));
});

test("a changed shader fails loudly instead of losing the fade", () => {
  assert.throws(() => fadeBloomEdges("void main() { gl_FragColor = vec4(1.0); }"), /changed/);
});
