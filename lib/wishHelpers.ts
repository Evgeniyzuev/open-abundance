// «Помощник к одному желанию»: a public page (/wish/<slug>) that a person forwards to someone it will help.
// Opens without an account: three questions, a plan for today and an «urge» button that works with no AI at all.
// Signing in keeps the plan on the account (auth user_metadata) and turns on two daily reminders («Заметил»).
// A new wish is one more entry in WISH_HELPERS built on the same shape; the page (app/wish/) does not change.
// Pure data and functions only, so scripts/verify-wish-helpers.mjs runs them directly.

export type HelperLocale = "ru" | "en";
export type ShareMode = "for" | "together";
export type Answers = Record<string, number>;

type L = Record<HelperLocale, string>;

export type HelperQuestion = {
  id: string;
  title: L;
  hint?: L;
  /** Choice buttons; value is stored in answers[id]. */
  options?: Array<{ label: L; value: number }>;
  /** A number field instead of buttons (e.g. a price), with a default per locale. */
  number?: { placeholder: L; defaults: Record<HelperLocale, number>; max: number; unit: L };
};

export type PlanStep = { title: string; detail?: string };
export type Stat = { label: string; value: string };

export type HelperPlan = {
  headline: string;
  steps: PlanStep[];
  /** Shown above the steps when a doctor or medicine would really help; never a diagnosis. */
  care?: string;
};

export type UrgeStep = { title: L; detail: L };

export type WishHelper = {
  slug: string;
  emoji: string;
  title: L;
  /** Link preview and intro for each way of sending, plus a neutral one for an unshared visit. */
  intro: Record<ShareMode | "self", { headline: L; text: L }>;
  shareText: Record<ShareMode, L>;
  questions: HelperQuestion[];
  plan: (answers: Answers, startsToday: boolean, locale: HelperLocale) => HelperPlan;
  /** Numbers for «day N»: days, money, etc. hours = time since the start. */
  stats: (answers: Answers, hours: number, locale: HelperLocale) => Stat[];
  /** The next body milestone after `hours`, if any. */
  milestone: (hours: number, locale: HelperLocale) => { now: string | null; next: { title: string; inHours: number } | null };
  urge: { button: L; minutes: number; intro: L; steps: UrgeStep[]; passed: L; still: L; slip: L; slipText: L };
  /** One short thought for each of the first days; after the last one the list repeats from day 8. */
  dayTips: L[];
  remind: { pushTitle: L; pushBody: L; times: string[] };
  /** Days on which the page asks «who else would this help?». */
  shareDays: number[];
  notDoctor: L;
  sources: Array<{ title: string; url: string }>;
};

// ── helpers ─────────────────────────────────────────────────────────────────────────────

const HOUR = 1;
const DAY = 24 * HOUR;

export function pick(text: L, locale: HelperLocale): string {
  return text[locale] ?? text.en;
}

export function helperLocale(value: string | null | undefined): HelperLocale {
  return typeof value === "string" && value.toLowerCase().startsWith("ru") ? "ru" : "en";
}

export function shareMode(value: unknown): ShareMode | "self" {
  return value === "for" || value === "together" ? value : "self";
}

/** Whole days since the start, counting the start day as day 1; 0 before it begins. */
export function dayNumber(startIso: string, now: Date): number {
  const start = new Date(startIso).getTime();
  if (!Number.isFinite(start)) return 0;
  const diff = now.getTime() - start;
  if (diff < 0) return 0;
  return Math.floor(diff / 86_400_000) + 1;
}

/** Local midnight of today or tomorrow, as ISO. */
export function startDate(now: Date, today: boolean): string {
  const d = new Date(now);
  if (today) return d.toISOString();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d.toISOString();
}

export function dayTip(helper: WishHelper, day: number, locale: HelperLocale): string {
  const tips = helper.dayTips;
  if (!tips.length) return "";
  const index = day <= tips.length ? Math.max(day, 1) - 1 : 7 + ((day - 8) % Math.max(tips.length - 7, 1));
  return pick(tips[Math.min(index, tips.length - 1)], locale);
}

function money(value: number, locale: HelperLocale): string {
  const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  return locale === "ru" ? `${rounded.toLocaleString("ru-RU")} ₽` : `$${rounded.toLocaleString("en-US")}`;
}

function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

// ── «Бросить курить» ────────────────────────────────────────────────────────────────────

