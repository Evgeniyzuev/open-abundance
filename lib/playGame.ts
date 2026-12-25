/**
 * Swipe game for a newcomer's first two minutes (Evgen, 2026-12-24): a person just plays through a short feed of
 * dreams, little jokes, other people's stories, showy wins and «what matters more» choices; on the way Nova guesses
 * what the person values, and at the end the person gets a picture of themselves: a type, «you in 3 years», the top
 * wishes and one first step for two minutes. No sign-in, no money, everything stays on the device.
 * Pure and standalone so tests can import it.
 */

export type PlayLocale = "ru" | "en";
type Text = { ru: string; en: string };

/** The game's name lives here alone, so it can be swapped when the name is chosen. */
export const PLAY_GAME_NAME: Text = { ru: "Угадай, чего я хочу", en: "Guess what I want" };

export const TRAITS = ["freedom", "create", "warmth", "adventure", "status", "mastery", "health", "calm"] as const;
export type Trait = (typeof TRAITS)[number];
export type TraitScores = Record<Trait, number>;

export type PlayCardKind = "dream" | "joke" | "path" | "flex" | "choice";

export type PlayCard = {
  key: string;
  kind: PlayCardKind;
  emoji: string;
  gradient: string;
  title: Text;
  /** Second line: the story or a short detail. */
  text?: Text;
  /** What a «yes» adds. */
  yes?: Partial<TraitScores>;
  /** «What matters more» cards: two answers instead of yes / no. */
  options?: [{ label: Text; traits: Partial<TraitScores> }, { label: Text; traits: Partial<TraitScores> }];
};

/**
 * No made-up people (newcomer agents, 2026-12-24: «персонаж придуман» deflated the card): «path» cards tell a typical way
 * people start, without a name. Real stories go here only from public sources with a link.
 */
