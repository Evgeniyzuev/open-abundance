// Checked offers for «Найди мне лучше» (founder 2026-12-26: recommend checked partner programs for now; Claude finds
// them from people's asks in the daily report). Rules, docs/LIFE_LOOP_PLAN.md 4.1:
// - Nova's own three ways stay first: the best option for the person comes before any offer, with or without a link.
// - partner: true only for a link from the founder's own partner account; such links are labelled «партнёрская ссылка».
// - No loans, credit cards, investments, crypto trading or gambling, whatever they pay.
// - Each entry says who checked it and when; Claude adds entries in the daily procedure (docs/DAILY_PROCEDURE.md, 1б).
// Pure, so scripts/verify-nova-finds-contract.mjs checks it.

type Text = { ru: string; en: string };

export type FindOffer = {
  key: string;
  title: Text;
  text: Text;
  url: string;
  /** Only for one language when the service serves only that audience. */
  locale?: "ru" | "en";
  partner: boolean;
  /** Lower-case word starts; an offer fits when any of them starts a word of the ask. */
  keywords: string[];
  checked: string;
};

export type FindOfferView = { key: string; title: string; text: string; url: string; partner: boolean };

export const FIND_OFFERS: FindOffer[] = [
  {
    key: "aviasales",
    title: { ru: "Aviasales: сравнить цены на билеты", en: "Aviasales: compare flight prices" },
    text: { ru: "Ищет по сотням авиакомпаний и агентств. Включи подписку на цену по своему направлению: придёт письмо, когда подешевеет.", en: "Searches hundreds of airlines and agencies. Turn on a price alert for your route to get a notice when it drops." },
    url: "https://www.aviasales.ru",
    partner: false,
    keywords: ["авиа", "билет", "перел", "самол", "путеш", "поездк", "отпуск", "flight", "ticket", "airfare", "travel", "trip"],
    checked: "2026-12-26, Claude: публичный сервис поиска билетов, работает для России и СНГ"
  },
  {
    key: "ostrovok",
    title: { ru: "Островок: жильё в поездке", en: "Ostrovok: places to stay" },
    text: { ru: "Отели и апартаменты по всему миру с оплатой российской картой. Сравни с ценой на сайте самого отеля.", en: "Hotels and apartments worldwide, payable with Russian cards. Compare with the hotel's own site." },
    url: "https://ostrovok.ru",
    locale: "ru",
    partner: false,
    keywords: ["отел", "гостиниц", "жильё", "жилье", "путеш", "поездк", "отпуск"],
    checked: "2026-12-26, Claude: публичный сервис бронирования, принимает российские карты"
  },
  {
    key: "airalo",
    title: { ru: "Airalo: eSIM для интернета за границей", en: "Airalo: eSIM data abroad" },
    text: { ru: "Пакет мобильного интернета для другой страны ставится в телефон без визита в салон. Обычно дешевле роуминга.", en: "A mobile data plan for another country goes into the phone without a shop visit. Usually cheaper than roaming." },
    url: "https://www.airalo.com",
    partner: false,
    keywords: ["роуминг", "esim", "еsim", "заруб", "за границ", "roaming", "abroad"],
    checked: "2026-12-26, Claude: публичный магазин eSIM; работает только на телефонах с поддержкой eSIM"
  },
  {
    key: "5verst",
    title: { ru: "5 вёрст: бесплатные забеги каждую субботу", en: "5 verst: free Saturday runs" },
    text: { ru: "Бесплатные пробежки на 5 км в парках разных городов, с волонтёрами и временем. Хороший первый шаг к марафону.", en: "Free 5 km runs in city parks with volunteers and timing. A good first step towards a marathon." },
    url: "https://5verst.ru",
    locale: "ru",
    partner: false,
    keywords: ["бег", "марафон", "пробеж", "забег", "кардио"],
    checked: "2026-12-26, Claude: бесплатное сообщество забегов в России"
  },
  {
    key: "parkrun",
    title: { ru: "parkrun: бесплатные забеги каждую субботу", en: "parkrun: free weekly 5k runs" },
    text: { ru: "Бесплатные пробежки на 5 км в парках многих стран.", en: "Free timed 5 km runs in parks in many countries. A good first step towards a marathon." },
    url: "https://www.parkrun.com",
    locale: "en",
    partner: false,
    keywords: ["run", "marathon", "jog", "5k"],
    checked: "2026-12-26, Claude: free community runs, many countries"
  },
  {
    key: "stepik",
    title: { ru: "Stepik: бесплатные онлайн-курсы", en: "Stepik: free online courses" },
    text: { ru: "Много бесплатных курсов от вузов и практиков: программирование, математика, анализ данных. Начни с одного урока.", en: "Many free courses from universities and practitioners: programming, maths, data. Start with one lesson." },
    url: "https://stepik.org",
    partner: false,
    keywords: ["курс", "учит", "выучит", "научит", "обучен", "програм", "python", "learn", "course", "study", "coding"],
    checked: "2026-12-26, Claude: публичная платформа курсов, есть бесплатные"
  }
];

function words(text: string): string[] {
  return text.toLowerCase().replace(/ё/g, "е").split(/[^a-zа-я0-9]+/).filter((word) => word.length >= 3);
}

/** Up to two offers whose keyword starts a word of the ask (or appears as a phrase), in catalog order. */
export function matchFindOffers(request: string, locale: string, catalog: FindOffer[] = FIND_OFFERS): FindOfferView[] {
  const lang = locale === "en" ? "en" : "ru";
  const askWords = words(request);
  const lower = request.toLowerCase().replace(/ё/g, "е");
  return catalog
    .filter((offer) => !offer.locale || offer.locale === lang)
    .filter((offer) => offer.keywords.some((keyword) => {
      const key = keyword.toLowerCase().replace(/ё/g, "е");
      return key.includes(" ") ? lower.includes(key) : askWords.some((word) => word.startsWith(key));
    }))
    .slice(0, 2)
    .map((offer) => ({ key: offer.key, title: offer.title[lang], text: offer.text[lang], url: offer.url, partner: offer.partner }));
}
