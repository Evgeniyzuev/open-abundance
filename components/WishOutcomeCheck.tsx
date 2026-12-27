"use client";

import { useEffect, useRef, useState } from "react";
import { useUserContext } from "@/components/UserProvider";
import { readPrimaryWish } from "@/lib/wishJourney";
import { trackClientEvent } from "@/lib/clientAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const ASK_AFTER_HOURS = 24;
const REASK_AFTER_DAYS = 4;
const DAY_MS = 86_400_000;
const ANSWERS = [
  ["helped", "outcome.helped"],
  ["not_yet", "outcome.notYet"],
  ["not_relevant", "outcome.notRelevant"]
] as const;

type AskedWish = { id: string; title: string };

/**
 * One-tap outcome signal for the main wish: did the product bring the person closer to it?
 * This is the satisfaction input the coordinator optimises, so it is asked rarely: not before the
 * wish is a day old, at most once every few days, and not on top of the day-2 check-in.
 * The answer is stored as a product event with the wish id; the wish text is never sent.
 */
export default function WishOutcomeCheck({ active }: { active: boolean }) {
  const { t, user } = useUserContext();
  const [wish, setWish] = useState<AskedWish | null>(null);
  // The user object is replaced on every context refresh; key the effect on stable values so the
  // wishes request is made once per visit instead of on every refresh.
  const userId = user?.id ?? null;
  const userCreatedAt = user?.created_at ?? null;

  useEffect(() => {
    setWish(null);
    if (!active || !userId || !userCreatedAt) return;
    if (!checkInSettled(userId, userCreatedAt)) return;
    const lastAsked = readLastAsked(userId);
    if (lastAsked !== null && Date.now() - lastAsked < REASK_AFTER_DAYS * DAY_MS) return;

    let cancelled = false;
    fetchWithSupabaseAuth("/api/wishes?includeRecommended=false&status=active", { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { wishes?: Array<{ id: string; title: string; created_at: string }> } | null) => {
        if (cancelled || !data?.wishes?.length) return;
        // Honour the selected wish. If it is too new, wait instead of asking about another.
        const primary = readPrimaryWish(userId);
        const focus = data.wishes.find(item => item.id === primary?.id);
        const eligible = (focus ? [focus] : data.wishes)
          .filter((item) => Date.now() - Date.parse(item.created_at) >= ASK_AFTER_HOURS * 3_600_000)
          .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0];
        if (eligible) setWish({ id: eligible.id, title: eligible.title });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active, userId, userCreatedAt]);

  const card = useRef<HTMLElement>(null);
  const lastShown = useRef<AskedWish | null>(null);
  function recordShown(current: AskedWish) {
    if (lastShown.current === current) return;
    lastShown.current = current;
    void trackClientEvent("wish_outcome_shown");
  }

  useEffect(() => {
    const node = card.current;
    if (!active || !wish || !node || typeof IntersectionObserver === "undefined") return;
    let visible = false;
    function checkVisibility() {
      if (visible && document.visibilityState === "visible" && wish) recordShown(wish);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      checkVisibility();
    }, { threshold: 0.5 });
    observer.observe(node);
    document.addEventListener("visibilitychange", checkVisibility);
    return () => {
      visible = false;
      observer.disconnect();
      document.removeEventListener("visibilitychange", checkVisibility);
    };
  }, [active, wish]);

  if (!active || !user || !wish) return null;

  function answer(value: string) {
    if (!user || !wish) return;
    recordShown(wish);
    void trackClientEvent("wish_outcome_answered", { answer: value, wish_id: wish.id });
    writeLastAsked(user.id);
    setWish(null);
  }

  return (
    <section ref={card} className="home-card self-serve-checkin wish-outcome" aria-labelledby="wish-outcome-title">
      <h2 id="wish-outcome-title">{t("outcome.title", { title: wish.title })}</h2>
      <div className="self-serve-checkin-actions">
        {ANSWERS.map(([value, key]) => (
          <button className="secondary-button" key={value} type="button" onClick={() => answer(value)}>
            {t(key)}
          </button>
        ))}
        <button className="text-button self-serve-checkin-skip" type="button" onClick={() => {
          recordShown(wish);
          void trackClientEvent("wish_outcome_skipped");
          writeLastAsked(user.id);
          setWish(null);
        }}>
          {t("experiment.checkin.skip")}
        </button>
      </div>
    </section>
  );
}

/** Stay out of the way of the day-2 check-in: show only after it was handled or its window ended. */
function checkInSettled(userId: string, createdAt: string): boolean {
  const ageHours = (Date.now() - Date.parse(createdAt)) / 3_600_000;
  if (!Number.isFinite(ageHours) || ageHours < ASK_AFTER_HOURS) return false;
  if (ageHours > 24 * 7) return true;
  try {
    return window.localStorage.getItem(`openAbundanceSelfServeCheckIn.v1.${userId}`) !== null;
  } catch {
    return false;
  }
}

function readLastAsked(userId: string): number | null {
  try {
    const value = Number(window.localStorage.getItem(`openAbundanceWishOutcome.v1.${userId}`));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeLastAsked(userId: string): void {
  try {
    window.localStorage.setItem(`openAbundanceWishOutcome.v1.${userId}`, String(Date.now()));
  } catch {
    // Without storage the question can reappear; that is acceptable.
  }
}
