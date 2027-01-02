"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ArrowRight, Check, ExternalLink, Flame, Archive, Newspaper, Target, X } from "lucide-react";
import { Confetti } from "@/components/ui/Celebration";
import { useUserContext } from "@/components/UserProvider";
import { useHistoryLayer } from "@/lib/historyLayer";
import {
  addStreakDay, buildQueue, FOCUS_STORAGE, focusStreak, focusUi, markDone, markLater, OPEN_FOCUS_EVENT, readDay,
  type FocusDay, type FocusItem, type FocusUiKey
} from "@/lib/focusToday";
import type { TrailNode } from "@/lib/pathTrail";
import type { TaskView } from "@/lib/projectTasks";
import { OPEN_OPERATOR_EVENT, OPEN_OPERATOR_KEY } from "@/lib/operatorOpen";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { getNextStep, isCompletedOn, isDueOn, todayKey } from "@/lib/taskSchedule";
import { completeTaskDay, getTaskCompletions, getTasks, TASKS_CHANGED_EVENT, type TaskItem } from "@/lib/tasksStore";
import { playUiSound } from "@/lib/ui/sound";

function storageGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* storage off: focus still works for this visit */ }
}

/**
 * «Фокус на сегодня»: a pill on Path that opens a full-screen deck with one necessary thing at a time. «Сделал»
 * closes it with confetti, «Позже» (or a swipe left) puts it behind the others, «Всё остальное» returns to the app.
 * Operators get it opened by itself once a day while their routine is not done.
 */
