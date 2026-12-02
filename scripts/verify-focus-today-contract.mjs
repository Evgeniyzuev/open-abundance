import assert from "node:assert/strict";
const f = await import("../lib/focusToday.ts");

const item = (kind, ref, action = "done") => ({ id: `${kind}:${ref}`, kind, ref, title: ref, action });
const items = [item("chest", "today", "open"), item("path", "q1", "open"), item("own", "t1"), item("ops", "light"), item("open", "o1", "note")];

// Order: operator routine, own tasks, path, open task, chest last.
let day = f.emptyDay("2026-12-02");
let built = f.buildQueue(items, day);
assert.deepEqual(built.queue.map((x) => x.kind), ["ops", "own", "path", "open", "chest"]);
assert.equal(built.total, 5);
assert.equal(built.done, 0);

// «Позже» moves an item behind the others; done leaves the queue and counts in the progress.
day = f.markLater(day, "ops:light");
assert.deepEqual(f.buildQueue(items, day).queue.map((x) => x.kind), ["own", "path", "open", "chest", "ops"]);
day = f.markDone(day, "own:t1");
built = f.buildQueue(items, day);
assert.equal(built.queue[0].kind, "path");
assert.equal(built.done, 1);
assert.equal(built.total, 5);
// Done and no longer offered (the board says approved): still counted once.
built = f.buildQueue(items.filter((x) => x.id !== "own:t1"), day);
assert.equal(built.total, 5);
assert.equal(f.markDone(day, "own:t1"), day);

// Duplicates collapse and the deck holds at most FOCUS_MAX.
const many = Array.from({ length: 9 }, (_, i) => item("own", `t${i}`));
assert.equal(f.buildQueue([...many, many[0]], f.emptyDay("2026-12-02")).queue.length, f.FOCUS_MAX);

// Each day starts clean; broken storage too.
assert.deepEqual(f.readDay(JSON.stringify({ day: "2026-12-01", done: ["x"], later: [] }), "2026-12-02"), f.emptyDay("2026-12-02"));
assert.deepEqual(f.readDay("{bad", "2026-12-02"), f.emptyDay("2026-12-02"));
assert.deepEqual(f.readDay(JSON.stringify({ day: "2026-12-02", done: ["x"], later: ["y"], pathStart: "p" }), "2026-12-02").done, ["x"]);

// Streak: days in a row ending today or yesterday, across a month boundary.
assert.equal(f.focusStreak(["2026-11-30", "2026-12-01", "2026-12-02"], "2026-12-02"), 3);
assert.equal(f.focusStreak(["2026-11-30", "2026-12-01"], "2026-12-02"), 2);
assert.equal(f.focusStreak(["2026-11-29", "2026-12-01"], "2026-12-03"), 0);
assert.deepEqual(f.addStreakDay(["2026-12-01"], "2026-12-01"), ["2026-12-01"]);
assert.equal(f.addStreakDay(Array.from({ length: 70 }, (_, i) => `2026-0${1 + Math.floor(i / 28)}-${String(1 + (i % 28)).padStart(2, "0")}`), "2026-12-02").length, 60);

assert.equal(f.focusUi("openCount", "ru", { n: 3 }), "Фокус · 3");
assert.equal(f.focusUi("of", "de", { n: 1, m: 2 }), "1 of 2");
console.log("focus-today contract ok");
