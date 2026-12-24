import assert from "node:assert/strict";
import { firstScreenTestEnabled, isEligibleForFirstScreenTest, pickFirstScreenVariant } from "../lib/firstScreenTest.ts";
import { playGuestQuest, playResult, ALL_PLAY_CARDS } from "../lib/playGame.ts";

const base = { pathname: "/", search: "", acquisition: { source: "direct" }, inTelegram: false };
assert.equal(isEligibleForFirstScreenTest(base), true);
assert.equal(isEligibleForFirstScreenTest({ ...base, search: "?utm_campaign=wishmap2027&utm_source=tg" }), false, "tagged ad link keeps its entry");
assert.equal(isEligibleForFirstScreenTest({ ...base, search: "?ref=ANNA" }), false, "friend's invite keeps its entry");
assert.equal(isEligibleForFirstScreenTest({ ...base, acquisition: { source: "referral" } }), false);
assert.equal(isEligibleForFirstScreenTest({ ...base, acquisition: { source: "direct", campaign: "wishmap2027" } }), false);
assert.equal(isEligibleForFirstScreenTest({ ...base, acquisition: { source: "direct", cohortId: "x" } }), false);
assert.equal(isEligibleForFirstScreenTest({ ...base, inTelegram: true }), false);
assert.equal(isEligibleForFirstScreenTest({ ...base, pathname: "/why" }), false);
assert.equal(pickFirstScreenVariant(0.1), "play");
assert.equal(pickFirstScreenVariant(0.9), "classic");
assert.equal(firstScreenTestEnabled(undefined), true);
assert.equal(firstScreenTestEnabled("0"), false);

const answers = ALL_PLAY_CARDS.filter((card) => card.yes?.adventure && !card.options).map((card) => ({ key: card.key, choice: "yes" }));
const result = playResult(answers, "ru");
const quest = playGuestQuest(result, "ru");
assert.deepEqual(quest.motives, ["own"]);
assert.ok(quest.note.length <= 200 && quest.note.includes(result.archetype.step.ru));
assert.equal(quest.wish?.title, result.wishes[0]);
assert.equal(playGuestQuest(playResult([], "ru"), "ru").wish, undefined, "no liked cards: no wish");
console.log("first screen test: ok");

const { isEligibleTelegramStart, looksLikeReferralCode } = await import("../lib/firstScreenTest.ts");
assert.equal(isEligibleTelegramStart(null), true, "plain Mini App open is in the test");
assert.equal(isEligibleTelegramStart("tgads_dec"), true, "ordinary ad tag is in the test");
assert.equal(isEligibleTelegramStart("wishmap2027"), false);
assert.equal(isEligibleTelegramStart("lnk_abc.def"), false);
assert.equal(isEligibleTelegramStart("aB3_x9Qz"), false, "friend's referral code keeps its entry");
assert.equal(looksLikeReferralCode("telegram"), false);
console.log("telegram start rules: ok");
