/**
 * Coming back to «Тропа роста» with the system Back (docs/IMMERSIVE_SCENES_PLAN.md, scene 1). The trail is an overlay on
 * the screen it was opened from, and it does not close when the person goes on from it (to Nova, to a task, to the Core
 * page): it is kept alive, hidden and paused, and Back brings it up again at once, with the hero where he stood.
 *
 * This works through the browser history, which the app already uses for its tabs (components/AppNavigation.tsx):
 * - opening the trail adds one history entry, marked `scene` with the id of this opening;
 * - going on from the trail adds more entries above it (a tab changes) or, when the next thing is on the same screen (the
 *   tasks list on the tasks page), one entry marked `exit`;
 * - Back to the `scene` entry shows the trail, Back below it (to the screen the trail was opened from) closes it.
 * The marks live in `history.state` next to the app's own keys; nothing but the trail reads them. Pure, so
 * scripts/verify-trail-scene.mjs runs it directly.
 */

export const TRAIL_MARK_KEY = "oaTrailScene";

export type TrailMark = { id: string; at: "scene" | "exit" };

/** A parked trail that nobody came back to is dropped from memory after this long (the next opening builds it again). */
export const TRAIL_PARK_LIMIT_MS = 12 * 60 * 1000;

/**
 * A trail that comes back into view shows what it had at once. The tasks and the chest are asked again at that moment, and
 * their answers arrive a moment later: for this long after coming back, an answer that changes what the scene shows builds
 * it again (a task done while away lights its stone).
 */
export const TRAIL_RETURN_SETTLE_MS = 6000;

export function readTrailMark(state: unknown): TrailMark | null {
  const raw = (state as Record<string, unknown> | null | undefined)?.[TRAIL_MARK_KEY];
  if (!raw || typeof raw !== "object") return null;
  const { id, at } = raw as Partial<TrailMark>;
  return typeof id === "string" && id !== "" && (at === "scene" || at === "exit") ? { id, at } : null;
}

/** A history state with this trail's mark in it; everything else in the state stays as it was. */
export function trailMarked(state: unknown, id: string, at: TrailMark["at"]): Record<string, unknown> {
  const base = state && typeof state === "object" ? (state as Record<string, unknown>) : {};
  return { ...base, [TRAIL_MARK_KEY]: { id, at } satisfies TrailMark };
}

export type TrailAction = "show" | "park" | "close";

/**
 * What the trail does when the history entry changes or its screen comes back into view.
 * - its own `scene` entry: it is on screen;
 * - its `exit` entry: the person is on the thing the trail led to, on the same screen: it waits, hidden;
 * - an entry without its mark: when the screen the trail lives on is in view, that is the screen under the trail (Back
 *   went below it) or the person came back by the tab bar, so the trail is closed; when another screen is in view, the
 *   person is on something the trail led to (maybe a few entries on), and it keeps waiting.
 */
export function decideTrail(mark: TrailMark | null, id: string, viewActive: boolean): TrailAction {
  if (mark && mark.id === id) return mark.at === "scene" ? "show" : "park";
  return viewActive ? "close" : "park";
}

let counter = 0;
/** An id for one opening of the trail. */
export function newTrailId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}
