"use client";

import { Check, Copy, Download, Link2, QrCode, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import { useUserContext } from "@/components/UserProvider";
import { trackClientEvent } from "@/lib/clientAnalytics";
import type { FeedMedia, FeedPost } from "@/lib/socialFeed";
import { loadMyInviteCode } from "@/lib/myInviteCode";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { videoInviteCaption, videoInviteLink, type VideoInviteLocale } from "@/lib/videoInvite";

const TEXT = {
  ru: {
    title: "Поделиться видео",
    make: "Видео с моим QR",
    making: (percent: number) => `Готовлю видео… ${percent}%`,
    send: "Отправить в TikTok, Instagram, YouTube",
    download: "Скачать видео",
    copyLink: "Скопировать ссылку",
    copied: "Скопировано",
    captionCopied: "Подпись со ссылкой скопирована: вставь её под видео.",
    hint: "В конце видео появится QR с твоим приглашением. В TikTok и Instagram ссылки в подписи не кликаются, поэтому QR.",
    original: "Этот браузер не умеет добавлять QR, отправим видео как есть, ссылка будет в подписи.",
    error: "Не получилось подготовить видео. Попробуй ещё раз или скопируй ссылку.",
    noLink: "Не удалось получить твою ссылку приглашения."
  },
  en: {
    title: "Share video",
    make: "Video with my QR",
    making: (percent: number) => `Preparing video… ${percent}%`,
    send: "Send to TikTok, Instagram, YouTube",
    download: "Download video",
    copyLink: "Copy link",
    copied: "Copied",
    captionCopied: "Caption with your link copied: paste it under the video.",
    hint: "Your invitation QR appears at the end of the video. TikTok and Instagram captions don't make links clickable, hence the QR.",
    original: "This browser can't add the QR, so the video goes as is with the link in the caption.",
    error: "Couldn't prepare the video. Try again or copy the link.",
    noLink: "Couldn't load your invitation link."
  }
} as const;

/** The uploaded video of a feed post, if it has one. */
export function feedPostVideo(post: FeedPost): FeedMedia | null {
  return post.media.find((item) => item.media_type === "video" && Boolean(item.media_url)) ?? null;
}

/**
 * Share a feed video with one's own invitation: the browser re-encodes the clip with an end card
 * (QR + name + short link), then the system share sheet sends the file to TikTok, Instagram, YouTube or any app.
 * Where files can't be shared (desktop, some in-app browsers) the video is downloaded and the caption copied.
 */
export default function VideoShareSheet({ post, video, onClose }: { post: FeedPost; video: FeedMedia; onClose: () => void }) {
  const { locale: appLocale, profile, t, user } = useUserContext();
  const locale: VideoInviteLocale = appLocale === "ru" ? "ru" : "en";
  const text = TEXT[locale];
  const [link, setLink] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "rendering" | "ready" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; url: string; branded: boolean } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void loadMyInviteCode(user?.id ?? null).then((code) => {
      if (active) setLink(code ? videoInviteLink(window.location.origin, code) : null);
      if (active && !code) setNote(text.noLink);
    });
    return () => { active = false; };
  }, [post.id, text.noLink, user?.id]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const caption = link ? videoInviteCaption(post.body, link, locale) : "";
  const name = profile?.display_name?.trim() || (profile?.username ? `@${profile.username}` : "Open Abundance");

  async function make() {
    if (!link) return;
    setState("rendering");
    setProgress(0);
    setNote(null);
    try {
      const source = await loadVideo(post.id, video);
      let blob = source;
      let branded = true;
      try {
        const { renderVideoWithInvite } = await import("@/lib/videoInviteRender");
        blob = await renderVideoWithInvite(source, { link, name, locale, onProgress: setProgress });
      } catch (renderError) {
        console.warn("Video QR end card failed, sharing the original.", renderError);
        branded = false;
        setNote(text.original);
      }
      setResult({ blob, url: URL.createObjectURL(blob), branded });
      setState("ready");
      void trackClientEvent("feed_video_share_prepared", { post_id: post.id, branded });
    } catch {
      setState("error");
      setNote(text.error);
    }
  }

  async function copy(value: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }

  async function send() {
    if (!result) return;
    const file = new File([result.blob], "open-abundance.mp4", { type: "video/mp4" });
    // TikTok and Instagram drop the shared text, so the caption also goes to the clipboard.
    const captionCopied = await copy(caption);
    try {
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: caption });
        void trackClientEvent("feed_video_shared", { post_id: post.id, method: "native", branded: result.branded });
      } else {
        download(result.url);
        void trackClientEvent("feed_video_shared", { post_id: post.id, method: "download", branded: result.branded });
      }
      if (captionCopied) setNote(text.captionCopied);
    } catch {
      // A cancelled share is not an error.
    }
  }

  async function copyLink() {
    if (!link || !(await copy(link))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
    void trackClientEvent("feed_video_shared", { post_id: post.id, method: "copy_link" });
  }

  return (
    <Sheet className="video-share-sheet" closeLabel={t("app.common.close")} title={text.title} titleId="video-share-title" onClose={onClose}>
      {result ? <video className="video-share-preview" src={result.url} controls playsInline /> : null}
      {state === "ready" && result ? (
        <>
          <button className="challenge-primary-action" type="button" onClick={() => void send()}>
            <Share2 size={16} aria-hidden="true" />{text.send}
          </button>
          <button className="secondary-button" type="button" onClick={() => download(result.url)}>
            <Download size={16} aria-hidden="true" />{text.download}
          </button>
        </>
      ) : (
        <button className="challenge-primary-action" type="button" disabled={!link || state === "rendering"} onClick={() => void make()}>
          <QrCode size={16} aria-hidden="true" />
          {state === "rendering" ? text.making(Math.round(progress * 100)) : text.make}
        </button>
      )}
      <button className="secondary-button" type="button" disabled={!link} onClick={() => void copyLink()}>
        {copied ? <Check size={16} aria-hidden="true" /> : link ? <Copy size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
        {copied ? text.copied : text.copyLink}
      </button>
      {note ? <p className="video-share-note">{note}</p> : <p className="video-share-note">{text.hint}</p>}
    </Sheet>
  );
}

function download(url: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "open-abundance.mp4";
  anchor.click();
}

async function accessToken(): Promise<string> {
  const { data } = await getBrowserSupabaseClient().auth.getSession();
  return data.session?.access_token ?? "";
}

/** The signed storage link first; the app's own media route if that one has expired or is blocked. */
async function loadVideo(postId: string, video: FeedMedia): Promise<Blob> {
  const urls = [video.media_url, `/api/social/content/${postId}/media?mediaId=${encodeURIComponent(video.id)}`].filter((url): url is string => Boolean(url));
  const token = await accessToken();
  for (const url of [...new Set(urls)]) {
    try {
      const sameOrigin = url.startsWith("/");
      const response = await fetch(url, { cache: "no-store", headers: sameOrigin && token ? { Authorization: `Bearer ${token}` } : undefined });
      if (response.ok) return await response.blob();
    } catch {
      // Try the next source.
    }
  }
  throw new Error("Video unavailable.");
}
