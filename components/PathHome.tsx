"use client";

import NovaSeason from "./NovaSeason";
import { islandPoints, type IslandWish } from "@/lib/islandPoints";
import { getTasks } from "@/lib/tasksStore";
import { bloomOf } from "@/lib/wishBloom";
import PathHomeSky from "@/components/PathHomeSky";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Backpack, BookOpen, Flame, Heart, KeyRound, Lock, Mountain, NotebookPen, Sparkles, Star as StarIcon, Trophy, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ChestIcon, DailyChestCard, useChestState } from "@/components/DailyChests";
import FocusToday from "@/components/FocusToday";
import FirstMoneyRoute from "@/components/FirstMoneyRoute";
import WishOutcomeCheck from "@/components/WishOutcomeCheck";
import { storyEntry } from "@/lib/messages/freedom";
import NovaFindCard from "@/components/NovaFindCard";
import ExplainToFriendCard from "@/components/ExplainToFriendCard";
import CoordinatorAskCard from "@/components/CoordinatorAskCard";
import { firstStepToFinish } from "@/lib/firstStepQuick";
import TaskFeed from "@/components/TaskFeed";
import InterestNudge from "@/components/InterestNudge";
import { OPEN_TASK_FEED_EVENT } from "@/lib/taskFeed";
import { LifeCharacter } from "@/components/LifeChoices";
import { CORE_LEVEL_THRESHOLDS } from "@/lib/wishPrice";
import PathStarMap from "@/components/PathStarMap";
import Sheet from "@/components/ui/Sheet";
import { useUserContext } from "@/components/UserProvider";
import { selectJourneyChallenge, type JourneyChallenge } from "@/lib/journeyAction";
import { LIFE_STORAGE, LIFE_SPHERES, lifeStats, type LifeAnswers, type LifeLook } from "@/lib/lifeChoices";
import { formatRoundedMoney } from "@/lib/moneyFormat";
import { FIND_OPENED_KEY, findState, pickFind } from "@/lib/dailyFind";
import { mentorGroup } from "@/lib/novaPath";
import NovaPath from "./NovaPath";
import { buildTrail, nextTrailStep, nextWalletStep, pathUi, type TrailNode } from "@/lib/pathTrail";
import { buildStarMap, type MapItem, type Star, type StarMap } from "@/lib/starMap";
import { trackProductEvent } from "@/lib/productAnalytics";
import { trailUi, worldCore } from "@/lib/trailScene";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { calculateWishJourney, PRIMARY_WISH_CHANGED_EVENT, readPrimaryWish, type PrimaryWishSummary } from "@/lib/wishJourney";

// «Тропа роста» in 3D (docs/IMMERSIVE_SCENES_PLAN.md): a separate variant opened from the map (and from the tasks page);
// three.js loads only then.
const IslandSceneHost = dynamic(() => import("@/components/IslandSceneHost"), { ssr: false, loading: () => <span role="status">{pathUi("islandsLoading", typeof document === "undefined" ? "en" : document.documentElement.lang)}</span> });
const TrailSceneHost = dynamic(() => import("@/components/TrailSceneHost"), { ssr: false });

type PathChallenge = JourneyChallenge & {
  verification_logic?: string | null;
  path_order?: number | null; core_reward_amount?: number | null; wallet_reward_amount?: number | null; image_url?: string | null;
  user_challenge_active?: boolean | null; user_challenge_updated_at?: string | null; quest_placement?: string | null; access_reasons?: string[] | null; quests_missing?: number | null;
};
type CallsPayload = {
  available?: boolean;
  mine?: Array<{ id: string; status: string; reward: number; call: { kind: "call" | "mission"; title: string; baseReward: number } | null }>;
  missions?: Array<{ id: string; baseReward: number }>;
};
type MapPayload = { islandWishes?: IslandWish[]; wishes?: Array<MapItem & { done: boolean }>; caught?: MapItem[]; own?: MapItem[]; notes?: MapItem[] };
type StoredLife = { look?: LifeLook; answers?: LifeAnswers; main?: { sphere?: string } | null };

