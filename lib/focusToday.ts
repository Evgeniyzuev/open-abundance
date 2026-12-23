// «Фокус на сегодня» (founder 2026-12-02): one necessary thing on the screen at a time, everything else put away in
// «шкаф» (the usual app, one tap away). Pure rules shared by components/FocusToday.tsx and
// scripts/verify-focus-today-contract.mjs.

export type FocusKind = "ops" | "own" | "path" | "open" | "chest";

export type FocusItem = {
  /** Stable for the day: `${kind}:${ref}`. */
  id: string;
  kind: FocusKind;
  ref: string;
  title: string;
  body?: string;
  reward?: string;
  /** "done": marked here; "open": only done on its own screen (a strict-streak task, the chest); "note": done with a short note. */
  action: "done" | "open" | "note";
  /** «Перейти к задаче»: the place where it is done, shown above «Сделал» and «Позже». */
  go?: FocusGo;
};

export type FocusGo = { to: "task" | "step" | "chest" } | { to: "link"; link: string };

export type FocusDay = { day: string; done: string[]; later: string[]; pathStart?: string | null };

export const FOCUS_STORAGE = { day: "oa.focus.day", streak: "oa.focus.streak", autoOpened: "oa.focus.autoOpened", auto: "oa.focus.auto" } as const;
export const OPEN_FOCUS_EVENT = "oa:open-focus";
const KIND_ORDER: Record<FocusKind, number> = { ops: 0, own: 1, path: 2, open: 3, chest: 4 };
/** More than this is not a focus: the rest waits in the cupboard. */
export const FOCUS_MAX = 5;

export function emptyDay(day: string): FocusDay {
  return { day, done: [], later: [] };
}

/** Yesterday's state is not carried over: each day starts clean. */
export function readDay(raw: string | null, day: string): FocusDay {
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<FocusDay>) : null;
    if (!parsed || parsed.day !== day) return emptyDay(day);
    return { day, done: Array.isArray(parsed.done) ? parsed.done.map(String) : [], later: Array.isArray(parsed.later) ? parsed.later.map(String) : [], pathStart: parsed.pathStart ?? null };
  } catch {
    return emptyDay(day);
  }
}

/**
 * Today's queue: operator routine first, then own tasks for today, the next step of the path, one open task and the
 * chest as the sweet end. «Позже» moves an item behind the others; done items leave the queue. At most FOCUS_MAX.
 */
export function buildQueue(items: FocusItem[], state: FocusDay): { queue: FocusItem[]; done: number; total: number } {
  const seen = new Set<string>();
  const unique = items.filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
  const sorted = [...unique].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]).slice(0, FOCUS_MAX);
  const done = new Set(state.done);
  const left = sorted.filter((item) => !done.has(item.id));
  const laterRank = (item: FocusItem) => state.later.indexOf(item.id);
  const queue = [...left].sort((a, b) => laterRank(a) - laterRank(b));
  // Items that were in today's list and are done count toward the progress even when they are no longer offered.
  const doneCount = state.done.length;
  return { queue, done: doneCount, total: doneCount + queue.length };
}

export function markDone(state: FocusDay, id: string): FocusDay {
  return state.done.includes(id) ? state : { ...state, done: [...state.done, id], later: state.later.filter((item) => item !== id) };
}

export function markLater(state: FocusDay, id: string): FocusDay {
  return { ...state, later: [...state.later.filter((item) => item !== id), id] };
}

/** Days in a row with at least one focus item done, ending today or yesterday. `days` are local YYYY-MM-DD keys. */
export function focusStreak(days: string[], today: string): number {
  const set = new Set(days);
  const shift = (day: string, by: number) => {
    const [y, m, d] = day.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d + by));
    return date.toISOString().slice(0, 10);
  };
  let cursor = set.has(today) ? today : shift(today, -1);
  let count = 0;
  while (set.has(cursor)) { count += 1; cursor = shift(cursor, -1); }
  return count;
}

/** Keeps the streak list short: the last 60 days are enough to count a streak. */
export function addStreakDay(days: string[], today: string): string[] {
  return days.includes(today) ? days : [...days, today].sort().slice(-60);
}

const UI = {
  ru: {
    open: "Фокус", openCount: "Фокус · {n}", title: "Сегодня", of: "{n} из {m}", done: "Сделал", later: "Позже", go: "Перейти к задаче",
    send: "Отправить", notePlaceholder: "Коротко: что сделал или ссылка", cupboard: "Всё остальное", cupboardHint: "Приложение никуда не делось: всё лежит на своих местах.",
    "kind.ops": "Твоя задача", "kind.own": "Задача на сегодня", "kind.path": "Следующий шаг пути", "kind.open": "Задача для проекта", "kind.chest": "Сундук дня",
    allDone: "На сегодня всё", allDoneLead: "Главное сделано. Остальное подождёт в шкафу.", streak: "{n} дн. подряд", evening: "Вечером: лента дел",
    empty: "На сегодня нет срочных дел", emptyLead: "Можно выбрать следующий шаг пути или просто отдохнуть.", pickStep: "Выбрать шаг", autoOff: "Не открывать сам", autoOn: "Открывать сам утром",
    chestTitle: "Открыть сундук", error: "Не получилось, попробуй ещё раз", swipeHint: "Смахни влево, чтобы отложить", close: "Закрыть"
  },
  en: {
    open: "Focus", openCount: "Focus · {n}", title: "Today", of: "{n} of {m}", done: "Done", later: "Later", go: "Go to the task",
    send: "Send", notePlaceholder: "Briefly: what you did, or a link", cupboard: "Everything else", cupboardHint: "Nothing is gone: everything is in its place.",
    "kind.ops": "Your task", "kind.own": "Task for today", "kind.path": "Next step of the path", "kind.open": "Task for the project", "kind.chest": "Chest of the day",
    allDone: "That's it for today", allDoneLead: "The main thing is done. The rest waits in the cupboard.", streak: "{n} days in a row", evening: "Tonight: the things feed",
    empty: "Nothing urgent today", emptyLead: "Pick the next step of the path, or just rest.", pickStep: "Pick a step", autoOff: "Don't open by itself", autoOn: "Open by itself in the morning",
    chestTitle: "Open the chest", error: "That didn't work, try again", swipeHint: "Swipe left to put it off", close: "Close"
  }
} as const;
export type FocusUiKey = keyof typeof UI.ru;

export function focusUi(key: FocusUiKey, locale: string, values: Record<string, string | number> = {}): string {
  const text: string = UI[locale === "ru" ? "ru" : "en"][key];
  return Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text);
}
