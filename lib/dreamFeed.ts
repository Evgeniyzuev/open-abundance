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
  /** Rough price in USD (0 = free, opens at once). */
  price: number;
  /** Core level at which an installment from Core income covers the price. */
  level: number;
  /** A small first step that is open today, whatever the level. */
  step: string;
  sphere?: string;
  emoji?: string;
  gradient?: string;
};

export const DREAM_GOAL = 5;
export const DREAM_STORAGE = { done: "oa.dreamFeed.done", flag: "oa.dreamFeed", round1: "oa.dreamFeed.round1", round2: "oa.dreamFeed.round2" } as const;
/** Likes needed in the second, personal round (the next day). */
export const DREAM_GOAL_ROUND2 = 3;

export type DreamSeed = {
  key: string;
  /** Rough lowest price in USD, an honest «от» for the imagination, not a quote. */
  price: number;
  step: Text;
  /** Mini path sphere (lib/lifeChoices.ts) for the first quest's motives. */
  sphere: "health" | "relations" | "money" | "career" | "learning" | "business" | "experience" | "purchases";
  /** Wish category saved on the person's wish. */
  category: string;
  emoji: string;
  /** Background while there is no picture yet. */
  gradient: string;
  image: string | null;
  title: Text;
  description: Text;
};

const PIN = "https://i.pinimg.com/";

/**
 * Ordinary wishes many people carry for years (Evgen, 2026-12-09), told as reachable with the right system.
 * Big goals and concrete ones are mixed; the strongest go first. Pictures: free ones for now, own ones later
 * (prompts in /mnt/project-files/dreams/IMAGE_PROMPTS.md, files go to public/dreams/<key>.webp).
 */
