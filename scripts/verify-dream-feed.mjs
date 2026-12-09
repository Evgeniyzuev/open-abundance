// pnpm test:dream-feed — «Лента мечты» deck, sphere mapping and Nova prompt (lib/dreamFeed.ts).
import assert from "node:assert/strict";
import { dreamDeck, dreamRoutePrompt, dreamSphere, dreamFeedEnabled, dreamUi } from "../lib/dreamFeed.ts";

const rows = [
  { id: "a", title: { ru: "Дом", en: "House" }, image_url: "https://x/a.jpg", category: "Home", difficulty_level: 21 },
  { id: "b", title: { ru: "Марафон", en: "Marathon" }, image_url: "https://x/b.jpg", category: "Health", difficulty_level: 10, estimated_cost: "$500" },
  { id: "c", title: { ru: "Япония", en: "Japan" }, image_url: "https://x/c.jpg", category: "Travel", difficulty_level: 15 },
  { id: "d", title: { ru: "Путешествие", en: "Trip" }, image_url: "https://x/d.jpg", category: "Travel", difficulty_level: 15 },
  { id: "e", title: { ru: "Без картинки" }, image_url: null, category: "Self", difficulty_level: 1 },
  { id: "f", title: { ru: "Форма" }, image_url: "https://x/f.jpg", category: "Health", difficulty_level: 16 }
];
const deck = dreamDeck(rows, "ru");
assert.equal(deck.length, 5, "cards without a picture are dropped");
assert.equal(deck[0].id, "b", "lighter dreams first");
assert.equal(deck[0].cost, "$500");
for (let i = 1; i < deck.length; i += 1) assert.notEqual(deck[i].category, deck[i - 1].category, "categories alternate when possible");
assert.equal(dreamDeck(rows, "en")[0].title, "Marathon");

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
