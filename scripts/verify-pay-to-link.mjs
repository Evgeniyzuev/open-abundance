// Run with: node --experimental-strip-types scripts/verify-pay-to-link.mjs
import assert from "node:assert/strict";
import { cleanPayToAmount, cleanPayToNickname, cleanPayToNote, parsePendingPayTo, payToFromSearch, payToLink, shouldOpenPendingPayTo, PENDING_PAY_TO_TTL_MS } from "../lib/payToLink.ts";

assert.equal(cleanPayToNickname("@Ivan4821"), "ivan4821");
assert.equal(cleanPayToNickname("ab"), null);
assert.equal(cleanPayToAmount("5"), "5");
assert.equal(cleanPayToAmount("2,50"), "2.5");
assert.equal(cleanPayToAmount("0"), null);
assert.equal(cleanPayToAmount("1.234"), null);
assert.equal(cleanPayToAmount("1000000"), null);
assert.equal(cleanPayToNote("  hi\n there "), "hi there");
assert.equal(cleanPayToNote("x".repeat(300)).length, 140);

assert.equal(payToLink("https://oa.app/", "ivan4821"), "https://oa.app/pay/@ivan4821");
assert.equal(payToLink("", "ivan4821", "5", "Кофе"), "/pay/@ivan4821?amount=5&note=%D0%9A%D0%BE%D1%84%D0%B5");

const now = 1_000_000_000;
assert.deepEqual(payToFromSearch("?view=wallet.wallet&payto=Ivan4821&amount=3&note=Thanks", now), { nickname: "ivan4821", amount: "3", note: "Thanks", awaitingTopup: false, savedAt: now });
assert.equal(payToFromSearch("?view=wallet.wallet", now), null);

const saved = JSON.stringify({ nickname: "ivan4821", amount: "10", note: null, awaitingTopup: true, savedAt: now });
const pending = parsePendingPayTo(saved, now + 1000);
assert.equal(pending.awaitingTopup, true);
assert.equal(parsePendingPayTo(saved, now + PENDING_PAY_TO_TTL_MS + 1), null, "expires");
assert.equal(parsePendingPayTo("ivan4821", now).nickname, "ivan4821", "old bare-nickname format");
assert.equal(parsePendingPayTo("{bad", now), null);

assert.equal(shouldOpenPendingPayTo(pending, 9.99), false, "waits for the top-up");
assert.equal(shouldOpenPendingPayTo(pending, 10), true);
assert.equal(shouldOpenPendingPayTo({ ...pending, awaitingTopup: false }, 0), true, "a fresh link opens at once");
assert.equal(shouldOpenPendingPayTo({ ...pending, amount: null }, 0.5), true, "no amount: any money reopens");

console.log("pay-to link: ok");
