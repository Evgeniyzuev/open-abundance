// «Лента дел», этап 2 (docs/TASK_FEED_PLAN.md): checking what the feed sends about cards, summing it up for operators
// and checking an AI task draft made from a person's wish. Shared by app/api/task-feed/*, components/TaskFeed.tsx,
// components/TaskFeedReview.tsx and scripts/verify-task-feed-contract.mjs.

export const FEEDBACK_ACTIONS = ["want", "not_mine", "more", "rated", "recall", "promise", "kept", "shelved"] as const;
export type FeedbackAction = (typeof FEEDBACK_ACTIONS)[number];
export const FEEDBACK_REASONS = ["boring", "hard", "time", "faith"] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];
export const COMMENT_MAX = 600;
/** More than this a day from one person is noise (a stuck swipe, a script): the rest is dropped quietly. */
export const DAILY_FEEDBACK_LIMIT = 300;

export type FeedbackInput = { kind: string; ref: string; action: FeedbackAction; rating: number | null; reason: FeedbackReason | null; comment: string };

export function cleanFeedback(value: unknown): FeedbackInput | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const kind = typeof raw.kind === "string" ? raw.kind.trim().slice(0, 20) : "";
  const action = FEEDBACK_ACTIONS.find((item) => item === raw.action);
  if (!kind || !/^[a-z]+$/.test(kind) || !action) return null;
  const ref = typeof raw.ref === "string" ? raw.ref.trim().slice(0, 120) : "";
  const ratingNumber = Number(raw.rating);
  const rating = action === "rated" && raw.rating !== null && raw.rating !== undefined && Number.isInteger(ratingNumber) && ratingNumber >= 0 && ratingNumber <= 4 ? ratingNumber : null;
  const reason = action === "not_mine" ? FEEDBACK_REASONS.find((item) => item === raw.reason) ?? null : null;
  // Only a rating carries words: the answer to yesterday's question stays on the person's device.
  const comment = action === "rated" && typeof raw.comment === "string" ? raw.comment.replace(/\r\n/g, "\n").trim().slice(0, COMMENT_MAX) : "";
  return { kind, ref, action, rating, reason, comment };
}

export type FeedbackRow = { user_id: string; card_kind: string; card_ref: string; action: string; rating: number | null; reason: string | null; comment: string; created_at: string };
export type CardSummary = { kind: string; ref: string; want: number; notMine: number; more: number; rated: number; ratingAvg: number | null; people: number };
export type FeedSummary = {
  cards: CardSummary[];
  reasons: Record<string, number>;
  promises: { made: number; kept: number; shelved: number };
  recall: number;
  people: number;
  comments: Array<{ kind: string; ref: string; rating: number | null; comment: string; createdAt: string }>;
};

/** One card per kind and ref; best liked first (want + more − not for me), then by how many people touched it. */
export function summarize(rows: FeedbackRow[], commentLimit = 40): FeedSummary {
  const byCard = new Map<string, CardSummary & { users: Set<string>; ratingSum: number }>();
  const reasons: Record<string, number> = {};
  const promises = { made: 0, kept: 0, shelved: 0 };
  const people = new Set<string>();
  let recall = 0;
  for (const row of rows) {
    people.add(row.user_id);
    if (row.action === "promise") { promises.made += 1; continue; }
    if (row.action === "kept") { promises.kept += 1; continue; }
    if (row.action === "shelved") { promises.shelved += 1; continue; }
    if (row.action === "recall") { recall += 1; continue; }
    const key = `${row.card_kind}:${row.card_ref}`;
    const card = byCard.get(key) ?? { kind: row.card_kind, ref: row.card_ref, want: 0, notMine: 0, more: 0, rated: 0, ratingAvg: null, people: 0, users: new Set<string>(), ratingSum: 0 };
    card.users.add(row.user_id);
    if (row.action === "want") card.want += 1;
    if (row.action === "more") card.more += 1;
    if (row.action === "not_mine") { card.notMine += 1; if (row.reason) reasons[row.reason] = (reasons[row.reason] ?? 0) + 1; }
    if (row.action === "rated" && row.rating !== null) { card.rated += 1; card.ratingSum += row.rating; }
    byCard.set(key, card);
  }
  const cards = [...byCard.values()].map(({ users, ratingSum, ...card }) => ({ ...card, people: users.size, ratingAvg: card.rated ? Math.round((ratingSum / card.rated) * 10) / 10 : null }))
    .sort((a, b) => (b.want + b.more - b.notMine) - (a.want + a.more - a.notMine) || b.people - a.people);
  const comments = rows.filter((row) => row.action === "rated" && row.comment.trim())
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, commentLimit)
    .map((row) => ({ kind: row.card_kind, ref: row.card_ref, rating: row.rating, comment: row.comment, createdAt: row.created_at }));
  return { cards, reasons, promises, recall, people: people.size, comments };
}

export type TaskDraft = { title: { ru: string; en: string }; body: { ru: string; en: string }; schedule: "daily" | "weekly" | "once"; minLevel: number; coreReward: number };
/** The most an AI draft may suggest; the operator still decides before anyone sees it. */
export const DRAFT_REWARD_MAX = 2;

export function normalizeDraft(value: unknown): TaskDraft | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const text = (item: unknown, max: number) => (typeof item === "string" ? item.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const pair = (item: unknown, max: number) => {
    const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    return { ru: text(obj.ru, max), en: text(obj.en, max) };
  };
  const title = pair(raw.title, 90);
  const body = pair(raw.body, 400);
  if (!title.ru || !title.en || !body.ru) return null;
  const schedule = raw.schedule === "daily" || raw.schedule === "weekly" ? raw.schedule : "once";
  const minLevel = Math.min(10, Math.max(0, Math.round(Number(raw.minLevel) || 0)));
  const reward = Math.round(Math.min(DRAFT_REWARD_MAX, Math.max(0, Number(raw.coreReward) || 0)) * 10) / 10;
  return { title, body: { ru: body.ru, en: body.en || body.ru }, schedule, minLevel, coreReward: reward };
}
