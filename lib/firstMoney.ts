// «Первые деньги с ИИ за 14 дней» (founder 2026-12-22, docs/FIRST_MONEY_ROUTE.md): the main entry for newcomers.
// Founder 2026-12-22 (later): OA is to be used for settlements inside, not only to earn and withdraw, so the route
// is a circle: earn from members through Wallet, then the first purchase from a member and one regular expense moved in.
// One clear route on Path so a new person does not get lost, without closing anything: the route can be skipped,
// swapped for another goal and taken back at any time. No rewards here: the route only points to screens that exist
// and counts progress from real data (help profile, Market, feed, project tasks, deals). Pure, so
// scripts/verify-first-money-contract.mjs checks it.

export type FirstMoneyStepId = "skill" | "offer" | "sample" | "work" | "pitch" | "paid" | "buy" | "spend";
export type FirstMoneyChoice = "route" | "other" | "skip";
type Text = { ru: string; en: string };

/** What the server can see. Each flag comes from the person's own rows only. */
export type FirstMoneyFacts = {
  /** «Могу» tags saved in the help profile. */
  skill: boolean;
  /** An active, reserved or sold Market listing. */
  offer: boolean;
  /** A published post of their own. */
  sample: boolean;
  /** An approved project task or any completed deal as the seller. */
  work: boolean;
  /** A completed paid deal as the seller. */
  paid: boolean;
  /** A completed paid deal as the buyer, or a Shop purchase. */
  buy: boolean;
  /** At least one regular spending category the person wants to move into OA. */
  spend: boolean;
};

/** What only the person knows: kept on the device. */
export type FirstMoneyLocal = {
  choice: FirstMoneyChoice | null;
  startedAt: number | null;
  /** Steps the person marked as done themselves (only where the server cannot see the result). */
  marked: FirstMoneyStepId[];
  /** Offers sent to clients outside OA, 0…PITCH_TARGET. */
  pitches: number;
  /** The finale was closed: the card folds into the small entry button. */
  closed: boolean;
};

export type FirstMoneyAction =
  | { type: "screen"; screen: string }
  | { type: "nova"; prompt: Text };

export type FirstMoneyStep = {
  id: FirstMoneyStepId;
  /** Recommended days of the route, inclusive. Only a hint: nothing locks or expires. */
  days: [number, number];
  title: Text;
  body: Text;
  button: Text;
  action: FirstMoneyAction;
  /** A second way to do the step, if any. */
  extra?: { button: Text; action: FirstMoneyAction };
  /** The person may mark it done when the result lives outside OA. */
  selfMark?: Text;
};

export const ROUTE_DAYS = 14;
export const PITCH_TARGET = 5;
/** New accounts see the route card on their own for this long; everyone else gets the small entry button. */
export const NEWCOMER_DAYS = 30;
export const FIRST_MONEY_KEY = "oa.firstMoney";
const DAY = 86_400_000;

