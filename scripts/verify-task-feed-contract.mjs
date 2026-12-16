import assert from "node:assert/strict";
const f = await import("../lib/taskFeed.ts");

const watch = (n) => ({ id: `post:${n}`, mode: "watch", kind: "post", ref: String(n), title: `w${n}` });
const tryCard = (n, kind = "chain") => ({ id: `${kind}:${n}`, mode: "try", kind, ref: String(n), title: `t${n}`, chain: String(n) });
const think = { id: "think:d", mode: "think", kind: "think", ref: "d", title: "q" };
const cards = [...Array.from({ length: 10 }, (_, i) => watch(i)), tryCard("a"), tryCard("b"), tryCard("c", "practice")];

// Two watch cards first, then a try, then three watch per try, question last.
let feed = f.buildFeed(cards, f.defaultPrefs(), f.emptyState(), think, null, 12);
assert.deepEqual(feed.map((c) => c.mode), ["watch", "watch", "try", "watch", "watch", "watch", "try", "watch", "watch", "watch", "try", "think"]);
assert.equal(feed.length, 12);

// The slider: one watch per try.
feed = f.buildFeed(cards, { ...f.defaultPrefs(), watchPerTry: 1 }, f.emptyState(), think, null, 8);
assert.deepEqual(feed.map((c) => c.mode), ["watch", "watch", "try", "watch", "try", "watch", "try", "think"]);

// Yesterday's question comes first; «Не моё» kinds are left out; «Ещё такого» first within its mode; unseen before seen.
const recall = { id: "recall:y", mode: "recall", kind: "recall", ref: "y", title: "old" };
let prefs = f.tuneKind(f.defaultPrefs(), "practice", "more");
prefs = f.tuneKind(prefs, "chain", "notMine");
feed = f.buildFeed(cards, prefs, f.markSeen(f.emptyState(), ["post:0"]), think, recall, 20);
assert.equal(feed[0].mode, "recall");
assert.ok(!feed.some((c) => c.kind === "chain"));
assert.equal(feed.find((c) => c.mode === "try").kind, "practice");
assert.equal(feed.filter((c) => c.mode === "watch").at(-1).id, "post:0");
assert.equal(feed.at(-1).mode, "think");
// tuneKind: one cancels the other.
assert.deepEqual(f.tuneKind(prefs, "practice", "notMine").more, []);
// All kinds muted: the feed is not empty.
assert.ok(f.buildFeed([watch(1)], { ...f.defaultPrefs(), notMine: ["post"] }, f.emptyState(), null, null).length === 1);

// Promises: the gate asks for the oldest one due by today and not done.
let state = f.addPromise(f.emptyState(), { id: "p1", title: "step", taskId: "t1", day: "2026-12-15" });
state = f.addPromise(state, { id: "p2", title: "later", taskId: "t2", day: "2026-12-16" });
assert.equal(f.pendingPromise(state, "2026-12-15", []).taskId, "t1");
assert.equal(f.pendingPromise(state, "2026-12-15", ["t1"]), null);
assert.equal(f.pendingPromise(f.keepPromise(state, "t1"), "2026-12-16", []).taskId, "t2");

// Promise day: «Сейчас» and «Сегодня вечером» are today, «Завтра утром» tomorrow (month edge too).
assert.equal(f.promiseDay(0, "2026-12-31"), "2026-12-31");
assert.equal(f.promiseDay(2, "2026-12-31"), "2027-01-01");

// Recall: only an unanswered question from an earlier day.
assert.equal(f.recallFor({ ...f.emptyState(), think: { day: "2026-12-14", question: "q", answered: false } }, "2026-12-15"), "q");
assert.equal(f.recallFor({ ...f.emptyState(), think: { day: "2026-12-15", question: "q", answered: false } }, "2026-12-15"), null);
assert.equal(f.recallFor({ ...f.emptyState(), think: { day: "2026-12-14", question: "q", answered: true } }, "2026-12-15"), null);

// Storage is forgiving.
assert.deepEqual(f.readPrefs("{bad"), f.defaultPrefs());
assert.equal(f.readPrefs(JSON.stringify({ watchPerTry: 99 })).watchPerTry, 6);
assert.deepEqual(f.readState(null), f.emptyState());

// Chains: every step has a start; the wish chain ends with «Когда?» (three options).
for (const chain of f.CHAINS) {
  assert.ok(chain.steps.length >= 1 && chain.steps.length <= 3, chain.key);
  for (const card of f.stepCards(chain.key, chain.steps, "ru")) assert.ok(card.start && card.kind === "step");
}
const wish = f.stepCards("wish:x", f.wishChain("Море", "10 минут: найти билеты"), "ru");
assert.equal(wish[0].start.prefill, "10 минут: найти билеты");
assert.equal(wish.at(-1).start.type, "choice");
assert.equal(wish.at(-1).start.options.length, 3);

