/**
 * «Лента мечты» (Evgen, 2026-12-09): the first thing a new person sees is a TikTok-like deck of beautiful
 * wishes. Swipe right = «мне нравится» (saved as a private wish), left = «не моё». After five likes Nova
 * shows the collection, the person picks where to start and Nova builds an honest route in the chat.
 * Pure and standalone so tests can import it.
 */

type Text = { ru: string; en: string };

export type DreamCard = {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  category: string | null;
  cost: string | null;
};

export const DREAM_GOAL = 5;
export const DREAM_STORAGE = { done: "oa.dreamFeed.done", flag: "oa.dreamFeed" } as const;

type RawRecommended = { id?: unknown; title?: unknown; description?: unknown; image_url?: unknown; category?: unknown; estimated_cost?: unknown; difficulty_level?: unknown };

function localized(value: unknown, locale: string): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const map = value as Record<string, unknown>;
    const text = map[locale] ?? map.en ?? map.ru;
    return typeof text === "string" ? text : "";
  }
  return "";
}

/** Recommended wishes → cards with a picture, spread so two cards of one category rarely follow each other. */
export function dreamDeck(rows: RawRecommended[], locale: string): DreamCard[] {
  const cards = rows
    .map((row) => ({
      id: typeof row.id === "string" ? row.id : "",
      title: localized(row.title, locale).trim(),
      description: localized(row.description, locale).trim(),
      imageUrl: typeof row.image_url === "string" && /^https:\/\//.test(row.image_url) ? row.image_url : null,
      category: typeof row.category === "string" ? row.category : null,
      cost: typeof row.estimated_cost === "string" && row.estimated_cost.trim() ? row.estimated_cost.trim() : null,
      level: typeof row.difficulty_level === "number" ? row.difficulty_level : 99
    }))
    .filter((card) => card.id && card.title && card.imageUrl);
  // Lighter, closer dreams first: they feel reachable, then the big ones.
  cards.sort((a, b) => a.level - b.level);
  const out: DreamCard[] = [];
  const pool = [...cards];
  while (pool.length) {
    const last = out[out.length - 1]?.category;
    const index = pool.findIndex((card) => card.category !== last);
    const [card] = pool.splice(index < 0 ? 0 : index, 1);
    const { level: _level, ...rest } = card;
    void _level;
    out.push(rest);
  }
  return out;
}

/** The mini path sphere behind a wish category, for the first quest's motives. */
export function dreamSphere(category: string | null): string {
  const key = (category ?? "").toLowerCase();
  if (["finance", "items"].includes(key)) return "money";
  if (["business", "creativity"].includes(key)) return "business";
  if (key === "career") return "career";
  if (key === "education") return "learning";
  if (["health", "sports", "self"].includes(key)) return "health";
  if (key === "relations") return "relations";
  if (["travel", "experience"].includes(key)) return "experience";
  if (key === "home") return "purchases";
  return "experience";
}

/** The ready message for the Nova chat once the person picks where to start; they still press Send. */
export function dreamRoutePrompt(title: string, others: string[], locale: string): string {
  const rest = others.filter((item) => item !== title).slice(0, 4);
  if (locale === "ru") {
    return `Я выбрал(а) желание «${title}».${rest.length ? ` Ещё мне откликнулось: ${rest.map((item) => `«${item}»`).join(", ")}.` : ""} Помоги мне его исполнить: дай честный маршрут из 3 шагов с примерной ценой и сроком, что из этого можно получить через Open Abundance, и первый шаг на сегодня минут на 5.`;
  }
  return `I picked the wish "${title}".${rest.length ? ` These also spoke to me: ${rest.map((item) => `"${item}"`).join(", ")}.` : ""} Help me make it happen: an honest 3-step route with a rough price and time, what Open Abundance can help with, and a first 5-minute step for today.`;
}

export function dreamFeedEnabled(search: string, read: (key: string) => string | null, write: (key: string, value: string) => void): boolean {
  const flag = new URLSearchParams(search).get("dreams");
  if (flag === "0" || flag === "1") write(DREAM_STORAGE.flag, flag);
  return (flag ?? read(DREAM_STORAGE.flag)) !== "0";
}

const UI: Record<"ru" | "en", Record<string, string>> = {
  ru: {
    introTitle: "Собери 5 желаний",
    introText: "ИИ поможет их исполнить. Листай красивые моменты жизни и выбирай свои.",
    left: "Влево — не моё",
    right: "Вправо — мне нравится",
    start: "Начать",
    nope: "Не моё",
    like: "Мне нравится",
    progress: "{n} из 5",
    finaleTitle: "Твои желания собраны",
    finaleSay: "Вот что тебе откликнулось. Я помогу пройти к любому из них шаг за шагом. С какого начнём?",
    finaleFew: "Пока выбрано {n}. Можно начать с любого, остальные добавишь позже.",
    pick: "Начать с этого",
    more: "Листать ещё",
    empty: "Карточки закончились",
    saving: "Сохраняю…",
    close: "Закрыть",
    novaLabel: "ИИ · Нова",
    error: "Не получилось сохранить, попробуй ещё раз"
  },
  en: {
    introTitle: "Collect 5 wishes",
    introText: "AI will help make them happen. Swipe through beautiful moments of life and pick yours.",
    left: "Left — not mine",
    right: "Right — I like it",
    start: "Start",
    nope: "Not mine",
    like: "I like it",
    progress: "{n} of 5",
    finaleTitle: "Your wishes are collected",
    finaleSay: "Here is what spoke to you. I'll help you reach any of them step by step. Where do we start?",
    finaleFew: "{n} picked so far. Start with any of them, add more later.",
    pick: "Start with this",
    more: "Swipe more",
    empty: "No more cards",
    saving: "Saving…",
    close: "Close",
    novaLabel: "AI · Nova",
    error: "Couldn't save, please try again"
  }
};

export function dreamUi(key: string, locale: string, values: Record<string, string | number> = {}): string {
  const text = UI[locale === "ru" ? "ru" : "en"][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

export type { Text as DreamText };
