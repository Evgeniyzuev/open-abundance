/**
 * «Ядро в 3D» (components/CoreScene3D.tsx): how the Core looks for a level, how fast its energy flows for a
 * balance, and how heavy the scene may be on this device. Pure so tests can import it.
 */

export type CoreSceneQuality = { tier: "low" | "mid" | "high"; steps: number; particles: number; dust: number; stars: number; pixelRatio: number; energyScale: number };

export function coreSceneQuality(input: { cores: number; memory: number; saveData: boolean; reduced: boolean; width: number }): CoreSceneQuality {
  if (input.saveData || input.reduced || input.cores <= 4 || input.memory <= 3) {
    return { tier: "low", steps: 10, particles: 160, dust: 220, stars: 250, pixelRatio: 1.25, energyScale: 0.6 };
  }
  if (input.cores <= 6 || input.memory <= 4) {
    return { tier: "mid", steps: 16, particles: 320, dust: 450, stars: 500, pixelRatio: 1.75, energyScale: 0.85 };
  }
  return { tier: "high", steps: 24, particles: 500, dust: 700, stars: 800, pixelRatio: 2, energyScale: 1 };
}

// Cool and warm halves of the nebula inside the glass sphere: from an amber spark to a blue-white star.
const LOOKS: Array<{ upTo: number; cool: string; warm: string }> = [
  { upTo: 2, cool: "#4a6fd8", warm: "#ffb85c" },
  { upTo: 6, cool: "#3f86e8", warm: "#ffc56b" },
  { upTo: 11, cool: "#39a0ff", warm: "#ffd27a" },
  { upTo: 16, cool: "#6a7dff", warm: "#ffd9a0" },
  { upTo: 99, cool: "#4fc3ff", warm: "#fff0c2" }
];

/** The glass Core for a level: it grows, its nebula gets brighter and denser, and orbits are added. */
export function coreSceneLook(level: number): { size: number; color: string; warm: string; energy: number; density: number; rings: number } {
  const safe = Math.max(0, Math.min(40, Math.floor(Number(level) || 0)));
  const look = LOOKS.find((item) => safe <= item.upTo) ?? LOOKS[LOOKS.length - 1];
  const k = Math.min(1, safe / 20);
  return {
    size: 0.95 + 0.25 * k,
    color: look.cool,
    warm: look.warm,
    energy: 0.65 + 0.55 * k,
    density: 0.7 + 0.6 * k,
    rings: safe >= 12 ? 3 : safe >= 5 ? 2 : 1
  };
}

/** Energy particles a second for a Core balance: log-scaled so $1 still flows and $1M does not flood the phone. */
export function energyRate(balance: number): number {
  const perDay = Math.max(0, Number(balance) || 0) * 0.000633;
  if (perDay <= 0) return 3;
  return Math.max(3, Math.min(90, 12 + 14 * Math.log10(perDay * 100)));
}
