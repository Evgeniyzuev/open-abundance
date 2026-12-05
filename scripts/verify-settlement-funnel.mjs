// pnpm test:settlement-funnel — checks the settlement funnel used in the daily summary.
import assert from "node:assert/strict";
import { settlementFunnel } from "../lib/settlementFunnel.ts";

const rows = [
  { operation_type: "marketplace_escrow_hold", direction: "debit", amount: 40 },
  { operation_type: "marketplace_payment", direction: "credit", amount: 40 },
  { operation_type: "core_installment_advance", direction: "credit", amount: 10 },
  { operation_type: "wallet_transfer", direction: "debit", amount: 20 },
  { operation_type: "wallet_transfer", direction: "credit", amount: 20 },
  { operation_type: "system_shop_purchase", direction: "debit", amount: 10 },
  { operation_type: "core_installment_repayment", direction: "credit", amount: 5 },
  { operation_type: "p2p_escrow_release", direction: "credit", amount: 25 },
  { operation_type: "crypto_deposit", direction: "credit", amount: 10 },
  { operation_type: "crypto_withdrawal", direction: "debit", amount: 15 },
  { operation_type: "crypto_withdrawal", direction: "credit", amount: 5 },
  { operation_type: "challenge_reward", direction: "credit", amount: 100 }
];
const f = settlementFunnel(rows);
assert.equal(f.internal, 75);
assert.equal(f.installment, 10);
assert.equal(f.p2p, 25);
assert.equal(f.externalIn, 10);
assert.equal(f.externalOut, 10);
assert.equal(f.reservePer100, 20);
assert.equal(Math.round(f.insideShare * 100), 83);
assert.equal(Math.round(f.p2pCoverOfOut * 100), 71);
const empty = settlementFunnel([]);
assert.equal(empty.insideShare, null);
assert.equal(empty.reservePer100, null);
console.log("settlement funnel ok");
