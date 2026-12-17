import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  canOpen,
  focuses,
  seasonChapters,
  suggested,
} from "../lib/novaSeason.ts";

const first = { id: "one", path_order: 1, quest_placement: "more" };
const active = { id: "two", path_order: 3, quest_placement: "active" };
const locked = { ...first, id: "locked", access_reasons: ["core_level"] };
const rows = [locked, first, active];
assert.equal(suggested(rows, []), active);
assert.equal(suggested(rows, ["two"]), first);
assert.equal(suggested(rows, ["one", "two"]), undefined);
assert.equal(
  suggested([{ ...first, user_challenge_status: "declined" }], []),
  undefined,
);
for (const condition of [
  { can_accept: false },
  { quests_missing: 1 },
  { quest_placement: "hidden" },
  { user_challenge_status: "completed" },
]) {
  assert.equal(canOpen({ ...first, ...condition }), false);
}
const stub = {
  id: "sale",
  verification_logic: "first_sale",
  difficulty_level: 2,
};
const chapters = seasonChapters(
  [
    active,
    first,
    stub,
    { ...stub, id: "repeat", is_permanent: true, difficulty_level: 1 },
  ],
  "personal",
);
assert.deepEqual(chapters, [[first, active], [], [stub], []]);

// Optional snapshot of the active challenge catalog, without user data.
if (process.argv[2]) {
  const catalog = JSON.parse(readFileSync(process.argv[2], "utf8"));
  for (const focus of focuses) {
    const groups = seasonChapters(catalog, focus);
    assert.deepEqual(
      groups.map((group) => group.length),
      [12, 5, 7, 6],
      focus,
    );
    assert.equal(new Set(groups.flat().map((q) => q.id)).size, 30);
  }
}
console.log("Nova season OK");
