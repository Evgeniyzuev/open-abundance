// pnpm test:dream-feed — «Лента мечты» deck, sphere mapping and Nova prompt (lib/dreamFeed.ts).
import assert from "node:assert/strict";
import { dreamDeck, dreamRoutePrompt, dreamSphere, dreamFeedEnabled, dreamUi, dreamLevel, dreamLevelForCore, dreamPriceLabel, dreamRound2Deck, dreamRound2Due, parseDreamRound, DREAM_GOAL_ROUND2 } from "../lib/dreamFeed.ts";

const deck = dreamDeck("ru");
assert.ok(deck.length >= 20, "a full deck");
assert.equal(new Set(deck.map((card) => card.id)).size, deck.length, "unique keys");
for (const card of deck) {
  assert.ok(card.title && card.description, `${card.id} has texts`);
  assert.ok(card.imageUrl === null || card.imageUrl.startsWith("https://") || card.imageUrl.startsWith("/dreams/"), `${card.id} image`);
  assert.ok(card.gradient && card.emoji && card.sphere, `${card.id} fallback look`);
}
assert.equal(deck[0].id, "slim", "the strongest first");
assert.equal(dreamDeck("en")[0].title, "A light body without harsh diets");

assert.equal(dreamSphere("Finance"), "money");
assert.equal(dreamSphere("Education"), "learning");
assert.equal(dreamSphere(null), "experience");

const prompt = dreamRoutePrompt("Япония", ["Япония", "Марафон"], "ru");
assert.match(prompt, /«Япония»/);
assert.match(prompt, /«Марафон»/);
assert.match(prompt, /3 шагов/);

const store = new Map();
assert.equal(dreamFeedEnabled("", (k) => store.get(k) ?? null, (k, v) => store.set(k, v)), true);
assert.equal(dreamFeedEnabled("?dreams=0", (k) => store.get(k) ?? null, (k, v) => store.set(k, v)), false);
assert.equal(dreamFeedEnabled("", (k) => store.get(k) ?? null, (k, v) => store.set(k, v)), false, "the off switch is remembered");
assert.equal(dreamUi("progress", "ru", { n: 3 }), "3 из 5");

// Prices, levels and first steps.
for (const card of deck) {
  assert.ok(card.price >= 0 && card.step, `${card.id} price and step`);
  assert.equal(card.level > 0, card.price > 0, `${card.id} level only for paid`);
}
assert.equal(dreamLevel(0), 0);
assert.equal(dreamLevel(150), 11, "$150 needs ~$1.3k Core for a year installment from half the income");
assert.equal(dreamLevel(100000), 20);
assert.ok(dreamLevel(15000) > dreamLevel(1500));
assert.equal(dreamLevelForCore(1), 0);
assert.equal(dreamLevelForCore(2), 1);
assert.equal(dreamPriceLabel(1500, "ru"), "от $1 500");
assert.equal(dreamPriceLabel(1500, "en"), "from $1,500");
assert.match(dreamRoutePrompt("Авто", [], "ru", "money"), /Хочу, но не хватает денег/);

// Round 2: a later day, unseen cards from liked spheres first, once.
const round = parseDreamRound(JSON.stringify({ day: "2026-12-09", seen: ["slim", "trip", "income", "love", "energy"], liked: ["slim", "energy"], spheres: ["health"], obstacle: "time" }));
assert.equal(round.obstacle, "time");
const second = dreamRound2Deck(round, "ru");
assert.ok(second.length >= DREAM_GOAL_ROUND2);
assert.ok(!second.some((card) => round.seen.includes(card.id)), "nothing seen yesterday while unseen remain");
assert.equal(second[0].sphere, "health", "liked spheres first");
assert.equal(dreamRound2Due(round, "2026-12-09", false), false, "not the same day");
assert.equal(dreamRound2Due(round, "2026-12-10", false), true);
assert.equal(dreamRound2Due(round, "2026-12-10", true), false, "once");
assert.equal(parseDreamRound("oops"), null);
console.log("dream feed ok");

