/**
 * Products of the AI heroes Mark and Alina (docs/mentors/SERVICE_FUNNEL.md): Market listings of their demo accounts
 * (lib/demoHeroes.ts) whose metadata.hero_product names the product. A deal on such a listing is accepted and delivered
 * at once (the AI delivers it), and the buyer gets access to the product in the mentor's chat.
 * Pure and standalone (no imports) so tests, scripts and routes can share it.
 */

export const HERO_PRODUCT_FIELD = "hero_product";

export type HeroProduct = {
  key: string;
  mentor: "mark" | "alina";
  /** The hero's demo account (lib/demoHeroes.ts). */
  sellerUserId: string;
  title: string;
  description: string;
  category: string;
  fulfillmentDays: 1;
  /** Price in $, founder decision of 2026-12-15 for the first product. */
  price: number;
};

const description = (name: string, path: string) =>
  `Один сеанс на двадцать минут с ИИ-наставником ${name}. Ты называешь, чего хочешь, выбираешь самое смелое дело на сегодня, делаешь его прямо в чате и получаешь короткую фразу «кто я, судя по фактам». Вечером наставник спросит, как прошло. Это не терапия и не обещание результата: маленькое настоящее действие. Сеанс открывается на странице ${path}, вкладка «Смелые 20 минут».`;

export const HERO_PRODUCTS: HeroProduct[] = [
  {
    key: "brave-20-mark",
    mentor: "mark",
    sellerUserId: "3dbbec5f-2f5a-4004-80cd-210405e24121",
    title: "Смелые 20 минут с Марком (ИИ-наставник)",
    description: description("Марком Соколовым", "/mark"),
    category: "Наставничество",
    fulfillmentDays: 1,
    price: 10
  },
  {
    key: "brave-20-alina",
    mentor: "alina",
    sellerUserId: "3dbbec5f-2f5a-4004-80cd-210405e24122",
    title: "Смелые 20 минут с Алиной (ИИ-наставница)",
    description: description("Алиной Агитовой", "/alina"),
    category: "Наставничество",
    fulfillmentDays: 1,
    price: 10
  }
];

export function findHeroProduct(key: unknown): HeroProduct | null {
  return typeof key === "string" ? HERO_PRODUCTS.find((product) => product.key === key) ?? null : null;
}

export function heroProductKeyOf(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = (metadata as Record<string, unknown>)[HERO_PRODUCT_FIELD];
  return findHeroProduct(value) ? (value as string) : null;
}

/** The brave-session product of a mentor. */
export function braveProductFor(mentor: "mark" | "alina"): HeroProduct {
  return HERO_PRODUCTS.find((product) => product.mentor === mentor && product.key.startsWith("brave-20-"))!;
}

/** A hero's offer is a listing made for one person (metadata.private_for = their user id): not in the Market lists, not public, only that person may open and buy it. */
export const HERO_PRIVATE_KEY = "private_for";

export function privateForOf(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = (metadata as Record<string, unknown>)[HERO_PRIVATE_KEY];
  return typeof value === "string" && value ? value : null;
}

/** The personal price of the offer made after the free review, in $. A rule for now (founder decision 2026-12-15: 10 $), tuned later. */
export function offerPriceFor(_userId: string, _mentor: "mark" | "alina"): number {
  return 10;
}
