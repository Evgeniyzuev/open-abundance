// Display-only ledger, replayed from immutable daily snapshots. No payments, RPCs or account updates.
import { DAILY_CORE_RATE } from "./coreCalculator.ts";
import { levelForCore } from "./wishPrice.ts";

export const START = "2026-12-19";
export const schedules = {
  mark:  [2,8,0,10,5,0,25, 20,10,10,20,10,0,0, 5,15,20,10,0,20,25, 0,10,5,15,10,20,10,5,10],
  alina: [0,25,0,5,0,20,0, 10,0,40,0,0,15,5, 0,30,0,10,25,0,0, 35,0,10,0,30,0,5,0,35]
} as const;

type Snapshot = { accrual_date: string; core_before: number; core_after: number };
const rounded = (n: number) => Number(n.toFixed(12));

export function mentorExperiment(key: keyof typeof schedules, account: number, rows: Snapshot[], today: string) {
  const schedule = schedules[key];
  const history: { date: string; balance: number; grant: number }[] = [];
  let paid = 0, interest = 0, target = 0, actual = 0, days = 0;
  let previous: Snapshot | undefined;
  let gap = false;
  for (const row of rows) {
    if (row.accrual_date > today) break;
    if (previous && row.accrual_date <= previous.accrual_date) continue;
    let grant = 0;
    if (row.accrual_date > START) {
      // The next midnight's core_before includes Afterburn. Subtract the prior
      // core_after so real interest cannot count as a contribution.
      const expected = new Date(Date.parse(START) + days * 86400000).toISOString().slice(0,10);
      if (!previous || previous.accrual_date !== expected ||
          Date.parse(row.accrual_date) - Date.parse(expected) !== 86400000) {
        gap = true;
        break;
      }
      actual = rounded(actual + Math.max(0, Number(row.core_before) - Number(previous.core_after)));
      target += schedule[days % schedule.length];
      grant = Math.max(0, rounded(target - actual - paid));
      paid = rounded(paid + grant);
      interest = rounded(interest + rounded((paid + interest) * DAILY_CORE_RATE));
      days++;
    }
    history.push({date:row.accrual_date, balance:rounded(Number(row.core_after) + paid + interest), grant});
    previous = row;
  }
  const balance = rounded(account + paid + interest);
  return { balance, level:levelForCore(balance), account, accountLevel:levelForCore(account),
    history:history.slice(-30), paid, interest, actual, days, target,
    pending:gap || (today > START && previous?.accrual_date !== today),
    next: schedule[days % schedule.length] };
}
