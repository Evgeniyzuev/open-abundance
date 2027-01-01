"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ArrowRight, Check, Eye, Hand, Layers, Lightbulb, Lock, Sparkles, ThumbsDown, X } from "lucide-react";
import { Confetti } from "@/components/ui/Celebration";
import { useUserContext } from "@/components/UserProvider";
import { catalogIdeas, dreamStepFor, sphereOfCategory, type DreamState } from "@/lib/dreamRounds";
import type { DreamCard } from "@/lib/dreamFeed";
import {
  dwellSignal, guessTopic, INTEREST_STORAGE, interestHook, isTopic, orderByInterest, readProfile, recordSignal, topInterests, withPrior,
  type InterestSignal
} from "@/lib/interestProfile";
import { trackProductEvent } from "@/lib/productAnalytics";
import type { TaskView } from "@/lib/projectTasks";
import type { DailyPair } from "@/lib/sharedResources";
import type { FeedPayload, FeedPost } from "@/lib/socialFeed";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import {
  addLater, addPromise, buildFeed, CHAINS, chainCard, FEED_OPENED_STORAGE, FEED_STORAGE, feedUi, GATE_DELAY_MS, hookFor, keepPromise, markSeen,
  OPEN_TASK_FEED_EVENT, pendingPromise, promiseDay, readPrefs, readState, recallFor, stepCards, thinkFor, tuneKind, wishChain,
  type FeedCard, type FeedPrefs, type FeedState, type FeedUiKey
} from "@/lib/taskFeed";
import { todayKey } from "@/lib/taskSchedule";
import { completeTaskDay, getTaskCompletions, saveTask } from "@/lib/tasksStore";
import { playUiSound } from "@/lib/ui/sound";

function storageGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function storageSet(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* storage off: the feed still works for this visit */ }
}

type Extra = { wishTitle?: string; projectTaskId?: string; pair?: DailyPair; fullText?: string; idea?: DreamCard };
type Finish = { chain: string; title: string; leads?: "market" | "create" | "nova" };
const REASONS = ["boring", "hard", "time", "faith"] as const;
const RATINGS = ["😕", "😐", "🙂", "😃", "🔥"];

/**
 * «Лента дел» (docs/TASK_FEED_PLAN.md): an evening feed of full-screen cards, mostly to watch. Every few cards one is a
 * thing to try whose start is already on the card; «Хочу» (or a swipe right) opens a chain of 1-2 minute steps; a swipe
 * left is «Не моё»; up is next. Long posts open after a short pause only once the person's own promise is kept.
 */