export const DREAM_CARDS: DreamSeed[] = [
  { key: "slim", price: 150, step: { ru: "Записать, что ешь сегодня, без оценок", en: "Write down what you eat today, no judging" }, sphere: "health", category: "Health", emoji: "🌿", gradient: "linear-gradient(160deg,#1f6f5c,#7fd1a7)", image: `${PIN}736x/4d/46/0e/4d460eac7c5aad2bc88b588b2273011f.jpg`,
    title: { ru: "Лёгкое тело без жёстких диет", en: "A light body without harsh diets" },
    description: { ru: "Минус лишние килограммы маленькими шагами, которые держатся сами", en: "Lose the extra weight with small steps that stick" } },
  { key: "trip", price: 1500, step: { ru: "Выбрать место и открыть копилку поездки", en: "Pick the place and open a trip fund" }, sphere: "experience", category: "Travel", emoji: "✈️", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)", image: `${PIN}1200x/ec/92/7e/ec927e592be3152780053fd3bc3c13b5.jpg`,
    title: { ru: "Путешествие мечты каждый год", en: "A dream trip every year" },
    description: { ru: "Отдельный план и копилка, чтобы поездка случалась, а не откладывалась", en: "A plan and a fund so the trip happens instead of waiting" } },
  { key: "income", price: 300, step: { ru: "Записать 3 навыка, за которые уже платят", en: "List 3 skills people already pay for" }, sphere: "money", category: "Finance", emoji: "📈", gradient: "linear-gradient(160deg,#3a2a7a,#8f7cf0)", image: `${PIN}736x/25/69/bd/2569bdd07905633e793d168a3373ef61.jpg`,
    title: { ru: "Доход выше на треть", en: "A third more income" },
    description: { ru: "Понятный путь к росту: навык, клиенты или повышение, шаг за шагом", en: "A clear path up: a skill, clients or a raise, step by step" } },
  { key: "love", price: 100, step: { ru: "Одно новое место в эту неделю, где есть люди", en: "One new place with people this week" }, sphere: "relations", category: "Relations", emoji: "💞", gradient: "linear-gradient(160deg,#8a2a55,#f08fb4)", image: null,
    title: { ru: "Встретить своего человека", en: "Meet the right person" },
    description: { ru: "Новые знакомства без неловкости и отношения, в которых тепло", en: "New people without awkwardness and a warm relationship" } },
  { key: "energy", price: 100, step: { ru: "Сегодня лечь на 30 минут раньше", en: "Go to bed 30 minutes earlier tonight" }, sphere: "health", category: "Health", emoji: "☀️", gradient: "linear-gradient(160deg,#c46a1c,#ffd27a)", image: `${PIN}1200x/17/ea/e3/17eae315d73c72603ee92933e44b856d.jpg`,
    title: { ru: "Здоровый сон и море энергии", en: "Deep sleep and plenty of energy" },
    description: { ru: "Привычка, с которой просыпаешься бодрым и на всё хватает сил", en: "A habit that wakes you up fresh with energy for everything" } },
  { key: "business", price: 2000, step: { ru: "Найти 3 человек, которым нужно твоё дело", en: "Find 3 people who need what you'd sell" }, sphere: "business", category: "Business", emoji: "🚀", gradient: "linear-gradient(160deg,#20304f,#5a7bd6)", image: `${PIN}736x/2e/7e/1f/2e7e1fe6ca60c673fb9f610fb517103d.jpg`,
    title: { ru: "Своё дело, которое кормит", en: "My own business that pays" },
    description: { ru: "От идеи до первых клиентов без больших вложений и страха", en: "From an idea to the first clients without big money or fear" } },
  { key: "style", price: 500, step: { ru: "Разобрать шкаф и оставить то, в чём хорошо", en: "Sort the wardrobe, keep what feels good" }, sphere: "purchases", category: "Style", emoji: "👗", gradient: "linear-gradient(160deg,#5b2a6e,#e59ad0)", image: null,
    title: { ru: "Классно одеваться в своём стиле", en: "Dress great in my own style" },
    description: { ru: "Гардероб, в котором всё сочетается и ты себе нравишься", en: "A wardrobe where everything matches and you like yourself" } },
  { key: "move", price: 3000, step: { ru: "Выбрать 2 города и сравнить жизнь в них", en: "Pick 2 cities and compare life there" }, sphere: "experience", category: "Home", emoji: "🏙", gradient: "linear-gradient(160deg,#2b4a5f,#86b7d1)", image: `${PIN}736x/bd/87/3c/bd873cdad88d686d7399ee1875284a37.jpg`,
    title: { ru: "Переехать туда, где хочется жить", en: "Move where I want to live" },
    description: { ru: "Город или страна мечты: план, работа и жильё по шагам", en: "Your dream city or country: a plan, work and housing step by step" } },
  { key: "car", price: 15000, step: { ru: "Выбрать модель и посчитать месяц владения", en: "Pick a model and price a month of owning it" }, sphere: "purchases", category: "Items", emoji: "🚗", gradient: "linear-gradient(160deg,#1f1f2e,#6c6c8a)", image: `${PIN}1200x/5b/4f/61/5b4f61d55c3f1687ed8f960f37bb3e36.jpg`,
    title: { ru: "Новый автомобиль", en: "A new car" },
    description: { ru: "Без кабальных кредитов: копилка, выгодная покупка и уверенность", en: "Without crushing loans: a fund, a good deal and peace of mind" } },
  { key: "renovation", price: 5000, step: { ru: "Сфотографировать комнату и собрать 5 идей", en: "Photo the room and collect 5 ideas" }, sphere: "purchases", category: "Home", emoji: "🛋", gradient: "linear-gradient(160deg,#7a5a3a,#e8c79a)", image: null,
    title: { ru: "Уютный ремонт без хаоса", en: "A cosy renovation without chaos" },
    description: { ru: "Дом, в который хочется возвращаться, по понятному плану и бюджету", en: "A home you love coming back to, with a clear plan and budget" } },
  { key: "remote", price: 300, step: { ru: "Обновить резюме под удалённую работу", en: "Update your CV for remote work" }, sphere: "career", category: "Career", emoji: "🏝", gradient: "linear-gradient(160deg,#0f6a7a,#7fe0d6)", image: `${PIN}1200x/10/05/30/10053028c0a9709fcf6831bd25236404.jpg`,
    title: { ru: "Работать откуда угодно", en: "Work from anywhere" },
    description: { ru: "Удалённая работа или проект, с которым ноутбук и море — это офис", en: "Remote work or a project where a laptop by the sea is the office" } },
  { key: "cushion", price: 3000, step: { ru: "Отложить первые $10 на отдельный счёт", en: "Put the first $10 into a separate account" }, sphere: "money", category: "Finance", emoji: "🛟", gradient: "linear-gradient(160deg,#1f5a3a,#8fe0a8)", image: `${PIN}736x/ba/e7/fe/bae7febd333496f102fc9b293cc16745.jpg`,
    title: { ru: "Запас денег на полгода", en: "Six months of savings" },
    description: { ru: "Спокойствие, когда есть подушка и не страшно за завтра", en: "Calm when there is a cushion and tomorrow isn't scary" } },
  { key: "friends", price: 50, step: { ru: "Написать одному старому другу сегодня", en: "Message one old friend today" }, sphere: "relations", category: "Relations", emoji: "🤝", gradient: "linear-gradient(160deg,#6a3a1f,#f0a86a)", image: null,
    title: { ru: "Найти своих людей", en: "Find my people" },
    description: { ru: "Друзья и окружение, с которыми интересно и легко расти", en: "Friends and a circle that make growing easy and fun" } },
  { key: "run", price: 200, step: { ru: "Пройти 20 минут быстрым шагом", en: "Walk fast for 20 minutes" }, sphere: "health", category: "Sports", emoji: "🏃", gradient: "linear-gradient(160deg,#7a1f2e,#f07a6a)", image: `${PIN}1200x/84/78/24/8478240ba03a6c51342844efa625701b.jpg`,
    title: { ru: "Спорт, который в радость", en: "Sport that feels like joy" },
    description: { ru: "Первый забег или тренировки, к которым тянет, а не заставляешь себя", en: "A first race or workouts you look forward to" } },
  { key: "debts", price: 2000, step: { ru: "Выписать все долги в один список", en: "Write all debts into one list" }, sphere: "money", category: "Finance", emoji: "🔓", gradient: "linear-gradient(160deg,#2a2a4a,#9a8af0)", image: null,
    title: { ru: "Жить без долгов", en: "Live debt-free" },
    description: { ru: "Закрыть кредиты по понятному плану и выдохнуть", en: "Close the loans with a clear plan and breathe out" } },
  { key: "language", price: 300, step: { ru: "15 минут в приложении языка сегодня", en: "15 minutes in a language app today" }, sphere: "learning", category: "Education", emoji: "🗣", gradient: "linear-gradient(160deg,#8a5a1f,#f0c86a)", image: `${PIN}1200x/22/9f/01/229f01146be06f6e5cc6c72f8450af4e.jpg`,
    title: { ru: "Заговорить на новом языке", en: "Speak a new language" },
    description: { ru: "По 15 минут в день и живые разговоры, без зубрёжки", en: "15 minutes a day and real conversations, no cramming" } },
  { key: "japan", price: 3000, step: { ru: "Отметить на карте 5 мест, куда хочешь", en: "Pin 5 places you want to see" }, sphere: "experience", category: "Travel", emoji: "🌸", gradient: "linear-gradient(160deg,#8a2a4a,#f0a0b8)", image: `${PIN}736x/4c/17/14/4c1714fa8e77cf488ce88dd1219c4196.jpg`,
    title: { ru: "Увидеть Японию", en: "See Japan" },
    description: { ru: "Сакура, Киото и Токио — поездка, которая больше не «когда-нибудь»", en: "Sakura, Kyoto and Tokyo — a trip that's no longer 'someday'" } },
  { key: "family", price: 0, step: { ru: "Один вечер без телефонов на этой неделе", en: "One phone-free evening this week" }, sphere: "relations", category: "Relations", emoji: "🏡", gradient: "linear-gradient(160deg,#5a3a1f,#e8b07a)", image: `${PIN}736x/df/26/eb/df26eb53b86f3ad7e139010e32599a00.jpg`,
    title: { ru: "Больше тепла с семьёй", en: "More warmth with family" },
    description: { ru: "Время вместе, традиции и разговоры, а не только быт", en: "Time together, traditions and talks, not just chores" } },
  { key: "surf", price: 1200, step: { ru: "Найти школу и дату пробного урока", en: "Find a school and a trial lesson date" }, sphere: "experience", category: "Sports", emoji: "🏄", gradient: "linear-gradient(160deg,#0e4a7a,#6ad0f0)", image: `${PIN}1200x/8e/4f/89/8e4f89402ddc403b8005a2f34b291c5d.jpg`,
    title: { ru: "Новое яркое хобби", en: "A bright new hobby" },
    description: { ru: "Серфинг, дайвинг или танцы — то, от чего горят глаза", en: "Surfing, diving or dancing — something that lights you up" } },
  { key: "parents", price: 0, step: { ru: "Позвонить родителям и спросить, что им нужно", en: "Call your parents and ask what they need" }, sphere: "relations", category: "Relations", emoji: "🤲", gradient: "linear-gradient(160deg,#4a3a2a,#c8a88a)", image: null,
    title: { ru: "Помогать родителям", en: "Help my parents" },
    description: { ru: "Быть опорой для близких без ущерба себе", en: "Support the people you love without hurting yourself" } },
  { key: "house", price: 100000, step: { ru: "Выбрать район и цену своего дома", en: "Pick the area and the price of your home" }, sphere: "purchases", category: "Home", emoji: "🏠", gradient: "linear-gradient(160deg,#2a4a2a,#9ad08a)", image: `${PIN}736x/0b/3b/03/0b3b03f620b75390926bb96a850d3a04.jpg`,
    title: { ru: "Своё жильё", en: "A home of my own" },
    description: { ru: "Квартира или дом — путь без ипотеки на всю жизнь", en: "A flat or a house — a path without a lifelong mortgage" } },
  { key: "calm", price: 50, step: { ru: "5 минут дыхания перед сном", en: "5 minutes of breathing before sleep" }, sphere: "health", category: "Self", emoji: "🧘", gradient: "linear-gradient(160deg,#3a4a6a,#a8b8e0)", image: null,
    title: { ru: "Спокойствие вместо тревоги", en: "Calm instead of anxiety" },
    description: { ru: "Голова ясная, нервы в порядке, есть время на себя", en: "A clear head, steady nerves and time for yourself" } }
];

