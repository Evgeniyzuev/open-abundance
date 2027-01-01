// «Система сама узнаёт интересы» (Evgen, 2027-01-01): no questions, the person just scrolls cards and the app learns
// from what they do with them, like a TikTok or marketplace feed. How long a card stayed on screen, a quick flick past
// it, «Хочу», «Не моё», «Ещё такого», a finished step: each moves a score for the card's topic (a life sphere). Scores fade
// with time, so a new interest can overtake an old one. Ordering keeps exploring: topics the person has hardly seen
// still come up, so the feed never locks them into one bubble. Pure and standalone: components/TaskFeed.tsx,
// components/DreamFeed.tsx and scripts/verify-interest-profile.mjs share it. Lives on the device (localStorage).

export const INTEREST_TOPICS = ["health", "relations", "money", "career", "learning", "business", "experience", "purchases"] as const;
export type InterestTopic = (typeof INTEREST_TOPICS)[number];

/** What the person did with a card. Dwell signals come from time on screen, the rest from taps and swipes. */
export type InterestSignal = "skip" | "glance" | "view" | "read" | "want" | "more" | "notMine" | "done" | "wish";

export const SIGNAL_WEIGHT: Record<InterestSignal, number> = {
  skip: -0.4,
  glance: 0,
  view: 0.5,
  read: 1,
  want: 2,
  more: 1.5,
  notMine: -1.5,
  done: 2.5,
  wish: 1.5
};

const DWELL_SIGNALS: InterestSignal[] = ["skip", "glance", "view", "read"];
export const INTEREST_STORAGE = "oa.interestProfile";
/** A score halves in ten days without new signals. */
export const HALF_LIFE_MS = 10 * 24 * 60 * 60 * 1000;
/** Share of slots given to a random topic, so a person is never locked into what they liked first. */
export const EXPLORE_SHARE = 0.2;

type TopicStat = { score: number; shows: number; at: number };
export type InterestProfile = { v: 1; topics: Partial<Record<InterestTopic, TopicStat>>; /** Day the person was last told what Nova noticed. */ toldDay?: string };

export function emptyProfile(): InterestProfile {
  return { v: 1, topics: {} };
}

export function isTopic(value: unknown): value is InterestTopic {
  return typeof value === "string" && (INTEREST_TOPICS as readonly string[]).includes(value);
}

export function readProfile(raw: string | null): InterestProfile {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<InterestProfile>) : null;
    if (!value || value.v !== 1 || typeof value.topics !== "object" || !value.topics) return emptyProfile();
    const topics: InterestProfile["topics"] = {};
    for (const [key, stat] of Object.entries(value.topics)) {
      if (!isTopic(key) || !stat) continue;
      const score = Number((stat as TopicStat).score);
      const shows = Number((stat as TopicStat).shows);
      const at = Number((stat as TopicStat).at);
      if (![score, shows, at].every(Number.isFinite)) continue;
      topics[key] = { score: Math.max(-50, Math.min(50, score)), shows: Math.max(0, Math.min(10_000, Math.round(shows))), at };
    }
    return { v: 1, topics, toldDay: typeof value.toldDay === "string" ? value.toldDay : undefined };
  } catch {
    return emptyProfile();
  }
}

/** Time on screen → a signal. A flick under 1.5 s says «not this»; a very long stay is often a phone put down, so it counts as a view. */
export function dwellSignal(ms: number): InterestSignal {
  if (!Number.isFinite(ms) || ms < 1500) return "skip";
  if (ms < 4000) return "glance";
  if (ms < 12_000 || ms > 90_000) return "view";
  return "read";
}

function decayed(stat: TopicStat | undefined, now: number): TopicStat {
  if (!stat) return { score: 0, shows: 0, at: now };
  const age = Math.max(0, now - stat.at);
  const factor = Math.pow(0.5, age / HALF_LIFE_MS);
  return { score: stat.score * factor, shows: stat.shows * factor, at: now };
}

export function recordSignal(profile: InterestProfile, topic: InterestTopic | null | undefined, signal: InterestSignal, now = Date.now()): InterestProfile {
  if (!topic || !isTopic(topic)) return profile;
  const stat = decayed(profile.topics[topic], now);
  const next: TopicStat = {
    score: Math.max(-50, Math.min(50, stat.score + SIGNAL_WEIGHT[signal])),
    shows: stat.shows + (DWELL_SIGNALS.includes(signal) ? 1 : 0),
    at: now
  };
  return { ...profile, topics: { ...profile.topics, [topic]: next } };
}

