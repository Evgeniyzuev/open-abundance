/**
 * Idle life for 3D Nova (lib/nova3d.ts): blinks, where the eyes rest, breath, the head settling every few seconds,
 * passing micro-expressions and a shift of weight now and then. Nothing repeats on a fixed beat: every part waits a
 * random while drawn from what was measured on people (gaze: Andrist et al. 2014; Lee, Badler and Badler 2002), and
 * springs carry each change, so the trunk leads and the arms trail behind it.
 *
 * Ported from Photohuman, src/acting/idle.js and body.js (https://github.com/super3/photohuman). Its micro-expressions
 * work on facial muscles; here they are mapped onto VRM's preset expressions, so every model can show them.
 *
 * @license MIT License
 *
 * Copyright (c) 2026 Shawn Wilkinson
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const DEG = Math.PI / 180;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rand = (a = 0, b = 1) => a + (b - a) * Math.random();
/** About normally distributed: mean 0, spread 1. */
const gauss = () => {
  let s = 0;
  for (let i = 0; i < 6; i++) s += Math.random();
  return (s - 3) / 0.7071;
};
const hash = (n: number) => {
  let x = Math.imul(n ^ 0x27d4eb2d, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 2147483648 - 1;
};
/** Smooth 1D noise, about -1..1; one unit of t is one bump. */
const noise = (t: number, seed = 0) => {
  const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10);
  const g = (k: number) => hash(k + seed * 7919) * (t - k);
  return 2.1 * (g(i) * (1 - u) + g(i + 1) * u);
};
/** Slow wandering made of three octaves of noise; f is bumps per second. */
export const drift = (t: number, f: number, seed: number) =>
  0.72 * noise(t * f, seed) + 0.36 * noise(t * f * 2.17, seed + 31) + 0.14 * noise(t * f * 4.9, seed + 67);

type Spring = { x: number; v: number };
/** Critically damped (z >= 1) or springy follower. Exact step, so any dt is safe. */
function spring(s: Spring, target: number, w: number, z: number, dt: number) {
  const y = s.x - target;
  if (z >= 1) {
    const e = Math.exp(-w * dt), c = s.v + w * y;
    s.x = target + (y + c * dt) * e;
    s.v = (s.v - w * c * dt) * e;
  } else {
    const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), k = Math.sin(wd * dt);
    const b = (s.v + z * w * y) / wd;
    s.x = target + e * (y * c + b * k);
    s.v = e * (s.v * c - (z * w * b + wd * y) * k);
  }
  return s.x;
}

/** Lids: quick to shut, slower to open; now and then a double or a half blink. Values 0 open .. 1 shut. */
class Blink {
  private t = 9;
  private next = rand(0.8, 2.5);
  private v = [0, 0];
  private amp = 1;
  private slow = 1;
  private skew = 0;
  private bias = 0;
  private again = false;
  private since = 0;
  /** An extra blink (after a big look away). Skipped when the last one was just now, so they never pile up. */
  ask(p = 1) { if (this.since > 1.5 && Math.random() < p) this.go(1, rand(0.9, 1.15)); }
  private get dur() { return 0.36 * this.slow; }
  private go(amp = 1, slow = 1) {
    if (this.t < this.dur * 0.5) return;
    const v = clamp(this.v[0] / amp);
    this.t = 0.075 * slow * (0.5 - Math.sin(Math.asin(1 - 2 * v) / 3)); // lids still on their way up turn round where they are
    this.since = 0;
    this.next = Math.max(this.next, rand(1.6, 4.5));
    this.amp = amp;
    this.slow = slow;
    this.skew = gauss() * 0.004;
    this.bias = rand(-0.05, 0.05);
  }
  private shape(t: number) {
    const s = this.slow, a = 0.075 * s, h = 0.03 * s, o = 0.235 * s;
    if (t <= 0) return 0;
    if (t < a) { const x = t / a; return x * x * (3 - 2 * x); }
    t -= a;
    if (t < h) return 1;
    t -= h;
    if (t > o * 1.6) return 0;
    const x = t / o;
    return Math.exp(-3.2 * x * x) * (1 - smooth(1.1, 1.6, x));
  }
  update(dt: number, on: boolean) {
    this.t += dt;
    this.since += dt;
    this.next -= dt;
    if (on && this.next <= 0) {
      const p = Math.random();
      this.go(p < 0.1 ? rand(0.45, 0.7) : 1, p > 0.93 ? 1.5 : rand(0.9, 1.15));
      this.again = !this.again && Math.random() < 0.1;
      this.next = this.again ? rand(0.32, 0.5) : clamp(Math.exp(1.2 + 0.5 * gauss()), 1.3, 9);
    }
    this.v[0] = this.amp * this.shape(this.t);
    this.v[1] = this.amp * (1 - Math.abs(this.bias)) * this.shape(this.t - Math.abs(this.skew));
    return this.v;
  }
}