export function dreamDeck(locale: string): DreamCard[] {
  const lang = locale === "ru" ? "ru" : "en";
  return DREAM_CARDS.map((card) => ({
    id: card.key,
    title: card.title[lang],
    description: card.description[lang],
    imageUrl: card.image,
    category: card.category,
    cost: dreamPriceLabel(card.price, lang),
    price: card.price,
    level: dreamLevel(card.price),
    step: card.step[lang],
    sphere: card.sphere,
    emoji: card.emoji,
    gradient: card.gradient
  }));
}

/** Core thresholds of levels 1..40, as in lib/wishPrice.ts (copied so node tests import this file alone). */
const LEVEL_CORE: number[] = Array.from({ length: 40 }, (_, index) => [2, 4, 8, 16, 32, 64, 128, 250, 500, 1000][index % 10] * 1000 ** Math.floor(index / 10));
/** Installment from Core income (lib/coreInstallments.ts): half of the daily income over 360 days, full reputation. */
const INSTALLMENT_SHARE = 0.000633 * 0.5 * 360;

/** The level at which an installment from Core income covers the price; 0 = open at once. */
export function dreamLevel(price: number): number {
  if (!(price > 0)) return 0;
  const needed = price / INSTALLMENT_SHARE;
  const index = LEVEL_CORE.findIndex((core) => core >= needed);
  return index < 0 ? LEVEL_CORE.length : index + 1;
}