/** Wishes the person already picked count as earlier choices (not saved: recomputed each time from their wishes). */
export function withPrior(profile: InterestProfile, counts: Partial<Record<string, number>>, now = Date.now()): InterestProfile {
  let out = profile;
  for (const [topic, count] of Object.entries(counts)) {
    if (!isTopic(topic) || !count) continue;
    const n = Math.min(5, count);
    for (let i = 0; i < n; i += 1) out = recordSignal(recordSignal(out, topic, "view", now), topic, "wish", now);
  }
  return out;
}

/** Average liking of a topic, pulled toward zero while there is little evidence. */
export function topicMean(profile: InterestProfile, topic: InterestTopic, now = Date.now()): number {
  const stat = decayed(profile.topics[topic], now);
  return stat.score / (stat.shows + 2);
}

function topicShows(profile: InterestProfile, topic: InterestTopic, now: number): number {
  return decayed(profile.topics[topic], now).shows;
}

/** Topics Nova can honestly say the person lingers on: enough cards seen and a clear positive lean. Best first, at most `limit`. */
export function topInterests(profile: InterestProfile, now = Date.now(), limit = 2): InterestTopic[] {
  return INTEREST_TOPICS
    .filter((topic) => topicShows(profile, topic, now) >= 1.9 && topicMean(profile, topic, now) >= 0.2)
    .sort((a, b) => topicMean(profile, b, now) - topicMean(profile, a, now))
    .slice(0, limit);
}

/** Topics the person keeps flicking past: shown rarely, never hidden. */
export function coldTopics(profile: InterestProfile, now = Date.now()): InterestTopic[] {
  return INTEREST_TOPICS.filter((topic) => topicShows(profile, topic, now) >= 2.9 && topicMean(profile, topic, now) <= -0.25);
}

/**
 * Order cards by what the person likes while still exploring. Each next slot goes to the topic with the best
 * upper bound (mean + an exploration bonus that is large for topics seen little, UCB1-style); a share of slots goes
 * to a random topic. Cards without a topic take part as a neutral topic. Within a topic the input order is kept.
 */
export function orderByInterest<T>(cards: T[], topicOf: (card: T) => InterestTopic | null | undefined, profile: InterestProfile, now = Date.now(), random: () => number = Math.random): T[] {
  const NONE = "none";
  const queues = new Map<string, T[]>();
  for (const card of cards) {
    const topic = topicOf(card);
    const key = topic && isTopic(topic) ? topic : NONE;
    const queue = queues.get(key) ?? [];
    queue.push(card);
    queues.set(key, queue);
  }
  const placed = new Map<string, number>();
  let total = INTEREST_TOPICS.reduce((sum, topic) => sum + topicShows(profile, topic, now), 0);
  const out: T[] = [];
  while (out.length < cards.length) {
    const open = [...queues.entries()].filter(([, queue]) => queue.length).map(([key]) => key);
    if (!open.length) break;
    let key: string;
    if (open.length > 1 && random() < EXPLORE_SHARE) {
      key = open[Math.min(open.length - 1, Math.floor(random() * open.length))];
    } else {
      const bound = (topic: string) => {
        const shows = (topic === NONE ? 0 : topicShows(profile, topic as InterestTopic, now)) + (placed.get(topic) ?? 0);
        const mean = topic === NONE ? 0.25 : topicMean(profile, topic as InterestTopic, now);
        return mean + Math.sqrt((2 * Math.log(total + 2)) / (shows + 1)) * 0.5;
      };
      key = open.reduce((best, topic) => (bound(topic) > bound(best) + 1e-9 ? topic : best), open[0]);
    }
    out.push((queues.get(key) as T[]).shift() as T);
    placed.set(key, (placed.get(key) ?? 0) + 1);
    total += 1;
  }
  return out;
}

// ---------- Topics of content without one ----------

