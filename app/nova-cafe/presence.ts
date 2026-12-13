type Focus = "viewer" | "window" | "coffee";
type Activity = { focus: Focus; duration: number };

const clamp = (x: number) => Math.min(1, Math.max(0, x));
function ease(x: number) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}

// All durations are in active scene seconds. A gesture borrows attention without
// advancing the activity underneath it, even when the pointer keeps moving.
export function cafePresence(random = Math.random) {
  let activity: Activity = { focus: "viewer", duration: 3.1 };
  let elapsed = 0;
  let next: Focus = "window";
  let pointerX = 0, pointerY = 0, following = 0, attention = 0;
  let sinceTap = Infinity;
  let greeting = true;

  function advance() {
    elapsed -= activity.duration;
    greeting = false;
    if (activity.focus !== "viewer") {
      activity = { focus: "viewer", duration: 2.4 + random() * 3.2 };
    } else {
      activity = { focus: next, duration: next === "window" ? 3.6 + random() * 2 : 2.7 + random() * 1.4 };
      next = next === "window" ? "coffee" : "window";
    }
  }

  return {
    notice(x: number, y: number, tap: boolean) {
      pointerX = Math.tanh((x - 340) / 110);
      pointerY = Math.tanh((y - 235) / 145);
      following = tap ? .68 : .95;
      attention = Math.max(attention, tap ? 2.9 : 1.35);
      greeting = false;
      if (tap && sinceTap > .75) sinceTap = 0;
    },
    step(dt: number) {
      elapsed += Math.max(0, dt - attention);
      attention = Math.max(0, attention - dt);
      following = Math.max(0, following - dt);
      sinceTap += dt;
      while (elapsed >= activity.duration) advance();

      const focus = following ? "pointer" : attention ? "viewer" : activity.focus;
      const progress = elapsed / activity.duration;
      const window = focus === "window";
      const coffee = focus === "coffee";
      // First find the light, then follow it upwards. At the cup, watch the steam rise.
      const scan = ease((progress - .38) / .16);
      const x = following ? pointerX : window ? -.96 + .17 * scan : coffee ? -.43 + .12 * scan : 0;
      const y = following ? pointerY : window ? -.12 - .46 * scan : coffee ? 1 - .27 * scan : 0;
      const warmth = ease(sinceTap / .35) * ease((2.8 - sinceTap) / .95);
      return {
        focus, x, y,
        smile: greeting ? .9 * ease(elapsed / .6) * ease((2.3 - elapsed) / .9) : warmth,
        nod: Math.sin(Math.PI * clamp(sinceTap / .52)) ** 2,
        brows: Math.sin(Math.PI * clamp(sinceTap / .72)),
        lean: window ? -.041 : coffee ? .026 : 0,
        chin: coffee ? 5 : window ? -2 : 0,
        squint: coffee ? .32 : window ? .12 : 0
      };
    }
  };
}
