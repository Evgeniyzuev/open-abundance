import * as T from "three";
import { settlement } from "../app/islands/settlement.js";
import assert from "node:assert/strict";
import { reach, band, worldRadius } from "../app/islands/sea.js";

const disks = [{ x: 0, z: 0, size: 2.2 }];
for (let level = 1; level <= 20; level++) {
  const radius = worldRadius(level);
  assert.equal(reach(level), level);
  assert.equal(radius, level * worldRadius(1));
  let area = 0;
  for (let slot = 0; slot < 6; slot++) {
    const { angle, r, size } = band(level, slot);
    const x = r * Math.sin(angle),
      z = r * Math.cos(angle);
    assert.ok(r > worldRadius(level - 1) && r < radius);
    for (const other of disks) {
      assert.ok(Math.hypot(x - other.x, z - other.z) > size + other.size);
    }
    disks.push({ x, z, size });
    area += size ** 2;
  }
  const share = area / (radius ** 2 - worldRadius(level - 1) ** 2);
  assert.ok(share > (level === 1 ? 0.15 : 0.2) && share < 0.3);
}
assert.equal(disks.length, 121);
console.log(
  "Archipelago: 20 tiers, 120 islands, no overlaps, radius equals level",
);

const scene = new T.Scene();
const islands = disks.slice(0, 7).map(({ x, z, size }) => {
  const group = new T.Group();
  group.position.set(x, 0, z);
  scene.add(group);
  return {
    group,
    size,
    r: Math.hypot(x, z),
    elevation: 0.4,
    body: { visible: true },
  };
});
const develop = settlement(scene, islands);
function visibleMeshes() {
  let count = 0;
  scene.traverseVisible((obj) => {
    if (obj.isMesh) count++;
  });
  return count;
}
const height = develop(1, 0, false, 10);
const initial = visibleMeshes();
assert.equal(develop(1, 30, true, 10), height);
assert.ok(visibleMeshes() > initial);
assert.ok(develop(20, 0, false, 10) > height);
assert.equal(visibleMeshes(), initial);