/** Ways to look away: [degrees from their left towards down, how often in percent]. */
const AWAY: [number, number][] = [[0, 16.8], [180, 15.5], [90, 20.4], [270, 17.7], [45, 7.9], [135, 7.8], [225, 6.5], [315, 7.4]];

/**
 * Where the eyes rest, as an offset from the viewer: [to their left, down], radians. Small hops between the viewer's
 * eyes and mouth; listeners look away for about 1.1 s every 4-9 s, speakers a little longer and more often, about
 * 12 degrees, more often straight than aslant. Saccades take 22 ms plus 2.2 ms a degree.
 */
class Gaze {
  cur = [0, 0];
  off = [0, 0];
  away = false;
  /** Distance to the viewer in metres: the nearer, the farther apart their eyes are as seen from here. */
  dist = 1.2;
  onBig: ((degrees: number) => void) | null = null;
  private from = [0, 0];
  private to = [0, 0];
  private t = 1;
  private d = 0.05;
  private hold = 1;
  private lag = 0;
  private spot = 0;
  private patience = rand(4, 8);
  private begun = false;
  private fresh: number[] | null = null;
  private next(busy: boolean) {
    if (!this.away && this.patience <= 0) {
      let k = Math.random() * 100;
      const a = (AWAY.find((d) => (k -= d[1]) < 0) ?? AWAY[0])[0] + rand(-14, 14);
      const q = clamp(12.5 + 3.8 * gauss(), 7, 21) * DEG, y = Math.sin(a * DEG);
      this.off = [q * Math.cos(a * DEG), q * y * (y < 0 ? 0.62 : 0.8)];
      this.away = true;
      this.hold = clamp(1.14 + 0.27 * gauss(), 0.5, 1.9) * (busy ? 1.2 : 1);
      this.patience = busy ? rand(2.4, 5.5) : rand(3.6, 9.4);
      return;
    }
    // On the viewer: from one of their eyes to the other, now and then to the mouth.
    this.away = false;
    const p = Math.random();
    this.spot = p < 0.16 ? 0 : p < 0.3 ? 2 : p < 0.78 ? (this.spot === 1 ? -1 : 1) : this.spot === -1 ? -1 : 1;
    const m = 1 / Math.max(this.dist, 1), at = this.spot;
    this.off = [(at === 2 ? 0 : at * 0.031 * m) + gauss() * 0.22 * DEG, (at === 2 ? 0.042 * m : at ? 0 : 0.012 * m) + gauss() * 0.2 * DEG];
    this.hold = clamp(Math.exp(-0.05 + 0.55 * gauss()), 0.3, 3.2);
    this.patience -= this.hold;
  }
  update(dt: number, alive: boolean, busy: boolean) {
    this.hold -= dt;
    if (alive) { if (this.hold <= 0) this.next(busy); } else { this.off[0] = this.off[1] = 0; this.away = false; }
    const gx = this.off[0], gy = this.off[1], ex = gx - this.to[0], ey = gy - this.to[1], err = Math.hypot(ex, ey);
    if (!this.begun) { this.begun = true; this.cur = [gx, gy]; this.to = [gx, gy]; this.fresh = this.off; return this.cur; }
    if (this.t >= this.d) {
      // Resting: small errors are followed smoothly, larger ones by a jump.
      if (err > 1.6 * DEG || (err > 0.25 * DEG && alive && this.hold > 0 && this.fresh !== this.off)) {
        this.lag += dt;
        if (this.lag > 0.045) {
          this.lag = 0;
          this.from = this.cur.slice();
          this.to = [gx, gy];
          const a = Math.hypot(gx - this.from[0], gy - this.from[1]) / DEG;
          this.d = 0.022 + 0.0022 * a;
          this.t = 0;
          this.fresh = this.off;
          if (a > 9) this.onBig?.(a);
        }
      } else {
        const k = 1 - Math.exp(-dt * 14);
        this.to[0] += ex * k;
        this.to[1] += ey * k;
        this.cur[0] = this.to[0];
        this.cur[1] = this.to[1];
      }
    }
    if (this.t < this.d) {
      this.t += dt;
      const x = clamp(this.t / this.d), u = x * x * x * (x * (x * 6 - 15) + 10);
      for (const i of [0, 1]) this.cur[i] = this.from[i] + (this.to[i] - this.from[i]) * u;
    }
    return this.cur;
  }
}

