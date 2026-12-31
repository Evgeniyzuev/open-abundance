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

export type Offer = {
  title: string;
  forWhom: string;
  includes: string[];
  /** A first price in the app's $ (1:1), the person changes it before publishing. */
  price: number;
  /** A message the person sends to people they know; no contacts, links or income promises. */
  message: string;
  category: string;
};

export type WishHelper = {
  slug: string;
  emoji: string;
  title: L;
  /** Link preview and intro for each way of sending, plus a neutral one for an unshared visit. */
  intro: Record<ShareMode | "self", { headline: L; text: L }>;
  shareText: Record<ShareMode, L>;
  /** The «let's do it together» button, in the wish's own words. */
  togetherLabel: L;
  questions: HelperQuestion[];
  plan: (answers: Answers, startsToday: boolean, locale: HelperLocale) => HelperPlan;
  /** Numbers for «day N». hours = time since the start; done = how many times the «help now» flow ended well. */
  stats: (answers: Answers, hours: number, counts: { done: number; checkins: number }, locale: HelperLocale) => Stat[];
  /** A milestone that is reached by time alone (body changes, route days), if the wish has such. */
  milestone?: (hours: number, locale: HelperLocale) => { now: string | null; next: { title: string; inHours: number } | null };
  /** «Help now» button: a few minutes of guided steps that work with no AI (a craving, fear of starting). */
  urge: { button: L; minutes: number; intro: L; steps: UrgeStep[]; passed: L; passedToast: L; still: L; slip: L; slipTitle: L; slipText: L };
  /** Something ready to show made from the answers (e.g. a first offer), editable and publishable after sign-in. */
  offer?: (answers: Answers, locale: HelperLocale) => Offer;
  /** Label for the daily check-in. */
  checkin: L;
  /** One short thought for each of the first days; after the last one the list repeats from day 8. */
  dayTips: L[];
  remind: { pushTitle: L; pushBody: L; times: string[] };
  /** Days on which the page asks «who else would this help?». */
  shareDays: number[];
  /** One honest line under the page: not a doctor, not an income promise. */
  disclaimer: L;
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

function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

// ── «Запусти своё дело» ─────────────────────────────────────────────────────────────────
// No AI: the first offer is put together from the person's choices; they edit it and add one line about themselves.

type Skill = { label: L; offer: L; includes: Record<HelperLocale, string[]>; price: number; category: string };
type Audience = { label: L; title: L; message: L };

export const BUSINESS_SKILLS: Skill[] = [
  { label: { ru: "Тексты и соцсети", en: "Writing and social media" }, offer: { ru: "Тексты и посты", en: "Texts and posts" }, includes: { ru: ["пост, описание или объявление", "3 варианта заголовка на выбор", "правки, пока не понравится"], en: ["a post, description or ad", "3 headline options", "edits until you like it"] }, price: 10, category: "texts" },
  { label: { ru: "Картинки и дизайн с ИИ", en: "Images and design with AI" }, offer: { ru: "Картинки и оформление", en: "Images and design" }, includes: { ru: ["обложка, баннер или открытка", "3 варианта на выбор", "правки до результата"], en: ["a cover, banner or card", "3 options to pick from", "edits until it's right"] }, price: 10, category: "design" },
  { label: { ru: "Помощь с телефоном и компьютером", en: "Help with phones and computers" }, offer: { ru: "Помощь с телефоном и компьютером", en: "Phone and computer help" }, includes: { ru: ["настрою за один созвон или встречу", "объясню простыми словами", "оставлю короткую памятку"], en: ["set up in one call or visit", "explained in plain words", "a short cheat sheet after"] }, price: 8, category: "tech" },
  { label: { ru: "Готовлю и пеку", en: "Cooking and baking" }, offer: { ru: "Домашняя выпечка и еда на заказ", en: "Home baking and meals to order" }, includes: { ru: ["к нужной дате", "состав по твоему желанию", "самовывоз или доставка рядом"], en: ["for the date you need", "ingredients to your taste", "pick-up or nearby delivery"] }, price: 15, category: "food" },
  { label: { ru: "Руками: ремонт и сборка", en: "Handy: repairs and assembly" }, offer: { ru: "Мелкий ремонт и сборка", en: "Small repairs and assembly" }, includes: { ru: ["сборка мебели", "мелкий ремонт по дому", "приеду со своим инструментом"], en: ["furniture assembly", "small home repairs", "I bring my own tools"] }, price: 15, category: "repair" },
  { label: { ru: "Учу и объясняю", en: "Teaching and tutoring" }, offer: { ru: "Занятия и репетиторство", en: "Lessons and tutoring" }, includes: { ru: ["пробное занятие", "план под твою цель", "задания с проверкой"], en: ["a trial lesson", "a plan for your goal", "homework with feedback"] }, price: 10, category: "teaching" },
  { label: { ru: "Красота и уход", en: "Beauty and care" }, offer: { ru: "Красота и уход", en: "Beauty and care" }, includes: { ru: ["стрижка, маникюр, макияж или уход", "у меня или с выездом", "запись в удобное время"], en: ["haircut, nails, make-up or care", "at my place or I come to you", "booking at a time that suits you"] }, price: 15, category: "beauty" },
  { label: { ru: "Присмотр и забота", en: "Looking after people and pets" }, offer: { ru: "Присмотр и забота", en: "Care and sitting" }, includes: { ru: ["присмотр за детьми или питомцем", "помощь пожилым по дому", "гибкое время"], en: ["sitting for kids or pets", "help at home for older people", "flexible hours"] }, price: 10, category: "care" }
];

export const BUSINESS_AUDIENCES: Audience[] = [
  { label: { ru: "Знакомым и соседям", en: "Friends and neighbours" }, title: { ru: "для знакомых и соседей", en: "for friends and neighbours" }, message: { ru: "Если тебе или кому-то рядом пригодится", en: "If you or someone nearby could use it" } },
  { label: { ru: "Малому бизнесу", en: "Small businesses" }, title: { ru: "для малого бизнеса", en: "for small businesses" }, message: { ru: "Если знаешь небольшой бизнес, которому это нужно", en: "If you know a small business that needs this" } },
  { label: { ru: "Родителям", en: "Parents" }, title: { ru: "для родителей", en: "for parents" }, message: { ru: "Если тебе или знакомым родителям пригодится", en: "If you or parents you know could use it" } },
  { label: { ru: "Студентам и школьникам", en: "Students" }, title: { ru: "для студентов и школьников", en: "for students" }, message: { ru: "Если тебе или знакомым студентам пригодится", en: "If you or students you know could use it" } }
];

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function businessOffer(answers: Answers, locale: HelperLocale): Offer {
  const skill = BUSINESS_SKILLS[answers.skill ?? 0] ?? BUSINESS_SKILLS[0];
  const audience = BUSINESS_AUDIENCES[answers.audience ?? 0] ?? BUSINESS_AUDIENCES[0];
  const ru = locale === "ru";
  const offer = pick(skill.offer, locale);
  const includes = skill.includes[locale];
  return {
    title: `${offer} ${pick(audience.title, locale)}`,
    forWhom: capitalize(pick(audience.title, locale)),
    includes,
    price: skill.price,
    category: skill.category,
    message: ru
      ? `Привет! Я начинаю своё дело: ${offer.toLowerCase()} ${pick(audience.title, locale)}. Что входит: ${includes.join(", ")}. Первым трём — по специальной цене. ${pick(audience.message, locale)}, напиши мне 🙂`
      : `Hi! I'm starting my own thing: ${offer.toLowerCase()} ${pick(audience.title, locale)}. What's included: ${includes.join(", ")}. A special price for the first three. ${pick(audience.message, locale)}, message me 🙂`
  };
}

export const START_BUSINESS: WishHelper = {
  slug: "start-business",
  emoji: "🚀",
  title: { ru: "Своё дело", en: "Your own thing" },
  intro: {
    self: {
      headline: { ru: "Запусти своё дело с первого шага", en: "Start your own thing, step one" },
      text: {
        ru: "Три вопроса, и у тебя готово первое предложение: что делаешь, для кого и текст, который можно отправить знакомым уже сегодня. Дальше Нова ведёт по шагам до первого клиента.",
        en: "Three questions and your first offer is ready: what you do, for whom, and a message you can send to people today. Then Nova guides you step by step to your first client."
      }
    },
    for: {
      headline: { ru: "Ты давно хотел(а) своё. Попробуй", en: "You've wanted your own thing for a while. Try it" },
      text: {
        ru: "Тебе прислали это, потому что верят в тебя. За минуту соберёшь первое предложение из того, что уже умеешь, без вложений и без регистрации. Решаешь только ты.",
        en: "Someone sent you this because they believe in you. In a minute you'll put together a first offer from what you can already do, no investment, no sign-up. It's your call."
      }
    },
    together: {
      headline: { ru: "Давай запустим своё дело вместе?", en: "Let's start our own thing together?" },
      text: {
        ru: "Тебя зовут начать вдвоём: у каждого своё предложение и шаги на каждый день, а держать темп вместе проще.",
        en: "You're invited to start as two: each with your own offer and steps for every day, and it's easier to keep the pace together."
      }
    }
  },
  shareText: {
    for: {
      ru: "Смотри, это для тебя: ты же давно хотел(а) своё дело. Тут за минуту собирается первое предложение из того, что ты уже умеешь, а дальше ИИ-наставник ведёт до первого клиента. Без регистрации.",
      en: "This is for you: you've wanted your own thing for a while. In a minute it puts together a first offer from what you can already do, then an AI mentor guides you to the first client. No sign-up."
    },
    together: {
      ru: "Я запускаю своё дело. Давай вместе? У каждого своё предложение и шаги на каждый день, будем держать друг друга в тонусе.",
      en: "I'm starting my own thing. Want to do it together? Each with our own offer and daily steps, we'll keep each other going."
    }
  },
  togetherLabel: { ru: "Давай начнём вместе", en: "Let's start together" },
  questions: [
    {
      id: "skill",
      title: { ru: "Что у тебя получается?", en: "What are you good at?" },
      hint: { ru: "Выбери ближе всего. Текст поправишь потом.", en: "Pick the closest. You'll edit the text later." },
      options: BUSINESS_SKILLS.map((skill, value) => ({ label: skill.label, value }))
    },
    {
      id: "audience",
      title: { ru: "Кому хочешь помогать?", en: "Who do you want to help?" },
      options: BUSINESS_AUDIENCES.map((audience, value) => ({ label: audience.label, value }))
    },
    {
      id: "hours",
      title: { ru: "Сколько времени в неделю готов(а) дать?", en: "How much time a week can you give?" },
      options: [
        { label: { ru: "2–3 часа", en: "2–3 hours" }, value: 3 },
        { label: { ru: "5–10 часов", en: "5–10 hours" }, value: 8 },
        { label: { ru: "больше 10 часов", en: "more than 10 hours" }, value: 12 }
      ]
    }
  ],
  plan(answers, startsToday, locale) {
    const ru = locale === "ru";
    const fast = (answers.hours ?? 3) >= 8;
    const steps: PlanStep[] = ru
      ? [
          { title: "Поправь предложение под себя", detail: "Добавь одну фразу о себе: что уже делал(а), кому помог(ла). Это главное, что убеждает." },
          { title: "Отправь его 5 знакомым", detail: "Не продавай, просто расскажи. Отказ — нормально, ответ «не сейчас» тоже результат." },
          { title: "Сохрани карточку в своей мастерской", detail: "Будет своя страница со ссылкой, которую можно слать дальше, и оплата через приложение." },
          { title: fast ? "Цель: первый клиент за неделю" : "Цель: первый клиент за две недели", detail: "Нова каждый день подскажет один следующий шаг." }
        ]
      : [
          { title: "Make the offer yours", detail: "Add one line about yourself: what you've done, who you've helped. That's what convinces people." },
          { title: "Send it to 5 people you know", detail: "Don't sell, just tell. A no is fine, «not now» is a result too." },
          { title: "Save the card to your workshop", detail: "You get your own page with a link to share and payment inside the app." },
          { title: fast ? "Goal: first client in a week" : "Goal: first client in two weeks", detail: "Nova suggests one next step every day." }
        ];
    return {
      headline: startsToday ? (ru ? "План на сегодня" : "Today's plan") : (ru ? "Завтра день 1" : "Tomorrow is day 1"),
      steps
    };
  },
  stats(_answers, hours, { done, checkins }, locale) {
    const ru = locale === "ru";
    const days = Math.max(1, Math.floor(Math.max(hours, 0) / DAY) + 1);
    return [
      { label: ru ? "день пути" : "day of the path", value: String(days) },
      { label: ru ? plural(done, "предложение отправлено", "предложения отправлено", "предложений отправлено") : done === 1 ? "offer sent" : "offers sent", value: String(done) },
      { label: ru ? plural(checkins, "день с шагом", "дня с шагом", "дней с шагом") : checkins === 1 ? "day with a step" : "days with a step", value: String(checkins) }
    ];
  },
  urge: {
    button: { ru: "Страшно предложить", en: "Scared to offer" },
    minutes: 5,
    intro: {
      ru: "Это нормально: страшно всем, кто начинает. Давай за 5 минут сделаем одно маленькое действие.",
      en: "That's normal: everyone who starts is scared. Let's do one small thing in 5 minutes."
    },
    steps: [
      { title: { ru: "Выбери одного человека", en: "Pick one person" }, detail: { ru: "Открой контакты и найди того, кому это может пригодиться. Не самого важного, а самого тёплого.", en: "Open your contacts and find someone who might need it. Not the most important, the warmest." } },
      { title: { ru: "Скопируй предложение", en: "Copy your offer" }, detail: { ru: "Оно уже готово. Можно добавить «привет» по-своему.", en: "It's ready. Add your own hello if you like." } },
      { title: { ru: "Отправь без ожиданий", en: "Send it without expectations" }, detail: { ru: "Ты не просишь, ты рассказываешь, что теперь умеешь помогать.", en: "You're not asking, you're telling them you can help now." } },
      { title: { ru: "Отпусти ответ", en: "Let go of the answer" }, detail: { ru: "Тишина или «не сейчас» — это не про тебя, а про их время и нужды.", en: "Silence or «not now» isn't about you, it's about their time and needs." } }
    ],
    passed: { ru: "Отправил(а)!", en: "Sent it!" },
    passedToast: { ru: "Есть! Каждое отправленное предложение приближает первого клиента.", en: "Done! Every offer you send brings the first client closer." },
    still: { ru: "Ещё страшно", en: "Still scared" },
    slip: { ru: "Сегодня не получилось", en: "Not today" },
    slipTitle: { ru: "Это тоже шаг", en: "That's a step too" },
    slipText: {
      ru: "Ты уже подумал(а) об этом, а это больше, чем вчера. Завтра попробуй с самым близким человеком: просто покажи текст и спроси, что поправить.",
      en: "You thought about it, which is more than yesterday. Tomorrow try with the closest person: just show them the text and ask what to change."
    }
  },
  offer: businessOffer,
  checkin: { ru: "Сделал(а) шаг сегодня", en: "Took a step today" },
  dayTips: [
    { ru: "Первый день: просто отправь предложение одному человеку. Не идеально, а сегодня.", en: "Day one: just send your offer to one person. Not perfect, today." },
    { ru: "Спроси двух знакомых: «За что ты бы мне заплатил(а)?» Ответы часто удивляют.", en: "Ask two friends: «What would you pay me for?» The answers often surprise." },
    { ru: "Сделай пример работы и покажи его. Один пример убеждает лучше десяти слов.", en: "Make a sample and show it. One example beats ten words." },
    { ru: "Напиши тем, кто ответил «интересно», через день: «Помнишь, я рассказывал(а)? Есть время на этой неделе».", en: "Follow up with those who said «interesting»: «Remember what I told you? I have time this week»." },
    { ru: "Загляни в «Нужно / Могу» в приложении: там участники ищут помощь прямо сейчас.", en: "Look at «Need / Can» in the app: members there are looking for help right now." },
    { ru: "Отправь ещё 5 предложений. Это игра чисел: чем больше «нет», тем ближе «да».", en: "Send 5 more offers. It's a numbers game: more no's bring the yes closer." },
    { ru: "Неделя! Кто ещё давно хочет своё? Позови его: вдвоём держать темп проще.", en: "One week! Who else has wanted their own thing? Invite them: keeping pace as two is easier." },
    { ru: "Первый клиент? Попроси отзыв: одна фраза от живого человека — твой лучший рекламный текст.", en: "First client? Ask for a review: one line from a real person is your best ad." },
    { ru: "Пока клиента нет — сделай работу бесплатно одному человеку в обмен на честный отзыв.", en: "No client yet? Do one job free in exchange for an honest review." },
    { ru: "Посмотри, что покупают другие участники в Маркете. Может, рядом есть похожий спрос.", en: "See what members buy in the Market. There may be similar demand nearby." },
    { ru: "Подними цену для следующих клиентов, если первые остались довольны.", en: "Raise the price for the next clients if the first ones were happy." },
    { ru: "Купи что-нибудь у другого участника: так растёт круг, в котором покупают и у тебя.", en: "Buy something from another member: that grows the circle that buys from you too." },
    { ru: "Расскажи о своём пути в ленте: что получилось, что нет. Честные истории читают.", en: "Share your path in the feed: what worked, what didn't. Honest stories get read." },
    { ru: "Две недели! Что дальше: новое предложение, другая аудитория или больше времени?", en: "Two weeks! What next: a new offer, another audience or more time?" }
  ],
  remind: {
    pushTitle: { ru: "🚀 Шаг на сегодня", en: "🚀 Today's step" },
    pushBody: { ru: "Одно маленькое действие к первому клиенту. Загляни в план.", en: "One small action towards your first client. Check your plan." },
    times: ["10:00", "19:00"]
  },
  shareDays: [1, 3, 7],
  disclaimer: {
    ru: "Это эксперимент, а не обещание дохода. Навыки, клиенты и наработки остаются у тебя. Налоги и правила своей страны проверяй сам(а): например, в России подходит самозанятость.",
    en: "This is an experiment, not a promise of income. Your skills, clients and work stay yours. Check taxes and rules in your country yourself."
  },
  sources: []
};


export const WISH_HELPERS: Record<string, WishHelper> = { [START_BUSINESS.slug]: START_BUSINESS };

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
  /** The person's edited offer and, once published, its Market listing. */
  offer?: { title: string; message: string; about: string; price: number; listingId?: string };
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
  const rawOffer = raw.offer && typeof raw.offer === "object" ? (raw.offer as Record<string, unknown>) : null;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const offer = rawOffer && text(rawOffer.title, 120)
    ? {
        title: text(rawOffer.title, 120),
        message: text(rawOffer.message, 1000),
        about: text(rawOffer.about, 300),
        price: Number.isFinite(Number(rawOffer.price)) ? Math.min(Math.max(Number(rawOffer.price), 0), 100_000) : 0,
        ...(typeof rawOffer.listingId === "string" && /^[0-9a-f-]{36}$/.test(rawOffer.listingId) ? { listingId: rawOffer.listingId } : {})
      }
    : undefined;
  return {
    answers,
    offer,
    start: raw.start,
    why: typeof raw.why === "string" ? raw.why.slice(0, 140) : undefined,
    urges: count(raw.urges),
    slips: count(raw.slips),
    checkins
  };
}
