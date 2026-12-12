import { normalizeDreamAi, type DreamAiCard } from "./dreamRounds.ts";

const pending = new Map<string, Promise<DreamAiCard[]>>();

/** The server enforces the per-account UTC quota. This device reuses its own response. */
export async function dailyDreamIdeas(userId: string, locale: string, load: () => Promise<unknown>, now = new Date()): Promise<DreamAiCard[]> {
  const day = now.toISOString().slice(0, 10);
  const key = `oa.freeDreams.${userId}`;
  const requestKey = `${key}.${day}.${locale}`;
  try {
    const cached = JSON.parse(localStorage.getItem(key) ?? "null");
    if (cached?.day === day) return cached.locale === locale ? normalizeDreamAi(cached, 10)?.cards ?? [] : [];
  } catch { /* Storage may be disabled. */ }
  const existing = pending.get(requestKey);
  if (existing) return existing;
  const request = load().then((data) => normalizeDreamAi(data, 10)?.cards ?? []).catch(() => []).then((cards) => {
    try { localStorage.setItem(key, JSON.stringify({ day, locale, cards })); } catch { /* Server quota still applies. */ }
    return cards;
  }).finally(() => pending.delete(requestKey));
  pending.set(requestKey, request);
  return request;
}
