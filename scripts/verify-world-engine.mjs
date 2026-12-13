// node --experimental-strip-types scripts/verify-world-engine.mjs
import assert from "node:assert/strict";
import * as T from "three";
import { performancePose, syllable, voiceShape } from "../lib/world/performance.ts";
import { encounter, frogPose } from "../lib/world/wildlife.ts";
import { skyLight } from "../lib/world/skyLight.ts";
import { springWater, waterLight } from "../lib/world/water.ts";
import { sea } from "../app/islands/sea.js";
import { startWorldLoop, resolutionGovernor } from "../lib/world/runtime.ts";
import { disposeScene } from "../lib/world/resources.ts";
import { pineGeometry, grassField } from "../lib/world/vegetation.ts";
import { miniature } from "../app/islands/land.js";

const dimensions = (geometry) => {
  geometry.computeBoundingBox();
  assert.ok(geometry.attributes.position.array.every(Number.isFinite));
  assert.equal(geometry.attributes.position.count, geometry.attributes.color.count);
  assert.equal(geometry.attributes.position.count, geometry.attributes.normal.count);
  return geometry.boundingBox;
};
for (const snow of [false, true]) {
  const full = pineGeometry(false, snow);
  const low = pineGeometry(true, snow);
  assert.ok(full.attributes.position.count > low.attributes.position.count);
  assert.deepEqual(full.attributes.position.array, pineGeometry(false, snow).attributes.position.array);
  assert.ok(Math.abs(dimensions(full).max.y - dimensions(low).max.y) < 0.001);
  for (const distant of [false, true]) {
    const island = miniature(snow ? "stars" : "studio", 42, distant);
    assert.ok(dimensions(island).max.y > 0.8);
  }
}
const patches = Array.from({ length: 100 }, (_, i) => ({ x: i, y: 0, z: i, ry: i }));
const field = grassField(patches, false, false);
const still = grassField(patches, true, true);
assert.equal(field.mesh.count, patches.length);
assert.ok(dimensions(field.mesh.geometry).min.y === 0);
assert.ok(still.mesh.geometry.attributes.position.count < field.mesh.geometry.attributes.position.count);
const compile = (material) => {
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader };
  material.onBeforeCompile(shader);
  return shader;
};
const shader = compile(field.mesh.material);
assert.match(shader.vertexShader, /instanceMatrix/);
assert.ok(!compile(still.mesh.material).vertexShader.includes("windTime"));
field.update(2, new T.Vector3(1, 2, 3));
assert.equal(shader.uniforms.windTime.value, 2);
assert.deepEqual(shader.uniforms.walker.value.toArray(), [1, 2, 3]);

// Same assets referenced by many nodes and the inactive LOD list must be freed once.
const scene = new T.Scene();
const texture = new T.Texture();
const mat = new T.MeshBasicMaterial({ map: texture });
const geo = new T.BoxGeometry();
scene.add(new T.Mesh(geo, mat), new T.Mesh(geo, [mat, mat]), field.mesh);
let freed = 0;
for (const item of [geo, mat, texture, field.mesh, field.mesh.material, field.mesh.geometry]) {
  item.addEventListener("dispose", () => freed++);
}
disposeScene(scene, [geo, texture]);
assert.equal(freed, 6);

const changes = [];
const sample = resolutionGovernor(1.75, (ratio) => changes.push(ratio));
for (let i = 0; i < 120; i++) sample(50);
assert.deepEqual(changes, [1.5, 1.25, 1]);
for (let i = 0; i < 150; i++) sample(20);
sample(5000);
for (let i = 0; i < 399; i++) sample(20);
assert.equal(changes.at(-1), 1);
sample(20);
assert.equal(changes.at(-1), 1.25);
for (let i = 0; i < 1500; i++) sample(20);
assert.equal(changes.at(-1), 1.75);

// A virtual display clock avoids timing-sensitive browser assertions.
const host = { clientWidth: 390, clientHeight: 844 },
  draws = [],
  pending = new Map();
