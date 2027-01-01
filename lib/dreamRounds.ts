/**
 * «Карта желаний» (Evgen, 2026-12-10): the dream feed as a series of quests. Round 1 is the first quest
 * (first_step_motive); rounds 2-5 are their own quests (dream_round_2..5), one a day, each with a reward and
 * the wish map as it stands now. Cards never repeat: what was seen is kept on the quest on the server.
 * Pure and standalone so tests can import it.
 */
import { DREAM_CARDS, dreamDeck, dreamLevel, dreamPriceLabel, type DreamCard, type DreamSeed } from "./dreamFeed.ts";

type Text = { ru: string; en: string };
export type DreamSphere = DreamSeed["sphere"];
export type DreamRoundKind = "closer" | "refine" | "small" | "people";

export const DREAM_SPHERES: DreamSphere[] = ["health", "relations", "money", "career", "learning", "business", "experience", "purchases"];
export const DREAM_ROUND_LOGIC_PREFIX = "dream_round_";
export const DREAM_ROUND_PROOF = "dream_round_done";
export const OPEN_DREAM_ROUND_EVENT = "oa:open-dream-round";

export type DreamRoundDef = { round: number; logic: string; kind: DreamRoundKind; goal: number; title: Text; text: Text };

export const DREAM_ROUNDS: DreamRoundDef[] = [
  { round: 2, logic: "dream_round_2", kind: "closer", goal: 3,
    title: { ru: "Ближе к тебе", en: "Closer to you" },
    text: { ru: "Новые желания рядом с теми, что ты уже выбрал(а).", en: "New wishes next to the ones you already picked." } },
  { round: 3, logic: "dream_round_3", kind: "refine", goal: 3,
    title: { ru: "Уточняем", en: "Getting specific" },
    text: { ru: "Твои мечты в конкретных вариантах: так из мечты получается цель.", en: "Your dreams as concrete options: this is how a dream becomes a goal." } },
  { round: 4, logic: "dream_round_4", kind: "small", goal: 3,
    title: { ru: "Маленькие радости", en: "Small joys" },
    text: { ru: "То, что можно уже на этой неделе. Быстрые победы тоже считаются.", en: "Things you can have this week. Quick wins count too." } },
  { round: 5, logic: "dream_round_5", kind: "people", goal: 3,
    title: { ru: "С людьми", en: "With people" },
    text: { ru: "Желания, которые легче и веселее исполнять вместе.", en: "Wishes that are easier and more fun together." } }
];

export function dreamRoundDef(round: number): DreamRoundDef | null {
  return DREAM_ROUNDS.find((item) => item.round === round) ?? null;
}

export function dreamRoundFromLogic(logic: string | null | undefined): number | null {
  if (!logic?.startsWith(DREAM_ROUND_LOGIC_PREFIX)) return null;
  const round = Number(logic.slice(DREAM_ROUND_LOGIC_PREFIX.length));
  return dreamRoundDef(round) ? round : null;
}

export const SPHERE_LOOK: Record<DreamSphere, { emoji: string; gradient: string; category: string; color: string }> = {
  health: { emoji: "🌿", gradient: "linear-gradient(160deg,#1f6f5c,#7fd1a7)", category: "Health", color: "#7fd1a7" },
  relations: { emoji: "💞", gradient: "linear-gradient(160deg,#8a2a55,#f08fb4)", category: "Relations", color: "#f08fb4" },
  money: { emoji: "📈", gradient: "linear-gradient(160deg,#3a2a7a,#8f7cf0)", category: "Finance", color: "#a99cf5" },
  career: { emoji: "💼", gradient: "linear-gradient(160deg,#0f6a7a,#7fe0d6)", category: "Career", color: "#7fe0d6" },
  learning: { emoji: "📚", gradient: "linear-gradient(160deg,#8a5a1f,#f0c86a)", category: "Education", color: "#f0c86a" },
  business: { emoji: "🚀", gradient: "linear-gradient(160deg,#20304f,#5a7bd6)", category: "Business", color: "#8aa6f0" },
  experience: { emoji: "✈️", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)", category: "Travel", color: "#5fc3e4" },
  purchases: { emoji: "🏠", gradient: "linear-gradient(160deg,#7a5a3a,#e8c79a)", category: "Home", color: "#e8c79a" }
};

type MiniSeed = { image?: string; key: string; sphere: DreamSphere; emoji: string; price: number; title: Text; description: Text; step: Text };

