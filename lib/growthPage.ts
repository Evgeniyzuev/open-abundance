import { summarizeCoreSources, type CoreSourceTotals } from "./coreSources.ts";

// «Моё изобилие растёт»: a member's public growth page (/@nick/growth). Everything on it is counted from the
// OA ledgers, never typed by the person, so a viewer can trust the numbers. The page is off until its owner
// turns it on (auth user_metadata GROWTH_PAGE_FIELD), because it shows money.

export const GROWTH_PAGE_FIELD = "oa_growth_page_v1";

export type GrowthPageSetting = { public: boolean; at: string | null };

export function parseGrowthPageSetting(metadata: unknown): GrowthPageSetting {
  const raw = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>)[GROWTH_PAGE_FIELD] : null;
  if (!raw || typeof raw !== "object") return { public: false, at: null };
  const value = raw as Record<string, unknown>;
  return { public: value.public === true, at: typeof value.at === "string" ? value.at : null };
}

export function growthPagePath(username: string): string {
  return `/@${username}/growth`;
}

/** The four honest parts of the growth: own money put in, pay for actions, invitations (always apart), Core income. */
export type GrowthGroupKey = "invested" | "actions" | "invites" | "income";
export type GrowthGroup = { key: GrowthGroupKey; amount: number; percent: number };

export type GrowthPoint = { date: string; core: number };

export type GrowthSummary = {
  balance: number;
  start: number;
  /** Balance / start, only when the start was above $1 (a ×500 from $0.01 says nothing). */
  multiple: number | null;
  groups: GrowthGroup[];
  /** Earned by the person's own actions and invitations, without money they put in or Core income. */
  earned: number;
  curve: GrowthPoint[];
  days: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Keeps at most `max` points of a daily curve, always with its first and last day. */
export function thinCurve(points: GrowthPoint[], max = 60): GrowthPoint[] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  const result: GrowthPoint[] = [];
  for (let index = 0; index < max; index += 1) result.push(points[Math.round(index * step)]);
  return result;
}

export function summarizeGrowth(input: {
  balance: number;
  totals: CoreSourceTotals;
  accruals: Array<{ accrual_date: string; core_before: number | string; core_after: number | string }>;
  joinedAt: string;
  now?: Date;
}): GrowthSummary {
  const sources = summarizeCoreSources(input.balance, input.totals);
  const part = (key: string) => sources.parts.find((item) => item.key === key)?.amount ?? 0;
  const action = (key: string) => sources.actions.find((item) => item.key === key)?.amount ?? 0;
  const invites = action("referrals");
  const actions = part("actions") - invites;
  const amounts: Record<GrowthGroupKey, number> = {
    invested: part("topup") + part("purchases"),
    actions: Math.max(actions, 0),
    invites,
    income: part("income")
  };
  const total = Object.values(amounts).reduce((sum, value) => sum + value, 0);
  const groups = (Object.keys(amounts) as GrowthGroupKey[]).map((key) => ({
    key,
    amount: round2(amounts[key]),
    percent: total > 0 ? Math.round((amounts[key] / total) * 1000) / 10 : 0
  }));

  const rows = [...input.accruals].sort((a, b) => a.accrual_date.localeCompare(b.accrual_date));
  const start = rows.length ? Math.max(Number(rows[0].core_before) || 0, 0) : 0;
  const curve = rows.map((row) => ({ date: row.accrual_date, core: round2(Math.max(Number(row.core_after) || 0, 0)) }));
  const balance = round2(Math.max(input.balance, 0));
  const today = (input.now ?? new Date()).toISOString().slice(0, 10);
  if (!curve.length || curve[curve.length - 1].core !== balance) curve.push({ date: today, core: balance });
  if (rows.length && start >= 0) curve.unshift({ date: rows[0].accrual_date, core: round2(start) });

  const joined = Date.parse(input.joinedAt);
  const days = Number.isFinite(joined) ? Math.max(Math.floor(((input.now ?? new Date()).getTime() - joined) / 86_400_000), 0) + 1 : 1;
  return {
    balance,
    start: round2(start),
    multiple: start >= 1 && balance > start ? Math.round((balance / start) * 10) / 10 : null,
    groups,
    earned: round2(amounts.actions + amounts.invites),
    curve: thinCurve(curve),
    days
  };
}

/** SVG path of the curve in a width×height box (y grows down). */
export function curvePath(points: GrowthPoint[], width: number, height: number): string {
  if (points.length < 2) return "";
  const max = Math.max(...points.map((point) => point.core), 0.01);
  const min = Math.min(...points.map((point) => point.core));
  const span = Math.max(max - min, max * 0.05, 0.01);
  return points
    .map((point, index) => {
      const x = (index / (points.length - 1)) * width;
      const y = height - ((point.core - min) / span) * height;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}