export function dreamLevelForCore(core: number): number {
  let level = 0;
  LEVEL_CORE.forEach((threshold, index) => { if (core >= threshold) level = index + 1; });
  return level;
}

export function dreamPriceLabel(price: number, locale: string): string {
  const ru = locale === "ru";
  if (!(price > 0)) return ru ? "бесплатно" : "free";
  const amount = Math.round(price).toLocaleString(ru ? "ru-RU" : "en-US").replace(/\u00a0/g, " ");
  return ru ? `от $${amount}` : `from $${amount}`;
}

/** What usually stands in the way; one tap, skippable, goes into the Nova prompt. */
export const DREAM_OBSTACLES: Array<{ key: string; text: Text }> = [
  { key: "money", text: { ru: "не хватает денег", en: "money is short" } },
  { key: "time", text: { ru: "нет времени", en: "no time" } },
  { key: "start", text: { ru: "не знаю, с чего начать", en: "I don't know where to start" } },
  { key: "keep", text: { ru: "начинаю и бросаю", en: "I start and then drop it" } }
];

export function dreamObstacleText(key: string | null, locale: string): string | null {
  const found = DREAM_OBSTACLES.find((item) => item.key === key);
  return found ? found.text[locale === "ru" ? "ru" : "en"] : null;
}

