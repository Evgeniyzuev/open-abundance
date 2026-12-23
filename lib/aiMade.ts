// «Сделает ИИ» (CONTENT-001, docs/CONTENT_ON_DEMAND_PLAN.md): the catalog of things Open Abundance's AI makes for people,
// with real examples, and the free postcard that is drawn by code right in the browser. No imports: tested directly by node
// (scripts/verify-ai-made.mjs). Only the postcard is live; the other items show an example and «скоро» without a price,
// because first-wave prices are not approved yet.

export type MadeLang = "ru" | "en";

/** The task «Открытка близкому»: counted when someone registers through the QR on your postcard (utm_source below). */
export const POSTCARD_REFERRAL_LOGIC = "postcard_referral";
export const POSTCARD_UTM_SOURCE = "postcard";
type L = { ru: string; en: string };

export const MADE_LANGS: MadeLang[] = ["ru", "en"];

export function madeLang(value: unknown): MadeLang {
  return typeof value === "string" && value.toLowerCase().startsWith("ru") ? "ru" : "en";
}

// ---------- Postcard ----------

export type OccasionKey = "newyear" | "birthday" | "thanks" | "anyday";
export type CardStyleKey = "chalk" | "night" | "soft";

export const OCCASIONS: { key: OccasionKey; label: L; greeting: L; wishes: L[] }[] = [
  {
    key: "newyear",
    label: { ru: "Новый год", en: "New Year" },
    greeting: { ru: "С Новым годом", en: "Happy New Year" },
    wishes: [
      { ru: "Пусть этот год принесёт то, о чём ты давно мечтаешь, и людей, с которыми хочется это разделить.", en: "May this year bring what you have long been dreaming of, and people to share it with." },
      { ru: "Желаю тёплых вечеров, смелых решений и чуда, которое случится не по расписанию.", en: "Wishing you warm evenings, brave decisions and a miracle that comes off schedule." },
      { ru: "Пусть все задуманные желания сбудутся по одному маленькому шагу каждый день.", en: "May every wish come true, one small step every day." }
    ]
  },
  {
    key: "birthday",
    label: { ru: "День рождения", en: "Birthday" },
    greeting: { ru: "С днём рождения", en: "Happy Birthday" },
    wishes: [
      { ru: "Пусть в этом году будет больше поводов смеяться, чем поводов волноваться.", en: "May this year give you more reasons to laugh than to worry." },
      { ru: "Желаю сил на большие мечты и людей рядом, которые в них верят.", en: "Wishing you strength for big dreams and people nearby who believe in them." },
      { ru: "Пусть всё, что ты делаешь с любовью, возвращается к тебе умноженным.", en: "May everything you do with love come back to you multiplied." }
    ]
  },
  {
    key: "thanks",
    label: { ru: "Спасибо", en: "Thank you" },
    greeting: { ru: "Спасибо", en: "Thank you" },
    wishes: [
      { ru: "Твоя помощь очень много для меня значит. Такие люди делают мир добрее.", en: "You helped me a lot. People like you make the world kinder." },
      { ru: "За поддержку, за время и за то, что ты рядом, когда это важно.", en: "For your support, your time and for being there when it matters." },
      { ru: "Маленькое спасибо за большое дело.", en: "A small thank you for a big deed." }
    ]
  },
  {
    key: "anyday",
    label: { ru: "Просто так", en: "Just because" },
    greeting: { ru: "Привет", en: "Hi" },
    wishes: [
      { ru: "Просто хочу сказать: ты классный человек, и как здорово, что ты есть.", en: "Just want to say you are a great person and I am glad you exist." },
      { ru: "Пусть сегодня случится что-то хорошее. Например, эта открытка.", en: "May something good happen today. This postcard, for example." },
      { ru: "Ты справишься. А если нужно, я рядом.", en: "You will make it. And if you need me, I am here." }
    ]
  }
];

export const CARD_STYLES: { key: CardStyleKey; label: L }[] = [
  { key: "chalk", label: { ru: "Доска", en: "Chalkboard" } },
  { key: "night", label: { ru: "Ночь", en: "Night" } },
  { key: "soft", label: { ru: "Нежный", en: "Soft" } }
];

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
export const NAME_MAX = 40;
export const WISH_MAX = 220;
export const FROM_MAX = 40;

