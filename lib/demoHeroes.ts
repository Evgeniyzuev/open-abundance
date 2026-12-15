import { isQaUser } from "@/lib/qaAccounts";

/**
 * The demo accounts of the AI heroes Mark and Alina (decision of 2026-12-15, docs/mentors/README.md): their numbers in the stories
 * come from real actions in the app. Money never leaves them: no withdrawals, no P2P, no Wallet transfers with real people. Real people may pay them only for products
 * and services through the Marketplace (decision of 2026-12-15, later message), so heroes can sell reviews, courses, mentoring and events.
 * Fill in the ids when the accounts are created; the guards below are inert until then.
 */
export const DEMO_HERO_USER_IDS: ReadonlySet<string> = new Set<string>([]);

export const isDemoHero = (userId: string | null | undefined): boolean => Boolean(userId && DEMO_HERO_USER_IDS.has(userId));

/** Demo heroes trade only with each other and with the QA accounts. */
const insideCircle = (userId: string): boolean => isDemoHero(userId) || isQaUser(userId);

/** An error message when this payment crosses the circle (a demo hero with a real person, either way), otherwise null. */
export function demoPaymentBlock(payerId: string, payeeId: string): string | null {
  if (!isDemoHero(payerId) && !isDemoHero(payeeId)) return null;
  return insideCircle(payerId) && insideCircle(payeeId) ? null : "Demo hero accounts can pay and be paid only by other demo and test accounts.";
}

/** Marketplace deal: a real buyer may pay a demo seller, but a demo buyer pays only sellers inside the circle. */
export function demoDealBlock(buyerId: string, sellerId: string): string | null {
  if (!isDemoHero(buyerId)) return null;
  return insideCircle(sellerId) ? null : "Demo hero accounts can buy only from other demo and test accounts.";
}

/** Demo heroes never take money out of the system. */
export const DEMO_WITHDRAWAL_ERROR = "Demo hero accounts cannot withdraw.";