export const FIRST_MONEY_STEPS: FirstMoneyStep[] = [
  {
    id: "skill",
    days: [1, 1],
    title: { ru: "Выбери одно умение", en: "Pick one skill" },
    body: {
      ru: "Тексты, дизайн, перевод, монтаж, уроки, ремонт, помощь с ИИ. Нова поможет выбрать то, за что быстрее всего заплатят.",
      en: "Writing, design, translation, video editing, lessons, repairs, help with AI. Nova helps you pick what people pay for fastest."
    },
    button: { ru: "Подобрать с Новой", en: "Pick with Nova" },
    action: {
      type: "nova",
      prompt: {
        ru: "Помоги выбрать одну услугу, за которую мне могут заплатить в ближайшие 14 дней. Я умею: ",
        en: "Help me pick one service people could pay me for within 14 days. I can: "
      }
    },
    extra: { button: { ru: "Отметить «Могу»", en: "Mark «I can»" }, action: { type: "screen", screen: "people.create" } },
    selfMark: { ru: "Выбрал(а)", en: "Picked" }
  },
  {
    id: "offer",
    days: [2, 2],
    title: { ru: "Карточка услуги", en: "Service card" },
    body: {
      ru: "Опиши услугу своими словами, ИИ соберёт карточку. Цену ставишь ты. Для начала лучше маленький заказ на 1–2 часа.",
      en: "Describe the service in your own words and AI builds the card. You set the price. Start with a small 1–2 hour job."
    },
    button: { ru: "Открыть Маркет", en: "Open the Market" },
    action: { type: "screen", screen: "wallet.market" }
  },
  {
    id: "sample",
    days: [3, 4],
    title: { ru: "Пример работы", en: "A work sample" },
    body: {
      ru: "Сделай с ИИ один образец: текст, макет, перевод, короткое видео. Покажи его в Ленте, чтобы заказчик видел, что получит.",
      en: "Make one sample with AI: a text, a mockup, a translation, a short video. Post it in the Feed so a client sees what they get."
    },
    button: { ru: "Опубликовать", en: "Publish" },
    action: { type: "screen", screen: "people.blog" },
    selfMark: { ru: "Пример есть", en: "I have one" }
  },
  {
    id: "work",
    days: [5, 7],
    title: { ru: "Первый заказ от участника OA", en: "First order from an OA member" },
    body: {
      ru: "Отметь «Могу» на доске «Нужно / Могу» и откликайся на просьбы участников. Оплата идёт через Маркет в Кошелёк, а отзыв поднимает тебя в поиске. Подойдёт и задача проекта в «Создавать».",
      en: "Mark «I can» on the «Need / Can» board and answer members' requests. Payment goes through the Market to Wallet, and the review lifts you in search. A project task in «Create» counts too."
    },
    button: { ru: "Нужно / Могу", en: "Need / Can" },
    action: { type: "screen", screen: "people.create" }
  },
  {
    id: "pitch",
    days: [8, 10],
    title: { ru: "5 предложений: участникам и знакомым", en: "5 offers: members and friends" },
    body: {
      ru: "Участникам OA, знакомым, в чаты по теме. Заказчика снаружи зови по своей ссылке и принимай оплату через Маркет: так он тоже попадёт в OA. Тексты пишет Нова, отправляешь ты.",
      en: "To OA members, friends, topic chats. Invite an outside client with your link and take payment through the Market, so they join OA too. Nova writes the texts, you send them."
    },
    button: { ru: "Написать тексты с Новой", en: "Write texts with Nova" },
    action: {
      type: "nova",
      prompt: {
        ru: "Напиши 5 коротких предложений моей услуги для разных людей: участнику OA, знакомому, в чат по теме. Предложи оплату через Open Abundance по моей ссылке. Моя услуга: ",
        en: "Write 5 short offers of my service for different people: an OA member, a friend, a topic chat. Offer payment through Open Abundance via my link. My service: "
      }
    }
  },
  {
    id: "paid",
    days: [11, 12],
    title: { ru: "Первый оплаченный заказ", en: "First paid order" },
    body: {
      ru: "Заказ в Маркете засчитается сам. Если заплатили снаружи, отметь это: цифры никто не проверяет и не публикует без тебя.",
      en: "A Market order counts by itself. If you were paid outside, mark it: nobody checks or publishes the numbers without you."
    },
    button: { ru: "Мои заказы", en: "My orders" },
    action: { type: "screen", screen: "wallet.market" },
    selfMark: { ru: "Мне заплатили снаружи", en: "I was paid outside" }
  },
  {
    id: "buy",
    days: [13, 13],
    title: { ru: "Первая покупка у участника", en: "First purchase from a member" },
    body: {
      ru: "Потрать часть заработанного внутри: услуга или вещь у участника, или Магазин OA. Так деньги работают на тех, кто рядом, и круг замыкается.",
      en: "Spend part of what you earned inside: a service or item from a member, or the OA Shop. The money then works for people nearby and the circle closes."
    },
    button: { ru: "Выбрать в Маркете", en: "Choose on the Market" },
    action: { type: "screen", screen: "wallet.market" }
  },
  {
    id: "spend",
    days: [14, 14],
    title: { ru: "Перенеси один расход в OA", en: "Move one expense into OA" },
    body: {
      ru: "Отметь, что из обычных трат ты хотел(а) бы покупать внутри: еда, уроки, ремонт, связь. Сумм не нужно. Участники увидят спрос, а тебе придут выгодные предложения, если разрешишь.",
      en: "Mark which regular spending you'd like to buy inside: food, lessons, repairs, phone. No amounts. Members see the demand, and you get good offers if you allow it."
    },
    button: { ru: "Отметить расходы", en: "Mark spending" },
    action: { type: "screen", screen: "wallet.market" }
  }
];

