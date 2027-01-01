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
  /** How the result is checked without a person: null (a person checks), see TaskAutoCheck. Added 20270101130000. */
  auto_check?: TaskAutoCheck | null;
  /** Tasks whose rewards share one weekly budget (oa_task_budgets), such as "people". */
  task_group?: string | null;
};
/**
 * social_post: a link to a public post of the person's own account (from «Мои соцсети») that carries their OA code.
 * referral_active: someone who came by the person's link did their first task this week (paid by the referral program,
 * so the task itself carries no reward).
 */
export type TaskAutoCheck = "social_post" | "referral_active";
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
  /** How the result is checked automatically, if it is. */
  autoCheck: TaskAutoCheck | null;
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

// --- People tasks (2027-01-01): tasks where people and their own accounts are needed -----------------------------

export const PEOPLE_TASK_GROUP = "people";
/** Used when oa_task_budgets has no row for the group. The founder can change the row at any time. */
export const DEFAULT_WEEKLY_BUDGET = 20;

export function autoCheckOf(value: unknown): TaskAutoCheck | null {
  return value === "social_post" || value === "referral_active" ? value : null;
}

export type PostPlatform = "tiktok" | "x" | "telegram" | "youtube";

/** The network of a pasted post link, by its host only; anything else is not a post we can read. */
export function postPlatformOf(raw: unknown): PostPlatform | null {
  const text = typeof raw === "string" ? raw.trim().match(/(?:https?:\/\/)?[^\s]+\.[a-z]{2,}\/[^\s]*/i)?.[0] ?? "" : "";
  if (!text) return null;
  let host: string;
  try {
    host = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, "");
  } catch {
    return null;
  }
  if (host === "tiktok.com" || host === "vt.tiktok.com" || host === "vm.tiktok.com") return "tiktok";
  if (host === "x.com" || host === "twitter.com") return "x";
  if (host === "t.me" || host === "telegram.me") return "telegram";
  if (host === "youtube.com" || host === "youtu.be") return "youtube";
  return null;
}

/** The first link in a note, as typed. */
export function firstLinkOf(raw: unknown): string | null {
  return typeof raw === "string" ? raw.trim().match(/(?:https?:\/\/)?[^\s]+\.[a-z]{2,}\/[^\s]*/i)?.[0] ?? null : null;
}

/** What is left of the group's weekly budget after the rewards already paid in the last 7 days. */
export function budgetLeft(weeklyLimit: number, paidLast7Days: number): number {
  return Math.max(0, Math.round((weeklyLimit - paidLast7Days) * 100) / 100);
}

/** Whether a reward fits into what is left; a task with no reward always fits. */
export function fitsBudget(reward: number, left: number): boolean {
  return reward <= 0 || reward <= left + 1e-9;
}

export type AutoCheckFailure = "need_link" | "unsupported_network" | "need_account" | "bad_link" | "not_found" | "wrong_account" | "no_code" | "unreachable" | "used_post" | "no_active_referral";

const FAILURE_TEXT: Record<AutoCheckFailure, { ru: string; en: string }> = {
  need_link: { ru: "Вставь ссылку на свой пост.", en: "Paste a link to your post." },
  unsupported_network: { ru: "Проверяем посты в TikTok, X, YouTube и публичных каналах Telegram.", en: "We check posts on TikTok, X, YouTube and public Telegram channels." },
  need_account: { ru: "Сначала добавь этот аккаунт в Профиль → «Мои соцсети»: там твой код OA.", en: "First add this account in Profile → My social accounts: your OA code is there." },
  bad_link: { ru: "Это не ссылка на пост. Открой пост и скопируй его адрес.", en: "This is not a post link. Open the post and copy its address." },
  not_found: { ru: "Пост не открылся. Он публичный?", en: "The post did not open. Is it public?" },
  wrong_account: { ru: "Пост опубликован не с того аккаунта, что в «Мои соцсети».", en: "The post is from another account than the one in My social accounts." },
  no_code: { ru: "В тексте поста нет твоего кода OA. Добавь его в подпись и проверь снова.", en: "Your OA code is not in the post text. Add it to the caption and check again." },
  unreachable: { ru: "Сеть сейчас не ответила. Попробуй через пару минут.", en: "The network did not answer. Try again in a couple of minutes." },
  used_post: { ru: "Этот пост уже засчитан. Нужен новый.", en: "This post has already counted. A new one is needed." },
  no_active_referral: { ru: "Пока никто из пришедших по твоей ссылке не сделал первое задание на этой неделе.", en: "Nobody who came by your link has done a first task this week yet." }
};

export function autoCheckFailureText(reason: AutoCheckFailure, locale: string): string {
  return FAILURE_TEXT[reason][locale === "ru" ? "ru" : "en"];
}
