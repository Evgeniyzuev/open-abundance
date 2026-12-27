/**
 * 3D Nova on this device, decided without loading three.js: whether the phone can take it, whether the chat opens in
 * 3D, and a guard that sends a phone back to the drawn portrait when a 3D load there failed or never finished.
 */

/**
 * The chat opens with 3D Nova (Riya, for everyone signed in) on strong devices. false puts the drawn portrait first
 * again for everyone; the 3D button keeps working. Evgen's «Добавь в приложение?», Dec 27 2026.
 */
export const NOVA_3D_FIRST = true;

/** This device's own pick from the 3D/2D button, "1" or "0". New key with Riya: picks made for the trial model start over. */
export const NOVA_3D_KEY = "oa.nova.3d.v2";
const LOADING_KEY = "oa.nova.3d.loading";
const SKIP_KEY = "oa.nova.3d.skip";
const SKIP_MS = 7 * 24 * 60 * 60 * 1000;
/** One id per page load: a loading mark left by this same page (the chat mounted again) is no crash. */
const PAGE = Math.random().toString(36).slice(2);

/** Rough device gate: weak phones keep the drawn portrait. */
export function canRunNova3D(): boolean {
  if (typeof window === "undefined") return false;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof memory === "number" && memory < 3) return false;
  if ((navigator.hardwareConcurrency || 4) < 3) return false;
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Opening in 3D by itself asks more: 4 GB where the phone tells, no data saver, no 2G, no reduced motion. */
function strongDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 4) return false;
  if (nav.connection?.saveData || /2g$/.test(nav.connection?.effectiveType ?? "")) return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  return canRunNova3D();
}

export type Nova3DChoice = { on: boolean; why: "own" | "first" | "weak" | "skip" | "crash" | "off" };

/**
 * Whether the chat shows 3D Nova: the button's pick on this device (or ?nova3d=1|0) wins; otherwise 3D first on strong
 * devices, except for a week after a 3D load here failed or never finished (most likely the tab ran out of memory).
 */
export function nova3dChoice(): Nova3DChoice {
  try {
    const store = window.localStorage;
    const flag = new URLSearchParams(window.location.search).get("nova3d");
    if (flag === "1" || flag === "0") store.setItem(NOVA_3D_KEY, flag);
    const mark = store.getItem(LOADING_KEY);
    if (mark && mark !== PAGE) {
      store.removeItem(LOADING_KEY);
      skipNova3d();
      return { on: false, why: "crash" };
    }
    const own = store.getItem(NOVA_3D_KEY);
    if (own === "1" || own === "0") return { on: own === "1", why: "own" };
    if (!NOVA_3D_FIRST) return { on: false, why: "off" };
    if (Number(store.getItem(SKIP_KEY) || 0) > Date.now()) return { on: false, why: "skip" };
    return strongDevice() ? { on: true, why: "first" } : { on: false, why: "weak" };
  } catch {
    return { on: false, why: "off" };
  }
}

/** The button's pick, kept on this device. */
export function keepNova3d(on: boolean) {
  try { window.localStorage.setItem(NOVA_3D_KEY, on ? "1" : "0"); } catch { /* ignore */ }
}

/** After a failed 3D load: the portrait first on this device for a week, the 3D button still works. */
export function skipNova3d() {
  try {
    window.localStorage.removeItem(NOVA_3D_KEY);
    window.localStorage.setItem(SKIP_KEY, String(Date.now() + SKIP_MS));
  } catch { /* ignore */ }
}

let loading = false;
let watching = false;
function mark(on: boolean) {
  try {
    if (on) window.localStorage.setItem(LOADING_KEY, PAGE);
    else window.localStorage.removeItem(LOADING_KEY);
  } catch { /* ignore */ }
}

/**
 * Set while the model loads and draws its first frames. A mark still there on the next visit means the tab died
 * meanwhile. Hiding or leaving the page is not a crash: that clears it, and coming back sets it again.
 */
export function markNova3dLoading(on: boolean) {
  if (typeof window === "undefined") return;
  loading = on;
  mark(on);
  if (!on || watching) return;
  watching = true;
  document.addEventListener("visibilitychange", () => { if (loading) mark(document.visibilityState === "visible"); });
  window.addEventListener("pagehide", () => { if (loading) mark(false); });
}
