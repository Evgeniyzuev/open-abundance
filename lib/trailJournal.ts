// «Тропа роста»: the journal of meetings. A creature of the trail shows itself from afar only as a silhouette; when the hero comes
// close it is met once and goes into the journal (15 kinds: 3 species of the little slimes × 5 places of the mountain).
// Cosmetic: nothing is paid or opened by it. Pure and tested in test:trail-scene.

export const SLIME_SPECIES = ["sprout", "horns", "ears"] as const;
export const TRAIL_PLACES = ["meadow", "grove", "highland", "crystal", "summit"] as const;

export type Journal = { met: string[] };
export const EMPTY_JOURNAL: Journal = { met: [] };

export const creatureId = (species: number, place: string): string => `${SLIME_SPECIES[Math.max(0, Math.min(2, Math.floor(species) || 0))]}-${place}`;
export const CREATURE_IDS: string[] = SLIME_SPECIES.flatMap((species) => TRAIL_PLACES.map((place) => `${species}-${place}`));

const NAMES = {
  ru: {
    species: { sprout: "росток", horns: "рогатик", ears: "ушастик" },
    place: { meadow: "луговой", grove: "рощинский", highland: "горный", crystal: "кристальный", summit: "вершинный" }
  },
  en: {
    species: { sprout: "sprout", horns: "hornie", ears: "earie" },
    place: { meadow: "meadow", grove: "grove", highland: "highland", crystal: "crystal", summit: "summit" }
  }
} as const;

export function creatureName(id: string, locale: string): string {
  const [species, place] = id.split("-");
  const names = locale === "ru" ? NAMES.ru : NAMES.en;
  const s = (names.species as Record<string, string>)[species];
  const p = (names.place as Record<string, string>)[place];
  if (!s || !p) return id;
  const text = locale === "ru" ? `${p} ${s}` : `${p} ${s}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function parseJournal(raw: string | null | undefined): Journal {
  if (!raw) return EMPTY_JOURNAL;
  try {
    const value = JSON.parse(raw) as { met?: unknown };
    if (!Array.isArray(value?.met)) return EMPTY_JOURNAL;
    return { met: [...new Set(value.met.filter((id): id is string => typeof id === "string" && CREATURE_IDS.includes(id)))] };
  } catch {
    return EMPTY_JOURNAL;
  }
}

/** A meeting: new kinds go into the journal once. */
export function meet(journal: Journal, id: string): { next: Journal; isNew: boolean } {
  if (!CREATURE_IDS.includes(id) || journal.met.includes(id)) return { next: journal, isNew: false };
  return { next: { met: [...journal.met, id] }, isNew: true };
}
