"use client";

import { localVoice, playLocalSpeech, watchVoices } from "@/lib/localSpeech";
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
  const utterance = useRef<{ cancel(): void } | null>(null);
  const mic = useRef<Dictation | null>(null);
  const consent = useRef(false);
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();
  const [canDictate, setCanDictate] = useState(false);
  const [mode, setMode] = useState<"idle" | "listening" | "waiting" | "speaking" | "error">("idle");
  const stop = useCallback(() => {
    const current = mic.current;
    mic.current = null;
    if (utterance.current) {
      const speech = utterance.current;
      utterance.current = null;
      speech.cancel();
    }
    current?.abort();
    setMode("idle");
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const unsubscribe = watchVoices(() => setVoice(localVoice(locale)));
    setCanDictate(!!microphone());
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      unsubscribe();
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
      const session = { cancel: () => {} };
      utterance.current = session;
      setMode("waiting");
      session.cancel = playLocalSpeech(text, locale, voice.voiceURI,
        () => { if (utterance.current === session) setMode("speaking"); },
        failed => {
          if (utterance.current !== session) return;
          utterance.current = null;
          setMode(failed ? "error" : "idle");
        });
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