/** What the first round leaves on the device for the personal second round tomorrow. */
export type DreamRound = { day: string; seen: string[]; liked: string[]; spheres: string[]; obstacle: string | null };

export function dreamLocalDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function parseDreamRound(raw: string | null): DreamRound | null {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<DreamRound>) : null;
    if (!value || typeof value.day !== "string") return null;
    const list = (input: unknown) => (Array.isArray(input) ? input.filter((item): item is string => typeof item === "string") : []);
    return { day: value.day, seen: list(value.seen), liked: list(value.liked), spheres: list(value.spheres), obstacle: typeof value.obstacle === "string" ? value.obstacle : null };
  } catch {
    return null;
  }
}

/**
 * Round 2: cards the person has not seen yet, spheres they liked first; skipped ones come back only when
 * few unseen are left.
 */
export function dreamRound2Deck(round: DreamRound, locale: string): DreamCard[] {
  const deck = dreamDeck(locale);
  const liked = new Set(round.liked);
  const seen = new Set(round.seen);
  const spheres = new Set(round.spheres);
  const rank = (card: DreamCard) => (spheres.has(card.sphere ?? "") ? 0 : 1);
  const unseen = deck.filter((card) => !seen.has(card.id)).sort((a, b) => rank(a) - rank(b));
  const skipped = deck.filter((card) => seen.has(card.id) && !liked.has(card.id)).sort((a, b) => rank(a) - rank(b));
  return [...unseen, ...(unseen.length < 8 ? skipped : [])].slice(0, 12);
}

