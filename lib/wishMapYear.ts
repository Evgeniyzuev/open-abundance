// «Карта желаний на 2027»: the New Year version of the dream feed for people who came by an ad or post tagged
// wishmap2027 (utm_campaign, ?cohort= or Telegram startapp). Only texts change, plus a button that saves the wish map
// as a 9:16 picture. Pure, so scripts/verify-wish-map-year.mjs runs it.

export const WISH_MAP_YEAR = 2027;
export const WISH_MAP_YEAR_TAG = "wishmap2027";

/** True when the link that brought the person carries the wishmap2027 tag. */
export function isWishMapYearCampaign(context: { campaign?: string | null; cohortId?: string | null } | null | undefined): boolean {
  if (!context) return false;
  return [context.campaign, context.cohortId].some((value) => typeof value === "string" && value.toLowerCase().includes(WISH_MAP_YEAR_TAG));
}

const TEXT: Record<"ru" | "en", Record<string, string>> = {
  ru: {
    introTitle: "Карта желаний на {year}",
    introText: "Листай мечты: вправо «хочу», влево «не моё». Соберу твою карту желаний на {year} и покажу первый шаг к главному.",
    boardTitle: "Твоя карта желаний на {year}",
    mapTitle: "Карта желаний · {year}",
    cardTitle: "Моя карта желаний",
    cardFooter: "Собери свою за 3 минуты",
    cardMore: "и ещё {n}",
    save: "Сохранить карту картинкой",
    making: "Рисую…",
    share: "Поделиться",
    download: "Скачать",
    holdHint: "Или нажми на картинку и удерживай, чтобы сохранить.",
    close: "Закрыть"
  },
  en: {
    introTitle: "Wish map for {year}",
    introText: "Swipe through dreams: right for \u201cI want it\u201d, left for \u201cnot mine\u201d. I'll build your wish map for {year} and show the first step to the main one.",
    boardTitle: "Your wish map for {year}",
    mapTitle: "Wish map · {year}",
    cardTitle: "My wish map",
    cardFooter: "Make yours in 3 minutes",
    cardMore: "and {n} more",
    save: "Save the map as a picture",
    making: "Drawing…",
    share: "Share",
    download: "Download",
    holdHint: "Or press and hold the picture to save it.",
    close: "Close"
  }
};

export function wishMapYearUi(key: string, locale: string, values: Record<string, string | number> = {}): string {
  const text = TEXT[locale === "ru" ? "ru" : "en"][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(name === "year" ? values.year ?? WISH_MAP_YEAR : values[name] ?? ""));
}

/** Wish titles for the picture: main wish first, at most `max`, the rest counted. */
export function wishMapCardLines(titles: string[], mainTitle: string | null, max = 5): { lines: string[]; more: number } {
  const clean = titles.map((title) => title.replace(/\s+/g, " ").trim()).filter(Boolean);
  const unique = [...new Set(mainTitle ? [mainTitle.trim(), ...clean] : clean)].filter(Boolean);
  return { lines: unique.slice(0, max).map((title) => (title.length > 38 ? `${title.slice(0, 37)}…` : title)), more: Math.max(0, unique.length - max) };
}

export function wishMapFileName(): string {
  return `wish-map-${WISH_MAP_YEAR}.png`;
}
