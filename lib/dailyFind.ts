// «Звезда дня» (founder 2026-12-01, docs/PATH_EXPERIENCE.md): one find a day sits in the fog next to the trail. It
// opens after any task done today; inside is a small surprise (a thought, a question, a tiny step), never money.
// Pure, so scripts/verify-star-map-contract.mjs checks it.

export type FindState = "locked" | "ready" | "opened";
export type Find = { key: string; title: string; text: string; step: string };

type Text = { ru: string; en: string };
const FINDS: Array<{ key: string; title: Text; text: Text; step: Text }> = [
  { key: "two-minutes", title: { ru: "Правило двух минут", en: "The two-minute rule" }, text: { ru: "Большое дело проще начать с версии на две минуты. Начатое тянет продолжить.", en: "A big thing is easier to start as a two-minute version. Started things pull you on." }, step: { ru: "Выбери одно дело и сделай первые две минуты.", en: "Pick one thing and do its first two minutes." } },
  { key: "thank-you", title: { ru: "Спасибо из прошлого", en: "A thank-you from the past" }, text: { ru: "Вспомни человека, который однажды помог тебе, даже чуть-чуть.", en: "Think of someone who once helped you, even a little." }, step: { ru: "Напиши ему одну строчку благодарности.", en: "Send them one line of thanks." } },
  { key: "tiny-win", title: { ru: "Маленькая победа", en: "A tiny win" }, text: { ru: "Мозг запоминает прогресс, когда его замечают. Вчерашний шаг тоже считается.", en: "The brain keeps progress it notices. Yesterday's step counts too." }, step: { ru: "Запиши одну вещь, которая получилась за неделю.", en: "Write down one thing that worked this week." } },
  { key: "wish-picture", title: { ru: "Картинка желания", en: "A picture of the wish" }, text: { ru: "Желание с картинкой вспоминается чаще. Чем конкретнее, тем ближе.", en: "A wish with a picture comes to mind more often. The more concrete, the closer." }, step: { ru: "Добавь к главному желанию картинку.", en: "Add a picture to your main wish." } },
  { key: "ask", title: { ru: "Попроси", en: "Ask" }, text: { ru: "Люди охотно помогают, когда просьба конкретная и маленькая.", en: "People like to help when the ask is small and concrete." }, step: { ru: "Попроси одного человека об одной маленькой помощи.", en: "Ask one person for one small help." } },
  { key: "walk", title: { ru: "Десять минут шагом", en: "Ten minutes on foot" }, text: { ru: "Короткая прогулка возвращает ясность лучше, чем ещё одна лента.", en: "A short walk brings clarity back better than one more feed." }, step: { ru: "Выйди на десять минут без телефона в руке.", en: "Go out for ten minutes without the phone in hand." } },
  { key: "why", title: { ru: "Зачем", en: "Why" }, text: { ru: "Когда знаешь, зачем, легче выбрать, что делать сегодня.", en: "Knowing why makes it easier to choose what to do today." }, step: { ru: "Допиши к желанию одно предложение: «Это мне нужно, чтобы…»", en: "Add one line to your wish: \"I need this so that…\"" } },
  { key: "remove", title: { ru: "Убери одно", en: "Remove one thing" }, text: { ru: "Иногда шаг вперёд — это убрать то, что мешает.", en: "Sometimes a step forward is removing what is in the way." }, step: { ru: "Отпишись от одного канала, который только забирает время.", en: "Unfollow one channel that only takes your time." } },
  { key: "story", title: { ru: "Чужая тропа", en: "Someone else's trail" }, text: { ru: "Чужой путь подсказывает, что твой тоже возможен.", en: "Someone else's path hints that yours is possible too." }, step: { ru: "Найди в ленте историю, которая зацепит, и поставь ей ♥.", en: "Find a story in the feed that catches you and give it a ♥." } },
  { key: "evening", title: { ru: "Крючок на завтра", en: "A hook for tomorrow" }, text: { ru: "Тот, кто вечером знает первый шаг на завтра, начинает быстрее.", en: "Who knows tomorrow's first step tonight starts faster." }, step: { ru: "Запиши, с чего начнёшь завтра.", en: "Write down how you'll start tomorrow." } },
  { key: "teach", title: { ru: "Объясни другому", en: "Explain it to someone" }, text: { ru: "Лучший способ понять — рассказать кому-то простыми словами.", en: "The best way to understand is to tell someone in plain words." }, step: { ru: "Расскажи другу одну вещь, которую узнал недавно.", en: "Tell a friend one thing you learned recently." } },
  { key: "rest", title: { ru: "Пауза тоже шаг", en: "A pause is a step too" }, text: { ru: "Отдых без вины возвращает силы на завтра.", en: "Rest without guilt brings back strength for tomorrow." }, step: { ru: "Выбери 15 минут сегодня только для себя.", en: "Choose 15 minutes today just for yourself." } }
];

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/** Today's find for a person: stable for the day, different for different people. */
export function pickFind(day: string, userId: string, locale: string): Find {
  const item = FINDS[hash(`${day}:${userId}`) % FINDS.length];
  const lang = locale === "ru" ? "ru" : "en";
  return { key: item.key, title: item.title[lang], text: item.text[lang], step: item.step[lang] };
}

/** Locked until a task is done today; opened once the person has looked inside today. */
export function findState(tasksDoneToday: number, openedDay: string | null, day: string): FindState {
  if (openedDay === day) return "opened";
  return tasksDoneToday > 0 ? "ready" : "locked";
}

export const FIND_OPENED_KEY = "oa.starMap.findOpened";
export const HERO_STEP_KEY = "oa.starMap.heroStep";
export const FIND_COUNT = FINDS.length;
