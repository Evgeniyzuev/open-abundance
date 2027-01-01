// «Лента дел» (founder 2026-12-15, docs/TASK_FEED_PLAN.md): an evening feed that is mostly for watching, where every
// few cards one is a small thing to try whose start sits inside the card, «хочу» opens a chain of 1-2 minute steps,
// and the last card is a question to take along. Pure rules shared by components/TaskFeed.tsx and
// scripts/verify-task-feed-contract.mjs.

import type { InterestTopic } from "./interestProfile.ts";

export type FeedMode = "watch" | "try" | "think" | "recall";
export type FeedStart =
  | { type: "note"; prefill: string; placeholder: string }
  | { type: "timer"; seconds: number }
  | { type: "choice"; options: string[] };

export type FeedCard = {
  /** Stable: `${kind}:${ref}`. */
  id: string;
  mode: FeedMode;
  /** For «Не моё» / «Ещё такого»: the person tunes kinds, not single cards. */
  kind: "post" | "wish" | "idea" | "pair" | "chain" | "project" | "practice" | "think" | "recall" | "step";
  ref: string;
  title: string;
  body?: string;
  image?: string | null;
  author?: string | null;
  reward?: string;
  /** A line about the person's own data that makes the card theirs. */
  hook?: string;
  /** The first move, already open on the card. */
  start?: FeedStart;
  /** «Хочу» opens these steps as the next cards. */
  chain?: string;
  /** Long text that opens after a short pause only when the person's own promise is done. */
  gateable?: boolean;
  /** Life sphere of the card: what the person does with it teaches lib/interestProfile.ts what interests them. */
  topic?: InterestTopic;
};

export type FeedPrefs = { watchPerTry: number; notMine: string[]; more: string[] };
export type Promise_ = { id: string; title: string; taskId: string; day: string; /** The wish it leads to, so a kept promise is matched to the one made. */ wish?: string };
export type FeedState = {
  /** Cards seen recently (ids), so the next evening starts with something new. */
  seen: string[];
  /** Things the person took for later («полка»). */
  later: string[];
  /** Promises made in the feed: an own task the gate asks to finish first. */
  promises: Promise_[];
  /** Yesterday's question to take along, asked back the next day. */
  think: { day: string; question: string; answered: boolean } | null;
};

export const FEED_STORAGE = { prefs: "oa.taskFeed.prefs", state: "oa.taskFeed.state" } as const;
export const OPEN_TASK_FEED_EVENT = "oa:open-task-feed";
/** The day the feed was last opened: the Path card (components/InterestNudge.tsx) stops inviting once it's today. */
export const FEED_OPENED_STORAGE = "oa.taskFeed.openedDay";
export const FEED_LENGTH = 20;
export const GATE_DELAY_MS = 1000;
const WATCH_PER_TRY_MIN = 1;
const WATCH_PER_TRY_MAX = 6;

export function defaultPrefs(): FeedPrefs {
  return { watchPerTry: 3, notMine: [], more: [] };
}

export function readPrefs(raw: string | null): FeedPrefs {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<FeedPrefs>) : null;
    const base = defaultPrefs();
    if (!value) return base;
    const n = Number(value.watchPerTry);
    return {
      watchPerTry: Number.isFinite(n) ? Math.min(WATCH_PER_TRY_MAX, Math.max(WATCH_PER_TRY_MIN, Math.round(n))) : base.watchPerTry,
      notMine: Array.isArray(value.notMine) ? value.notMine.map(String).slice(-20) : [],
      more: Array.isArray(value.more) ? value.more.map(String).slice(-20) : []
    };
  } catch {
    return defaultPrefs();
  }
}

export function emptyState(): FeedState {
  return { seen: [], later: [], promises: [], think: null };
}