export const PLAY_CARDS: PlayCard[] = [
  { key: "no-alarm", kind: "dream", emoji: "🏝", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)",
    title: { ru: "Просыпаться без будильника и работать откуда хочешь", en: "Wake up without an alarm and work from anywhere" }, yes: { freedom: 2, calm: 1 } },
  { key: "five-more", kind: "joke", emoji: "😴", gradient: "linear-gradient(160deg,#3a3f73,#9aa3e8)",
    title: { ru: "Будильник. «Ещё 5 минут». Будильник. «Ещё 5 минут».", en: "Alarm. «5 more minutes». Alarm. «5 more minutes»." },
    text: { ru: "И так шесть раз", en: "Six times in a row" }, yes: { freedom: 1, health: 1 } },
  { key: "cakes", kind: "path", emoji: "🎂", gradient: "linear-gradient(160deg,#8a2a55,#f08fb4)",
    title: { ru: "От тортов для друзей до заказов каждую неделю", en: "From cakes for friends to orders every week" },
    text: { ru: "Часто начинается с одного поста «пеку на заказ»", en: "It often starts with one post: «I bake to order»" }, yes: { create: 2, mastery: 1 } },
  { key: "dream-car", kind: "flex", emoji: "🚘", gradient: "linear-gradient(160deg,#20304f,#5a7bd6)",
    title: { ru: "Машина мечты у твоего дома", en: "Your dream car outside your home" }, yes: { status: 2, freedom: 1 } },
  { key: "freedom-or-salary", kind: "choice", emoji: "⚖️", gradient: "linear-gradient(160deg,#2b4a5f,#86b7d1)",
    title: { ru: "Что важнее?", en: "What matters more?" },
    options: [
      { label: { ru: "Свобода: я решаю, когда работать", en: "Freedom: I decide when I work" }, traits: { freedom: 2, create: 1 } },
      { label: { ru: "Надёжность: зарплата каждое 1-е число", en: "Certainty: a salary on the 1st" }, traits: { calm: 2 } }
    ] },
  { key: "warm-home", kind: "dream", emoji: "🏡", gradient: "linear-gradient(160deg,#c46a1c,#ffd27a)",
    title: { ru: "Дом, где вечером собираются близкие", en: "A home where your people gather in the evening" }, yes: { warmth: 2, calm: 1 } },
  { key: "bank-app", kind: "joke", emoji: "🙈", gradient: "linear-gradient(160deg,#4a2a6e,#b48ae5)",
    title: { ru: "Открыл банковское приложение. Закрыл банковское приложение.", en: "Opened the bank app. Closed the bank app." }, yes: { calm: 1, freedom: 1 } },
  { key: "japan", kind: "dream", emoji: "🗾", gradient: "linear-gradient(160deg,#9b1c3a,#ff9a8b)",
    title: { ru: "Месяц в Японии, а потом ещё куда-нибудь", en: "A month in Japan, then somewhere else" }, yes: { adventure: 2, freedom: 1 } },
  { key: "english", kind: "path", emoji: "🎧", gradient: "linear-gradient(160deg,#1f6f5c,#7fd1a7)",
    title: { ru: "Английский по 15 минут в дороге, через год работа в международной команде", en: "English 15 minutes a day on the road, a year later an international team" },
    text: { ru: "Так меняют работу курьеры, кассиры, водители", en: "That's how couriers, cashiers and drivers switch jobs" }, yes: { mastery: 2, freedom: 1 } },
  { key: "marathon", kind: "flex", emoji: "🏅", gradient: "linear-gradient(160deg,#0f5f3a,#8be08f)",
    title: { ru: "Пробежать первый марафон и повесить медаль", en: "Run your first marathon and hang the medal" }, yes: { health: 2, status: 1 } },
  { key: "own-business", kind: "dream", emoji: "🚀", gradient: "linear-gradient(160deg,#3a2a7a,#8f7cf0)",
    title: { ru: "Своё дело, которое кормит", en: "A business of your own that pays" }, yes: { create: 2, freedom: 1 } },
  { key: "courses", kind: "joke", emoji: "📚", gradient: "linear-gradient(160deg,#5b4a1a,#e8c76a)",
    title: { ru: "Купил курс. Не открыл курс. Купил ещё один курс.", en: "Bought a course. Never opened it. Bought another one." }, yes: { mastery: 1, create: 1 } },
  { key: "weekend", kind: "choice", emoji: "🎒", gradient: "linear-gradient(160deg,#245a2e,#9bd48a)",
    title: { ru: "Выходной мечты?", en: "Dream day off?" },
    options: [
      { label: { ru: "Горы, палатка и никакой связи", en: "Mountains, a tent and no signal" }, traits: { adventure: 2, health: 1 } },
      { label: { ru: "Друзья, еда и смех до ночи", en: "Friends, food and laughing till late" }, traits: { warmth: 2 } }
    ] },
  { key: "i-pay", kind: "flex", emoji: "🥂", gradient: "linear-gradient(160deg,#6e1a4a,#f0a0c8)",
    title: { ru: "Сказать «я угощаю» и не считать", en: "Say «it's on me» and not count" }, yes: { status: 1, freedom: 1, warmth: 1 } },
  { key: "energy", kind: "dream", emoji: "🌿", gradient: "linear-gradient(160deg,#1f6f5c,#c4f0a0)",
    title: { ru: "Энергия с утра и тело, которое нравится", en: "Morning energy and a body you like" }, yes: { health: 2 } },
  { key: "toys", kind: "path", emoji: "🧸", gradient: "linear-gradient(160deg,#8a4a2a,#f0c08f)",
    title: { ru: "Игрушки по вечерам, пока дети спят, а заказы из других городов", en: "Toys in the evenings while the kids sleep, orders from other cities" },
    text: { ru: "Обычно начинают с подарков для детей друзей", en: "It usually starts with gifts for friends' kids" }, yes: { create: 1, warmth: 1, mastery: 1 } },
  { key: "cushion", kind: "dream", emoji: "🛡", gradient: "linear-gradient(160deg,#2a3a4a,#8fb0c8)",
    title: { ru: "Запас денег на полгода и спокойный сон", en: "Six months of savings and calm sleep" }, yes: { calm: 2 } },
  { key: "applause", kind: "flex", emoji: "🎤", gradient: "linear-gradient(160deg,#4a1a6e,#c88af0)",
    title: { ru: "Выйти на сцену и услышать аплодисменты", en: "Walk on stage and hear the applause" }, yes: { status: 2, mastery: 1 } }
];

