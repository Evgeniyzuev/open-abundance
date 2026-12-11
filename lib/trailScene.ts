/**
 * «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): the quest path as glowing
 * stepping stones up a hill to a gate. Pure layout and state, so scripts/verify-trail-scene.mjs runs it directly.
 */

export type TrailStepState = "done" | "current" | "ahead";
export type TrailStep = { id: string; title: string; reward: number | null; wallet: number | null; state: TrailStepState };
export type TrailQuestInput = { id: string; title: string; status: string | null; pathOrder: number | null; reward: number | null; wallet?: number | null };

const isDone = (status: string | null) => String(status ?? "").toLowerCase() === "completed";

/** Every path quest in order: done ones, then the first open one as «now», the rest ahead. */
export function trailSteps(quests: TrailQuestInput[]): TrailStep[] {
  const path = quests.filter((quest) => quest.pathOrder !== null).sort((a, b) => (a.pathOrder ?? 0) - (b.pathOrder ?? 0));
  let currentGiven = false;
  return path.map((quest) => {
    let state: TrailStepState = "ahead";
    if (isDone(quest.status)) state = "done";
    else if (!currentGiven) { state = "current"; currentGiven = true; }
    return { id: quest.id, title: quest.title, reward: quest.reward, wallet: quest.wallet ?? null, state };
  });
}

/** Index of the stone the hero stands on: the current step, or the last stone when the whole path is done. */
export function trailHeroIndex(steps: TrailStep[]): number {
  const current = steps.findIndex((step) => step.state === "current");
  return current >= 0 ? current : steps.length - 1;
}

/**
 * Where the hero starts when the scene opens: on the stone it stood on last time, so new steps done since then are
 * hopped over in front of the person. First visit: right where it should be.
 */
export function trailHeroStart(seenIndex: number | null, heroIndex: number): number {
  if (seenIndex === null || !Number.isFinite(seenIndex)) return heroIndex;
  return Math.max(0, Math.min(heroIndex, Math.floor(seenIndex)));
}

/** The hill. The peak with the gate stands at (0, PEAK_Z); stones climb to it from the camera side. */
export const PEAK_Z = -16;
export const PEAK_HEIGHT = 10;

export function trailHeight(x: number, z: number): number {
  const dx = x;
  const dz = z - PEAK_Z;
  const d2 = dx * dx + dz * dz;
  const dist = Math.sqrt(d2);
  let h = PEAK_HEIGHT * Math.exp(-d2 / (2 * 9 * 9));
  h += 0.35 * Math.sin(x * 0.7 + 1.3) * Math.cos(z * 0.55) + 0.18 * Math.sin(x * 1.9 - z * 1.3);
  // The rim falls under the clouds, so the hill floats in the sky.
  const rim = Math.min(1, Math.max(0, (dist - 20) / 10));
  h -= rim * rim * 9;
  return h;
}

/** Stone centres: a gentle zigzag from the foreground up to just below the gate. */
export function trailLayout(count: number): Array<{ x: number; y: number; z: number }> {
  const list: Array<{ x: number; y: number; z: number }> = [];
  for (let index = 0; index < count; index += 1) {
    const t = count <= 1 ? 0 : index / (count - 1);
    const z = 3 - t * 16.6;
    const x = Math.sin(t * Math.PI * 2.6) * 2.3 * (1 - t * 0.7);
    list.push({ x, y: trailHeight(x, z) + 0.35, z });
  }
  return list;
}

const STOPS = ["#5b5cff", "#3f8cff", "#2fc4e0", "#2fd39a", "#55cf5a", "#ffb347", "#ff8a3d", "#ffd27a"];

/** Stone colour along the path: blue at the start, through green, to warm gold at the gate. */
export function trailColor(index: number, count: number): string {
  const t = count <= 1 ? 0 : index / (count - 1);
  const scaled = t * (STOPS.length - 1);
  const low = Math.floor(scaled);
  const high = Math.min(STOPS.length - 1, low + 1);
  const k = scaled - low;
  const parse = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  const a = parse(STOPS[low]);
  const b = parse(STOPS[high]);
  return `#${a.map((value, channel) => Math.round(value + (b[channel] - value) * k).toString(16).padStart(2, "0")).join("")}`;
}

/** Steps the hero hops from one stone to another (both included), one stone at a time. */
export function trailHops(from: number, to: number): number[] {
  if (from === to) return [];
  const direction = to > from ? 1 : -1;
  const hops: number[] = [];
  for (let index = from + direction; direction > 0 ? index <= to : index >= to; index += direction) hops.push(index);
  return hops;
}

export const TRAIL_SEEN_KEY = "oa.trail.seen";

const TEXT = {
  ru: {
    title: "Тропа роста",
    stepOf: "Шаг {n} из {m}",
    allDone: "Путь пройден",
    hint: "Тапни по светящемуся камню, и герой прыгнет туда. Текущий камень открывает задание.",
    done: "Шаг {n} · пройден",
    current: "Шаг {n} · сейчас",
    ahead: "Шаг {n} · впереди",
    aheadNote: "Откроется, когда пройдёшь шаг {n}.",
    reward: "+{amount} в ядро",
    walletReward: "+{amount} в кошелёк",
    open: "Открыть задание",
    goHere: "Прыгнуть сюда",
    gate: "Врата · уровень {n}",
    gateNote: "Пройдено {done} из {total} шагов. Каждый шаг растит ядро и приближает следующий уровень.",
    gateDone: "Все шаги пройдены. Дальше новые задания на «Тропах».",
    toCurrent: "К текущему шагу",
    close: "Закрыть",
    noGl: "Этот телефон не показывает 3D. Тропа есть на карте «Пути».",
    open3d: "Тропа роста"
  },
  en: {
    title: "Growth trail",
    stepOf: "Step {n} of {m}",
    allDone: "Path complete",
    hint: "Tap a glowing stone and the hero jumps there. The current stone opens the task.",
    done: "Step {n} · done",
    current: "Step {n} · now",
    ahead: "Step {n} · ahead",
    aheadNote: "Opens after step {n}.",
    reward: "+{amount} to Core",
    walletReward: "+{amount} to Wallet",
    open: "Open the task",
    goHere: "Jump here",
    gate: "Gate · level {n}",
    gateNote: "{done} of {total} steps done. Every step grows your Core and brings the next level closer.",
    gateDone: "All steps done. New tasks wait on «Trails».",
    toCurrent: "To the current step",
    close: "Close",
    noGl: "This phone can't show 3D. The trail is on the Path map.",
    open3d: "Growth trail"
  }
} as const;

export type TrailTextKey = keyof (typeof TEXT)["ru"];

export function trailUi(key: TrailTextKey, locale: string, values: Record<string, string | number> = {}): string {
  const table = locale === "ru" ? TEXT.ru : TEXT.en;
  return Object.entries(values).reduce<string>((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), table[key]);
}
