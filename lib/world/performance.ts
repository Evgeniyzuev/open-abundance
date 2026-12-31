// One transport for animation and audio. Times are seconds, choreography is measured in beats.
export type Mood = "smile" | "wink" | "wow" | "focus" | "laugh";
export type Routine = "hearts" | "groove" | "wave" | "robot" | "portrait" | "popping" | "locking" | "house" | "jazz" | "waacking";
export const score = [
  [0, 0.68, 0, 0],
  [0.75, 0.4, 2, 4],
  [1.25, 0.6, 1, 7],
  [2, 0.8, 0, 9],
  [3, 0.65, 2, 7],
  [4, 0.45, 1, 4],
  [4.5, 0.45, 1, 4],
  [5, 0.8, 0, 2],
  [6.25, 1.35, 2, 0],
  [8, 0.68, 0, 0],
  [8.75, 0.4, 2, 4],
  [9.25, 0.6, 1, 7],
  [10, 0.8, 0, 12],
  [11, 0.65, 2, 9],
  [12, 0.45, 1, 7],
  [12.5, 0.45, 1, 4],
  [13, 0.8, 0, 2],
  [14, 1.6, 2, 0],
];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function syllable(beat: number) {
  const b = beat % 16;
  for (const [start, length, vowel, pitch] of score) {
    const t = b - start;
    if (t >= 0 && t < length) {
      const open = clamp(Math.min(t * 11, (length - t) * 7));
      return { open, round: [0.2, 0, 1][vowel], vowel, pitch, t };
    }
  }
  return { open: 0, round: 0, vowel: 0, pitch: 0, t: 0 };
}

// Local tracks have no phoneme labels. Estimate articulation from voice-band energy and spectral balance.
export function voiceShape(bins: Uint8Array, hzPerBin: number) {
  let low = 0,
    high = 0;
  for (let i = 1; i < bins.length && i * hzPerBin < 3400; i++) {
    if (i * hzPerBin < 250) continue;
    if (i * hzPerBin < 1000) low = Math.max(low, bins[i]);
    else high = Math.max(high, bins[i]);
  }
  return {
    open: clamp((low * 0.45 + high * 0.55 - 85) / 135),
    round: clamp((low - high + 10) / 90),
  };
}

export function performancePose(
  beat: number,
  routine: Routine,
  reaction?: Mood,
) {
  const wave = routine === "wave";
  const close = routine === "portrait";
  const angle = beat * Math.PI;
  const sway = Math.sin(angle / 2);
  const pulse = (1 - Math.cos(2 * angle)) / 2;
  const mood =
    reaction ??
    (
      [
        "smile",
        "wink",
        "focus",
        "wow",
        "laugh",
        "smile",
        "focus",
        "wink",
      ] as const
    )[Math.floor(beat / 2) % 8];
  const accent = Math.pow(Math.max(0, Math.cos(angle)), 4);
  // Eight counts of alternating shoulders, then a two-arm chorus.
  const chorus = clamp(Math.min((beat % 16) - 7.5, 15.9 - (beat % 16)) * 2);
  const arm = (side: number) => {
    const lead = (1 + side * sway) / 2;
    const solo = wave ? 0.4 + 1.8 * lead : 0.23 + 0.66 * lead + 0.55 * pulse;
    const together = wave
      ? 1.75 + 0.55 * Math.cos(angle - side * 0.45)
      : 0.42 + 0.97 * pulse;
    const reach = solo + chorus * (together - solo);
    return {
      shoulder: side * (close ? 0.22 : reach),
      swing: close ? 0 : -0.36 - 0.33 * Math.sin(angle + side),
      elbow: close
        ? -0.15
        : wave
          ? -0.55 - 0.8 * (1 - lead)
          : -1.32 - 0.65 * Math.cos(angle),
      wrist: side * Math.sin(angle * 2) * 0.32,
      lift: close ? 0 : Math.max(0, -side * sway) * pulse * 0.16,
    };
  };
  return {
    mood,
    left: arm(-1),
    right: arm(1),
    hip: close ? 0 : sway * 0.155,
    bounce: close ? 0.02 * pulse : 0.095 * pulse,
    twist: (close ? 0.06 : 0.26) * Math.sin(angle / 2 - 0.45),
    tilt: 0.13 * sway + (mood === "wink" ? -0.15 : 0),
    nod: 0.07 * Math.cos(angle * 2) + (mood === "focus" ? 0.105 : -0.04),
    glance: Math.sin(angle / 4) * 0.55 + (mood === "focus" ? 0.42 : 0),
    blink: Math.max(0, 1 - Math.abs((beat % 5) - 4.65) * 7),
    wink: mood === "wink" ? (reaction ? 1 : accent) : 0,
  };
}
