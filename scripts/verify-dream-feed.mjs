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
