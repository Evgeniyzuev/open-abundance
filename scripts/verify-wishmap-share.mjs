// Contract for the shareable wish map picture (lib/wishMapShare.ts).
import assert from "node:assert/strict";
import { formatUsd, referralTotal, shortLink, wishMapCaption, wishMapInviteLink, wishMapYear } from "../lib/wishMapShare.ts";

assert.equal(wishMapYear(new Date(2026, 11, 27)), 2027);
assert.equal(wishMapYear(new Date(2026, 10, 1)), 2027);
assert.equal(wishMapYear(new Date(2027, 2, 10)), 2027);

const link = wishMapInviteLink("https://open-abundance.vercel.app", "Ab3_x9Kq");
assert.equal(link, "https://open-abundance.vercel.app/i/Ab3_x9Kq?utm_source=wishmap_share");
assert.equal(shortLink(link), "open-abundance.vercel.app/i/Ab3_x9Kq");
assert.equal(wishMapInviteLink("https://open-abundance.vercel.app", null), "https://open-abundance.vercel.app/?utm_source=wishmap_share");

// docs/REFERRAL_PROGRAM_V2.md: 0.1 + 1 + 0.1 + (0.5 + 0.05) * 2 = 2.3 per person, quests 1/5/10 = 3 × 1.1
const amounts = { signupCore: 0.1, activeCore: 0.5, activeWallet: 0.05, confirmedMultiplier: 2, humanityCore: 1, humanityWallet: 0.1 };
assert.equal(referralTotal(amounts, 1), 3.4);
assert.equal(referralTotal(amounts, 10), 26.3);
assert.equal(referralTotal(amounts, 100), 233.3);
assert.equal(referralTotal(amounts, 1000), 2303.3);
assert.equal(formatUsd(26.3, "en"), "$26.3");
assert.equal(formatUsd(2303.3, "en"), "$2,303");

for (const locale of ["ru", "en"]) {
  const caption = wishMapCaption(2027, link, locale);
  assert.ok(caption.includes(link) && caption.includes("2027"));
  assert.ok(!/\$|доход|заработ|income|earn/i.test(caption), "no amounts or income words in the caption (filters)");
}
console.log("wishmap share contract ok");
