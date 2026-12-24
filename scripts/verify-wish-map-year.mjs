// pnpm test:wish-map-year — «Карта желаний на 2027» campaign detection, texts and picture lines (lib/wishMapYear.ts).
import assert from "node:assert/strict";
import { isWishMapYearCampaign, wishMapCardLines, wishMapFileName, wishMapYearUi, WISH_MAP_YEAR } from "../lib/wishMapYear.ts";

assert.equal(isWishMapYearCampaign({ campaign: "wishmap2027" }), true, "utm_campaign or Telegram startapp");
assert.equal(isWishMapYearCampaign({ campaign: "x", cohortId: "w52-wishmap2027" }), true, "?cohort=");
assert.equal(isWishMapYearCampaign({ campaign: "WishMap2027" }), true, "any case");
assert.equal(isWishMapYearCampaign({ campaign: "firsttext", cohortId: "w52-firsttext" }), false);
assert.equal(isWishMapYearCampaign({}), false);
assert.equal(isWishMapYearCampaign(null), false);

assert.equal(wishMapYearUi("introTitle", "ru"), `Карта желаний на ${WISH_MAP_YEAR}`);
assert.equal(wishMapYearUi("boardTitle", "en"), `Your wish map for ${WISH_MAP_YEAR}`);
assert.equal(wishMapYearUi("cardMore", "ru", { n: 3 }), "и ещё 3");
assert.match(wishMapYearUi("introText", "de"), /wish map for 2027/, "other languages fall back to English");

const many = wishMapCardLines(["Море", "Своё дело", "Марафон", "Японский", "Дом", "Собака", "Гитара"], "Своё дело");
assert.equal(many.lines[0], "Своё дело", "main wish first");
assert.equal(many.lines.length, 5);
assert.equal(many.more, 2);
assert.equal(new Set(many.lines).size, many.lines.length, "no duplicate of the main wish");
const long = wishMapCardLines(["Очень длинное желание, которое не помещается в одну строку картинки"], null);
assert.ok(long.lines[0].length <= 38 && long.lines[0].endsWith("…"));
assert.deepEqual(wishMapCardLines([], null), { lines: [], more: 0 });
assert.equal(wishMapFileName(), "wish-map-2027.png");

console.log("wish-map-year: ok");
