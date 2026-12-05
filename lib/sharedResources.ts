// «Что у меня простаивает»: a person's idle things, time, skills, space and rides, offered to give, lend, sell or swap
// (docs/SETTLEMENT_LAYER_AND_RESILIENCE.md 2.3). Others see the title, kind and mode only, never the owner's name.
import { hasContacts } from "./novaRequests.ts";

export const RESOURCE_KINDS = ["thing", "time", "skill", "space", "ride"] as const;
export const RESOURCE_MODES = ["gift", "lend", "sell", "swap"] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];
export type ResourceMode = (typeof RESOURCE_MODES)[number];

export const MAX_OWN_RESOURCES = 20;
export const MAX_SHOWN_RESOURCES = 12;
export const RESOURCE_TITLE_MAX = 80;

export type ResourceRow = { id: string; user_id: string; title: string; kind: string; mode: string; status: string; created_at: string };
export type ResourceView = { id: string; title: string; kind: ResourceKind; mode: ResourceMode; status: string };

export const isResourceKind = (value: unknown): value is ResourceKind => typeof value === "string" && (RESOURCE_KINDS as readonly string[]).includes(value);
export const isResourceMode = (value: unknown): value is ResourceMode => typeof value === "string" && (RESOURCE_MODES as readonly string[]).includes(value);

/** A short title without contacts or links: people talk only after both agree, like any Nova request. */
export function parseResourceTitle(value: unknown): { title: string } | { problem: "length" | "contacts" } {
  const title = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (title.length < 2 || title.length > RESOURCE_TITLE_MAX) return { problem: "length" };
  if (hasContacts(title)) return { problem: "contacts" };
  return { title };
}

export function viewResource(row: ResourceRow): ResourceView {
  return { id: row.id, title: row.title, kind: row.kind as ResourceKind, mode: row.mode as ResourceMode, status: row.status };
}

/**
 * What other members offer, for one viewer: active, from people who agreed to introductions, not the viewer's own,
 * the least asked first and then the newest, one item per owner per screen so a single person does not fill the list.
 */
export function pickOthersResources(rows: ResourceRow[], input: { viewerId: string; consented: Set<string>; excluded?: (userId: string) => boolean; limit?: number }): ResourceView[] {
  const seenOwners = new Set<string>();
  const picked: ResourceView[] = [];
  const sorted = [...rows]
    .filter((row) => row.status === "active" && row.user_id !== input.viewerId && input.consented.has(row.user_id) && !input.excluded?.(row.user_id))
    .sort((a, b) => Number((a as { asked_count?: number }).asked_count ?? 0) - Number((b as { asked_count?: number }).asked_count ?? 0) || Date.parse(b.created_at) - Date.parse(a.created_at));
  for (const row of sorted) {
    if (seenOwners.has(row.user_id)) continue;
    seenOwners.add(row.user_id);
    picked.push(viewResource(row));
    if (picked.length >= (input.limit ?? MAX_SHOWN_RESOURCES)) break;
  }
  return picked;
}

const UI = {
  en: {
    label: "Idle at home",
    title: "What do you have that sits idle?",
    lead: "A drill, a tent, a free evening, a spare seat in the car, a skill. Offer it to members: give, lend, sell or swap. Others see only the item, not your name.",
    placeholder: "For example: drill, 2 evenings a week, room for a guest",
    add: "Add",
    pause: "Pause",
    resume: "Resume",
    done: "Given / done",
    paused: "paused",
    othersTitle: "Members offer",
    othersEmpty: "Nothing yet. Add your own: the first offers start the exchange.",
    ask: "Ask through Nova",
    asked: "Nova asked the owner. The answer will appear in «Request through Nova».",
    askText: "May I ask for: «{title}» ({mode})?",
    consent: "Others see your items only after you allow Nova introductions in «Can help / need help» above.",
    errorContacts: "Remove contacts and links: people talk after both agree.",
    errorLength: "2 to 80 characters.",
    errorLimit: "Up to 20 items. Mark something as given first.",
    error: "Could not save. Try again.",
    kind: { thing: "Thing", time: "Time", skill: "Skill", space: "Space", ride: "Ride" },
    mode: { gift: "give", lend: "lend", sell: "sell", swap: "swap" }
  },
  ru: {
    label: "Простаивает",
    title: "Что у тебя простаивает?",
    lead: "Дрель, палатка, свободный вечер, место в машине, навык. Предложи участникам: подарить, одолжить, продать или обменять. Другие видят только вещь, без твоего имени.",
    placeholder: "Например: дрель, 2 вечера в неделю, комната для гостя",
    add: "Добавить",
    pause: "Пауза",
    resume: "Вернуть",
    done: "Отдал / готово",
    paused: "на паузе",
    othersTitle: "Участники предлагают",
    othersEmpty: "Пока пусто. Добавь своё: первые предложения запускают обмен.",
    ask: "Попросить через Нову",
    asked: "Нова спросила владельца. Ответ появится в «Просьба через Нову».",
    askText: "Можно попросить: «{title}» ({mode})?",
    consent: "Другие увидят твои вещи, когда ты разрешишь Нове знакомить в блоке «Могу / Нужно» выше.",
    errorContacts: "Убери контакты и ссылки: общаться можно после согласия обоих.",
    errorLength: "От 2 до 80 символов.",
    errorLimit: "Не больше 20. Сначала отметь что-то как отданное.",
    error: "Не сохранилось. Попробуй ещё раз.",
    kind: { thing: "Вещь", time: "Время", skill: "Навык", space: "Место", ride: "Поездка" },
    mode: { gift: "подарить", lend: "одолжить", sell: "продать", swap: "обменять" }
  }
} as const;

export function resourcesUi(locale: string) {
  return UI[locale === "ru" ? "ru" : "en"];
}
