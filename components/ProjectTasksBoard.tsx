"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, ClipboardList, Lock, Repeat } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { createUi, type CreateUiKey } from "@/lib/createRoles";
import { NICHES } from "@/lib/nicheTasks";
import type { TaskView } from "@/lib/projectTasks";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

type Review = { id: string; taskTitle: string; note: string; period: string; createdAt: string };
type SocialCode = { platform: string; handle: string; code: string };
type Payload = { available: boolean; tasks: TaskView[]; review: Review[]; socialCodes?: SocialCode[] };

/**
 * «Задачи проекта» (docs/COORDINATION_LAYER_PLAN.md): the person's tasks (operators see their own routine first), open
 * tasks with rewards, and for operators the sent tasks waiting for a check. Hidden until the migration is applied.
 */
export default function ProjectTasksBoard({ active }: { active: boolean }) {
  const { locale, money, user } = useUserContext();
  const ui = (key: CreateUiKey, values?: Record<string, string | number>) => createUi(key, locale, values);
  const [data, setData] = useState<Payload | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [failText, setFailText] = useState<string | null>(null);
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    const response = await fetchWithSupabaseAuth(`/api/project-tasks?locale=${locale}`, { cache: "no-store" }, { authRequired: true }).catch(() => null);
    if (response?.ok) setData(await response.json() as Payload);
  }, [locale]);
  useEffect(() => { if (active && userId) void load(); }, [active, userId, load]);

  if (!data?.available || (!data.tasks.length && !data.review.length)) return null;

  async function post(url: string, body: unknown) {
    setBusy(true);
    setFailed(false);
    setFailText(null);
    const response = await fetchWithSupabaseAuth(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { authRequired: true }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      // Automatic checks explain what is missing (no code in the post, another account, …) in the person's language.
      const answer = response ? await response.json().catch(() => null) as { error?: string; code?: string } | null : null;
      setFailText(answer?.code && answer.error ? answer.error : null);
      setFailed(true);
      return false;
    }
    await load();
    return true;
  }

  async function send(task: TaskView) {
    if (await post("/api/project-tasks", { taskId: task.id, note, locale })) { setWriting(null); setNote(""); }
  }

  const nicheTitle = (key: string) => NICHES.find((niche) => niche.key === key)?.title[locale === "ru" ? "ru" : "en"] ?? key;
  const mine = data.tasks.filter((task) => task.audience === "operator");
  const open = data.tasks.filter((task) => task.audience === "open");

  /** «Взяли» in the daily report: the person opened a task to do it (form or check), once per tap. */
  function took(task: TaskView) {
    trackProductEvent("project_task_opened", { task_id: task.id, auto_check: task.autoCheck ?? "" });
  }

  function row(task: TaskView) {
    const canSend = !task.locked && (task.status === "todo" || task.status === "rejected");
    const reward = [task.coreReward > 0 ? `+${money.format(task.coreReward)} Core` : "", task.walletReward > 0 ? `+${money.format(task.walletReward)} Wallet` : ""].filter(Boolean).join(" · ");
    return (
      <li className={`project-task is-${task.status}`} key={task.id}>
        <div className="project-task-head">
          <strong>{task.title}</strong>
          {reward ? <span className="path-chip">{reward}</span> : null}
        </div>
        {task.body ? <p>{task.body}</p> : null}
        <div className="project-task-meta">
          <span>{task.schedule === "once" ? <CheckCircle2 size={14} aria-hidden="true" /> : <Repeat size={14} aria-hidden="true" />} {ui(task.schedule)}</span>
          {task.dueOn ? <span><CalendarClock size={14} aria-hidden="true" /> {ui("due", { date: new Date(`${task.dueOn}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short" }) })}</span> : null}
          {task.locked ? <span><Lock size={14} aria-hidden="true" /> {"level" in task.locked ? ui("lockedLevel", { n: task.locked.level }) : ui("lockedSkill", { skill: nicheTitle(task.locked.skill) })}</span> : null}
          {task.status !== "todo" ? <span className={`project-task-status is-${task.status}`}>{ui(task.autoCheck && task.status === "submitted" ? "waitingBudget" : task.status)}</span> : null}
        </div>
        {task.autoCheck === "social_post" && canSend ? (
          <p className="project-task-note">
            {data?.socialCodes?.length
              ? <>{ui("yourCodes")} {data.socialCodes.map((item) => <span key={item.platform}><strong>{item.code}</strong> ({item.platform} @{item.handle}) </span>)}</>
              : ui("noCodes")}
          </p>
        ) : null}
        {writing === task.id ? (
          <div className="project-task-form">
            <textarea maxLength={1000} placeholder={ui(task.autoCheck === "social_post" ? "postPlaceholder" : "notePlaceholder")} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
            <div className="nova-request-actions">
              <button className="task-done-primary-button" type="button" disabled={busy || !note.trim()} onClick={() => void send(task)}>{ui(task.autoCheck ? "check" : "send")}</button>
              <button className="text-button" type="button" disabled={busy} onClick={() => { setWriting(null); setNote(""); }}>{ui("cancel")}</button>
            </div>
          </div>
        ) : canSend ? (
          <button className="secondary-button" type="button" disabled={busy} onClick={() => { if (task.audience === "open") took(task); return task.audience === "operator" || task.autoCheck === "referral_active" ? void post("/api/project-tasks", { taskId: task.id, note: "", locale }) : setWriting(task.id); }}>{ui(task.autoCheck === "referral_active" ? "check" : "done")}</button>
        ) : null}
      </li>
    );
  }

  return (
    <section className="project-tasks home-card" aria-label={ui("tasks")}>
      <span className="home-card-label"><ClipboardList size={14} aria-hidden="true" /> {ui("tasks")}</span>
      <p className="project-tasks-lead">{ui("tasksLead")}</p>
      {failed ? <small className="finance-error" role="alert">{failText ?? ui("error")}</small> : null}
      {data.review.length ? (
        <>
          <h3>{ui("review")}</h3>
          <ul className="project-task-list">
            {data.review.map((item) => (
              <li className="project-task" key={item.id}>
                <div className="project-task-head"><strong>{item.taskTitle}</strong><small>{item.period}</small></div>
                <p className="project-task-note">{item.note}</p>
                <div className="nova-request-actions">
                  <button className="task-done-primary-button" type="button" disabled={busy} onClick={() => void post("/api/project-tasks/review", { runId: item.id, approve: true })}>{ui("approve")}</button>
                  <button className="text-button" type="button" disabled={busy} onClick={() => void post("/api/project-tasks/review", { runId: item.id, approve: false })}>{ui("reject")}</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {mine.length ? (<><h3>{ui("mine")}</h3><ul className="project-task-list">{mine.map(row)}</ul></>) : null}
      {open.length ? (<>{mine.length ? <h3>{ui("open")}</h3> : null}<ul className="project-task-list">{open.map(row)}</ul></>) : null}
    </section>
  );
}