function seed(item: MiniSeed): DreamSeed {
  const look = SPHERE_LOOK[item.sphere];
  return { ...item, category: look.category, gradient: look.gradient, image: item.image ?? null };
}

const CLOSER_CARDS = ([
  { key: "quietnight", sphere: "health", emoji: "🌙", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/habit.no_feed_night-f8cf4e1a28.webp",
    title: { ru: "Вернуть себе тихие вечера", en: "Reclaim quiet evenings" },
    description: { ru: "Успеть отдохнуть до того, как пора спать", en: "Make time to unwind before bed" },
    step: { ru: "Выбрать полчаса тишины на этот вечер", en: "Set aside half an hour of quiet tonight" } },
  { key: "familytable", sphere: "relations", emoji: "🥗", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/family-dinner-adb659453733.webp",
    title: { ru: "Завести семейную традицию", en: "Start a family tradition" },
    description: { ru: "Собираться за одним столом каждое воскресенье", en: "Gather around the same table every Sunday" },
    step: { ru: "Предложить близким воскресный обед", en: "Invite family to Sunday lunch" } }
] satisfies MiniSeed[]).map(seed);

// A concrete option per sphere, including when personal generation is unavailable.
const SPECIFIC_CARDS = ([
  { key: "trail", sphere: "health", emoji: "🌿", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/habit.daily_walk-df9703c013.webp",
    title: { ru: "Найти свой маршрут для прогулок", en: "Find a favourite walking route" },
    description: { ru: "Полчаса среди зелени после работы", en: "Half an hour in the green after work" },
    step: { ru: "Отметить на карте два тихих места рядом", en: "Mark two quiet spots nearby on a map" } },
  { key: "story", sphere: "relations", emoji: "🎙️", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/money.mentor_session-7e43f036a8.webp",
    title: { ru: "Записать историю своей семьи", en: "Record a family story" },
    description: { ru: "Послушать, как жили близкие в твоём возрасте", en: "Hear what life was like for a relative at your age" },
    step: { ru: "Спросить близкого о первой работе", en: "Ask a relative about their first job" } },
  { key: "fund", sphere: "money", emoji: "🪙", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/money.gift_close-5a697ab9ae.webp",
    title: { ru: "Собрать запас на подарки", en: "Build a gift fund" },
    description: { ru: "Радовать близких без спешки перед праздником", en: "Give thoughtful gifts without a last-minute rush" },
    step: { ru: "Записать даты трёх праздников и бюджет на каждый", en: "List three occasions and a budget for each" } },
  { key: "shadow", sphere: "career", emoji: "💼", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/help.cv_review-55d39be96f.webp",
    title: { ru: "Примерить новую профессию", en: "Try a new career" },
    description: { ru: "Узнать, как на самом деле устроен рабочий день", en: "Discover what an ordinary workday really looks like" },
    step: { ru: "Попросить специалиста показать одну типичную задачу", en: "Ask someone in the field to show you one routine task" } },
  { key: "conversation", sphere: "learning", emoji: "💬", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/help.language_talk-d746767cf5.webp",
    title: { ru: "Поговорить без переводчика", en: "Have a conversation without a translator" },
    description: { ru: "Заказать завтрак и поддержать беседу в поездке", en: "Order breakfast and chat on a trip" },
    step: { ru: "Записать голосовое на новом языке на 30 секунд", en: "Record a 30-second voice note in your new language" } },
  { key: "prototype", sphere: "business", emoji: "✏️", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/help.project_feedback-e23f61c254.webp",
    title: { ru: "Показать первый образец клиенту", en: "Show a first prototype to a customer" },
    description: { ru: "Проверить идею до затрат на производство", en: "Test an idea before spending on production" },
    step: { ru: "Нарисовать эскиз и спросить, что в нём непонятно", en: "Sketch the idea and ask what seems unclear" } },
  { key: "clay", sphere: "experience", emoji: "🏺", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/help.one_hour_skill-13dbdb4f3e.webp",
    title: { ru: "Слепить чашку своими руками", en: "Make a cup by hand" },
    description: { ru: "Попробовать гончарное дело в открытой мастерской", en: "Try pottery at an open studio" },
    step: { ru: "Найти день открытых дверей в мастерской", en: "Look up the next pottery studio open day" } },
  { key: "readingcorner", sphere: "purchases", emoji: "📚", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/habit.read_daily-921dde0ad4.webp",
    title: { ru: "Устроить уголок для чтения", en: "Make a reading nook" },
    description: { ru: "Уютное место для книги из того, что уже есть дома", en: "A cosy spot made from things already at home" },
    step: { ru: "Переставить кресло к свету и положить рядом книгу", en: "Move a chair into the light and put a book beside it" } }
] satisfies MiniSeed[]).map(seed);