/** After how many cards Nova makes a guess. */
export const GUESS_EVERY = 6;

export const TRAIT_WORDS: Record<Trait, Text> = {
  freedom: { ru: "свобода", en: "freedom" },
  create: { ru: "создавать своё", en: "making your own thing" },
  warmth: { ru: "близкие люди", en: "the people close to you" },
  adventure: { ru: "новые впечатления", en: "new experiences" },
  status: { ru: "признание и красивая жизнь", en: "recognition and a beautiful life" },
  mastery: { ru: "расти и учиться", en: "growing and learning" },
  health: { ru: "энергия и здоровье", en: "energy and health" },
  calm: { ru: "спокойствие и надёжность", en: "calm and certainty" }
};

export type Archetype = { name: Text; emoji: string; future: Text; step: Text };

export const ARCHETYPES: Record<Trait, Archetype> = {
  freedom: { emoji: "🕊", name: { ru: "Вольная птица", en: "Free spirit" },
    future: { ru: "Ты решаешь, когда и откуда работать. Доход приходит не только от одного начальника.", en: "You decide when and where you work. Income no longer comes from one boss only." },
    step: { ru: "Запиши одно дело, за которое тебе уже могли бы заплатить, кроме основной работы", en: "Write down one thing people could already pay you for, besides your main job" } },
  create: { emoji: "🚀", name: { ru: "Создатель", en: "Maker" },
    future: { ru: "У тебя своё маленькое дело: люди знают, к кому идти, и сами приводят друзей.", en: "You run a small thing of your own: people know who to come to and bring their friends." },
    step: { ru: "Напиши 3 вещи, которые ты умеешь лучше знакомых", en: "Write 3 things you do better than people you know" } },
  warmth: { emoji: "🤗", name: { ru: "Тёплый дом", en: "Warm home" },
    future: { ru: "Рядом свои люди, есть время на них, и денег хватает, чтобы не выбирать между работой и близкими.", en: "Your people are near, you have time for them, and money no longer forces a choice between work and family." },
    step: { ru: "Напиши сегодня одному близкому человеку, о котором давно думаешь", en: "Text one close person you've been thinking about" } },
  adventure: { emoji: "🧭", name: { ru: "Путешественник", en: "Explorer" },
    future: { ru: "Пара поездок в год стали нормой, а не мечтой: на них есть отдельная копилка и план.", en: "A couple of trips a year are normal, not a dream: there's a separate fund and a plan." },
    step: { ru: "Выбери место, куда поедешь, и узнай, сколько стоит билет", en: "Pick the place you'll go to and check the ticket price" } },
  status: { emoji: "👑", name: { ru: "Победитель", en: "Winner" },
    future: { ru: "Тобой гордятся, и есть чем похвастаться: результат, который видно, и вещи, которые ты заработал сам.", en: "People are proud of you and you have something to show: visible results and things you earned yourself." },
    step: { ru: "Напиши цель, которой через год будешь гордиться, и её первую цифру", en: "Write a goal you'll be proud of in a year, with its first number" } },
  mastery: { emoji: "🎯", name: { ru: "Мастер", en: "Master" },
    future: { ru: "Ты стал заметно лучше в своём деле, и за это платят больше: учёба превратилась в доход.", en: "You got clearly better at your craft and get paid more for it: learning turned into income." },
    step: { ru: "Выбери один навык и найди 15-минутный урок на сегодня", en: "Pick one skill and find a 15-minute lesson for today" } },
  health: { emoji: "⚡", name: { ru: "Энергия", en: "Energy" },
    future: { ru: "Просыпаешься бодрым, тело в форме, и на всё задуманное хватает сил.", en: "You wake up fresh, your body is in shape, and there's energy for everything you planned." },
    step: { ru: "Сегодня ляг на 30 минут раньше и выпей стакан воды утром", en: "Go to bed 30 minutes earlier tonight and drink a glass of water in the morning" } },
  calm: { emoji: "🛡", name: { ru: "Крепость", en: "Fortress" },
    future: { ru: "Есть запас на полгода, долги позади, и неожиданности больше не пугают.", en: "There's six months of savings, debts are gone, and surprises no longer scare you." },
    step: { ru: "Запиши, сколько тебе нужно в месяц на жизнь: это первая цифра твоего запаса", en: "Write how much you need a month to live: that's the first number of your safety fund" } }
};

