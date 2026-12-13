"use client";

import { Lock, X } from "lucide-react";
import { useState } from "react";
import { TRAIL_ITEMS, itemName, itemsOfSlot, lockedAtLevel, type TrailForage, type TrailItem, type TrailPack as PackState } from "@/lib/trailPack";
import { trailUi, type TrailTextKey } from "@/lib/trailScene";

type Tab = "hand" | "wear";

/**
 * The backpack of «Тропа роста» (lib/trailPack.ts): a panel over the bottom of the scene while the hero stands close above it.
 * Two tabs: what to take in the hand, and clothes (hat and top). A thing that was found is shown by its own picture (drawn
 * once by components/trail/trailItems.ts, a plain emoji where the device cannot) and can be put on or taken in the hand;
 * a thing not found yet is a «?». Nothing here is worth money: it is only how the hero looks.
 */
export default function TrailPack({ locale, pack, level, fresh, icons, traveler, onTraveler, forage, onToggle, onTakeOff, onClose }: {
  locale: string;
  pack: PackState;
  /** The Core level of the mountain: what its chests and steps can still give. */
  level: number;
  /** Things found since the backpack was last opened: marked as new. */
  fresh: ReadonlySet<string>;
  /** Pictures of the found things by key (data URLs). */
  icons: Readonly<Record<string, string>>;
  /** The hero is the skinned «Путешественник». */
  traveler: boolean;
  forage: TrailForage;
  onTraveler: () => void;
  onToggle: (key: string) => void;
  onTakeOff: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("hand");
  const ui = (key: TrailTextKey, values?: Record<string, string | number>) => trailUi(key, locale, values);
  const items: TrailItem[] = tab === "hand" ? itemsOfSlot("hand") : [...itemsOfSlot("hat"), ...itemsOfSlot("top")];
  const wearing = pack.hand !== null || pack.top !== null || pack.hat !== null;
  const locked = lockedAtLevel(level);
  return (
    <section className="trail-pack" role="dialog" aria-label={ui("pack")}>
      <header className="trail-pack-head">
        <div>
          <strong>{ui("pack")}</strong>
          <span>{ui("packCount", { n: pack.found.length, m: TRAIL_ITEMS.length })}</span>
        </div>
        <button type="button" className="trail-pack-x" aria-label={ui("close")} onClick={onClose}><X size={18} /></button>
      </header>
      <div className="trail-pack-tabs" role="tablist">
        {(["hand", "wear"] as const).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => setTab(key)}>
            {ui(key === "hand" ? "packTabHand" : "packTabWear")}
          </button>
        ))}
      </div>
      <div className="trail-pack-grid" role="group" aria-label={ui("packTip")}>
        {tab === "hand" && forage.mushrooms > 0 ? (
          <div className="trail-pack-tile is-count" role="img" aria-label={`${ui("mushroomsName")}: ${forage.mushrooms}`}>
            <span className="trail-pack-pic" aria-hidden="true">🍄</span>
            <span className="trail-pack-name">{ui("mushroomsName")}</span>
            <i className="trail-pack-mark is-count" aria-hidden="true">{forage.mushrooms}</i>
          </div>
        ) : null}
        {tab === "hand" && forage.fish > 0 ? (
          <div className="trail-pack-tile is-count" role="img" aria-label={`${ui("fishName")}: ${forage.fish}`}>
            <span className="trail-pack-pic" aria-hidden="true">🐟</span>
            <span className="trail-pack-name">{ui("fishName")}</span>
            <i className="trail-pack-mark is-count" aria-hidden="true">{forage.fish}</i>
          </div>
        ) : null}
        {items.map((item) => {
          const found = pack.found.includes(item.key);
          const on = pack[item.slot] === item.key;
          const name = itemName(item, locale);
          const picture = icons[item.key];
          return (
            <button
              key={item.key}
              type="button"
              className={`trail-pack-tile${on ? " is-on" : ""}${fresh.has(item.key) ? " is-new" : ""}${found ? "" : " is-unknown"}`}
              disabled={!found}
              aria-pressed={found ? on : undefined}
              aria-label={found ? name : ui("packUnknown")}
              onClick={() => onToggle(item.key)}
            >
              <span className="trail-pack-pic" aria-hidden="true">
                {!found ? "?" : picture ? <span className="trail-pack-img" style={{ backgroundImage: `url("${picture}")` }} /> : item.emoji}
              </span>
              <span className="trail-pack-name">{found ? name : item.minLevel > level ? <Lock size={11} aria-hidden="true" /> : "???"}</span>
              {on ? <i className="trail-pack-mark" aria-hidden="true">✓</i> : null}
            </button>
          );
        })}
      </div>
      <footer className="trail-pack-foot">
        <p>{pack.found.length === 0 ? ui("packEmpty") : pack.found.length >= TRAIL_ITEMS.length - locked && locked > 0 ? ui("packMore") : ""}</p>
        <button type="button" className={traveler ? "is-on" : undefined} aria-pressed={traveler} onClick={onTraveler}>{ui("heroTraveler")}</button>
        <button type="button" disabled={!wearing} onClick={onTakeOff}>{ui("packOff")}</button>
      </footer>
    </section>
  );
}