/** Round 4: joys for this week, mostly free or cheap. */
export const SMALL_CARDS: DreamSeed[] = ([
  { key: "slowbreakfast", sphere: "health", emoji: "☀️", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/habit.phone_free_morning-a4f56dfbb6.webp",
    title: { ru: "Завтрак без спешки", en: "A slow breakfast" },
    description: { ru: "Первые двадцать минут утра без уведомлений", en: "The first twenty minutes of the morning without notifications" },
    step: { ru: "Оставить телефон на зарядке за пределами кухни", en: "Charge the phone outside the kitchen" } },
  { key: "sketch", sphere: "experience", emoji: "🎨", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/habit.weekly_progress_post-de4a3d6a48.webp",
    title: { ru: "Нарисовать вид из окна", en: "Draw the view from my window" },
    description: { ru: "Увидеть знакомый двор глазами художника", en: "See a familiar street through an artist’s eyes" },
    step: { ru: "Взять карандаш и за пять минут набросать силуэты домов", en: "Take five minutes to sketch the rooftops in pencil" } },
  { key: "sunrise", sphere: "health", emoji: "🌅", price: 0, title: { ru: "Встретить рассвет", en: "Watch the sunrise" }, description: { ru: "Одно утро, когда ты просыпаешься ради красоты", en: "One morning you wake up just for beauty" }, step: { ru: "Поставить будильник на завтрашний рассвет", en: "Set an alarm for tomorrow's sunrise" } },
  { key: "book", sphere: "learning", emoji: "📖", price: 15, title: { ru: "Книга, от которой не оторваться", en: "A book you can't put down" }, description: { ru: "Вечер с чаем и историей, которая захватывает", en: "An evening with tea and a gripping story" }, step: { ru: "Выбрать книгу из трёх советов друзей", en: "Pick a book from three friends' tips" } },
  { key: "massage", sphere: "health", emoji: "💆", price: 40, title: { ru: "Массаж без повода", en: "A massage for no reason" }, description: { ru: "Час, когда о тебе заботятся", en: "An hour of being cared for" }, step: { ru: "Найти мастера рядом с отзывами", en: "Find a well-reviewed place nearby" } },
  { key: "picnic", sphere: "relations", emoji: "🧺", price: 20, title: { ru: "Пикник на выходных", en: "A weekend picnic" }, description: { ru: "Плед, вкусное и любимые люди на траве", en: "A blanket, good food and your people on the grass" }, step: { ru: "Выбрать место и позвать двоих", en: "Pick a spot and invite two people" } },
  { key: "cook", sphere: "experience", emoji: "🍝", price: 15, title: { ru: "Ужин по новому рецепту", en: "Dinner from a new recipe" }, description: { ru: "Блюдо, которое ты давно хотел(а) попробовать", en: "A dish you've wanted to try for ages" }, step: { ru: "Сохранить рецепт и список продуктов", en: "Save the recipe and the shopping list" } },
  { key: "museum", sphere: "experience", emoji: "🖼", price: 15, title: { ru: "Выставка, которая вдохновит", en: "An exhibition that inspires" }, description: { ru: "Пара часов среди красоты и идей", en: "A couple of hours among beauty and ideas" }, step: { ru: "Посмотреть афишу на эти выходные", en: "Check what's on this weekend" } },
  { key: "detox", sphere: "health", emoji: "📵", price: 0, title: { ru: "День без телефона", en: "A day without the phone" }, description: { ru: "Тишина в голове и время на себя", en: "Quiet in your head and time for yourself" }, step: { ru: "Выбрать день и предупредить близких", en: "Pick the day and tell your people" } },
  { key: "flowers", sphere: "purchases", emoji: "💐", price: 10, title: { ru: "Свежие цветы дома", en: "Fresh flowers at home" }, description: { ru: "Маленькая вещь, от которой дома светлее", en: "A small thing that makes home brighter" }, step: { ru: "Купить букет по дороге домой", en: "Buy a bunch on the way home" } },
  { key: "dance", sphere: "health", emoji: "💃", price: 20, title: { ru: "Пробный урок танцев", en: "A trial dance class" }, description: { ru: "Час, когда тело вспоминает радость", en: "An hour when the body remembers joy" }, step: { ru: "Найти студию с пробным занятием", en: "Find a studio with a trial class" } },
  { key: "stars", sphere: "experience", emoji: "🌌", price: 0, title: { ru: "Ночь под звёздами", en: "A night under the stars" }, description: { ru: "Выехать туда, где видно Млечный Путь", en: "Go where you can see the Milky Way" }, step: { ru: "Найти тёмное место в часе езды", en: "Find a dark spot an hour away" } }
] satisfies MiniSeed[]).map(seed);

