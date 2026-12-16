"use client";

import Image from "next/image";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import type { Agreement } from "@/lib/storyAgreements";
import { useEffect, useRef, useState } from "react";
import { followupKey, nextMorning, whyStories, whyStory } from "@/lib/whyStories";
import { useUserContext } from "./UserProvider";

type Story = (typeof whyStories)[keyof typeof whyStories];
const changed = "oa:story-step-changed";

const endpoint = "/api/nova/story-steps";

function Steps({ userId, selected }: { userId: string; selected?: Story }) {
  const { t } = useUserContext();
  const [steps, setSteps] = useState<Agreement[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [offset, setOffset] = useState(0);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Agreement | null>(null);
  const version = useRef(0);
  const writing = useRef(false);

  useEffect(() => {
    let active = true;
    async function read() {
      if (document.hidden || writing.current) return;
      const request = ++version.current;
      try {
        const res = await fetchWithSupabaseAuth(
          endpoint + "?t=" + Date.now(),
          { cache: "no-store" },
          { authRequired: true }
        );
        if (!res.ok) throw Error();
        const result = await res.json();
        if (result.owner !== userId || !Array.isArray(result.steps)) throw Error();
        if (!active || request !== version.current) return;
        setOffset(result.now - Date.now());
        setSteps(result.steps);
        setError(false);
      } catch {
        if (active && request === version.current) setError(true);
      }
    }
    function sync(event: Event) {
      if (event instanceof CustomEvent && event.detail !== userId) return;
      if (event instanceof StorageEvent && event.key && !event.key.startsWith("oa:next-step:" + userId + ":")) return;
      void read();
    }
    void read();
    document.addEventListener("visibilitychange", read);
    window.addEventListener("online", read);
    window.addEventListener(changed, sync);
    window.addEventListener("storage", sync);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", read);
      window.removeEventListener("online", read);
      window.removeEventListener(changed, sync);
      window.removeEventListener("storage", sync);
    };
  }, [userId, retry]);

  // Existing on-device reminders were accepted as local only. Never upload them.
  const cards = (selected ? [selected] : Object.values(whyStories)).map((story) => {
    const account = steps?.find((s) => s.story_key === story.key);
    let local: Agreement | undefined;
    try {
      const due = Number(localStorage.getItem(followupKey(userId, story.key)));
      if (due > 0 && (steps || error))
        local = {
          story_key: story.key,
          revision: "local",
          due_at: new Date(due).toISOString(),
          status: "pending",
          smaller: false
        };
    } catch {
      /* Storage is optional for signed-in accounts. */
    }
    const step = account ?? local;
    const remaining = step?.status === "pending" ? Date.parse(step.due_at) - Date.now() - (account ? offset : 0) : 0;
    return { story, step, remaining };
  });
  const delay = Math.min(...cards.map((c) => c.remaining).filter((ms) => ms > 0));
  useEffect(() => {
    if (!Number.isFinite(delay)) return;
    const timer = setTimeout(() => setTick((t) => t + 1), Math.min(delay + 50, 93600000));
    return () => clearTimeout(timer);
  }, [delay, tick]);

  async function save(story: Story, step: Agreement | undefined, action: "schedule" | "done" | "not_yet" | "forget") {
    if (writing.current) return;
    writing.current = true;
    version.current++;
    setBusy(true);
    setError(false);
    try {
      if (step?.revision === "local") {
        localStorage.removeItem(followupKey(userId, story.key));
        if (action === "done" || action === "not_yet") setReceipt({ ...step, status: action });
      } else {
        const res = await fetchWithSupabaseAuth(
          endpoint,
          {
            method: "POST",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              owner: userId,
              key: story.key,
              revision: step?.revision ?? null,
              action,
              due: nextMorning(new Date(Date.now() + offset))
            })
          },
          { authRequired: true }
        );
        if (res.status === 409) setRetry((r) => r + 1);
        if (!res.ok) throw Error();
        const result = await res.json();
        setSteps((current) => [
          ...(current ?? []).filter((s) => s.story_key !== story.key),
          ...(result.step ? [result.step] : [])
        ]);
        setReceipt(action === "done" || action === "not_yet" ? result.step : null);
      }
      window.dispatchEvent(new CustomEvent(changed, { detail: userId }));
    } catch {
      setError(true);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      {cards.map(({ story, step, remaining }) => {
        const kind = story.key === whyStories.friday.key ? "friday" : "garden";
        const receiptHere =
          receipt?.story_key === story.key &&
          (receipt.revision === step?.revision || (!step && receipt.revision === "local"));
        const current = receiptHere ? receipt : step;
        const later = current?.status === "pending" && remaining > 0;
        const due = current?.status === "pending" && !later;
        if (!selected && !due && !receiptHere) return null;
        if (!steps && !step && !error) return null;
        const local = current?.revision === "local";
        const small = current?.status === "not_yet";
        const state = due ? (current.smaller ? "smallDue" : "due") : small ? "small" : "empty";
        const action = (a: Parameters<typeof save>[2]) => () => void save(story, step, a);
        return (
          <section key={story.key} className="story-step" aria-live="polite">
            <strong>{t(due ? "storyStep.nova" : "storyStep.start")}</strong>
            <p>
              {later
                ? t(local ? "storyStep.local" : "storyStep.saved")
                : current?.status === "done"
                  ? t("storyStep.success")
                  : t(`storyStep.${kind}.${state}`)}
            </p>
            {error && <p role="alert">{t("storyStep.failed")}</p>}
            {!due && !later && current?.status !== "done" && !local && <small>{t("storyStep.privacy")}</small>}
            <div>
              {error && (
                <button
                  className="secondary-button"
                  disabled={busy}
                  type="button"
                  onClick={() => setRetry((r) => r + 1)}
                >
                  {t("app.common.retry")}
                </button>
              )}
              {!error && (!current || (small && !local)) && (
                <button className="secondary-button" disabled={busy} type="button" onClick={action("schedule")}>
                  {t("storyStep.ask")}
                </button>
              )}
              {due && (
                <>
                  <button className="secondary-button" disabled={busy} type="button" onClick={action("done")}>
                    {t("storyStep.yes")}
                  </button>
                  <button className="secondary-button" disabled={busy} type="button" onClick={action("not_yet")}>
                    {t("storyStep.no")}
                  </button>
                </>
              )}
              {receiptHere && (!selected || local) && (
                <button className="text-button" type="button" onClick={() => setReceipt(null)}>
                  {t("app.common.close")}
                </button>
              )}
              {step && (
                <button className="text-button" disabled={busy} type="button" onClick={action("forget")}>
                  {t(later ? "app.common.cancel" : "storyStep.forget")}
                </button>
              )}
            </div>
          </section>
        );
      })}
    </>
  );
}

export function StoryFollowups({ active }: { active: boolean }) {
  const { user } = useUserContext();
  return active && user ? <Steps key={user.id} userId={user.id} /> : null;
}

export function StoryEnding({ source }: { source: string | null }) {
  const { user, t } = useUserContext();
  const story = whyStory(source);
  if (!story) return null;
  const [url, alt] = story.pictures[1];
  return (
    <>
      <Image
        className="story-ending"
        src={url}
        alt={alt}
        width={story === whyStories.friday ? 1774 : 1122}
        height={story === whyStories.friday ? 887 : 1402}
        unoptimized
      />
      {user && <Steps key={followupKey(user.id, story.key)} selected={story} userId={user.id} />}
      <a className="oa-why-link" href="/why#friday" target="_blank" rel="noopener">
        {t("storyStep.link")}
      </a>
    </>
  );
}
