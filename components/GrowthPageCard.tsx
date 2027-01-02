"use client";

import { useEffect, useState } from "react";
import { growthPagePath } from "@/lib/growthPage";
import type { MessageKey } from "@/lib/i18n";
import { cachedInviteCode, loadMyInviteCode, withInviteCode } from "@/lib/myInviteCode";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { useUserContext } from "@/components/UserProvider";

type TFunction = (key: MessageKey, values?: Record<string, string | number>) => string;
type State = { public: boolean; username: string | null };

/**
 * The owner's switch for «Моё изобилие растёт» (/@nick/growth): off by default because the page shows money.
 * When on: open, share (with the invitation code) and the 9:16 picture for stories.
 */
export default function GrowthPageCard({ t }: { t: TFunction }) {
  const { user } = useUserContext();
  const userId = user?.id ?? null;
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchWithSupabaseAuth("/api/growth-page", { cache: "no-store" }, { authRequired: true })
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as State & { error?: string };
        if (!cancelled && response.ok) setState({ public: payload.public === true, username: payload.username ?? null });
      })
      .catch(() => { /* the card stays hidden without its state */ });
    void loadMyInviteCode(userId);
    return () => { cancelled = true; };
  }, [userId]);

  if (!state) return null;

  async function toggle() {
    if (!state || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/growth-page", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public: !state.public })
      }, { authRequired: true });
      const payload = (await response.json().catch(() => ({}))) as State & { error?: string };
      if (!response.ok) {
        setNote(payload.error === "nickname_required" ? t("growthPage.needNick") : t("growthPage.failed"));
        return;
      }
      setState({ public: payload.public === true, username: payload.username ?? state.username });
    } finally {
      setBusy(false);
    }
  }

  const link = state.username ? withInviteCode(growthPagePath(state.username), cachedInviteCode(userId)) : null;

  async function share() {
    if (!link) return;
    const text = t("growthPage.shareText");
    if (navigator.share) {
      try {
        await navigator.share({ title: "Open Abundance", text, url: link });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${link}`);
      setNote(t("growthPage.copied"));
    } catch {
      window.prompt(t("growthPage.share"), link);
    }
  }

  return (
    <section className="growth-page-card" aria-label={t("growthPage.title")}>
      <div className="core-play-switch">
        <span><strong>{t("growthPage.title")}</strong></span>
        <button type="button" role="switch" aria-checked={state.public} aria-label={t("growthPage.on")} disabled={busy} onClick={toggle}><span /></button>
      </div>
      <small>{state.public ? t("growthPage.onNote") : t("growthPage.text")}</small>
      {state.public && state.username && link ? (
        <div className="growth-page-actions">
          <a href={growthPagePath(state.username)} target="_blank" rel="noopener">{t("growthPage.open")}</a>
          <button type="button" onClick={share}>{t("growthPage.share")}</button>
          <a href={`/api/og/growth/${encodeURIComponent(state.username)}?format=story`} target="_blank" rel="noopener">{t("growthPage.story")}</a>
        </div>
      ) : null}
      {!state.username ? <small>{t("growthPage.needNick")}</small> : null}
      {note ? <small role="status">{note}</small> : null}
    </section>
  );
}
