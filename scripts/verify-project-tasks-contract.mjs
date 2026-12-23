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
