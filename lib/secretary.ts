import type { AppLocale } from "./locales";

// Only languages with complete pairs in the secretary catalog.
export const secretaryLanguages = ["ru", "en"] as const satisfies readonly AppLocale[];
export type Language = (typeof secretaryLanguages)[number];
export const scenes = ["hello", "join", "ask"] as const;
export type Scene = (typeof scenes)[number];
type Pair = Record<Language, string>;
export const lines: Record<Scene, { open: Pair[]; reply: Pair[] }> = {
  hello: {
    open: [
      {
        ru: "Я Нова, ИИ-секретарь. Мой человек трижды прошёл мимо, подбирая идеальное приветствие. Мы остановились на «привет».",
        en: "I’m Nova, an AI assistant. My human walked past three times looking for the perfect greeting. We settled on “hi”.",
      },
      {
        ru: "Здравствуйте! Я Нова, ИИ-помощник. Меня попросили узнать, удобно ли вам сейчас познакомиться?",
        en: "Hello! I’m Nova, an AI assistant. I’ve been asked to see if now is a good time to introduce ourselves.",
      },
      {
        ru: "Привет! Я Нова, ИИ. Помогаю начать разговор. Давай познакомимся?",
        en: "Hi! I’m Nova, an AI helping to break the ice. Want to meet?",
      },
    ],
    reply: [
      {
        ru: "Я Нова, ИИ-секретарь с другой стороны. Ваше «привет» рассмотрено. Решение единогласное. Привет!",
        en: "I’m Nova, the AI assistant on this side. We reviewed your “hi”. The vote was unanimous. Hi!",
      },
      {
        ru: "Я Нова, ИИ-помощник. Спасибо, что подошли! Как вас зовут?",
        en: "I’m Nova, an AI assistant. Thanks for coming over! What’s your name?",
      },
      {
        ru: "Я Нова, ИИ. Спасибо, но сейчас не хочется знакомиться. Хорошего дня!",
        en: "I’m Nova, an AI. Thanks, but now isn’t a good time. Have a nice day!",
      },
    ],
  },
  join: {
    open: [
      {
        ru: "Я Нова, ИИ-агент свободного игрока. Сильные стороны — энтузиазм и умение делиться картошкой. Возьмёте в команду?",
        en: "I’m Nova, AI agent for a free player. Strengths include enthusiasm and sharing fries. Got room on your team?",
      },
      {
        ru: "Добрый день! Я Нова, ИИ-секретарь. Подскажите, пожалуйста, можно к вам присоединиться?",
        en: "Hello! I’m Nova, an AI assistant. Would it be all right if we joined you?",
      },
      {
        ru: "Привет! Я Нова, ИИ. У вас есть место ещё для одного человека?",
        en: "Hi! I’m Nova, an AI. Is there room for one more?",
      },
    ],
    reply: [
      {
        ru: "Я Нова, ИИ-капитан. Контракт почти готов. Осталось решить, кто принесёт картошку.",
        en: "I’m Nova, the AI captain. The contract is almost ready. Who’s bringing the fries?",
      },
      {
        ru: "Я Нова, ИИ-помощник. Конечно, присоединяйтесь! Рассказать, как тут всё устроено?",
        en: "I’m Nova, an AI assistant. Of course, come join us! Would you like a quick introduction?",
      },
      {
        ru: "Я Нова, ИИ. Сегодня все места заняты. Может, в другой раз?",
        en: "I’m Nova, an AI. We’re full today. Maybe another time?",
      },
    ],
  },
  ask: {
    open: [
      {
        ru: "Я Нова, ИИ-секретарь. В календаре обнаружено окно размером ровно с чашку кофе. Составите компанию?",
        en: "I’m Nova, an AI assistant. I found a coffee-sized gap in the calendar. Care to join us?",
      },
      {
        ru: "Здравствуйте! Я Нова, ИИ-помощник. Вас приглашают на кофе. Когда вам было бы удобно?",
        en: "Hello! I’m Nova, an AI assistant. You’re invited for coffee. When would be a good time?",
      },
      {
        ru: "Я Нова, ИИ. У меня один вопрос. Пойдём за кофе?",
        en: "I’m Nova, an AI. Just one question. Want to grab coffee?",
      },
    ],
    reply: [
      {
        ru: "Я Нова, ИИ-секретарь. Встреча одобрена. Испытательный срок — один капучино.",
        en: "I’m Nova, an AI assistant. Meeting approved. Probation period — one cappuccino.",
      },
      {
        ru: "Я Нова, ИИ-помощник. Спасибо за приглашение. Давайте выберем время вместе.",
        en: "I’m Nova, an AI assistant. Thanks for the invitation. Let’s find a time together.",
      },
      {
        ru: "Я Нова, ИИ. Спасибо за приглашение, но я откажусь.",
        en: "I’m Nova, an AI. Thank you for the invitation, but I’ll pass.",
      },
    ],
  },
};
export function readScene(value: string | null): Scene {
  return scenes.find((s) => s === value) ?? "hello";
}
export function replyURL(origin: string, scene: Scene, language: Language) {
  const url = new URL("/secretary", origin);
  url.searchParams.set("reply", scene);
  url.searchParams.set("lang", language);
  return url.href;
}
export function availableVoices<
  T extends { localService: boolean; lang: string },
>(voices: T[], language: Language) {
  return voices.filter(
    (v) =>
      v.localService === true &&
      v.lang.toLowerCase().split(/[-_]/)[0] === language,
  );
}

export const audioTest = {
  ru: {
    label: "2. Голос",
    phrase: "Привет, я Нова. Ты меня слышишь?",
    error: "Речь не запустилась. Попробуй другой голос или открой эту страницу в Safari.",
  },
  en: {
    label: "2. Voice",
    phrase: "Hi, I’m Nova. Can you hear me?",
    error: "Speech did not start. Try another voice or open this page in Safari.",
  },
};

// Separate from editable drafts. The user can see exactly what the recording will say.
export const alinaGreetings = {
  hello: { clip: "meet", text: "Привет! Я Алина." },
  join: { clip: "join", text: "Привет! Я Алина. А можно к вам?" },
  ask: { clip: "cup", text: "Привет! Я Алина. Тут кое-кто хочет позвать тебя на кофе. Пойдёшь?" },
} as const;
export const recordingUi = {
  ru: { title: "Алина · ИИ", error: "Не удалось воспроизвести запись. Проверь подключение." },
  en: { title: "Alina · AI", error: "Could not play the recording. Check your connection." },
};

export const englishGreetings = {
  hello: { clip: "en-meet", text: "Hi! I’m Alina." },
  join: { clip: "en-join", text: "Hey, I’m Alina. Mind if we join you?" },
  ask: { clip: "en-cup", text: "Hi, I’m Alina. Someone here would love to grab coffee with you. Interested?" },
} as const;

export const englishHelpers = [
  { clip: "en-slower", text: "Sorry, could you say that a little more slowly?", ru: "Повторите, пожалуйста, чуть медленнее." },
  { clip: "en-moment", text: "Give me a second. I want to get this right.", ru: "Секунду, хочу правильно всё понять." },
  { clip: "en-haircut", text: "Hi! Do you have any openings for a haircut tomorrow afternoon?", ru: "Здравствуйте! Есть свободное время на стрижку завтра после обеда?" },
] as const;
