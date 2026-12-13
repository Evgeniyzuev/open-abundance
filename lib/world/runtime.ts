import { coreSceneQuality } from "../coreScene.ts";

/** One device policy for the 3D views. Evaluate only when a view opens. */
export function worldQuality() {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const quality = coreSceneQuality({
    cores: device.hardwareConcurrency ?? 4,
    memory: device.deviceMemory ?? 4,
    saveData: !!device.connection?.saveData,
    reduced,
    width: window.innerWidth
  });
  return { tier: quality.tier, pixelRatio: Math.min(window.devicePixelRatio || 1, quality.pixelRatio), reduced };
}

// Reduce fill cost only after sustained pressure. Ignore tab stalls and wait
// for four smooth windows before trying a higher density again.
export function resolutionGovernor(ceiling: number, resize: (ratio: number) => void) {
  let ratio = ceiling;
  let frames = 0, ms = 0, smooth = 0;
  return (interval: number) => {
    if (interval <= 0 || interval > 250) {
      frames = ms = smooth = 0;
      return;
    }
    frames++;
    ms += interval;
    if (ms < 2000) return;
    const mean = ms / frames;
    ms = frames = 0;
    smooth = mean < 35 ? smooth + 1 : 0;
    const step = mean > 45 ? -0.25 : smooth >= 4 ? 0.25 : 0;
    const next = Math.min(ceiling, Math.max(1, ratio + step));
    if (next !== ratio) {
      smooth = 0;
      ratio = next;
      resize(ratio);
    }
  };
}

type FrameOptions = { minInterval?: number; maxDelta?: number; sample?: (ms: number) => void };

/**
 * Scene-local clock, in seconds. Owners call sync on resize. A parked scene
 * never accumulates animation time or requests frames in the background.
 */
export function startWorldLoop(
  host: HTMLElement,
  draw: (dt: number, elapsed: number) => void,
  { minInterval = 0, maxDelta = 0.05, sample }: FrameOptions = {}
) {
  let id: number | null = null;
  let disposed = false;
  let previous: number | null = null;
  let elapsed = 0;

  function frame(now: number) {
    id = requestAnimationFrame(frame);
    const delta = previous === null ? 0 : now - previous;
    if (previous !== null && delta < minInterval) return;
    previous = now;
    sample?.(delta);
    const dt = Math.min(maxDelta, delta / 1000);
    elapsed += dt;
    draw(dt, elapsed);
  }
  function pause() {
    if (id !== null) cancelAnimationFrame(id);
    id = null;
    previous = null;
  }
  function sync() {
    if (disposed) return;
    if (document.hidden || !host.clientWidth || !host.clientHeight) pause();
    else if (id === null) id = requestAnimationFrame(frame);
  }
  function dispose() {
    disposed = true;
    pause();
    document.removeEventListener("visibilitychange", sync);
  }
  document.addEventListener("visibilitychange", sync);
  sync();
  return { sync, dispose };
}
