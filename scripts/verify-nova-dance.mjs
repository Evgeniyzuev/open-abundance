import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Euler, Quaternion, Vector3 } from "three";
import { footSupport, prepareDance } from "../lib/novaDance.ts";

const decode = value => new Int16Array(Uint8Array.from(Buffer.from(value, "base64")).buffer);
for (const name of ["popping", "jazz", "house", "waacking", "locking"]) {
  const raw = JSON.parse(readFileSync("public/motions/" + name + ".json", "utf8"));
  const c = prepareDance({ ...raw, q: decode(raw.q), t: decode(raw.t) }, raw.source);
  assert.equal(c.frames, raw.frames);
  assert.equal(c.bpm, raw.bpm);
  const before = decode(raw.q);
  function oldHeading(i) {
    const rotation = new Quaternion().fromArray(before, i * c.bones.length * 4).normalize();
    const yaw = new Euler().setFromQuaternion(rotation, "YXZ").y;
    return rotation.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.8 * Math.tanh(yaw / 0.8) - yaw));
  }
  assert.equal(c.bones[0], "hips");
  let peak = 0, limb = 0, oldPeak = 0;
  for (let j = 0; j < c.bones.length; j++) {
    const pose = i => new Quaternion().fromArray(c.q, (i*c.bones.length+j)*4).normalize();
    let prev = pose(c.frames - 1);
    for (let i = 0; i < c.frames; i++) {
      const current = pose(i);
      const delta = current.angleTo(prev)*180/Math.PI;
      if (c.bones[j] === "hips") {
        peak = Math.max(peak, delta);
        const previous = (i+c.frames-1)%c.frames;
        const old = oldHeading(previous).angleTo(oldHeading(i))*180/Math.PI;
        oldPeak = Math.max(oldPeak, old);
        if (old > 70) console.log(name, (i/c.fps).toFixed(2), old.toFixed(1), "->", delta.toFixed(1));
      }
      else limb = Math.max(limb, delta);
      prev = current;
    }
  }
  assert.ok(peak < 33 && limb < 45, name + " has an implausible joint flip");
  if (oldPeak > 70) assert.ok(peak < oldPeak / 2);
  console.log(name, "max degrees per frame, hips and other joints:", peak.toFixed(2), limb.toFixed(2));
}
const foot = footSupport();
const p = new Vector3();
foot.update(0, p, 1/30);
for (let i = 1; i <= 10; i++) {
  p.x = i * 0.005;
  assert.ok(Math.abs(foot.update(0, p, 1/30).x + p.x) < 1e-6);
}
p.x += 0.25;
assert.ok(foot.update(0, p, 1/30).length() < 0.05);
assert.ok(foot.update(1, p, 1/30).length() < 0.03);
foot.reset();
assert.equal(foot.update(1, p, 1/30).length(), 0);

import { heartPop, HEART_BPM } from "../lib/heartPop.ts";
const wav = readFileSync("public/heart-pop.wav");
assert.equal(wav.toString("ascii", 0, 4), "RIFF");
const data = wav.indexOf("data");
assert.ok(data > 0);
const duration = wav.readUInt32LE(data + 4) / wav.readUInt32LE(28);
assert.ok(Math.abs(duration * HEART_BPM / 60 - 32) < 0.0001);
assert.deepEqual(heartPop(0), heartPop(32));
assert.equal(heartPop(4).left, 1);
assert.equal(heartPop(9).right, 1);
for (const beat of [14, 29]) {
  const { left, right, wink } = heartPop(beat);
  assert.equal(left * right * wink, 1);
}
for (let frame = 0; frame < 3200; frame++) {
  const a = heartPop(frame / 100), b = heartPop((frame + 1) / 100);
  for (const key of Object.keys(a)) assert.ok(Math.abs(a[key] - b[key]) < 0.05, key);
}
console.log("Heart Pop: loop length, gestures and continuous beat cues verified");
