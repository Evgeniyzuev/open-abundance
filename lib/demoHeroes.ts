import { isQaUser } from "@/lib/qaAccounts";

/**
 * The demo accounts of the AI heroes Mark and Alina (decision of 2026-12-15, docs/mentors/README.md): their numbers in the stories
 * come from real actions in the app. They are a closed circle: money never leaves them and real people never pay them.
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

/** Demo heroes never take money out of the system. */
export const DEMO_WITHDRAWAL_ERROR = "Demo hero accounts cannot withdraw.";
