// «Хочу создавать» (founder 2026-12-02, docs/COORDINATION_LAYER_PLAN.md): four ways to create abundance in OA, each
// with one first step that opens a screen that already exists. Pure, so scripts/verify-create-roles-contract.mjs
// checks it. The chosen role lives only on the device and only changes which card is marked.

export type CreateRoleId = "creator" | "guide" | "organizer" | "builder";
type Text = { ru: string; en: string };
export type CreateRole = {
  id: CreateRoleId;
  title: Text;
  about: Text;
  step: Text;
  /** A screen id ("main.sub") the step opens, or an outside link. */
  target: { screen: string } | { href: string };
};

export const OPEN_WORKSHOP_URL = "https://github.com/Evgeniyzuev/open-abundance/blob/main/docs/OPEN_WORKSHOP.md";
export const CREATE_ROLE_KEY = "oa.createRole";

export const CREATE_ROLES: CreateRole[] = [
  {
    id: "creator",
    title: { ru: "Создатель", en: "Maker" },
    about: { ru: "Делаю товар или услугу, которые нужны людям.", en: "I make a product or a service people need." },
    step: { ru: "Выставить первое предложение в Маркете", en: "Put your first offer on the Market" },
    target: { screen: "wallet.market" }
  },
  {
    id: "guide",
    title: { ru: "Проводник", en: "Guide" },
    about: { ru: "Привожу людей и помогаю им освоиться.", en: "I bring people in and help them settle." },
    step: { ru: "Позвать друга по своей ссылке", en: "Invite a friend with your link" },
    target: { screen: "people.teams" }
  },
  {
    id: "organizer",
    title: { ru: "Организатор", en: "Organizer" },
    about: { ru: "Собираю людей вокруг общей цели, закупки или встречи.", en: "I gather people around a shared goal, purchase or meeting." },
    step: { ru: "Начать общий проект", en: "Start a shared project" },
    target: { screen: "challenges.projects" }
  },
  {
    id: "builder",
    title: { ru: "Строитель", en: "Builder" },
    about: { ru: "Помогаю строить сам Open Abundance: код, тексты, проверка.", en: "I help build Open Abundance itself: code, texts, testing." },
    step: { ru: "Взять задачу в Открытом цехе", en: "Take a task in the Open Workshop" },
    target: { href: OPEN_WORKSHOP_URL }
  }
];

const UI = {
  ru: {
    title: "Хочу создавать",
    lead: "Выбери, как тебе ближе создавать изобилие. Роль можно сменить в любой момент, она только подсказывает первый шаг.",
    chosen: "Твоя роль",
    board: "Нужно / Могу",
    boardLead: "Отметь, чем можешь помочь и что нужно тебе. Нова подберёт людей и передаст просьбу без имени, а знакомство будет только с согласия обоих.",
    tasks: "Задачи проекта",
    tasksLead: "Работа, которая двигает Open Abundance. Сделай, отправь короткую заметку или ссылку, и после проверки придёт награда.",
    mine: "Мои задачи",
    open: "Для всех",
    review: "На проверке у тебя",
    daily: "Каждый день",
    weekly: "Каждую неделю",
    once: "Один раз",
    due: "до {date}",
    done: "Готово",
    send: "Отправить",
    cancel: "Отмена",
    notePlaceholder: "Что сделано: пара строк или ссылка",
    submitted: "Отправлено, ждёт проверки",
    approved: "Засчитано",
    rejected: "Вернули, можно отправить снова",
    lockedLevel: "Откроется с уровня {n}",
    lockedSkill: "Нужна метка «Могу»: {skill}",
    approve: "Засчитать",
    reject: "Вернуть",
    error: "Не получилось. Попробуй ещё раз.",
    check: "Проверить",
    postPlaceholder: "Ссылка на твой пост",
    yourCodes: "Твой код для подписи поста:",
    noCodes: "Добавь свой аккаунт в Профиль → «Мои соцсети»: там появится код для подписи поста.",
    waitingBudget: "Проверено. Награда придёт, когда освободится недельный бюджет заданий."
  },
  en: {
    title: "I want to create",
    lead: "Pick the way of creating abundance that suits you. You can change it any time; it only suggests the first step.",
    chosen: "Your role",
    board: "Need / Can",
    boardLead: "Mark what you can help with and what you need. Nova finds people and passes the request on without a name; you meet only if both agree.",
    tasks: "Project tasks",
    tasksLead: "Work that moves Open Abundance forward. Do it, send a short note or a link, and the reward comes after a check.",
    mine: "My tasks",
    open: "For everyone",
    review: "Waiting for your check",
    daily: "Every day",
    weekly: "Every week",
    once: "Once",
    due: "by {date}",
    done: "Done",
    send: "Send",
    cancel: "Cancel",
    notePlaceholder: "What is done: a couple of lines or a link",
    submitted: "Sent, waiting for a check",
    approved: "Counted",
    rejected: "Returned, you can send it again",
    lockedLevel: "Opens at level {n}",
    lockedSkill: "Needs the «Can» tag: {skill}",
    approve: "Count it",
    reject: "Return",
    error: "That did not work. Try again.",
    check: "Check",
    postPlaceholder: "Link to your post",
    yourCodes: "Your code for the post caption:",
    noCodes: "Add your account in Profile → My social accounts: the code for the post caption appears there.",
    waitingBudget: "Checked. The reward comes once the weekly task budget frees up."
  }
} as const;

export type CreateUiKey = keyof (typeof UI)["ru"];

export function createUi(key: CreateUiKey, locale: string, values: Record<string, string | number> = {}): string {
  const text: string = UI[locale === "ru" ? "ru" : "en"][key];
  return Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text);
}

export function roleText(text: Text, locale: string): string {
  return text[locale === "ru" ? "ru" : "en"];
}

export function isCreateRoleId(value: unknown): value is CreateRoleId {
  return CREATE_ROLES.some((role) => role.id === value);
}
