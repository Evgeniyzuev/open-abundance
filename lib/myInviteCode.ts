"use client";

import { getBrowserSupabaseClient } from "@/lib/supabaseClient";

// The signed-in person's referral code, fetched once and kept on the device, so a share button can
// add it to any link without waiting for the network (Safari cancels a share that waits too long).
const STORAGE_PREFIX = "oa.inviteCode.";
let pending: Promise<string | null> | null = null;

export function cachedInviteCode(userId: string | null): string | null {
  if (!userId) return null;
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + userId);
  } catch {
    return null;
  }
}

export function loadMyInviteCode(userId: string | null): Promise<string | null> {
  const cached = cachedInviteCode(userId);
  if (cached) return Promise.resolve(cached);
  if (!userId) return Promise.resolve(null);
  pending ??= (async () => {
    try {
      const { data } = await getBrowserSupabaseClient().auth.getSession();
      const token = data.session?.access_token;
      const response = await fetch(`/api/referrals/me?ts=${Date.now()}`, { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : undefined });
      const payload = await response.json() as { code?: string | null };
      const code = response.ok && payload.code ? payload.code : null;
      if (code) {
        try { window.localStorage.setItem(STORAGE_PREFIX + userId, code); } catch { /* the code still works for this page */ }
      }
      return code;
    } catch {
      return null;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

/** Adds ?ref=<code> so whoever opens a shared link is counted as invited by the sharer. */
export function withInviteCode(link: string, code: string | null): string {
  if (!code) return link;
  const url = new URL(link, window.location.origin);
  url.searchParams.set("ref", code);
  return url.toString();
}
