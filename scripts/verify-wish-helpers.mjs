// Contract for wish helpers (lib/wishHelpers.ts): every helper has both languages, the smoking maths and safe paths.
import assert from "node:assert/strict";
import { WISH_HELPERS, QUIT_SMOKING, smokingHeaviness, smokingSaved, dayNumber, dayTip, safeReturnPath, cleanHelperState, shareMode, helperLocale } from "../lib/wishHelpers.ts";

for (const helper of Object.values(WISH_HELPERS)) {
  const texts = [helper.title, ...Object.values(helper.intro).flatMap((i) => [i.headline, i.text]), ...Object.values(helper.shareText), helper.urge.button, helper.urge.intro, helper.notDoctor, ...helper.dayTips, ...helper.urge.steps.flatMap((x) => [x.title, x.detail])];
  for (const text of texts) assert.ok(text.ru && text.en, `${helper.slug}: missing a language in ${JSON.stringify(text)}`);
  assert.ok(helper.questions.length >= 1 && helper.questions.length <= 4, "few questions only");
  for (const locale of ["ru", "en"]) {
    const plan = helper.plan({}, true, locale);
    assert.ok(plan.steps.length >= 3, "plan for today has steps");
    assert.equal(helper.stats({}, 48, locale).length, 3);
  }
  assert.ok(helper.sources.every((s) => s.url.startsWith("https://")));
}

assert.equal(smokingHeaviness(4, 0), 0);
assert.equal(smokingHeaviness(15, 2), 3);
assert.equal(smokingHeaviness(25, 3), 5);
assert.deepEqual(smokingSaved(20, 250, 48), { cigarettes: 40, money: 500 });
assert.ok(QUIT_SMOKING.plan({ perDay: 25, firstCig: 3 }, true, "ru").care.includes("врач"), "heavy smokers are pointed to a doctor");
assert.equal(QUIT_SMOKING.plan({ perDay: 4, firstCig: 0 }, true, "en").care, undefined);
assert.equal(QUIT_SMOKING.milestone(0, "en").next.title, "heart rate and blood pressure drop");
assert.match(QUIT_SMOKING.milestone(13, "ru").now, /угарный/);

const start = "2027-01-01T00:00:00.000Z";
assert.equal(dayNumber(start, new Date("2026-12-31T23:00:00Z")), 0);
assert.equal(dayNumber(start, new Date("2027-01-01T10:00:00Z")), 1);
assert.equal(dayNumber(start, new Date("2027-01-08T01:00:00Z")), 8);
assert.ok(dayTip(QUIT_SMOKING, 1, "ru").startsWith("Первый"));
assert.ok(dayTip(QUIT_SMOKING, 40, "en").length > 10, "tips repeat after the list");

assert.equal(safeReturnPath("/wish/quit-smoking?save=1"), "/wish/quit-smoking?save=1");
assert.equal(safeReturnPath("https://evil.example/wish/x"), null);
assert.equal(safeReturnPath("//evil.example"), null);
assert.equal(shareMode("together"), "together");
assert.equal(shareMode("x"), "self");
assert.equal(helperLocale("ru-RU,ru;q=0.9"), "ru");
assert.equal(helperLocale("de"), "en");

const state = cleanHelperState({ answers: { perDay: "15", price: 1e9, junk: 1 }, start, urges: 2, slips: -1, checkins: ["2027-01-01", "x"] }, QUIT_SMOKING);
assert.deepEqual(state.answers, { perDay: 15, price: 100000 });
assert.equal(state.slips, 0);
assert.deepEqual(state.checkins, ["2027-01-01"]);
assert.equal(cleanHelperState({ start: "nope" }, QUIT_SMOKING), null);
console.log("wish helpers contract ok");
