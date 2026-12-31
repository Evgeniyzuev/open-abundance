// Eight bars. The slow sway peaks every other beat, fingers close before the wink.
export const HEART_BPM = 108;
export function heartPop(beat: number) {
  const b = beat % 32;
  const phase = b * Math.PI / 2;
  const ease = (x: number) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  const hold = (start: number, end: number) =>
    ease((b - start) / 1.4) * ease((end - b) / 1.4);
  const both = hold(12, 16) + hold(27, 31.7);
  const left = hold(2, 6) + hold(22, 26) + both;
  const right = hold(7, 11) + hold(17, 21) + both;
  const wink = ease(1 - Math.abs(b - 14) / 0.32) + ease(1 - Math.abs(b - 29) / 0.32);
  const sway = Math.sin(phase) * (1 - 0.24 * both);
  const dip = (1 + Math.cos(phase * 4)) / 2;
  return { left, right, wink, sway, dip, turn: Math.sin(phase - 0.55) };
}
