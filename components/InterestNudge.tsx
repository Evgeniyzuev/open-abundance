"use client";

import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { INTEREST_STORAGE, noticedLine, readProfile, topInterests, type InterestTopic } from "@/lib/interestProfile";
import { trackProductEvent } from "@/lib/productAnalytics";
import { FEED_OPENED_STORAGE, OPEN_TASK_FEED_EVENT } from "@/lib/taskFeed";
import { todayKey } from "@/lib/taskSchedule";

const HIDDEN_STORAGE = "oa.interestNudge.hiddenDay";

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

/**
 * The Path card of the feed that learns (lib/interestProfile.ts). A person who has never opened it is invited to just
 * scroll, with no questions. Once the feed knows something, each new day it says what Nova noticed: that is news about
 * the person, a reason to come back. Hidden for the day once the feed is opened or the card is closed.
 */
export default function InterestNudge({ active }: { active: boolean }) {
  const { locale, user } = useUserContext();
  const [topics, setTopics] = useState<InterestTopic[] | null>(null);

  useEffect(() => {
    if (!active || !user?.id) return;
    const today = todayKey();
    const opened = read(FEED_OPENED_STORAGE);
    if (opened === today || read(HIDDEN_STORAGE) === today) { setTopics(null); return; }
    const top = topInterests(readProfile(read(INTEREST_STORAGE)));
    // Someone who has used the feed but it knows nothing clear yet gets no card: nothing new to tell.
    if (opened && !top.length) { setTopics(null); return; }
    setTopics(top);
    trackProductEvent("interest_nudge_shown", { known: top.length, top: top.join(",") || null });
  }, [active, user?.id]);

  if (!topics) return null;
  const line = noticedLine(topics, locale);

  function open() {
    trackProductEvent("interest_nudge_opened", { known: topics?.length ?? 0 });
    setTopics(null);
    window.dispatchEvent(new Event(OPEN_TASK_FEED_EVENT));
  }

  function hide() {
    try { window.localStorage.setItem(HIDDEN_STORAGE, todayKey()); } catch { /* shown again next visit */ }
    trackProductEvent("interest_nudge_hidden", { known: topics?.length ?? 0 });
    setTopics(null);
  }

  return (
    <section className="home-card interest-nudge" aria-label={line.title}>
      <button className="interest-nudge-close" type="button" aria-label={locale === "ru" ? "Скрыть на сегодня" : "Hide for today"} onClick={hide}><X size={16} /></button>
      <span className="home-card-label"><Sparkles size={14} aria-hidden="true" /> {locale === "ru" ? "Для тебя" : "For you"}</span>
      <strong>{line.title}</strong>
      <p>{line.body}</p>
      <button className="challenge-primary-action" type="button" onClick={open}>{line.action}</button>
    </section>
  );
}
