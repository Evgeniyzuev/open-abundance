// «Тропа роста»: the backpack, the journal of meetings and the forage counters are kept on the device and, when the person is
// signed in, copied to the server so they follow to another phone. The two copies are joined, never replaced: a thing found
// on either device stays found. Pure and tested in test:trail-scene.
import { emptyPack, parseTrailPack, type TrailForage, type TrailPack } from "./trailPack.ts";
import { parseForage } from "./trailPack.ts";
import { parseJournal, type Journal } from "./trailJournal.ts";

export type TrailState = { pack: TrailPack; journal: Journal; forage: TrailForage };

export const TRAIL_STATE_VERSION_KEY = "oa.trail.synced";

/** What the server (or a stored copy) sent, checked field by field; null when it is not a state at all. */
export function cleanTrailState(raw: unknown): TrailState | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as { pack?: unknown; journal?: unknown; forage?: unknown };
  return {
    pack: parseTrailPack(JSON.stringify(data.pack ?? null)),
    journal: parseJournal(JSON.stringify(data.journal ?? null)),
    forage: parseForage(JSON.stringify(data.forage ?? null))
  };
}

const union = (a: string[], b: string[], cap: number): string[] => [...new Set([...a, ...b])].slice(-cap);

/** Joins two copies: everything found, opened, met or taken on either one, the larger counters, the local clothes first. */
export function mergeTrailState(local: TrailState, remote: TrailState): TrailState {
  const found = union(local.pack.found, remote.pack.found, 60);
  const merged: TrailPack = {
    found,
    opened: union(local.pack.opened, remote.pack.opened, 400),
    seen: union(local.pack.seen, remote.pack.seen, 60).filter((key) => found.includes(key)),
    hand: local.pack.hand ?? remote.pack.hand,
    top: local.pack.top ?? remote.pack.top,
    hat: local.pack.hat ?? remote.pack.hat
  };
  return {
    pack: parseTrailPack(JSON.stringify(merged)),
    journal: { met: union(local.journal.met, remote.journal.met, 60) },
    forage: {
      taken: union(local.forage.taken, remote.forage.taken, 3000),
      mushrooms: Math.max(local.forage.mushrooms, remote.forage.mushrooms),
      fish: Math.max(local.forage.fish, remote.forage.fish)
    }
  };
}

export const sameTrailState = (a: TrailState, b: TrailState): boolean => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

const canonical = (state: TrailState) => ({
  found: [...state.pack.found].sort(), opened: [...state.pack.opened].sort(), seen: [...state.pack.seen].sort(),
  hand: state.pack.hand, top: state.pack.top, hat: state.pack.hat,
  met: [...state.journal.met].sort(), taken: [...state.forage.taken].sort(), mushrooms: state.forage.mushrooms, fish: state.forage.fish
});

export const EMPTY_TRAIL_STATE = (): TrailState => ({ pack: emptyPack(), journal: { met: [] }, forage: { taken: [], mushrooms: 0, fish: 0 } });
