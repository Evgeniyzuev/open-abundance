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
console.log("coordinator-asks ok");
