// "Тест 100$" block of the daily analytics (Evgen, 2026-12-02): $70 on ads over 3–5 days from 2026-12-02, $30 on
// small wishes of newcomers. Shows the newcomers since the start: by campaign (dec100 when the link is tagged),
// day-2 return, how far they got on the Path, what they did, and the ad cost per day-2 returner.
// Counts only, like the rest of the summary. Pure and relative-import only, like lib/dailyAnalytics.ts.
import { variantOf } from "./cohortReport.ts";
import { isQaUser } from "./qaAccounts.ts";

type Row = Record<string, any>;
const DAY_MS = 86_400_000;

export const AD_TEST = { start: "2026-12-02", campaign: "dec100", adSpend: 70, wishBudget: 30 };

export type AdTestGroup = {
  group: string;
  people: number;
  day2Eligible: number;
  day2Returned: number;
  firstQuest: number;
  pathSteps: Record<string, number>;
  wishes: number;
  nova: number;
  feed: number;
  tasks: number;
  chest: number;
};

export type AdTestReport = { groups: AdTestGroup[]; total: AdTestGroup; costPerReturner: number | null; costBase: string };

function emptyGroup(group: string): AdTestGroup {
  return { group, people: 0, day2Eligible: 0, day2Returned: 0, firstQuest: 0, pathSteps: {}, wishes: 0, nova: 0, feed: 0, tasks: 0, chest: 0 };
}

export function buildAdTestReport(tables: Record<string, Row[]>, now: number): AdTestReport {
  const startMs = Date.parse(`${AD_TEST.start}T00:00:00Z`);
  const profiles = (tables.user_profiles ?? []).filter((row) => !row.deleted_at && !isQaUser(row.user_id) && Date.parse(row.created_at) >= startMs);
  const ids = new Set(profiles.map((row) => String(row.user_id)));
  const events = tables.product_events ?? [];

  const variant = new Map<string, string>();
  const openDays = new Map<string, Set<string>>();
  const chest = new Set<string>();
  for (const event of events) {
    const userId = event.user_id ? String(event.user_id) : null;
    if (!userId || !ids.has(userId)) continue;
    if (event.event_name === "registration_completed") variant.set(userId, variantOf(event.properties));
    else if (event.event_name === "app_open") openDays.set(userId, (openDays.get(userId) ?? new Set()).add(String(event.occurred_at).slice(0, 10)));
    else if (event.event_name === "chest_opened") chest.add(userId);
  }

  const has = (rows: Row[] | undefined, key: string, keep: (row: Row) => boolean = () => true) =>
    new Set((rows ?? []).filter((row) => ids.has(String(row[key])) && keep(row)).map((row) => String(row[key])));
  const wishes = has(tables.wishes, "owner_user_id", (row) => !row.deleted_at);
  const nova = has(tables.ai_usage_events, "user_id", (row) => row.capability === "chat.general" && row.status === "accepted");
  const feed = new Set([
    ...has(tables.feed_posts, "author_user_id", (row) => !row.source_key && !row.deleted_at),
    ...has(tables.feed_post_comments, "user_id", (row) => !row.deleted_at),
    ...has(tables.feed_post_likes, "user_id")
  ]);
  const tasks = has(tables.user_challenges, "user_id", (row) => row.status === "completed");

  // Furthest Path step passed (done or skipped), 0 when none.
  const pathOrder = new Map<string, number>();
  for (const quest of tables.challenges ?? []) if (quest.path_order != null && quest.is_active !== false) pathOrder.set(String(quest.id), Number(quest.path_order));
  const ordered = [...new Set(pathOrder.values())].sort((a, b) => a - b);
  const furthest = new Map<string, number>();
  for (const row of tables.user_challenges ?? []) {
    const order = pathOrder.get(String(row.challenge_id));
    if (order == null || !ids.has(String(row.user_id)) || (row.status !== "completed" && row.status !== "declined")) continue;
    const step = ordered.indexOf(order) + 1;
    furthest.set(String(row.user_id), Math.max(furthest.get(String(row.user_id)) ?? 0, step));
  }

  const groups = new Map<string, AdTestGroup>();
  const total = emptyGroup("все");
  for (const profile of profiles) {
    const id = String(profile.user_id);
    const label = variant.get(id) ?? "direct";
    const group = groups.get(label) ?? emptyGroup(label);
    groups.set(label, group);
    const registeredMs = Date.parse(profile.created_at);
    const registeredDate = new Date(registeredMs).toISOString().slice(0, 10);
    const eligible = now - registeredMs >= 2 * DAY_MS;
    // Same rule as the cohort table: opened the app on a later day within 3 days of signing up.
    const returned = eligible && [...(openDays.get(id) ?? [])].some((date) => date > registeredDate && Date.parse(date) - Date.parse(registeredDate) <= 3 * DAY_MS);
    const step = furthest.get(id) ?? 0;
    for (const target of [group, total]) {
      target.people += 1;
      if (eligible) target.day2Eligible += 1;
      if (returned) target.day2Returned += 1;
      if (step >= 1) target.firstQuest += 1;
      const bucket = step === 0 ? "0" : step <= 3 ? "1–3" : step <= 6 ? "4–6" : "7+";
      target.pathSteps[bucket] = (target.pathSteps[bucket] ?? 0) + 1;
      if (wishes.has(id)) target.wishes += 1;
      if (nova.has(id)) target.nova += 1;
      if (feed.has(id)) target.feed += 1;
      if (tasks.has(id)) target.tasks += 1;
      if (chest.has(id)) target.chest += 1;
    }
  }

  // Ad money is paid for the tagged link; without tagged arrivals everyone new is the base.
  const tagged = groups.get(AD_TEST.campaign);
  const base = tagged ?? total;
  return {
    groups: [...groups.values()].sort((left, right) => right.people - left.people),
    total,
    costPerReturner: base.day2Returned ? Math.round((AD_TEST.adSpend / base.day2Returned) * 100) / 100 : null,
    costBase: tagged ? AD_TEST.campaign : "все новые"
  };
}
