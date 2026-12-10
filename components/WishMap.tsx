"use client";

import { useState } from "react";
import { DREAM_SPHERES, roundUi, SPHERE_LOOK, wishMapPoint, type DreamSphere } from "@/lib/dreamRounds";

export type WishMapStar = { id: string; title: string; sphere: DreamSphere; level: number; price: number | null; fresh?: boolean };

const SIZE = 320;
const RINGS = [5, 10, 15, 20];

/**
 * «Карта желаний»: the person's wishes as stars. Sector = life sphere, distance from the centre = the level at
 * which Core income covers the wish. The centre is «ты» with the current level; new stars of this round glow.
 */
export default function WishMap({ stars, userLevel, locale, burst = [], stepFor, onStep }: { stars: WishMapStar[]; userLevel: number; locale: string; burst?: string[]; stepFor?: (star: WishMapStar) => string; onStep?: (star: WishMapStar, step: string) => void }) {
  const [picked, setPicked] = useState<WishMapStar | null>(() => stars.find((star) => burst.includes(star.id)) ?? null);
  const ringRadius = (level: number) => (SIZE / 2) * (0.2 + 0.72 * Math.min(1, level / 20));
  const nearest = [...stars].filter((star) => star.level > userLevel).sort((a, b) => a.level - b.level)[0] ?? null;
  const shown = picked ?? nearest;

  return (
    <div className="wish-map">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={roundUi("map", locale)}>
        <defs>
          <radialGradient id="wish-map-sky" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3a2560" />
            <stop offset="100%" stopColor="#120c1d" />
          </radialGradient>
        </defs>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - 1} fill="url(#wish-map-sky)" />
        {DREAM_SPHERES.map((sphere, index) => {
          const angle = (index / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
          const mid = ((index + 0.5) / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <g key={sphere}>
              <line x1={SIZE / 2} y1={SIZE / 2} x2={SIZE / 2 + Math.cos(angle) * (SIZE / 2 - 2)} y2={SIZE / 2 + Math.sin(angle) * (SIZE / 2 - 2)} stroke="rgba(255,255,255,0.06)" />
              <text x={SIZE / 2 + Math.cos(mid) * (SIZE / 2 - 16)} y={SIZE / 2 + Math.sin(mid) * (SIZE / 2 - 16) + 5} textAnchor="middle" fontSize="14">{SPHERE_LOOK[sphere].emoji}</text>
            </g>
          );
        })}
        {RINGS.map((level) => (
          <g key={level}>
            <circle cx={SIZE / 2} cy={SIZE / 2} r={ringRadius(level)} fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="2 4" />
            <text x={SIZE / 2 + 3} y={SIZE / 2 - ringRadius(level) + 11} fontSize="9" fill="rgba(255,255,255,0.45)">{level}</text>
          </g>
        ))}
        <circle cx={SIZE / 2} cy={SIZE / 2} r={ringRadius(Math.max(0, userLevel))} fill="rgba(255,210,122,0.08)" stroke="#ffd27a" strokeWidth="1.2" />
        {stars.map((star, index) => {
          const point = wishMapPoint(star.sphere, star.level, index, SIZE);
          const color = SPHERE_LOOK[star.sphere].color;
          const active = shown?.id === star.id;
          const bursting = burst.includes(star.id);
          return (
            <g key={star.id} className={bursting ? "wish-map-burst" : star.fresh ? "wish-map-fresh" : undefined} onClick={() => setPicked(star)} style={{ cursor: "pointer" }}>
              <circle cx={point.x} cy={point.y} r={16} fill="transparent" />
              {bursting ? <circle className="wish-map-ring" cx={point.x} cy={point.y} r={14} fill="none" stroke="#ffd27a" strokeWidth={2} /> : null}
              {star.fresh || active ? <circle cx={point.x} cy={point.y} r={active ? 11 : 9} fill={color} opacity={0.25} /> : null}
              <circle cx={point.x} cy={point.y} r={star.level <= userLevel ? 6 : 4.5} fill={star.level <= userLevel ? "#ffd27a" : color} stroke="#fff" strokeWidth={active ? 1.6 : 0.6} />
            </g>
          );
        })}
        <circle cx={SIZE / 2} cy={SIZE / 2} r={20} fill="#ffd27a" />
        <text x={SIZE / 2} y={SIZE / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="900" fill="#2a1a3a">{roundUi("mapYou", locale, { n: userLevel })}</text>
      </svg>
      {stars.length === 0 ? <p className="wish-map-note">{roundUi("mapEmpty", locale)}</p> : shown ? (
        <p className="wish-map-note">
          <b>{SPHERE_LOOK[shown.sphere].emoji} {shown.title}</b>
          <span>{shown.level > 0 ? (locale === "ru" ? `уровень ${shown.level}` : `level ${shown.level}`) : locale === "ru" ? "открыто сразу" : "open now"}</span>
          {stepFor && onStep ? (
            <>
              <em>{roundUi("stepLabel", locale)}: {stepFor(shown)}</em>
              <button type="button" className="wish-map-step" onClick={() => onStep(shown, stepFor(shown))}>{roundUi("stepToday", locale)}</button>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
