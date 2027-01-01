"use client";
import { useEffect, useRef, useState } from "react";
import { X, Compass, ArrowLeft } from "lucide-react";
import { TRAITS, type Trait } from "@/lib/playGame";
import { learnTraits, updateStoredProfile } from "@/lib/interestProfile";
import {
  doors,
  optionsFor,
  readMarks,
  reactions,
  type Door,
  type Reaction,
  type MapMarks,
} from "@/lib/possibilities";
import { mapRu as t } from "@/lib/messages/possibilities";
import { trials } from "@/lib/messages/fork";
import s from "./possibilities.module.css";

export default function Possibilities({
  account,
  preferences,
  close,
}: {
  account: string;
  preferences: Trait[];
  close: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const key = "oa.map.v1." + (account || "guest");
  const [marks, setMarks] = useState<MapMarks>({});
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [door, setDoor] = useState<Door | null>(null);
  const [selected, select] = useState<Trait | null>(null);
  const [answered, answer] = useState(false);
  useEffect(() => {
    const el = box.current!;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    try {
      const saved = readMarks(localStorage.getItem(key));
      setMarks(saved);
      setRemember(Object.keys(saved).length > 0);
    } catch {
      setError(true);
    }
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, [key]);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
    box.current?.querySelector("h2")?.focus({ preventScroll: true });
  }, [door, selected, answered]);
  function write(next: MapMarks) {
    try {
      if (Object.keys(next).length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setError(false);
      setRemember(Object.keys(next).length > 0);
      return true;
    } catch {
      setError(true);
      return false;
    }
  }
  function mark(id: Trait, value: Reaction) {
    const next = { ...marks, [id]: value };
    setMarks(next);
    // A mark on the map is a choice of content: it teaches the feed (lib/interestProfile.ts), changed marks count again.
    if (marks[id] !== value) updateStoredProfile((profile) => learnTraits(profile, [{ trait: id, signal: value === "more" ? "want" : value === "pass" ? "notMine" : "glance" }]));
    answer(true);
    if (remember) write(next);
  }
  const marked = TRAITS.filter((id) => marks[id]);
  function cards(ids: readonly Trait[]) {
    return ids.map((id) => (
      <button
        key={id}
        className={s.card}
        onClick={() => {
          select(id);
          answer(!!marks[id]);
          setConfirm(false);
        }}
      >
        <span style={{ backgroundImage: "url(/challenges/scenes/" + trials[id].image + ".webp)" }} />
        <strong>
          {trials[id].label}
          {marks[id] && <small>{t.marks[marks[id]!]}</small>}
        </strong>
        →
      </button>
    ));
  }
  const item = selected && trials[selected];
  const reply = selected && answered && marks[selected];
  return (
    <dialog
      ref={box}
      aria-label={t.title}
      className={s.map}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className={s.bar}>
        <Compass size={21} />
        {t.title}
        <button aria-label={t.close} onClick={close}>
          <X />
        </button>
      </div>
      <div className={s.body} aria-live="polite">
        {selected && item ? (
          <>
            <div
              className={s.art}
              style={{
                backgroundImage:
                  "linear-gradient(transparent 25%,#092e34ee),url(/challenges/scenes/" + item.image + ".webp)",
              }}
            >
              <small>{t.minute}</small>
              <h2 tabIndex={-1}>{item.label}</h2>
            </div>
            {!reply ? (
              <>
                <p>{item.moment}</p>
                <p className={s.note}>{item.action}</p>
                <strong>{t.question}</strong>
                {reactions.map((r) => (
                  <button className={r === "more" ? s.go : undefined} key={r} onClick={() => mark(selected, r)}>
                    {t[r]}
                  </button>
                ))}
              </>
            ) : (
              <>
                <small>{t.marks[reply]}</small>
                {reply === "more" ? (
                  <>
                    <b>{t.guess}</b>
                    <p>{t.guessText[selected]}</p>
                    <strong>{t.suggest}</strong>
                    <p className={s.note}>{item.next}</p>
                  </>
                ) : (
                  <p>{reply === "maybe" ? t.maybeText : t.passText}</p>
                )}
                <button onClick={() => answer(false)}>{t.edit}</button>
              </>
            )}
            <button
              onClick={() => {
                select(null);
                setConfirm(false);
              }}
            >
              <ArrowLeft size={16} /> {door ? t.choose : t.title}
            </button>
          </>
        ) : door ? (
          <>
            <small>{t.doors[door][0]}</small>
            <h2 tabIndex={-1}>{t.doors[door][1]}</h2>
            {cards(optionsFor(door, marks, preferences))}
            <button
              onClick={() => {
                setDoor(null);
                setConfirm(false);
              }}
            >
              <ArrowLeft size={16} />
              {t.back}
            </button>
          </>
        ) : (
          <>
            <h2 tabIndex={-1}>{t.start}</h2>
            <p>{t.intro}</p>
            {(Object.keys(doors) as Door[]).map((d) => (
              <button
                key={d}
                onClick={() => {
                  setDoor(d);
                  setConfirm(false);
                }}
              >
                {t.doors[d][0]} →
              </button>
            ))}
            {marked.length > 0 && (
              <>
                <h3>{t.collected}</h3>
                {cards(marked)}
              </>
            )}
            <details>
              <summary>{t.all}</summary>
              {cards(TRAITS)}
            </details>
          </>
        )}
        {marked.length > 0 ? (
          <footer>
            <small>{remember ? t.remembered : t.temporary}</small>
            {(!remember || error) && (
              <button className={s.go} onClick={() => write(marks)}>
                {t.save}
              </button>
            )}
            {confirm ? (
              <>
                <p>{t.confirm}</p>
                <button
                  onClick={() => {
                    if (!remember || write({})) {
                      setMarks({});
                      answer(false);
                      setConfirm(false);
                    }
                  }}
                >
                  {t.remove}
                </button>
                <button onClick={() => setConfirm(false)}>{t.cancel}</button>
              </>
            ) : (
              <button onClick={() => setConfirm(true)}>{remember ? t.forget : t.clear}</button>
            )}
          </footer>
        ) : (
          <small>{t.empty}</small>
        )}
        {error && <p role="alert">{t.error}</p>}
      </div>
    </dialog>
  );
}
