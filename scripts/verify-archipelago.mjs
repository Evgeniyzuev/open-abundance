import { dusk } from "../app/islands/dusk.js";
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

const disks = [{ x: 0, z: 0, size: HOME_SIZE, sx: 1, sz: 1 }];
let contacts = 0;
for (let level = 1; level <= 30; level++) {
  const radius = worldRadius(level);
  assert.equal(reach(level), level);
  assert.equal(radius, level * worldRadius(1));
  if (level < 3) {
    assert.ok(radius < HOME_SIZE);
    continue;
  }
  let area = 0;
  for (let slot = 0; slot < slots(level); slot++) {
    const { angle, r, size, sx, sz } = band(level, slot);
    const x = r * Math.sin(angle),
      z = r * Math.cos(angle);
    assert.ok(r > worldRadius(level - 1) && r < radius);
    for (const other of disks) {
      const dx = x - other.x,
        dz = z - other.z;
      const ratio =
        1 /
        (size / Math.hypot(dx / sx, dz / sz) +
          other.size / Math.hypot(dx / other.sx, dz / other.sz));
      if (ratio < 1) contacts++;
      assert.ok(ratio > 0.87);
    }
    disks.push({ x, z, size, sx, sz, level });
    area += size ** 2 * sx * sz;
  }
  const share = area / (radius ** 2 - worldRadius(level - 1) ** 2);
  assert.ok(share > 0.28 && share < 0.4);
}
assert.equal(disks.length, 201);
assert.equal(HOME_SIZE, 12.1);
assert.equal(
  disks.filter(({ sx, sz }) => Math.max(sx / sz, sz / sx) > 1.5).length,
  67,
);
assert.ok(contacts > 0);
console.log({ contacts });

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
islands[1].reward = 2;
islands[2].reward = 3;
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
develop(3, new Set([islands[2]]), false, 10);
assert.ok(islands[2].group.children.at(-1).visible);
assert.ok(!islands[1].group.children.at(-1).visible);
for (const [i, [level]] of stages.entries()) {
  assert.equal(stageAt(level), i);
  develop(level, none, false, 10);
  assert.ok(islands[0].group.children[i].visible);
}
assert.ok(develop(20, none, false, 10) > height);
assert.equal(visibleMeshes(), initial);
const tower = scene.getObjectByName("Core tower");
const platform = scene.getObjectByName("Core platform");
const vertices = tower.geometry.getAttribute("position");
function shaftRadius(y) {
  let radius = 0;
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) === y)
      radius = Math.max(radius, Math.hypot(vertices.getX(i), vertices.getZ(i)));
  }
  return radius;
}
const base = shaftRadius(0);
const neck = shaftRadius(1);
assert.ok(neck > 0 && base > 1.7 * neck);
for (let level = 1; level <= 30; level++) {
  assert.ok(Math.abs(growthFactor(level) - (1 + 0.2 * (level - 1))) < 1e-8);
  assert.equal(floorsAt(level), level < 9 ? 1 : level < 15 ? 2 : 3);
  const top = develop(level, none, false, 10);
  assert.ok(neck * tower.scale.x > 0.5 * 0.47 * 0.72 * growthFactor(level));
  assert.equal(platform.position.y, tower.position.y + tower.scale.y);
  assert.equal(top, develop(level, earned, true, 10));
  assert.ok(
    Math.abs(top - height - (level - 1) * (0.36 + 0.135 * 0.046)) < 1e-8,
  );
}
const mapScene = new T.Scene();
const map = disks.map(({ x, z, size, sx, sz, level = 0 }) => {
  const group = new T.Group();
  group.position.set(x, 0.25 * size, z);
  group.scale.set(sx, 1, sz);
  return {
    group,
    size,
    level,
    r: Math.hypot(x, z),
    elevation: group.position.y,
    body: { visible: true },
  };
});
const update = settlement(mapScene, map);
function bridgeCount(level) {
  update(level, none, false, 10);
  let count = 0;
  mapScene.traverseVisible((obj) => {
    if (obj.isMesh) count++;
  });
  return count;
}
assert.equal(bridgeCount(3), 0);
assert.ok(bridgeCount(4) > 0);
assert.ok(bridgeCount(20) > bridgeCount(4));
assert.equal(bridgeCount(1), 0);
develop(20, none, false, 10);
let previous = visibleMeshes();
for (let level = 21; level <= 30; level++) {
  develop(level, none, true, 10);
  assert.ok(visibleMeshes() > previous);
  previous = visibleMeshes();
}
develop(20, none, false, 10);
assert.equal(visibleMeshes(), initial);
const core = new T.Mesh(new T.SphereGeometry(), new T.MeshBasicMaterial());
const orbit = new T.Group(),
  halo = new T.Sprite(),
  lamp = new T.PointLight(),
  ring = new T.Group();
const animate = dusk(scene, core, orbit, halo, lamp, ring);
assert.equal(animate(true, 2, 1, false, 10), 1);
assert.equal(core.children.length, 8);
assert.equal(lamp.intensity, 0);
assert.ok(!ring.visible && !halo.visible && !orbit.visible);
assert.equal(animate(false, 0, 1, true, 10), 0);
assert.ok(lamp.intensity > 0 && halo.visible && ring.visible && orbit.visible);
console.log("30 levels, 200 islands, city and night/day checks passed");
// The open lotus stays below the equator and casts no shadow on the house.
const blades = core.children.map((axis) => axis.children[0]);
for (const blade of blades) {
  assert.ok(blade.visible && blade.children.every((mesh) => !mesh.castShadow));
}
const petal = blades[0].children[0].geometry;
petal.computeBoundingBox();
assert.ok(petal.boundingBox.max.x > 0.7 && petal.boundingBox.max.x < 0.85);
assert.ok(petal.boundingBox.max.y + blades[0].position.y < 0);
const mid = animate(true, 0.5, 2, false, 10);
assert.ok(mid > 0 && mid < 1);
animate(true, 1, 3, false, 10);
petal.computeBoundingBox();
assert.ok(petal.boundingBox.max.y + blades[0].position.y > 0.47);
