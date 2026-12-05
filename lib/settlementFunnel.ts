// Settlement funnel (docs/SETTLEMENT_LAYER_AND_RESILIENCE.md, part 2.2): how much of the money moving between
// people stays inside OA and how much has to go through the reserve as crypto top-ups and withdrawals.
// Pure function over wallet_ledger rows, used by the daily summary. Rewards are emission, not turnover, and are left out.

type LedgerRow = { operation_type?: string | null; direction?: string | null; amount?: unknown; created_at?: string | null };

export type SettlementFunnel = {
  /** Wallet → Wallet between people: Market payments to sellers, transfers, purchases from OA. */
  internal: number;
  /** Part of the Market purchases paid by Core income later (installment advances), already inside `internal`. */
  installment: number;
  /** Wallet bought from another member for fiat through P2P: a top-up and a withdrawal matched without the reserve. */
  p2p: number;
  externalIn: number;
  externalOut: number;
  /** (internal + p2p) / everything that moved; null when nothing moved. */
  insideShare: number | null;
  /** Dollars through the reserve per $100 settled inside; null without inside turnover. */
  reservePer100: number | null;
  /** Share of cash-outs covered by P2P instead of a crypto withdrawal; null when there were none. */
  p2pCoverOfOut: number | null;
};

const INTERNAL_CREDIT = new Set(["marketplace_payment", "wallet_transfer", "core_installment_repayment"]);
const INTERNAL_DEBIT = new Set(["system_shop_purchase"]);

const round = (value: number) => Math.round(value * 100) / 100;

export function settlementFunnel(rows: LedgerRow[]): SettlementFunnel {
  let internal = 0;
  let installment = 0;
  let p2p = 0;
  let externalIn = 0;
  let externalOut = 0;
  for (const row of rows) {
    const amount = Math.abs(Number(row.amount) || 0);
    const type = String(row.operation_type ?? "");
    const credit = row.direction === "credit";
    if (credit && INTERNAL_CREDIT.has(type)) internal += amount;
    else if (!credit && INTERNAL_DEBIT.has(type)) internal += amount;
    else if (credit && type === "core_installment_advance") installment += amount;
    else if (credit && type === "p2p_escrow_release") p2p += amount;
    else if (type === "crypto_deposit") externalIn += credit ? amount : -amount;
    // A credit on crypto_withdrawal is a failed or cancelled withdrawal coming back.
    else if (type === "crypto_withdrawal") externalOut += credit ? -amount : amount;
  }
  externalIn = Math.max(0, externalIn);
  externalOut = Math.max(0, externalOut);
  const inside = internal + p2p;
  const total = inside + externalIn + externalOut;
  return {
    internal: round(internal),
    installment: round(installment),
    p2p: round(p2p),
    externalIn: round(externalIn),
    externalOut: round(externalOut),
    insideShare: total > 0 ? inside / total : null,
    reservePer100: inside > 0 ? round(((externalIn + externalOut) / inside) * 100) : null,
    p2pCoverOfOut: p2p + externalOut > 0 ? p2p / (p2p + externalOut) : null
  };
}
