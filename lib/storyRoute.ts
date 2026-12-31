import type { Trait } from "./playGame.ts";

export type Reply = "yes" | "keep" | "no" | "unsure";
const direction: Record<Trait, number> = {
  freedom: 0,
  adventure: 0,
  create: 1,
  mastery: 1,
  status: 1,
  calm: 2,
  health: 2,
  warmth: 2,
};

// Direct feedback outweighs both broad preferences. Never hide a route.
export function storyOrder(choice: number, reply: Reply | null, route?: { first: Trait; second: Trait } | null) {
  const scores = [0, 0, 0];
  if (route) {
    scores[direction[route.first]] += 2;
    scores[direction[route.second]] += 1;
  }
  if (reply && reply !== "unsure") scores[choice] += reply === "no" ? -4 : 4;
  return [0, 1, 2].sort((a, b) => scores[b] - scores[a]);
}
