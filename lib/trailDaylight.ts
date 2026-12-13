// The light of «Тропа роста» follows the clock of the phone: morning, day, sunset, night. Pure, tested in test:trail-scene.

export type Daylight = {
  top: string; mid: string; horizon: string; below: string; sunColor: string;
  /** Direction towards the sun: elevation 0..1 above the horizon (y) and the compass turn. */
  sunHeight: number;
  sunLight: string; sunIntensity: number;
  ambient: string; ground: string; ambientIntensity: number;
  fog: string; fogNear: number; fogFar: number;
  /** 0 day … 1 deep night: stars, dimmer clouds. */
  night: number;
  /** Colour the clouds are multiplied by. */
  cloud: string;
};

const DAY: Daylight = {
  top: "#2a62e0", mid: "#69a6ff", horizon: "#d3e4ff", below: "#dbe6fb", sunColor: "#fff0c4", sunHeight: 0.46,
  sunLight: "#ffe5b1", sunIntensity: 2.7, ambient: "#c2e6ff", ground: "#9785ac", ambientIntensity: 1.35,
  fog: "#d4e5ff", fogNear: 28, fogFar: 150, night: 0, cloud: "#ffffff"
};
const MORNING: Daylight = {
  top: "#4a6fc4", mid: "#a9b8ee", horizon: "#ffd9b8", below: "#f2d9d0", sunColor: "#ffd9a0", sunHeight: 0.14,
  sunLight: "#ffd2a0", sunIntensity: 2.2, ambient: "#e6d6ff", ground: "#a58aa8", ambientIntensity: 1.25,
  fog: "#f6dcc8", fogNear: 20, fogFar: 120, night: 0, cloud: "#ffe9dc"
};
const SUNSET: Daylight = {
  top: "#3a3f9c", mid: "#c26a9c", horizon: "#ffb36b", below: "#e9a58a", sunColor: "#ffb060", sunHeight: 0.08,
  sunLight: "#ff9d58", sunIntensity: 2.4, ambient: "#f0b8c8", ground: "#80608a", ambientIntensity: 1.1,
  fog: "#f2b48c", fogNear: 16, fogFar: 105, night: 0.1, cloud: "#ffc7a8"
};
const NIGHT: Daylight = {
  top: "#070c2e", mid: "#16215a", horizon: "#3a4a8c", below: "#202a5c", sunColor: "#c8d4ff", sunHeight: 0.36,
  sunLight: "#a9b8ff", sunIntensity: 0.75, ambient: "#8cacff", ground: "#4a4a82", ambientIntensity: 0.95,
  fog: "#26306a", fogNear: 22, fogFar: 125, night: 1, cloud: "#7d8ac0"
};

/** (hour, look) key frames around the clock; the night ends and starts with the same look. */
const KEYS: Array<[number, Daylight]> = [[0, NIGHT], [5, NIGHT], [7, MORNING], [10, DAY], [16, DAY], [18.5, SUNSET], [20.5, NIGHT], [24, NIGHT]];

const hex = (color: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
const mixColor = (a: string, b: string, t: number): string => {
  const [x, y] = [hex(a), hex(b)];
  return `#${[0, 1, 2].map((i) => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, "0")).join("")}`;
};
const mixNumber = (a: number, b: number, t: number) => a + (b - a) * t;

export function daylightFor(hour: number): Daylight {
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
  let i = 0;
  while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i += 1;
  const [h0, a] = KEYS[i];
  const [h1, b] = KEYS[i + 1];
  const t = h1 === h0 ? 0 : Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  const k = t * t * (3 - 2 * t);
  const out = {} as Daylight;
  for (const key of Object.keys(a) as Array<keyof Daylight>) {
    out[key] = (typeof a[key] === "string" ? mixColor(a[key] as string, b[key] as string, k) : mixNumber(a[key] as number, b[key] as number, k)) as never;
  }
  return out;
}

/** The hour to light the scene for: `?time=HH` or `oa.trail.time` (for looking at it), otherwise the clock of the phone. */
export function trailHour(now: Date, override?: string | null): number {
  const forced = override == null || override === "" ? NaN : Number(override);
  return Number.isFinite(forced) ? forced : now.getHours() + now.getMinutes() / 60;
}
