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

export type PlayCardKind = "dream" | "joke" | "person" | "flex" | "choice";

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

/** Story heroes are made up and say so: typical paths, not real people. */
export const PLAY_CARDS: PlayCard[] = [
  { key: "no-alarm", kind: "dream", emoji: "🏝", gradient: "linear-gradient(160deg,#0e5b8a,#5fc3e4)",
    title: { ru: "Просыпаться без будильника и работать откуда хочешь", en: "Wake up without an alarm and work from anywhere" }, yes: { freedom: 2, calm: 1 } },
  { key: "five-more", kind: "joke", emoji: "😴", gradient: "linear-gradient(160deg,#3a3f73,#9aa3e8)",
    title: { ru: "Будильник. «Ещё 5 минут». Будильник. «Ещё 5 минут».", en: "Alarm. «5 more minutes». Alarm. «5 more minutes»." },
    text: { ru: "И так шесть раз", en: "Six times in a row" }, yes: { freedom: 1, health: 1 } },
  { key: "lena-cakes", kind: "person", emoji: "🎂", gradient: "linear-gradient(160deg,#8a2a55,#f08fb4)",
    title: { ru: "Лена, 31: пекла торты друзьям, теперь 20 заказов в месяц", en: "Lena, 31: baked cakes for friends, now 20 orders a month" },
    text: { ru: "Начала с одного поста «пеку на заказ»", en: "It started with one post: «I bake to order»" }, yes: { create: 2, mastery: 1 } },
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
  { key: "dima-english", kind: "person", emoji: "🎧", gradient: "linear-gradient(160deg,#1f6f5c,#7fd1a7)",
    title: { ru: "Дима, 24, курьер: через год английского в дороге работает в международной команде", en: "Dima, 24, courier: a year of English on the road, now in an international team" },
    text: { ru: "Учил по 15 минут в день", en: "15 minutes a day" }, yes: { mastery: 2, freedom: 1 } },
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
  { key: "marina-toys", kind: "person", emoji: "🧸", gradient: "linear-gradient(160deg,#8a4a2a,#f0c08f)",
    title: { ru: "Марина, 38, мама двоих: шьёт игрушки по вечерам, заказы из трёх городов", en: "Marina, 38, mum of two: sews toys in the evenings, orders from three cities" },
    text: { ru: "Начала с подарков для детей друзей", en: "It started with gifts for friends' kids" }, yes: { create: 1, warmth: 1, mastery: 1 } },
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
  freedom: { emoji: "🕊", name: { ru: "Свободный", en: "Free spirit" },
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
export function scoreAnswers(answers: PlayAnswer[], cards: PlayCard[] = PLAY_CARDS, missed: Trait[] = [], confirmed: Trait[] = []): TraitScores {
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
export function playResult(answers: PlayAnswer[], locale: PlayLocale, missed: Trait[] = [], cards: PlayCard[] = PLAY_CARDS, confirmed: Trait[] = []): PlayResult {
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
    .filter((card): card is PlayCard => Boolean(card && (card.kind === "dream" || card.kind === "flex" || card.kind === "person")))
    .map((card) => ({ card, fit: (card.yes?.[type] ?? 0) * 2 + (card.yes?.[second] ?? 0) }))
    .sort((a, b) => b.fit - a.fit);
  const wishes = liked.slice(0, 3).map(({ card }) => card.kind === "person" ? personWish(card, locale) : card.title[locale]);
  return { type, second, archetype: ARCHETYPES[type], wishes, scores };
}

function personWish(card: PlayCard, locale: PlayLocale): string {
  const title = card.title[locale];
  const name = title.split(",")[0];
  const what = title.includes(":") ? title.slice(title.indexOf(":") + 1).trim() : (card.text?.[locale] ?? "");
  return locale === "ru" ? `Как ${name}: ${what}` : `Like ${name}: ${what}`;
}

export function isTrait(value: unknown): value is Trait {
  return typeof value === "string" && (TRAITS as readonly string[]).includes(value);
}
