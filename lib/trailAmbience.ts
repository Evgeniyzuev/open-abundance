/**
 * Quiet ambience for the growth trail: a brook and now and then a bird, made with Web Audio (no files).
 * Off by default; one button in the scene turns it on. Nothing here pays or opens anything.
 */
const KEY = "oa.trail.sound";

export function trailSoundWanted(): boolean {
  try { return window.localStorage.getItem(KEY) === "on"; } catch { return false; }
}

export function rememberTrailSound(on: boolean): void {
  try { if (on) window.localStorage.setItem(KEY, "on"); else window.localStorage.removeItem(KEY); } catch { /* storage off */ }
}

export type Ambience = { stop(): void; resume(): void; pause(): void };

export function startAmbience(): Ambience | null {
  if (typeof window === "undefined") return null;
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  const context = new Context();
  try { (navigator as unknown as { audioSession?: { type: string } }).audioSession && ((navigator as unknown as { audioSession: { type: string } }).audioSession.type = "playback"); } catch { /* unsupported */ }
  const master = context.createGain();
  master.gain.value = 0;
  master.gain.linearRampToValueAtTime(1, context.currentTime + 2);
  master.connect(context.destination);

  // Brook: two seconds of noise in a loop, band-passed, with slow wobble of loudness and tone.
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; data[i] = last; }
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1700;
  band.Q.value = 1.1;
  const brook = context.createGain();
  brook.gain.value = 0.012;
  noise.connect(band).connect(brook).connect(master);
  const wobble = context.createOscillator();
  wobble.frequency.value = 0.23;
  const wobbleDepth = context.createGain();
  wobbleDepth.gain.value = 0.004;
  wobble.connect(wobbleDepth).connect(brook.gain);
  const shimmer = context.createOscillator();
  shimmer.frequency.value = 0.37;
  const shimmerDepth = context.createGain();
  shimmerDepth.gain.value = 220;
  shimmer.connect(shimmerDepth).connect(band.frequency);
  noise.start();
  wobble.start();
  shimmer.start();

  // Birds: a short rising or falling chirp at random times, one or two notes.
  let timer: number | null = null;
  const chirp = () => {
    const notes = 1 + Math.floor(Math.random() * 3);
    const base = 2400 + Math.random() * 1800;
    for (let n = 0; n < notes; n += 1) {
      const start = context.currentTime + n * 0.16;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = "sine";
      const rise = Math.random() < 0.5 ? 1.35 : 0.75;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * rise, start + 0.1);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.035, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
      osc.connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + 0.14);
    }
    timer = window.setTimeout(chirp, 2500 + Math.random() * 6000);
  };
  timer = window.setTimeout(chirp, 1200);

  return {
    pause() { if (context.state === "running") void context.suspend().catch(() => undefined); },
    resume() { if (context.state === "suspended") void context.resume().catch(() => undefined); },
    stop() {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      try { master.gain.linearRampToValueAtTime(0, context.currentTime + 0.4); } catch { /* closed */ }
      window.setTimeout(() => { void context.close().catch(() => undefined); }, 600);
    }
  };
}
