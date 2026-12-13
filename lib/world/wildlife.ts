/** A single reaction per approach. Stepping back re-arms it, tapping can repeat it after recovery. */
export function encounter(radius: number, duration: number) {
  let near = false;
  let age = duration;
  return (dt: number, distance: number, tap = false) => {
    age = Math.min(duration, age + dt);
    if (distance > radius * 1.4) near = false;
    const arrived = !near && distance < radius;
    if (arrived) near = true;
    if ((arrived || tap) && age >= duration) age = 0;
    return age;
  };
}

/** A short crouch, a ballistic dive, a pause underwater, then a smaller jump home. */
export function frogPose(age: number) {
  const returning = age >= 1.85;
  const t = Math.max(0, Math.min(1, (age - (returning ? 1.85 : 0.18)) / 0.6));
  const away = returning ? 1 - t : t;
  const crouch = age < 0.18 ? age / 0.18 : Math.max(0, 1 - t * 5) * Number(!returning);
  const height = 4 * (returning ? 0.45 : 0.62) * t * (1 - t) - away * 0.68;
  const ripple = Math.min(1, Math.max(0, (age - 0.68) / 0.88));
  return { away, height, crouch, ripple };
}
