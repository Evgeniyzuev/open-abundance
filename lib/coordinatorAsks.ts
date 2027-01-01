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
  steps?: AskStep[] | null;
  step_index?: number | null;
};

/** One action of a step plan: what to do, an optional link to open and an optional text to copy. */
export type AskStep = { title: string; text: string; link: string | null; copy: string };
export const ASK_STEPS_MAX = 30;

export type AskView = Pick<AskRow, "id" | "title" | "body" | "why" | "question"> & { dueOn: string | null; steps: AskStep[] | null; stepIndex: number };
export type NewAsk = { title: string; body: string; why: string; question: string; loopRef: string | null; dueOn: string | null; steps: AskStep[] | null };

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
  let steps: AskStep[] | null = null;
  if (payload?.steps !== undefined && payload?.steps !== null) {
    const parsed = normalizeSteps(payload.steps);
    if ("error" in parsed) return parsed;
    steps = parsed.steps;
  }
  return { ask: { title, body, why, question, loopRef, dueOn, steps } };
}

/** Only https links: they open outside the app and must not run anything. */
export function safeLink(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && value.trim().length <= 500 ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Validates a step plan: 1 to ASK_STEPS_MAX steps, each with a title, optional text, https link and text to copy. */
export function normalizeSteps(value: unknown): { steps: AskStep[] } | { error: string } {
  if (!Array.isArray(value) || value.length < 1 || value.length > ASK_STEPS_MAX) return { error: `steps: 1 to ${ASK_STEPS_MAX} steps.` };
  const steps: AskStep[] = [];
  for (const [index, raw] of value.entries()) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const title = clip(item.title, 140);
    if (!title || title.length < 3) return { error: `steps[${index}].title: 3 to 140 characters.` };
    const text = clip(item.text, 1200);
    if (text === null) return { error: `steps[${index}].text: at most 1200 characters.` };
    const copy = clip(item.copy, 3000);
    if (copy === null) return { error: `steps[${index}].copy: at most 3000 characters.` };
    const link = item.link === undefined || item.link === null || item.link === "" ? null : safeLink(item.link);
    if (item.link && !link) return { error: `steps[${index}].link must be an https URL up to 500 characters.` };
    steps.push({ title, text, link, copy });
  }
  return { steps };
}

/** The step the card shows: how many steps are passed, kept inside the plan. */
export function clampStepIndex(value: unknown, total: number): number {
  const index = Math.floor(Number(value));
  if (!Number.isFinite(index) || index < 0) return 0;
  return Math.min(index, total);
}

export function isStepPlan(row: Pick<AskRow, "steps">): boolean {
  return Array.isArray(row.steps) && row.steps.length > 0;
}

/** The ask to show: the newest active, unanswered one whose deadline has not passed. */
export function pickOpenAsk<T extends Pick<AskRow, "is_active" | "answered_at" | "due_on" | "created_at">>(rows: T[], now: Date): T | null {
  const today = now.toISOString().slice(0, 10);
  return [...rows]
    .filter((row) => row.is_active && !row.answered_at && (!row.due_on || row.due_on >= today))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

export function toView(row: AskRow): AskView {
  const steps = isStepPlan(row) ? (row.steps as AskStep[]) : null;
  return { id: row.id, title: row.title, body: row.body, why: row.why, question: row.question, dueOn: row.due_on, steps, stepIndex: steps ? clampStepIndex(row.step_index, steps.length) : 0 };
}

/** Push text for a new ask. */
export function askPushText(title: string): { title: string; body: string } {
  return { title: "Дело от координатора", body: title.length > 120 ? `${title.slice(0, 117)}…` : title };
}

export const ASK_DEEP_LINK = "/?view=home";
