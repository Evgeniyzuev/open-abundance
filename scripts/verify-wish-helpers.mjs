// Contract for wish helpers (lib/wishHelpers.ts): both languages everywhere, offers without AI pass the Market
// text check, no income promises, safe return paths and a sanitised saved state.
import assert from "node:assert/strict";
import { WISH_HELPERS, START_BUSINESS, BUSINESS_SKILLS, BUSINESS_AUDIENCES, businessOffer, dayNumber, dayTip, safeReturnPath, cleanHelperState, shareMode, helperLocale } from "../lib/wishHelpers.ts";
import { checkListingText } from "../lib/marketplaceListingCheck.ts";

for (const helper of Object.values(WISH_HELPERS)) {
  const texts = [helper.title, helper.togetherLabel, helper.checkin, helper.disclaimer, ...Object.values(helper.intro).flatMap((i) => [i.headline, i.text]), ...Object.values(helper.shareText), helper.urge.button, helper.urge.intro, helper.urge.passed, helper.urge.passedToast, helper.urge.slipTitle, helper.urge.slipText, ...helper.dayTips, ...helper.urge.steps.flatMap((x) => [x.title, x.detail]), helper.remind.pushTitle, helper.remind.pushBody];
  for (const text of texts) assert.ok(text.ru && text.en, `${helper.slug}: missing a language in ${JSON.stringify(text)}`);
  assert.ok(helper.questions.length >= 1 && helper.questions.length <= 4, "few questions only");
  for (const locale of ["ru", "en"]) {
    assert.ok(helper.plan({}, true, locale).steps.length >= 3, "plan for today has steps");
    assert.equal(helper.stats({}, 48, { done: 2, checkins: 1 }, locale).length, 3);
  }
  assert.ok(helper.remind.pushTitle.ru.length <= 60 && helper.remind.pushBody.ru.length <= 140, "fits noticed_entries limits");
  assert.equal(safeReturnPath(`/wish/${helper.slug}?save=1`), `/wish/${helper.slug}?save=1`);
}

// Every offer made without AI is publishable as is: no contacts, links or income promises.
for (const locale of ["ru", "en"]) {
  for (let skill = 0; skill < BUSINESS_SKILLS.length; skill++) {
    for (let audience = 0; audience < BUSINESS_AUDIENCES.length; audience++) {
      const offer = businessOffer({ skill, audience, hours: 3 }, locale);
      assert.ok(offer.title.length <= 120, offer.title);
      assert.ok(offer.message.length <= 1000);
      assert.equal(offer.includes.length, 3);
      assert.ok(offer.price > 0);
      assert.deepEqual(checkListingText({ title: offer.title, description: offer.message, category: offer.category }), [], `${locale} ${offer.title}`);
    }
  }
}
assert.equal(businessOffer({ skill: 99, audience: -1 }, "ru").title, businessOffer({}, "ru").title, "bad answers fall back");
const all = JSON.stringify(START_BUSINESS.intro) + JSON.stringify(START_BUSINESS.shareText) + JSON.stringify(START_BUSINESS.dayTips);
assert.doesNotMatch(all, /гарантир|пассивн|guarantee|passive income/i, "no income promises");
assert.match(START_BUSINESS.disclaimer.ru, /не обещание дохода/);

const start = "2027-01-01T00:00:00.000Z";
assert.equal(dayNumber(start, new Date("2026-12-31T23:00:00Z")), 0);
assert.equal(dayNumber(start, new Date("2027-01-08T01:00:00Z")), 8);
assert.ok(dayTip(START_BUSINESS, 1, "ru").startsWith("Первый"));
assert.ok(dayTip(START_BUSINESS, 40, "en").length > 10, "tips repeat after the list");

assert.equal(safeReturnPath("https://evil.example/wish/x"), null);
assert.equal(safeReturnPath("//evil.example"), null);
assert.equal(shareMode("together"), "together");
assert.equal(shareMode("x"), "self");
assert.equal(helperLocale("ru-RU,ru;q=0.9"), "ru");
assert.equal(helperLocale("de"), "en");

const state = cleanHelperState({ answers: { skill: "2", hours: 1e9, junk: 1 }, start, urges: 2, slips: -1, checkins: ["2027-01-01", "x"], offer: { title: "T", message: "M", about: 5, price: -3, listingId: "nope" } }, START_BUSINESS);
assert.deepEqual(state.answers, { skill: 2, hours: 1000 });
assert.equal(state.slips, 0);
assert.deepEqual(state.checkins, ["2027-01-01"]);
assert.deepEqual(state.offer, { title: "T", message: "M", about: "", price: 0 });
assert.equal(cleanHelperState({ start: "nope" }, START_BUSINESS), null);
console.log("wish helpers contract ok");