export function findOccasion(key: unknown) {
  return OCCASIONS.find((occasion) => occasion.key === key) ?? OCCASIONS[0];
}

/** Removes control characters and extra spaces and cuts to the limit (by characters, not bytes). */
export function cleanCardText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, max).join("");
}

/** «С Новым годом, Маша!» or «С Новым годом!» without a name. */
export function cardTitle(occasion: OccasionKey, name: string, lang: MadeLang): string {
  const greeting = findOccasion(occasion).greeting[lang];
  const who = cleanCardText(name, NAME_MAX);
  return who ? `${greeting}, ${who}!` : `${greeting}!`;
}

/** Splits text into lines no wider than maxWidth, measured by measure(); a word longer than a line is cut by characters. */
export function wrapLines(text: string, maxWidth: number, measure: (value: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (measure(word) <= maxWidth) {
      line = word;
      continue;
    }
    let part = "";
    for (const char of Array.from(word)) {
      if (measure(part + char) > maxWidth && part) {
        lines.push(part);
        part = char;
      } else part += char;
    }
    line = part;
  }
  if (line) lines.push(line);
  return lines;
}

/** Biggest font size from the list at which the text fits into maxLines lines. */
export function fitText(text: string, maxWidth: number, maxLines: number, sizes: number[], measureAt: (value: string, size: number) => number) {
  for (const size of sizes) {
    const lines = wrapLines(text, maxWidth, (value) => measureAt(value, size));
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: wrapLines(text, maxWidth, (value) => measureAt(value, size)).slice(0, maxLines) };
}

/** Same input gives the same picture: decorations are placed by a seeded generator. */
export function seededRandom(seedText: string): () => number {
  let seed = 2166136261;
  for (const char of seedText) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    seed ^= seed >>> 16;
    return (seed >>> 0) / 4294967296;
  };
}

export function postcardFileName(occasion: OccasionKey, name: string): string {
  const slug = cleanCardText(name, NAME_MAX)
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  return `oa-postcard-${occasion}${slug ? `-${slug}` : ""}.png`;
}

// ---------- Catalog ----------

export type MadeItem = {
  key: string;
  title: L;
  what: L;
  status: "free" | "soon";
  example: { kind: "postcard" } | { kind: "videos" } | { kind: "text"; text: L } | { kind: "none" };
};

/** Real videos made by the OA shorts template (tools/shorts, docs/VIDEO_SHORTS.md), already published in the feed. */
export const MADE_VIDEOS: { key: string; title: L; video: string; poster: string }[] = [
  { key: "money-chalk", title: { ru: "Деньги: ролик-доска", en: "Money: chalkboard clip" }, video: "editorial/shorts/c17c2ed6-686d-4c64-93d3-be53994bf2ac.mp4", poster: "editorial/shorts/5e6c6b2d-e1e3-4b3d-aacf-770840f3bfe8.jpg" },
  { key: "dream-job-3d", title: { ru: "Работа мечты: 3D-сцена", en: "Dream job: 3D scene" }, video: "editorial/shorts/ce3435e1-2772-4aab-a9db-2dea74b5cb29.mp4", poster: "editorial/shorts/dab01fdf-ffd9-4919-8ed8-1018deda2af7.jpg" },
  { key: "job-market", title: { ru: "Рынок труда: бумажный стиль", en: "Job market: paper style" }, video: "editorial/shorts/4059ed7e-615f-4c3a-91cd-9c7d72708985.mp4", poster: "editorial/shorts/28ef111d-f227-4251-8b21-4676d430812f.jpg" },
  { key: "mark-17", title: { ru: "История Марка с голосом", en: "Mark's story with voice" }, video: "editorial/shorts/3c0bd7e5-f5fb-4de1-b335-31184bf3d2f7.mp4", poster: "editorial/shorts/172ced34-1c53-47fc-a961-a09c9e22261d.jpg" }
];

export const MEDIA_BASE = "https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev";

