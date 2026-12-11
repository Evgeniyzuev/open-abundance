// pnpm test:trail-scene — «Тропа роста» steps, layout and hops (lib/trailScene.ts).
import assert from "node:assert/strict";
import { trailColor, trailHeight, trailHeroIndex, trailHeroStart, trailHops, trailLayout, trailSteps, trailUi } from "../lib/trailScene.ts";

const quests = [
  { id: "c", title: "C", status: null, pathOrder: 3, reward: 1 },
  { id: "a", title: "A", status: "completed", pathOrder: 1, reward: 1 },
  { id: "side", title: "S", status: null, pathOrder: null, reward: 1 },
  { id: "b", title: "B", status: "accepted", pathOrder: 2, reward: 1 },
  { id: "d", title: "D", status: null, pathOrder: 4, reward: 1 }
];
const steps = trailSteps(quests);
assert.deepEqual(steps.map((step) => `${step.id}:${step.state}`), ["a:done", "b:current", "c:ahead", "d:ahead"], "path only, ordered, one current");
assert.equal(trailHeroIndex(steps), 1);
assert.equal(trailHeroIndex(trailSteps(quests.map((quest) => ({ ...quest, status: "completed" })))), 3, "all done: last stone");
assert.equal(trailHeroStart(null, 4), 4, "first visit: in place");
assert.equal(trailHeroStart(2, 4), 2, "hops over new steps");
assert.equal(trailHeroStart(9, 4), 4, "never ahead of the path");
assert.deepEqual(trailHops(1, 4), [2, 3, 4]);
assert.deepEqual(trailHops(3, 1), [2, 1]);
assert.deepEqual(trailHops(2, 2), []);
const layout = trailLayout(12);
assert.equal(layout.length, 12);
for (let index = 1; index < layout.length; index += 1) {
  const gap = Math.hypot(layout[index].x - layout[index - 1].x, layout[index].z - layout[index - 1].z);
  assert.ok(gap > 1.25 && gap < 3.5, `stones ${index - 1}-${index} are a hop apart (${gap.toFixed(2)})`);
}
assert.ok(layout[11].y > layout[0].y + 5, "the trail climbs");
layout.forEach((point) => assert.ok(Math.abs(point.y - 0.35 - trailHeight(point.x, point.z)) < 1e-9, "stones sit on the hill"));
assert.match(trailColor(0, 12), /^#[0-9a-f]{6}$/);
assert.notEqual(trailColor(0, 12), trailColor(11, 12));
assert.equal(trailUi("stepOf", "ru", { n: 2, m: 12 }), "Шаг 2 из 12");
console.log("trail scene ok");
