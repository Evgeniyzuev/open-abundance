import { HERO_IDS } from "@/lib/demoHeroes";
import type { MentorKey } from "@/lib/mentors";
import { OA_RELAY_LEAD_ID } from "@/lib/qaAccounts";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

import { mentorExperiment } from "@/lib/mentorExperiment";

export type MentorCore = ReturnType<typeof mentorExperiment>;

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
    const today = new Date().toISOString().slice(0, 10);
    const page = (offset: number) => db.from("daily_core_accruals")
      .select("accrual_date,core_before,core_after").eq("user_id", id)
      .gte("accrual_date", "2026-12-15").lte("accrual_date", today)
      .order("accrual_date").range(offset, offset + 499);
    const [account, first] = await Promise.all([
      db.from("core_accounts").select("balance,level").eq("user_id", id).single(), page(0)
    ]);
    if (!account.data || !first.data) return;
    const rows = first.data.slice();
    while (rows.length && rows.length % 500 === 0) {
      const more = await page(rows.length);
      if (!more.data) return;
      if (!more.data.length) break;
      rows.push(...more.data);
    }
    const model = mentorExperiment(key, Number(account.data.balance), rows, today);
    return { ...model, accountLevel: account.data.level };
  } catch {
    return;
  }
}