// «Карта желаний» rounds (lib/dreamRounds.ts).
const rounds = await import("../lib/dreamRounds.ts");
const { DREAM_ROUNDS, dreamRoundDeck, dreamRoundStatus, dreamRoundFromLogic, normalizeDreamAi, emptyDreamState, wishMapPoint, SMALL_CARDS, PEOPLE_CARDS } = rounds;
assert.deepEqual(DREAM_ROUNDS.map((item) => item.round), [2, 3, 4, 5]);
assert.equal(dreamRoundFromLogic("dream_round_3"), 3);
assert.equal(dreamRoundFromLogic("dream_round_9"), null);
assert.ok(SMALL_CARDS.length >= 8 && PEOPLE_CARDS.length >= 8);
const state = { ...emptyDreamState(), seen: ["slim", "trip"], wishes: [{ id: "w1", title: "Доход выше на треть", category: "Finance", price: 300, level: 12, imageUrl: null }] };
const r2 = dreamRoundDeck(2, state, "ru");
assert.ok(!r2.some((card) => ["slim", "trip", "income"].includes(card.id)), "seen and owned never repeat");
assert.equal(r2[0].sphere, "money", "liked spheres first");
const ai = normalizeDreamAi({ say: "Вижу, тебе важны деньги", cards: [{ title: "Подушка на 3 месяца", sphere: "money", price: 1500, step: "Открыть счёт", emoji: "🛟" }, { title: "Курс по продажам", sphere: "career", price: 200 }, { title: "<b>bad", sphere: "nope", price: 1 }] });
assert.equal(ai.cards.length, 2, "invalid sphere dropped");
assert.equal(normalizeDreamAi({ cards: [] }), null);
const r3 = dreamRoundDeck(3, state, "ru", ai.cards);
assert.equal(r3[0].title, "Подушка на 3 месяца", "AI cards first");
assert.ok(r3.every((card) => card.sphere === "money" || card.id.startsWith("ai")), "refine stays in liked spheres");
assert.ok(dreamRoundDeck(4, state, "ru").every((card) => SMALL_CARDS.some((item) => item.key === card.id)));
const now = new Date(2026, 11, 10, 12);
assert.equal(dreamRoundStatus(state, 2, now), "locked");
assert.equal(dreamRoundStatus({ ...state, doneAt: { 1: new Date(2026, 11, 10, 9).toISOString() } }, 2, now), "tomorrow");
assert.equal(dreamRoundStatus({ ...state, doneAt: { 1: new Date(2026, 11, 9, 9).toISOString() } }, 2, now), "open");
assert.equal(dreamRoundStatus({ ...state, doneAt: { 1: "x", 2: new Date().toISOString() } }, 2, now), "claim");
assert.equal(dreamRoundStatus({ ...state, completed: { 2: true } }, 2, now), "done");
const p = wishMapPoint("health", 20, 0, 320);
assert.ok(p.x >= 0 && p.x <= 320 && p.y >= 0 && p.y <= 320);
console.log("dream rounds ok");

// Star unlocks and today's step.
const { unlockedWishIds, newUnlocks, dreamStepFor, parseTodayStep, dreamUnlockPrompt } = rounds;
const wishes = [{ id: "a", level: 0 }, { id: "b", level: 3 }, { id: "c", level: 11 }];
assert.deepEqual(unlockedWishIds({ wishes, level: 5 }), ["b"], "free wishes are not 'unlocks'");
const first = newUnlocks(["b"], null);
assert.deepEqual(first.fresh, [], "first look only remembers");
assert.deepEqual(newUnlocks(["b", "c"], first.store).fresh, ["c"]);
assert.deepEqual(newUnlocks(["b"], "garbage").fresh, []);
assert.equal(dreamStepFor("Лёгкое тело без жёстких диет", "ru"), "Записать, что ешь сегодня, без оценок");
assert.equal(dreamStepFor("Свой вариант", "ru", { "свой вариант": "Шаг" }), "Шаг");
assert.match(dreamStepFor("Что-то своё", "ru"), /10 минут/);
assert.equal(parseTodayStep(JSON.stringify({ wishId: "a", title: "T", step: "S", day: "2026-12-10" })).done, false);
assert.equal(parseTodayStep("x"), null);
assert.match(dreamUnlockPrompt("Авто", 15000, 18, "ru"), /рассрочку/);
console.log("dream map steps ok");

