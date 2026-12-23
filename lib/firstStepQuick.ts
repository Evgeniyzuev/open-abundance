// «Первый шаг» в одно касание на «Пути» (цикл роста GL-001, docs/GROWTH_LOOP.md). Новичок, закрывший приключение,
// раньше находил первый шаг только во вкладке заданий; теперь карточка на «Пути» даёт ответить сразу.
import { FIRST_STEP_LOGIC, QUEST_MOTIVE_CHOICES, type QuestMotive } from "./questPath.ts";

export const QUICK_MOTIVES: readonly QuestMotive[] = QUEST_MOTIVE_CHOICES;

type Row = { id: string; verification_logic?: string | null; user_challenge_status?: string | null };

/** The first-step quest while it still waits for an answer; null once it is done or declined. */
export function firstStepToFinish<T extends Row>(rows: readonly T[] | null | undefined): T | null {
  const row = rows?.find((item) => item.verification_logic === FIRST_STEP_LOGIC) ?? null;
  if (!row || ["completed", "declined"].includes(row.user_challenge_status ?? "")) return null;
  return row;
}

/** Body for /api/challenges/progress: the same proof the full first-step scene saves. */
export function quickMotiveProof(motive: QuestMotive) {
  return { verificationLogic: FIRST_STEP_LOGIC, proofKey: "motive_chosen", motives: [motive] };
}
