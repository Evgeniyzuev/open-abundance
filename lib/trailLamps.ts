// «Тропа роста»: every day with a finished task lights one lamp on the trail. A missed day puts nothing out: there are only
// lamps that were lit, never dark ones. Cosmetic, nothing is paid or opened by it. Pure and tested in test:trail-scene.

export const LAMP_WINDOW_DAYS = 14;

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** How many of the last `window` days (today included) have at least one finished task, and whether today has. */
export function lampDays(rows: Array<{ user_challenge_status?: string | null; user_challenge_updated_at?: string | null }>, now: Date, window = LAMP_WINDOW_DAYS): { lit: number; today: boolean } {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (window - 1)).getTime();
  const days = new Set<string>();
  for (const row of rows) {
    if (row.user_challenge_status !== "completed" || !row.user_challenge_updated_at) continue;
    const at = new Date(row.user_challenge_updated_at);
    const time = at.getTime();
    if (!Number.isFinite(time) || time < first || time > now.getTime() + 3_600_000) continue;
    days.add(dayKey(at));
  }
  return { lit: days.size, today: days.has(dayKey(now)) };
}
