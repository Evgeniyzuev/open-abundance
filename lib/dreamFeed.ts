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
  sphere?: string;
  emoji?: string;
  gradient?: string;
};

export const DREAM_GOAL = 5;
export const DREAM_STORAGE = { done: "oa.dreamFeed.done", flag: "oa.dreamFeed" } as const;

export type DreamSeed = {
  key: string;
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
  { key: "slim", sphere: "health", category: "Health", emoji: "🌿", gradient: "linear-gradient(160deg,#1f6f5c,#7fd1a7)", image: `${PIN}736x/4d/46/0e/4d460eac7c5aad2bc88b588b2273011f.jpg`,
    title: { ru: "Лёгкое тело без жёстких диет", en: "A light body without harsh diets" },
    description: { ru: "Минус лишние килограммы маленькими шагами, которые держатся сами", en: "Lose the extra weight with small steps that stick" } },
  { key: "trip", sphere: "experience", category: "Travel", emoji: "✈️", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)", image: `${PIN}1200x/ec/92/7e/ec927e592be3152780053fd3bc3c13b5.jpg`,
    title: { ru: "Путешествие мечты каждый год", en: "A dream trip every year" },
    description: { ru: "Отдельный план и копилка, чтобы поездка случалась, а не откладывалась", en: "A plan and a fund so the trip happens instead of waiting" } },
  { key: "income", sphere: "money", category: "Finance", emoji: "📈", gradient: "linear-gradient(160deg,#3a2a7a,#8f7cf0)", image: `${PIN}736x/25/69/bd/2569bdd07905633e793d168a3373ef61.jpg`,
    title: { ru: "Доход выше на треть", en: "A third more income" },
    description: { ru: "Понятный путь к росту: навык, клиенты или повышение, шаг за шагом", en: "A clear path up: a skill, clients or a raise, step by step" } },
  { key: "love", sphere: "relations", category: "Relations", emoji: "💞", gradient: "linear-gradient(160deg,#8a2a55,#f08fb4)", image: `${PIN}736x/df/26/eb/df26eb53b86f3ad7e139010e32599a00.jpg`,
    title: { ru: "Встретить своего человека", en: "Meet the right person" },
    description: { ru: "Новые знакомства без неловкости и отношения, в которых тепло", en: "New people without awkwardness and a warm relationship" } },
  { key: "energy", sphere: "health", category: "Health", emoji: "☀️", gradient: "linear-gradient(160deg,#c46a1c,#ffd27a)", image: `${PIN}1200x/17/ea/e3/17eae315d73c72603ee92933e44b856d.jpg`,
    title: { ru: "Здоровый сон и море энергии", en: "Deep sleep and plenty of energy" },
    description: { ru: "Привычка, с которой просыпаешься бодрым и на всё хватает сил", en: "A habit that wakes you up fresh with energy for everything" } },
  { key: "business", sphere: "business", category: "Business", emoji: "🚀", gradient: "linear-gradient(160deg,#20304f,#5a7bd6)", image: `${PIN}736x/2e/7e/1f/2e7e1fe6ca60c673fb9f610fb517103d.jpg`,
    title: { ru: "Своё дело, которое кормит", en: "My own business that pays" },
    description: { ru: "От идеи до первых клиентов без больших вложений и страха", en: "From an idea to the first clients without big money or fear" } },
  { key: "style", sphere: "purchases", category: "Style", emoji: "👗", gradient: "linear-gradient(160deg,#5b2a6e,#e59ad0)", image: null,
    title: { ru: "Классно одеваться в своём стиле", en: "Dress great in my own style" },
    description: { ru: "Гардероб, в котором всё сочетается и ты себе нравишься", en: "A wardrobe where everything matches and you like yourself" } },
  { key: "move", sphere: "experience", category: "Home", emoji: "🏙", gradient: "linear-gradient(160deg,#2b4a5f,#86b7d1)", image: `${PIN}736x/bd/87/3c/bd873cdad88d686d7399ee1875284a37.jpg`,
    title: { ru: "Переехать туда, где хочется жить", en: "Move where I want to live" },
    description: { ru: "Город или страна мечты: план, работа и жильё по шагам", en: "Your dream city or country: a plan, work and housing step by step" } },
  { key: "car", sphere: "purchases", category: "Items", emoji: "🚗", gradient: "linear-gradient(160deg,#1f1f2e,#6c6c8a)", image: `${PIN}1200x/5b/4f/61/5b4f61d55c3f1687ed8f960f37bb3e36.jpg`,
    title: { ru: "Новый автомобиль", en: "A new car" },
    description: { ru: "Без кабальных кредитов: копилка, выгодная покупка и уверенность", en: "Without crushing loans: a fund, a good deal and peace of mind" } },
  { key: "renovation", sphere: "purchases", category: "Home", emoji: "🛋", gradient: "linear-gradient(160deg,#7a5a3a,#e8c79a)", image: null,
    title: { ru: "Уютный ремонт без хаоса", en: "A cosy renovation without chaos" },
    description: { ru: "Дом, в который хочется возвращаться, по понятному плану и бюджету", en: "A home you love coming back to, with a clear plan and budget" } },
  { key: "remote", sphere: "career", category: "Career", emoji: "🏝", gradient: "linear-gradient(160deg,#0f6a7a,#7fe0d6)", image: `${PIN}1200x/10/05/30/10053028c0a9709fcf6831bd25236404.jpg`,
    title: { ru: "Работать откуда угодно", en: "Work from anywhere" },
    description: { ru: "Удалённая работа или проект, с которым ноутбук и море — это офис", en: "Remote work or a project where a laptop by the sea is the office" } },
  { key: "cushion", sphere: "money", category: "Finance", emoji: "🛟", gradient: "linear-gradient(160deg,#1f5a3a,#8fe0a8)", image: `${PIN}736x/ba/e7/fe/bae7febd333496f102fc9b293cc16745.jpg`,
    title: { ru: "Запас денег на полгода", en: "Six months of savings" },
    description: { ru: "Спокойствие, когда есть подушка и не страшно за завтра", en: "Calm when there is a cushion and tomorrow isn't scary" } },
  { key: "friends", sphere: "relations", category: "Relations", emoji: "🤝", gradient: "linear-gradient(160deg,#6a3a1f,#f0a86a)", image: null,
    title: { ru: "Найти своих людей", en: "Find my people" },
    description: { ru: "Друзья и окружение, с которыми интересно и легко расти", en: "Friends and a circle that make growing easy and fun" } },
  { key: "run", sphere: "health", category: "Sports", emoji: "🏃", gradient: "linear-gradient(160deg,#7a1f2e,#f07a6a)", image: `${PIN}1200x/84/78/24/8478240ba03a6c51342844efa625701b.jpg`,
    title: { ru: "Спорт, который в радость", en: "Sport that feels like joy" },
    description: { ru: "Первый забег или тренировки, к которым тянет, а не заставляешь себя", en: "A first race or workouts you look forward to" } },
  { key: "debts", sphere: "money", category: "Finance", emoji: "🔓", gradient: "linear-gradient(160deg,#2a2a4a,#9a8af0)", image: null,
    title: { ru: "Жить без долгов", en: "Live debt-free" },
    description: { ru: "Закрыть кредиты по понятному плану и выдохнуть", en: "Close the loans with a clear plan and breathe out" } },
  { key: "language", sphere: "learning", category: "Education", emoji: "🗣", gradient: "linear-gradient(160deg,#8a5a1f,#f0c86a)", image: `${PIN}1200x/22/9f/01/229f01146be06f6e5cc6c72f8450af4e.jpg`,
    title: { ru: "Заговорить на новом языке", en: "Speak a new language" },
    description: { ru: "По 15 минут в день и живые разговоры, без зубрёжки", en: "15 minutes a day and real conversations, no cramming" } },
  { key: "japan", sphere: "experience", category: "Travel", emoji: "🌸", gradient: "linear-gradient(160deg,#8a2a4a,#f0a0b8)", image: `${PIN}736x/4c/17/14/4c1714fa8e77cf488ce88dd1219c4196.jpg`,
    title: { ru: "Увидеть Японию", en: "See Japan" },
    description: { ru: "Сакура, Киото и Токио — поездка, которая больше не «когда-нибудь»", en: "Sakura, Kyoto and Tokyo — a trip that's no longer 'someday'" } },
  { key: "family", sphere: "relations", category: "Relations", emoji: "🏡", gradient: "linear-gradient(160deg,#5a3a1f,#e8b07a)", image: `${PIN}736x/df/26/eb/df26eb53b86f3ad7e139010e32599a00.jpg`,
    title: { ru: "Больше тепла с семьёй", en: "More warmth with family" },
    description: { ru: "Время вместе, традиции и разговоры, а не только быт", en: "Time together, traditions and talks, not just chores" } },
  { key: "surf", sphere: "experience", category: "Sports", emoji: "🏄", gradient: "linear-gradient(160deg,#0e4a7a,#6ad0f0)", image: `${PIN}1200x/8e/4f/89/8e4f89402ddc403b8005a2f34b291c5d.jpg`,
    title: { ru: "Новое яркое хобби", en: "A bright new hobby" },
    description: { ru: "Серфинг, дайвинг или танцы — то, от чего горят глаза", en: "Surfing, diving or dancing — something that lights you up" } },
  { key: "parents", sphere: "relations", category: "Relations", emoji: "🤲", gradient: "linear-gradient(160deg,#4a3a2a,#c8a88a)", image: null,
    title: { ru: "Помогать родителям", en: "Help my parents" },
    description: { ru: "Быть опорой для близких без ущерба себе", en: "Support the people you love without hurting yourself" } },
  { key: "house", sphere: "purchases", category: "Home", emoji: "🏠", gradient: "linear-gradient(160deg,#2a4a2a,#9ad08a)", image: `${PIN}736x/0b/3b/03/0b3b03f620b75390926bb96a850d3a04.jpg`,
    title: { ru: "Своё жильё", en: "A home of my own" },
    description: { ru: "Квартира или дом — путь без ипотеки на всю жизнь", en: "A flat or a house — a path without a lifelong mortgage" } },
  { key: "calm", sphere: "health", category: "Self", emoji: "🧘", gradient: "linear-gradient(160deg,#3a4a6a,#a8b8e0)", image: null,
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
    cost: null,
    sphere: card.sphere,
    emoji: card.emoji,
    gradient: card.gradient
  }));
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

