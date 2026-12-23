// «Задачи проекта» (founder 2026-12-02, docs/COORDINATION_LAYER_PLAN.md): pure rules shared by the API, the board in
// «Создавать» and scripts/verify-project-tasks-contract.mjs.

export type TaskSchedule = "daily" | "weekly" | "once";
export type TaskAudience = "open" | "operator";
export type TaskRow = {
  id: string;
  title: { ru?: string; en?: string };
  body: { ru?: string; en?: string };
  audience: TaskAudience;
  schedule: TaskSchedule;
  due_on: string | null;
  min_level: number;
  skill_tag: string | null;
  core_reward: number;
  wallet_reward: number;
  needs_review: boolean;
  sort_order: number;
};
export type RunStatus = "submitted" | "approved" | "rejected";
export type TaskView = {
  id: string;
  title: string;
  body: string;
  audience: TaskAudience;
  schedule: TaskSchedule;
  dueOn: string | null;
  coreReward: number;
  walletReward: number;
  /** This period's state for the viewer: nothing sent yet, sent and waiting, approved or rejected. */
  status: RunStatus | "todo";
  /** Why the viewer cannot take it yet, if so. */
  locked: { level: number } | { skill: string } | null;
  /** Where the task is done: "operator" (operator console), "screen:<main>.<sub>", an app path or an https link. */
  link: string | null;
};

/** Where the starting tasks are done. A task can set its own place as body.link (jsonb, no migration needed). */
const DEFAULT_TASK_LINKS: Record<string, string> = {
  "d2a0c0de-0000-4000-8000-000000000001": "operator",
  "d2a0c0de-0000-4000-8000-000000000004": "https://multisig.ton.org",
  "d2a0c0de-0000-4000-8000-000000000011": "screen:people.create",
  "d2a0c0de-0000-4000-8000-000000000012": "screen:people.create",
  "d2a0c0de-0000-4000-8000-000000000013": "screen:people.create",
  "d2a0c0de-0000-4000-8000-000000000014": "/guide"
};

/** Only the forms the app knows how to open; anything else is dropped. */
export function taskLink(task: { id: string; body?: unknown }): string | null {
  const own = (task.body as { link?: unknown } | null)?.link;
  const link = typeof own === "string" ? own.trim() : DEFAULT_TASK_LINKS[task.id] ?? "";
  if (link === "operator" || /^screen:[a-z]+\.[a-z]+$/.test(link) || /^\/(?!\/)/.test(link) || /^https:\/\//.test(link)) return link;
  return null;
}

export const NOTE_MAX_CHARS = 1000;

/** ISO week of a UTC date, like 2026-W49. */
export function isoWeek(date: Date): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((day.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The period a run belongs to: one run per person per period. */
export function periodFor(schedule: TaskSchedule, now: Date): string {
  if (schedule === "daily") return now.toISOString().slice(0, 10);
  if (schedule === "weekly") return isoWeek(now);
  return "once";
}

/** Whether the person sees the task at all: operator tasks only for operators, and nothing after its deadline. */
export function isVisible(task: Pick<TaskRow, "audience" | "due_on">, viewer: { operator: boolean }, now: Date): boolean {
  if (task.audience === "operator" && !viewer.operator) return false;
  if (task.due_on && task.due_on < now.toISOString().slice(0, 10)) return false;
  return true;
}

/** What keeps the person from taking an open task: too low a Core level, or a missing «Могу» tag. */
export function lockFor(task: Pick<TaskRow, "min_level" | "skill_tag">, viewer: { level: number; offers: string[] }): TaskView["locked"] {
  if (viewer.level < task.min_level) return { level: task.min_level };
  if (task.skill_tag && !viewer.offers.includes(task.skill_tag)) return { skill: task.skill_tag };
  return null;
}

export function cleanNote(value: unknown): string | null {
  const text = typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
  return text.length <= NOTE_MAX_CHARS ? text : null;
}

/** Order on the board: the viewer's own operator tasks first, then by deadline, then by the set order. */
export function sortTasks<T extends { audience: TaskAudience; due_on: string | null; sort_order: number }>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) =>
    (a.audience === "operator" ? 0 : 1) - (b.audience === "operator" ? 0 : 1)
    || (a.due_on ?? "9999") .localeCompare(b.due_on ?? "9999")
    || a.sort_order - b.sort_order);
}