/** Round 5: wishes made with other people. */
export const PEOPLE_CARDS: DreamSeed[] = ([
  { key: "swap", sphere: "learning", emoji: "🤝", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/money.course_month-8f43b02ad5.webp",
    title: { ru: "Обменяться навыками за вечер", en: "Trade skills in an evening" },
    description: { ru: "По полчаса на то, чему каждый может научить другого", en: "Take half an hour each to teach each other something" },
    step: { ru: "Написать другу, что могу показать и чему хочу научиться", en: "Tell a friend what you can teach and what you want to learn" } },
  { key: "walktalk", sphere: "relations", emoji: "👟", price: 0,
    image: "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/catalog/wishes/help.walk_partner-28c05f5694.webp",
    title: { ru: "Вернуть прогулки со старым другом", en: "Restart walks with an old friend" },
    description: { ru: "Снова общаться вживую после долгой переписки", en: "Catch up in person after months of messages" },
    step: { ru: "Предложить другу два времени для прогулки", en: "Suggest two times for a walk" } },
  { key: "buddy", sphere: "health", emoji: "👟", price: 0, title: { ru: "Напарник для пробежек", en: "A running buddy" }, description: { ru: "Вдвоём легче не бросить и веселее бежать", en: "Two make it easier to keep going and more fun" }, step: { ru: "Предложить пробежку одному знакомому", en: "Ask one friend to run with you" } },
  { key: "neighbors", sphere: "relations", emoji: "🏘", price: 0, title: { ru: "Свои люди рядом", en: "Your people nearby" }, description: { ru: "Соседи, к которым можно зайти и попросить помощи", en: "Neighbours you can drop by and ask for help" }, step: { ru: "Вступить в сообщество «Соседи и взаимопомощь»", en: "Join the Neighbours and mutual help community" } },
  { key: "dinner", sphere: "relations", emoji: "🍷", price: 40, title: { ru: "Ужин для друзей у себя", en: "Dinner for friends at home" }, description: { ru: "Тёплый вечер, после которого все ближе", en: "A warm evening that brings everyone closer" }, step: { ru: "Выбрать дату и написать в общий чат", en: "Pick a date and post it in the group chat" } },
  { key: "volunteer", sphere: "relations", emoji: "🤲", price: 0, title: { ru: "Помогать тем, кому нужно", en: "Help people who need it" }, description: { ru: "Пара часов в месяц, которые меняют чью-то неделю", en: "A couple of hours a month that change someone's week" }, step: { ru: "Найти одну инициативу в своём городе", en: "Find one initiative in your city" } },
  { key: "studybuddy", sphere: "learning", emoji: "🧠", price: 0, title: { ru: "Учиться вместе с другом", en: "Learn together with a friend" }, description: { ru: "Один курс на двоих и встречи раз в неделю", en: "One course for two and a weekly meet-up" }, step: { ru: "Предложить другу тему, которую оба хотите", en: "Suggest a topic you both want to learn" } },
  { key: "mentor", sphere: "career", emoji: "🧭", price: 0, title: { ru: "Наставник, который верит в тебя", en: "A mentor who believes in you" }, description: { ru: "Человек на шаг впереди, который подскажет путь", en: "Someone a step ahead who shows the way" }, step: { ru: "Написать одному человеку, чьим путём восхищаешься", en: "Message one person whose path you admire" } },
  { key: "team", sphere: "business", emoji: "🛠", price: 0, title: { ru: "Своя команда для проекта", en: "Your own project team" }, description: { ru: "Люди, с которыми идея становится делом", en: "People who turn an idea into a project" }, step: { ru: "Описать идею в одном сообщении для сообщества", en: "Describe the idea in one post for a community" } },
  { key: "familytrip", sphere: "experience", emoji: "🚐", price: 300, title: { ru: "Выходные всей семьёй", en: "A weekend with the whole family" }, description: { ru: "Поездка, которую потом вспоминают годами", en: "A trip everyone remembers for years" }, step: { ru: "Спросить у всех, куда хочется", en: "Ask everyone where they'd like to go" } },
  { key: "club", sphere: "experience", emoji: "🎲", price: 30, title: { ru: "Клуб по интересам", en: "A club for your hobby" }, description: { ru: "Каждую неделю люди, с которыми одна волна", en: "Every week, people on your wavelength" }, step: { ru: "Найти встречу по своему хобби рядом", en: "Find a meet-up for your hobby nearby" } },
  { key: "parentstech", sphere: "relations", emoji: "📱", price: 0, title: { ru: "Родители на связи легко", en: "Parents connected with ease" }, description: { ru: "Настроить им видеозвонки и полезные приложения", en: "Set up video calls and useful apps for them" }, step: { ru: "Договориться о часе вместе на выходных", en: "Agree on an hour together this weekend" } }
] satisfies MiniSeed[]).map(seed);

