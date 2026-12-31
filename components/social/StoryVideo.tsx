"use client";
import { useRef, useState } from "react";
import { Maximize, Minimize } from "lucide-react";
import { mentorFeed } from "@/lib/messages/mentorFeed";
import type { AppLocale } from "@/lib/locales";

export function StoryVideo({ src, poster, locale }: { src: string; poster?: string; locale: AppLocale }) {
  const video = useRef<HTMLVideoElement>(null);
  const [expanded, setExpanded] = useState(false);
  const text = mentorFeed[locale === "ru" ? "ru" : "en"];
  async function expand() {
    if (expanded) return setExpanded(false);
    const el = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    try {
      if (el.webkitEnterFullscreen) {
        el.webkitEnterFullscreen();
        return;
      }
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
    } catch { /* Embedded browsers can deny native fullscreen. */ }
    setExpanded(true);
  }
  return (
    <div className={expanded ? "oa-story-player expanded" : "oa-story-player"}
      onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}
      onKeyDown={event => { if (expanded && event.key === "Escape") { event.stopPropagation(); setExpanded(false); } }}>
      <video ref={video} controls playsInline preload="metadata" poster={poster} src={src} />
      <button type="button" aria-label={expanded ? text.close : text.expand} onClick={expand}>
        {expanded ? <Minimize size={21} /> : <Maximize size={21} />}
      </button>
    </div>
  );
}
