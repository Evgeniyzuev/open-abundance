// The project agents receive structured signals only. No chat, free text, contact or money tools.
import { isQaUser } from "./qaAccounts.ts";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
export const PROJECT_PREFIX = "project:v1:";
export type ProjectStatus = "proposed" | "approved" | "rejected" | "done" | "expired";
export type ProjectDecision = { status: ProjectStatus; at: string; note: string };
export type Signals = { answers: number; helped: number; surveys: number; unclear: number };
export type ProjectMemory = {
  baseline: Signals;
  journal: ProjectDecision[];
  review?: { at: string; signals: Signals; finding: string };
};
type Project = {
  id: string;
  status: ProjectStatus;
  strategy_key: string;
  payload: ProjectMemory;
  decided_at: string | null;
};
type Answer = { user_id: string; answer: string };
type Survey = { user_id: string; project_clarity_rating: number };

export function summarizeSignals(answers: Answer[], surveys: Survey[]): Signals {
  // Queries are newest first. Frequent respondents don't get extra votes.
  const wishes = new Map<string, string>();
  const clarity = new Map<string, number>();
  for (const { user_id: id, answer } of answers) {
    if (id && !isQaUser(id) && !wishes.has(id) && ["helped", "not_yet", "not_relevant"].includes(answer))
      wishes.set(id, answer);
  }
  for (const { user_id: id, project_clarity_rating: score } of surveys) {
    if (id && !isQaUser(id) && !clarity.has(id) && score >= 1 && score <= 5) clarity.set(id, score);
  }
  return {
    answers: wishes.size,
    helped: [...wishes.values()].filter((v) => v === "helped").length,
    surveys: clarity.size,
    unclear: [...clarity.values()].filter((v) => v <= 3).length
  };
}

export function planExperiment(s: Signals, paused: ReadonlySet<string> = new Set()) {
  if (s.unclear && !paused.has("clarity"))
    return {
      key: "clarity",
      title: "Проверить, понятно ли, чем ОА может помочь сегодня",
      step: "Показать до входа один пример реальной просьбы. Спросить у добровольцев, что уже работает и что в истории пока вымысел.",
      metric: "Больше участников оценивают понятность проекта на 4 или 5."
    };
  if (s.answers > s.helped && !paused.has("wish"))
    return {
      key: "wish",
      title: "Проверить связь шага с выбранным желанием",
      step: "На карточке шага показать желание и предложить сменить его. Спросить о результате именно этого шага.",
      metric: "Выше доля ответов «помогло» среди ответивших о желаниях."
    };
  if (s.answers < 5 && !paused.has("coverage"))
    return {
      key: "coverage",
      title: "Выяснить, чего не хватает для обратной связи",
      step: "Проверить на добровольцах, виден ли вопрос о результате после шага. Дать возможность ответить или пропустить без потери награды.",
      metric: "Больше разных людей добровольно рассказали, помог ли шаг."
    };
  return null;
}

export function evaluate(key: string, before: Signals, after: Signals) {
  const ratio = (s: Signals) => (key === "clarity" ? [s.surveys - s.unclear, s.surveys] : [s.helped, s.answers]);
  const [a, totalA] = ratio(before);
  const [b, totalB] = ratio(after);
  if (key === "coverage")
    return `Ответивших за неделю: ${totalA} → ${totalB}. Это охват, пользу нужно проверять отдельно.`;
  const values = `${a}/${totalA} → ${b}/${totalB}`;
  if (Math.min(totalA, totalB) < 5) return `Мало ответов для сравнения (${values}).`;
  return `${key === "clarity" ? "Понятность" : "Польза"}: ${values}. Состав участников мог измениться. Причинная связь не установлена.`;
}

export function mayDecide(from: ProjectStatus, to: ProjectStatus) {
  return (
    (from === "proposed" && ["approved", "rejected", "expired"].includes(to)) ||
    (from === "approved" && ["done", "expired"].includes(to))
  );
}

// Confine the workers to these four operations even when the host uses a service client.
export type ProjectStore = {
  recent: () => Promise<Project[]>;
  signals: (from: string, until: string) => Promise<Signals>;
  propose: (draft: {
    key: string;
    week: string;
    title: string;
    step: string;
    metric: string;
    baseline: Signals;
  }) => Promise<boolean>;
  review: (id: string, memory: ProjectMemory) => Promise<boolean>;
};

const iso = (time: number) => new Date(time).toISOString();
export async function runProjectCycle(store: ProjectStore, now = Date.now()) {
  const recent = await store.recent();
  let evaluated = 0;
  for (const row of recent) {
    if (row.status !== "done" || !row.decided_at || row.payload.review) continue;
    const start = Date.parse(row.decided_at);
    if (start + WEEK > now) continue;
    const signals = await store.signals(row.decided_at, iso(start + WEEK));
    const finding = evaluate(row.strategy_key.slice(PROJECT_PREFIX.length), row.payload.baseline, signals);
    if (await store.review(row.id, { ...row.payload, review: { at: iso(now), signals, finding } })) evaluated++;
    if (evaluated >= 3) break;
  }
  // One open experiment at a time. Never launch another while the result is pending.
  if (
    recent.some((r) => r.status === "proposed" || r.status === "approved" || (r.status === "done" && !r.payload.review))
  ) {
    return { evaluated, proposed: false };
  }
  const end = Math.floor(now / DAY) * DAY;
  const monday = end - ((new Date(end).getUTCDay() + 6) % 7) * DAY;
  const baseline = await store.signals(iso(end - WEEK), iso(end));
  // A cooldown applies only to its own strategy. Other signals still deserve review.
  const paused = new Set(
    recent
      .filter((r) => r.decided_at && Date.parse(r.decided_at) > now - 28 * DAY)
      .map((r) => r.strategy_key.slice(PROJECT_PREFIX.length))
  );
  const plan = planExperiment(baseline, paused);
  if (!plan) return { evaluated, proposed: false };
  const proposed = await store.propose({ ...plan, week: iso(monday).slice(0, 10), baseline });
  return { evaluated, proposed };
}
