import * as T from "three";
import {
  settlement,
  growthFactor,
  floorsAt,
  stages,
  stageAt,
} from "../app/islands/settlement.js";
import assert from "node:assert/strict";
import {
  slots,
  HOME_SIZE,
  reach,
  band,
  worldRadius,
} from "../app/islands/sea.js";

const disks = [{ x: 0, z: 0, size: HOME_SIZE }];
for (let level = 1; level <= 20; level++) {
  const radius = worldRadius(level);
  assert.equal(reach(level), level);
  assert.equal(radius, level * worldRadius(1));
  if (level < 3) {
    assert.ok(radius < HOME_SIZE);
    continue;
  }
  let area = 0;
  for (let slot = 0; slot < slots(level); slot++) {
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
  assert.ok(share > 0.2 && share < 0.3);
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
const none = new Set(),
  earned = new Set([islands[1]]);
const height = develop(1, none, false, 10);
const initial = visibleMeshes();
assert.equal(develop(1, none, true, 10), height);
develop(3, earned, true, 10);
assert.equal(visibleMeshes(), initial + 2);
islands[1].met = true;
develop(3, earned, false, 10);
assert.equal(visibleMeshes(), initial + 3);
assert.ok(islands[1].group.children.at(-1).visible);
assert.ok(!islands[2].group.children.at(-1).visible);
for (const [i, [level]] of stages.entries()) {
  assert.equal(stageAt(level), i);
  develop(level, none, false, 10);
  assert.ok(islands[0].group.children[i].visible);
}
assert.ok(develop(20, none, false, 10) > height);
assert.equal(visibleMeshes(), initial);
for (let level = 1; level <= 20; level++) {
  assert.ok(Math.abs(growthFactor(level) - (1 + 0.2 * (level - 1))) < 1e-8);
  assert.equal(floorsAt(level), level < 9 ? 1 : level < 15 ? 2 : 3);
  const top = develop(level, none, false, 10);
  assert.equal(top, develop(level, earned, true, 10));
  assert.ok(
    Math.abs(top - height - (level - 1) * (0.36 + 0.135 * 0.046)) < 1e-8,
  );
}