/**
 * Heaviness of Smoking Index (cigarettes a day + minutes to the first one), 0..6.
 * 0–1 light, 2–4 moderate, 5–6 heavy dependence.
 */
export function smokingHeaviness(perDay: number, firstCigScore: number): number {
  const cigs = perDay <= 10 ? 0 : perDay <= 20 ? 1 : perDay <= 30 ? 2 : 3;
  return cigs + Math.min(Math.max(firstCigScore, 0), 3);
}

export function smokingSaved(perDay: number, packPrice: number, hours: number): { cigarettes: number; money: number } {
  const days = Math.max(hours, 0) / DAY;
  const cigarettes = Math.floor(perDay * days);
  return { cigarettes, money: (cigarettes / 20) * packPrice };
}

const SMOKING_MILESTONES: Array<{ hours: number; title: L }> = [
  { hours: 20 / 60, title: { ru: "пульс и давление уже снижаются", en: "heart rate and blood pressure drop" } },
  { hours: 12, title: { ru: "угарный газ в крови приходит в норму", en: "carbon monoxide in the blood drops to normal" } },
  { hours: 14 * DAY, title: { ru: "кровообращение и работа лёгких начинают улучшаться (2–12 недель)", en: "circulation and lung function start to improve (2–12 weeks)" } },
  { hours: 30 * DAY, title: { ru: "кашля и одышки становится меньше (1–9 месяцев)", en: "coughing and shortness of breath decrease (1–9 months)" } },
  { hours: 365 * DAY, title: { ru: "риск болезни сердца примерно вдвое ниже, чем у курящего", en: "the risk of heart disease is about half that of a smoker" } }
];