export default function FocusToday({ active, next, chestOpenable, onOpenStep, onOpenChest, onOpenTask, onOpenFeed, onPickStep, onOpenScreen }: {
  active: boolean;
  next: TrailNode | null;
  chestOpenable: boolean;
  onOpenStep: (node: TrailNode) => void;
  onOpenChest: () => void;
  onOpenTask: (id: string) => void;
  onOpenFeed: () => void;
  onPickStep: () => void;
  onOpenScreen?: (screen: string) => void;
}) {
  const { locale, money, user } = useUserContext();
  const ui = (key: FocusUiKey, values?: Record<string, string | number>) => focusUi(key, locale, values);
  const userId = user?.id ?? null;
  const [open, setOpen] = useState(false);
  // The deck covers the screen: Back (iOS edge swipe, Android button) closes it instead of leaving the screen under it.
  useHistoryLayer(open, () => setOpen(false));
  const [day, setDay] = useState<FocusDay | null>(null);
  const [projectTasks, setProjectTasks] = useState<TaskView[] | null>(null);
  const [own, setOwn] = useState<TaskItem[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [leaving, setLeaving] = useState<"done" | "later" | null>(null);
  const [burst, setBurst] = useState(0);
  const [streakDays, setStreakDays] = useState<string[]>([]);
  const [auto, setAuto] = useState(true);
  const drag = useRef<{ x: number; dx: number } | null>(null);
  const [dx, setDx] = useState(0);
  const today = todayKey();

  useEffect(() => {
    setDay(readDay(storageGet(FOCUS_STORAGE.day), today));
    try { setStreakDays(JSON.parse(storageGet(FOCUS_STORAGE.streak) ?? "[]") as string[]); } catch { setStreakDays([]); }
    setAuto(storageGet(FOCUS_STORAGE.auto) !== "0");
  }, [today]);

  const save = useCallback((nextDay: FocusDay) => {
    setDay(nextDay);
    storageSet(FOCUS_STORAGE.day, JSON.stringify(nextDay));
  }, []);

  const loadProject = useCallback(async () => {
    const response = await fetchWithSupabaseAuth(`/api/project-tasks?locale=${locale}`, { cache: "no-store" }, { authRequired: true }).catch(() => null);
    const payload = response?.ok ? (await response.json() as { available?: boolean; tasks?: TaskView[] }) : null;
    setProjectTasks(payload?.available ? payload.tasks ?? [] : []);
  }, [locale]);
  const loadOwn = useCallback(async () => {
    try {
      const [stored, completions] = await Promise.all([getTasks(), getTaskCompletions()]);
      setOwn(stored.filter((task) => isDueOn(task, today) && !isCompletedOn(task.id, today, completions)));
    } catch { setOwn([]); }
  }, [today]);

  useEffect(() => {
    if (!active || !userId) return;
    void loadProject();
    void loadOwn();
    window.addEventListener(TASKS_CHANGED_EVENT, loadOwn);
    return () => window.removeEventListener(TASKS_CHANGED_EVENT, loadOwn);
  }, [active, userId, loadProject, loadOwn]);

  // The path step counts as done once the trail has moved past the step it showed this morning.
  useEffect(() => {
    if (!day || !next || next.kind === "chest") return;
    if (day.pathStart === undefined || day.pathStart === null) { save({ ...day, pathStart: next.id }); return; }
    if (day.pathStart !== next.id && !day.done.includes(`path:${day.pathStart}`)) save(markDone(day, `path:${day.pathStart}`));
  }, [day, next, save]);

  const items = useMemo<FocusItem[]>(() => {
    const list: FocusItem[] = [];
    const reward = (task: TaskView) => [task.coreReward > 0 ? `+${money.format(task.coreReward)} ${locale === "ru" ? "Ядро" : "Core"}` : "", task.walletReward > 0 ? `+${money.format(task.walletReward)} ${locale === "ru" ? "Кошелёк" : "Wallet"}` : ""].filter(Boolean).join(" · ") || undefined;
    for (const task of projectTasks ?? []) {
      if (task.audience !== "operator" || (task.status !== "todo" && task.status !== "rejected")) continue;
      list.push({ id: `ops:${task.id}`, kind: "ops", ref: task.id, title: task.title, body: task.body, action: "done", go: task.link ? { to: "link", link: task.link } : undefined });
    }
    for (const task of own) {
      const strict = Boolean(task.streak && !task.streak.softMode);
      const step = getNextStep(task);
      list.push({ id: `own:${task.id}`, kind: "own", ref: task.id, title: task.title, body: step ?? (task.description || undefined), action: strict ? "open" : "done", go: { to: "task" } });
    }
    const pathStart = day?.pathStart ?? next?.id ?? null;
    if (pathStart && next && pathStart === next.id && next.kind !== "chest") {
      list.push({ id: `path:${next.id}`, kind: "path", ref: next.id, title: next.title, reward: next.reward ? `+${money.format(next.reward)} ${locale === "ru" ? "Ядро" : "Core"}` : undefined, action: "done", go: { to: "step" } });
    }
    const openTask = (projectTasks ?? []).find((task) => task.audience === "open" && !task.locked && (task.status === "todo" || task.status === "rejected"));
    if (openTask) list.push({ id: `open:${openTask.id}`, kind: "open", ref: openTask.id, title: openTask.title, body: openTask.body, reward: reward(openTask), action: "note", go: openTask.link ? { to: "link", link: openTask.link } : undefined });
    if (chestOpenable) list.push({ id: "chest:today", kind: "chest", ref: "chest", title: ui("chestTitle"), action: "open", go: { to: "chest" } });
    return list;
    // ui depends only on locale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectTasks, own, next, chestOpenable, day?.pathStart, money, locale]);

  const { queue, done, total } = day ? buildQueue(items, day) : { queue: [], done: 0, total: 0 };
  const current = queue[0] ?? null;
  const streak = focusStreak(streakDays, today);
  const opsWaiting = items.some((item) => item.kind === "ops" && !day?.done.includes(item.id));

  // Opened by itself: once a day for operators while their routine waits, or by a link (?focus=1) / an event.
  useEffect(() => {
    if (!active || !day || projectTasks === null) return;
    if (opsWaiting && auto && storageGet(FOCUS_STORAGE.autoOpened) !== today) {
      storageSet(FOCUS_STORAGE.autoOpened, today);
      setOpen(true);
      trackProductEvent("focus_opened", { source: "auto" });
    }
  }, [active, day, projectTasks, opsWaiting, auto, today]);
  useEffect(() => {
    const show = () => { setOpen(true); trackProductEvent("focus_opened", { source: "event" }); };
    if (new URLSearchParams(window.location.search).get("focus") === "1") show();
    window.addEventListener(OPEN_FOCUS_EVENT, show);
    return () => window.removeEventListener(OPEN_FOCUS_EVENT, show);
  }, []);
  // Leaving Home (another tab, Back) puts the deck away.
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!userId || !day) return null;

  function finish(item: FocusItem) {
    setLeaving("done");
    setBurst((value) => value + 1);
    playUiSound("reward");
    trackProductEvent("focus_item_done", { kind: item.kind });
    const days = addStreakDay(streakDays, today);
    setStreakDays(days);
    storageSet(FOCUS_STORAGE.streak, JSON.stringify(days));
    window.setTimeout(() => { setLeaving(null); setNote(""); save(markDone(readDay(storageGet(FOCUS_STORAGE.day), today), item.id)); }, 320);
  }

  function later(item: FocusItem) {
    if (queue.length < 2) return;
    setLeaving("later");
    trackProductEvent("focus_item_later", { kind: item.kind });
    window.setTimeout(() => { setLeaving(null); setNote(""); save(markLater(readDay(storageGet(FOCUS_STORAGE.day), today), item.id)); }, 260);
  }

  async function sendProject(item: FocusItem, text: string) {
    setBusy(true);
    setFailed(false);
    const response = await fetchWithSupabaseAuth("/api/project-tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId: item.ref, note: text }) }, { authRequired: true }).catch(() => null);
    setBusy(false);
    // 409: already sent for this period from the board; it counts as done here too.
    if (!response?.ok && response?.status !== 409) { setFailed(true); return; }
    finish(item);
    void loadProject();
  }

  async function act(item: FocusItem) {
    if (busy || leaving) return;
    if (item.kind === "ops") return sendProject(item, "");
    if (item.kind === "open") return sendProject(item, note.trim());
    if (item.kind === "own") {
      setBusy(true);
      try { await completeTaskDay(item.ref, today); finish(item); } catch { setFailed(true); }
      setBusy(false);
      return;
    }
    // The path step was done on its quest screen: marking it here only moves the deck on.
    finish(item);
  }

  /** «Перейти к задаче»: the deck steps aside and waits on Path with the same card on top. */
  function goTo(item: FocusItem) {
    const go = item.go;
    if (!go || busy || leaving) return;
    trackProductEvent("focus_item_opened", { kind: item.kind, to: go.to });
    if (go.to !== "link") {
      setOpen(false);
      if (go.to === "task") onOpenTask(item.ref);
      else if (go.to === "chest") onOpenChest();
      else if (next) onOpenStep(next);
      return;
    }
    if (/^https:\/\//.test(go.link)) { window.open(go.link, "_blank", "noopener"); return; }
    setOpen(false);
    if (go.link === "operator") {
      storageSet(OPEN_OPERATOR_KEY, "1");
      window.dispatchEvent(new Event(OPEN_OPERATOR_EVENT));
      return onOpenScreen?.("people.profile");
    }
    if (go.link.startsWith("screen:")) return onOpenScreen?.(go.link.slice(7));
    window.location.assign(go.link);
  }

  function onPointerDown(event: ReactPointerEvent) {
    if ((event.target as HTMLElement).closest("button, textarea, a")) return;
    drag.current = { x: event.clientX, dx: 0 };
  }
  function onPointerMove(event: ReactPointerEvent) {
    if (!drag.current) return;
    drag.current.dx = Math.min(0, event.clientX - drag.current.x);
    setDx(drag.current.dx);
  }
  function onPointerUp() {
    const moved = drag.current?.dx ?? 0;
    drag.current = null;
    setDx(0);
    if (moved < -90 && current) later(current);
  }

  const left = queue.length;
  const kindLabel = (item: FocusItem) => ui(`kind.${item.kind}` as FocusUiKey);
  const buttonLabel = (item: FocusItem) => (item.action === "note" ? ui("send") : ui("done"));

  return (
    <>
      <button className={`focus-pill${left ? " has-items" : ""}`} type="button" onClick={() => { setOpen(true); trackProductEvent("focus_opened", { source: "pill" }); }}>
        <Target size={16} aria-hidden="true" />
        <span>{left ? ui("openCount", { n: left }) : ui("open")}</span>
        {streak > 0 ? <span className="focus-pill-streak"><Flame size={14} aria-hidden="true" />{streak}</span> : null}
      </button>

      {open ? (
        <div className="focus-overlay" role="dialog" aria-modal="true" aria-label={ui("title")}>
          <header className="focus-top">
            <div className="focus-progress" aria-label={ui("of", { n: done, m: total })}>
              {Array.from({ length: Math.max(total, 1) }, (_, index) => <i key={index} className={index < done ? "is-done" : index === done ? "is-now" : undefined} />)}
            </div>
            <div className="focus-top-row">
              <strong>{ui("title")}</strong>
              {streak > 0 ? <span className="focus-streak"><Flame size={15} aria-hidden="true" />{ui("streak", { n: streak })}</span> : null}
              <button className="focus-close" type="button" aria-label={ui("close")} onClick={() => setOpen(false)}><X size={20} /></button>
            </div>
          </header>

          <main className="focus-stage">
            {burst ? <span className="focus-burst" key={burst}><Confetti /></span> : null}
            {current ? (
              <article
                key={current.id}
                className={`focus-card is-${current.kind}${leaving ? ` is-leaving-${leaving}` : ""}`}
                style={dx ? { transform: `translateX(${dx}px) rotate(${dx / 30}deg)`, opacity: Math.max(0.4, 1 + dx / 300) } : undefined}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                <span className="focus-kind">{kindLabel(current)} · {ui("of", { n: done + 1, m: total })}</span>
                <h2>{current.title}</h2>
                {current.body ? <p>{current.body}</p> : null}
                {current.reward ? <span className="path-chip">{current.reward}</span> : null}
                {current.action === "note" ? (
                  <textarea maxLength={1000} rows={3} placeholder={ui("notePlaceholder")} value={note} onChange={(event) => setNote(event.target.value)} />
                ) : null}
                {failed ? <small className="finance-error" role="alert">{ui("error")}</small> : null}
                <div className="focus-actions">
                  {current.go ? (
                    <button className="challenge-primary-action focus-main" type="button" disabled={busy} onClick={() => goTo(current)}>
                      {ui("go")}{current.go.to === "link" && current.go.link.startsWith("https://") ? <ExternalLink size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
                    </button>
                  ) : null}
                  {current.action !== "open" ? (
                    <button className={current.go ? "secondary-button focus-done" : "challenge-primary-action focus-main"} type="button" disabled={busy || (current.action === "note" && !note.trim())} onClick={() => void act(current)}>
                      {current.action === "done" ? <Check size={18} aria-hidden="true" /> : null}{buttonLabel(current)}
                    </button>
                  ) : null}
                  {queue.length > 1 ? <button className="text-button" type="button" disabled={busy} onClick={() => later(current)}>{ui("later")}</button> : null}
                </div>
                {queue.length > 1 ? <small className="focus-hint">{ui("swipeHint")}</small> : null}
              </article>
            ) : (
              <article className="focus-card is-finished">
                <span className="focus-finished-icon" aria-hidden="true">{done ? <Check size={34} /> : <Target size={34} />}</span>
                <h2>{done ? ui("allDone") : ui("empty")}</h2>
                <p>{done ? ui("allDoneLead") : ui("emptyLead")}</p>
                {done ? (
                  <button className="challenge-primary-action focus-main" type="button" onClick={() => { trackProductEvent("focus_evening_feed"); setOpen(false); onOpenFeed(); }}>
                    <Newspaper size={18} aria-hidden="true" />{ui("evening")}
                  </button>
                ) : (
                  <button className="challenge-primary-action focus-main" type="button" onClick={() => { setOpen(false); onPickStep(); }}>
                    {ui("pickStep")}<ArrowRight size={17} aria-hidden="true" />
                  </button>
                )}
              </article>
            )}
          </main>

          <footer className="focus-bottom">
            <button className="focus-cupboard" type="button" onClick={() => { trackProductEvent("focus_cupboard"); setOpen(false); }}>
              <Archive size={18} aria-hidden="true" /><span><strong>{ui("cupboard")}</strong><small>{ui("cupboardHint")}</small></span>
            </button>
            {items.some((item) => item.kind === "ops") || !auto ? (
              <button className="text-button focus-auto" type="button" onClick={() => { const value = !auto; setAuto(value); storageSet(FOCUS_STORAGE.auto, value ? "1" : "0"); }}>
                {auto ? ui("autoOff") : ui("autoOn")}
              </button>
            ) : null}
          </footer>
        </div>
      ) : null}
    </>
  );
}
