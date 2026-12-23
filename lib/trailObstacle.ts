// «Тропа роста»: one little monster on the home terrace carries the person's own obstacle («Нет времени», or just «Сомнение»).
// It stays gloomy until the person finishes a REAL task after it first appeared; then it clears up and the obstacle is gone.
// Purely a picture of what is real: the scene never pays and never opens anything. Pure and tested in test:trail-scene.

export const obstacleKey = (userId: string | null | undefined) => `oa.trail.obstacle:${userId ?? "guest"}`;

const NAMES: Record<string, { ru: string; en: string }> = {
  time: { ru: "Нет времени", en: "No time" },
  start: { ru: "Не знаю, с чего начать", en: "Don't know where to start" },
  money: { ru: "Нет денег", en: "No money" },
  alone: { ru: "Одному тяжело", en: "Hard to do alone" }
};
const DOUBT = { ru: "Сомнение", en: "Doubt" };
/** A beaten obstacle stays on the mountain as a cleared friend this long, then a new one can come. */
export const CLEARED_DAYS = 2;

/** The name of the obstacle: the one the person gave in the life path (the main wish's «что мешает»), otherwise a doubt. */
export function obstacleName(lifeResult: string | null | undefined, locale: string): string {
  const lang = locale === "ru" ? "ru" : "en";
  try {
    const main = (JSON.parse(lifeResult ?? "null") as { main?: { obstacle?: unknown } } | null)?.main;
    const key = typeof main?.obstacle === "string" ? main.obstacle : "";
    if (NAMES[key]) return NAMES[key][lang];
  } catch { /* no life path */ }
  return DOUBT[lang];
}

export type ObstacleState = { name: string; since: number; beatenAt: number | null };

export function parseObstacle(raw: string | null | undefined): ObstacleState | null {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<ObstacleState> | null;
    if (!v || typeof v.name !== "string" || typeof v.since !== "number" || !Number.isFinite(v.since)) return null;
    return { name: v.name.slice(0, 60), since: v.since, beatenAt: typeof v.beatenAt === "number" && Number.isFinite(v.beatenAt) ? v.beatenAt : null };
  } catch {
    return null;
  }
}

/**
 * The state at this opening. `doneAt`: when the person's finished tasks were finished (ms). A task finished BEFORE the obstacle
 * appeared does not beat it; a finished one after does. `fresh`: it was beaten just now (the monster cheers).
 */
export function settleObstacle(previous: ObstacleState | null, name: string, doneAt: number[], now: number): { state: ObstacleState; beaten: boolean; fresh: boolean } {
  let state = previous;
  if (state?.beatenAt !== null && state?.beatenAt !== undefined && now - state.beatenAt > CLEARED_DAYS * 86_400_000) state = null;
  if (!state) state = { name, since: now, beatenAt: null };
  if (state.beatenAt === null) {
    const first = doneAt.filter((time) => Number.isFinite(time) && time > state!.since && time <= now + 3_600_000).sort((a, b) => a - b)[0];
    if (first !== undefined) return { state: { ...state, beatenAt: first }, beaten: true, fresh: true };
    return { state: { ...state, name }, beaten: false, fresh: false };
  }
  return { state, beaten: true, fresh: false };
}
