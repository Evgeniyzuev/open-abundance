"use client";

import { safeReturnPath } from "@/lib/wishHelpers";

// A wish helper page (/wish/<slug>) sends a guest to sign in; once the account is ready the app brings them back
// to the page, which then saves the plan and turns on reminders. A reminder from such a helper («Заметил» entry,
// whose push opens /?view=home&noticed=<id>) also leads back to the page on this device.
const RETURN_KEY = "oa.wishHelper.return";
const NOTICED_PREFIX = "oa.wishHelper.noticed.";

export function rememberReturn(path: string): void {
  try { window.localStorage.setItem(RETURN_KEY, JSON.stringify({ path, at: Date.now() })); } catch { /* the plan stays on the device */ }
}

export function rememberNoticed(id: string, slug: string): void {
  try { window.localStorage.setItem(NOTICED_PREFIX + id, slug); } catch { /* the push still opens Home */ }
}

/** The page to open now instead of the app, if any; read once. */
export function takeWishHelperReturn(): string | null {
  try {
    const noticed = new URLSearchParams(window.location.search).get("noticed");
    if (noticed && /^[0-9a-f-]{36}$/.test(noticed)) {
      const slug = window.localStorage.getItem(NOTICED_PREFIX + noticed);
      const path = slug ? safeReturnPath(`/wish/${slug}`) : null;
      if (path) return path;
    }
    const raw = window.localStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(RETURN_KEY);
    const value = JSON.parse(raw) as { path?: unknown; at?: unknown };
    // Only a fresh sign-in counts: an abandoned one from yesterday must not hijack a later visit.
    if (typeof value.at !== "number" || Date.now() - value.at > 2 * 3_600_000) return null;
    return safeReturnPath(value.path);
  } catch {
    return null;
  }
}
