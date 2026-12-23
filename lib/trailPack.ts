/**
 * The backpack of «Тропа роста» (components/TrailScene3D.tsx, docs/IMMERSIVE_SCENES_PLAN.md scene 1): things the hero finds on
 * the steps of the mountain and in its chests, and wears or holds in the hand. Cosmetic only: nothing here is worth money,
 * gives Core or changes what a task pays. Pure, so scripts/verify-trail-pack.mjs runs it directly.
 *
 * - Every item has a slot (hand, top, hat) and the level from which it can be found: the first levels give the simple things,
 *   later ones the rarer ones. More items later is one more record here and one more builder in components/trail/trailItems.ts.
 * - A mountain has two places to look on every step: something lying on the ground and the chest. Which item lies where is
 *   decided from the person's id, so it is the same every time the scene opens, and a place gives its item only once.
 * - The backpack lives on this device (`oa.trail.pack:<userId>`). Seeing it on another device would need a table on the server.
 */

import { mulberry32 } from "./trailScene.ts";

export type TrailSlot = "hand" | "top" | "hat";

export type TrailItem = {
  key: string;
  slot: TrailSlot;
  /** The first Core level whose mountain has it. */
  minLevel: number;
  ru: string;
  en: string;
  /** A plain picture for places that cannot draw the 3D one. */
  emoji: string;
  /** A hat that covers the hair. */
  coversHair?: boolean;
};

export const TRAIL_ITEMS = [
  { key: "stick", slot: "hand", minLevel: 0, ru: "Палка", en: "Walking stick", emoji: "🪵" },
  { key: "apple", slot: "hand", minLevel: 0, ru: "Яблоко", en: "Apple", emoji: "🍎" },
  { key: "tee", slot: "top", minLevel: 0, ru: "Тельняшка", en: "Striped tee", emoji: "👕" },
  { key: "cap", slot: "hat", minLevel: 0, ru: "Кепка", en: "Cap", emoji: "🧢", coversHair: true },
  { key: "ball", slot: "hand", minLevel: 1, ru: "Мяч", en: "Ball", emoji: "⚽" },
  { key: "icecream", slot: "hand", minLevel: 1, ru: "Мороженое", en: "Ice cream", emoji: "🍦" },
  { key: "flower", slot: "hand", minLevel: 1, ru: "Ромашка", en: "Daisy", emoji: "🌼" },
  { key: "beanie", slot: "hat", minLevel: 1, ru: "Шапка с помпоном", en: "Pompom beanie", emoji: "🧣", coversHair: true },
  { key: "umbrella", slot: "hand", minLevel: 2, ru: "Зонт", en: "Umbrella", emoji: "☂️" },
  { key: "lantern", slot: "hand", minLevel: 2, ru: "Фонарь", en: "Lantern", emoji: "🏮" },
  { key: "book", slot: "hand", minLevel: 2, ru: "Книга", en: "Book", emoji: "📖" },
  { key: "jacket", slot: "top", minLevel: 2, ru: "Красная куртка", en: "Red jacket", emoji: "🧥" },
  { key: "panama", slot: "hat", minLevel: 2, ru: "Соломенная шляпа", en: "Straw hat", emoji: "👒", coversHair: true },
  { key: "rod", slot: "hand", minLevel: 3, ru: "Удочка", en: "Fishing rod", emoji: "🎣" },
  { key: "hoodie", slot: "top", minLevel: 3, ru: "Зелёная толстовка", en: "Green hoodie", emoji: "🧶" },
  { key: "headphones", slot: "hat", minLevel: 3, ru: "Наушники", en: "Headphones", emoji: "🎧" },
  { key: "flute", slot: "hand", minLevel: 4, ru: "Флейта", en: "Flute", emoji: "🎶" },
  { key: "sword", slot: "hand", minLevel: 4, ru: "Деревянный меч", en: "Wooden sword", emoji: "🗡️" },
  { key: "ukulele", slot: "hand", minLevel: 5, ru: "Укулеле", en: "Ukulele", emoji: "🎸" },
  { key: "raincoat", slot: "top", minLevel: 5, ru: "Жёлтый дождевик", en: "Yellow raincoat", emoji: "🌧️" },
  { key: "shirt", slot: "top", minLevel: 6, ru: "Фиолетовая рубашка", en: "Purple shirt", emoji: "👔" },
  { key: "wizard", slot: "hat", minLevel: 6, ru: "Колпак мага", en: "Wizard hat", emoji: "🧙", coversHair: true },
  { key: "crown", slot: "hat", minLevel: 7, ru: "Корона", en: "Crown", emoji: "👑" }
] as const satisfies readonly TrailItem[];

export type TrailItemKey = (typeof TRAIL_ITEMS)[number]["key"];