export const QUIT_SMOKING: WishHelper = {
  slug: "quit-smoking",
  emoji: "🚭",
  title: { ru: "Бросить курить", en: "Quit smoking" },
  intro: {
    self: {
      headline: { ru: "Бросить курить не в одиночку", en: "Quit smoking, not alone" },
      text: {
        ru: "Три вопроса, и у тебя план на сегодня. А когда тянет закурить, есть кнопка: Нова поможет переждать ближайшие минуты.",
        en: "Three questions and you have a plan for today. When a craving hits, one button and Nova helps you get through the next few minutes."
      }
    },
    for: {
      headline: { ru: "Это для тебя: бросить курить не в одиночку", en: "This is for you: quit smoking, not alone" },
      text: {
        ru: "Тебе прислали это, потому что о тебе думают. Никаких упрёков: минута на план и помощь, когда тянет. Решаешь только ты.",
        en: "Someone sent you this because they care. No lectures: a minute for a plan and help when a craving hits. It's your call."
      }
    },
    together: {
      headline: { ru: "Давай бросим вместе?", en: "Let's quit together?" },
      text: {
        ru: "Тебя зовут бросать курить вдвоём. У каждого свой план на день и кнопка «Тянет закурить», а держаться вместе проще.",
        en: "You're invited to quit smoking together. Each of you gets a daily plan and a craving button, and it's easier to hold on as two."
      }
    }
  },
  shareText: {
    for: {
      ru: "Смотри, это для тебя: бросить курить не в одиночку. План на каждый день и кнопка «Тянет закурить», когда припрёт. Без регистрации, минута.",
      en: "This is for you: quit smoking, not alone. A plan for every day and a button for when a craving hits. No sign-up, one minute."
    },
    together: {
      ru: "Я бросаю курить. Давай вместе? Там план на каждый день и кнопка «Тянет закурить», когда совсем припрёт.",
      en: "I'm quitting smoking. Want to do it together? There's a plan for every day and a button for when a craving hits."
    }
  },
  questions: [
    {
      id: "perDay",
      title: { ru: "Сколько сигарет в день?", en: "How many cigarettes a day?" },
      hint: { ru: "Примерно. Вейп и стики считай так же.", en: "Roughly. Count vapes and heated sticks the same way." },
      options: [
        { label: { ru: "до 5", en: "up to 5" }, value: 4 },
        { label: { ru: "6–10", en: "6–10" }, value: 8 },
        { label: { ru: "11–20", en: "11–20" }, value: 15 },
        { label: { ru: "больше пачки", en: "more than a pack" }, value: 25 }
      ]
    },
    {
      id: "firstCig",
      title: { ru: "Когда первая сигарета после пробуждения?", en: "When is your first cigarette after waking up?" },
      options: [
        { label: { ru: "в первые 5 минут", en: "within 5 minutes" }, value: 3 },
        { label: { ru: "через 6–30 минут", en: "after 6–30 minutes" }, value: 2 },
        { label: { ru: "через 31–60 минут", en: "after 31–60 minutes" }, value: 1 },
        { label: { ru: "позже, чем через час", en: "more than an hour later" }, value: 0 }
      ]
    },
    {
      id: "price",
      title: { ru: "Сколько стоит пачка?", en: "How much is a pack?" },
      hint: { ru: "Чтобы считать, сколько денег остаётся у тебя.", en: "So we can count the money you keep." },
      number: { placeholder: { ru: "например, 250", en: "e.g. 10" }, defaults: { ru: 250, en: 10 }, max: 100_000, unit: { ru: "₽", en: "$" } }
    }
  ],
  plan(answers, startsToday, locale) {
    const ru = locale === "ru";
    const heaviness = smokingHeaviness(answers.perDay ?? 8, answers.firstCig ?? 1);
    const perDay = answers.perDay ?? 8;
    const month = smokingSaved(perDay, answers.price ?? (ru ? 250 : 10), 30 * DAY).money;
    const care = heaviness >= 5
      ? ru
        ? "Зависимость сильная, и это не про слабость характера. Пластырь, жвачка или таблетки (варениклин, цитизин) заметно повышают шансы, особенно вместе с поддержкой. Поговори с врачом или в аптеке, что подходит тебе."
        : "Your dependence is strong, and that's not about willpower. Patches, gum or tablets (varenicline, cytisine) raise the odds a lot, especially with support. Ask a doctor or pharmacist what suits you."
      : heaviness >= 2
        ? ru
          ? "Тяга будет заметной первые дни. Никотиновый пластырь или жвачка сильно облегчают их: спроси в аптеке или у врача."
          : "Cravings will be noticeable for the first days. A nicotine patch or gum makes them much easier: ask a pharmacist or doctor."
        : undefined;
    const prep: PlanStep[] = ru
      ? [
          { title: "Вечером убери сигареты, зажигалки и пепельницы", detail: "Дома, в машине, в карманах. Чем дальше идти за сигаретой, тем легче переждать." },
          { title: "Запиши 3 момента, когда тянет сильнее всего", detail: "Кофе, после еды, перерыв, стресс. Для каждого выбери замену: вода, прогулка, жвачка, почистить зубы." },
          { title: "Скажи одному человеку или позови бросать вместе", detail: "Когда кто-то знает, держаться проще." }
        ]
      : [
          { title: "Tonight, get rid of cigarettes, lighters and ashtrays", detail: "At home, in the car, in your pockets. The further a cigarette is, the easier it is to wait." },
          { title: "Write down your 3 strongest trigger moments", detail: "Coffee, after meals, breaks, stress. Pick a swap for each: water, a walk, gum, brushing your teeth." },
          { title: "Tell one person, or invite someone to quit with you", detail: "When someone knows, it's easier to hold on." }
        ];
    const today: PlanStep[] = ru
      ? [
          { title: "Сегодня ни одной затяжки", detail: "Не «поменьше», а ноль. Так тяга уходит быстрее." },
          { title: "Держи под рукой воду и что-то для рук или рта", detail: "Жвачка, семечки, морковка, мячик." },
          { title: "Смени ритуал после кофе и еды", detail: "Встань из-за стола, пройдись, почисти зубы." },
          { title: "Когда тянет, жми «Тянет закурить»", detail: "Тяга обычно проходит за несколько минут. Их надо просто переждать." },
          { title: "Вечером отметь день", detail: `Сэкономишь примерно ${money(month, locale)} за месяц.` }
        ]
      : [
          { title: "Not a single puff today", detail: "Not «fewer», zero. That's how cravings fade faster." },
          { title: "Keep water and something for your hands or mouth nearby", detail: "Gum, seeds, a carrot, a stress ball." },
          { title: "Change the ritual after coffee and meals", detail: "Get up from the table, take a walk, brush your teeth." },
          { title: "When a craving hits, tap the craving button", detail: "Cravings usually pass within a few minutes. You just need to wait them out." },
          { title: "Check in tonight", detail: `You'll keep about ${money(month, locale)} a month.` }
        ];
    return {
      headline: startsToday
        ? ru ? "День 1 — сегодня" : "Day 1 is today"
        : ru ? "Сегодня готовимся, завтра день 1" : "Today we prepare, tomorrow is day 1",
      steps: startsToday ? [prep[2], ...today] : prep,
      care
    };
  },
  stats(answers, hours, locale) {
    const ru = locale === "ru";
    const perDay = answers.perDay ?? 8;
    const saved = smokingSaved(perDay, answers.price ?? (ru ? 250 : 10), hours);
    const days = Math.floor(Math.max(hours, 0) / DAY);
    // The first day counts hours: «0 days» would read like nothing happened yet.
    const first = days < 1;
    const h = Math.floor(Math.max(hours, 0));
    const time = first
      ? { label: ru ? plural(h, "час без сигарет", "часа без сигарет", "часов без сигарет") : h === 1 ? "hour smoke-free" : "hours smoke-free", value: String(h) }
      : { label: ru ? plural(days, "день без сигарет", "дня без сигарет", "дней без сигарет") : days === 1 ? "day smoke-free" : "days smoke-free", value: String(days) };
    return [
      time,
      { label: ru ? "сигарет не выкурено" : "cigarettes not smoked", value: String(saved.cigarettes) },
      { label: ru ? "осталось у тебя" : "money kept", value: money(saved.money, locale) }
    ];
  },
  milestone(hours, locale) {
    let now: string | null = null;
    for (const item of SMOKING_MILESTONES) {
      if (hours >= item.hours) now = pick(item.title, locale);
      else return { now, next: { title: pick(item.title, locale), inHours: item.hours - hours } };
    }
    return { now, next: null };
  },
  urge: {
    button: { ru: "Тянет закурить", en: "I want a cigarette" },
    minutes: 5,
    intro: {
      ru: "Тяга обычно проходит за 3–5 минут. Давай переждём их вместе, шаг за шагом.",
      en: "A craving usually passes in 3–5 minutes. Let's wait it out together, step by step."
    },
    steps: [
      { title: { ru: "Отложи", en: "Delay" }, detail: { ru: "Скажи себе: «Не сейчас. Через 5 минут решу». Просто подожди.", en: "Tell yourself: «Not now. I'll decide in 5 minutes». Just wait." } },
      { title: { ru: "Дыши", en: "Breathe" }, detail: { ru: "Вдох на 4 счёта, выдох на 6. Пять раз, следи за кругом.", en: "Breathe in for 4, out for 6. Five times, follow the circle." } },
      { title: { ru: "Выпей воды", en: "Drink water" }, detail: { ru: "Стакан, маленькими глотками.", en: "A glass, in small sips." } },
      { title: { ru: "Займи руки и смени место", en: "Busy hands, new place" }, detail: { ru: "Выйди в другую комнату, пройдись, почисти зубы, напиши кому-нибудь.", en: "Go to another room, walk, brush your teeth, text someone." } },
      { title: { ru: "Вспомни, ради чего", en: "Remember why" }, detail: { ru: "Каждая пережитая тяга делает следующую слабее.", en: "Every craving you ride out makes the next one weaker." } }
    ],
    passed: { ru: "Прошло", en: "It passed" },
    still: { ru: "Ещё тянет", en: "Still craving" },
    slip: { ru: "Я закурил(а)", en: "I smoked" },
    slipText: {
      ru: "Одна сигарета не перечёркивает дни, что ты продержался(лась). Не кури следующую и продолжай прямо сейчас. Подумай, что было перед срывом, и добавь замену на этот момент.",
      en: "One cigarette doesn't erase the days you've held on. Don't smoke the next one and carry on right now. Think about what came before the slip and plan a swap for that moment."
    }
  },
  dayTips: [
    { ru: "Первый день самый странный: руки ищут привычное. Тяга придёт волнами, и каждая проходит за минуты.", en: "Day one feels odd: your hands look for the habit. Cravings come in waves, and each passes in minutes." },
    { ru: "Второй-третий день часто самые трудные: никотин уходит из организма. Это значит, что всё идёт как надо.", en: "Days two and three are often the hardest: nicotine is leaving your body. It means it's working." },
    { ru: "Может быть раздражительность или плохой сон. Это временно: обычно через 3–4 недели становится заметно легче.", en: "You may feel irritable or sleep badly. It's temporary: it usually gets much easier within 3–4 weeks." },
    { ru: "Посчитай, на что потратишь сэкономленное за месяц. Пусть это будет что-то приятное для тебя.", en: "Decide what you'll spend a month's savings on. Make it something nice for you." },
    { ru: "Алкоголь — частый повод сорваться. Ближайшие недели лучше держаться от него подальше или быть готовым.", en: "Alcohol is a common trigger for slips. For the next weeks avoid it or come prepared." },
    { ru: "Еда может казаться вкуснее: вкус и запах возвращаются. Держи под рукой фрукты и воду.", en: "Food may taste better as taste and smell come back. Keep fruit and water nearby." },
    { ru: "Неделя! Самое трудное позади. Кому ещё это помогло бы? Позови его с собой.", en: "One week! The hardest part is behind you. Who else would this help? Invite them along." },
    { ru: "Тяга теперь реже, но может внезапно накрыть в старых местах. Кнопка всегда здесь.", en: "Cravings are rarer now but may hit in old places. The button is always here." },
    { ru: "Если рядом курят, заранее реши, что скажешь: «Спасибо, я не курю».", en: "If people smoke around you, decide in advance what you'll say: «Thanks, I don't smoke»." },
    { ru: "Отметь, что стало лучше: дыхание, запах, деньги, утро. Запиши хотя бы одно.", en: "Notice what's better: breathing, smell, money, mornings. Write down at least one thing." }
  ],
  remind: {
    pushTitle: { ru: "🚭 Твой день без сигарет", en: "🚭 Your smoke-free day" },
    pushBody: { ru: "Загляни в план на сегодня. Тянет? Там есть кнопка.", en: "Check today's plan. Craving? There's a button for that." },
    times: ["09:00", "21:00"]
  },
  shareDays: [1, 3, 7],
  notDoctor: {
    ru: "Нова не врач и не заменяет его. Если куришь много, беременна, есть болезни сердца или уже пробовал(а) бросить, поговори с врачом: с лекарствами и поддержкой шансов больше.",
    en: "Nova is not a doctor. If you smoke heavily, are pregnant, have heart disease or have tried to quit before, talk to a doctor: medicine plus support raises your chances."
  },
  sources: [
    { title: "WHO: health benefits of quitting", url: "https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation" },
    { title: "WHO: tobacco cessation guideline (2024)", url: "https://www.who.int/news/item/02-07-2024-who-releases-first-ever-clinical-treatment-guideline-for-tobacco-cessation-in-adults" },
    { title: "NHS: managing withdrawal and cravings", url: "https://www.nhs.uk/better-health/quit-smoking/staying-smoke-free/managing-nicotine-withdrawal-symptoms/" },
    { title: "HSE: cravings and withdrawal", url: "https://www2.hse.ie/living-well/quit-smoking/get-help-to-quit/cravings-withdrawal/" }
  ]
};

