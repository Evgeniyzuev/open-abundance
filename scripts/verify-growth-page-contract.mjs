// Contract for «Моё изобилие растёт» (lib/growthPage.ts): honest parts, invitations apart, start and curve from the ledger.
import assert from "node:assert/strict";
import { curvePath, parseGrowthPageSetting, summarizeGrowth, thinCurve } from "../lib/growthPage.ts";

assert.deepEqual(parseGrowthPageSetting(null), { public: false, at: null }, "off by default");
assert.deepEqual(parseGrowthPageSetting({ oa_growth_page_v1: { public: "yes" } }), { public: false, at: null }, "only true turns it on");
assert.equal(parseGrowthPageSetting({ oa_growth_page_v1: { public: true, at: "2027-01-02" } }).public, true);

const growth = summarizeGrowth({
  balance: 120,
  totals: { topup: 50, purchases: 10, income: 5, challenges: 20, reviews: 5, referrals: 20, team: 0 },
  accruals: [
    { accrual_date: "2026-12-03", core_before: 40, core_after: 60 },
    { accrual_date: "2026-12-01", core_before: 10, core_after: 10.01 },
    { accrual_date: "2026-12-02", core_before: 10.01, core_after: 40 }
  ],
  joinedAt: "2026-12-01T10:00:00Z",
  now: new Date("2027-01-02T12:00:00Z")
});
const part = (key) => growth.groups.find((group) => group.key === key).amount;
assert.equal(part("invested"), 60, "top-ups and purchases are money put in");
assert.equal(part("invites"), 20, "invitations stand apart");
assert.equal(part("actions"), 35, "challenges + reviews + unattributed rest (120 - 110 = 10)");
assert.equal(part("income"), 5);
assert.equal(growth.earned, 55, "earned = actions + invitations, without own money and income");
assert.equal(growth.start, 10, "start is Core before the first accrual");
assert.equal(growth.multiple, 12);
assert.equal(growth.days, 33);
assert.equal(growth.curve[0].core, 10);
assert.equal(growth.curve.at(-1).core, 120, "the curve ends at today's balance");
assert.equal(Math.round(growth.groups.reduce((sum, group) => sum + group.percent, 0)), 100);

const tiny = summarizeGrowth({ balance: 3, totals: { topup: 0, purchases: 0, income: 0, challenges: 3, reviews: 0, referrals: 0, team: 0 }, accruals: [{ accrual_date: "2026-12-01", core_before: 0.5, core_after: 0.5 }], joinedAt: "2026-12-01", now: new Date("2026-12-02") });
assert.equal(tiny.multiple, null, "no ×6 bragging from a start under $1");

const empty = summarizeGrowth({ balance: 0, totals: { topup: 0, purchases: 0, income: 0, challenges: 0, reviews: 0, referrals: 0, team: 0 }, accruals: [], joinedAt: "bad", now: new Date() });
assert.equal(empty.start, 0);
assert.equal(empty.curve.length, 1);
assert.equal(curvePath(empty.curve, 100, 50), "", "one point draws no line");

const long = Array.from({ length: 400 }, (_, index) => ({ date: String(index), core: index }));
const thin = thinCurve(long, 60);
assert.equal(thin.length, 60);
assert.equal(thin[0].core, 0);
assert.equal(thin.at(-1).core, 399);
assert.match(curvePath(thin, 300, 90), /^M0\.0 90\.0 L/);
console.log("growth page contract ok");