export type PlayAnswer = { key: string; choice: "yes" | "no" | 0 | 1 };

export function emptyScores(): TraitScores {
  return Object.fromEntries(TRAITS.map((trait) => [trait, 0])) as TraitScores;
}

function add(target: TraitScores, traits: Partial<TraitScores> | undefined, factor = 1) {
  if (!traits) return;
  for (const trait of TRAITS) target[trait] += (traits[trait] ?? 0) * factor;
}

/** A «no» counts a little against, so a person who skips everything still gets an honest, mild picture. */
export function scoreAnswers(answers: PlayAnswer[], cards: PlayCard[] = ALL_PLAY_CARDS, missed: Trait[] = [], confirmed: Trait[] = []): TraitScores {
  const scores = emptyScores();
  const byKey = new Map(cards.map((card) => [card.key, card]));
  for (const answer of answers) {
    const card = byKey.get(answer.key);
    if (!card) continue;
    if (card.options && (answer.choice === 0 || answer.choice === 1)) add(scores, card.options[answer.choice].traits);
    else if (answer.choice === "yes") add(scores, card.yes);
    else if (answer.choice === "no") add(scores, card.yes, -0.25);
  }
  // A wrong guess is the strongest signal: that trait is not the person's top one.
  for (const trait of missed) scores[trait] = scores[trait] * 0.4 - 1;
  for (const trait of confirmed) scores[trait] += 2;
  return scores;
}

export function rankTraits(scores: TraitScores): Trait[] {
  return [...TRAITS].sort((a, b) => scores[b] - scores[a] || TRAITS.indexOf(a) - TRAITS.indexOf(b));
}

/**
 * Nova's guess on the way: the strongest trait not yet asked about, said positively (no «X more than Y»: a parent
 * read «freedom over close people» as a reproach). A confirmed trait is not asked again.
 */
export function guessFor(scores: TraitScores, locale: PlayLocale, asked: Trait[] = []): { trait: Trait; text: string } {
  const ranked = rankTraits(scores).filter((trait) => !asked.includes(trait));
  const top = ranked[0] ?? "freedom";
  const text = locale === "ru"
    ? `Похоже, для тебя сейчас главное: ${TRAIT_WORDS[top].ru}. Угадала?`
    : `Looks like what matters most to you now is ${TRAIT_WORDS[top].en}. Did I guess right?`;
  return { trait: top, text };
}

export type PlayResult = {
  type: Trait;
  second: Trait;
  archetype: Archetype;
  wishes: string[];
  scores: TraitScores;
};

/** Final picture: type from the top trait, wishes from the liked dream/flex/story cards closest to the top two. */
export function playResult(answers: PlayAnswer[], locale: PlayLocale, missed: Trait[] = [], cards: PlayCard[] = ALL_PLAY_CARDS, confirmed: Trait[] = []): PlayResult {
  const scores = scoreAnswers(answers, cards, missed, confirmed);
  // A guess the person confirmed is their own word, so it names the type.
  const ranked = rankTraits(scores);
  const said = confirmed.length ? confirmed[confirmed.length - 1] : null;
  const type = said ?? ranked[0];
  const second = ranked.find((trait) => trait !== type) ?? ranked[1];
  const byKey = new Map(cards.map((card) => [card.key, card]));
  const liked = answers
    .filter((answer) => answer.choice === "yes")
    .map((answer) => byKey.get(answer.key))
    .filter((card): card is PlayCard => Boolean(card && (card.kind === "dream" || card.kind === "flex" || card.kind === "path")))
    .map((card) => ({ card, fit: (card.yes?.[type] ?? 0) * 2 + (card.yes?.[second] ?? 0) }))
    .sort((a, b) => b.fit - a.fit);
  const wishes = liked.slice(0, 3).map(({ card }) => card.title[locale]);
  return { type, second, archetype: ARCHETYPES[type], wishes, scores };
}

