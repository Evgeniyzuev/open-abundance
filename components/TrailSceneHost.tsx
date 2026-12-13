"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChestIcon, DailyChestCard, useChestState } from "@/components/DailyChests";
import TrailScene3D from "@/components/TrailScene3D";
import { useTrailReturn } from "@/components/trail/useTrailReturn";
import Sheet from "@/components/ui/Sheet";
import { useUserContext } from "@/components/UserProvider";
import { LIFE_STORAGE, type LifeLook } from "@/lib/lifeChoices";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { buildLadder, ladderSignature, questRowsFromApi, type ApiQuest } from "@/lib/trailLadder";
import { TRAIL_PARK_LIMIT_MS, TRAIL_RETURN_SETTLE_MS } from "@/lib/trailReturn";
import { trailUi } from "@/lib/trailScene";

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
export default function TrailSceneHost({ quests, viewActive = true, onClose, onOpenChallenge, onOpenWishes, onOpenTasks, onOpenCore, onOpenNova, onTaken }: {
  /** The quests the screen already has: without them the host asks the server. */
  quests?: ApiQuest[] | null;
  /** The screen the trail was opened from is the one in view (false while the person is on another tab). */
  viewActive?: boolean;
  onClose: () => void;
  onOpenChallenge: (id: string) => void;
  /** The list of all tasks. */
  onOpenTasks: () => void;
  onOpenWishes: () => void;
  onOpenCore: () => void;
  onOpenNova?: () => void;
  /** A task was taken from the mountain: the screen asks for its list again. */
  onTaken?: () => void;
}) {
  const { core, locale, user } = useUserContext();
  const [fetched, setFetched] = useState<ApiQuest[] | null>(null);
  const [viewerLevel, setViewerLevel] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [sceneOpen, setSceneOpen] = useState(true);
  const [chestSheet, setChestSheet] = useState(false);
  // Changes when the scene has to be built again (see below).
  const [sceneKey, setSceneKey] = useState(0);
  // Counts the comings back into view: the tasks are asked again each time (when this host asks for them itself).
  const [returns, setReturns] = useState(0);
  // The core and the chest are given a moment to arrive; after it the mountain is built from what there is.
  const [waited, setWaited] = useState(false);
  const { state: chest, reload: reloadChest } = useChestState(0);
  const look = useMemo(readLook, []);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const rows = quests ?? fetched;
  const { shown, leave, back } = useTrailReturn({ viewActive, onClose });
  // Until when (ms) a change of the mountain builds the scene again after the trail came back into view (see below).
  const settleUntil = useRef(0);

  useEffect(() => {
    if (quests || !user) return;
    let alive = true;
    void fetchWithSupabaseAuth(`/api/challenges?auth=required&ts=${Date.now()}`, { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { challenges?: ApiQuest[]; viewerLevel?: number } | null) => {
        if (!alive) return;
        if (!payload) { setFailed(true); return; }
        if (typeof payload.viewerLevel === "number") setViewerLevel(payload.viewerLevel);
        setFetched(payload.challenges ?? []);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [quests, user, returns]);

  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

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

  // The chest sheet opens over the scene. When it closes the day's chest may have been opened (and the Core has grown), so the
  // chest is read again and, if that changed what the scene shows, the mountain is built again (see below).
  const [chestChecks, setChestChecks] = useState(0);
  const closeChest = useCallback(() => {
    setChestSheet(false);
    void reloadChest().finally(() => setChestChecks((count) => count + 1));
  }, [reloadChest]);

  const takeTask = useCallback(async (id: string): Promise<boolean> => {
    // The person is playing on the scene: what a task taken here changes is shown by the scene itself.
    settleUntil.current = 0;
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

  const level = core?.level ?? viewerLevel ?? 0;
  const balance = core?.balance ?? 0;
  const ladder = useMemo(() => (rows ? buildLadder({ quests: questRowsFromApi(rows, locale), level, balance }) : null), [rows, locale, level, balance]);
  const ready = ladder !== null && ((core !== null && chest !== null) || waited);

  // What the scene was built from. It is built again when the mountain has changed while nobody was looking at it: on coming
  // back to a waiting scene (the answers to the tasks and the chest asked again at that moment count for a few seconds), and
  // when the chest sheet closes. Other changes while the person is on the scene are shown by the scene.
  const chestOpenable = Boolean(chest?.openable);
  const signature = ladder ? ladderSignature(ladder, chestOpenable) : null;
  const built = useRef<{ signature: string; crossed: boolean } | null>(null);
  const crossed = ladder?.brook?.state === "done";
  const scene = sceneOpen && ready && ladder !== null;
  useEffect(() => {
    if (scene && signature !== null) built.current = { crossed, signature };
    // The signature of the moment the scene was built: later changes are looked at only when it comes back into view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, sceneKey]);
  const wasShown = useRef(shown);
  const checkedChests = useRef(0);
  useEffect(() => {
    const returned = shown && !wasShown.current;
    wasShown.current = shown;
    if (returned) {
      settleUntil.current = Date.now() + TRAIL_RETURN_SETTLE_MS;
      setReturns((count) => count + 1);
      void reloadChest();
    }
    const chestClosed = chestChecks !== checkedChests.current;
    checkedChests.current = chestChecks;
    const watching = returned || chestClosed || (shown && Date.now() < settleUntil.current);
    if (!scene || signature === null || !built.current || built.current.signature === signature) return;
    // A slow quest refresh can arrive after the short return window.
    if (!watching && !(shown && crossed && !built.current.crossed)) return;
    setSceneKey((key) => key + 1);
  }, [shown, scene, signature, chestChecks, reloadChest, crossed]);

  return (
    <>
      {sceneOpen && ready && ladder ? (
        <TrailScene3D
          key={`${user?.id}:${sceneKey}`}
          ladder={ladder}
          balance={balance}
          look={look}
          userId={user?.id ?? null}
          locale={locale}
          chestOpenable={chestOpenable}
          shown={shown}
          covered={chestSheet}
          onTake={takeTask}
          onOpenChallenge={onOpenChallenge}
          onOpenWishes={onOpenWishes}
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
          <p>{failed ? trailUi("entryFailed", locale) : trailUi("entryLoading", locale)}</p>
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