/** Every ready wish idea the person doesn't have yet: «Лента дел» shows them as cards to watch, ordered by interest. */
export function catalogIdeas(locale: string, ownedTitles: string[] = []): DreamCard[] {
  const key = (text: string) => text.trim().toLowerCase();
  const owned = new Set(ownedTitles.map(key));
  return DREAM_CARDS_ALL().filter((seed) => !owned.has(key(seed.title.ru)) && !owned.has(key(seed.title.en))).map((seed) => fromSeed(seed, locale));
}

function DREAM_CARDS_ALL(): DreamSeed[] {
  return [...DREAM_CARDS, ...CLOSER_CARDS, ...SPECIFIC_CARDS, ...SMALL_CARDS, ...PEOPLE_CARDS];
}

/** What the server keeps about the series (GET /api/dreams/state). */
export type DreamWishLite = { id: string; title: string; category: string | null; price: number | null; level: number; imageUrl: string | null };
export type DreamState = {
  /** ISO time each round was finished (1 = the first quest answered). */
  doneAt: Record<string, string | null>;
  /** Rounds whose quest reward is claimed. */
  completed: Record<string, boolean>;
  challengeIds: Record<string, string | null>;
  seen: string[];
  obstacle: string | null;
  wishes: DreamWishLite[];
  /** Core level and balance now (core_accounts). */
  level: number;
  core: number;
};

export function emptyDreamState(): DreamState {
  return { doneAt: {}, completed: {}, challengeIds: {}, seen: [], obstacle: null, wishes: [], level: 0, core: 0 };
}

export const DREAM_MAP_STORAGE = { unlocked: "oa.dreamMap.unlocked", steps: "oa.dreamMap.steps", today: "oa.dreamMap.todayStep" } as const;
export const DREAM_STEP_EVENT = "oa:dream-step";

/** Wishes the person's level has reached (priced ones only: free ones are open from the start). */
export function unlockedWishIds(state: Pick<DreamState, "wishes" | "level">): string[] {
  return state.wishes.filter((wish) => wish.level > 0 && wish.level <= state.level).map((wish) => wish.id);
}

/** New unlocks since the device last looked; the first look only remembers, so nobody gets a burst of old ones. */
export function newUnlocks(current: string[], storedRaw: string | null): { fresh: string[]; store: string } {
  let known: string[] | null = null;
  try { const parsed = storedRaw ? JSON.parse(storedRaw) : null; known = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : null; } catch { known = null; }
  const fresh = known ? current.filter((id) => !known.includes(id)) : [];
  return { fresh, store: JSON.stringify(Array.from(new Set([...(known ?? []), ...current])).slice(-200)) };
}

/** The small first step of a wish: remembered when it was liked, or the ready card's own step, or a gentle default. */
export function dreamStepFor(title: string, locale: string, remembered: Record<string, string> = {}): string {
  const key = title.trim().toLowerCase();
  if (remembered[key]) return remembered[key];
  const lang = locale === "ru" ? "ru" : "en";
  for (const card of [...DREAM_CARDS_ALL()]) {
    if (card.title.ru.toLowerCase() === key || card.title.en.toLowerCase() === key) return card.step[lang];
  }
  return lang === "ru" ? `10 минут: записать, с чего начнёшь «${title}»` : `10 minutes: write down how you'll start "${title}"`;
}

/** The ready Nova message when a wish opens; the person still presses Send. */
export function dreamUnlockPrompt(title: string, price: number | null, level: number, locale: string): string {
  if (locale === "ru") return `Моё желание «${title}»${price ? ` (примерно $${price})` : ""} открылось: мой уровень ${level}. Как мне его получить: можно ли взять его в рассрочку из дохода Core, что для этого нужно, и какие есть варианты дешевле или быстрее?`;
  return `My wish "${title}"${price ? ` (about $${price})` : ""} just opened: my level is ${level}. How do I get it: can I take it in installments from Core income, what do I need for that, and are there cheaper or faster options?`;
}