// Hooks come only from what the person marked.
const ctx = { sphereLikes: { money: 2, business: 1 }, obstacle: null, level: 1 };
assert.match(f.hookFor({ kind: "chain", ref: "ai-service" }, ctx, "ru"), /у тебя: 3\./);
assert.equal(f.hookFor({ kind: "chain", ref: "ai-service" }, { sphereLikes: {}, obstacle: null, level: 0 }, "ru"), undefined);

// Tonight's question: stable for the day, from liked spheres when possible.
assert.equal(f.thinkFor(["money"], "2026-12-15", "ru"), f.thinkFor(["money"], "2026-12-15", "ru"));
assert.ok(f.THINK_QUESTIONS.some((q) => q.text.ru === f.thinkFor(["health"], "2026-12-15", "ru") && (q.sphere === "health" || q.sphere === "any")));

// Texts: both languages have every key.
assert.equal(f.feedUi("gateLead", "ru", { title: "X" }), "Твоё обещание себе: «X». Закончи его, и продолжишь.");
assert.ok(f.feedUi("open", "de"));
console.log("task feed contract: ok");

// Variety: many posts and few wishes, «Ещё такого» on posts — wishes still get in, never three posts in a row.
{
  const posts = Array.from({ length: 14 }, (_, i) => watch(i));
  const wishes = Array.from({ length: 4 }, (_, i) => ({ id: `wish:${i}`, mode: "watch", kind: "wish", ref: String(i), title: `wish${i}` }));
  const mixed = f.buildFeed([...posts, ...wishes, tryCard("a")], f.tuneKind(f.defaultPrefs(), "post", "more"), f.emptyState(), null, null, 20);
  assert.ok(mixed.filter((c) => c.kind === "wish").length >= 3);
  const kinds = mixed.filter((c) => c.mode === "watch").map((c) => c.kind);
  for (let i = 2; i < kinds.length; i++) if (kinds.slice(i - 2, i + 1).every((k) => k === "post")) assert.ok(!kinds.slice(i + 1).includes("wish"), "three posts in a row while wishes wait");
}

// Stage 2: feedback checks, the operators' summary, AI drafts.
const fb = await import("../lib/taskFeedFeedback.ts");
assert.equal(fb.cleanFeedback({ kind: "post", ref: "x", action: "jump" }), null);
assert.equal(fb.cleanFeedback({ kind: "Post!", ref: "x", action: "want" }), null);
assert.deepEqual(fb.cleanFeedback({ kind: "chain", ref: "ai-service", action: "rated", rating: 4, comment: "  ок  ", reason: "hard" }), { kind: "chain", ref: "ai-service", action: "rated", rating: 4, reason: null, comment: "ок" });
// Words only with a rating: never the answer to yesterday's question.
assert.equal(fb.cleanFeedback({ kind: "recall", ref: "", action: "recall", comment: "secret" }).comment, "");
assert.equal(fb.cleanFeedback({ kind: "post", ref: "p", action: "not_mine", reason: "time" }).reason, "time");
assert.equal(fb.cleanFeedback({ kind: "post", ref: "p", action: "not_mine", reason: "evil" }).reason, null);
assert.equal(fb.cleanFeedback({ kind: "chain", ref: "c", action: "rated", rating: 9 }).rating, null);

const row = (user, kind, ref, action, extra = {}) => ({ user_id: user, card_kind: kind, card_ref: ref, action, rating: null, reason: null, comment: "", created_at: "2026-12-16T10:00:00Z", ...extra });
const sum = fb.summarize([
  row("u1", "chain", "ai-service", "want"), row("u2", "chain", "ai-service", "want"), row("u2", "chain", "ai-service", "rated", { rating: 4, comment: "Хочу больше таких" }),
  row("u1", "chain", "ai-service", "rated", { rating: 2 }),
  row("u3", "post", "Пост", "not_mine", { reason: "boring" }), row("u3", "wish", "Море", "promise"), row("u3", "wish", "Море", "kept"), row("u1", "recall", "", "recall")
]);
assert.equal(sum.people, 3);
assert.equal(sum.cards[0].ref, "ai-service");
assert.equal(sum.cards[0].want, 2);
assert.equal(sum.cards[0].ratingAvg, 3);
assert.equal(sum.cards[0].people, 2);
assert.deepEqual(sum.reasons, { boring: 1 });
assert.deepEqual(sum.promises, { made: 1, kept: 1, shelved: 0 });
assert.equal(sum.recall, 1);
assert.equal(sum.comments.length, 1);

assert.equal(fb.normalizeDraft({ title: { ru: "Т" } }), null);
const draft = fb.normalizeDraft({ title: { ru: "Помоги соседу", en: "Help a neighbour" }, body: { ru: "Сделай." }, schedule: "monthly", minLevel: 99, coreReward: 50 });
assert.equal(draft.schedule, "once");
assert.equal(draft.minLevel, 10);
assert.equal(draft.coreReward, fb.DRAFT_REWARD_MAX);
assert.equal(draft.body.en, "Сделай.");
console.log("task feed stage 2 contract: ok");