export const MADE_ITEMS: MadeItem[] = [
  {
    key: "postcard",
    title: { ru: "Открытка", en: "Postcard" },
    what: { ru: "Имя, повод и пожелание. Готова сразу, можно сохранить и отправить.", en: "A name, an occasion and a wish. Ready at once, save it and send it." },
    status: "free",
    example: { kind: "postcard" }
  },
  {
    key: "poem",
    title: { ru: "Стих или поздравление", en: "Poem or greeting" },
    what: { ru: "Нова напишет под человека и повод. Попроси в чате.", en: "Nova writes one for the person and the occasion. Ask in the chat." },
    status: "free",
    example: {
      kind: "text",
      text: {
        ru: "Пусть год придёт без суеты,\nС горячим чаем у окна,\nИ все задуманные мечты\nСбываются — шаг за шагом, сполна.",
        en: "Let the new year come in slow,\nWith tea and snow outside the pane,\nAnd every dream you dare to grow\nCome true, step by step, again."
      }
    }
  },
  {
    key: "video",
    title: { ru: "Короткое видео", en: "Short video" },
    what: { ru: "Ролик 15–30 секунд с текстом, движением и голосом: поздравление, история, реклама твоего дела.", en: "A 15–30 second clip with text, motion and voice: a greeting, a story, an ad for your business." },
    status: "soon",
    example: { kind: "videos" }
  },
  {
    key: "tale",
    title: { ru: "Сказка с героем", en: "Fairy tale with a hero" },
    what: { ru: "Новогодняя или любая сказка, где герой носит имя ребёнка или друга. Текст, картинки и видео из кадров.", en: "A New Year or any fairy tale where the hero has the name of a child or friend. Text, pictures and a video from the frames." },
    status: "soon",
    example: {
      kind: "text",
      text: {
        ru: "В ночь перед Новым годом с верхушки ёлки пропала звезда. Маша надела шарф, взяла фонарик и пошла по следам искр через заснеженный двор…",
        en: "On New Year's Eve the star vanished from the top of the tree. Masha put on her scarf, took a torch and followed the trail of sparks across the snowy yard…"
      }
    }
  },
  {
    key: "song",
    title: { ru: "Песня", en: "Song" },
    what: { ru: "Слова про человека и музыка. Пока делаем только слова.", en: "Lyrics about the person and music. For now only the lyrics." },
    status: "soon",
    example: { kind: "none" }
  },
  {
    key: "custom",
    title: { ru: "Своя задача", en: "Your own task" },
    what: { ru: "Опиши, что нужно: тексты, оформление, план, картинки. ИИ оценит объём и скажет срок.", en: "Describe what you need: texts, design, a plan, pictures. The AI estimates the work and the timing." },
    status: "soon",
    example: { kind: "none" }
  }
];

export const MADE_TEXT = {
  title: { ru: "Сделает ИИ", en: "Made by AI" },
  intro: { ru: "ИИ Open Abundance делает открытки, стихи, видео и сказки для тебя и твоих близких. Открытку можно сделать прямо сейчас, бесплатно.", en: "Open Abundance's AI makes postcards, poems, videos and fairy tales for you and the people you love. Make a postcard right now, for free." },
  makeCard: { ru: "Сделать открытку", en: "Make a postcard" },
  free: { ru: "Бесплатно", en: "Free" },
  soon: { ru: "Скоро", en: "Soon" },
  examples: { ru: "Пример", en: "Example" },
  forWhom: { ru: "Кому", en: "To" },
  forWhomPlaceholder: { ru: "Имя, например Маша", en: "A name, e.g. Anna" },
  occasion: { ru: "Повод", en: "Occasion" },
  wish: { ru: "Пожелание", en: "Wish" },
  anotherWish: { ru: "Другой текст", en: "Another text" },
  from: { ru: "От кого (необязательно)", en: "From (optional)" },
  style: { ru: "Стиль", en: "Style" },
  save: { ru: "Сохранить картинку", en: "Save picture" },
  share: { ru: "Отправить", en: "Send" },
  saved: { ru: "Готово. Открытка сохранена.", en: "Done. The postcard is saved." },
  askNova: { ru: "Попросить Нову", en: "Ask Nova" },
  footer: { ru: "сделано ИИ · Open Abundance", en: "made by AI · Open Abundance" },
  fromPrefix: { ru: "—", en: "—" },
  openApp: { ru: "Открыть Open Abundance", en: "Open Open Abundance" },
  qrCaption: { ru: "Сделай свою", en: "Make yours" },
  note: { ru: "Открытка рисуется прямо на твоём телефоне: имя и текст никуда не отправляются.", en: "The postcard is drawn right on your phone: the name and text are not sent anywhere." }
} satisfies Record<string, L>;