/** What the person promised for today. */
export type DreamTodayStep = { wishId: string; title: string; step: string; day: string; done: boolean };

export function parseTodayStep(raw: string | null): DreamTodayStep | null {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<DreamTodayStep>) : null;
    if (!value || typeof value.title !== "string" || typeof value.step !== "string" || typeof value.day !== "string") return null;
    return { wishId: String(value.wishId ?? ""), title: value.title.slice(0, 120), step: value.step.slice(0, 160), day: value.day, done: value.done === true };
  } catch {
    return null;
  }
}

function localDay(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Where a round stands for the person today: one round a day, in order. */
export function dreamRoundStatus(state: DreamState, round: number, now: Date): "done" | "claim" | "open" | "tomorrow" | "locked" {
  if (state.completed[String(round)]) return "done";
  if (state.doneAt[String(round)]) return "claim";
  const previous = state.doneAt[String(round - 1)];
  if (!previous) return "locked";
  return localDay(previous) < localDay(now) ? "open" : "tomorrow";
}

/** Entry from Wishes uses the same proofs and day boundary as the quest cards. */
export function currentDreamRound(state: DreamState, now: Date) {
  for (const round of [1, ...DREAM_ROUNDS.map((item) => item.round)]) {
    if (state.completed[round]) continue;
    const status = round === 1 ? (state.doneAt[1] ? "claim" : "open") : dreamRoundStatus(state, round, now);
    return { round, status, challengeId: state.challengeIds[round] ?? null };
  }
  return { round: DREAM_ROUNDS[DREAM_ROUNDS.length - 1].round, status: "done" as const, challengeId: null };
}

export function dreamEntryMode(target: ReturnType<typeof currentDreamRound>): "quest" | "claim" | "free" {
  if (!target.challengeId) return "free";
  if (target.status === "open") return "quest";
  return target.status === "claim" ? "claim" : "free";
}

/** Wish sphere from a saved category (same map as the feed). */
export function sphereOfCategory(category: string | null): DreamSphere {
  const key = (category ?? "").toLowerCase();
  if (["finance", "items"].includes(key)) return "money";
  if (["business", "creativity"].includes(key)) return "business";
  if (key === "career") return "career";
  if (key === "education") return "learning";
  if (["health", "sports", "self"].includes(key)) return "health";
  if (key === "relations") return "relations";
  if (["travel", "experience"].includes(key)) return "experience";
  if (["home", "style"].includes(key)) return "purchases";
  return "experience";
}

/** An AI card after validation, before it becomes a deck card. */
export type DreamAiCard = { title: string; description: string; sphere: DreamSphere; price: number; step: string; emoji: string };

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export function normalizeDreamAi(value: unknown, limit: 8 | 10 = 8): { say: string; cards: DreamAiCard[] } | null {
  if (!value || typeof value !== "object") return null;
  const input = value as { say?: unknown; cards?: unknown };
  const cards: DreamAiCard[] = [];
  for (const raw of Array.isArray(input.cards) ? input.cards.slice(0, limit) : []) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = clean(item.title, 60);
    const sphere = DREAM_SPHERES.includes(item.sphere as DreamSphere) ? (item.sphere as DreamSphere) : null;
    const price = Math.round(Number(item.price));
    if (!title || !sphere || !Number.isFinite(price) || price < 0 || price > 500000) continue;
    const emoji = clean(item.emoji, 8);
    cards.push({ title, description: clean(item.description, 110), sphere, price, step: clean(item.step, 90) || title, emoji: emoji && !/[a-zа-я0-9]/i.test(emoji) ? emoji : SPHERE_LOOK[sphere].emoji });
  }
  const say = clean(input.say, 240);
  if (cards.length < 2) return null;
  return { say, cards };
}

function fromSeed(card: DreamSeed, locale: string): DreamCard {
  const lang = locale === "ru" ? "ru" : "en";
  return { id: card.key, title: card.title[lang], description: card.description[lang], imageUrl: card.image, category: card.category, cost: dreamPriceLabel(card.price, lang), price: card.price, level: dreamLevel(card.price), step: card.step[lang], sphere: card.sphere, emoji: card.emoji, gradient: card.gradient };
}

