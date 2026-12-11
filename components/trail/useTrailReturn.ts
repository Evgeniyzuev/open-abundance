"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { decideTrail, newTrailId, readTrailMark, trailMarked } from "@/lib/trailReturn";

/**
 * The trail as a place in the browser history (lib/trailReturn.ts): opening it adds a history entry, going on from it
 * (`leave`) hides it and keeps it alive, and the system Back that comes back to its entry shows it again, while Back below
 * that entry closes it.
 *
 * - `viewActive`: the screen the trail lives on (Home, the tasks page) is the one the person sees. Going on to another
 *   screen hides the trail with it; going on to something on the same screen (the task list) hides it by itself.
 * - `onClose`: the trail is over (Back went below its entry, or the person came back to its screen another way).
 * - Returns `shown` (visible now), `leave` (call right before navigating on) and `back` (Back for an edge swipe).
 */
export function useTrailReturn({ viewActive, onClose }: { viewActive: boolean; onClose: () => void }) {
  const [id] = useState(newTrailId);
  const [parked, setParked] = useState(false);
  const viewRef = useRef(viewActive);
  viewRef.current = viewActive;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const mounted = useRef(false);
  const entered = useRef(false);

  const decide = useCallback(() => {
    if (!mounted.current || !entered.current) return;
    const action = decideTrail(readTrailMark(window.history.state), id, viewRef.current);
    if (action === "close") closeRef.current();
    else setParked(action === "park");
  }, [id]);

  useEffect(() => {
    mounted.current = true;
    if (readTrailMark(window.history.state)?.id !== id) window.history.pushState(trailMarked(window.history.state, id, "scene"), "", window.location.href);
    entered.current = true;
    // After Back the app puts its screen in order in the same moment (components/AppNavigation.tsx): decide a tick later.
    const onPop = () => { window.setTimeout(decide, 0); };
    window.addEventListener("popstate", onPop);
    return () => {
      mounted.current = false;
      entered.current = false;
      window.removeEventListener("popstate", onPop);
      // Closed by the app itself (the cross): drop its own entry when it is still on top, so Back is not spent twice. A tick
      // later, so a trail mounted again at once (strict mode) is left alone.
      window.setTimeout(() => {
        if (mounted.current) return;
        const mark = readTrailMark(window.history.state);
        if (mark && mark.id === id && mark.at === "scene") window.history.back();
      }, 0);
    };
  }, [decide, id]);

  // Its screen came back into view (by Back, or by the tab bar, which closes the trail): decide again.
  useEffect(() => {
    if (viewActive) decide();
  }, [viewActive, decide]);

  const leave = useCallback(() => {
    setParked(true);
    window.setTimeout(() => {
      // Something on another screen took over: the app gave that its own history entry. Something on this very screen (the
      // task list on the tasks page) did not, so the trail adds one, and Back returns to the trail.
      if (!mounted.current || !viewRef.current) return;
      const mark = readTrailMark(window.history.state);
      if (mark && mark.id === id && mark.at === "scene") window.history.pushState(trailMarked(window.history.state, id, "exit"), "", window.location.href);
    }, 0);
  }, [id]);

  const back = useCallback(() => {
    const mark = readTrailMark(window.history.state);
    if (mark && mark.id === id && mark.at === "scene") window.history.back();
  }, [id]);

  return { shown: viewActive && !parked, leave, back };
}