export function readState(raw: string | null): FeedState {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<FeedState>) : null;
    if (!value) return emptyState();
    const promises = Array.isArray(value.promises)
      ? value.promises.filter((item): item is Promise_ => Boolean(item && typeof item.id === "string" && typeof item.taskId === "string" && typeof item.title === "string" && typeof item.day === "string")).slice(-10)
      : [];
    const think = value.think && typeof value.think.question === "string" && typeof value.think.day === "string"
      ? { day: value.think.day, question: value.think.question, answered: value.think.answered === true }
      : null;
    return { seen: Array.isArray(value.seen) ? value.seen.map(String).slice(-300) : [], later: Array.isArray(value.later) ? value.later.map(String).slice(-30) : [], promises, think };
  } catch {
    return emptyState();
  }
}

/** «Не моё» and «Ещё такого» are about kinds: one cancels the other. */
export function tuneKind(prefs: FeedPrefs, kind: string, how: "notMine" | "more"): FeedPrefs {
  const other = how === "notMine" ? "more" : "notMine";
  return { ...prefs, [how]: Array.from(new Set([...prefs[how], kind])), [other]: prefs[other].filter((item) => item !== kind) };
}

/**
 * The evening: yesterday's question first (if any), then two watch cards so the start costs nothing, then
 * `watchPerTry` watch cards for every try card, and one question to take along as the last card. Kinds marked «Не моё»
 * (try kinds only, with a reason) are left out unless nothing else is left; «Ещё такого» kinds go first within their mode; unseen before seen.
 */
export function buildFeed(cards: FeedCard[], prefs: FeedPrefs, state: FeedState, think: FeedCard | null, recall: FeedCard | null, length = FEED_LENGTH): FeedCard[] {
  const unique = new Map<string, FeedCard>();
  for (const card of cards) if (!unique.has(card.id)) unique.set(card.id, card);
  const all = [...unique.values()];
  const allowed = all.filter((card) => !prefs.notMine.includes(card.kind));
  const pool = allowed.length ? allowed : all;
  const seen = new Set(state.seen);
  const rank = (card: FeedCard) => (prefs.more.includes(card.kind) ? 0 : 2) + (seen.has(card.id) ? 1 : 0);
  const byRank = (list: FeedCard[]) => list.map((card, index) => ({ card, index })).sort((a, b) => rank(a.card) - rank(b.card) || a.index - b.index).map((item) => item.card);
  const watch = byRank(pool.filter((card) => card.mode === "watch"));
  const tries = byRank(pool.filter((card) => card.mode === "try"));
  const out: FeedCard[] = [];
  if (recall) out.push(recall);
  const room = Math.max(0, length - out.length - (think ? 1 : 0));
  let sinceTry = 0;
  let lead = 2;
  let placed = 0;
  while (out.length - (recall ? 1 : 0) < room && (watch.length || tries.length)) {
    const wantTry = lead <= 0 && (placed === 0 || sinceTry >= prefs.watchPerTry);
    if ((wantTry && tries.length) || !watch.length) {
      out.push(tries.shift() as FeedCard);
      sinceTry = 0;
      placed += 1;
    } else {
      // Variety: not more than two watch cards of one kind in a row while another kind is waiting.
      const recent = out.filter((card) => card.mode === "watch").slice(-2).map((card) => card.kind);
      const stuck = recent.length === 2 && recent[0] === recent[1] ? recent[0] : null;
      const pick = stuck ? Math.max(0, watch.findIndex((card) => card.kind !== stuck)) : 0;
      out.push(watch.splice(pick, 1)[0]);
      sinceTry += 1;
      lead -= 1;
    }
  }
  if (think) out.push(think);
  return out;
}

/** The promise the gate asks to keep first: the oldest one made in the feed and due by today. */
export function pendingPromise(state: FeedState, today: string, doneTaskIds: string[]): Promise_ | null {
  return state.promises.find((item) => item.day <= today && !doneTaskIds.includes(item.taskId)) ?? null;
}

export function keepPromise(state: FeedState, taskId: string): FeedState {
  return { ...state, promises: state.promises.filter((item) => item.taskId !== taskId) };
}

