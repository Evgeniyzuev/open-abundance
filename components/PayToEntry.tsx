"use client";

import { useEffect } from "react";
import { useUserContext } from "@/components/UserProvider";
import { markPayFlow, payToFromSearch, readPendingPayTo, savePendingPayTo } from "@/lib/payToLink";

/**
 * Mounted on the home page outside the onboarding gate, so a guest's link is caught too.
 * Catches a personal payment link (/pay/@nick → /?payto=nick&amount=5&note=...) before sign-in and keeps it,
 * so the payer lands on the filled-in transfer after logging in. Once signed in it opens the Wallet tab;
 * WalletApp opens the transfer itself (and reopens it after a top-up).
 */
export default function PayToEntry() {
  const { user } = useUserContext();

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const fromUrl = payToFromSearch(url.search, Date.now());
      if (!fromUrl) return;
      savePendingPayTo(fromUrl);
      markPayFlow();
      for (const key of ["payto", "amount", "note"]) url.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Without storage or history the transfer can still be opened by hand.
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const pending = readPendingPayTo();
    if (!pending || pending.awaitingTopup) return;
    markPayFlow();
    // The app screens mount right after sign-in, so ask a moment later (and once more for a slow start).
    const open = () => window.dispatchEvent(new CustomEvent("oa:open-tab", { detail: { main: "wallet", sub: "wallet" } }));
    const timers = [window.setTimeout(open, 300), window.setTimeout(open, 1500)];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [user]);

  return null;
}