export default function TaskFeed({ active, onOpenScreen, onOpenNova }: { active: boolean; onOpenScreen?: (screen: string) => void; onOpenNova: () => void }) {
  const { locale, money, user } = useUserContext();
  const ui = (key: FeedUiKey, values?: Record<string, string | number>) => feedUi(key, locale, values);
  const userId = user?.id ?? null;
  const today = todayKey();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cards, setCards] = useState<FeedCard[]>([]);
  const [extra, setExtra] = useState<Record<string, Extra>>({});
  const [index, setIndex] = useState(0);
  const [prefs, setPrefs] = useState<FeedPrefs>(() => readPrefs(null));
  const [feedState, setFeedState] = useState<FeedState>(() => readState(null));
  const [doneTasks, setDoneTasks] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [gated, setGated] = useState(false);
  const [reasonsFor, setReasonsFor] = useState<FeedCard | null>(null);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [timerLeft, setTimerLeft] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const chainStarted = useRef<number>(0);
  // The card on screen and since when: leaving it turns the time into an interest signal (no questions asked).
  const shown = useRef<{ card: FeedCard; at: number } | null>(null);
  const cardRef = useRef<FeedCard | null>(null);

  useEffect(() => {
    setPrefs(readPrefs(storageGet(FEED_STORAGE.prefs)));
    setFeedState(readState(storageGet(FEED_STORAGE.state)));
  }, []);

  const saveState = useCallback((next: FeedState) => { setFeedState(next); storageSet(FEED_STORAGE.state, JSON.stringify(next)); }, []);
  const savePrefs = useCallback((next: FeedPrefs) => { setPrefs(next); storageSet(FEED_STORAGE.prefs, JSON.stringify(next)); }, []);
  // What the person does with a card moves the score of its topic (lib/interestProfile.ts), kept on the device.
  const learn = useCallback((card: FeedCard | null | undefined, signal: InterestSignal) => {
    if (!card?.topic) return;
    storageSet(INTEREST_STORAGE, JSON.stringify(recordSignal(readProfile(storageGet(INTEREST_STORAGE)), card.topic, signal)));
  }, []);
  const leaveCard = useCallback(() => {
    const was = shown.current;
    shown.current = null;
    if (was) learn(was.card, dwellSignal(Date.now() - was.at));
  }, [learn]);
  const flash = useCallback((text: string) => { setToast(text); window.setTimeout(() => setToast(null), 2200); }, []);
  // What the person does with a card goes to the operators' summary (fire and forget; the feed never waits for it).
  const report = useCallback((card: Pick<FeedCard, "kind" | "ref" | "title" | "chain"> | { kind: string; ref: string }, action: string, extraFields: Record<string, unknown> = {}) => {
    const full = card as FeedCard;
    const ref = full.kind === "chain" || full.kind === "practice" ? full.ref : full.kind === "step" ? full.ref.slice(0, full.ref.lastIndexOf(":")) : (full.title ?? full.ref);
    void fetchWithSupabaseAuth("/api/task-feed/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: full.kind, ref: String(ref).slice(0, 120), action, ...extraFields }) }, { authRequired: true }).catch(() => null);
  }, []);

  const refreshDone = useCallback(async () => {
    try { setDoneTasks((await getTaskCompletions()).map((completion) => completion.taskId)); } catch { setDoneTasks([]); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const get = async <T,>(url: string): Promise<T | null> => {
      const response = await fetchWithSupabaseAuth(url, { cache: "no-store" }, { authRequired: true }).catch(() => null);
      return response?.ok ? ((await response.json().catch(() => null)) as T | null) : null;
    };
    const [dreams, feed, resources, tasks] = await Promise.all([
      get<DreamState>("/api/dreams/state"),
      get<FeedPayload>(`/api/social/feed?${new URLSearchParams({ scope: "feed", locale, limit: "14", ts: String(Date.now()) })}`),
      get<{ available?: boolean; pair?: DailyPair | null }>("/api/resources"),
      get<{ available?: boolean; tasks?: TaskView[] }>(`/api/project-tasks?locale=${locale}`)
    ]);
    await refreshDone();
    const state = readState(storageGet(FEED_STORAGE.state));
    const sphereLikes: Record<string, number> = {};
    for (const wish of dreams?.wishes ?? []) { const sphere = sphereOfCategory(wish.category); sphereLikes[sphere] = (sphereLikes[sphere] ?? 0) + 1; }
    const ctx = { sphereLikes, obstacle: dreams?.obstacle ?? null, level: dreams?.level ?? 0 };
    const list: FeedCard[] = [];
    const more: Record<string, Extra> = {};

    for (const post of (feed?.posts ?? []) as FeedPost[]) {
      if (post.status !== "published" || post.author_user_id === userId) continue;
      const text = (post.body ?? "").trim();
      const title = (post.title ?? "").trim() || text.split("\n")[0].slice(0, 90);
      if (!title) continue;
      const media = post.media?.[0];
      const id = `post:${post.id}`;
      list.push({ id, mode: "watch", kind: "post", ref: post.id, title, body: text.slice(0, 160) + (text.length > 160 ? "…" : ""), image: media?.thumbnail_url ?? media?.media_url ?? null, author: post.authorName ?? post.author_label, gateable: text.length > 200, topic: guessTopic(`${title} ${text}`) ?? undefined });
      more[id] = { fullText: text };
    }
    for (const wish of (dreams?.wishes ?? []).slice(0, 6)) {
      const id = `wish:${wish.id}`;
      const hook = wish.level > (dreams?.level ?? 0) ? ui("wishLevel", { n: wish.level, l: dreams?.level ?? 0 }) : undefined;
      list.push({ id, mode: "watch", kind: "wish", ref: wish.id, title: wish.title, body: dreamStepFor(wish.title, locale), image: wish.imageUrl, hook, chain: `wish:${wish.id}`, topic: sphereOfCategory(wish.category) });
      more[id] = { wishTitle: wish.title };
    }
    // Ready wish ideas (what people commonly want), so even a brand-new person has plenty to scroll and the feed learns.
    for (const idea of catalogIdeas(locale, (dreams?.wishes ?? []).map((wish) => wish.title))) {
      const id = `idea:${idea.id}`;
      const chain = `wish:idea-${idea.id}`;
      const cost = idea.cost ? ` · ${idea.cost}` : "";
      list.push({ id, mode: "watch", kind: "idea", ref: idea.id, title: idea.title, body: `${idea.imageUrl ? "" : `${idea.emoji ?? ""} `}${idea.description}${cost}`.trim(), image: idea.imageUrl, chain, topic: isTopic(idea.sphere) ? idea.sphere : undefined });
      more[id] = { wishTitle: idea.title, idea };
      more[chain] = { wishTitle: idea.title };
    }
    if (resources?.available && resources.pair) {
      const pair = resources.pair;
      const id = `pair:${pair.resource.id}`;
      list.push({ id, mode: "watch", kind: "pair", ref: pair.resource.id, title: pair.resource.title, body: pair.kind === "get" ? ui("pairGet") : `${ui("pairGive")}: «${pair.requestText}»`, topic: "purchases" });
      more[id] = { pair };
    }
    for (const chain of CHAINS) {
      const card = chainCard(chain, locale);
      list.push({ ...card, hook: hookFor(card, ctx, locale) });
    }
    const openTask = (tasks?.available ? tasks.tasks ?? [] : []).find((task) => task.audience === "open" && !task.locked && (task.status === "todo" || task.status === "rejected"));
    if (openTask) {
      const id = `project:${openTask.id}`;
      const reward = [openTask.coreReward > 0 ? `+${money.format(openTask.coreReward)} Core` : "", openTask.walletReward > 0 ? `+${money.format(openTask.walletReward)} Wallet` : ""].filter(Boolean).join(" · ") || undefined;
      list.push({ id, mode: "try", kind: "project", ref: openTask.id, title: openTask.title, body: openTask.body, reward, start: { type: "note", prefill: "", placeholder: ui("send") }, topic: "business" });
      more[id] = { projectTaskId: openTask.id };
    }

    const spheres = Object.keys(sphereLikes);
    const question = thinkFor(spheres, today, locale);
    const think: FeedCard = { id: `think:${today}`, mode: "think", kind: "think", ref: today, title: question, body: ui("thinkLead") };
    const recallText = recallFor(state, today);
    const recall: FeedCard | null = recallText ? { id: `recall:${state.think?.day}`, mode: "recall", kind: "recall", ref: state.think?.day ?? "", title: recallText, start: { type: "note", prefill: "", placeholder: ui("recallPlaceholder") } } : null;
    // Interests: what the person did with earlier cards plus the wishes they already picked. Topics they linger on come
    // more often, a share of the rest keeps coming so they can discover something new.
    const profile = withPrior(readProfile(storageGet(INTEREST_STORAGE)), sphereLikes);
    const top = topInterests(profile);
    const ordered = orderByInterest(list, (card) => card.topic, profile);
    // The honest line goes on the first card of each top topic that actually made it into tonight's feed.
    const told = new Set<string>();
    const built = buildFeed(ordered, readPrefs(storageGet(FEED_STORAGE.prefs)), state, think, recall).map((card) => {
      if (card.hook || !card.topic || !top.includes(card.topic) || told.has(card.topic)) return card;
      told.add(card.topic);
      return { ...card, hook: interestHook(card.topic, locale) };
    });
    setExtra(more);
    setCards(built);
    setIndex(0);
    setLoading(false);
    trackProductEvent("task_feed_built", { cards: built.length, watch: built.filter((card) => card.mode === "watch").length, try: built.filter((card) => card.mode === "try").length, ideas: built.filter((card) => card.kind === "idea").length, top: top.join(",") || null });
    // ui depends only on locale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, money, refreshDone, today, userId]);

  const show = useCallback((source: string) => { setOpen(true); storageSet(FEED_OPENED_STORAGE, todayKey()); trackProductEvent("task_feed_opened", { source }); }, []);
  useEffect(() => {
    const onEvent = () => show("event");
    if (new URLSearchParams(window.location.search).get("feed") === "tasks") show("link");
    window.addEventListener(OPEN_TASK_FEED_EVENT, onEvent);
    return () => window.removeEventListener(OPEN_TASK_FEED_EVENT, onEvent);
  }, [show]);
  useEffect(() => { if (open && userId) void load(); }, [open, userId, load]);
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  // Closing the feed (or leaving the page) ends the time on the last card.
  useEffect(() => {
    if (!open) { leaveCard(); return; }
    const onHide = () => { if (document.visibilityState === "hidden") leaveCard(); else if (!shown.current && cardRef.current) shown.current = { card: cardRef.current, at: Date.now() }; };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [open, leaveCard]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  const current = cards[index] ?? null;
  cardRef.current = finish ? null : current;
  const promise = pendingPromise(feedState, today, doneTasks);

  // A fresh card: reset the inline start (the note is already filled with its first words; the timer runs by itself).
  useEffect(() => {
    setExpanded(false);
    setGated(false);
    setFailed(false);
    setNote(current?.start?.type === "note" ? current.start.prefill : "");
    setTimerLeft(current?.start?.type === "timer" ? current.start.seconds : null);
    if (current) saveState(markSeen(readState(storageGet(FEED_STORAGE.state)), [current.id]));
    leaveCard();
    if (current) shown.current = { card: current, at: Date.now() };
  }, [current, saveState, leaveCard]);

  useEffect(() => {
    if (timerLeft === null || timerLeft <= 0) return;
    const id = window.setTimeout(() => setTimerLeft((value) => (value === null ? null : value - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [timerLeft]);

  // The pause: a second after a long post opens, it blurs until the person's own promise is kept.
  useEffect(() => {
    if (!expanded || !promise) return;
    const id = window.setTimeout(() => { setGated(true); trackProductEvent("task_feed_gate_shown"); }, GATE_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [expanded, promise]);

  if (!userId) return null;

  function next() {
    setReasonsFor(null);
    setIndex((value) => value + 1);
  }

  function attempt() {
    setBurst((value) => value + 1);
    playUiSound("reward");
    flash(ui("attempt"));
  }

  function want(card: FeedCard) {
    trackProductEvent("task_feed_want", { kind: card.kind });
    report(card, "want");
    learn(card, "want");
    const idea = extra[card.id]?.idea;
    // A ready idea becomes the person's own (private) wish, like a right swipe in «Лента мечты».
    if (idea) {
      void fetchWithSupabaseAuth("/api/wishes", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: idea.title, description: idea.description, category: idea.category, imageUrl: idea.imageUrl ?? undefined, targetAmount: idea.price > 0 ? idea.price : undefined, locale, visibility: "private" }) }, { authRequired: true })
        .then((response) => { if (response.ok) { flash(ui("ideaSaved")); trackProductEvent("task_feed_idea_saved", { topic: card.topic ?? null }); } })
        .catch(() => null);
    }
    if (card.kind === "pair") { setOpen(false); onOpenScreen?.("people.create"); return; }
    if (!card.chain) { next(); return; }
    let steps: FeedCard[] = [];
    if (card.chain.startsWith("wish:")) {
      const title = extra[card.id]?.wishTitle ?? card.title;
      steps = stepCards(card.chain, wishChain(title, dreamStepFor(title, locale)), locale);
    } else {
      const def = CHAINS.find((chain) => chain.key === card.chain);
      if (def) steps = stepCards(def.key, def.steps, locale);
    }
    if (!steps.length) { next(); return; }
    steps = steps.map((step) => ({ ...step, topic: card.topic }));
    chainStarted.current = Date.now();
    setCards((list) => [...list.slice(0, index + 1), ...steps, ...list.slice(index + 1)]);
    setIndex((value) => value + 1);
  }

  function notMine(card: FeedCard, reason?: string) {
    trackProductEvent("task_feed_not_mine", { kind: card.kind, reason: reason ?? "none" });
    report(card, "not_mine", { reason: reason ?? null });
    learn(card, "notMine");
    // Only a reason on a thing to try mutes its kind; a post or a wish is just skipped (one post must not hide them all).
    if (reason && card.mode === "try" && card.kind !== "step") savePrefs(tuneKind(prefs, card.kind, "notMine"));
    next();
  }

  function moreLike(card: FeedCard) {
    trackProductEvent("task_feed_more", { kind: card.kind });
    report(card, "more");
    learn(card, "more");
    savePrefs(tuneKind(prefs, card.kind, "more"));
    flash(ui("more"));
  }

  async function stepDone(card: FeedCard, choice?: number) {
    const [chainKey, stepIndex] = [card.ref.slice(0, card.ref.lastIndexOf(":")), Number(card.ref.slice(card.ref.lastIndexOf(":") + 1))];
    const isLast = !cards[index + 1] || cards[index + 1].kind !== "step" || !cards[index + 1].ref.startsWith(`${chainKey}:`);
    trackProductEvent("task_feed_step", { chain: chainKey.startsWith("wish:") ? "wish" : chainKey, step: stepIndex, last: isLast });
    let savedTask: string | null = null;
    // The wish chain ends with «Когда?»: the step becomes the person's own task — the promise the gate will ask for.
    if (chainKey.startsWith("wish:") && card.start?.type === "choice" && choice !== undefined) {
      const stepCard = cards.slice(0, index).reverse().find((item) => item.ref.startsWith(`${chainKey}:`) && item.start?.type === "note");
      const saved = stepCard ? storageGet(`oa.taskFeed.note:${stepCard.id}`) : null;
      const stepText = (saved ?? (stepCard?.start?.type === "note" ? stepCard.start.prefill : "")).trim() || card.title;
      const day = promiseDay(choice, today);
      const taskId = `feed-${chainKey.slice(5)}-${Date.now().toString(36)}`;
      try {
        await saveTask({ id: taskId, title: stepText.slice(0, 120), description: extra[`wish:${chainKey.slice(5)}`]?.wishTitle ?? "", schedule: { type: "once", date: day }, syncStatus: "local" });
        saveState(addPromise(readState(storageGet(FEED_STORAGE.state)), { id: taskId, title: stepText.slice(0, 120), taskId, day, wish: extra[`wish:${chainKey.slice(5)}`]?.wishTitle }));
        report({ kind: "wish", ref: extra[`wish:${chainKey.slice(5)}`]?.wishTitle ?? "" }, "promise");
        savedTask = ui("savedTask", { day: new Date(`${day}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" }) });
      } catch { setFailed(true); }
    }
    if (isLast) {
      learn(card, "done");
      const def = CHAINS.find((chain) => chain.key === chainKey);
      attempt();
      if (savedTask) flash(savedTask);
      setRating(null);
      setNote("");
      const wishTitle = chainKey.startsWith("wish:") ? extra[`wish:${chainKey.slice(5)}`]?.wishTitle : undefined;
      setFinish({ chain: chainKey, title: wishTitle ?? def?.title[locale === "ru" ? "ru" : "en"] ?? card.title, leads: def?.finish });
      return;
    }
    next();
  }

  async function sendProject(card: FeedCard) {
    const taskId = extra[card.id]?.projectTaskId;
    if (!taskId || !note.trim()) return;
    setBusy(true);
    setFailed(false);
    const response = await fetchWithSupabaseAuth("/api/project-tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId, note: note.trim() }) }, { authRequired: true }).catch(() => null);
    setBusy(false);
    if (!response?.ok && response?.status !== 409) { setFailed(true); return; }
    trackProductEvent("task_feed_project_sent");
    attempt();
    next();
  }

  async function keep() {
    if (!promise) return;
    setBusy(true);
    try {
      await completeTaskDay(promise.taskId, today);
      saveState(keepPromise(readState(storageGet(FEED_STORAGE.state)), promise.taskId));
      await refreshDone();
      setGated(false);
      trackProductEvent("task_feed_gate_kept");
      report({ kind: "wish", ref: promise.wish ?? promise.title }, "kept");
      attempt();
    } catch { setFailed(true); }
    setBusy(false);
  }

  function shelve(card: FeedCard) {
    trackProductEvent("task_feed_gate_shelved");
    report(card, "shelved");
    saveState(addLater(readState(storageGet(FEED_STORAGE.state)), card.id));
    flash(ui("shelf", { n: feedState.later.length + 1 }));
    next();
  }

  function takeThink(card: FeedCard) {
    trackProductEvent("task_feed_think_taken");
    saveState({ ...readState(storageGet(FEED_STORAGE.state)), think: { day: today, question: card.title, answered: false } });
    next();
  }

  function answerRecall() {
    trackProductEvent("task_feed_recall_answered", { length: note.trim().length });
    report({ kind: "recall", ref: "" }, "recall");
    const state = readState(storageGet(FEED_STORAGE.state));
    saveState({ ...state, think: state.think ? { ...state.think, answered: true } : null });
    attempt();
    next();
  }

  function closeFinish(leads?: Finish["leads"]) {
    if (!finish) return;
    trackProductEvent("task_feed_chain_rated", { chain: finish.chain.startsWith("wish:") ? "wish" : finish.chain, rating: rating ?? 0, commented: note.trim().length > 0, seconds: Math.round((Date.now() - chainStarted.current) / 1000) });
    report({ kind: finish.chain.startsWith("wish:") ? "wish" : finish.chain === "breath" ? "practice" : "chain", ref: finish.chain.startsWith("wish:") ? finish.title : finish.chain }, "rated", { rating, comment: note.trim() });
    setFinish(null);
    setNote("");
    if (leads === "market") { setOpen(false); onOpenScreen?.("wallet.market"); return; }
    if (leads === "create") { setOpen(false); onOpenScreen?.("people.create"); return; }
    if (leads === "nova") { setOpen(false); onOpenNova(); return; }
    next();
  }

  // Gestures: up = next, right = «Хочу», left = «Не моё». Buttons, fields and links keep their own taps.
  function onPointerDown(event: ReactPointerEvent) {
    if (gated || finish || (event.target as HTMLElement).closest("button, textarea, a, input")) return;
    drag.current = { x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* capture is optional */ }
  }
  function onPointerMove(event: ReactPointerEvent) {
    if (!drag.current) return;
    drag.current.dx = event.clientX - drag.current.x;
    drag.current.dy = Math.min(0, event.clientY - drag.current.y);
    setOffset(Math.abs(drag.current.dx) > Math.abs(drag.current.dy) ? { x: drag.current.dx, y: 0 } : { x: 0, y: drag.current.dy });
  }
  function onPointerUp() {
    const moved = drag.current;
    drag.current = null;
    setOffset({ x: 0, y: 0 });
    if (!moved || !current) return;
    if (moved.dy < -80 && Math.abs(moved.dy) > Math.abs(moved.dx)) { trackProductEvent("task_feed_next", { kind: current.kind }); next(); return; }
    if (moved.dx > 90 && (current.chain || current.kind === "pair")) want(current);
    else if (moved.dx < -90) setReasonsFor(current);
  }

  const modeIcon = (card: FeedCard) => (card.mode === "watch" ? <Eye size={14} aria-hidden="true" /> : card.mode === "try" ? <Hand size={14} aria-hidden="true" /> : <Lightbulb size={14} aria-hidden="true" />);

  function body(card: FeedCard) {
    const start = card.start;
    return (
      <>
        <span className="task-feed-kind">{modeIcon(card)} {card.mode === "recall" ? ui("recall") : card.kind === "project" ? ui("project") : ui(card.mode === "watch" ? "watch" : card.mode === "try" ? "try" : "think")}{card.author ? ` · ${card.author}` : ""}</span>
        {card.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- covers come from feed media and wish images on any host
          <img className="task-feed-image" alt="" src={card.image} />
        ) : null}
        <h2>{card.title}</h2>
        {card.hook ? <p className="task-feed-hook"><Sparkles size={14} aria-hidden="true" /> {card.hook}</p> : null}
        {expanded && extra[card.id]?.fullText ? (
          <div className={`task-feed-full${gated ? " is-gated" : ""}`}>{extra[card.id]?.fullText}</div>
        ) : card.body ? <p>{card.body}</p> : null}
        {card.reward ? <span className="path-chip">{card.reward}</span> : null}

        {start?.type === "note" ? (
          <textarea autoFocus={card.kind === "step"} maxLength={1000} rows={3} placeholder={start.placeholder} value={note} onChange={(event) => { setNote(event.target.value); storageSet(`oa.taskFeed.note:${card.id}`, event.target.value); }} />
        ) : null}
        {start?.type === "timer" && timerLeft !== null ? (
          <div className={`task-feed-breath${timerLeft <= 0 ? " is-done" : ""}`} aria-live="polite"><i /><span>{timerLeft > 0 ? ui("timerLeft", { s: timerLeft }) : <Check size={22} aria-hidden="true" />}</span></div>
        ) : null}
        {start?.type === "choice" ? (
          <div className="task-feed-choices">
            {start.options.map((option, choice) => <button key={option} type="button" className="secondary-button" disabled={busy} onClick={() => void stepDone(card, choice)}>{option}</button>)}
          </div>
        ) : null}
        {failed ? <small className="finance-error" role="alert">{ui("error")}</small> : null}

        <div className="task-feed-actions">
          {card.kind === "step" && start?.type === "note" ? <button className="challenge-primary-action" type="button" disabled={!note.trim()} onClick={() => void stepDone(card)}>{ui("next")}<ArrowRight size={17} aria-hidden="true" /></button> : null}
          {card.kind === "step" && start?.type === "timer" ? <button className="challenge-primary-action" type="button" disabled={(timerLeft ?? 0) > 0} onClick={() => void stepDone(card)}><Check size={17} aria-hidden="true" />{ui("done")}</button> : null}
          {card.kind === "project" ? <button className="challenge-primary-action" type="button" disabled={busy || !note.trim()} onClick={() => void sendProject(card)}>{ui("send")}</button> : null}
          {card.mode === "recall" ? <button className="challenge-primary-action" type="button" disabled={!note.trim()} onClick={answerRecall}><Check size={17} aria-hidden="true" />{ui("done")}</button> : null}
          {card.mode === "think" ? <button className="challenge-primary-action" type="button" onClick={() => takeThink(card)}><Lightbulb size={17} aria-hidden="true" />{ui("take")}</button> : null}
          {card.chain || card.kind === "pair" ? <button className="challenge-primary-action" type="button" onClick={() => want(card)}>{card.kind === "pair" ? ui("ask") : ui("want")}<ArrowRight size={17} aria-hidden="true" /></button> : null}
          {card.gateable && !expanded ? <button className="challenge-primary-action" type="button" onClick={() => { setExpanded(true); trackProductEvent("task_feed_read"); }}>{ui("read")}</button> : null}
          {card.kind !== "step" && card.mode !== "think" && card.mode !== "recall" ? <button className="text-button" type="button" onClick={() => setReasonsFor(card)}><ThumbsDown size={15} aria-hidden="true" /> {ui("notMine")}</button> : null}
          {card.mode === "watch" || (card.mode === "try" && card.kind !== "step") ? <button className="text-button" type="button" onClick={() => moreLike(card)}><Layers size={15} aria-hidden="true" /> {ui("more")}</button> : null}
          {card.kind === "step" || card.mode === "recall" ? <button className="text-button" type="button" onClick={next}>{ui("skip")}</button> : null}
        </div>

        {gated && promise ? (
          <div className="task-feed-gate" role="dialog" aria-label={ui("gateTitle")}>
            <Lock size={22} aria-hidden="true" />
            <strong>{ui("gateTitle")}</strong>
            <p>{ui("gateLead", { title: promise.title })}</p>
            <button className="challenge-primary-action" type="button" disabled={busy} onClick={() => void keep()}><Check size={17} aria-hidden="true" />{ui("gateDone")}</button>
            <button className="text-button" type="button" onClick={() => shelve(card)}>{ui("gateLater")}</button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <button className="focus-pill task-feed-pill" type="button" onClick={() => show("pill")}>
        <Layers size={16} aria-hidden="true" /><span>{ui("open")}</span>
      </button>

      {open ? (
        <div className="focus-overlay task-feed" role="dialog" aria-modal="true" aria-label={ui("title")}>
          <header className="focus-top">
            <div className="focus-progress" aria-hidden="true">
              {cards.length ? Array.from({ length: Math.min(cards.length, 24) }, (_, i) => <i key={i} className={i < index ? "is-done" : i === index ? "is-now" : undefined} />) : <i />}
            </div>
            <div className="focus-top-row">
              <strong>{ui("title")}</strong>
              <button className="focus-close" type="button" aria-label={ui("close")} onClick={() => setOpen(false)}><X size={20} /></button>
            </div>
          </header>

          <main className="focus-stage">
            {burst ? <span className="focus-burst" key={burst}><Confetti /></span> : null}
            {toast ? <span className="task-feed-toast" role="status">{toast}</span> : null}
            {loading ? (
              <article className="focus-card task-feed-card is-finished"><p>{ui("loading")}</p></article>
            ) : finish ? (
              <article className="focus-card task-feed-card is-finished">
                <span className="focus-finished-icon" aria-hidden="true"><Check size={34} /></span>
                <h2>{ui("chainDone")}</h2>
                <p>{finish.title}</p>
                <strong>{ui("rate")}</strong>
                <div className="task-feed-rating">
                  {RATINGS.map((emoji, value) => <button key={emoji} type="button" aria-pressed={rating === value} className={rating === value ? "is-on" : undefined} onClick={() => setRating(value)}>{emoji}</button>)}
                </div>
                <textarea maxLength={600} rows={2} placeholder={ui("comment")} value={note} onChange={(event) => setNote(event.target.value)} />
                <div className="task-feed-actions">
                  {finish.leads ? <button className="challenge-primary-action" type="button" onClick={() => closeFinish(finish.leads)}>{ui(finish.leads === "market" ? "toMarket" : finish.leads === "create" ? "toCreate" : "toNova")}<ArrowRight size={17} aria-hidden="true" /></button> : null}
                  <button className={finish.leads ? "text-button" : "challenge-primary-action"} type="button" onClick={() => closeFinish()}>{ui("next")}</button>
                </div>
              </article>
            ) : current ? (
              <article
                key={current.id}
                className={`focus-card task-feed-card is-${current.mode}`}
                style={offset.x || offset.y ? { transform: `translate(${offset.x}px, ${offset.y}px) rotate(${offset.x / 30}deg)` } : undefined}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                {body(current)}
                {reasonsFor?.id === current.id ? (
                  <div className="task-feed-reasons">
                    <strong>{ui("reasons")}</strong>
                    {REASONS.map((reason) => <button key={reason} type="button" className="secondary-button" onClick={() => notMine(current, reason)}>{ui(`reason.${reason}` as FeedUiKey)}</button>)}
                    <button type="button" className="text-button" onClick={() => notMine(current)}>{ui("skip")}</button>
                  </div>
                ) : null}
              </article>
            ) : (
              <article className="focus-card task-feed-card is-finished">
                <span className="focus-finished-icon" aria-hidden="true"><Lightbulb size={34} /></span>
                <h2>{cards.length ? ui("end") : ui("empty")}</h2>
                {cards.length ? <p>{ui("endLead")}</p> : null}
                <label className="task-feed-slider">
                  <span>{ui("slider")} · {ui("every", { n: prefs.watchPerTry })}</span>
                  <input type="range" min={1} max={6} value={prefs.watchPerTry} onChange={(event) => savePrefs({ ...prefs, watchPerTry: Number(event.target.value) })} />
                </label>
                <div className="task-feed-actions">
                  <button className="challenge-primary-action" type="button" onClick={() => setOpen(false)}>{ui("close")}</button>
                  <button className="text-button" type="button" onClick={() => { trackProductEvent("task_feed_again"); void load(); }}>{ui("again")}</button>
                </div>
              </article>
            )}
          </main>
        </div>
      ) : null}
    </>
  );
}
