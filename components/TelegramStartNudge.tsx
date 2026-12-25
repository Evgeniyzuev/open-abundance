"use client";

import { Send, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useUserContext } from "@/components/UserProvider";
import { trackClientEvent } from "@/lib/clientAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

// 8 s since GL-003 (growth loop, 25.12.2026): 20 s was too long, Evgen's answer «Ждать 20 секунд долго».
const SHOW_AFTER_MS = 8_000;
const DAY_KEY = "oa.telegram.startNudgeDay";
const COUNT_KEY = "oa.telegram.startNudgeCount";
const MAX_TIMES = 5;

type WebApp = {
  initData?: string;
  initDataUnsafe?: { user?: { allows_write_to_pm?: boolean } };
  requestWriteAccess?: (callback?: (granted: boolean) => void) => void;
  isVersionAtLeast?: (version: string) => boolean;
  openTelegramLink?: (url: string) => void;
};

/**
 * Founder decision 2026-12-21: on Dec 21 notifications reached only 4 of 31 active people, because newcomers from
 * Telegram never let the bot write. Inside the Mini App, in the first minute, a small bar (not a dialog, so it shows
 * over the first quest and the dream feed too) says «Нажми Start, чтобы не пропустить награду». One tap asks Telegram's
 * permission; if that is declined or missing, it opens the bot chat. Once a day, at most five times, never when the
 * bot can already write.
 */
export default function TelegramStartNudge() {
  const { t, user } = useUserContext();
  const [botUrl, setBotUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    const webApp = telegramWebApp();
    if (!userId || !webApp || webApp.initDataUnsafe?.user?.allows_write_to_pm || !shouldShow()) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const response = await fetchWithSupabaseAuth("/api/telegram/status", { cache: "no-store" }, { authRequired: true }).catch(() => null);
      const status = response?.ok ? ((await response.json()) as { configured?: boolean; canWrite?: boolean; botUrl?: string | null }) : null;
      if (cancelled || !status?.configured || status.canWrite) return;
      markShown();
      setBotUrl(status.botUrl ?? null);
      setOpen(true);
      void trackClientEvent("soft_prompt_shown", { kind: "telegram_start_nudge" });
    }, SHOW_AFTER_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userId]);

  function close() {
    setOpen(false);
    void trackClientEvent("soft_prompt_action", { kind: "telegram_start_nudge", action: "later" });
  }

  function openBot() {
    const webApp = telegramWebApp();
    if (!botUrl) return;
    if (webApp?.openTelegramLink) webApp.openTelegramLink(botUrl);
    else window.open(botUrl, "_blank", "noopener,noreferrer");
  }

  function start() {
    setOpen(false);
    const webApp = telegramWebApp();
    if (webApp?.requestWriteAccess && (!webApp.isVersionAtLeast || webApp.isVersionAtLeast("6.9"))) {
      try {
        webApp.requestWriteAccess((granted) => {
          void trackClientEvent("soft_prompt_action", { kind: "telegram_start_nudge", action: granted ? "write_granted" : "write_declined" });
          if (!granted) openBot();
        });
        return;
      } catch {
        // Fall through to the bot chat.
      }
    }
    void trackClientEvent("soft_prompt_action", { kind: "telegram_start_nudge", action: "open_bot" });
    openBot();
  }

  if (!open) return null;
  return (
    <div className="telegram-start-nudge" role="status">
      <Send size={18} aria-hidden="true" />
      <span>{t("telegramStart.nudge.text")}</span>
      <button className="challenge-primary-action" type="button" onClick={start}>{t("telegramStart.nudge.action")}</button>
      <button className="telegram-start-nudge-close" type="button" aria-label={t("telegramStart.nudge.close")} onClick={close}><X size={16} /></button>
    </div>
  );
}

function telegramWebApp(): WebApp | null {
  if (typeof window === "undefined") return null;
  const webApp = (window as unknown as { Telegram?: { WebApp?: WebApp } }).Telegram?.WebApp;
  return webApp?.initData ? webApp : null;
}

function shouldShow(): boolean {
  try {
    const day = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(DAY_KEY) === day) return false;
    return Number(localStorage.getItem(COUNT_KEY) ?? 0) < MAX_TIMES;
  } catch {
    return true;
  }
}

function markShown(): void {
  try {
    localStorage.setItem(DAY_KEY, new Date().toISOString().slice(0, 10));
    localStorage.setItem(COUNT_KEY, String(Number(localStorage.getItem(COUNT_KEY) ?? 0) + 1));
  } catch {
    // It may show again next time.
  }
}