export const emptyLocal = (): FirstMoneyLocal => ({ choice: null, startedAt: null, marked: [], pitches: 0, closed: false });

const STEP_IDS = new Set<string>(FIRST_MONEY_STEPS.map((step) => step.id));

export function readLocal(raw: string | null): FirstMoneyLocal {
  if (!raw) return emptyLocal();
  try {
    const value = JSON.parse(raw) as Partial<FirstMoneyLocal>;
    const choice = value.choice === "route" || value.choice === "other" || value.choice === "skip" ? value.choice : null;
    return {
      choice,
      startedAt: typeof value.startedAt === "number" && Number.isFinite(value.startedAt) ? value.startedAt : null,
      marked: Array.isArray(value.marked) ? (value.marked.filter((id) => typeof id === "string" && STEP_IDS.has(id)) as FirstMoneyStepId[]) : [],
      pitches: Math.max(0, Math.min(PITCH_TARGET, Math.floor(Number(value.pitches) || 0))),
      closed: value.closed === true
    };
  } catch {
    return emptyLocal();
  }
}

export const storageKey = (userId: string) => `${FIRST_MONEY_KEY}:${userId}`;

export function choose(local: FirstMoneyLocal, choice: FirstMoneyChoice, now: number): FirstMoneyLocal {
  // Taking the route again keeps the progress and the start day; a fresh start begins today.
  if (choice === "route") return { ...local, choice, closed: false, startedAt: local.startedAt ?? now };
  return { ...local, choice };
}

export function mark(local: FirstMoneyLocal, id: FirstMoneyStepId): FirstMoneyLocal {
  const step = FIRST_MONEY_STEPS.find((item) => item.id === id);
  if (!step?.selfMark || local.marked.includes(id)) return local;
  return { ...local, marked: [...local.marked, id] };
}

export const addPitch = (local: FirstMoneyLocal): FirstMoneyLocal => ({ ...local, pitches: Math.min(PITCH_TARGET, local.pitches + 1) });

export function stepDone(id: FirstMoneyStepId, facts: FirstMoneyFacts | null, local: FirstMoneyLocal): boolean {
  if (id === "pitch") return local.pitches >= PITCH_TARGET || Boolean(facts?.paid);
  if (facts?.[id]) return true;
  // A paid order means the earlier selling steps happened, even if they happened outside OA.
  if (id === "work" && facts?.paid) return true;
  return local.marked.includes(id);
}

/** Day of the route, 1…ROUTE_DAYS (stays at the last day after it). */
export function routeDay(startedAt: number | null, now: number): number {
  if (startedAt === null || now < startedAt) return 1;
  return Math.min(ROUTE_DAYS, Math.floor((now - startedAt) / DAY) + 1);
}

export type FirstMoneyView = {
  mode: "intro" | "route" | "finale" | "entry" | "hidden";
  day: number;
  done: number;
  total: number;
  current: FirstMoneyStep | null;
  steps: Array<FirstMoneyStep & { done: boolean }>;
};

/**
 * What Path shows. A newcomer who has not chosen sees the intro; a chosen route shows today's step; the finale
 * stays until closed; everyone else (skipped, another goal, older accounts) gets one small entry button.
 */
