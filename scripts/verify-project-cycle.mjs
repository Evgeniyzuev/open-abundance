import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PROJECT_PREFIX,
  summarizeSignals,
  mayDecide,
  runProjectCycle,
  planExperiment,
  evaluate
} from "../lib/projectCycle.ts";
import { QA_USER_IDS } from "../lib/qaAccounts.ts";
const baseline = summarizeSignals(
  [
    { user_id: "a", answer: "not_yet" },
    { user_id: "a", answer: "helped" },
    { user_id: null, answer: "helped" },
    { user_id: [...QA_USER_IDS][0], answer: "helped" },
    { user_id: "b", answer: "helped" }
  ],
  [
    { user_id: "a", project_clarity_rating: 3 },
    { user_id: "a", project_clarity_rating: 5 }
  ]
);
assert.deepEqual(baseline, { answers: 2, helped: 1, surveys: 1, unclear: 1 });
assert.equal(planExperiment(baseline).key, "clarity");
assert.equal(planExperiment({ ...baseline, unclear: 0 }).key, "wish");
assert.equal(planExperiment({ ...baseline, unclear: 0, helped: 2 }).key, "coverage");
assert.equal(planExperiment({ ...baseline, unclear: 0, answers: 5, helped: 5 }), null);
assert.match(evaluate("wish", baseline, baseline), /Мало/);
assert.ok(mayDecide("proposed", "approved") && mayDecide("approved", "done"));
assert.ok(!mayDecide("proposed", "done") && !mayDecide("done", "approved") && !mayDecide("rejected", "approved"));
const start = Date.parse("2026-12-16T08:00:00Z");
const week = 7 * 86400000;
let rows = [];
let measured;
const store = {
  recent: async () => rows,
  signals: async (from, until) => {
    measured = [from, until];
    return baseline;
  },
  propose: async ({ key, week, baseline }) => {
    if (rows.some((row) => row.week === week)) return false;
    rows.push({
      id: "first",
      status: "proposed",
      strategy_key: PROJECT_PREFIX + key,
      payload: { baseline, journal: [] },
      week
    });
    return true;
  },
  review: async (id, payload) => {
    rows = [{ ...rows[0], payload }];
    return true;
  }
};
assert.equal((await runProjectCycle(store, start)).proposed, true);
assert.equal((await runProjectCycle(store, start)).proposed, false);
assert.equal(rows.length, 1);
rows[0].status = "approved";
rows[0].decided_at = new Date(start).toISOString();
assert.deepEqual(await runProjectCycle(store, start + week), { evaluated: 0, proposed: false });
rows[0].status = "done";
assert.equal((await runProjectCycle(store, start + week - 1)).evaluated, 0);
assert.deepEqual(await runProjectCycle(store, start + week), { evaluated: 1, proposed: false });
assert.deepEqual(measured, [new Date(start).toISOString(), new Date(start + week).toISOString()]);
assert.match(rows[0].payload.review.finding, /Мало/);
assert.deepEqual(await runProjectCycle(store, start + week * 2), { evaluated: 0, proposed: true });
assert.equal(rows[1].strategy_key, PROJECT_PREFIX + "wish");
assert.equal((await runProjectCycle(store, start + week * 2)).proposed, false);
rows[1].status = "rejected";
rows[1].decided_at = new Date(start + week * 2).toISOString();
assert.equal((await runProjectCycle(store, start + week * 3)).proposed, true);
assert.equal(rows[2].strategy_key, PROJECT_PREFIX + "coverage");
rows[2].status = "rejected";
rows[2].decided_at = new Date(start + week * 3).toISOString();
assert.equal((await runProjectCycle(store, start + week * 3 + 86400000)).proposed, false);
assert.equal((await runProjectCycle(store, start + week * 4)).proposed, true);
assert.equal(rows[3].strategy_key, PROJECT_PREFIX + "clarity");
assert.equal(planExperiment(baseline, new Set(["clarity","wish","coverage"])), null);
const read = (file) => readFileSync(file, "utf8");
assert.ok(
  JSON.parse(read("vercel.json")).crons.some(
    (x) => x.path === "/api/internal/coordinator/cycle" && x.schedule === "0 6 * * *"
  )
);
assert.match(read("app/api/internal/coordinator/cycle/route.ts"), /!secret.*authorization/);
assert.doesNotMatch(read("lib/projectStore.ts"), /private_comment|public_review|chat_messages|wallet|sendTelegram/);
for (const name of ["OnboardingApp", "SocialApp", "AppTestingSurvey"])
  assert.match(read("components/" + name + ".tsx"), /href="\/why"/);
console.log("Project cycle verified");
