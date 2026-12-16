"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { useUserContext } from "./UserProvider";
import { trackClientEvent } from "@/lib/clientAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { nextMorning } from "@/lib/whyStories";
import { type Guidance, type Choice } from "@/lib/novaPath";

type Target = { kind: "wish" | "task"; id: string; title: string; open: () => void };
const endpoint = "/api/nova/path";

export default function NovaPath({
  active,
  firstWeek,
  owner,
  wish,
  task,
  resolve,
  onWishes,
  onTasks,
  onNova,
  walletHint,
  children
}: {
  active: boolean;
  firstWeek: boolean;
  owner: string;
  wish: Target | null;
  task: Target | null;
  resolve: (id: string, kind: "wish" | "task") => Target | null;
  onWishes: () => void;
  onTasks: () => void;
  onNova: () => void;
  walletHint?: string;
  children: ReactNode;
}) {
  const { t, locale } = useUserContext();
  const [plan, setPlan] = useState<Guidance | null | undefined>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [clock, setClock] = useState(0);
  const [tick, setTick] = useState(0);
  const seen = useRef(false);
  const request = useRef(0);
  const writing = useRef(false);
  useEffect(() => {
    if (!active) return;
    let current = true;
    async function load() {
      if (document.hidden || writing.current) return;
      const id = ++request.current;
      try {
        const res = await fetchWithSupabaseAuth(
          endpoint + "?t=" + Date.now(),
          { cache: "no-store" },
          { authRequired: true }
        );
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!current || id !== request.current || data.owner !== owner) return;
        setPlan(data.plan);
        setClock(data.now - Date.now());
        setError(false);
      } catch {
        if (current && id === request.current) setError(true);
      }
    }
    void load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener("online", load);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("online", load);
    };
  }, [active, owner, retry]);
  useEffect(() => {
    if (active && firstWeek && plan === null && !seen.current) {
      seen.current = true;
      void trackClientEvent("nova_path_shown");
    }
  }, [active, firstWeek, plan]);
  const now = Date.now() + clock;
  const wait = plan?.due_at ? Date.parse(plan.due_at) - now : 0;
  useEffect(() => {
    if (!active || wait <= 0) return;
    const timer = setTimeout(() => setTick((n) => n + 1), Math.min(wait + 50, 93600000));
    return () => clearTimeout(timer);
  }, [active, wait, tick]);

  async function change(action: Record<string, string | number>) {
    if (writing.current) return;
    writing.current = true;
    request.current++;
    setBusy(true);
    try {
      const res = await fetchWithSupabaseAuth(
        endpoint,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...action, owner, revision: plan?.revision ?? null })
        },
        { authRequired: true }
      );
      if (!res.ok) {
        if (res.status === 409) setRetry((v) => v + 1);
        throw Error();
      }
      const data = await res.json();
      if (data.owner !== owner) throw Error();
      setPlan(data.plan);
      setClock(data.now - Date.now());
      setError(false);
      if (action.type === "choose") void trackClientEvent("nova_path_choice", { choice: action.choice });
      if (action.type === "ask") void trackClientEvent("nova_path_planned", { kind: action.kind });
      if (action.type === "answer")
        void trackClientEvent("nova_path_answered", { kind: plan?.target_kind ?? null, answer: action.answer });
    } catch {
      setError(true);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  if (plan === undefined || (!firstWeek && !plan))
    return (
      <>
        {children}
        {error && (
          <button type="button" className="text-button" onClick={() => setRetry((v) => v + 1)}>
            {t("storyStep.failed")} {t("app.common.retry")}
          </button>
        )}
      </>
    );
  const saved = plan?.target_id && plan.target_kind ? resolve(plan.target_id, plan.target_kind) : null;
  const target = plan?.target_id ? saved : plan?.interest === "wish" ? wish : task;
  const due = Boolean(plan?.due_at && wait <= 0);
  const choose = (choice: Choice) => () => void change({ type: "choose", choice });
  const undo = (
    <button className="text-button" type="button" disabled={busy} onClick={() => void change({ type: "forget" })}>
      {t("mentor.reset")}
    </button>
  );
  const regular = (!firstWeek && !plan?.target_id) || plan?.interest === "skip";
  const learn = (
    <a href={locale === "ru" ? "/guide/podrabotka-s-ii" : "/en/guide/ai-side-income"} target="_blank" rel="noopener">
      {t("mentor.terms")}
    </a>
  );
  if (regular)
    return (
      <>
        {children}
        <div className="mentor-options">
          {undo}
          {error && <span>{t("storyStep.failed")}</span>}
        </div>
      </>
    );
  return (
    <section className="path-next mentor-week" aria-live="polite">
      <span className="path-eyebrow">
        <Sparkles size={15} /> {t(firstWeek ? "mentor.name" : "mentor.later")}
      </span>
      {!plan ? (
        <>
          <strong>{t("mentor.question")}</strong>
          <p>
            {t("mentor.rules")} {learn}
          </p>
          <small>{t("mentor.memory")}</small>
          <div className="mentor-options">
            <button className="secondary-button" disabled={busy} type="button" onClick={choose("wallet")}>
              {t("mentor.wallet")}
            </button>
            <button className="secondary-button" disabled={busy} type="button" onClick={choose("wish")}>
              {t("mentor.wish")}
            </button>
            <button className="text-button" disabled={busy} type="button" onClick={choose("skip")}>
              {t("mentor.skip")}
            </button>
          </div>
        </>
      ) : (
        <>
          {target && <strong>{target.title}</strong>}
          {due ? (
            <>
              <p>{t(plan.target_kind === "wish" ? "mentor.wishDue" : "mentor.taskDue")}</p>
              <div className="mentor-options">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void change({ type: "answer", answer: "done" })}
                >
                  {t("storyStep.yes")}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => void change({ type: "answer", answer: "smaller" })}
                >
                  {t("mentor.smaller")}
                </button>
              </div>
            </>
          ) : plan.outcome ? (
            <>
              <p>
                {t(
                  plan.outcome === "done"
                    ? "mentor.done"
                    : plan.target_kind === "task"
                      ? "mentor.taskSmall"
                      : "mentor.wishSmall"
                )}
              </p>
              {plan.outcome === "smaller" && (
                <button type="button" className="challenge-primary-action" onClick={onNova}>
                  {t("mentor.chat")}
                </button>
              )}
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => void change({ type: "clear" })}
              >
                {t("mentor.next")}
              </button>
            </>
          ) : (
            <>
              <p>
                {plan.interest === "wallet" ? (
                  <>
                    {plan.due_at ? t("mentor.pendingTask") : (walletHint ?? t("mentor.noPay"))} {learn}
                  </>
                ) : (
                  t(target ? "mentor.wishStep" : "mentor.startWish")
                )}
              </p>
              <button
                className="challenge-primary-action"
                type="button"
                onClick={target?.open ?? (plan.interest === "wallet" ? onTasks : onWishes)}
              >
                {t(plan.interest === "wallet" ? "mentor.openTask" : "mentor.openWish")}
                <ArrowRight size={17} />
              </button>
              {plan.due_at ? (
                <small>{t("storyStep.saved")}</small>
              ) : (
                target && (
                  <button
                    className="text-button"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void change({
                        type: "ask",
                        kind: target.kind,
                        id: target.id,
                        due: nextMorning(new Date(Date.now() + clock))
                      })
                    }
                  >
                    {t("storyStep.ask")}
                  </button>
                )
              )}
            </>
          )}
          <div className="mentor-options">
            {plan.due_at && (
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => void change({ type: "clear" })}
              >
                {t("app.common.cancel")}
              </button>
            )}
            {undo}
          </div>
        </>
      )}
      {error && (
        <button type="button" className="text-button" disabled={busy} onClick={() => setRetry((v) => v + 1)}>
          {t("storyStep.failed")} {t("app.common.retry")}
        </button>
      )}
    </section>
  );
}
