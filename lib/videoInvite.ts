// Sharing a feed video with the sharer's own invitation: pure helpers (timing of the end card, caption, link).
// The video itself is re-encoded in the browser (lib/videoInviteRender.ts), so the server spends no CPU on it.

export type VideoInviteLocale = "ru" | "en";

/** Seconds of the end card with the QR code: the last 3.5 s, or the last 40% of a very short clip. */
export function endCardWindow(durationSeconds: number): { start: number; fadeSeconds: number } {
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;
  const length = Math.min(3.5, duration * 0.4);
  return { start: Math.max(0, duration - length), fadeSeconds: Math.min(0.4, length / 3) };
}

/** 0 before the end card, then rises to 1 during the fade. */
export function endCardOpacity(timestamp: number, window: { start: number; fadeSeconds: number }): number {
  if (timestamp < window.start) return 0;
  if (window.fadeSeconds <= 0) return 1;
  return Math.min(1, (timestamp - window.start) / window.fadeSeconds);
}

/** The invitation link for a shared video: /i/<code> keeps the referral, utm tells video shares apart. Short, so the QR stays easy to scan. */
export function videoInviteLink(origin: string, code: string): string {
  const url = new URL(`/i/${encodeURIComponent(code)}`, origin);
  url.searchParams.set("utm_source", "video_share");
  return url.toString();
}

/** What the QR card prints under the code: the link without https:// and query, short enough to type. */
export function shortLinkLabel(link: string): string {
  try {
    const url = new URL(link);
    return `${url.host}${url.pathname}`;
  } catch {
    return link;
  }
}

/**
 * The caption to paste under the video. TikTok and Instagram do not make links in captions clickable,
 * so the caption also points to the QR at the end and to the link in the profile.
 */
export function videoInviteCaption(body: string | null | undefined, link: string, locale: VideoInviteLocale): string {
  const firstLine = (body ?? "").trim().split(/\n+/)[0]?.slice(0, 150).trim() ?? "";
  const call = locale === "ru"
    ? "Присоединяйся к Open Abundance: QR в конце видео или ссылка"
    : "Join Open Abundance: QR at the end of the video or the link";
  return [firstLine, `${call}: ${link}`, "#OpenAbundance"].filter(Boolean).join("\n\n");
}

export const END_CARD_TEXT: Record<VideoInviteLocale, { scan: string; from: (name: string) => string }> = {
  ru: { scan: "Сканируй и заходи", from: (name) => `${name} зовёт тебя в Open Abundance` },
  en: { scan: "Scan to join", from: (name) => `${name} invites you to Open Abundance` }
};
