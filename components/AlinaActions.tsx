"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { CHARACTER_UI } from "@/lib/novaCharacters";
import { playAlinaClip, type PlayingClip, type ReactionClip } from "@/lib/alinaVoice";
import { getSoundsEnabled } from "@/lib/ui/sound";
import type { Gesture } from "@/lib/alinaMotion";

const preference = "oa.alina.reactions.sound";
type Props = {
  locale: string;
  clip: MutableRefObject<PlayingClip | null>;
  onGesture: (action: Gesture) => void;
};

export default function AlinaActions({ locale, clip, onGesture }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const last = useRef({ hello: 0, tease: 0, time: 0 });
  const labels = CHARACTER_UI[locale === "ru" ? "ru" : "en"];
  useEffect(() => {
    try {
      const saved = localStorage.getItem(preference);
      setEnabled(saved === null ? getSoundsEnabled() : saved === "1");
    } catch { setEnabled(false); }
    const stop = () => { clip.current?.stop(); clip.current = null; };
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [clip, locale]);
  function play(action: Gesture) {
    onGesture(action);
    if (!enabled || (locale !== "ru" && locale !== "en")) return;
    clip.current?.stop();
    setFailed(false);
    const now = performance.now();
    const previous = last.current[action];
    const index = !previous || (action === "hello" && now - last.current.time > 30000)
      ? 1 : (previous + Math.floor(Math.random() * 2)) % 3 + 1;
    last.current[action] = index;
    if (action === "hello") last.current.time = now;
    try {
      clip.current = playAlinaClip(((locale === "en" ? "en-" : "") + action + index) as ReactionClip, error => {
        clip.current = null;
        setFailed(error);
      });
    } catch { setFailed(true); }
  }
  return <div className="alina-actions">
    {failed && <span role="alert">{labels.audioError}</span>}
    <button type="button" onClick={() => play("hello")}>{labels.hello} 👋</button>
    <button type="button" onClick={() => play("tease")}>{labels.tease} 😜</button>
    {(locale === "ru" || locale === "en") && <button type="button" aria-label={labels.sound} aria-pressed={enabled} onClick={() => {
      clip.current?.stop();
      clip.current = null;
      setFailed(false);
      setEnabled(!enabled);
      try { localStorage.setItem(preference, enabled ? "0" : "1"); } catch { /* session only */ }
    }}>{enabled ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>}
  </div>;
}
