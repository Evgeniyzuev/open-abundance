"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, ClipboardList, Lock, Repeat } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { createUi, type CreateUiKey } from "@/lib/createRoles";
import { NICHES } from "@/lib/nicheTasks";
import type { TaskView } from "@/lib/projectTasks";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

type Review = { id: string; taskTitle: string; note: string; period: string; createdAt: string };
type Payload = { available: boolean; tasks: TaskView[]; review: Review[] };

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
    const response = await fetchWithSupabaseAuth(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { authRequired: true }).catch(() => null);
    setBusy(false);
    if (!response?.ok) { setFailed(true); return false; }
    await load();
    return true;
  }

  async function send(task: TaskView) {
    if (await post("/api/project-tasks", { taskId: task.id, note })) { setWriting(null); setNote(""); }
  }

  const nicheTitle = (key: string) => NICHES.find((niche) => niche.key === key)?.title[locale === "ru" ? "ru" : "en"] ?? key;
  const mine = data.tasks.filter((task) => task.audience === "operator");
  const open = data.tasks.filter((task) => task.audience === "open");

  function row(task: TaskView) {
    const canSend = !task.locked && (task.status === "todo" || task.status === "rejected");
    const reward = [task.coreReward > 0 ? `+${money.format(task.coreReward)} ${locale === "ru" ? "Ядро" : "Core"}` : "", task.walletReward > 0 ? `+${money.format(task.walletReward)} ${locale === "ru" ? "Кошелёк" : "Wallet"}` : ""].filter(Boolean).join(" · ");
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
          {task.status !== "todo" ? <span className={`project-task-status is-${task.status}`}>{ui(task.status)}</span> : null}
        </div>
        {writing === task.id ? (
          <div className="project-task-form">
            <textarea maxLength={1000} placeholder={ui("notePlaceholder")} rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
            <div className="nova-request-actions">
              <button className="task-done-primary-button" type="button" disabled={busy || !note.trim()} onClick={() => void send(task)}>{ui("send")}</button>
              <button className="text-button" type="button" disabled={busy} onClick={() => { setWriting(null); setNote(""); }}>{ui("cancel")}</button>
            </div>
          </div>
        ) : canSend ? (
          <button className="secondary-button" type="button" disabled={busy} onClick={() => (task.audience === "operator" ? void post("/api/project-tasks", { taskId: task.id, note: "" }) : setWriting(task.id))}>{ui("done")}</button>
        ) : null}
      </li>
    );
  }

  return (
    <section className="project-tasks home-card" aria-label={ui("tasks")}>
      <span className="home-card-label"><ClipboardList size={14} aria-hidden="true" /> {ui("tasks")}</span>
      <p className="project-tasks-lead">{ui("tasksLead")}</p>
      {failed ? <small className="finance-error" role="alert">{ui("error")}</small> : null}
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
