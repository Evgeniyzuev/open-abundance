"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { padNeed, parseTrailSeen, trailMoney, trailNews, trailProgress, trailSeenKey, trailUi } from "@/lib/trailScene";

/** At most this many steps are drawn; a higher level draws them closer together (the person's step keeps its place). */
const DRAWN_MAX = 12;

/** The mountain of the current level in miniature: its steps, the person's step lit, a hero on it and the gate on top. */
function MiniMountain({ count, step }: { count: number; step: number }) {
  const drawn = Math.min(count, DRAWN_MAX);
  const home = count <= DRAWN_MAX ? step : Math.round((step / Math.max(1, count - 1)) * (drawn - 1));
  const height = Math.min(8.5, 50 / drawn);
  const base = 74;
  const slabs = Array.from({ length: drawn }, (_, index) => {
    const width = 74 - (index / Math.max(1, drawn)) * 34;
    return { index, width, x: 66 - width / 2, y: base - (index + 1) * height };
  });
  const top = slabs[slabs.length - 1];
  const hero = slabs[home];
  return (
    <svg className="trail-entry-mountain" viewBox="0 0 132 84" aria-hidden="true" focusable="false">
      <ellipse className="trail-entry-cloud trail-entry-cloud--a" cx="22" cy="14" rx="14" ry="4.4" fill="#fff" opacity="0.5" />
      <ellipse className="trail-entry-cloud trail-entry-cloud--b" cx="112" cy="26" rx="11" ry="3.6" fill="#fff" opacity="0.42" />
      <path d="M26 74 L106 74 L98 82 L34 82 Z" fill="#6a5f93" opacity="0.55" />
      {slabs.map((slab) => (
        <g key={slab.index}>
          <rect x={slab.x} y={slab.y} width={slab.width} height={height + 1.5} rx="2.4" fill={slab.index > home ? "#8d9cc9" : "#8c6f55"} />
          <rect x={slab.x - 1} y={slab.y - 2.6} width={slab.width + 2} height="4.4" rx="2.2" fill={slab.index === home ? "#ffd66b" : slab.index > home ? "#b9c7ee" : "#7ed36b"} />
        </g>
      ))}
      <g transform={`translate(${66 - 7} ${top.y - 16})`}>
        <path d="M1 16 V6 A6 6 0 0 1 13 6 V16" fill="none" stroke="#ffd66b" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M4.5 16 V7 A2.5 2.5 0 0 1 9.5 7 V16 Z" fill="#fff6d0" opacity="0.85" />
      </g>
      <g transform={`translate(${66 + (home % 2 ? 9 : -9)} ${hero.y - 2.6})`}>
        <g className="trail-entry-hero">
          <circle r="7.5" cy="-4" fill="#ffd66b" opacity="0.3" />
          <rect x="-2.4" y="-6.4" width="4.8" height="6" rx="2" fill="#2f4fd8" />
          <circle cy="-9" r="2.9" fill="#ffe0bd" />
        </g>
      </g>
    </svg>
  );
}

/**
 * A bright entry to «Тропа роста» for the tasks page (the same trail opens from Home): the mountain of the person's current
 * level in miniature, the step they stand on and where the next one begins. A gold badge says when a new step or a new
 * level opened since the last visit. Reads only the Core level and balance, so it costs no request.
 */
export default function TrailEntryCard({ level, balance, userId, locale, busy = false, onOpen }: {
  level: number;
  balance: number;
  userId: string | null;
  locale: string;
  /** The trail is being opened. */
  busy?: boolean;
  onOpen: () => void;
}) {
  const progress = trailProgress({ level, balance });
  const { plan, step } = progress;
  const [news, setNews] = useState<"level" | "step" | null>(null);

  useEffect(() => {
    try {
      setNews(trailNews(parseTrailSeen(window.localStorage.getItem(trailSeenKey(userId))), plan.level, step));
    } catch {
      setNews(null);
    }
  }, [userId, plan.level, step]);

  const have = trailMoney(balance, "down");
  const need = trailMoney(padNeed(plan, step), "up");
  const sub = plan.top ? trailUi("coreMax", locale, { have })
    : progress.toGate ? trailUi("entrySubGate", locale, { have, n: plan.level + 1, need })
      : trailUi("entrySub", locale, { have, need });

  return (
    <button type="button" className={`trail-entry${news ? " has-news" : ""}`} disabled={busy} onClick={onOpen}>
      <span className="trail-entry-art"><MiniMountain count={plan.count} step={step} /></span>
      <span className="trail-entry-body">
        <span className="trail-entry-eyebrow">{trailUi("entryEyebrow", locale)}</span>
        <strong>{trailUi("entryLine", locale, { n: plan.level, k: step + 1, m: plan.count })}</strong>
        <small>{sub}</small>
        {news ? <span className="trail-entry-news">{trailUi(news === "level" ? "entryNewLevel" : "entryNewStep", locale)}</span> : null}
      </span>
      <span className="trail-entry-go" aria-hidden="true"><span className="trail-entry-go-text">{busy ? trailUi("entryLoading", locale) : trailUi("entryGo", locale)}</span><ArrowRight size={16} /></span>
    </button>
  );
}