/** Breath: 0 empty .. 1 full, about every 4.3 s (3.3-5.6), now and then a deeper one. */
class Breath {
  private p = Math.random();
  private T = 4.3;
  private a = 1;
  private s: Spring = { x: 0, v: 0 };
  update(dt: number, rate: number) {
    this.p += (dt * rate) / this.T;
    if (this.p >= 1) {
      this.p -= 1;
      this.T = clamp(4.3 + gauss() * 0.5, 3.3, 5.6);
      this.a = Math.random() < 0.05 ? 1.7 : clamp(1 + gauss() * 0.13, 0.7, 1.35);
    }
    const p = this.p, b = p < 0.4 ? smooth(0, 0.4, p) : p < 0.88 ? 1 - smooth(0.4, 0.88, p) : 0;
    return spring(this.s, b * this.a, 14, 1, dt);
  }
}

/** Every few seconds the head settles into a slightly different position: [nod, turn to their left, roll]. */
class Posture {
  private next = rand(1, 4);
  private to = [0, 0, 0];
  private s: Spring[] = [0, 1, 2].map(() => ({ x: 0, v: 0 }));
  private out = [0, 0, 0];
  update(dt: number, on: boolean) {
    if ((this.next -= dt) < 0) {
      this.next = rand(3.5, 11);
      this.to = [gauss() * 0.022 + 0.004, gauss() * 0.045, gauss() * 0.032];
    }
    for (let i = 0; i < 3; i++) this.out[i] = spring(this.s[i], on ? clamp(this.to[i], -0.1, 0.1) : 0, 3.2, 1, dt);
    return this.out;
  }
}

