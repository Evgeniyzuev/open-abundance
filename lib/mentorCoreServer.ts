import { HERO_IDS } from "@/lib/demoHeroes";
import type { MentorKey } from "@/lib/mentors";
import { OA_RELAY_LEAD_ID } from "@/lib/qaAccounts";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export type MentorCore = {
  balance: number;
  level: number;
  history: { date: string; balance: number }[];
};

export function mentorForProfile(id: string): MentorKey | undefined {
  if (id === OA_RELAY_LEAD_ID || id === HERO_IDS.alina) return "alina";
  if (id === HERO_IDS.mark) return "mark";
}

// Only the two designated demo accounts have public balances. Never query the relay or a supplied user ID.
export async function loadMentorCore(key?: MentorKey): Promise<MentorCore | undefined> {
  if (!key) return;
  try {
    const id = HERO_IDS[key];
    const db = createServiceSupabaseClient();
    const [account, accruals] = await Promise.all([
      db.from("core_accounts").select("balance,level").eq("user_id", id).single(),
      db.from("daily_core_accruals").select("accrual_date,core_before,core_after").eq("user_id", id)
        .order("accrual_date", { ascending: false }).limit(30)
    ]);
    if (!account.data) return;
    const balance = Number(account.data.balance);
    const rows = (accruals.data ?? []).slice().reverse();
    const history = rows.map(row => ({ date: row.accrual_date, balance: Number(row.core_after) }));
    if (rows.length) history.unshift({ date: "", balance: Number(rows[0].core_before) });
    return { balance, level: account.data.level, history };
  } catch {
    return;
  }
}
