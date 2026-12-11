"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChestIcon, DailyChestCard, useChestState } from "@/components/DailyChests";
import TrailScene3D from "@/components/TrailScene3D";
import Sheet from "@/components/ui/Sheet";
import { useUserContext } from "@/components/UserProvider";
import { LIFE_STORAGE, type LifeLook } from "@/lib/lifeChoices";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { buildLadder, questRowsFromApi, type ApiQuest } from "@/lib/trailLadder";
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
 */
export default function TrailSceneHost({ quests, onClose, onOpenChallenge, onOpenTasks, onOpenCore, onOpenNova, onTaken }: {
  /** The quests the screen already has: without them the host asks the server. */
  quests?: ApiQuest[] | null;
  onClose: () => void;
  onOpenChallenge: (id: string) => void;
  /** The list of all tasks. */
  onOpenTasks: () => void;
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
  // The core and the chest are given a moment to arrive; after it the mountain is built from what there is.
  const [waited, setWaited] = useState(false);
  const { state: chest } = useChestState(0);
  const look = useMemo(readLook, []);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const rows = quests ?? fetched;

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
  }, [quests, user]);

  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  // The host lives while the scene or the chest sheet is open.
  useEffect(() => {
    if (!sceneOpen && !chestSheet) closeRef.current();
  }, [sceneOpen, chestSheet]);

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

  const level = core?.level ?? viewerLevel ?? 0;
  const balance = core?.balance ?? 0;
  const ladder = useMemo(() => (rows ? buildLadder({ quests: questRowsFromApi(rows, locale), level, balance }) : null), [rows, locale, level, balance]);
  const ready = ladder !== null && ((core !== null && chest !== null) || waited);

  return (
    <>
      {sceneOpen && ready && ladder ? (
        <TrailScene3D
          ladder={ladder}
          balance={balance}
          look={look}
          userId={user?.id ?? null}
          locale={locale}
          chestOpenable={Boolean(chest?.openable)}
          onTake={takeTask}
          onOpenChallenge={onOpenChallenge}
          onOpenTasks={onOpenTasks}
          onOpenChest={() => setChestSheet(true)}
          onOpenCore={onOpenCore}
          onOpenNova={onOpenNova ?? (() => undefined)}
          onClose={() => setSceneOpen(false)}
        />
      ) : sceneOpen ? (
        <div className="trail-scene trail-scene--waiting" role="dialog" aria-modal="true" aria-label={trailUi("title", locale)}>
          <p>{failed ? trailUi("entryFailed", locale) : trailUi("entryLoading", locale)}</p>
          <button type="button" className="trail-scene-close" aria-label={trailUi("close", locale)} onClick={() => setSceneOpen(false)}><X size={22} /></button>
        </div>
      ) : null}
      {chestSheet ? (
        <Sheet backCloses title={trailUi("chestTitle", locale)} closeLabel="×" onClose={() => setChestSheet(false)}>
          <div className="path-props"><ChestIcon size={40} /><DailyChestCard inline refreshKey={0} /></div>
        </Sheet>
      ) : null}
    </>
  );
}