const WORDS: Record<InterestTopic, string[]> = {
  health: ["здоров", "спорт", "бег", "трениров", "сон", "сна", "питан", "еда", "вес", "йог", "медитац", "дыхан", "врач", "энерги", "health", "sport", "run", "workout", "sleep", "food", "diet", "yoga", "meditat", "breath", "fitness"],
  relations: ["друг", "друз", "семь", "любов", "отношен", "дети", "ребён", "мама", "папа", "родител", "свидан", "общен", "одиноч", "friend", "family", "love", "relationship", "kids", "child", "parent", "date", "lonely"],
  money: ["деньг", "доход", "зарпл", "долг", "кредит", "ипотек", "экономи", "бюджет", "инвест", "сбереж", "крипт", "$", "₽", "money", "income", "salary", "debt", "loan", "budget", "invest", "saving", "crypto"],
  career: ["работ", "карьер", "ваканс", "резюме", "собеседов", "начальник", "должност", "профес", "job", "career", "resume", "interview", "promotion", "boss"],
  learning: ["учёб", "учеб", "курс", "книг", "язык", "английск", "навык", "науч", "урок", "learn", "course", "book", "language", "english", "skill", "study", "lesson"],
  business: ["бизнес", "своё дело", "свое дело", "клиент", "продаж", "заказ", "услуг", "стартап", "проект", "маркет", "магазин", "ии ", "нейросет", "business", "client", "customer", "sale", "order", "service", "startup", "shop", "ai "],
  experience: ["путешеств", "поездк", "море", "горы", "концерт", "фильм", "кино", "музык", "рисова", "творч", "хобби", "приключ", "игр", "travel", "trip", "sea", "mountain", "concert", "movie", "music", "draw", "art", "hobby", "adventure", "game"],
  purchases: ["купить", "покупк", "квартир", "дом ", "машин", "телефон", "ремонт", "мебел", "одежд", "подар", "buy", "purchase", "apartment", "house", "car", "phone", "furniture", "clothes", "gift"]
};

/** A rough topic for a post by its words; null when nothing matches clearly. */
export function guessTopic(text: string): InterestTopic | null {
  const value = ` ${text.toLowerCase()} `;
  let best: InterestTopic | null = null;
  let bestHits = 0;
  for (const topic of INTEREST_TOPICS) {
    const hits = WORDS[topic].reduce((sum, word) => sum + (value.includes(word) ? 1 : 0), 0);
    if (hits > bestHits) { best = topic; bestHits = hits; }
  }
  return best;
}

// ---------- Words ----------

const ABOUT: Record<InterestTopic, { ru: string; en: string }> = {
  health: { ru: "здоровье", en: "health" },
  relations: { ru: "близких людей", en: "the people close to you" },
  money: { ru: "деньги", en: "money" },
  career: { ru: "работу", en: "work" },
  learning: { ru: "учёбу", en: "learning" },
  business: { ru: "своё дело", en: "your own business" },
  experience: { ru: "впечатления", en: "new experiences" },
  purchases: { ru: "дом и покупки", en: "home and things" }
};

export function topicAbout(topic: InterestTopic, locale: string): string {
  return ABOUT[topic][locale === "ru" ? "ru" : "en"];
}

function joinAbout(topics: InterestTopic[], locale: string): string {
  const ru = locale === "ru";
  const words = topics.map((topic) => topicAbout(topic, locale));
  return words.length > 1 ? `${words.slice(0, -1).join(", ")} ${ru ? "и" : "and"} ${words.at(-1)}` : words[0] ?? "";
}

/** The line on a card of a topic the person lingers on. Only from what they did, never invented. */
export function interestHook(topic: InterestTopic, locale: string): string {
  return locale === "ru"
    ? `Ты дольше задерживаешься на карточках про ${topicAbout(topic, locale)}, поэтому их стало больше.`
    : `You stay longer on cards about ${topicAbout(topic, locale)}, so there are more of them now.`;
}

/** The Path card: what Nova noticed, or an invitation to just scroll while nothing is known yet. */
export function noticedLine(topics: InterestTopic[], locale: string): { title: string; body: string; action: string } {
  const ru = locale === "ru";
  if (!topics.length) {
    return ru
      ? { title: "Лента под тебя", body: "Ничего не спрашиваю. Просто листай: по тому, на чём ты задержишься, Нова поймёт, что тебе интересно.", action: "Листать" }
      : { title: "A feed made for you", body: "No questions. Just scroll: from what you linger on, Nova learns what interests you.", action: "Scroll" };
  }
  return ru
    ? { title: `Нова заметила: ты дольше смотришь карточки про ${joinAbout(topics, locale)}`, body: "Собрала сегодняшнюю ленту под это. Немного другого тоже будет, вдруг откроешь новое.", action: "Смотреть" }
    : { title: `Nova noticed: you linger on cards about ${joinAbout(topics, locale)}`, body: "Today's feed is built around it, with a little of everything else in case you find something new.", action: "Watch" };
}
