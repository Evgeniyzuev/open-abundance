import assert from "node:assert/strict";
const t = await import("../lib/projectTasks.ts");

// Periods: one run per person per day, per ISO week, or once.
const wed = new Date("2026-12-02T10:00:00Z");
assert.equal(t.periodFor("daily", wed), "2026-12-02");
assert.equal(t.periodFor("weekly", wed), "2026-W49");
assert.equal(t.periodFor("once", wed), "once");
assert.equal(t.isoWeek(new Date("2027-01-01T00:00:00Z")), "2026-W53");
assert.equal(t.isoWeek(new Date("2026-12-28T00:00:00Z")), "2026-W53");

// Operator tasks only for operators; nothing after its deadline.
assert.equal(t.isVisible({ audience: "operator", due_on: null }, { operator: false }, wed), false);
assert.equal(t.isVisible({ audience: "operator", due_on: null }, { operator: true }, wed), true);
assert.equal(t.isVisible({ audience: "open", due_on: "2026-12-01" }, { operator: true }, wed), false);
assert.equal(t.isVisible({ audience: "open", due_on: "2026-12-02" }, { operator: false }, wed), true);

// Locks: Core level first, then the «Могу» tag.
assert.deepEqual(t.lockFor({ min_level: 2, skill_tag: null }, { level: 1, offers: [] }), { level: 2 });
assert.deepEqual(t.lockFor({ min_level: 0, skill_tag: "design" }, { level: 3, offers: [] }), { skill: "design" });
assert.equal(t.lockFor({ min_level: 0, skill_tag: "design" }, { level: 0, offers: ["design"] }), null);

assert.equal(t.cleanNote("  ссылка  "), "ссылка");
assert.equal(t.cleanNote("x".repeat(1001)), null);
const sorted = t.sortTasks([
  { id: "a", audience: "open", due_on: null, sort_order: 1 },
  { id: "b", audience: "operator", due_on: null, sort_order: 50 },
  { id: "c", audience: "open", due_on: "2026-12-05", sort_order: 9 }
]);
assert.deepEqual(sorted.map((task) => task.id), ["b", "c", "a"]);
console.log("project tasks contract ok");

// «Перейти к задаче»: own body.link wins, starting tasks have defaults, unknown forms are dropped.
assert.equal(t.taskLink({ id: "d2a0c0de-0000-4000-8000-000000000001", body: { ru: "x" } }), "operator");
assert.equal(t.taskLink({ id: "x", body: { link: "screen:people.create" } }), "screen:people.create");
assert.equal(t.taskLink({ id: "x", body: { link: "/reserve" } }), "/reserve");
assert.equal(t.taskLink({ id: "x", body: { link: "https://multisig.ton.org" } }), "https://multisig.ton.org");
assert.equal(t.taskLink({ id: "x", body: { link: "javascript:alert(1)" } }), null);
assert.equal(t.taskLink({ id: "x", body: { link: "//evil.example" } }), null);
assert.equal(t.taskLink({ id: "x", body: {} }), null);

// People tasks (docs/PEOPLE_TASKS.md): post links by host, first link in a note, the weekly budget.
assert.equal(t.postPlatformOf("https://vt.tiktok.com/ZS123/"), "tiktok");
assert.equal(t.postPlatformOf("смотри x.com/name/status/123 тут"), "x");
assert.equal(t.postPlatformOf("https://t.me/mychannel/45"), "telegram");
assert.equal(t.postPlatformOf("https://youtu.be/dQw4w9WgXcQ"), "youtube");
assert.equal(t.postPlatformOf("https://m.youtube.com/shorts/abc123"), "youtube");
assert.equal(t.postPlatformOf("https://instagram.com/p/1"), null);
assert.equal(t.postPlatformOf("без ссылки"), null);
assert.equal(t.firstLinkOf("мой пост: https://x.com/a/status/1 спасибо"), "https://x.com/a/status/1");
assert.equal(t.autoCheckOf("social_post"), "social_post");
assert.equal(t.autoCheckOf("anything"), null);
assert.equal(t.budgetLeft(20, 19.5), 0.5);
assert.equal(t.budgetLeft(20, 25), 0);
assert.equal(t.fitsBudget(0.5, 0.5), true);
assert.equal(t.fitsBudget(1, 0.5), false);
assert.equal(t.fitsBudget(0, 0), true);
assert.match(t.autoCheckFailureText("no_code", "ru"), /кода OA/);

// Section 18 of the daily report.
const a = await import("../lib/peopleTasksAnalytics.ts");
const now = Date.parse("2027-01-08T12:00:00Z");
const day = (n) => new Date(now - n * 86400000).toISOString();
const report = a.buildPeopleTasksReport({
  oa_tasks: [
    { id: "p1", task_group: "people", title: { ru: "Пост" }, auto_check: "social_post", core_reward: 0.5, wallet_reward: 0, sort_order: 1 },
    { id: "p3", task_group: "people", title: { ru: "Знакомство" }, auto_check: null, core_reward: 1, wallet_reward: 0, sort_order: 3 },
    { id: "other", task_group: null, title: { ru: "Отзыв" }, core_reward: 0.5 }
  ],
  oa_task_budgets: [{ task_group: "people", weekly_limit: 2 }],
  oa_task_runs: [
    { task_id: "p1", user_id: "u1", status: "approved", core_reward: 0.5, wallet_reward: 0, created_at: day(2), reviewed_at: day(2) },
    { task_id: "p1", user_id: "u2", status: "submitted", core_reward: 0, wallet_reward: 0, created_at: day(1) },
    { task_id: "p3", user_id: "u1", status: "approved", core_reward: 1, wallet_reward: 0, created_at: day(3), reviewed_at: day(3) },
    { task_id: "p3", user_id: "u3", status: "submitted", core_reward: 0, wallet_reward: 0, created_at: day(1) },
    { task_id: "p1", user_id: "u1", status: "approved", core_reward: 0.5, wallet_reward: 0, created_at: day(20), reviewed_at: day(20) }
  ],
  product_events: [
    { event_name: "project_task_opened", user_id: "u4", occurred_at: day(1), properties: { task_id: "p1" } },
    { event_name: "project_task_check_failed", user_id: "u4", occurred_at: day(1), properties: { task_id: "p1", reason: "no_code" } }
  ],
  referral_edges: [
    { referrer_user_id: "u1", referral_user_id: "n1", claimed_at: day(4) },
    { referrer_user_id: "u1", referral_user_id: "n2", claimed_at: day(1) },
    { referrer_user_id: "u9", referral_user_id: "n3", claimed_at: day(1) }
  ],
  referral_rewards: [{ referrer_user_id: "u1", referral_user_id: "n1", kind: "active", amount: 0.5, created_at: day(3) }]
}, { now, returnedDay2: new Map([["n1", true], ["n2", null], ["n3", true]]) });
assert.equal(report.available, true);
assert.deepEqual(report.rows.map((row) => [row.title, row.took, row.sent, row.done, row.waiting, row.failedChecks, row.topFailure]), [
  ["Пост", 3, 2, 1, 1, 1, "no_code"],
  ["Знакомство", 2, 2, 1, 1, 0, null]
]);
assert.deepEqual(report.budget, { weeklyLimit: 2, paid7d: 1.5, left: 0.5 });
assert.deepEqual(report.newcomers, { brought: 2, eligible: 1, returned: 1, cost: 2, costPerReturned: 2 });
assert.equal(report.waitingForCoordinator, 1);
assert.equal(a.buildPeopleTasksReport({ oa_tasks: [] }, { now, returnedDay2: new Map() }).available, false);
console.log("people tasks ok");