export function isTrait(value: unknown): value is Trait {
  return typeof value === "string" && (TRAITS as readonly string[]).includes(value);
}

/* ---------- Who the person is: one tap before the cards (newcomer agents asked for cards about their own life) ---------- */

export const ROLES = ["study", "job", "own", "kids", "search"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, Text & { emoji: string }> = {
  study: { emoji: "🎓", ru: "Учусь", en: "Studying" },
  job: { emoji: "💼", ru: "Работаю в найме", en: "Employed" },
  own: { emoji: "🧑‍💻", ru: "Своё дело или фриланс", en: "Own business or freelance" },
  kids: { emoji: "🧸", ru: "Дома с детьми", en: "At home with kids" },
  search: { emoji: "🔎", ru: "Ищу себя или работу", en: "Looking for my thing or a job" }
};

/** Two cards about the person's own life, shown right after the first card. */
export const ROLE_CARDS: Record<Role, PlayCard[]> = {
  study: [
    { key: "r-study-money", kind: "dream", emoji: "💸", gradient: "linear-gradient(160deg,#0f5f3a,#8be08f)",
      title: { ru: "Свои деньги, а не «мам, скинь»", en: "My own money, not «mum, send some»" }, yes: { freedom: 2, mastery: 1 } },
    { key: "r-study-abroad", kind: "dream", emoji: "🌍", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)",
      title: { ru: "Пожить год в другой стране", en: "Live a year in another country" }, yes: { adventure: 2, mastery: 1 } }
  ],
  job: [
    { key: "r-job-raise", kind: "flex", emoji: "📈", gradient: "linear-gradient(160deg,#3a2a7a,#8f7cf0)",
      title: { ru: "Зарплата в полтора раза больше за ту же работу", en: "One and a half times the pay for the same job" }, yes: { status: 1, calm: 1, mastery: 1 } },
    { key: "r-job-switch", kind: "joke", emoji: "🫠", gradient: "linear-gradient(160deg,#4a2a6e,#b48ae5)",
      title: { ru: "Воскресенье, 18:00. Уже думаешь о понедельнике.", en: "Sunday, 6 pm. Already thinking about Monday." }, yes: { freedom: 2, create: 1 } }
  ],
  own: [
    { key: "r-own-clients", kind: "dream", emoji: "📬", gradient: "linear-gradient(160deg,#20304f,#5a7bd6)",
      title: { ru: "Клиенты пишут сами, искать не нужно", en: "Clients come to you, no hunting" }, yes: { create: 1, calm: 1, status: 1 } },
    { key: "r-own-routine", kind: "dream", emoji: "🤖", gradient: "linear-gradient(160deg,#1f3a5f,#7fb0f0)",
      title: { ru: "ИИ делает рутину, ты делаешь любимое", en: "AI does the routine, you do what you love" }, yes: { freedom: 1, mastery: 1, create: 1 } }
  ],
  kids: [
    { key: "r-kids-hour", kind: "joke", emoji: "☕", gradient: "linear-gradient(160deg,#8a4a2a,#f0c08f)",
      title: { ru: "Горячий кофе, выпитый горячим. Мечта.", en: "Hot coffee, drunk while still hot. A dream." }, yes: { calm: 1, health: 1, freedom: 1 } },
    { key: "r-kids-income", kind: "dream", emoji: "🏡", gradient: "linear-gradient(160deg,#c46a1c,#ffd27a)",
      title: { ru: "Свой доход из дома, пока дети рядом", en: "My own income from home, with the kids nearby" }, yes: { warmth: 2, create: 1 } }
  ],
  search: [
    { key: "r-search-fire", kind: "dream", emoji: "🔥", gradient: "linear-gradient(160deg,#9b1c3a,#ff9a8b)",
      title: { ru: "Дело, от которого горят глаза", en: "Work that lights you up" }, yes: { create: 1, mastery: 2 } },
    { key: "r-search-valued", kind: "dream", emoji: "🤝", gradient: "linear-gradient(160deg,#245a2e,#9bd48a)",
      title: { ru: "Место, где тебя ценят и ждут", en: "A place where you're valued and expected" }, yes: { warmth: 1, status: 1, calm: 1 } }
  ]
};

