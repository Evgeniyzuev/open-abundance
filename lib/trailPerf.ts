// «Тропа роста»: the device remembers how smoothly the scene ran last time, so a phone that handled it easily gets the richer
// look (more clouds, light shafts, living things, bigger shadows) the next time. Pure and tested in test:trail-scene.

export type TrailTier = "low" | "mid" | "high";
export type TrailPerf = { smooth: boolean; at: number };

export const TRAIL_PERF_KEY = "oa.trail.perf";
/** A remembered result older than this is forgotten (new phone, new system, other load). */
export const TRAIL_PERF_TTL_MS = 30 * 24 * 3600 * 1000;
/** Mean frame time (ms) of a 2 s window: smooth enough for the richer look, and too slow. */
export const SMOOTH_MS = 21;
export const SLOW_MS = 38;
/** Smooth windows in a row (2 s each) before a good result is written. */
export const SMOOTH_WINDOWS = 5;

export function parseTrailPerf(raw: string | null | undefined, now: number): TrailPerf | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<TrailPerf>;
    if (typeof value?.smooth !== "boolean" || typeof value.at !== "number" || !Number.isFinite(value.at)) return null;
    if (value.at > now + 60_000 || now - value.at > TRAIL_PERF_TTL_MS) return null;
    return { smooth: value.smooth, at: value.at };
  } catch {
    return null;
  }
}

/** Only an ordinary «mid» phone is lifted, and only after a clean run; «low» (saved data, reduced motion, weak) never is. */
export function lifeTier(base: TrailTier, perf: TrailPerf | null): TrailTier {
  return base === "mid" && perf?.smooth ? "high" : base;
}

/** Called once per 2 s window. `ratioAtCeiling`: the resolution governor has not had to lower the picture. */
export function judgeWindow(meanMs: number, ratioAtCeiling: boolean, run: number): { run: number; verdict: "smooth" | "slow" | null } {
  if (meanMs >= SLOW_MS || !ratioAtCeiling) return { run: 0, verdict: meanMs >= SLOW_MS ? "slow" : null };
  if (meanMs > SMOOTH_MS) return { run: 0, verdict: null };
  const next = run + 1;
  return next >= SMOOTH_WINDOWS ? { run: 0, verdict: "smooth" } : { run: next, verdict: null };
}
