// Run from the repository with node docs/assets/expedition/traveler/verify.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { AnimationMixer, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const glb = await readFile(new URL("Traveler.glb", import.meta.url));
const { scene, animations } = await new GLTFLoader().parseAsync(
  glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), ""
);
let model;
scene.traverse(node => {
  if (!node.isSkinnedMesh) return;
  assert.ok(!model, "Expected a single skinned mesh");
  model = node;
});
assert.equal(model.skeleton.bones.length, 14);
assert.ok(model.material.vertexColors);
assert.deepEqual(animations.map(a => a.name).sort(), ["Idle", "Walk"]);
for (const clip of animations) {
  assert.ok(clip.validate());
  assert.ok(Math.abs(clip.duration - (clip.name === "Idle" ? 2 : 0.8)) < 1e-5);
  for (const track of clip.tracks) {
    const n = track.getValueSize();
    for (let i = 0; i < n; i++) {
      assert.ok(Math.abs(track.values[i] - track.values.at(i - n)) < 1e-5, track.name + " loop");
    }
  }
}

const mixer = new AnimationMixer(scene);
mixer.clipAction(animations.find(a => a.name === "Walk")).play();
let slip = 0;
for (let frame = 0; frame < 24; frame++) {
  mixer.setTime(frame / 30);
  const foot = scene.getObjectByName(frame < 12 ? "BootL" : "BootR");
  const pos = foot.getWorldPosition(new Vector3());
  pos.z += 0.95 * (frame % 12) / 30;
  slip = Math.max(slip, pos.distanceTo(new Vector3(frame < 12 ? 0.148 : -0.148, 0.14, 0.19)));
}
assert.ok(slip < 1e-4, "Drift during stance");
console.log(model.geometry.index.count / 3, "triangles, two loops, max ankle error (m)", slip);
