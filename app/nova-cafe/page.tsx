"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Pause, Play } from "lucide-react";
import { detectPreferredLocale, loadMessages, translate, type AppLocale } from "@/lib/i18n";
import type { createPortrait } from "./portrait";
import styles from "./scene.module.css";

export default function NovaCafe() {
  const mount = useRef<HTMLDivElement>(null);
  const [locale, setLocale] = useState<AppLocale>();
  const [scene, setScene] = useState<Awaited<ReturnType<typeof createPortrait>>>();
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(true);

  useEffect(() => {
    const lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : detectPreferredLocale();
    void loadMessages(lang).then(() => setLocale(lang));
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    const host = mount.current!;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    import("./portrait").then(({ createPortrait }) => createPortrait(host)).then(value => {
      if (cancelled) return value.dispose();
      dispose = value.dispose;
      setScene(value);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      dispose?.();
      motion.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const sync = () => scene?.play(!paused && !document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [paused, scene]);

  return (
    <main className={styles.cafe} lang={locale}>
      <div className={styles.frame}>
        <div ref={mount} className={styles.art} role="img" aria-label={locale && translate(locale, "nova.cafe")} />
        {locale && <header>
          <button aria-label={translate(locale, "core.story.back")} onClick={() => {
            if (document.referrer.startsWith(location.origin + "/")) history.back();
            else location.assign("/");
          }}><ChevronLeft /></button>
          <h1>{translate(locale, "nova.cafe")}</h1>
          {failed ? <span>{translate(locale, "nova.still")}</span> :
            <button disabled={!scene} aria-label={translate(locale, paused ? "p2p.ad.resume" : "p2p.ad.pause")}
              onClick={() => setPaused(!paused)}>{paused ? <Play size={19} /> : <Pause size={19} />}</button>}
        </header>}
      </div>
    </main>
  );
}
