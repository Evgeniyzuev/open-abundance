/**
 * «Ядро в 3D» (components/CoreScene3D.tsx): how the Core looks for a level, how fast its energy flows for a
 * balance, and how heavy the scene may be on this device. Pure so tests can import it.
 */

export type CoreSceneQuality = { tier: "low" | "mid" | "high"; detail: number; particles: number; dust: number; stars: number; pixelRatio: number; energyScale: number };

export function coreSceneQuality(input: { cores: number; memory: number; saveData: boolean; reduced: boolean; width: number }): CoreSceneQuality {
  if (input.saveData || input.reduced || input.cores <= 4 || input.memory <= 3) {
    return { tier: "low", detail: 20, particles: 160, dust: 220, stars: 250, pixelRatio: 1.25, energyScale: 0.6 };
  }
  if (input.cores <= 6 || input.memory <= 4) {
    return { tier: "mid", detail: 32, particles: 320, dust: 450, stars: 500, pixelRatio: 1.75, energyScale: 0.85 };
  }
  return { tier: "high", detail: 48, particles: 500, dust: 700, stars: 800, pixelRatio: 2, energyScale: 1 };
}

const LOOKS: Array<{ upTo: number; color: string; hot: string }> = [
  { upTo: 2, color: "#b4421c", hot: "#ffb15c" }, // a warm spark
  { upTo: 6, color: "#c86a12", hot: "#ffd27a" }, // a young sun
  { upTo: 11, color: "#d79a1e", hot: "#fff1b8" }, // a golden star
  { upTo: 16, color: "#7a5cff", hot: "#c2adff" }, // a violet giant
  { upTo: 99, color: "#3d8bff", hot: "#a8d8ff" } // a blue-white star
];

/** Size, colour, glow and turbulence of the Core: it grows with the level, but a newcomer still sees a living spark. */
export function coreSceneLook(level: number): { size: number; color: string; hot: string; glow: number; turbulence: number } {
  const safe = Math.max(0, Math.min(40, Math.floor(Number(level) || 0)));
  const look = LOOKS.find((item) => safe <= item.upTo) ?? LOOKS[LOOKS.length - 1];
  return {
    size: 0.7 + 0.4 * Math.min(1, safe / 20),
    color: look.color,
    hot: look.hot,
    glow: 0.75 + 0.15 * Math.min(1, safe / 15),
    turbulence: 0.7 + 0.4 * Math.min(1, safe / 20)
  };
}

/** Energy particles a second for a Core balance: log-scaled so $1 still flows and $1M does not flood the phone. */
export function energyRate(balance: number): number {
  const perDay = Math.max(0, Number(balance) || 0) * 0.000633;
  if (perDay <= 0) return 3;
  return Math.max(3, Math.min(90, 12 + 14 * Math.log10(perDay * 100)));
}