const ITEM_BY_KEY = new Map<string, TrailItem>(TRAIL_ITEMS.map((item) => [item.key, item]));
export const trailItem = (key: string | null | undefined): TrailItem | null => (key ? ITEM_BY_KEY.get(key) ?? null : null);
export const itemsOfSlot = (slot: TrailSlot): TrailItem[] => TRAIL_ITEMS.filter((item) => item.slot === slot);
export const itemName = (item: TrailItem, locale: string): string => (locale === "ru" ? item.ru : item.en);

/** What the hero holds and wears. */
export type TrailLoadout = { hand: string | null; top: string | null; hat: string | null };

export type TrailPack = TrailLoadout & {
  /** Items found so far, in the order they were found. */
  found: string[];
  /** Places already emptied (`TrailFind.id`). */
  opened: string[];
  /** Found items the person has already looked at in the backpack. */
  seen: string[];
};

export const emptyPack = (): TrailPack => ({ found: [], opened: [], seen: [], hand: null, top: null, hat: null });

export const trailPackKey = (userId: string | null | undefined) => `oa.trail.pack:${userId ?? "guest"}`;

/** A pack from what the device stored: whatever is broken or unknown is dropped, so a bad record never breaks the scene. */
export function parseTrailPack(raw: string | null): TrailPack {
  if (!raw) return emptyPack();
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof TrailPack, unknown>> | null;
    if (!data || typeof data !== "object") return emptyPack();
    const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []);
    const found = [...new Set(strings(data.found))].filter((key) => ITEM_BY_KEY.has(key));
    const worn = (slot: TrailSlot): string | null => {
      const key = data[slot];
      return typeof key === "string" && found.includes(key) && ITEM_BY_KEY.get(key)?.slot === slot ? key : null;
    };
    return {
      found,
      opened: [...new Set(strings(data.opened))].slice(0, 400),
      seen: [...new Set(strings(data.seen))].filter((key) => found.includes(key)),
      hand: worn("hand"),
      top: worn("top"),
      hat: worn("hat")
    };
  } catch {
    return emptyPack();
  }
}

export const serializeTrailPack = (pack: TrailPack): string => JSON.stringify(pack);

export const loadoutOf = (pack: TrailPack): TrailLoadout => ({ hand: pack.hand, top: pack.top, hat: pack.hat });

/** Puts an item on (or in the hand), or takes it off when it is already there. An item not found yet does nothing. */
export function equipItem(pack: TrailPack, key: string): TrailPack {
  const item = ITEM_BY_KEY.get(key);
  if (!item || !pack.found.includes(key)) return pack;
  return { ...pack, [item.slot]: pack[item.slot] === key ? null : key };
}

export const takeOffAll = (pack: TrailPack): TrailPack => ({ ...pack, hand: null, top: null, hat: null });

/** Everything found counts as looked at (the backpack was opened). */
export function markSeen(pack: TrailPack): TrailPack {
  return pack.seen.length === pack.found.length ? pack : { ...pack, seen: [...pack.found] };
}

export const unseenCount = (pack: TrailPack): number => pack.found.filter((key) => !pack.seen.includes(key)).length;

/** Where something can be found on a mountain: lying on a step, or in the chest of that step. */
export type TrailFind = { id: string; item: string; tier: number; kind: "loose" | "chest" | "glade" };

/**
 * The side glade: with a sphere (the main wish from the life path, or "general" without it) every terrace has a clearing off the
 * road (a glowing ring with flowers) whose find belongs to that sphere. Cosmetic like the rest of the backpack.
 */
export const GLADE_THEMES: Record<string, string[]> = {
  health: ["ball", "apple", "sword", "tee", "umbrella"],
  relations: ["flower", "icecream", "flute", "ukulele", "lantern"],
  money: ["crown", "jacket", "shirt", "lantern", "panama"],
  career: ["shirt", "book", "headphones", "jacket", "cap"],
  learning: ["book", "wizard", "lantern", "headphones", "flute"],
  business: ["jacket", "lantern", "headphones", "shirt", "panama"],
  experience: ["rod", "umbrella", "panama", "raincoat", "stick", "lantern"],
  purchases: ["tee", "cap", "hoodie", "beanie", "icecream"],
  /** Without the life path the scene asks for this one: a cheerful mix, so every person has glades from the first opening. */
  general: ["flower", "apple", "stick", "cap", "icecream", "book"]
};

