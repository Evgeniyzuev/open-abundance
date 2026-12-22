// «Дело от координатора» (docs/GROWTH_LOOP.md): pure rules shared by the API, the card on Path and
// scripts/verify-coordinator-asks.mjs.

export const ASK_OUTCOMES = ["done", "partly", "not_done", "not_now"] as const;
export type AskOutcome = (typeof ASK_OUTCOMES)[number];
export const ASK_TEXT_MAX = 1000;

export type AskRow = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  why: string;
  question: string;
  loop_ref: string | null;
  due_on: string | null;
  is_active: boolean;
  outcome: AskOutcome | null;
  answer: string;
  approach_note: string;
  answered_at: string | null;
  created_at: string;
};

export type AskView = Pick<AskRow, "id" | "title" | "body" | "why" | "question"> & { dueOn: string | null };
export type NewAsk = { title: string; body: string; why: string; question: string; loopRef: string | null; dueOn: string | null };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function clip(value: unknown, max: number): string | null {
  const text = typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
  return text.length <= max ? text : null;
}

/** A person's free text (answer, note on the approach): trimmed, at most ASK_TEXT_MAX characters, else null. */
export function cleanAskText(value: unknown): string | null {
  return clip(value, ASK_TEXT_MAX);
}

export function isOutcome(value: unknown): value is AskOutcome {
  return typeof value === "string" && (ASK_OUTCOMES as readonly string[]).includes(value);
}

/** Validates what the strategist sends; returns the ask or the first problem. */
export function normalizeNewAsk(payload: Record<string, unknown> | null | undefined): { ask: NewAsk } | { error: string } {
  const title = clip(payload?.title, 140);
  if (!title || title.length < 3) return { error: "title: 3 to 140 characters." };
  const body = clip(payload?.body, 800);
  if (body === null) return { error: "body: at most 800 characters." };
  const why = clip(payload?.why, 400);
  if (!why) return { error: "why: 1 to 400 characters (the reason is the point of the ask)." };
  const question = clip(payload?.question, 300);
  if (question === null) return { error: "question: at most 300 characters." };
  const loopRef = typeof payload?.loopRef === "string" && payload.loopRef ? payload.loopRef : null;
  if (loopRef && !/^GL-\d{3,}$/.test(loopRef)) return { error: "loopRef must look like GL-001." };
  const dueOn = typeof payload?.dueOn === "string" && payload.dueOn ? payload.dueOn : null;
  if (dueOn && !DATE.test(dueOn)) return { error: "dueOn must be YYYY-MM-DD." };
  return { ask: { title, body, why, question, loopRef, dueOn } };
}

/** The ask to show: the newest active, unanswered one whose deadline has not passed. */
export function pickOpenAsk<T extends Pick<AskRow, "is_active" | "answered_at" | "due_on" | "created_at">>(rows: T[], now: Date): T | null {
  const today = now.toISOString().slice(0, 10);
  return [...rows]
    .filter((row) => row.is_active && !row.answered_at && (!row.due_on || row.due_on >= today))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

export function toView(row: AskRow): AskView {
  return { id: row.id, title: row.title, body: row.body, why: row.why, question: row.question, dueOn: row.due_on };
}

/** Push text for a new ask. */
export function askPushText(title: string): { title: string; body: string } {
  return { title: "Дело от координатора", body: title.length > 120 ? `${title.slice(0, 117)}…` : title };
}

export const ASK_DEEP_LINK = "/?view=home";
