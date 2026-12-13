import assert from "node:assert/strict";
import { cafePresence } from "../app/nova-cafe/presence.ts";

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
