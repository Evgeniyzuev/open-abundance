import assert from "node:assert/strict";
import { dayTwo, mentorGroup, guidanceChange, PILOT_START } from "../lib/novaPath.ts";
import { buildDailyReport, participantsFromSnapshot } from "../lib/dailyAnalytics.ts";
import { buildFixtureSnapshot } from "./fixtures/daily-analytics-fixture.mjs";

const hour = 3600000;
const start = PILOT_START + hour;
const now = start + 72 * hour;
const iso = (n) => new Date(n).toISOString();
for (const [age, ok] of [
  [23, false],
  [24, true],
  [47, true],
  [48, false],
  [70, false]
]) {
  assert.equal(dayTwo(start, [iso(start + age * hour)], now, start), ok);
}
assert.equal(dayTwo(start, [], now, start + 1), null);
assert.equal(dayTwo(start, [], start + 47 * hour, start), null);
const id = "00000000-0000-4000-8000-000000000001";
assert.equal(mentorGroup(id, iso(start)), true);
assert.equal(mentorGroup(id, iso(start - 2 * hour)), false);
assert.equal(mentorGroup("f" + id.slice(1), iso(start)), false);
const wallet = guidanceChange(null, { type: "choose", choice: "wallet" }, now);
assert.equal(guidanceChange(null, { type: "choose", choice: "other" }, now), null);
assert.equal(guidanceChange(wallet, { type: "ask", kind: "wish", id, due: now + hour }, now), null);
assert.equal(guidanceChange(wallet, { type: "ask", kind: "task", id, due: now - hour }, now), null);
const pending = { ...wallet, ...guidanceChange(wallet, { type: "ask", kind: "task", id, due: now + hour }, now) };
assert.equal(pending.target_id, id);
assert.equal(guidanceChange(pending, { type: "answer", answer: "done" }, now), null);
assert.deepEqual(guidanceChange(pending, { type: "answer", answer: "smaller" }, now + hour), {
  outcome: "smaller",
  due_at: null
});
assert.deepEqual(guidanceChange(pending, { type: "forget" }, now), { remove: true });
const s = buildFixtureSnapshot(now);
const ids = Array.from({ length: 6 }, (_, i) => id.slice(0, -1) + i);
s.tables.user_profiles = ids.map((user_id) => ({ user_id, created_at: iso(start) }));
s.tables.product_events = ids.flatMap((user_id) =>
  ["nova_path_shown", "nova_path_choice", "telegram_day2_sent"].map((event_name) => ({
    user_id,
    event_name,
    properties: { choice: "wallet" },
    occurred_at: iso(start + 25 * hour)
  }))
);
s.tables.product_events.push({
  user_id: ids[1],
  event_name: "nova_path_choice",
  properties: { choice: "wish" },
  occurred_at: iso(now)
});
const report = buildDailyReport(s, { salt: "test", now });
assert.equal(report.metrics.nova_wallet_interest, 5);
assert.ok(report.summary.includes("Хочу задания с Wallet — 5. Сейчас важнее желание — 1."));
assert.equal(report.metrics.funnel_returnedDay2, 0);
assert.ok(!report.summary.includes(ids[1]));
assert.equal(buildDailyReport(s, { salt: "test", now, minGroup: 7 }).metrics.nova_wallet_interest, undefined);
s.truncated.push("product_events");
assert.ok(participantsFromSnapshot(s, now).every((p) => p.returnedDay2 === null));
console.log("Nova path guidance, timing, group assignment and privacy checks passed.");
