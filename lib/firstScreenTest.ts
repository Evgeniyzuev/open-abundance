// First-screen A/B for new guests (Dec 24 2026): half start with the game on /play, half see the usual onboarding.
// The group goes into the acquisition cohort, so the daily report's newcomer groups compare day-2 return by
// "first_play" vs "first_classic". People who came by a tagged link (utm, cohort), a friend's invite (ref), a payment
// link or the Telegram Mini App are not in the test and keep their current entry. Turn off with
// NEXT_PUBLIC_FIRST_SCREEN_TEST=0: everyone then gets the usual onboarding.

import type { AcquisitionContext } from "@/lib/acquisition";

export type FirstScreenVariant = "play" | "classic";
export const FIRST_SCREEN_COHORT: Record<FirstScreenVariant, string> = { play: "first_play", classic: "first_classic" };
const STORAGE_KEY = "oa.firstScreen";
const TAGGED_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "cohort", "ref", "startapp", "tgWebAppStartParam", "story"];

export function firstScreenTestEnabled(flag = process.env.NEXT_PUBLIC_FIRST_SCREEN_TEST): boolean {
  return flag?.trim() !== "0";
}

export function isEligibleForFirstScreenTest(input: {
  pathname: string;
  search: string;
  acquisition: AcquisitionContext;
  inTelegram: boolean;
}): boolean {
  if (input.pathname !== "/") return false;
  if (input.inTelegram) return false;
  const params = new URLSearchParams(input.search);
  if (TAGGED_PARAMS.some((name) => params.has(name))) return false;
  const { source, campaign, cohortId } = input.acquisition;
  if (campaign || cohortId) return false;
  return !source || source === "direct";
}

export function pickFirstScreenVariant(random: number): FirstScreenVariant {
  return random < 0.5 ? "play" : "classic";
}

export function readFirstScreenVariant(): FirstScreenVariant | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "play" || value === "classic" ? value : null;
  } catch {
    return null;
  }
}

/** The stored group, or a new one for an eligible guest (stored with its cohort). Null: not in the test. */
export function assignFirstScreenVariant(input: Parameters<typeof isEligibleForFirstScreenTest>[0], random = Math.random()): FirstScreenVariant | null {
  const stored = readFirstScreenVariant();
  if (stored) return stored;
  if (!firstScreenTestEnabled() || !isEligibleForFirstScreenTest(input)) return null;
  const variant = pickFirstScreenVariant(random);
  try {
    window.localStorage.setItem(STORAGE_KEY, variant);
  } catch {
    return null;
  }
  return variant;
}

/** True once the guest finished the game on this device (components/PlayGame.tsx keeps it under oa.playGame). */
export function hasFinishedPlayGame(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const saved = JSON.parse(window.localStorage.getItem("oa.playGame") ?? "null") as { finishedAt?: unknown } | null;
    return Boolean(saved?.finishedAt);
  } catch {
    return false;
  }
}
