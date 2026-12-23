// Browser side of lib/trailSync.ts: pulls the server copy into the device before the trail opens and pushes changes back
// a moment after they happen. Every failure is silent: the trail works from the device alone.
import { fetchWithSupabaseAuth } from "./supabaseAuthFetch";
import { parseForage, parseTrailPack, trailPackKey, serializeTrailPack } from "./trailPack";
import { parseJournal } from "./trailJournal";
import { cleanTrailState, mergeTrailState, sameTrailState, type TrailState } from "./trailSync";

const keys = (userId: string) => ({ pack: trailPackKey(userId), forage: `oa.trail.forage:${userId}`, journal: `oa.trail.journal:${userId}` });

export function readLocalTrailState(userId: string): TrailState {
  const k = keys(userId);
  const get = (key: string) => { try { return window.localStorage.getItem(key); } catch { return null; } };
  return { pack: parseTrailPack(get(k.pack)), forage: parseForage(get(k.forage)), journal: parseJournal(get(k.journal)) };
}

function writeLocalTrailState(userId: string, state: TrailState) {
  const k = keys(userId);
  try {
    window.localStorage.setItem(k.pack, serializeTrailPack(state.pack));
    window.localStorage.setItem(k.forage, JSON.stringify(state.forage));
    window.localStorage.setItem(k.journal, JSON.stringify(state.journal));
  } catch { /* storage off */ }
}

async function put(state: TrailState): Promise<void> {
  await fetchWithSupabaseAuth("/api/trail/state", {
    method: "PUT", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(state)
  }, { authRequired: true });
}

/** Joins the server copy into the device (before the scene reads it). Resolves in any case. */
export async function pullTrailState(userId: string): Promise<void> {
  try {
    const response = await fetchWithSupabaseAuth("/api/trail/state", { cache: "no-store" }, { authRequired: true });
    if (!response.ok) return;
    const payload = (await response.json()) as { state?: unknown };
    const remote = cleanTrailState(payload.state);
    const local = readLocalTrailState(userId);
    if (!remote) { await put(local); return; }
    const merged = mergeTrailState(local, remote);
    if (!sameTrailState(merged, local)) writeLocalTrailState(userId, merged);
    if (!sameTrailState(merged, remote)) await put(merged);
  } catch { /* offline: the device copy is enough */ }
}

let timer: number | null = null;
/** Sends the device copy a little after the last change (several finds in a row make one request). */
export function schedulePushTrailState(userId: string | null | undefined): void {
  if (!userId || typeof window === "undefined") return;
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => { timer = null; void put(readLocalTrailState(userId)).catch(() => undefined); }, 2500);
}
