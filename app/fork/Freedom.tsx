"use client";

import { useEffect, useRef, useState } from "react";
import { Music, VolumeX, X, ChevronLeft } from "lucide-react";
import { boat, boats, additions, tinySteps, days, freedom as ui } from "@/lib/messages/freedom";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import s from "./freedom.module.css";

import { mapRu } from "@/lib/messages/possibilities";
import { storyOrder, type Reply } from "@/lib/storyRoute";

export default function Freedom({
  account,
  url,
  close,
  openMap,
  direct,
  route,
}: {
  openMap: () => void;
  direct: boolean;
  route: Parameters<typeof storyOrder>[2];
  account: string;
  url: string;
  close: () => void;
}) {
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
  const [chapter, setChapter] = useState(direct);
  const [previous, setPrevious] = useState<{ reply: Reply; wish: string } | null>(null);
  const [branch, setBranch] = useState(0);
  const [take, setTake] = useState(0);
  const day = chapter ? boats[branch] : days[choice];
  const order = chapter ? storyOrder(choice, previous?.reply ?? null, route) : [0, 1, 2];
  const text = chapter ? boat : ui;
  const action = chapter
    ? take === 2
      ? day.pair
      : day.action + " " + tinySteps[take]
    : company === "together"
      ? day.pair
      : day.action;
  function back() {
    if (chapter && !page && previous) {
      setChapter(false);
      go(5);
      setWish(previous.wish);
      setReply(previous.reply);
    } else go(reply ? page : page - 1);
  }
  const image = chapter ? [0, 0, day.image, day.image, 3, 3][page] : [0, 1, day.image, 2, 3, 3][page];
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
      aria-label={text.title}
      className={s.story}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className={s.frame}>
        <div
          key={page}
          className={s.art}
          style={{ backgroundImage: "url(/fork/" + (chapter ? "boat-" : "day-") + image + ".webp)" }}
        />
        <div className={s.top}>
          <button disabled={busy || (!page && !(chapter && previous))} aria-label={ui.back} onClick={back}>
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
              <small>{text.intro}</small>
              <h2>{text.title}</h2>
              <p>{chapter ? boat[previous?.reply === "no" ? "open" : company] : ui.morning}</p>
            </>
          )}
          {page === 1 && (
            <>
              <h2>{text.start}</h2>
              {order.map((i) => (
                <button
                  key={(chapter ? boats : days)[i].label}
                  onClick={() => {
                    if (chapter) setBranch(i);
                    else setChoice(i);
                    go(2);
                  }}
                >
                  {(chapter ? boats : days)[i].label}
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
          {page === 3 && chapter && (
            <>
              <h2>{boat.question}</h2>
              {boat.answers.map((answer, i) => (
                <button
                  key={answer}
                  onClick={() => {
                    setTake(i);
                    setWish(day.wish + additions[i]);
                    go(4);
                  }}
                >
                  {answer}
                </button>
              ))}
            </>
          )}
          {page === 3 && !chapter && (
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
              <small>{text.evening}</small>
              <h2>
                {chapter
                  ? boats[branch].endings[take]
                  : ui[(company + "Text") as "soloText" | "togetherText" | "openText"]}
              </h2>
            </>
          )}
          {[0, 2, 4].includes(page) && (
            <button className={s.gold} onClick={() => go(page + 1)}>
              {ui.forward} →
            </button>
          )}
          {page === 5 && !reply && (
            <>
              <h2>{text.ask}</h2>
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
              <h2>{reply === "no" ? text.skip : text.wait}</h2>
              <button onClick={() => go(1)}>{ui.rethink}</button>
            </>
          )}
          {(reply === "yes" || reply === "keep") && (
            <>
              {reply === "yes" && (
                <>
                  <small>{ui.step}</small>
                  <p>{action}</p>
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
          {!chapter && reply && (
            <button
              className={s.gold}
              disabled={busy}
              onClick={() => {
                setPrevious({ reply, wish });
                setChapter(true);
                go(0);
              }}
            >
              {boat.next}
            </button>
          )}
          {reply && <button disabled={busy} onClick={openMap}>{mapRu.entry}</button>}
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