/** VRM preset expressions a micro-expression may use. */
export type MicroExpression = "happy" | "relaxed" | "surprised" | "aa";
/** Passing micro-expressions: [weight, attack, hold, release, expressions, head]. */
const MICRO: [number, number, number, number, Partial<Record<MicroExpression, number>>, number[]?][] = [
  [3, 0.18, 0.3, 0.6, { surprised: 0.1 }], // brows lift for a moment
  [3, 0.5, 1.1, 1.2, { happy: 0.13, relaxed: 0.05 }, [0, 0, 0.02]], // a warm look
  [2, 0.4, 1.2, 0.5, { aa: 0.05 }], // lips part
  [2, 0.3, 0.8, 0.7, { relaxed: 0.12 }], // a softer, inward look
];
class Micro {
  /** Expression weights to add this frame, and a head offset [nod, turn, roll]. */
  face: Partial<Record<MicroExpression, number>> = {};
  head = [0, 0, 0];
  private sum = MICRO.reduce((a, m) => a + m[0], 0);
  private on: (typeof MICRO)[number] | null = null;
  private next = rand(2, 5);
  private t = 0;
  private k = 1;
  update(dt: number, w: number) {
    this.t += dt;
    this.head.fill(0);
    this.face = {};
    if (!this.on) {
      if ((this.next -= dt) < 0) {
        let k = Math.random() * this.sum;
        this.on = MICRO.find((m) => (k -= m[0]) <= 0) ?? MICRO[0];
        this.t = 0;
        this.k = rand(0.65, 1.15);
      }
      return;
    }
    const [, a, h, r, face, head = [0, 0, 0]] = this.on, t = this.t;
    const v = this.k * w * smooth(0, a, t) * (1 - smooth(a + h, a + h + r, t));
    for (const [name, value] of Object.entries(face) as [MicroExpression, number][]) this.face[name] = value * v;
    for (const i of [0, 1, 2]) this.head[i] = head[i] * v;
    if (t > a + h + r) { this.on = null; this.next = clamp(Math.exp(1.35 + 0.5 * gauss()), 1.6, 11); }
  }
}

/**
 * Weight goes to the other leg every 5-13 s and the arms settle anew. Channels: shift (hips sideways, metres),
 * twist (trunk to their left), bow (forwards); for each arm out (away from the body), fwd (forwards), bend (elbow)
 * and lift (collarbone); radians. Arms have softer springs, so they trail behind the trunk.
 */
const CHANNELS = {
  twist: [8, 0.85], bow: [7, 0.9], shift: [6, 0.9],
  outL: [6.2, 0.72], outR: [6.2, 0.72], fwdL: [5.6, 0.66], fwdR: [5.6, 0.66],
  bendL: [6, 0.75], bendR: [6, 0.75], liftL: [7, 0.9], liftR: [7, 0.9],
} as const;
type Channel = keyof typeof CHANNELS;
const NAMES = Object.keys(CHANNELS) as Channel[];
class WeightShift {
  private s = Object.fromEntries(NAMES.map((n) => [n, { x: 0, v: 0 }])) as Record<Channel, Spring>;
  private next = rand(2, 5);
  private side = 0;
  private pose: Partial<Record<Channel, number>> = {};
  update(dt: number, calm: number) {
    if ((this.next -= dt) < 0) {
      const s = (this.side = -(this.side || (Math.random() < 0.5 ? 1 : -1))), a = rand(0.5, 1);
      this.next = rand(5, 13);
      this.pose = {
        shift: 0.011 * s * a, twist: -0.045 * s * a + gauss() * 0.015, bow: gauss() * 0.006,
        outL: rand(0, 0.035), outR: rand(0, 0.035), fwdL: gauss() * 0.035, fwdR: gauss() * 0.035,
        bendL: rand(0, 0.09), bendR: rand(0, 0.09), liftL: gauss() * 0.008, liftR: gauss() * 0.008,
      };
    }
    for (const n of NAMES) { const [w, z] = CHANNELS[n]; spring(this.s[n], calm * (this.pose[n] ?? 0), w * 0.42, z, dt); }
  }
  get(n: Channel) { return this.s[n].x; }
}

/** One character's idle life. */
export function idleLife() {
  const life = { blink: new Blink(), gaze: new Gaze(), breath: new Breath(), posture: new Posture(), micro: new Micro(), weight: new WeightShift() };
  // A big look away often comes with a blink.
  life.gaze.onBig = (degrees) => life.blink.ask(degrees > 18 ? 0.6 : 0.3);
  return life;
}
export type IdleLife = ReturnType<typeof idleLife>;
