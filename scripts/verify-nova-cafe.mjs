import assert from "node:assert/strict";
import { cafePresence } from "../app/nova-cafe/presence.ts";
import { headWeight, headPose } from "../app/nova-cafe/rig.ts";

const scene = cafePresence(() => .5);
assert.equal(scene.step(0).focus, "viewer");
assert.ok(scene.step(.8).smile > .8);
const outside = scene.step(3);
assert.equal(outside.focus, "window");
assert.ok(outside.x < 0 && outside.y < 0);
scene.notice(600, 650, true);
const tap = scene.step(.3);
assert.equal(tap.focus, "pointer");
assert.ok(tap.x > 0 && tap.y > 0 && tap.smile > .8 && tap.nod > .8);
assert.deepEqual(scene.step(0), tap);
scene.notice(20, 10, true);
assert.equal(scene.step(.01).focus, "pointer");
assert.equal(scene.step(.8).focus, "viewer");
assert.equal(scene.step(2.1).focus, "window");
assert.equal(scene.step(4).focus, "viewer");
const coffee = scene.step(4);
assert.equal(coffee.focus, "coffee");
assert.ok(coffee.chin > 0 && coffee.y > 0);
scene.notice(10, 10, false);
assert.equal(scene.step(.4).smile, 0);
assert.equal(scene.step(1).focus, "coffee");

for (const value of [0, .5, .999]) {
  const idle = cafePresence(() => value);
  const seen = new Set();
  for (let frame = 0; frame < 1200; frame++) {
    const pose = idle.step(1 / 40);
    seen.add(pose.focus);
    assert.ok(Math.abs(pose.x) <= 1 && Math.abs(pose.y) <= 1);
    assert.ok(pose.smile >= 0 && pose.smile <= 1);
  }
  assert.deepEqual([...seen], ["viewer", "window", "coffee"]);
}
console.log("Café greeting, interruptions, attention and 30s idle sequences passed.");

// Guard against stretching the café or separating the jaw from the eyes.
for (const [x, y] of [[216, 112], [184, 232], [480, 208], [504, 312], [153, 362], [250, 450]]) {
  assert.equal(headWeight(x, y), 0);
}
const landmarks = [[300, 241], [378, 228], [268, 281], [412, 276], [347, 303], [350, 346]];
for (const [x, y] of landmarks) assert.equal(headWeight(x, y), 1);
for (const direction of [-1, 1]) {
  const pose = headPose(direction, direction * 10, direction * .08);
  for (const [x, y] of landmarks) {
    for (const [u, v] of landmarks) {
      const after = Math.hypot(pose.x(x,y) - pose.x(u,v), pose.y(x,y) - pose.y(u,v));
      assert.ok(Math.abs(after - Math.hypot(x - u, y - v)) < 1e-8);
    }
  }
}
console.log("Pinned background and rigid facial landmarks passed.");
