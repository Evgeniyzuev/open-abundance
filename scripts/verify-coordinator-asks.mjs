import assert from "node:assert/strict";
const a = await import("../lib/coordinatorAsks.ts");

assert.ok(a.isOutcome("done") && a.isOutcome("not_now"));
assert.ok(!a.isOutcome("maybe") && !a.isOutcome(undefined));
assert.equal(a.cleanAskText("  да  "), "да");
assert.equal(a.cleanAskText(undefined), "");
assert.equal(a.cleanAskText("x".repeat(1001)), null);

const ok = a.normalizeNewAsk({ title: "Написать 3 сообществам", why: "Нужен приток людей", question: "Кто ответил?", loopRef: "GL-003", dueOn: "2026-12-23" });
assert.ok("ask" in ok);
assert.equal(ok.ask.loopRef, "GL-003");
assert.ok("error" in a.normalizeNewAsk({ title: "Ок", why: "x" }));
assert.ok("error" in a.normalizeNewAsk({ title: "Написать", why: "" }), "why is required");
assert.ok("error" in a.normalizeNewAsk({ title: "Написать", why: "x", loopRef: "3" }));
assert.ok("error" in a.normalizeNewAsk({ title: "Написать", why: "x", dueOn: "23.12" }));

const now = new Date("2026-12-23T08:00:00Z");
const row = (id, extra) => ({ id, is_active: true, answered_at: null, due_on: null, created_at: "2026-12-22T06:00:00Z", ...extra });
assert.equal(a.pickOpenAsk([row("old"), row("new", { created_at: "2026-12-23T06:00:00Z" })], now).id, "new");
assert.equal(a.pickOpenAsk([row("late", { due_on: "2026-12-22" })], now), null);
assert.equal(a.pickOpenAsk([row("answered", { answered_at: "2026-12-22T09:00:00Z" })], now), null);
assert.equal(a.pickOpenAsk([row("off", { is_active: false })], now), null);
assert.equal(a.askPushText("x".repeat(200)).body.length, 118);
// Step plans («Дело по шагам», 2027-01-01)
const plan = a.normalizeNewAsk({ title: "Первые ответы людям", why: "Люди, которые уже ищут", steps: [
  { title: "Открой пост", link: "https://www.indiehackers.com/post/x", copy: "Hello" },
  { title: "Вернись и нажми дальше" }
] });
assert.ok("ask" in plan && plan.ask.steps.length === 2);
assert.equal(plan.ask.steps[1].link, null);
assert.equal(plan.ask.steps[1].copy, "");
assert.equal(a.normalizeNewAsk({ title: "Обычное", why: "x" }).ask.steps, null);
assert.ok("error" in a.normalizeNewAsk({ title: "План", why: "x", steps: [] }));
assert.ok("error" in a.normalizeNewAsk({ title: "План", why: "x", steps: [{ title: "Ок" }] }));
assert.ok("error" in a.normalizeNewAsk({ title: "План", why: "x", steps: [{ title: "Открой", link: "javascript:alert(1)" }] }));
assert.ok("error" in a.normalizeNewAsk({ title: "План", why: "x", steps: [{ title: "Открой", link: "http://example.com" }] }));
assert.ok("error" in a.normalizeNewAsk({ title: "План", why: "x", steps: Array.from({ length: 31 }, () => ({ title: "Шаг шаг" })) }));
assert.equal(a.clampStepIndex(-2, 5), 0);
assert.equal(a.clampStepIndex(9, 5), 5);
assert.equal(a.clampStepIndex("2", 5), 2);
assert.ok(a.isStepPlan({ steps: [{}] }) && !a.isStepPlan({ steps: null }) && !a.isStepPlan({}));
const view = a.toView({ ...row("p"), title: "t", body: "", why: "w", question: "", steps: plan.ask.steps, step_index: 7 });
assert.equal(view.stepIndex, 2);
assert.equal(a.toView({ ...row("q"), title: "t", body: "", why: "w", question: "" }).steps, null);
console.log("coordinator-asks ok");