export function firstMoneyView(input: {
  local: FirstMoneyLocal;
  facts: FirstMoneyFacts | null;
  registeredAt: number;
  now: number;
}): FirstMoneyView {
  const { local, facts, registeredAt, now } = input;
  const steps = FIRST_MONEY_STEPS.map((step) => ({ ...step, done: stepDone(step.id, facts, local) }));
  const done = steps.filter((step) => step.done).length;
  const current = steps.find((step) => !step.done) ?? null;
  const base = { day: routeDay(local.startedAt, now), done, total: steps.length, current, steps };
  if (local.choice === "route") return { ...base, mode: current ? "route" : local.closed ? "entry" : "finale" };
  if (local.choice === null && Number.isFinite(registeredAt) && now - registeredAt < NEWCOMER_DAYS * DAY && current) {
    return { ...base, mode: "intro" };
  }
  return { ...base, mode: "entry" };
}

export const FIRST_MONEY_UI = {
  ru: {
    eyebrow: "Маршрут на 14 дней",
    title: "Первые деньги с ИИ",
    lead: "Один понятный путь: умение → карточка → первый заказ → первая покупка внутри. Заработал(а) у участников, потратил(а) у участников. Нова ведёт по шагам, остальное приложение всегда открыто.",
    honest: "Это эксперимент, а не обещание дохода. Навыки, клиенты и портфолио остаются твоими.",
    start: "Начать маршрут",
    other: "У меня другая цель",
    skip: "Позже",
    day: "День {day} из 14",
    progress: "{done} из {total}",
    recommended: "Дни {from}–{to}",
    recommendedOne: "День {from}",
    own: "Свой темп: шаги можно делать в любом порядке и когда удобно.",
    allSteps: "Все шаги",
    pitchCount: "Отправлено {n} из {total}",
    pitchAdd: "+1 отправил(а)",
    help: "Застрял(а)? Спросить Нову",
    helpPrompt: "Я на маршруте «Первые деньги с ИИ за 14 дней», шаг «{step}». Застрял(а), помоги сделать его проще: ",
    hide: "Свернуть маршрут",
    finaleTitle: "Маршрут пройден",
    finaleLead: "Круг замкнулся: ты заработал(а) и потратил(а) внутри OA. Дальше расскажи, как это было, и проведи следующего.",
    story: "Рассказать историю",
    invite: "Позвать того, кому это нужно",
    close: "Закрыть",
    entry: "Маршрут: первые деньги с ИИ и первая покупка внутри",
    entryProgress: "Маршрут к первым деньгам · {done} из {total}",
    done: "Готово"
  },
  en: {
    eyebrow: "14-day route",
    title: "First money with AI",
    lead: "One clear path: skill → service card → first order → first purchase inside. Earn from members, spend with members. Nova guides you step by step, the rest of the app stays open.",
    honest: "This is an experiment, not a promise of income. Your skills, clients and portfolio stay yours.",
    start: "Start the route",
    other: "I have another goal",
    skip: "Later",
    day: "Day {day} of 14",
    progress: "{done} of {total}",
    recommended: "Days {from}–{to}",
    recommendedOne: "Day {from}",
    own: "Your own pace: do the steps in any order, whenever it suits you.",
    allSteps: "All steps",
    pitchCount: "Sent {n} of {total}",
    pitchAdd: "+1 sent",
    help: "Stuck? Ask Nova",
    helpPrompt: "I'm on the route «First money with AI in 14 days», step «{step}». I'm stuck, help me make it simpler: ",
    hide: "Fold the route",
    finaleTitle: "Route complete",
    finaleLead: "The circle is closed: you earned and spent inside OA. Next, tell how it went and guide the next person.",
    story: "Tell your story",
    invite: "Invite someone who needs this",
    close: "Close",
    entry: "Route: first money with AI and a first purchase inside",
    entryProgress: "Route to first money · {done} of {total}",
    done: "Done"
  }
} as const;

export type FirstMoneyUiKey = keyof typeof FIRST_MONEY_UI.ru;

export function firstMoneyUi(key: FirstMoneyUiKey, locale: string, values: Record<string, string | number> = {}) {
  const text: string = FIRST_MONEY_UI[locale === "ru" ? "ru" : "en"][key];
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

export const pick = (text: Text, locale: string) => (locale === "ru" ? text.ru : text.en);
