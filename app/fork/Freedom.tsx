"use client";

import { useEffect, useRef, useState } from "react";
import { Music, VolumeX, X, ChevronLeft } from "lucide-react";
import { days, freedom as ui } from "@/lib/messages/freedom";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import s from "./freedom.module.css";

type Reply = "yes" | "keep" | "no" | "unsure";

export default function Freedom({ account, url, close }: { account: string; url: string; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [sound, setSound] = useState(false);
  const [page, setPage] = useState(0);
  const [choice, setChoice] = useState(0);
  const [company, setCompany] = useState<"solo" | "together" | "open">("open");
  const [reply, setReply] = useState<Reply | null>(null);
  const [wish, setWish] = useState("");
  const [ask, setAsk] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const day = days[choice];
  const image = [0, 1, day.image, 2, 3, 3][page];
  const prompt = [wish.trim(), ui.prompt].join(". ");
  useEffect(() => {
    const dialog = box.current!;
    const audio = player.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    const hide = () => {
      if (document.hidden) audio.pause();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      audio.pause();
      dialog.close();
      document.body.style.overflow = overflow;
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function go(next: number) {
    setPage(next);
    setNotice("");
    setReply(null);
    setAsk(false);
    box.current?.scrollTo(0, 0);
  }
  async function copy(text: string, message = ui.copied) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(message);
    } catch {
      setNotice(ui.manual);
    }
  }
  async function invite() {
    const link = new URL(url || "/fork", location.origin);
    link.hash = "freedom";
    if (!navigator.share) return copy(link.href, ui.shared);
    try {
      await navigator.share({ title: ui.title, text: ui.invite, url: link.href });
    } catch (e) {
      if ((e as Error).name !== "AbortError") await copy(link.href, ui.shared);
    }
  }
  async function save() {
    const title = wish.trim();
    if (!title || !account || busy || saved.includes(title)) return;
    setBusy(true);
    setNotice("");
    try {
      const {
        data: { session },
      } = await getBrowserSupabaseClient().auth.getSession();
      if (!session || session.user.id !== account) throw Error();
      const response = await fetch("/api/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ title, visibility: "private", publishToFeed: false }),
      });
      if (!response.ok || !(await response.json()).wish?.id) throw Error();
      setSaved((previous) => [...previous, title]);
    } catch {
      setNotice(ui.error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={box}
      aria-label={ui.title}
      className={s.story}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className={s.frame}>
        <div key={page} className={s.art} style={{ backgroundImage: "url(/fork/day-" + image + ".webp)" }} />
        <div className={s.top}>
          <button
            disabled={busy || (!page && !reply)}
            aria-label={ui.back}
            onClick={() => go(reply ? page : page - 1)}
          >
            <ChevronLeft />
          </button>
          <span>{page + 1} / 6</span>
          <audio
            ref={player}
            src="/fork/dawn.mp3"
            preload="none"
            loop
            onPlay={() => setSound(true)}
            onPause={() => setSound(false)}
          />
          <button
            aria-label={sound ? ui.mute : ui.play}
            onClick={() => {
              const audio = player.current!;
              if (audio.paused)
                void audio.play().catch(() => {
                  setSound(false);
                  setNotice(ui.failed);
                });
              else audio.pause();
            }}
          >
            {sound ? <Music /> : <VolumeX />}
          </button>
          <button disabled={busy} aria-label={ui.close} onClick={close}>
            <X />
          </button>
        </div>
        <div className={s.body} aria-live="polite">
          {page === 0 && (
            <>
              <small>{ui.intro}</small>
              <h2>{ui.title}</h2>
              <p>{ui.morning}</p>
            </>
          )}
          {page === 1 && (
            <>
              <h2>{ui.start}</h2>
              {days.map((d, i) => (
                <button
                  key={d.label}
                  onClick={() => {
                    setChoice(i);
                    go(2);
                  }}
                >
                  {d.label}
                </button>
              ))}
            </>
          )}
          {page === 2 && (
            <>
              <small>{day.label}</small>
              <h2>{day.moment}</h2>
            </>
          )}
          {page === 3 && (
            <>
              <h2>{ui.company}</h2>
              {(["solo", "together", "open"] as const).map((key) => (
                <button
                  key={key}
                  onClick={() => {
                    setCompany(key);
                    setWish(day.wish + (key === "solo" ? ui.alone : key === "together" ? ui.with : ""));
                    go(4);
                  }}
                >
                  {ui[key]}
                </button>
              ))}
            </>
          )}
          {page === 4 && (
            <>
              <small>{ui.evening}</small>
              <h2>{ui[(company + "Text") as "soloText" | "togetherText" | "openText"]}</h2>
            </>
          )}
          {[0, 2, 4].includes(page) && (
            <button className={s.gold} onClick={() => go(page + 1)}>
              {ui.forward} →
            </button>
          )}
          {page === 5 && !reply && (
            <>
              <h2>{ui.ask}</h2>
              {(["yes", "keep", "unsure", "no"] as const).map((key) => (
                <button
                  className={key === "yes" ? s.gold : undefined}
                  key={key}
                  onClick={() => {
                    setReply(key);
                    setNotice("");
                  }}
                >
                  {ui[key]}
                </button>
              ))}
            </>
          )}
          {(reply === "no" || reply === "unsure") && (
            <>
              <h2>{reply === "no" ? ui.skip : ui.wait}</h2>
              <button onClick={() => go(1)}>{ui.rethink}</button>
            </>
          )}
          {(reply === "yes" || reply === "keep") && (
            <>
              {reply === "yes" && (
                <>
                  <small>{ui.step}</small>
                  <p>{company === "together" ? day.pair : day.action}</p>
                </>
              )}
              <label>
                {ui.wish}
                <textarea
                  rows={3}
                  disabled={busy}
                  maxLength={120}
                  value={wish}
                  onChange={(e) => {
                    setWish(e.target.value);
                    setNotice("");
                  }}
                />
              </label>
              {!account && <small>{ui.guest}</small>}
              <button
                className={s.gold}
                disabled={busy || !wish.trim() || saved.includes(wish.trim())}
                onClick={() => (account ? save() : copy(wish.trim()))}
              >
                {saved.includes(wish.trim()) ? ui.saved : busy ? ui.saving : account ? ui.private : ui.copy}
              </button>
              {!ask ? (
                <button disabled={!wish.trim()} onClick={() => setAsk(true)}>
                  {ui.nova}
                </button>
              ) : (
                <>
                  <p>{prompt}</p>
                  <small>{ui.note}</small>
                  <button disabled={!wish.trim()} onClick={() => copy(prompt)}>
                    {ui.transfer}
                  </button>
                  <a href="/?view=home.ideas">{ui.chat} ↗</a>
                </>
              )}
            </>
          )}
          {notice && <p role="status">{notice}</p>}
          {reply && (
            <>
              <button disabled={busy} onClick={close}>
                {ui.finish}
              </button>
              {reply === "yes" && <button onClick={invite}>{ui.share}</button>}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
