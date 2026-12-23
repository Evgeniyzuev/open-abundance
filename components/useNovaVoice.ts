"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// The browser may use a remote recognition service. Only start after an explicit opt-in.
type Dictation = {
  lang: string;
  start(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  onerror: () => void;
};
type Mic = new () => Dictation;

function microphone() {
  const api = window as Window & { SpeechRecognition?: Mic; webkitSpeechRecognition?: Mic };
  return api.SpeechRecognition ?? api.webkitSpeechRecognition;
}

export function useNovaVoice(enabled: boolean, locale: string, setInput: (update: (text: string) => string) => void) {
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const mic = useRef<Dictation | null>(null);
  const consent = useRef(false);
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  const [canDictate, setCanDictate] = useState(false);
  const [mode, setMode] = useState<"idle" | "listening" | "waiting" | "speaking" | "error">("idle");
  const stop = useCallback(() => {
    const current = mic.current;
    mic.current = null;
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis?.cancel();
    }
    current?.abort();
    setMode("idle");
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const synth = window.speechSynthesis;
    const refresh = () => setVoice(synth?.getVoices().find(v =>
      v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === locale));
    refresh();
    setCanDictate(!!microphone());
    const hide = () => { if (document.hidden) stop(); };
    synth?.addEventListener("voiceschanged", refresh);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      synth?.removeEventListener("voiceschanged", refresh);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [enabled, locale, stop]);

  function speak(text: string) {
    if (utterance.current) return stop();
    if (!enabled || !voice || !text.trim()) return;
    stop();
    try {
      const line = new SpeechSynthesisUtterance(text);
      utterance.current = line;
      line.voice = voice;
      line.lang = voice.lang;
      line.onstart = () => { if (utterance.current === line) setMode("speaking"); };
      const finish = (failed: boolean) => {
        if (utterance.current !== line) return;
        utterance.current = null;
        setMode(failed ? "error" : "idle");
      };
      line.onend = () => finish(false);
      line.onerror = () => finish(true);
      setMode("waiting");
      window.speechSynthesis.speak(line);
    } catch { stop(); setMode("error"); }
  }

  function dictate(warning: string) {
    if (mic.current) return stop();
    const Recognition = microphone();
    if (!enabled || !Recognition) return;
    stop();
    if (!consent.current && !window.confirm(warning)) return;
    consent.current = true;
    try {
      const session = new Recognition();
      mic.current = session;
      session.lang = locale === "ru" ? "ru-RU" : locale;
      const finish = (failed: boolean) => {
        if (mic.current !== session) return;
        mic.current = null;
        setMode(failed ? "error" : "idle");
      };
      session.onend = () => finish(false);
      session.onerror = () => finish(true);
      session.onresult = event => {
        if (mic.current !== session) return;
        const text = event.results[0]?.[0]?.transcript.trim();
        if (text) setInput(value => [value.trimEnd(), text].filter(Boolean).join(" "));
        finish(!text);
      };
      setMode("listening");
      session.start();
    } catch { stop(); setMode("error"); }
  }
  return { speak, dictate, canDictate, canSpeak: !!voice, mode, stop };
}
