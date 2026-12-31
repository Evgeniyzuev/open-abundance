import { TRAITS, type Trait } from "./playGame.ts";

export const doors = {
  energy: ["calm", "health", "freedom"],
  cost: ["create", "mastery", "adventure"],
  alone: ["warmth", "status", "mastery"],
  unknown: ["adventure", "freedom", "create"],
} as const satisfies Record<string, readonly Trait[]>;
export type Door = keyof typeof doors;
export const reactions = ["more", "maybe", "pass"] as const;
export type Reaction = (typeof reactions)[number];
export type MapMarks = Partial<Record<Trait, Reaction>>;
export function readMarks(raw: string | null): MapMarks {
  const clean: MapMarks = {};
  try {
    const data = JSON.parse(raw || "{}");
    for (const id of TRAITS) if (reactions.includes(data?.[id])) clean[id] = data[id];
  } catch {
    /* start with an empty map */
  }
  return clean;
}
export function optionsFor(door: Door, marks: MapMarks, preferences: readonly Trait[]) {
  // Start with an untried path. A past rejection stays accessible without leading the list.
  const score = (id: Trait) => {
    const rank = preferences.indexOf(id);
    return (marks[id] === "pass" ? -8 : marks[id] ? -4 : 0) + (rank === 0 ? 2 : rank === 1 ? 1 : 0);
  };
  return [...doors[door]].sort((a, b) => score(b) - score(a));
}
