import type { JourneyChallenge } from "./journeyAction";

export type IslandWish = {
  id: string;
  title: string;
  level: number;
  done: boolean;
};
/** /api/path/map returns newest first. Only show a local favourite if the live list still contains it. */
export function trailWish(wishes: IslandWish[], primaryId?: string) {
  const active = wishes.filter(wish => !wish.done && wish.title.trim());
  return active.find(wish => wish.id === primaryId) ?? active[0] ?? null;
}

export type IslandPoint = IslandWish & {
  kind: "wish" | "task";
  active?: boolean;
  restricted?: boolean;
  /** 0..1: how far the person's own steps toward this wish are done (wishes only). */
  bloom?: number;
};

export function islandPoints(
  wishes: IslandWish[],
  challenges: (JourneyChallenge & { user_challenge_active?: boolean | null })[],
  bloom: Record<string, number> = {},
  locale = "ru",
): IslandPoint[] {
  const points: IslandPoint[] = wishes.map((wish) => ({
    ...wish,
    kind: "wish",
    bloom: bloom[wish.id] ?? 0,
  }));
  for (const row of challenges) {
    points.push({
      id: row.id,
      title:
        row.title?.[locale] ||
        (locale === "ru" ? row.title?.ru || row.title?.en : row.title?.en || row.title?.ru) ||
        Object.values(row.title ?? {}).find(Boolean) ||
        (locale === "ru" ? "Задание" : "Quest"),
      kind: "task",
      level: Number(row.difficulty_level ?? 0),
      done: row.user_challenge_status === "completed",
      active: row.user_challenge_active === true,
      restricted:
        row.can_accept === false && row.user_challenge_status !== "accepted",
    });
  }
  return points
    .filter((p) => Number.isInteger(p.level) && p.level >= 0 && p.level <= 40)
    .sort(
      (a, b) =>
        Number(!!b.active) - Number(!!a.active) ||
        Number(a.done) - Number(b.done) ||
        a.level - b.level ||
        a.id.localeCompare(b.id),
    );
}