// Wishes opens the actual quest, including a recorded round awaiting its reward.
const { currentDreamRound } = rounds;
const start = { ...emptyDreamState(), challengeIds: { 1: "first", 2: "secondRound", 3: "third" } };
assert.deepEqual(currentDreamRound(start, now), { round: 1, status: "open", challengeId: "first" });
const yesterday = new Date(2026, 11, 9, 21).toISOString();
const secondRound = { ...start, doneAt: { 1: yesterday }, completed: { 1: true } };
assert.equal(currentDreamRound({ ...secondRound, completed: {} }, now).status, "claim");
assert.deepEqual(currentDreamRound(secondRound, now), { round: 2, status: "open", challengeId: "secondRound" });
const pending = { ...secondRound, doneAt: { 1: yesterday, 2: now.toISOString() } };
assert.deepEqual(currentDreamRound(pending, now), { round: 2, status: "claim", challengeId: "secondRound" });
const tomorrow = { ...pending, completed: { 1: true, 2: true } };
assert.equal(currentDreamRound(tomorrow, now).status, "tomorrow");
assert.deepEqual(currentDreamRound(tomorrow, new Date(2026, 11, 11)), { round: 3, status: "open", challengeId: "third" });
assert.equal(currentDreamRound({ ...start, completed: { 1: true, 2: true, 3: true, 4: true, 5: true } }, now).status, "done");
const exhausted = { ...start, seen: deck.map(card => card.id) };
const allNew = [2, 3, 4, 5].flatMap(n => dreamRoundDeck(n, exhausted, "ru").filter(card => card.imageUrl));
assert.equal(allNew.length, 14);
assert.equal(new Set(allNew.map(card => card.id)).size, allNew.length);
for (const card of allNew) {
  assert.ok(!exhausted.seen.includes(card.id));
  assert.equal(dreamStepFor(card.title, "ru"), card.step);
}
assert.ok(dreamRoundDeck(3, { ...exhausted, wishes: state.wishes }, "ru").some(card => card.id === "fund"));
console.log("current round and fresh ideas ok");

const { dreamEntryMode, freeDreamDeck } = rounds;
assert.equal(dreamEntryMode(currentDreamRound(start, now)), "quest");
assert.equal(dreamEntryMode(currentDreamRound(pending, now)), "claim");
assert.equal(dreamEntryMode(currentDreamRound(tomorrow, now)), "free");
assert.equal(dreamEntryMode(currentDreamRound(emptyDreamState(), now)), "free");
assert.equal(dreamEntryMode(currentDreamRound({ ...start, completed: { 1: true, 2: true, 3: true, 4: true, 5: true } }, now)), "free");
const generated = Array.from({ length: 14 }, (_, i) => ({ title: "Idea " + i, sphere: "money", price: 0 }));
const personal = normalizeDreamAi({ cards: generated }, 10);
assert.equal(personal.cards.length, 10);
assert.equal(normalizeDreamAi({ cards: generated }).cards.length, 8);
const free = freeDreamDeck(state, "ru", [...personal.cards, personal.cards[0]], ["book"], () => 0.3);
assert.equal(free[0].sphere, "money");
assert.equal(free.filter(card => card.id.startsWith("ai0-")).length, 10);
assert.equal(new Set(free.map(card => card.title)).size, free.length);
assert.ok(!free.some(card => card.id === "income"));
assert.ok(!freeDreamDeck(state, "en", [], []).some(card => card.id === "income"));
assert.ok(free.slice(-3).every(card => ["slim", "trip", "book"].includes(card.id)));
assert.deepEqual(state.seen, ["slim", "trip"]);

const { dailyDreamIdeas } = await import("../lib/freeDreams.ts");
const cache = new Map();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: key => cache.get(key), setItem: (key, value) => cache.set(key, value) } });
let calls = 0;
const generate = async () => { calls++; return personal; };
await Promise.all([dailyDreamIdeas("one", "ru", generate, now), dailyDreamIdeas("one", "ru", generate, now)]);
assert.equal((await dailyDreamIdeas("one", "ru", generate, now)).length, 10);
assert.equal((await dailyDreamIdeas("one", "en", generate, now)).length, 0);
assert.equal(calls, 1);
await dailyDreamIdeas("two", "ru", generate, now);
await dailyDreamIdeas("one", "ru", generate, new Date(now.getTime() + 86400000));
assert.equal(calls, 3);
assert.deepEqual(await dailyDreamIdeas("offline", "ru", async () => { throw Error("offline"); }, now), []);
assert.deepEqual(await dailyDreamIdeas("offline", "ru", generate, now), []);
assert.equal(calls, 3);
console.log("free discovery routing, deck and daily cache ok");
