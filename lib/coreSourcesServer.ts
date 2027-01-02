import type { CoreSourceTotals } from "@/lib/coreSources";

const PAGE = 1000;

// Sums one amount column over every matching row, page by page, so long histories are not cut at 1000 rows.
async function sumColumn(build: (column: string) => any, column: string): Promise<number> {
  let total = 0;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(column).range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Array<Record<string, number | string | null>>;
    for (const row of rows) {
      const value = Number(row[column]);
      if (Number.isFinite(value) && value > 0) total += value;
    }
    if (rows.length < PAGE) return total;
  }
}

/**
 * Where one person's Core came from, summed over all time from the ledgers: top-ups, purchases (Garden, shop),
 * % income kept in Core and rewards for actions. Read only. Shared by /api/core/sources and the public growth page.
 */
export async function loadCoreSourceTotals(db: any, userId: string): Promise<{ balance: number; totals: CoreSourceTotals }> {
  const [account, topupAll, gardenPurchases, shopCore, income, challengeRewards, reviews, referrals, team, pledges, chests] = await Promise.all([
    db.from("core_accounts").select("balance").eq("user_id", userId).maybeSingle(),
    sumColumn((column) => db.from("wallet_ledger").select(column).eq("user_id", userId).eq("operation_type", "wallet_core_topup").eq("direction", "debit").order("id"), "amount"),
    // Garden items go through wallet_core_topup too; they are counted as purchases, not as plain top-ups.
    sumColumn((column) => db.from("wallet_ledger").select(column).eq("user_id", userId).eq("operation_type", "wallet_core_topup").eq("direction", "debit").eq("metadata->>core_item", "true").order("id"), "amount"),
    // The Core share a shop purchase added (a product-level bonus kept in the ledger metadata).
    sumColumn((column) => db.from("wallet_ledger").select(`${column}:metadata->>core_bonus`).eq("user_id", userId).eq("operation_type", "system_shop_purchase").eq("direction", "debit").order("id"), "core_bonus"),
    sumColumn((column) => db.from("daily_core_accruals").select(column).eq("user_id", userId).order("accrual_date"), "core_amount"),
    sumColumn((column) => db.from("user_challenges").select(column).eq("user_id", userId).eq("status", "completed").order("id"), "core_reward_amount"),
    sumColumn((column) => db.from("peer_review_answers").select(column).eq("reviewer_user_id", userId).eq("reward_status", "paid").order("id"), "core_reward_amount"),
    sumColumn((column) => db.from("referral_rewards").select(column).eq("referrer_user_id", userId).eq("destination", "core").order("id"), "amount"),
    sumColumn((column) => db.from("team_core_growth_rewards").select(column).eq("leader_user_id", userId).order("id"), "core_amount"),
    // "Price of your word" bonuses for quests finished in time count as rewards for actions; 0 before the migration.
    sumColumn((column) => db.from("word_pledges").select(column).eq("user_id", userId).eq("status", "kept").order("id"), "bonus_amount").catch(() => 0),
    // Opened daily chests count as rewards for actions; 0 before the migration.
    sumColumn((column) => db.from("daily_chests").select(column).eq("user_id", userId).eq("status", "opened").order("id"), "reward_core_amount").catch(() => 0)
  ]);
  if (account.error) throw new Error(account.error.message);
  const topup = Math.max(topupAll - gardenPurchases, 0);
  return {
    balance: Number(account.data?.balance ?? 0),
    totals: { topup, purchases: gardenPurchases + shopCore, income, challenges: challengeRewards + pledges + chests, reviews, referrals, team }
  };
}
