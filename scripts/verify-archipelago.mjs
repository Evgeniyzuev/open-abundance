import assert from "node:assert/strict";
import { reach, band } from "../app/islands/sea.js";

const disks = [{ x: 0, z: 0, size: 2.2 }];
for (let level = 1; level <= 20; level++) {
  const radius = reach(level);
  assert.equal(radius, reach(level - 1) * 2);
  let area = 0;
  for (let slot = 0; slot < 6; slot++) {
    const { angle, r, size } = band(level, slot);
    const x = r * Math.sin(angle), z = r * Math.cos(angle);
    assert.ok(r - size > radius / 2 && r + size < radius);
    for (const other of disks) {
      assert.ok(Math.hypot(x - other.x, z - other.z) > size + other.size);
    }
    disks.push({ x, z, size });
    area += size ** 2;
  }
  const share = area / (radius ** 2 * 0.75);
  assert.ok(share > 0.2 && share < 0.3);
}
assert.equal(disks.length, 121);
console.log("Archipelago: 20 tiers, 120 islands, no overlaps, radius doubles");
