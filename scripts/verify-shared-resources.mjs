// pnpm test:shared-resources — «Что у меня простаивает»: titles, and what one viewer sees of others' items.
import assert from "node:assert/strict";
import { parseResourceTitle, pickOthersResources } from "../lib/sharedResources.ts";

assert.deepEqual(parseResourceTitle("  дрель   Bosch "), { title: "дрель Bosch" });
assert.equal("problem" in parseResourceTitle("x"), true);
assert.deepEqual(parseResourceTitle("дрель, пишите @drill_owner в t.me/drill"), { problem: "contacts" });

const row = (id, user, extra = {}) => ({ id, user_id: user, title: id, kind: "thing", mode: "lend", status: "active", asked_count: 0, created_at: "2026-12-05T10:00:00Z", ...extra });
const rows = [
  row("mine", "me"),
  row("a1", "a", { created_at: "2026-12-05T11:00:00Z" }),
  row("a2", "a", { created_at: "2026-12-05T12:00:00Z" }),
  row("b1", "b", { asked_count: 3 }),
  row("c1", "c"),
  row("d1", "d", { status: "paused" }),
  row("qa1", "qa")
];
const picked = pickOthersResources(rows, { viewerId: "me", consented: new Set(["me", "a", "b", "qa", "d"]), excluded: (id) => id === "qa" });
// Own, non-consenting (c), paused (d) and QA items are hidden; one item per owner; least asked first.
assert.deepEqual(picked.map((item) => item.id), ["a2", "b1"]);
console.log("shared resources ok");

// Pair of the day.
import { matchRoots, pickDailyPair } from "../lib/sharedResources.ts";
assert.deepEqual([...matchRoots("Хочу дрелью повесить полки")], ["дрель", "повес", "полки"]);
const others = [
  { id: "r1", title: "Дрель Bosch", kind: "thing", mode: "lend", status: "active" },
  { id: "r2", title: "Палатка на 3 человек", kind: "thing", mode: "lend", status: "active" }
];
const get = pickDailyPair({ viewerId: "me", day: "2026-12-05", viewerNeeds: [{ id: "w1", userId: "me", text: "Повесить полки, нужна дрель" }], others, ownResources: [], openRequests: [] });
assert.equal(get.kind, "get");
assert.equal(get.resource.id, "r1");
const give = pickDailyPair({
  viewerId: "me", day: "2026-12-05", viewerNeeds: [{ id: "w2", userId: "me", text: "Выучить английский" }], others,
  ownResources: [{ id: "m1", title: "Велосипед", kind: "thing", mode: "lend", status: "active" }, { id: "m2", title: "Английский язык", kind: "skill", mode: "swap", status: "paused" }],
  openRequests: [{ id: "q1", userId: "a", text: "Можно взять велосипед на выходные?" }, { id: "q2", userId: "me", text: "велосипед" }]
});
assert.equal(give.kind, "give");
assert.equal(give.requestId, "q1");
assert.equal(pickDailyPair({ viewerId: "me", day: "d", viewerNeeds: [], others, ownResources: [], openRequests: [] }), null);
console.log("daily pair ok");