globalThis.document = Object.assign(new EventTarget(), { hidden: false });
let sequence = 0;
globalThis.requestAnimationFrame = (fn) => {
  pending.set(++sequence, fn);
  return sequence;
};
globalThis.cancelAnimationFrame = (id) => pending.delete(id);
function tick(now) {
  assert.equal(pending.size, 1);
  const [[id, fn]] = pending;
  pending.delete(id);
  fn(now);
}
const loop = startWorldLoop(host, (dt, t) => draws.push([dt, t]), { minInterval: 30 });
loop.sync();
tick(0);
tick(16);
tick(32);
assert.deepEqual(draws, [
  [0, 0],
  [0.032, 0.032]
]);
document.hidden = true;
document.dispatchEvent(new Event("visibilitychange"));
assert.equal(pending.size, 0);
document.hidden = false;
document.dispatchEvent(new Event("visibilitychange"));
tick(30000);
assert.deepEqual(draws.at(-1), [0, 0.032]);
tick(30200);
assert.equal(draws.at(-1)[0], 0.05);
host.clientWidth = 0;
loop.sync();
assert.equal(pending.size, 0);
host.clientWidth = 390;
loop.sync();
tick(40000);
loop.dispose();
loop.sync();
assert.equal(pending.size, 0);
console.log("World engine OK: clock, adaptive resolution, disposal, grass and both pine LODs.");

// Both views use the same highlight model without an offscreen render pass.
const pools = new T.Scene();
const spring = springWater(1.39, 1.54, 0.71);
const pond = springWater(1.7, 1.7, 0.95);
pools.add(spring, pond);
spring.material.uniforms.time.value = 3;
assert.equal(pond.material.uniforms.time.value, 0);
assert.ok(spring.material.fragmentShader.includes(waterLight));
assert.equal(spring.material.transparent, false);
assert.equal(spring.material.fog, true);
const valley = skyLight(pools, "valley");
const oceanScene = new T.Scene();
const ocean = sea(oceanScene);
const sky = skyLight(oceanScene, "sea");
const surface = oceanScene.children.find(node => node.isMesh);
assert.ok(surface.material.fragmentShader.includes(waterLight));
const day = sky.sun.intensity;
sky.setNight(true);
ocean.update(2, 33, 155, 1);
assert.ok(sky.sun.intensity < day);
assert.equal(valley.sun.intensity, 2.7);
assert.equal(surface.material.uniforms.night.value, 1);
assert.equal(surface.material.uniforms.range.value, 33);
sky.setNight(false);
assert.equal(sky.sun.intensity, day);
disposeScene(pools);
disposeScene(oceanScene, [ocean.coast]);
console.log("Shared water and day/night lighting OK");

const react = encounter(2.85, 3.2);
assert.equal(react(0, Infinity), 3.2);
assert.equal(react(0.1, 2.5), 0);
assert.equal(react(0.5, 2, true), 0.5, "a tap cannot interrupt a dive");
assert.equal(react(4, 2), 3.2);
react(1, 3);
assert.equal(react(1, 2.5), 3.2, "hovering at the edge does not restart the reaction");
assert.equal(react(0, 2.5, true), 0, "a deliberate tap can replay it");
react(4, Infinity);
assert.equal(react(0.2, 2.3), 0, "a new approach after leaving");
assert.ok(frogPose(0.16).crouch > 0.8);
assert.ok(frogPose(0.45).height > 0.25);
assert.ok(frogPose(1).height < -0.6 && frogPose(1).ripple > 0);
assert.ok(frogPose(2.22).height > 0);
assert.equal(frogPose(3.2).away, 0);
assert.equal(frogPose(3.2).height, 0);
console.log("Wildlife approach, dive, recovery and replay OK");

// A change of appearance never changes the beat. Both feet must not leave the floor together.
for (const mode of ["portrait", "groove", "wave"]) {
  for (let frame=0; frame<480; frame++) {
    const beat=frame/30;
    const pose=performancePose(beat,mode);
    assert.ok(pose.left.lift * pose.right.lift === 0);
    assert.ok(Math.abs(pose.hip) <= .16);
    assert.equal(pose.left.lift,performancePose(beat,mode,"wow").left.lift);
    for(const v of Object.values(pose.left)) assert.ok(Number.isFinite(v));
    const {open,round}=syllable(beat);
    assert.ok(open>=0 && open<=1 && round>=0 && round<=1);
  }
}
assert.equal(performancePose(0,"portrait","wink").wink,1);
assert.notEqual(performancePose(1,"groove").left.elbow,performancePose(1,"wave").left.elbow);
assert.equal(syllable(.2).open,1);
assert.equal(syllable(.72).open,0);
assert.equal(syllable(16.2).open,1);
const bins = new Uint8Array(512);
bins[2]=255;
assert.equal(voiceShape(bins,47).open,0,"bass alone");
bins[11]=230;bins[36]=195;
assert.ok(voiceShape(bins,47).open>.8);
console.log("Studio: scored vowels, voice bands, gestures and foot contact OK");
