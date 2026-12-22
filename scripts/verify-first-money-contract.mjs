import assert from "node:assert/strict";
const f = await import("../lib/firstMoney.ts");

const DAY = 86_400_000;
const now = Date.parse("2026-12-22T10:00:00Z");
const none = { skill: false, offer: false, sample: false, work: false, paid: false };

// A newcomer who has not chosen sees the intro; an older account only the small entry button.
let local = f.emptyLocal();
assert.equal(f.firstMoneyView({ local, facts: none, registeredAt: now - 2 * DAY, now }).mode, "intro");
assert.equal(f.firstMoneyView({ local, facts: none, registeredAt: now - 60 * DAY, now }).mode, "entry");

// Skip and another goal never lock anything: the entry stays, and taking the route back keeps progress.
for (const choice of ["skip", "other"]) {
  assert.equal(f.firstMoneyView({ local: f.choose(local, choice, now), facts: none, registeredAt: now, now }).mode, "entry");
}
local = f.choose(local, "route", now);
assert.equal(local.startedAt, now);
let view = f.firstMoneyView({ local, facts: none, registeredAt: now, now });
assert.equal(view.mode, "route");
assert.equal(view.current.id, "skill");
assert.equal(view.day, 1);
const again = f.choose(f.choose(local, "skip", now + DAY), "route", now + 3 * DAY);
assert.equal(again.startedAt, now, "a return keeps the start day");

// Server facts move the route; steps may be done in any order.
view = f.firstMoneyView({ local, facts: { ...none, offer: true }, registeredAt: now, now: now + 3 * DAY });
assert.equal(view.current.id, "skill");
assert.equal(view.done, 1);
assert.equal(view.day, 4);

// Self marks only where the result lives outside OA.
assert.equal(f.mark(local, "offer"), local, "a Market card can't be self-marked");
assert.equal(f.mark(local, "work"), local, "work for a person can't be self-marked");
local = f.mark(f.mark(local, "skill"), "sample");
assert.deepEqual(local.marked, ["skill", "sample"]);
assert.equal(f.mark(local, "skill"), local);

// Pitches count up to the target and then the step is done.
let p = local;
for (let i = 0; i < 7; i += 1) p = f.addPitch(p);
assert.equal(p.pitches, f.PITCH_TARGET);
assert.equal(f.stepDone("pitch", none, p), true);

// A paid Market order closes the selling steps; then the finale, then the entry after closing.
view = f.firstMoneyView({ local, facts: { ...none, offer: true, paid: true }, registeredAt: now, now: now + 20 * DAY });
assert.equal(view.mode, "finale");
assert.equal(view.day, f.ROUTE_DAYS);
assert.equal(f.firstMoneyView({ local: { ...local, closed: true }, facts: { ...none, offer: true, paid: true }, registeredAt: now, now }).mode, "entry");
// Outside payment marked by the person counts too.
const outside = f.addPitch(f.addPitch(f.addPitch(f.addPitch(f.addPitch(f.mark(local, "paid"))))));
view = f.firstMoneyView({ local: outside, facts: { ...none, offer: true, work: true }, registeredAt: now, now });
assert.equal(view.mode, "finale");

// Storage: broken or foreign data reads as empty, unknown steps are dropped, counts are clamped.
assert.deepEqual(f.readLocal("{bad"), f.emptyLocal());
assert.deepEqual(f.readLocal(null), f.emptyLocal());
const read = f.readLocal(JSON.stringify({ choice: "x", marked: ["skill", "hack"], pitches: 99, startedAt: "no" }));
assert.equal(read.choice, null);
assert.deepEqual(read.marked, ["skill"]);
assert.equal(read.pitches, f.PITCH_TARGET);
assert.equal(read.startedAt, null);

// Every step points to an existing screen or Nova; both languages have every text; no money promises.
const screens = new Set(["people.create", "wallet.market", "people.blog", "people.teams"]);
for (const step of f.FIRST_MONEY_STEPS) {
  for (const action of [step.action, step.extra?.action].filter(Boolean)) {
    if (action.type === "screen") assert.ok(screens.has(action.screen), action.screen);
    else assert.ok(action.prompt.ru && action.prompt.en);
  }
  for (const text of [step.title, step.body, step.button]) assert.ok(text.ru && text.en);
  assert.ok(step.days[0] >= 1 && step.days[1] <= f.ROUTE_DAYS && step.days[0] <= step.days[1]);
}
for (const key of Object.keys(f.FIRST_MONEY_UI.ru)) assert.ok(f.FIRST_MONEY_UI.en[key], key);
const all = JSON.stringify([f.FIRST_MONEY_STEPS, f.FIRST_MONEY_UI]).toLowerCase();
for (const word of ["гарант", "guarantee", "пассивн", "passive", "% в", "доходность"]) assert.ok(!all.includes(word), word);
assert.equal(f.firstMoneyUi("day", "ru", { day: 3 }), "День 3 из 14");

console.log("first-money contract ok");
