"use client";

import { X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { ChestIcon, DailyChestCard, useChestState } from "@/components/DailyChests";
import TrailScene3D from "@/components/TrailScene3D";
import { useTrailReturn } from "@/components/trail/useTrailReturn";
import Sheet from "@/components/ui/Sheet";
import { useUserContext } from "@/components/UserProvider";
import { LIFE_STORAGE, type LifeLook } from "@/lib/lifeChoices";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { groveKey, buildLadder, trailSceneKey, questRowsFromApi, type ApiQuest } from "@/lib/trailLadder";
import { TRAIL_PARK_LIMIT_MS } from "@/lib/trailReturn";
import { readPrimaryWish } from "@/lib/wishJourney";
import { lampDays } from "@/lib/trailLamps";
import { pullTrailState } from "@/lib/trailSyncClient";
import { trailWish, type IslandWish } from "@/lib/islandPoints";
import { trailUi, worldCore } from "@/lib/trailScene";

// A parked scene should not allocate another WebGL context or record a level as seen.
// On return the new key includes every change that arrived while away, regardless of delay.
const TrailView = memo(function TrailView(props: ComponentProps<typeof TrailScene3D>) {
  const { ladder, chestOpenable, balance, locale } = props;
  return <TrailScene3D key={trailSceneKey(ladder, chestOpenable, balance, locale)} {...props} />;
}, (previous, next) => previous.shown === false && next.shown === false);

function readLook(): LifeLook {
  try {
    const raw = window.localStorage.getItem(LIFE_STORAGE.result);
    const look = raw ? (JSON.parse(raw) as { look?: LifeLook }).look : null;
    return look === "woman" || look === "other" ? look : "man";
  } catch {
    return "man";
  }
}

/**
 * «Тропа роста» opened from any screen (Home, the tasks page): it gets the person's quests (from the screen that has
 * them, or from the server), the Core level and balance, the daily chest and the look of the hero, and builds the
 * mountain of the current level (lib/trailLadder.ts). three.js is in this chunk: callers load it with next/dynamic, so
 * it downloads only when the trail is opened. A task taken on the mountain is the same accept the task list makes.
 *
 * The trail is not closed when the person goes on from it (Nova, a task, the task list, the Core page): it waits, hidden
 * and paused, and the system Back brings it up again at once with the hero where he stood (components/trail/useTrailReturn.ts,
 * lib/trailReturn.ts). If something changed meanwhile (a task done, a new step or level, the chest opened) the mountain is built
 * again on coming back, so the new stone lights up and a new level is walked through its gate. A trail nobody came back to is
 * dropped after TRAIL_PARK_LIMIT_MS.
 */
export default function TrailSceneHost({ quests, wishes, viewActive = true, onClose, onOpenChallenge, onOpenWishes, onOpenTasks, onOpenCore, onOpenNova, onTaken }: {
  /** The quests the screen already has: without them the host asks the server. */
  quests?: ApiQuest[] | null;
  wishes?: IslandWish[] | null;
  /** The screen the trail was opened from is the one in view (false while the person is on another tab). */
  viewActive?: boolean;
  onClose: () => void;
  onOpenChallenge: (id: string) => void;
  /** The list of all tasks. */
  onOpenTasks: () => void;
  onOpenWishes: (wishId?: string) => void;
  onOpenCore: () => void;
  onOpenNova?: () => void;
  /** A task was taken from the mountain: the screen asks for its list again. */
  onTaken?: () => void;
}) {
  const { core, locale, user, refreshUserData } = useUserContext();
  const userId = user?.id ?? null;
  const progress = worldCore(userId, core);
  const [fetched, setFetched] = useState<ApiQuest[] | null>(null);
  const [fetchedWishes, setFetchedWishes] = useState<IslandWish[]>([]);
  const [failed, setFailed] = useState(false);
  const [sceneOpen, setSceneOpen] = useState(true);
  const [chestSheet, setChestSheet] = useState(false);
  const [returns, setReturns] = useState(0);
  // Only the optional daily chest may time out. A real zero balance is valid, a missing profile is not.
  const [waited, setWaited] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const { state: chest, reload: reloadChest } = useChestState(0);
  const look = useMemo(readLook, []);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const rows = quests ?? fetched;
  const { shown, leave, back } = useTrailReturn({ viewActive, onClose });

  useEffect(() => {
    if (quests || !userId) return;
    let alive = true;
    setFailed(false);
    void fetchWithSupabaseAuth(`/api/challenges?auth=required&ts=${Date.now()}`, { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { challenges?: ApiQuest[]; viewerUserId?: string } | null) => {
        if (!alive) return;
        if (payload?.viewerUserId !== userId || !Array.isArray(payload.challenges)) { setFailed(true); return; }
        setFetched(payload.challenges);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [quests, userId, returns]);

  useEffect(() => {
    if (wishes !== undefined || !userId) return;
    let alive = true;
    void fetchWithSupabaseAuth("/api/path/map?part=wishes", { cache: "no-store" }, { authRequired: true })
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (alive && Array.isArray(payload?.islandWishes)) setFetchedWishes(payload.islandWishes); })
      .catch(() => { /* The scroll can still ask a general question. */ });
    return () => { alive = false; };
  }, [wishes, userId, returns]);

  // The backpack and journal of this person from another phone are joined into this device before the scene reads them.
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    if (!userId) { setSynced(true); return; }
    let alive = true;
    void pullTrailState(userId).finally(() => { if (alive) setSynced(true); });
    const limit = window.setTimeout(() => { if (alive) setSynced(true); }, 2500);
    return () => { alive = false; window.clearTimeout(limit); };
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 1500);
    const timeout = window.setTimeout(() => setTimedOut(true), 15000);
    return () => { window.clearTimeout(timer); window.clearTimeout(timeout); };
  }, [returns]);

  // The host lives while the scene or the chest sheet is open.
  useEffect(() => {
    if (!sceneOpen && !chestSheet) closeRef.current();
  }, [sceneOpen, chestSheet]);

  // A trail that waits hidden is dropped after a while: a mountain nobody comes back to should not sit in memory.
  useEffect(() => {
    if (shown) return;
    const timer = window.setTimeout(() => closeRef.current(), TRAIL_PARK_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  const closeChest = useCallback(() => {
    setChestSheet(false);
    void reloadChest();
  }, [reloadChest]);

  const takeTask = useCallback(async (id: string): Promise<boolean> => {
    const response = await fetchWithSupabaseAuth("/api/challenges/accept", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: id })
    }, { authRequired: true });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok || payload.error) return false;
    onTaken?.();
    return true;
  }, [onTaken]);

  const level = progress?.level;
  const balance = progress?.balance;
  const ladder = useMemo(() => {
    if (!rows || level === undefined || balance === undefined) return null;
    let groveId = null;
    try { if (userId) groveId = window.localStorage.getItem(groveKey(userId)); } catch { /* private mode */ }
    return buildLadder({ quests: questRowsFromApi(rows, locale), level, balance, groveId });
  }, [rows, locale, level, balance, userId]);
  const doneAt = useMemo(() => (rows ?? []).filter((row) => row.user_challenge_status === "completed" && row.user_challenge_updated_at).map((row) => new Date(row.user_challenge_updated_at as string).getTime()).filter(Number.isFinite), [rows]);
  const lamps = useMemo(() => lampDays(rows ?? [], new Date()), [rows]);
  const chestOpenable = Boolean(chest?.openable);
  const [primaryId, setPrimaryId] = useState(() => readPrimaryWish(userId)?.id);
  const wish = trailWish(wishes ?? fetchedWishes, primaryId);
  const wasShown = useRef(shown);
  useEffect(() => {
    const returned = shown && !wasShown.current;
    wasShown.current = shown;
    if (returned) {
      setPrimaryId(readPrimaryWish(userId)?.id);
      setReturns((count) => count + 1);
      void reloadChest();
      void refreshUserData();
    }
  }, [shown, reloadChest, refreshUserData, userId]);

  return (
    <>
      {sceneOpen && ladder && balance !== undefined && synced && (chest !== null || waited) ? (
        <TrailView
          key={userId}
          ladder={ladder}
          balance={balance}
          wishTitle={wish?.title}
          lamps={lamps}
          doneAt={doneAt}
          look={look}
          userId={userId}
          locale={locale}
          chestOpenable={chestOpenable}
          shown={shown}
          covered={chestSheet}
          onTake={takeTask}
          onOpenChallenge={onOpenChallenge}
          onOpenWishes={() => onOpenWishes(wish?.id)}
          onOpenTasks={onOpenTasks}
          onOpenChest={() => setChestSheet(true)}
          onOpenCore={onOpenCore}
          onOpenNova={onOpenNova ?? (() => undefined)}
          onLeave={leave}
          onBack={back}
          onClose={() => setSceneOpen(false)}
        />
      ) : sceneOpen ? (
        <div className="trail-scene trail-scene--waiting" role="dialog" aria-modal="true" aria-label={trailUi("title", locale)} hidden={!shown}>
          {failed || timedOut ? (
            <div className="trail-scene-nogl">
              <p>{trailUi("entryFailed", locale)}</p>
              <button type="button" onClick={() => {
                setTimedOut(false);
                setReturns(count => count + 1);
                void refreshUserData();
              }}>{trailUi("retry", locale)}</button>
            </div>
          ) : <p>{trailUi("entryLoading", locale)}</p>}
          <button type="button" className="trail-scene-close" aria-label={trailUi("close", locale)} onClick={() => setSceneOpen(false)}><X size={22} /></button>
        </div>
      ) : null}
      {chestSheet ? (
        // The sheet opens over the scene (its backdrop is above the scene's layer): closing it brings the person back to the mountain.
        <div className="trail-sheet-layer">
          <Sheet backCloses title={trailUi("chestTitle", locale)} closeLabel="×" onClose={closeChest}>
            <div className="path-props"><ChestIcon size={40} /><DailyChestCard inline refreshKey={0} /></div>
          </Sheet>
        </div>
      ) : null}
    </>
  );
}