/** The card's picture when a star has none: the kind's icon on its colour. */
const KIND_ICON: Record<Star["kind"], { icon: LucideIcon; color: string }> = {
  level: { icon: StarIcon, color: "#e0a800" },
  goal: { icon: StarIcon, color: "#e0a800" }, task: { icon: Trophy, color: "#2f8be0" }, call: { icon: Flame, color: "#f0673a" }, mission: { icon: Flame, color: "#f0673a" },
  sealed: { icon: Lock, color: "#8f5be0" }, chest: { icon: KeyRound, color: "#e0a800" }, wish: { icon: Heart, color: "#e0508f" }, caught: { icon: Sparkles, color: "#1fb58f" },
  own: { icon: BookOpen, color: "#5aa83a" }, note: { icon: NotebookPen, color: "#d49a1a" }, find: { icon: Sparkles, color: "#d9a400" }, fog: { icon: Lock, color: "#6b7396" }
};

/** Quest stars show the quest's picture when it has one. */
function withQuestImages(map: StarMap, rows: PathChallenge[] | null): StarMap {
  const images = new Map((rows ?? []).filter((row) => row.image_url).map((row) => [row.id, row.image_url as string]));
  if (!images.size) return map;
  return { ...map, stars: map.stars.map((star) => (star.cluster === "path" && images.has(star.ref) ? { ...star, image: images.get(star.ref) } : star)) };
}

function readLife(): StoredLife | null {
  try {
    const raw = window.localStorage.getItem(LIFE_STORAGE.result);
    return raw ? (JSON.parse(raw) as StoredLife) : null;
  } catch {
    return null;
  }
}

/**
 * «Путь»: Home as one trail to the main wish (docs/PATH_EXPERIENCE.md). The wish on top, the trail of quests, calls,
 * sealed missions and the chest in the middle, one next step under it. A tap on a point shows its properties.
 */