export function addPromise(state: FeedState, promise: Promise_): FeedState {
  return { ...state, promises: [...state.promises.filter((item) => item.taskId !== promise.taskId), promise].slice(-10) };
}

export function markSeen(state: FeedState, ids: string[]): FeedState {
  return { ...state, seen: Array.from(new Set([...state.seen, ...ids])).slice(-300) };
}

export function addLater(state: FeedState, id: string): FeedState {
  return { ...state, later: Array.from(new Set([...state.later, id])).slice(-30) };
}

/** Yesterday's (or older) unanswered question comes back once. */
export function recallFor(state: FeedState, today: string): string | null {
  return state.think && !state.think.answered && state.think.day < today ? state.think.question : null;
}

// ---------- Texts ----------

type Lang = "ru" | "en";
type Text = Record<Lang, string>;
const lang = (locale: string): Lang => (locale === "ru" ? "ru" : "en");

export type ChainStep = { title: Text; body?: Text; start: { type: "note"; prefill: Text; placeholder: Text } | { type: "timer"; seconds: number } | { type: "choice"; options: Text[] } };
export type ChainDef = { key: string; title: Text; body: Text; steps: ChainStep[]; /** Where the chain leads at the end, if anywhere. */ finish?: "market" | "create" | "nova" };

/** Small chains: each step takes 1-2 minutes, the whole chain 5 at most. «Хочу» on the card opens them. */
export const CHAINS: ChainDef[] = [
  {
    key: "ai-service",
    title: { ru: "Первая услуга с ИИ", en: "Your first AI-assisted service" },
    body: { ru: "ИИ делает черновик, ты проверяешь и отвечаешь за результат. Три шага по минуте.", en: "AI drafts, you check and own the result. Three one-minute steps." },
    steps: [
      { title: { ru: "Что тебе ближе?", en: "What suits you?" }, start: { type: "choice", options: [{ ru: "Тексты и посты", en: "Texts and posts" }, { ru: "Переводы", en: "Translations" }, { ru: "Карточки товаров", en: "Product cards" }, { ru: "Разбор документов", en: "Sorting out documents" }] } },
      { title: { ru: "Предложение в одну строку", en: "Your offer in one line" }, start: { type: "note", prefill: { ru: "Сделаю ", en: "I'll make " }, placeholder: { ru: "Сделаю … за … к …", en: "I'll make … for … by …" } } },
      { title: { ru: "Кому предложишь первым?", en: "Who will you offer it to first?" }, body: { ru: "Знакомый, чат, сосед по OA. Просто имя или место.", en: "A friend, a chat, someone in OA. Just a name or a place." }, start: { type: "note", prefill: { ru: "", en: "" }, placeholder: { ru: "Например: Оля из чата района", en: "E.g. Olya from the local chat" } } }
    ],
    finish: "market"
  },
  {
    key: "idle",
    title: { ru: "Что у тебя простаивает?", en: "What do you have lying idle?" },
    body: { ru: "Вещь, время или навык. Кому-то это прямо сейчас нужно.", en: "A thing, time or a skill. Someone needs it right now." },
    steps: [
      { title: { ru: "Одна вещь или навык", en: "One thing or skill" }, start: { type: "note", prefill: { ru: "У меня простаивает ", en: "I have idle " }, placeholder: { ru: "дрель, вечер субботы, английский…", en: "a drill, Saturday evening, English…" } } },
      { title: { ru: "Как готов поделиться?", en: "How would you share it?" }, start: { type: "choice", options: [{ ru: "Подарить", en: "Give" }, { ru: "Одолжить", en: "Lend" }, { ru: "Продать недорого", en: "Sell cheap" }, { ru: "Обменять", en: "Swap" }] } }
    ],
    finish: "create"
  },
  {
    key: "breath",
    title: { ru: "Минута тишины", en: "A minute of quiet" },
    body: { ru: "Вдох на 4, выдох на 6. Просто смотри на круг.", en: "Breathe in for 4, out for 6. Just watch the circle." },
    steps: [{ title: { ru: "Дыши вместе с кругом", en: "Breathe with the circle" }, start: { type: "timer", seconds: 60 } }]
  },
  {
    key: "thanks",
    title: { ru: "Одно спасибо", en: "One thank-you" },
    body: { ru: "Кому ты давно хотел сказать спасибо? Одна строка, отправишь сам.", en: "Who have you meant to thank for a while? One line, you send it yourself." },
    steps: [
      { title: { ru: "Кому и за что", en: "Whom and for what" }, start: { type: "note", prefill: { ru: "Спасибо тебе за ", en: "Thank you for " }, placeholder: { ru: "Спасибо тебе за …", en: "Thank you for …" } } }
    ],
    finish: "nova"
  }
];