export function aiDreamCard(card: DreamAiCard, index: number, round: number, locale: string): DreamCard {
  const look = SPHERE_LOOK[card.sphere];
  return { id: `ai${round}-${index}`, title: card.title, description: card.description, imageUrl: null, category: look.category, cost: dreamPriceLabel(card.price, locale), price: card.price, level: dreamLevel(card.price), step: card.step, sphere: card.sphere, emoji: card.emoji, gradient: look.gradient };
}

/**
 * The deck of a round: AI cards first (personal), then ready cards nobody has shown this person yet, spheres
 * they liked first. Cards whose title is already among their wishes never come back.
 */
export function dreamRoundDeck(round: number, state: DreamState, locale: string, ai: DreamAiCard[] = []): DreamCard[] {
  const def = dreamRoundDef(round);
  if (!def) return [];
  const seen = new Set(state.seen);
  const owned = new Set(state.wishes.map((wish) => wish.title.trim().toLowerCase()));
  const spheres = new Set(state.wishes.map((wish) => sphereOfCategory(wish.category)));
  const rank = (card: DreamCard) => (spheres.has((card.sphere ?? "experience") as DreamSphere) ? 0 : 1);
  const fresh = (card: DreamCard) => !seen.has(card.id) && !owned.has(card.title.trim().toLowerCase());
  const library = def.kind === "small" ? SMALL_CARDS.map((card) => fromSeed(card, locale))
    : def.kind === "people" ? PEOPLE_CARDS.map((card) => fromSeed(card, locale))
    : def.kind === "refine" ? [...SPECIFIC_CARDS.map((card) => fromSeed(card, locale)), ...dreamDeck(locale)]
    : [...CLOSER_CARDS.map((card) => fromSeed(card, locale)), ...dreamDeck(locale)];
  const ready = library.filter(fresh).sort((a, b) => rank(a) - rank(b));
  const personal = ai.map((card, index) => aiDreamCard(card, index, round, locale)).filter(fresh);
  const aiShare = def.kind === "refine" ? 8 : 5;
  const matching = ready.filter((card) => spheres.has((card.sphere ?? "") as DreamSphere));
  const options = def.kind === "refine" && matching.length ? matching : ready;
  const deck = [...personal.slice(0, aiShare), ...options];
  if (!deck.length) deck.push(...DREAM_CARDS_ALL().map((card) => fromSeed(card, locale)).filter(fresh));
  const unique = deck.filter((card, index) => deck.findIndex((other) => other.title === card.title) === index);
  return unique.slice(0, 18);
}

/** Free browsing never writes quest history. Rotate skipped cards only after fresh ones. */
export function freeDreamDeck(state: DreamState, locale: string, ai: DreamAiCard[], recent: string[], random = Math.random): DreamCard[] {
  const titleKey = (text: string) => text.trim().toLowerCase();
  const owned = new Set(state.wishes.map((wish) => titleKey(wish.title)));
  const interests = new Set(state.wishes.map((wish) => sphereOfCategory(wish.category)));
  const seen = new Set([...state.seen, ...recent]);
  const cards = [
    ...DREAM_CARDS_ALL().filter((seed) => !owned.has(titleKey(seed.title.ru)) && !owned.has(titleKey(seed.title.en))).map((seed) => fromSeed(seed, locale)),
    ...ai.slice(0, 10).map((card, index) => aiDreamCard(card, index, 0, locale))
  ].filter((card) => {
    const key = titleKey(card.title);
    if (owned.has(key)) return false;
    owned.add(key);
    return true;
  });
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const specific = new Set(SPECIFIC_CARDS.map((card) => card.key));
  const result: DreamCard[] = [];
  for (const repeat of [false, true]) {
    const pool = cards.filter((card) => seen.has(card.id) === repeat);
    const matches = (card: DreamCard) => interests.has(card.sphere as DreamSphere);
    // Per 20: 10 familiar, 5 concrete variants, 3 new directions and 2 wildcards.
    for (let slot = 0; pool.length; slot++) {
      const index = slot % 2 === 0 ? pool.findIndex(matches)
        : slot % 4 === 1 ? pool.findIndex((card) => matches(card) && (specific.has(card.id) || card.id.startsWith("ai0-")))
        : slot % 20 < 12 ? pool.findIndex((card) => !matches(card)) : 0;
      result.push(...pool.splice(Math.max(0, index), 1));
    }
  }
  return result;
}