export default function PathHome({ active, refreshNonce, onOpenChallenge, onOpenNextChallenge, onOpenCalls, onOpenWishes, onOpenWish, onOpenNotes, onOpenFeed, onOpenCore, onOpenNova, onOpenTask, onOpenScreen }: {
  active: boolean;
  refreshNonce: number;
  onOpenChallenge: (id: string) => void;
  onOpenNextChallenge: () => void;
  onOpenCalls: () => void;
  onOpenWishes: () => void;
  onOpenWish: (id: string) => void;
  onOpenNotes: () => void;
  onOpenFeed: (tab: "feed" | "blog") => void;
  onOpenCore: () => void;
  onOpenNova: () => void;
  onOpenScreen?: (screen: string) => void;
  onOpenTask: (id: string) => void;
}) {
  const { core, locale, money, user, wallet, t } = useUserContext();
  const ui = (key: Parameters<typeof pathUi>[0], values?: Record<string, string | number>) => pathUi(key, locale, values);
  const [rows, setRows] = useState<PathChallenge[] | null>(null);
  const [calls, setCalls] = useState<CallsPayload | null>(null);
  const [wish, setWish] = useState<PrimaryWishSummary | null>(null);
  const [life, setLife] = useState<StoredLife | null>(null);
  const [mapData, setMapData] = useState<MapPayload | null>(null);
  const [selected, setSelected] = useState<Star | null>(null);
  const [chestOpen, setChestOpen] = useState(false);
  const [islandOwner, setIslandOwner] = useState<string | null>(null);
  // How far the person's own steps toward each wish are done (tasks of this device that keep the wish id): the wish blooms on the islands.
  const [bloom, setBloom] = useState<Record<string, number>>({});
  useEffect(() => {
    const wishes = mapData?.islandWishes ?? [];
    if (!wishes.length) return;
    let alive = true;
    void getTasks().then((tasks) => {
      if (alive) setBloom(Object.fromEntries(wishes.map((item) => [item.id, bloomOf(tasks, item.id)])));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [mapData, islandOwner]);
  const points = useMemo(() => islandPoints(mapData?.islandWishes ?? [], rows ?? [], bloom, locale), [rows, mapData, bloom, locale]);
  const [trailOpen, setTrailOpen] = useState(false);
  const taskTakenOnTrail = useRef(false);
  const router = useRouter();
  const { state: chest } = useChestState(refreshNonce);
  // «Звезда дня»: today's find, opened after any task done today.
  const today = new Date().toLocaleDateString("en-CA");
  const [findOpenedDay, setFindOpenedDay] = useState<string | null>(null);
  useEffect(() => { try { setFindOpenedDay(window.localStorage.getItem(FIND_OPENED_KEY)); } catch { /* storage off */ } }, []);
  const find = user ? pickFind(today, user.id, locale) : null;
  // completedTasks counts all time (chests need it so); a task done today shows as action-Core earned today.
  const findNow = findState((chest?.earnedToday ?? 0) > 0 ? 1 : 0, findOpenedDay, today);
  function openFind() {
    setFindOpenedDay(today);
    try { window.localStorage.setItem(FIND_OPENED_KEY, today); } catch { /* storage off */ }
    trackProductEvent("path_find_opened", { key: find?.key ?? "" });
  }
  const userId = user?.id ?? null;
  const currentUserRef = useRef(userId);
  currentUserRef.current = userId;

  // The last map stays on the device: the next visit draws it at once and the fresh data replaces it quietly.
  const cacheKey = userId ? `oa.starMap.cache:${userId}` : null;
  const [cachedLevel, setCachedLevel] = useState<number | null>(null);
  const liveCore = worldCore(userId, core);
  const mapLevel = liveCore?.level ?? cachedLevel ?? 0;
  useEffect(() => {
    if (!cacheKey) return;
    try {
      const raw = window.localStorage.getItem(cacheKey);
      if (!raw) return;
      const cached = JSON.parse(raw) as { rows?: PathChallenge[]; calls?: CallsPayload; mapData?: MapPayload; level?: number };
      setRows((current) => current ?? cached.rows ?? null);
      setCalls((current) => current ?? cached.calls ?? null);
      setMapData((current) => current ?? cached.mapData ?? null);
      if (typeof cached.level === "number") setCachedLevel(cached.level);
    } catch { /* a broken cache is ignored */ }
  }, [cacheKey]);

  // Each answer is used as soon as it comes, unless a newer request's answer is already on screen: a re-run of this
  // effect (locale or view settling on start) must not throw away a slow first answer. The same data is not asked
  // again within a few seconds, because parallel copies of these requests slow each other down.
  const fetchSeq = useRef({ next: 0, rows: -1, calls: -1, map: -1 });
  const lastFetch = useRef<{ key: string; at: number }>({ key: "", at: 0 });
  useEffect(() => {
    if (!active || !userId) {
      // A quick trip to a task or wish can change both lists inside the startup debounce.
      lastFetch.current = { key: "", at: 0 };
      return;
    }
    const key = `${userId}:${refreshNonce}:${locale}`;
    const since = Date.now() - lastFetch.current.at;
    // A start-up refresh (profile arriving, focus) bumps the nonce within a moment of the first load: no second round.
    const sameUser = lastFetch.current.key.startsWith(`${userId}:`) && lastFetch.current.key.endsWith(`:${locale}`);
    if ((lastFetch.current.key === key && since < 15_000) || (sameUser && since < 4_000)) return;
    lastFetch.current = { key, at: Date.now() };
    const seq = (fetchSeq.current.next += 1);
    const owner = userId;
    const take = (part: "rows" | "calls" | "map", apply: () => void) => {
      if (owner !== currentUserRef.current || seq < fetchSeq.current[part]) return;
      fetchSeq.current[part] = seq;
      apply();
    };
    void fetchWithSupabaseAuth(`/api/challenges?auth=required&ts=${Date.now()}`, { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { challenges?: PathChallenge[]; viewerLevel?: number; viewerUserId?: string } | null) => take("rows", () => {
        if (payload && payload.viewerUserId !== owner) return;
        // The quests answer already knows the Core level, so the trail does not wait for the profile to load.
        if (typeof payload?.viewerLevel === "number") setCachedLevel(payload.viewerLevel);
        if (payload?.challenges) setRows(payload.challenges);
        else setRows(current => current ?? []);
      }))
      .catch(() => take("rows", () => setRows((current) => current ?? [])));
    const sphere = readLife()?.main?.sphere;
    void fetchWithSupabaseAuth(`/api/word-calls?locale=${locale}${sphere ? `&sphere=${sphere}` : ""}`, { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: CallsPayload | null) => take("calls", () => setCalls(payload ?? {})))
      .catch(() => take("calls", () => setCalls((current) => current ?? {})));
    void fetchWithSupabaseAuth("/api/path/map", { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: MapPayload | null) => take("map", () => setMapData(current => payload ?? current ?? {})))
      .catch(() => take("map", () => setMapData((current) => current ?? {})));
  }, [active, userId, locale, refreshNonce]);

  useEffect(() => {
    if (!cacheKey || !rows || !calls || !mapData || liveCore?.level === undefined) return;
    // Long texts are not needed to draw the trail; they would only fill the storage.
    const lean = rows.map((row) => {
      const copy: Record<string, unknown> = { ...row };
      for (const key of ["description", "instructions", "requirements"]) delete copy[key];
      return copy;
    });
    try { window.localStorage.setItem(cacheKey, JSON.stringify({ rows: lean, calls, mapData, level: mapLevel })); } catch { /* storage full or off */ }
  }, [cacheKey, rows, calls, mapData, liveCore?.level, mapLevel]);

  // Leaving Home (a tab, Back) closes its sheets, so they do not wait on a hidden screen.
  useEffect(() => {
    if (active) return;
    setIslandOwner(null);
    setSelected(null);
    setChestOpen(false);
  }, [active]);

  useEffect(() => {
    const sync = () => { setWish(readPrimaryWish(userId ?? undefined)); setLife(readLife()); };
    sync();
    window.addEventListener(PRIMARY_WISH_CHANGED_EVENT, sync);
    return () => window.removeEventListener(PRIMARY_WISH_CHANGED_EVENT, sync);
  }, [userId]);

  const nodes = useMemo(() => {
    if (!rows) return [];
    const current = selectJourneyChallenge(rows, mapLevel);
    const title = (row: PathChallenge) => row.title?.[locale] ?? row.title?.en ?? "";
    return buildTrail({
      quests: rows.map((row) => ({ id: row.id, title: title(row), status: row.user_challenge_status ?? null, pathOrder: row.path_order ?? null, reward: row.core_reward_amount ?? null, wallet: Number(row.wallet_reward_amount ?? 0) || null, eligible: true })),
      currentQuestId: current?.id ?? null,
      calls: calls?.available ? (calls.mine ?? []).filter((entry) => entry.call).map((entry) => ({ id: entry.id, title: entry.call!.title, kind: entry.call!.kind, status: entry.status, reward: entry.call!.baseReward })) : [],
      sealed: calls?.available ? (calls.missions ?? []).map((mission) => ({ id: mission.id, reward: mission.baseReward })) : [],
      chestOpenable: Boolean(chest?.openable),
      chestTitle: ui("kind.chest")
    });
    // ui depends only on locale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, calls, chest?.openable, mapLevel, locale]);

  // Accept is reflected by the stone immediately. Refresh the map on close so the scene
  // keeps the hero and the "Open task" button in place. Navigating away also refreshes on return.
  const reloadRows = useCallback(async () => {
    const owner = userId;
    const seq = (fetchSeq.current.next += 1);
    const response = await fetchWithSupabaseAuth(`/api/challenges?auth=required&ts=${Date.now()}`, { cache: "no-store" }, { authRequired: true });
    if (!response.ok) return;
    const payload = (await response.json()) as { challenges?: PathChallenge[]; viewerLevel?: number; viewerUserId?: string };
    if (owner !== currentUserRef.current || payload.viewerUserId !== owner || seq < fetchSeq.current.rows) return;
    fetchSeq.current.rows = seq;
    if (typeof payload.viewerLevel === "number") setCachedLevel(payload.viewerLevel);
    setRows(payload.challenges ?? []);
  }, [userId]);

  const walletAhead = useMemo(() => {
    if (!rows) return null;
    const current = selectJourneyChallenge(rows, mapLevel);
    return nextWalletStep(rows.map((row) => ({ id: row.id, title: "", status: row.user_challenge_status ?? null, pathOrder: row.path_order ?? null, reward: null, wallet: Number(row.wallet_reward_amount ?? 0) || null, eligible: true })), current?.id ?? null);
  }, [rows, mapLevel]);

  const map = useMemo(() => withQuestImages(buildStarMap({
    goal: { id: wish?.id ?? null, title: wish?.title ?? ui("chooseWish"), image: wish?.image_url ?? null },
    trail: nodes,
    levels: {
      current: Math.min(CORE_LEVEL_THRESHOLDS.length, Math.max(0, mapLevel)),
      titles: [0, ...CORE_LEVEL_THRESHOLDS].map((threshold, level) =>
        `${t("journey.level", { level })} · ${threshold.toLocaleString(locale)} Core`)
    },
    wishes: mapData?.wishes ?? [],
    caught: mapData?.caught ?? [],
    own: mapData?.own ?? [],
    notes: mapData?.notes ?? [],
    find: find ? { state: findNow, title: findNow === "opened" ? find.title : ui("kind.find") } : null
  }), rows)
    // ui depends only on locale
    // eslint-disable-next-line react-hooks/exhaustive-deps
  , [mapLevel, t, nodes, mapData, rows, wish?.id, wish?.title, wish?.image_url, locale, find?.key, findNow]);
  const mapLabels = useMemo(() => {
    const labels: Record<string, string> = { aria: ui("mapAria") };
    for (const id of ["path", "calls", "wishes", "caught", "own", "notes"] as const) {
      labels[`cluster.${id}`] = ui(`cluster.${id}`);
      labels[`fog.${id}`] = ui(`fog.${id}`);
    }
    return labels;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);
  const next = nextTrailStep(nodes);
  const journey = calculateWishJourney({ coreBalance: core?.balance ?? 0, reinvestPercent: core?.reinvest_percent ?? 100, targetAmount: wish?.target_amount ?? null, walletBalance: wallet?.balance ?? 0 });
  const progress = journey.targetAmount ? Math.min(100, (journey.savedAmount / journey.targetAmount) * 100) : 0;
  const sphere = life?.main?.sphere ? LIFE_SPHERES.find((item) => item.key === life.main?.sphere) : null;

  if (!user) return <PathHomeSky />;

  function act(node: TrailNode) {
    trackProductEvent("path_step_opened", { kind: node.kind, state: node.state });
    // The open sheet's history entry is taken over by the next screen (writeNavigationStateToHistory), so one Back
    // from there returns here.
    setSelected(null);
    if (node.kind === "chest") setChestOpen(true);
    else if (node.kind === "task") onOpenChallenge(node.ref);
    else onOpenCalls();
  }

  /** The one action of a star on the map. */
  function actStar(star: Star) {
    trackProductEvent("path_star_opened", { kind: star.kind, state: star.state });
    if (star.kind === "find") {
      // Ready: open it right here in the card. Locked: the way to unlock it is a task.
      if (findNow === "ready") return openFind();
      setSelected(null);
      return onOpenNextChallenge();
    }
    setSelected(null);
    if (star.kind === "task" || (star.kind === "fog" && star.cluster === "path")) return onOpenChallenge(star.ref);
    if (star.kind === "chest") return setChestOpen(true);
    if (star.kind === "call" || star.kind === "mission" || star.kind === "sealed") return onOpenCalls();
    if (star.kind === "goal") return onOpenWishes();
    if (star.kind === "wish") return onOpenWish(star.ref);
    if (star.kind === "caught" || star.kind === "own") return router.push(`/d/${star.ref}`);
    if (star.kind === "note") return onOpenNotes();
    // A fog star opens the place where that kind of star is made.
    if (star.ref === "calls") return onOpenCalls();
    if (star.ref === "wishes") return onOpenWishes();
    if (star.ref === "caught") return onOpenFeed("feed");
    if (star.ref === "own") return onOpenFeed("blog");
    if (star.ref === "notes") return onOpenNotes();
  }

  const starKind = (star: Star) => (star.kind === "fog" ? (star.cluster === "path" ? "kind.task" : `cluster.${star.ref}`) : `kind.${star.kind}`) as Parameters<typeof pathUi>[0];
  const starTitle = (star: Star) => star.kind === "find" ? (findNow === "opened" && find ? find.title : ui("findTitle")) : star.kind === "sealed" ? ui("sealedTitle") : star.kind === "chest" ? ui("chestTitle") : star.kind === "fog" && star.cluster !== "path" ? ui(`fog.${star.ref}` as Parameters<typeof pathUi>[0]) : star.title;
  const starAction = (star: Star) => star.kind === "find" ? (findNow === "ready" ? "findOpen" : "findGoTask") : (
    star.kind === "task" || (star.kind === "fog" && star.cluster === "path") ? "go"
      : star.kind === "chest" ? "goChest"
        : star.kind === "sealed" ? "goSealed"
          : star.kind === "call" || star.kind === "mission" ? "goCall"
            : star.kind === "goal" || star.kind === "wish" ? "goWish"
              : star.kind === "caught" || star.kind === "own" ? "goPost"
                : star.kind === "note" ? "goNote" : "goExplore"
  ) as Parameters<typeof pathUi>[0];

  const guided = mentorGroup(user.id, user.created_at);
  const firstWeek = Date.now() - Date.parse(user.created_at) < 7 * 86400000;
  const standardStep = (
    <div className="path-next">
        <span className="path-eyebrow">{ui("next")}{next ? ` · ${ui(`kind.${next.kind}`)}` : ""}</span>
        <strong>{next ? (next.kind === "sealed" ? ui("sealedTitle") : next.kind === "chest" ? ui("chestTitle") : next.title) : ui("nothing")}</strong>
        {next?.reward ? <span className="path-chip">{ui("reward", { amount: money.format(next.reward) })}</span> : null}
        {next?.wallet ? <span className="path-chip path-chip-wallet">{ui("walletReward", { amount: money.format(next.wallet) })}</span> : null}
        {walletAhead && walletAhead.steps > 1 ? <span className="path-chip path-chip-wallet">{ui("walletAhead", { amount: money.format(walletAhead.amount), n: walletAhead.steps })}</span> : null}
        <button className="challenge-primary-action" type="button" onClick={() => (next ? act(next) : onOpenNextChallenge())}>
          {next ? ui(next.kind === "chest" ? "goChest" : next.kind === "sealed" ? "goSealed" : next.kind === "task" ? "go" : "goCall") : ui("pickNext")}<ArrowRight size={17} />
        </button>
      </div>
  );
  const targetWish = (id?: string) => {
    const item = mapData?.wishes?.find(w => id ? w.id === id : !w.done);
    return item ? { kind: "wish" as const, id: item.id, title: item.title, open: () => onOpenWish(item.id) } : null;
  };
  const displayName = (row: PathChallenge) => row.title?.[locale] || row.title?.ru || row.title?.en || ui("kind.task");
  const targetTask = (item?: PathChallenge) => item
    ? { kind: "task" as const, id: item.id, title: displayName(item), open: () => onOpenChallenge(item.id) }
    : null;
  const available = (rows ?? []).filter(r => r.user_challenge_status !== "completed" && r.user_challenge_status !== "declined" && r.can_accept !== false
    && ["active","accepted","path_next","available","more"].includes(r.quest_placement ?? ""));
  const current = available.find(r => r.user_challenge_active) ?? selectJourneyChallenge(available, mapLevel);
  const payable = available.find(r => Number(r.wallet_reward_amount) > 0);
  const goal = payable ?? (rows ?? []).filter(r => r.path_order != null && Number(r.wallet_reward_amount) > 0
    && !["completed","declined"].includes(r.user_challenge_status ?? "")).sort((a,b) => Number(a.path_order)-Number(b.path_order))[0];
  const walletHint = goal ? t(payable ? "mentor.payNow" : "mentor.payLater", {
    task: displayName(goal), amount: money.format(Number(goal.wallet_reward_amount))
  }) : undefined;
  // Whether «Первый шаг» is still open: gates ExplainToFriendCard (the GL-001 one-tap card was reverted 30.12).
  const firstStep = firstStepToFinish(rows);

  return (
    <section className="path-home" aria-label={ui("myWish")}>
      <CoordinatorAskCard active={active} />
      <ExplainToFriendCard ready={rows !== null && rows !== undefined && !firstStep} />
      <InterestNudge active={active} />
      <NovaFindCard active={active} />
      <FirstMoneyRoute active={active} refreshNonce={refreshNonce} onOpenScreen={onOpenScreen} onOpenWishes={onOpenWishes} />
      <div className="path-pills">
        <FocusToday
          active={active}
          next={next}
          chestOpenable={Boolean(chest?.openable)}
          onOpenStep={act}
          onOpenChest={() => setChestOpen(true)}
          onOpenTask={onOpenTask}
          onOpenFeed={() => window.dispatchEvent(new Event(OPEN_TASK_FEED_EVENT))}
          onPickStep={onOpenNextChallenge}
          onOpenScreen={onOpenScreen}
        />
        <TaskFeed active={active} onOpenScreen={onOpenScreen} onOpenNova={onOpenNova} />
      </div>
      {guided && (
        <NovaPath active={active} firstWeek={firstWeek} owner={user.id}
          wish={targetWish(wish?.id) ?? targetWish()} task={targetTask(payable ?? current ?? undefined)}
          resolve={(id, kind) => kind === "task" ? targetTask(rows?.find(r => r.id === id)) : targetWish(id)}
          onWishes={onOpenWishes} onTasks={onOpenNextChallenge} onNova={onOpenNova} walletHint={walletHint}>
          {standardStep}
        </NovaPath>
      )}
      <button className="path-destination" type="button" onClick={onOpenWishes}>
        {/* eslint-disable-next-line @next/next/no-img-element -- wish covers come from any host the person chose */}
        {wish?.image_url ? <img className="path-destination-cover" alt="" src={wish.image_url} /> : null}
        <span className="path-eyebrow">{ui("myWish")}{wish && sphere ? ` · ${sphere.title[locale === "ru" ? "ru" : "en"]}` : ""}</span>
        <strong>{wish?.title ?? ui("chooseWish")}</strong>
        {journey.targetAmount ? (
          <>
            <span className="path-bar"><b style={{ width: `${progress}%` }} /></span>
            <small>{ui("toGoal", { saved: formatRoundedMoney(journey.savedAmount, locale), target: formatRoundedMoney(journey.targetAmount, locale) })}</small>
          </>
        ) : null}
      </button>

      {!(guided && firstWeek) && <WishOutcomeCheck active={active} />}
      {!wish && <a className="oa-why-link" href="/fork#freedom">{storyEntry[locale === "ru" ? "ru" : "en"]}</a>}

      {userId && rows?.length ? (
        <NovaSeason key={userId} owner={userId} rows={rows} locale={locale} onOpen={onOpenChallenge} onNova={onOpenNova} />
      ) : null}
      <div className="path-map-wrap">
        <button className="path-nova" type="button" aria-label={ui("nova")} onClick={onOpenNova}>
          <Image src="/nova-fox-robot.webp" alt="" width={40} height={40} />
        </button>
        {/* The sky at once; the map as soon as the trail is known (quests + Core level, or the last map from the device).
            Calls, wishes, posts and notes light up when they arrive, without moving the view. */}
        {rows === null || (!core && cachedLevel === null) ? <div className="star-map star-map-sky" aria-busy="true" /> : <PathStarMap
          map={map}
          labels={mapLabels}
          ui={{ zoomIn: ui("zoomIn"), zoomOut: ui("zoomOut"), reset: ui("resetView"), expand: ui("expandMap"), collapse: ui("collapseMap"), explored: (n, m) => ui("explored", { n, m }) }}
          hero={life?.look ? <LifeCharacter look={life.look} stats={lifeStats(life.answers ?? {})} size={60} /> : <span className="star-map-hero-dot"><UserRound size={18} /></span>}
          onSelect={(star) => { trackProductEvent("path_star_tapped", { kind: star.kind }); setSelected(star); }}
        />}
        <p className="path-map-hint">{ui("mapHint")}</p>
        <div className="path-scenes">
          {rows && rows.length > 0 ? (
            <button className="path-trail-open" type="button" onClick={() => { trackProductEvent("trail_scene_entry", {}); setTrailOpen(true); }}>
              <Mountain size={16} aria-hidden="true" />{trailUi("open3d", locale)}
            </button>
          ) : null}
          {userId && (
            <button type="button" className="path-trail-open" disabled={!rows || !mapData || !liveCore} onClick={() => setIslandOwner(userId)}>
              <Sparkles size={16} aria-hidden="true" />{ui("islands")}
            </button>
          )}
        </div>
        {active && islandOwner && islandOwner === userId && liveCore && (
          <IslandSceneHost level={liveCore.level} points={points} locale={locale}
            onClose={() => setIslandOwner(null)}
            onOpen={(point) => {
              setIslandOwner(null);
              if (point.kind === "wish") onOpenWish(point.id);
              else onOpenChallenge(point.id);
            }} />
        )}
      </div>

      {!guided && standardStep}

      <button className="path-backpack" type="button" onClick={onOpenCore}>
        <span><Backpack size={18} aria-hidden="true" />{ui("backpack")}</span>
        <span>Core · {money.format(core?.balance ?? 0)}</span>
      </button>

      {trailOpen && rows ? (
        <TrailSceneHost
          quests={rows}
          wishes={mapData?.islandWishes ?? null}
          onOpenWishes={id => id ? onOpenWish(id) : onOpenWishes()}
          viewActive={active}
          onOpenChallenge={onOpenChallenge}
          onOpenTasks={onOpenNextChallenge}
          onOpenCore={onOpenCore}
          onOpenNova={onOpenNova}
          onTaken={() => { taskTakenOnTrail.current = true; }}
          onClose={() => {
            setTrailOpen(false);
            if (taskTakenOnTrail.current && active) void reloadRows().catch(() => undefined);
            taskTakenOnTrail.current = false;
          }}
        />
      ) : null}

      {selected ? (
        <Sheet backCloses title={selected.kind === "level" ? t("wallet.core") : ui(starKind(selected))} closeLabel="×" onClose={() => setSelected(null)}>
          <div className="path-props">
            {/* eslint-disable-next-line @next/next/no-img-element -- wish covers come from any host the person chose */}
            {selected.image ? <img className="path-props-cover" alt="" src={selected.image} /> : (() => {
              const { icon: Icon, color } = KIND_ICON[selected.kind];
              return <span className="path-props-thumb" style={{ background: color }} aria-hidden="true"><Icon size={30} /></span>;
            })()}
            {["level", "task", "call", "mission", "sealed", "chest", "fog"].includes(selected.kind) ? <span className="path-eyebrow">{ui(`state.${selected.state}` as Parameters<typeof pathUi>[0])}</span> : null}
            <strong>{starTitle(selected)}</strong>
            {selected.reward ? <span className="path-chip">{ui("reward", { amount: money.format(selected.reward) })}</span> : null}
            {selected.wallet && selected.state !== "done" ? <span className="path-chip path-chip-wallet">{ui("walletReward", { amount: money.format(selected.wallet) })}</span> : null}
            {selected.kind === "find" && find ? (
              findNow === "opened" ? (
                <div className="path-find">
                  <p>{find.text}</p>
                  <p className="path-find-step"><b>{ui("findStep")}</b> {find.step}</p>
                </div>
              ) : <p className="path-find-hint">{ui(findNow === "ready" ? "findReady" : "findLocked")}</p>
            ) : null}
            {selected.kind === "level" ? (
              <button className="challenge-primary-action" type="button" onClick={() => { setSelected(null); onOpenCore(); }}>
                {t("wallet.core")}<ArrowRight size={17} />
              </button>
            ) : selected.kind === "find" ? (findNow !== "opened" ? (
              <button className="challenge-primary-action" type="button" onClick={() => actStar(selected)}>
                {ui(starAction(selected))}<ArrowRight size={17} />
              </button>
            ) : null) : selected.state !== "done" || selected.kind === "wish" || selected.kind === "task" ? (
              <button className="challenge-primary-action" type="button" onClick={() => actStar(selected)}>
                {ui(starAction(selected))}<ArrowRight size={17} />
              </button>
            ) : null}
          </div>
        </Sheet>
      ) : null}

      {chestOpen ? (
        <Sheet backCloses title={ui("kind.chest")} closeLabel="×" onClose={() => setChestOpen(false)}>
          <div className="path-props"><ChestIcon size={40} /><DailyChestCard inline refreshKey={refreshNonce} /></div>
        </Sheet>
      ) : null}
    </section>
  );
}