/** Topic of each ready chain, for the interest profile. */
export const CHAIN_TOPIC: Record<string, InterestTopic> = { "ai-service": "business", idle: "purchases", breath: "health", thanks: "relations" };

/** The wish chain: the smallest step to a wish, then when — the answer becomes the person's own task (the promise). */
export function wishChain(title: string, step: string): ChainStep[] {
  return [
    { title: { ru: `Самый маленький шаг к «${title}»`, en: `The smallest step to "${title}"` }, start: { type: "note", prefill: { ru: step, en: step }, placeholder: { ru: "10 минут: …", en: "10 minutes: …" } } },
    { title: { ru: "Когда сделаешь?", en: "When will you do it?" }, body: { ru: "Шаг станет твоей задачей и появится в «Фокусе».", en: "The step becomes your task and shows up in Focus." }, start: { type: "choice", options: [{ ru: "Сейчас", en: "Now" }, { ru: "Сегодня вечером", en: "Tonight" }, { ru: "Завтра утром", en: "Tomorrow morning" }] } }
  ];
}

export function chainCard(chain: ChainDef, locale: string, hook?: string): FeedCard {
  const l = lang(locale);
  return { id: `chain:${chain.key}`, mode: "try", kind: chain.key === "breath" ? "practice" : "chain", ref: chain.key, title: chain.title[l], body: chain.body[l], chain: chain.key, hook, topic: CHAIN_TOPIC[chain.key] };
}

export function stepCards(chainKey: string, steps: ChainStep[], locale: string): FeedCard[] {
  const l = lang(locale);
  return steps.map((step, index) => ({
    id: `step:${chainKey}:${index}`,
    mode: "try",
    kind: "step",
    ref: `${chainKey}:${index}`,
    title: step.title[l],
    body: step.body?.[l],
    start: step.start.type === "note"
      ? { type: "note", prefill: step.start.prefill[l], placeholder: step.start.placeholder[l] }
      : step.start.type === "timer" ? { type: "timer", seconds: step.start.seconds } : { type: "choice", options: step.start.options.map((option) => option[l]) }
  }));
}