/** Tomorrow's short deck: the reason to come back, promised on the result screen and opened the next day. */
export const DAY2_CARDS: PlayCard[] = [
  { key: "d2-sea", kind: "dream", emoji: "🌊", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)",
    title: { ru: "Квартира с видом на море", en: "A flat with a sea view" }, yes: { calm: 1, status: 1, adventure: 1 } },
  { key: "d2-friends", kind: "path", emoji: "👯", gradient: "linear-gradient(160deg,#8a2a55,#f08fb4)",
    title: { ru: "Собрать друзей в своё маленькое дело", en: "Gather friends into a small business together" },
    text: { ru: "Так появляются кофейни, студии и мастерские", en: "That's how cafés, studios and workshops begin" }, yes: { warmth: 1, create: 2 } },
  { key: "d2-gym", kind: "joke", emoji: "🏋️", gradient: "linear-gradient(160deg,#0f5f3a,#8be08f)",
    title: { ru: "Абонемент в зал: куплен. Зал: не найден.", en: "Gym membership: bought. Gym: not found." }, yes: { health: 2 } },
  { key: "d2-teach", kind: "flex", emoji: "🎓", gradient: "linear-gradient(160deg,#3a2a7a,#8f7cf0)",
    title: { ru: "Тебя зовут рассказать, как ты это сделал", en: "People invite you to tell how you did it" }, yes: { status: 1, mastery: 2 } },
  { key: "d2-choice", kind: "choice", emoji: "⚖️", gradient: "linear-gradient(160deg,#2b4a5f,#86b7d1)",
    title: { ru: "Что выберешь?", en: "Which one?" },
    options: [
      { label: { ru: "+30% к доходу, но переезд", en: "+30% income, but you have to move" }, traits: { status: 1, adventure: 2 } },
      { label: { ru: "Как сейчас, но 4 дня в неделю", en: "Same as now, but a 4-day week" }, traits: { freedom: 2, health: 1 } }
    ] },
  { key: "d2-garden", kind: "dream", emoji: "🌱", gradient: "linear-gradient(160deg,#1f6f5c,#c4f0a0)",
    title: { ru: "Свой огород и тишина за городом", en: "Your own garden and quiet outside the city" }, yes: { calm: 2, health: 1 } },
  { key: "d2-podcast", kind: "path", emoji: "🎙", gradient: "linear-gradient(160deg,#4a1a6e,#c88af0)",
    title: { ru: "От заметок в телефоне до своего блога с читателями", en: "From phone notes to a blog with readers" },
    text: { ru: "Обычно начинают с одного поста в неделю", en: "It usually starts with one post a week" }, yes: { create: 1, status: 1, mastery: 1 } },
  { key: "d2-parents", kind: "dream", emoji: "🎁", gradient: "linear-gradient(160deg,#c46a1c,#ffd27a)",
    title: { ru: "Подарить родителям поездку, о которой они мечтали", en: "Give your parents the trip they dreamed of" }, yes: { warmth: 2, status: 1 } }
];

export const ALL_PLAY_CARDS: PlayCard[] = [...PLAY_CARDS, ...ROLES.flatMap((role) => ROLE_CARDS[role]), ...DAY2_CARDS];

