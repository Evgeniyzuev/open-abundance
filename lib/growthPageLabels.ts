import type { GrowthGroupKey } from "@/lib/growthPage";

// Texts of the public growth page and its picture. ru for Russian-speaking owners, en for everyone else.
export const GROWTH_LABELS = {
  ru: {
    eyebrow: "Моё изобилие растёт",
    verified: "Подтверждено Open Abundance",
    verifiedNote: "Цифры посчитаны по учёту системы, а не написаны от руки.",
    updated: (date: string) => `Обновлено ${date}`,
    coreNow: "Ядро (Core) сейчас",
    from: (value: string) => `было ${value}`,
    days: (n: number) => `${n} ${plural(n, "день", "дня", "дней")} в Open Abundance`,
    curve: "Как росло Ядро",
    earned: "Заработано своими действиями",
    split: "Откуда рост",
    groups: {
      invested: "Вложил сам",
      actions: "За дела и задания",
      invites: "За приглашения",
      income: "Доход Ядра, 0,0633% в день"
    } satisfies Record<GrowthGroupKey, string>,
    splitNote: "Приглашения всегда стоят отдельно: видно, сколько заработано делом, а сколько за людей.",
    level: "Уровень",
    tasks: "Заданий выполнено",
    wishes: "Желаний исполнено",
    wishList: "Исполненные желания",
    cta: "Повторить мой путь",
    ctaNote: "Откроются те же первые шаги с Новой, помощницей в приложении. Путь у каждого свой, и результат зависит от твоих действий.",
    share: "Поделиться",
    copied: "Ссылка скопирована",
    story: "Картинка для сторис",
    shareText: (name: string) => `${name}: моё изобилие растёт. Цифры подтверждены Open Abundance.`
  },
  en: {
    eyebrow: "My abundance is growing",
    verified: "Verified by Open Abundance",
    verifiedNote: "The numbers are counted from the system's ledger, not typed by hand.",
    updated: (date: string) => `Updated ${date}`,
    coreNow: "Core now",
    from: (value: string) => `was ${value}`,
    days: (n: number) => `${n} ${n === 1 ? "day" : "days"} in Open Abundance`,
    curve: "How Core grew",
    earned: "Earned by own actions",
    split: "Where the growth came from",
    groups: {
      invested: "Put in myself",
      actions: "For work and tasks",
      invites: "For invitations",
      income: "Core income, 0.0633% a day"
    } satisfies Record<GrowthGroupKey, string>,
    splitNote: "Invitations are always shown apart, so you can see what was earned by work and what by bringing people.",
    level: "Level",
    tasks: "Tasks done",
    wishes: "Wishes fulfilled",
    wishList: "Fulfilled wishes",
    cta: "Repeat my path",
    ctaNote: "You get the same first steps with Nova, the in-app helper. Everyone's path is their own, and the result depends on what you do.",
    share: "Share",
    copied: "Link copied",
    story: "Picture for stories",
    shareText: (name: string) => `${name}: my abundance is growing. Numbers verified by Open Abundance.`
  }
};

export type GrowthLabels = (typeof GROWTH_LABELS)["ru"];

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function growthMoney(value: number, locale: "ru" | "en"): string {
  const digits = value >= 10 ? 0 : 2;
  return `$${value.toLocaleString(locale === "ru" ? "ru-RU" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