export const WISH_HELPERS: Record<string, WishHelper> = { [QUIT_SMOKING.slug]: QUIT_SMOKING };

export function findHelper(slug: string): WishHelper | null {
  return Object.prototype.hasOwnProperty.call(WISH_HELPERS, slug) ? WISH_HELPERS[slug] : null;
}

/** Only paths of these pages may be used as the «come back here after sign-in» target. */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^\/wish\/[a-z0-9-]{2,40}(\?[a-z0-9=&_-]{0,80})?$/.test(value) ? value : null;
}

/** The saved state of one helper, kept on the device and, once signed in, in auth user_metadata.wish_helpers[slug]. */
export type HelperState = {
  answers: Answers;
  start: string;
  why?: string;
  urges: number;
  slips: number;
  checkins: string[];
};

export function cleanHelperState(value: unknown, helper: WishHelper): HelperState | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.start !== "string" || !Number.isFinite(new Date(raw.start).getTime())) return null;
  const answers: Answers = {};
  const source = (raw.answers ?? {}) as Record<string, unknown>;
  for (const q of helper.questions) {
    const n = Number(source[q.id]);
    if (Number.isFinite(n) && n >= 0) answers[q.id] = Math.min(n, q.number?.max ?? 1_000);
  }
  const count = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? Math.min(v as number, 100_000) : 0);
  const checkins = Array.isArray(raw.checkins) ? raw.checkins.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-400) : [];
  return {
    answers,
    start: raw.start,
    why: typeof raw.why === "string" ? raw.why.slice(0, 140) : undefined,
    urges: count(raw.urges),
    slips: count(raw.slips),
    checkins
  };
}
