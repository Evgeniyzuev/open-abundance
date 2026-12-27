/**
 * «Карта желаний» as a picture to share: the year, the person's level medal, the wishes they chose to show and an invite
 * QR. Pure helpers here (testable in Node); the canvas drawing is lib/wishMapShareCard.ts, the sheet components/WishMapShareSheet.tsx.
 */

export const WISHMAP_UTM_SOURCE = "wishmap_share";
export const WISHMAP_MAX_SHOWN = 6;

/** The year the map is for: from November on people plan the next one. */
export function wishMapYear(now: Date): number {
  return now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
}

export function wishMapInviteLink(origin: string, code: string | null): string {
  const url = new URL(code ? `/i/${encodeURIComponent(code)}` : "/", origin);
  url.searchParams.set("utm_source", WISHMAP_UTM_SOURCE);
  return url.toString();
}

export function shortLink(link: string): string {
  const url = new URL(link);
  return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
}

/** Live amounts from referral_reward_settings, as /api/referrals/summary returns them. */
export type ReferralAmounts = {
  signupCore: number;
  activeCore: number;
  activeWallet: number;
  confirmedMultiplier: number;
  humanityCore: number;
  humanityWallet: number;
};

/** The «1, 5 and 10 invited» quests, +$1 Core and +$0.1 Wallet each (docs/REFERRAL_PROGRAM_V2.md). */
const MILESTONES = [1, 5, 10];
const MILESTONE_TOTAL = 1.1;

/**
 * What N people bring if each signs up by the link, does a task and passes «Я не робот», for a sharer who passed it too.
 * The leader bonus (10% of the team's Core growth) comes on top and is not counted.
 */
export function referralTotal(amounts: ReferralAmounts, people: number): number {
  const perPerson = amounts.signupCore + amounts.humanityCore + amounts.humanityWallet + (amounts.activeCore + amounts.activeWallet) * amounts.confirmedMultiplier;
  const quests = MILESTONES.filter((need) => people >= need).length * MILESTONE_TOTAL;
  return Math.round((people * perPerson + quests) * 100) / 100;
}

export function formatUsd(value: number, locale: string): string {
  const digits = value >= 100 ? 0 : value % 1 === 0 ? 0 : 1;
  return `$${value.toLocaleString(locale === "ru" ? "ru-RU" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** The caption under the shared picture. No amounts or income words: platforms and link previews cut those. */
export function wishMapCaption(year: number, link: string, locale: string): string {
  return locale === "ru"
    ? `Моя карта желаний на ${year}. Показываю открыто, к чему иду: так находятся люди, которые помогут. Собери свою за 3 минуты: ${link}`
    : `My wish map for ${year}. I share my goals openly: that's how the right people find me. Make yours in 3 minutes: ${link}`;
}

const TEXT = {
  ru: {
    title: "Моя карта желаний",
    level: "УРОВЕНЬ",
    pledge: ["Показываю открыто, к чему иду.", "Помогаю тем, кто идёт рядом."],
    more: (n: number) => `и ещё ${n}`,
    cta: "Собери свою за 3 минуты",
    scan: "Наведи камеру"
  },
  en: {
    title: "My wish map",
    level: "LEVEL",
    pledge: ["I share my goals openly.", "I help those walking beside me."],
    more: (n: number) => `and ${n} more`,
    cta: "Make yours in 3 minutes",
    scan: "Point your camera"
  }
} as const;

export function wishMapCardText(locale: string) {
  return TEXT[locale === "ru" ? "ru" : "en"];
}