/** Round 2 opens on a later day than round 1, once. */
export function dreamRound2Due(round: DreamRound | null, today: string, round2Done: boolean): boolean {
  return Boolean(round && !round2Done && round.day < today && dreamRound2Deck(round, "en").length >= DREAM_GOAL_ROUND2);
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
export function dreamRoutePrompt(title: string, others: string[], locale: string, obstacle: string | null = null): string {
  const rest = others.filter((item) => item !== title).slice(0, 4);
  const but = dreamObstacleText(obstacle, locale);
  if (locale === "ru") {
    return `Я выбрал(а) желание «${title}».${but ? ` Хочу, но ${but}.` : ""}${rest.length ? ` Ещё мне откликнулось: ${rest.map((item) => `«${item}»`).join(", ")}.` : ""} Помоги мне его исполнить: дай честный маршрут из 3 шагов с примерной ценой и сроком, что из этого можно получить через Open Abundance, и первый шаг на сегодня минут на 5.`;
  }
  return `I picked the wish "${title}".${but ? ` I want it, but ${but}.` : ""}${rest.length ? ` These also spoke to me: ${rest.map((item) => `"${item}"`).join(", ")}.` : ""} Help me make it happen: an honest 3-step route with a rough price and time, what Open Abundance can help with, and a first 5-minute step for today.`;
}

export function dreamFeedEnabled(search: string, read: (key: string) => string | null, write: (key: string, value: string) => void): boolean {
  const flag = new URLSearchParams(search).get("dreams");
  if (flag === "0" || flag === "1") write(DREAM_STORAGE.flag, flag);
  return (flag ?? read(DREAM_STORAGE.flag)) !== "0";
}

const UI: Record<"ru" | "en", Record<string, string>> = {
  ru: {
    introTitle: "Покажи ИИ свои мечты",
    introText: "ИИ умнеет каждый месяц. Мы учим его одному: исполнять настоящие желания людей. Собери 5 своих и узнай, на каком уровне каждое станет реальным.",
    round2Title: "Второй раунд",
    round2Text: "Вчера ты выбрал(а) {liked}. Сегодня подобрал желания ближе к тебе. Собери ещё 3.",
    obstacleSay: "Ты хочешь «{title}», но…",
    obstacleHint: "Один тап, чтобы я подобрал шаги честно. Можно пропустить.",
    skip: "Пропустить",
    boardTitle: "Твоя доска желаний",
    boardSay: "Каждое желание открывается на своём уровне: с него доход твоего Core оплатит его в рассрочку. А первый шаг открыт уже сейчас.",
    levelChip: "уровень {n}",
    openNow: "открыто сразу",
    firstStep: "Шаг сегодня: {step}",
    mainPick: "Главное",
    claim: "Сделать главным и забрать награду",
    rewardTitle: "+$1 в твой Core",
    rewardSay: "Это начало твоего ядра. Core приносит доход каждый день, растёт от заданий и челленджей, и с ним растёт уровень.",
    rewardLater: "Награда ждёт в первом задании: нажми там «Проверить».",
    youHere: "Ты здесь: уровень {n}",
    ladder: "Путь к твоим желаниям",
    taskTitle: "Первое задание",
    taskNotify: "Включи уведомления",
    taskNotifyHint: "Завтра второй раунд: подберу желания под тебя и напомню.",
    talk: "Обсудить «{title}» с Новой",
    done: "Готово",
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
    introTitle: "Show AI your dreams",
    introText: "AI gets smarter every month. We teach it one thing: to make people's real wishes come true. Collect 5 of yours and see at which level each becomes real.",
    round2Title: "Round two",
    round2Text: "Yesterday you picked {liked}. Today I found wishes closer to you. Collect 3 more.",
    obstacleSay: "You want \u201c{title}\u201d, but…",
    obstacleHint: "One tap so I can plan honest steps. You can skip it.",
    skip: "Skip",
    boardTitle: "Your wish board",
    boardSay: "Each wish opens at its level: from there your Core income pays for it in installments. The first step is open right now.",
    levelChip: "level {n}",
    openNow: "open now",
    firstStep: "Today's step: {step}",
    mainPick: "Main",
    claim: "Make it main and take the reward",
    rewardTitle: "+$1 to your Core",
    rewardSay: "This is the start of your Core. It earns every day, grows with tasks and challenges, and your level grows with it.",
    rewardLater: "The reward waits in the first quest: press \u201cCheck\u201d there.",
    youHere: "You are here: level {n}",
    ladder: "The path to your wishes",
    taskTitle: "First task",
    taskNotify: "Turn on notifications",
    taskNotifyHint: "Tomorrow is round two: I'll pick wishes for you and remind you.",
    talk: "Talk about \u201c{title}\u201d with Nova",
    done: "Done",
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

