// Contract for «Сделает ИИ» (lib/aiMade.ts, docs/CONTENT_ON_DEMAND_PLAN.md). Run: pnpm test:ai-made
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  CARD_STYLES,
  MADE_ITEMS,
  MADE_TEXT,
  MADE_VIDEOS,
  NAME_MAX,
  OCCASIONS,
  cardTitle,
  cleanCardText,
  fitText,
  madeLang,
  postcardFileName,
  seededRandom,
  wrapLines
} from "../lib/aiMade.ts";

const measure = (value) => value.length * 10;

assert.equal(cardTitle("newyear", "Маша", "ru"), "С Новым годом, Маша!");
assert.equal(cardTitle("birthday", "  ", "en"), "Happy Birthday!");
assert.equal(cardTitle("unknown", "Ann", "en"), "Happy New Year, Ann!");
assert.equal(cleanCardText("a\u0000\n  b\tc", 10), "a b c");
assert.equal(Array.from(cleanCardText("😀".repeat(60), NAME_MAX)).length, NAME_MAX);
assert.equal(cleanCardText(42, 10), "");

assert.deepEqual(wrapLines("one two three four", 100, measure), ["one two", "three four"]);
assert.deepEqual(wrapLines("abcdefghijkl", 50, measure), ["abcde", "fghij", "kl"]);
assert.deepEqual(wrapLines("", 50, measure), []);
const fitted = fitText("word ".repeat(30).trim(), 200, 3, [40, 20, 10], (v, size) => v.length * size * 0.5);
assert.ok(fitted.lines.length <= 3);
assert.ok([40, 20, 10].includes(fitted.size));

const a = seededRandom("x");
const b = seededRandom("x");
for (let i = 0; i < 5; i++) {
  const value = a();
  assert.equal(value, b());
  assert.ok(value >= 0 && value < 1);
}

assert.equal(madeLang("ru-RU"), "ru");
assert.equal(madeLang("de"), "en");
assert.equal(postcardFileName("thanks", "Маша Иванова!"), "oa-postcard-thanks-маша-иванова.png");
assert.equal(postcardFileName("anyday", ""), "oa-postcard-anyday.png");

for (const occasion of OCCASIONS) {
  assert.ok(occasion.wishes.length >= 2, occasion.key);
  for (const wish of occasion.wishes) {
    assert.ok(wish.ru && wish.en, occasion.key);
    assert.ok(!/\((а|ла)\)/.test(wish.ru), "no gender brackets");
  }
}
assert.equal(CARD_STYLES.length, 3);
for (const [key, value] of Object.entries(MADE_TEXT)) assert.ok(value.ru && value.en, key);

// Only the postcard and Nova's poem are live; paid items show no price until Evgen approves first-wave prices.
for (const item of MADE_ITEMS) {
  assert.ok(["free", "soon"].includes(item.status), item.key);
  const text = JSON.stringify(item);
  assert.ok(!/\$\s?\d|\d\s?\$|₽|USD/.test(text), `${item.key} must not show a price`);
}
assert.deepEqual(MADE_ITEMS.filter((item) => item.status === "free").map((item) => item.key), ["postcard", "poem"]);
assert.ok(MADE_VIDEOS.length >= 3);
for (const video of MADE_VIDEOS) assert.ok(video.video.endsWith(".mp4") && video.poster.endsWith(".jpg"), video.key);
assert.ok(existsSync(new URL("../public/fonts/Caveat.woff2", import.meta.url)), "postcard font");

console.log("ai-made contract ok");
