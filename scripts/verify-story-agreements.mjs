import assert from "node:assert/strict";
import { nextAgreement } from "../lib/storyAgreements.ts";
import { nextMorning, whyStories } from "../lib/whyStories.ts";
const now = new Date(2026, 9, 24, 10).getTime();
const due = nextMorning(new Date(now));
const key = whyStories.garden.key;
for (const date of [null, 0, "tomorrow", now, now + 27 * 3600000]) {
  assert.equal(nextAgreement(null, "schedule", key, date, now), null);
}
assert.equal(nextAgreement(null, "schedule", "unlisted", due, now), null);
assert.equal(nextAgreement(null, "done", key, due, now), null);
const step = { story_key: key, ...nextAgreement(null, "schedule", key, due, now) };
assert.equal(step.status, "pending");
assert.equal(step.smaller, false);
assert.equal(nextAgreement(step, "done", key, null, due - 1), null);
assert.equal(nextAgreement(step, "schedule", key, due, now), null);
assert.equal(nextAgreement(step, "done", whyStories.friday.key, null, due), null);
assert.deepEqual(nextAgreement(step, "forget", key, null, now), { remove: true });
const smaller = { ...step, ...nextAgreement(step, "not_yet", key, null, due) };
assert.equal(smaller.status, "not_yet");
assert.equal(nextAgreement(smaller, "done", key, null, due), null);
const tomorrow = nextMorning(new Date(due));
const retry = { ...smaller, ...nextAgreement(smaller, "schedule", key, tomorrow, due) };
assert.equal(retry.smaller, true);
assert.deepEqual(nextAgreement(retry, "done", key, null, tomorrow), { status: "done" });
assert.deepEqual(nextAgreement(smaller, "forget", key, null, tomorrow), { remove: true });
console.log("Story agreements verified");
