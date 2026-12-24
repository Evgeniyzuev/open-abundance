// Contract of the two-minute swipe game (lib/playGame.ts): every card scores, guesses and results are stable.
import assert from "node:assert/strict";
import { ALL_PLAY_CARDS, ARCHETYPES, DAY2_CARDS, GUESS_EVERY, PLAY_CARDS, ROLES, ROLE_CARDS, TRAITS, deckFor, evidenceFor, guessFor, insightsFor, playResult, rankTraits, scoreAnswers, sharedWithFriend } from "../lib/playGame.ts";

const keys = new Set();
for (const card of ALL_PLAY_CARDS) {
  assert.ok(!keys.has(card.key), `duplicate key ${card.key}`);
  keys.add(card.key);
  assert.ok(card.title.ru && card.title.en, `${card.key} needs ru and en title`);
  if (card.kind === "choice") assert.equal(card.options?.length, 2, `${card.key} needs two options`);
  else assert.ok(card.yes && Object.keys(card.yes).length > 0, `${card.key} needs traits`);
}
for (const trait of TRAITS) {
  assert.ok(ARCHETYPES[trait], `archetype for ${trait}`);
  const reachable = PLAY_CARDS.some((card) => (card.yes?.[trait] ?? 0) >= 2 || card.options?.some((o) => (o.traits[trait] ?? 0) >= 2));
  assert.ok(reachable, `${trait} can win`);
}
assert.ok(PLAY_CARDS.length >= 2 * GUESS_EVERY, "at least two guesses on the way");

// Someone who likes only travel ends up an explorer with travel wishes first.
const travel = PLAY_CARDS.map((card) => ({ key: card.key, choice: card.options ? (card.key === "weekend" ? 0 : 1) : ((card.yes?.adventure ?? 0) > 0 ? "yes" : "no") }));
const r1 = playResult(travel, "ru");
assert.equal(r1.type, "adventure");
assert.equal(r1.wishes[0], "Месяц в Японии, а потом ещё куда-нибудь");

// A wrong guess moves the top trait away.
const scores = scoreAnswers(travel);
assert.equal(rankTraits(scores)[0], "adventure");
const g = guessFor(scores, "ru");
assert.equal(g.trait, "adventure");
assert.match(g.text, /^Похоже, для тебя сейчас главное: новые впечатления/);
assert.notEqual(guessFor(scores, "ru", ["adventure"]).trait, "adventure");
// A confirmed guess leads the result.
const warm = playResult(travel, "ru", [], PLAY_CARDS, ["warmth"]);
assert.equal(warm.type, "warmth");
assert.notEqual(playResult(travel, "ru", ["adventure"]).type, "adventure");

// All «no» still gives a result, without wishes.
const none = PLAY_CARDS.map((card) => ({ key: card.key, choice: card.options ? 0 : "no" }));
const r2 = playResult(none, "en");
assert.ok(TRAITS.includes(r2.type));
assert.equal(r2.wishes.length, 0);

// No made-up names on cards.
for (const card of ALL_PLAY_CARDS) assert.ok(!/Лена|Марина|Дима/.test(card.title.ru), `${card.key} has a made-up name`);

// Every role gets its two cards right after the first one; day 2 is its own deck.
for (const role of ROLES) {
  const deck = deckFor(role);
  assert.equal(deck.length, PLAY_CARDS.length + 2);
  assert.deepEqual(deck.slice(1, 3).map((c) => c.key), ROLE_CARDS[role].map((c) => c.key));
}
assert.equal(DAY2_CARDS.length, 8);

// «Why this» cites the person's own yes-cards for the type, strongest first.
const ev = evidenceFor(travel, "adventure", "ru");
assert.ok(ev.length > 0 && ev.length <= 3);
assert.ok(ev.includes("Месяц в Японии, а потом ещё куда-нибудь"));
assert.ok(insightsFor(travel, "ru").length >= 1);
assert.deepEqual(sharedWithFriend(["adventure", "freedom"], ["freedom", "calm"]), ["freedom"]);

console.log("play game contract ok");