/** Day-one deck: the first card, then the two cards about the person's life, then the rest. */
export function deckFor(role: Role | null): PlayCard[] {
  if (!role) return PLAY_CARDS;
  return [PLAY_CARDS[0], ...ROLE_CARDS[role], ...PLAY_CARDS.slice(1)];
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/* ---------- Why this result: evidence from the person's own taps, so it is not a horoscope ---------- */

/** The person's own choices that pushed the type most: card titles or chosen answers, up to three. */
export function evidenceFor(answers: PlayAnswer[], type: Trait, locale: PlayLocale, cards: PlayCard[] = ALL_PLAY_CARDS): string[] {
  const byKey = new Map(cards.map((card) => [card.key, card]));
  const scored: { text: string; weight: number }[] = [];
  for (const answer of answers) {
    const card = byKey.get(answer.key);
    if (!card) continue;
    if (card.options && (answer.choice === 0 || answer.choice === 1)) {
      const option = card.options[answer.choice];
      scored.push({ text: option.label[locale], weight: (option.traits[type] ?? 0) + 0.5 });
    } else if (answer.choice === "yes" && card.yes) {
      scored.push({ text: card.title[locale], weight: card.yes[type] ?? 0 });
    }
  }
  return scored.filter((item) => item.weight > 0.5).sort((a, b) => b.weight - a.weight).slice(0, 3).map((item) => item.text);
}

/** Small honest observations from counts of the person's taps (what kind of cards they said yes to). */
export function insightsFor(answers: PlayAnswer[], locale: PlayLocale, cards: PlayCard[] = ALL_PLAY_CARDS): string[] {
  const byKey = new Map(cards.map((card) => [card.key, card]));
  const count = (kind: PlayCardKind, choice: "yes" | "no") => answers.filter((a) => byKey.get(a.key)?.kind === kind && a.choice === choice).length;
  const total = (kind: PlayCardKind) => answers.filter((a) => byKey.get(a.key)?.kind === kind).length;
  const out: string[] = [];
  const ru = locale === "ru";
  const paths = count("path", "yes"), flex = count("flex", "yes"), jokes = count("joke", "yes");
  if (paths > flex) out.push(ru ? `Чужие пути зацепили тебя больше, чем красивые вещи (${paths} против ${flex}): тебя ведут примеры, а не витрины.` : `Other people's paths moved you more than showy things (${paths} vs ${flex}): examples drive you, not shop windows.`);
  else if (flex > paths) out.push(ru ? `Красивые результаты цепляют тебя сильнее чужих историй (${flex} против ${paths}): тебе важно видеть, ради чего стараться.` : `Visible results grab you more than stories (${flex} vs ${paths}): you want to see what it's for.`);
  if (total("joke") > 0) out.push(jokes === total("joke")
    ? (ru ? "Узнаёшь себя во всех шутках. Смеяться над собой честно: редкий навык." : "You saw yourself in every joke. Being honest with yourself is rare.")
    : jokes === 0 ? (ru ? "Ни одна шутка не про тебя. Похоже, с режимом и деньгами у тебя порядок." : "No joke was about you. Looks like your routine and money are in order.")
      : (ru ? `Себя узнаёшь в ${jokes} шутках из ${total("joke")}.` : `You saw yourself in ${jokes} of ${total("joke")} jokes.`));
  const yes = answers.filter((a) => a.choice === "yes").length, asked = answers.filter((a) => a.choice === "yes" || a.choice === "no").length;
  if (asked >= 8) out.push(yes / asked > 0.7
    ? (ru ? `«Хочу» ${yes} раз из ${asked}: хочется многого сразу, значит, важно выбрать первое.` : `You said «want» ${yes} of ${asked} times: you want a lot, so picking the first matters.`)
    : yes / asked < 0.35
      ? (ru ? `«Хочу» только ${yes} раз из ${asked}: ты знаешь, чего не хочешь, и это уже половина пути.` : `«Want» only ${yes} of ${asked} times: you know what you don't want, which is half the way.`)
      : (ru ? `«Хочу» ${yes} раз из ${asked}: ты выбираешь, а не хватаешь всё подряд.` : `«Want» ${yes} of ${asked} times: you choose rather than grab everything.`));
  return out.slice(0, 2);
}

/** Traits the person shares with the friend whose result link brought them here (both top two). */
export function sharedWithFriend(mine: [Trait, Trait], friend: Trait[]): Trait[] {
  return mine.filter((trait) => friend.includes(trait));
}

/** The game's result as the guest's first-step answer and first wish, saved to the account after sign-in. */
export function playGuestQuest(result: PlayResult, locale: PlayLocale): { motives: ["own"]; note: string; wish?: { key: string; title: string } } {
  const note = `${result.archetype.emoji} ${result.archetype.name[locale]}. ${result.archetype.step[locale]}`.slice(0, 200);
  const title = result.wishes[0];
  return { motives: ["own"], note, ...(title ? { wish: { key: `play:${result.type}`, title: title.slice(0, 120) } } : {}) };
}