/** Questions to take along: the background mind works on them on a walk, in the shower, before sleep. */
export const THINK_QUESTIONS: Array<{ sphere: string; text: Text }> = [
  { sphere: "money", text: { ru: "Что из того, что ты умеешь, другие делают дольше или с трудом?", en: "What do you do easily that others find slow or hard?" } },
  { sphere: "business", text: { ru: "За что тебя чаще всего благодарят? Можно ли сделать из этого маленькое дело?", en: "What do people thank you for most? Could it become a small business?" } },
  { sphere: "career", text: { ru: "Какую работу ты делал бы, даже если бы за неё не платили?", en: "What work would you do even if nobody paid for it?" } },
  { sphere: "relations", text: { ru: "С кем тебе всегда легко? Что вы могли бы сделать вместе?", en: "Who is always easy to be with? What could you do together?" } },
  { sphere: "health", text: { ru: "Когда за последний месяц у тебя было больше всего сил? Что тогда было иначе?", en: "When did you have the most energy this month? What was different?" } },
  { sphere: "learning", text: { ru: "Чему ты научился бы за месяц, если бы ошибки ничего не стоили?", en: "What would you learn in a month if mistakes cost nothing?" } },
  { sphere: "experience", text: { ru: "Какой день из детства ты бы повторил? Что в нём было?", en: "Which childhood day would you live again? What was in it?" } },
  { sphere: "purchases", text: { ru: "Какая покупка за последний год сделала жизнь заметно лучше? Почему?", en: "Which purchase this year made life noticeably better? Why?" } },
  { sphere: "any", text: { ru: "Что бы ты делал завтра, если бы деньги были не нужны?", en: "What would you do tomorrow if money weren't needed?" } },
  { sphere: "any", text: { ru: "Какую одну вещь ты откладываешь, хотя она заняла бы 10 минут?", en: "What one thing do you keep putting off that would take 10 minutes?" } }
];

/** Tonight's question: one from the person's liked spheres when possible, a different one each day. */
export function thinkFor(spheres: string[], day: string, locale: string): string {
  const own = THINK_QUESTIONS.filter((item) => spheres.includes(item.sphere));
  const list = own.length ? [...own, ...THINK_QUESTIONS.filter((item) => item.sphere === "any")] : THINK_QUESTIONS;
  let hash = 0;
  for (const char of day) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return list[hash % list.length].text[lang(locale)];
}

/** Personal lines: the person's own choices make a card theirs. Never invented: only from what they marked. */
export function hookFor(card: Pick<FeedCard, "kind" | "ref">, ctx: { sphereLikes: Record<string, number>; obstacle: string | null; level: number }, locale: string): string | undefined {
  const ru = lang(locale) === "ru";
  const likes = (sphere: string) => ctx.sphereLikes[sphere] ?? 0;
  if (card.kind === "chain" && card.ref === "ai-service") {
    const n = likes("money") + likes("business") + likes("career");
    if (n > 0) return ru ? `Желаний про деньги и своё дело у тебя: ${n}. Это самый короткий путь к первым деньгам онлайн.` : `Your wishes about money and business: ${n}. This is the shortest way to first income online.`;
    if (ctx.obstacle === "money") return ru ? "Ты писал, что мешают деньги. Начни с того, что можно продать уже на этой неделе." : "You said money is in the way. Start with something you can sell this week.";
  }
  if (card.kind === "chain" && card.ref === "idle" && likes("purchases") > 0) {
    return ru ? `Желаний-покупок у тебя: ${likes("purchases")}. Отдав лишнее, легче получить нужное: Нова сводит пары каждый день.` : `Your purchase wishes: ${likes("purchases")}. Giving what you don't use makes it easier to get what you need: Nova pairs people daily.`;
  }
  if (card.kind === "practice" && likes("health") > 0) {
    return ru ? "Ты отметил здоровье среди своих желаний. Минута тишины — самый маленький шаг к нему." : "You marked health among your wishes. A quiet minute is the smallest step there.";
  }
  if (card.kind === "chain" && card.ref === "thanks" && likes("relations") > 0) {
    return ru ? "Ты отметил отношения среди желаний. Одно спасибо сближает быстрее, чем кажется." : "You marked relationships among your wishes. One thank-you brings people closer faster than it seems.";
  }
  return undefined;
}

