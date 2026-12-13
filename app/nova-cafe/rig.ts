// Illustration coordinates. Each row gives the outer bounds inside the hair
// and an inner span that follows one rigid transform, including the jaw.
const spans = [
  [88, 295, 319, 353, 374],
  [120, 255, 305, 370, 402],
  [160, 232, 280, 399, 427],
  [192, 216, 259, 419, 444],
  [240, 200, 247, 440, 462],
  [288, 187, 241, 440, 469],
  [328, 200, 259, 414, 469],
  [352, 201, 309, 399, 460],
  [384, 210, 312, 396, 451]
];

function ramp(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function headWeight(x: number, y: number) {
  if (y <= 88 || y >= 384) return 0;
  const i = spans.findIndex(row => row[0] >= y);
  const a = spans[i - 1], b = spans[i];
  const t = (y - a[0]) / (b[0] - a[0]);
  const at = (col: number) => a[col] + (b[col] - a[col]) * t;
  return ramp((y - 88) / 56) * ramp((384 - y) / 32)
    * ramp((x - at(1)) / (at(2) - at(1))) * ramp((at(4) - x) / (at(4) - at(3)));
}

export function headPose(hx: number, lift: number, tilt: number) {
  const angle = tilt * .42;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const pivotX = 340 + hx * 2, pivotY = 310 + lift * .55;
  return {
    angle,
    x: (x: number, y: number) => pivotX + (x - 340) * cos - (y - 310) * sin,
    y: (x: number, y: number) => pivotY + (x - 340) * sin + (y - 310) * cos
  };
}
