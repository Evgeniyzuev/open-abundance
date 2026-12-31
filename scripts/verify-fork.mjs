import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { describeRoute, readRoute, rounds } from "../lib/fork.ts";
import { TRAITS } from "../lib/playGame.ts";

assert.equal(rounds.length,12);
const scenes = new Set();
for (const [, ...cards] of rounds) {
  assert.equal(cards.length,4);
  assert.equal(new Set(cards.map(([key])=>key)).size,4);
  for (const [,label,image] of cards) {
    assert.ok(label && existsSync("public/challenges/scenes/"+image+".webp"),image);
    scenes.add(image);
  }
}
assert.equal(scenes.size,32);
for (const trait of TRAITS) {
  let matches = 0;
  const code = rounds.map(([, ...cards], i) => {
    const j = cards.findIndex(([key]) => key === trait);
    if (j >= 0) matches++;
    return j >= 0 ? j : i%4;
  }).join("");
  assert.equal(matches,6);
  const r = describeRoute(code);
  assert.equal(r.first,trait);
  assert.notEqual(r.first,r.second);
  assert.equal(new Set(r.futures.map(x=>x[1])).size,3);
  assert.ok(r.path.prompt && !r.reading.includes("undefined"));
}
for (const input of ["1234",null,{},[],123,"0".repeat(13),"<script>"]) assert.equal(readRoute(input),"");
assert.equal(readRoute("0031"),"0031");
assert.equal(describeRoute("0031"),null);
console.log("Fork OK: 12 rounds, 32 scenes, all 8 archetypes reachable, valid drafts");

import { trials, mornings, forkRu } from "../lib/messages/fork.ts";
assert.deepEqual(Object.keys(trials).sort(), [...TRAITS].sort());
assert.equal(new Set(mornings).size, 4);
assert.ok(mornings.includes("calm"));
for (const key of TRAITS) {
  const item = trials[key];
  assert.ok(item.label && item.moment && item.action && item.next);
  assert.ok(scenes.has(item.image), key);
}
assert.equal(new Set(Object.values(trials).map(t => t.action)).size, 8);
assert.ok(forkRu.pause && forkRu.pass && forkRu.privacy);
console.log("Morning preview OK: four options and eight distinct exercises");

import { storyOrder } from "../lib/storyRoute.ts";
import { boats, boat } from "../lib/messages/freedom.ts";

assert.deepEqual(storyOrder(0, null), [0, 1, 2]);
assert.deepEqual(storyOrder(0, "unsure", { first: "calm", second: "create" }), [2, 1, 0]);
for (const first of TRAITS) for (const second of TRAITS) {
  for (const i of [0, 1, 2]) {
    const route = { first, second };
    for (const answer of ["yes", "keep", "no", "unsure"]) {
      const order = storyOrder(i, answer, route);
      assert.deepEqual([...order].sort(), [0, 1, 2]);
      if (answer !== "unsure") assert.equal(order[answer === "no" ? 2 : 0], i);
    }
  }
}
assert.equal(new Set(boats.flatMap(b => b.endings)).size, 3 * boat.answers.length);
for (const i of [0, ...boats.map(b => b.image)]) assert.ok(existsSync("public/fork/boat-" + i + ".webp"));
console.log("Chapter two OK: 768 route combinations, nine endings and all images");

import { doors, optionsFor, readMarks } from "../lib/possibilities.ts";
import { mapRu } from "../lib/messages/possibilities.ts";
assert.deepEqual(readMarks("["), {});
assert.deepEqual(readMarks('{"create":"more","unknown":"pass","calm":"secret","text":"private"}'), { create: "more" });
assert.deepEqual([...new Set(Object.values(doors).flat())].sort(), [...TRAITS].sort());
for (const [door, paths] of Object.entries(doors)) {
  assert.equal(new Set(paths).size, 3);
  assert.ok(mapRu.doors[door]);
  for (const id of paths) {
    assert.ok(mapRu.guessText[id] && trials[id].next);
    assert.equal(optionsFor(door, {}, [id])[0], id);
    assert.equal(optionsFor(door, { [id]: "pass" }, [id])[2], id);
    assert.notEqual(optionsFor(door, { [id]: "more" }, [id])[0], id);
  }
}
console.log("Possibility map OK: four starting points, eight paths, reversible priorities, whitelisted memory");