/** Map position of a wish: sector by sphere, distance by level (0 in the centre ring, 20+ at the edge). */
export function wishMapPoint(sphere: DreamSphere, level: number, index: number, size: number): { x: number; y: number } {
  const sector = DREAM_SPHERES.indexOf(sphere);
  const spread = ((index * 37) % 60) / 60 - 0.5; // stable jitter inside the sector
  const angle = ((sector + 0.5 + spread * 0.7) / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
  const radius = (size / 2) * (0.2 + 0.72 * Math.min(1, Math.max(0, level) / 20));
  return { x: size / 2 + Math.cos(angle) * radius, y: size / 2 + Math.sin(angle) * radius };
}

const UI: Record<"ru" | "en", Record<string, string>> = {
  ru: {
    available: "Доступен новый раунд",
    free: "Свободная лента",
    freeHint: "Сохраняй то, что нравится. Здесь нет заданий и наград.",
    more: "Листать дальше",
    saved: "Сохранено в «Мои желания»",
    saveFailed: "Не удалось сохранить желание. Попробуй ещё раз.",
    roundLabel: "Раунд {n} из 5",
    open: "Открыть ленту",
    tomorrow: "Следующий раунд откроется завтра",
    locked: "Откроется после предыдущего раунда",
    claim: "Забрать награду",
    claimRound: "Сохранить и забрать награду",
    map: "Карта желаний",
    mapSay: "Это твоя карта на сегодня. Чем дальше от центра, тем выше уровень. Каждый раунд её дополняет.",
    mapYou: "ты · {n}",
    mapEmpty: "Пока пусто: собери желания в ленте",
    thinking: "Подбираю под тебя…",
    rewardRound: "+$1 в Core за раунд",
    nextTomorrow: "Завтра раунд {n}: «{title}»",
    seriesDone: "Ты прошёл(а) все 5 раундов. Карта будет расти вместе с тобой.",
    myMap: "Моя карта желаний",
    shareMap: "Поделиться картой {year}",
    finish: "Готово · {n}",
    unlockTitle: "Желание открылось!",
    unlockSay: "Ты дорос(ла) до уровня желания «{title}». Спроси Нову, как его получить: рассрочка из дохода Core или ближайшие шаги.",
    unlockAsk: "Как получить «{title}»",
    stepToday: "Сделаю сегодня",
    stepLabel: "Шаг на сегодня",
    stepTo: "к желанию «{title}»",
    stepDone: "Сделал(а)!",
    stepOther: "Другой шаг",
    stepYay: "Шаг сделан. Как прошло?",
    stepTell: "Рассказать Нове",
    stepChosen: "Шаг на сегодня выбран: он ждёт тебя в Заданиях.",
    cardOf: "{i} из {n}"
  },
  en: {
    available: "New round available",
    free: "Free discovery",
    freeHint: "Save what you like. No quests or rewards here.",
    more: "Keep exploring",
    saved: "Saved to My wishes",
    saveFailed: "Could not save this wish. Try again.",
    roundLabel: "Round {n} of 5",
    open: "Open the feed",
    tomorrow: "The next round opens tomorrow",
    locked: "Opens after the previous round",
    claim: "Take the reward",
    claimRound: "Save and take the reward",
    map: "Wish map",
    mapSay: "This is your map for today. The further from the centre, the higher the level. Every round adds to it.",
    mapYou: "you · {n}",
    mapEmpty: "Empty for now: collect wishes in the feed",
    thinking: "Picking for you…",
    rewardRound: "+$1 to Core for the round",
    nextTomorrow: "Tomorrow round {n}: “{title}”",
    seriesDone: "You finished all 5 rounds. The map will grow with you.",
    myMap: "My wish map",
    shareMap: "Share my {year} map",
    finish: "Done · {n}",
    unlockTitle: "A wish just opened!",
    unlockSay: "You've reached the level of \u201c{title}\u201d. Ask Nova how to get it: an installment from Core income or the next steps.",
    unlockAsk: "How to get \u201c{title}\u201d",
    stepToday: "I'll do it today",
    stepLabel: "Today's step",
    stepTo: "towards \u201c{title}\u201d",
    stepDone: "Done!",
    stepOther: "Another step",
    stepYay: "Step done. How did it go?",
    stepTell: "Tell Nova",
    stepChosen: "Today's step is set: it waits for you in Tasks.",
    cardOf: "{i} of {n}"
  }
};

export function roundUi(key: string, locale: string, values: Record<string, string | number> = {}): string {
  const text = UI[locale === "ru" ? "ru" : "en"][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}
