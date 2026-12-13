import assert from "node:assert/strict";
import { islandPoints, trailWish } from "../lib/islandPoints.ts";
import { arrange } from "../app/islands/personal.js";
import { band, slots, worldRadius } from "../app/islands/sea.js";

assert.deepEqual(islandPoints([], []), []);
const tasks = [
  { id: "closed", title: { en: "Task" }, difficulty_level: 3, can_accept: false },
  { id: "active", title: { ru: "Шаг" }, difficulty_level: 8, user_challenge_active: true, user_challenge_status: "accepted", can_accept: false },
  { id: "done", difficulty_level: 1, user_challenge_status: "completed" },
];
const [active, closed, done] = islandPoints([], tasks);
assert.equal(active.title, "Шаг");
assert.equal(active.level, 8);
assert.equal(active.restricted, false);
assert.equal(closed.title, "Task");
assert.equal(closed.restricted, true);
assert.equal(done.done, true);

const wishes = Array.from({ length: 41 * 12 }, (_, i) => ({
  id: String(i), level: i % 41, title: "Мечта", done: false,
}));
const points = islandPoints(wishes, tasks);
const groups = arrange(points);
const flattened = groups.flatMap(g => g.items);
assert.equal(flattened.length, wishes.length + tasks.length);
assert.deepEqual(new Set(flattened), new Set(points));
for (const { level, slot, items } of groups) {
  assert.ok(items.every(p => p.level === level));
  if (level < 3) continue;
  assert.ok(slot < slots(level));
  const { r } = band(level, slot);
  assert.ok(worldRadius(level - 1) < r && r <= worldRadius(level));
}
console.log("Island goals OK", flattened.length, "points across levels 0–40");

const targets = [{ ...wishes[0], done: true }, wishes[1], wishes[2]];
assert.equal(trailWish(targets, "2").id, "2", "prefer active favourite");
assert.equal(trailWish(targets, "0").id, "1", "skip completed favourite");
assert.equal(trailWish(targets, "gone").id, "1", "skip deleted favourite");
assert.equal(trailWish([targets[0]]), null);