/** A stable number from text: the same person always gets the same order. */
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The finds of a mountain, for the person's pack: which still-unfound item lies in which still-unopened place. */
export function planFinds(input: { userId: string | null | undefined; level: number; count: number; pack: TrailPack; /** Sphere of the main wish (a key of GLADE_THEMES): the side glades appear and give its things. */ sphere?: string | null }): TrailFind[] {
  const owner = input.userId ?? "guest";
  const level = Math.max(0, Math.floor(Number.isFinite(input.level) ? input.level : 0));
  const count = Math.max(1, Math.floor(Number.isFinite(input.count) ? input.count : 1));
  const found = new Set(input.pack.found);
  const opened = new Set(input.pack.opened);
  // What can be found here: the simple things first, the order inside a level is the person's own.
  const pool = TRAIL_ITEMS.filter((item) => item.minLevel <= level && !found.has(item.key))
    .map((item) => ({ item, order: hashSeed(`${owner}|item|${item.key}`) }))
    .sort((a, b) => a.item.minLevel - b.item.minLevel || a.order - b.order)
    .map(({ item }) => item);
  // Where: two places on every step, in an order of the person's own. A place that is empty stays empty.
  const places: TrailFind[] = [];
  for (let tier = 0; tier < count; tier += 1) {
    for (const kind of ["loose", "chest"] as const) {
      const id = `L${level}:${tier}:${kind}`;
      if (!opened.has(id)) places.push({ id, item: "", tier, kind });
    }
  }
  const theme = input.sphere ? GLADE_THEMES[input.sphere] : undefined;
  if (theme) {
    for (let tier = 0; tier < count; tier += 1) {
      const id = `L${level}:${tier}:glade`;
      if (!opened.has(id)) places.push({ id, item: "", tier, kind: "glade" });
    }
  }
  places.sort((a, b) => hashSeed(`${owner}|place|${a.id}`) - hashSeed(`${owner}|place|${b.id}`));
  if (!theme) return places.slice(0, pool.length).map((place, index) => ({ ...place, item: pool[index].key }));
  // A glade gives a thing of the wish's sphere; the ordinary places keep the other things first, so the glades are not robbed.
  const rest = [...pool];
  const take = (wantTheme: boolean): TrailItem | null => {
    const at = rest.findIndex((item) => theme.includes(item.key) === wantTheme);
    if (at >= 0) return rest.splice(at, 1)[0];
    return rest.length ? rest.splice(0, 1)[0] : null;
  };
  const out: TrailFind[] = [];
  for (const place of places) {
    const item = place.kind === "glade" ? (rest.find((entry) => theme.includes(entry.key)) ? take(true) : null) : take(false);
    if (item) out.push({ ...place, item: item.key });
  }
  return out;
}

/** The pack after the hero took what lies in a place. */
export function collectFind(pack: TrailPack, find: TrailFind): TrailPack {
  if (!ITEM_BY_KEY.has(find.item)) return pack;
  return {
    ...pack,
    found: pack.found.includes(find.item) ? pack.found : [...pack.found, find.item],
    opened: pack.opened.includes(find.id) ? pack.opened : [...pack.opened, find.id]
  };
}

/** A place on the mountain: a spot on the terrace for something lying on the ground, always the same one for the same place. */
export function lootRng(find: TrailFind): () => number {
  return mulberry32(hashSeed(`spot|${find.id}`));
}

/** Items of the catalog that the mountain of this level cannot give yet (they come with higher levels). */
export const lockedAtLevel = (level: number): number => TRAIL_ITEMS.filter((item) => item.minLevel > level).length;

/** Gathered on the trail: mushroom places already emptied (so none comes back) and the two counters. Device only. */
export type TrailForage = { taken: string[]; mushrooms: number; fish: number };
export const EMPTY_FORAGE: TrailForage = { taken: [], mushrooms: 0, fish: 0 };

export function parseForage(raw: string | null): TrailForage {
  try {
    const data = JSON.parse(raw ?? "null") as Partial<TrailForage> | null;
    if (!data || !Array.isArray(data.taken)) return EMPTY_FORAGE;
    const count = (value: unknown) => (typeof value === "number" && value > 0 ? Math.floor(value) : 0);
    return { taken: data.taken.filter((id): id is string => typeof id === "string" && id.startsWith("M")).slice(-3000), mushrooms: count(data.mushrooms), fish: count(data.fish) };
  } catch {
    return EMPTY_FORAGE;
  }
}

export const pickMushroom = (forage: TrailForage, id: string): TrailForage =>
  forage.taken.includes(id) ? forage : { ...forage, taken: [...forage.taken, id].slice(-3000), mushrooms: forage.mushrooms + 1 };

export const catchFish = (forage: TrailForage): TrailForage => ({ ...forage, fish: forage.fish + 1 });

/** The fishing rod is always in the backpack: it does not have to be found. */
export function withRod(pack: TrailPack): TrailPack {
  return pack.found.includes("rod") ? pack : { ...pack, found: ["rod", ...pack.found], seen: [...pack.seen, "rod"] };
}
