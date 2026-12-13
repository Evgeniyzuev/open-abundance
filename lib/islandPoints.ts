import type { JourneyChallenge } from "./journeyAction";

export type IslandWish = {
  id: string;
  title: string;
  level: number;
  done: boolean;
};
export type IslandPoint = IslandWish & {
  kind: "wish" | "task";
  active?: boolean;
  restricted?: boolean;
};

export function islandPoints(
  wishes: IslandWish[],
  challenges: (JourneyChallenge & { user_challenge_active?: boolean | null })[],
): IslandPoint[] {
  const points: IslandPoint[] = wishes.map((wish) => ({
    ...wish,
    kind: "wish",
  }));
  for (const row of challenges) {
    points.push({
      id: row.id,
      title:
        row.title?.ru ||
        row.title?.en ||
        Object.values(row.title ?? {}).find(Boolean) ||
        "Задание",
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
