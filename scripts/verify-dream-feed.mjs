// pnpm test:dream-feed — «Лента мечты» deck, sphere mapping and Nova prompt (lib/dreamFeed.ts).
import assert from "node:assert/strict";
import { dreamDeck, dreamRoutePrompt, dreamSphere, dreamFeedEnabled, dreamUi } from "../lib/dreamFeed.ts";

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
console.log("dream feed ok");
