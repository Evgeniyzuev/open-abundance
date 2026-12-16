"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { followupKey, nextMorning, whyStories, whyStory } from "@/lib/whyStories";
import { useUserContext } from "./UserProvider";

type Story = (typeof whyStories)[keyof typeof whyStories];
const changed = "oa:story-step-changed";

function Step({ story, userId, home }: { story: Story; userId: string; home: boolean }) {
  const { t } = useUserContext();
  const storageKey = followupKey(userId, story.key);
  const [state, setState] = useState<"empty" | "later" | "due" | "failed" | "done" | "small">("empty");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function read() {
      clearTimeout(timer);
      try {
        const due = Number(localStorage.getItem(storageKey));
        if (!Number.isFinite(due) || due <= 0) return setState("empty");
        const delay = due - Date.now();
        setState(delay > 0 ? "later" : "due");
        if (delay > 0) timer = setTimeout(read, Math.min(delay, 90000000));
      } catch {
        setState("failed");
      }
    }
    function sync(event: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== storageKey) return;
      if (event instanceof CustomEvent && event.detail !== storageKey) return;
      read();
    }
    read();
    window.addEventListener("storage", sync);
    window.addEventListener(changed, sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener(changed, sync);
    };
  }, [storageKey]);

  function update(action: "later" | "empty" | "done" | "small") {
    try {
      if (action === "later") localStorage.setItem(storageKey, String(nextMorning(new Date())));
      else localStorage.removeItem(storageKey);
      window.dispatchEvent(new CustomEvent(changed, { detail: storageKey }));
      setState(action);
    } catch {
      setState("failed");
    }
  }

  if (home && (state === "empty" || state === "later" || state === "failed")) return null;
  const kind = story.key === whyStories.friday.key ? "friday" : "garden";
  return (
    <section className="story-step" aria-live="polite">
      <strong>{t(state === "due" ? "storyStep.nova" : "storyStep.start")}</strong>
      <p>
        {state === "done"
          ? t("storyStep.success")
          : state === "failed"
            ? t("storyStep.failed")
            : state === "later"
              ? t("storyStep.saved")
              : t(`storyStep.${kind}.${state}`)}
      </p>
      <div>
        {(state === "empty" || state === "small") && (
          <button className="secondary-button" type="button" onClick={() => update("later")}>
            {t("storyStep.ask")}
          </button>
        )}
        {state === "due" && (
          <>
            <button className="secondary-button" type="button" onClick={() => update("done")}>
              {t("storyStep.yes")}
            </button>
            <button className="secondary-button" type="button" onClick={() => update("small")}>
              {t("storyStep.no")}
            </button>
          </>
        )}
        {state !== "empty" && state !== "failed" && (
          <button className="text-button" type="button" onClick={() => update("empty")}>
            {t(state === "later" ? "app.common.cancel" : "app.common.close")}
          </button>
        )}
      </div>
    </section>
  );
}

export function StoryFollowups({ active }: { active: boolean }) {
  const { user } = useUserContext();
  if (!active || !user) return null;
  return (
    <>
      {Object.values(whyStories).map((story) => (
        <Step key={followupKey(user.id, story.key)} story={story} userId={user.id} home />
      ))}
    </>
  );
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
      {user && <Step key={followupKey(user.id, story.key)} story={story} userId={user.id} home={false} />}
      <a className="oa-why-link" href="/why#friday" target="_blank" rel="noopener">
        {t("storyStep.link")}
      </a>
    </>
  );
}