/** The person's own task date for «Сейчас» / «Сегодня вечером» / «Завтра утром». */
export function promiseDay(choiceIndex: number, today: string): string {
  if (choiceIndex < 2) return today;
  const [y, m, d] = today.split("-").map(Number);
  const next = new Date(y, m - 1, d + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

const UI = {
  ru: {
    open: "Лента дел", title: "Лента дел", close: "Закрыть", want: "Хочу", notMine: "Не моё", more: "Ещё такого", later: "Позже",
    read: "Читать", start: "Начать", next: "Дальше", done: "Готово", skip: "Пропустить", send: "Отправить",
    watch: "Смотреть", try: "Попробовать", think: "Подумать", recall: "Вчерашний вопрос",
    thinkLead: "Не отвечай сейчас. Унеси с собой: на прогулку, в душ, перед сном. Завтра спрошу, что пришло в голову.",
    take: "Взять с собой", recallPlaceholder: "Что пришло в голову? Можно одно слово.",
    attempt: "Попытка засчитана", chainDone: "Цепочка пройдена", rate: "Как тебе?", comment: "Замечание или пожелание (по желанию)",
    end: "На сегодня всё", endLead: "Хватит листать. Возьми с собой один вопрос, остальное подождёт.", again: "Ещё",
    gateTitle: "Сначала твоё дело", gateLead: "Твоё обещание себе: «{title}». Закончи его, и продолжишь.", gateDone: "Сделал", gateLater: "Отложить на полку",
    reasons: "Почему?", "reason.boring": "Неинтересно", "reason.hard": "Сложно", "reason.time": "Нет времени", "reason.faith": "Не верю, что сработает",
    slider: "Смотреть ↔ делать", every: "Дело через каждые {n}", toMarket: "Выставить в Маркет", toCreate: "Отметить в «Создавать»", toNova: "Написать с Новой",
    promise: "Сделать: {step}", savedTask: "Добавил в твои задачи на {day}", pairGet: "У участника есть то, что ты ищешь", pairGive: "Твоё может помочь",
    ask: "Попросить через Нову", answer: "Ответить", project: "Задача для проекта", wishLevel: "Откроется на уровне {n}, у тебя {l}", ideaSaved: "Добавила в твои желания",
    timerLeft: "{s} с", error: "Не получилось, попробуй ещё раз", empty: "Пока пусто. Загляни позже.", loading: "Собираю ленту…", shelf: "На полке: {n}"
  },
  en: {
    open: "Things feed", title: "Things feed", close: "Close", want: "Want", notMine: "Not for me", more: "More like this", later: "Later",
    read: "Read", start: "Start", next: "Next", done: "Done", skip: "Skip", send: "Send",
    watch: "Watch", try: "Try", think: "Think", recall: "Yesterday's question",
    thinkLead: "Don't answer now. Take it along: on a walk, in the shower, before sleep. Tomorrow I'll ask what came up.",
    take: "Take it along", recallPlaceholder: "What came up? One word is fine.",
    attempt: "Attempt counted", chainDone: "Chain done", rate: "How was it?", comment: "A remark or a wish (optional)",
    end: "That's it for today", endLead: "Enough scrolling. Take one question along, the rest can wait.", again: "More",
    gateTitle: "Your thing first", gateLead: "Your promise to yourself: \"{title}\". Finish it and carry on.", gateDone: "Done", gateLater: "Put it on the shelf",
    reasons: "Why?", "reason.boring": "Not interesting", "reason.hard": "Too hard", "reason.time": "No time", "reason.faith": "Don't think it'll work",
    slider: "Watch ↔ do", every: "A thing every {n}", toMarket: "List it in Market", toCreate: "Add it in Create", toNova: "Write it with Nova",
    promise: "Do: {step}", savedTask: "Added to your tasks for {day}", pairGet: "A member has what you're looking for", pairGive: "Yours could help",
    ask: "Ask through Nova", answer: "Answer", project: "Task for the project", wishLevel: "Opens at level {n}, you're at {l}", ideaSaved: "Added to your wishes",
    timerLeft: "{s} s", error: "That didn't work, try again", empty: "Nothing here yet. Come back later.", loading: "Gathering the feed…", shelf: "On the shelf: {n}"
  }
} as const;
export type FeedUiKey = keyof typeof UI.ru;

export function feedUi(key: FeedUiKey, locale: string, values: Record<string, string | number> = {}): string {
  const text: string = UI[lang(locale)][key];
  return Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text);
}
