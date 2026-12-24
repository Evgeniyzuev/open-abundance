"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { classifySwipe } from "@/lib/swipe";
import { trackProductEvent } from "@/lib/productAnalytics";
import {
  ARCHETYPES,
  GUESS_EVERY,
  PLAY_CARDS,
  PLAY_GAME_NAME,
  type PlayAnswer,
  type PlayLocale,
  type Trait,
  guessFor,
  isTrait,
  playResult,
  scoreAnswers
} from "@/lib/playGame";
import s from "./PlayGame.module.css";

const STORAGE_KEY = "oa.playGame";

const UI = {
  ru: {
    intro: "Свайпай карточки: «хочу» или «не моё». Через 2 минуты Нова покажет, чего ты хочешь на самом деле, и каким ты можешь быть через 3 года.",
    start: "Играть",
    yes: "Хочу",
    no: "Не моё",
    jokeYes: "Это я 😅",
    jokeNo: "Не про меня",
    personYes: "Хочу так же",
    madeUp: "Персонаж придуман, путь типичный",
    guessYes: "Да, угадала",
    guessNo: "Нет",
    guessMiss: "Поняла, ищу дальше 🔍",
    guessHit: "Есть! Запомнила 💜",
    friend: (name: string) => `Твой друг получил «${name}». А ты кто?`,
    resultEyebrow: "Твой результат",
    future: "Ты через 3 года",
    wishes: "Чего ты хочешь",
    noWishes: "Ты осторожен с желаниями. Это тоже ответ: начнём с малого.",
    step: "Первый шаг на 2 минуты",
    stepDone: "Готово",
    stepCta: "Сделать с Новой",
    rate: "Насколько точно угадала?",
    thanks: "Спасибо! Это помогает Нове угадывать лучше.",
    share: "Отправить другу",
    copied: "Ссылка скопирована",
    again: "Сыграть ещё раз",
    shareText: (name: string) => `Нова угадала: я «${name}». Проверь, кто ты:`
  },
  en: {
    intro: "Swipe the cards: «want» or «not me». In 2 minutes Nova will show what you really want and who you could be in 3 years.",
    start: "Play",
    yes: "Want",
    no: "Not me",
    jokeYes: "That's me 😅",
    jokeNo: "Not me",
    personYes: "Want the same",
    madeUp: "A made-up hero on a typical path",
    guessYes: "Yes, right",
    guessNo: "No",
    guessMiss: "Got it, looking further 🔍",
    guessHit: "Yes! Noted 💜",
    friend: (name: string) => `Your friend got «${name}». Who are you?`,
    resultEyebrow: "Your result",
    future: "You in 3 years",
    wishes: "What you want",
    noWishes: "You are careful with wishes. That's an answer too: let's start small.",
    step: "First step, 2 minutes",
    stepDone: "Done",
    stepCta: "Do it with Nova",
    rate: "How accurate was the guess?",
    thanks: "Thank you! This helps Nova guess better.",
    share: "Send to a friend",
    copied: "Link copied",
    again: "Play again",
    shareText: (name: string) => `Nova guessed: I'm «${name}». See who you are:`
  }
} as const;

type Phase = "intro" | "card" | "guess" | "result";

/**
 * Two-minute swipe game for a newcomer: cards (dreams, jokes, made-up heroes, showy wins, «what matters more»),
 * Nova guesses on the way, and the end is a picture of the person. Guest-only, no sign-in, no money.
 */
export default function PlayGame() {
  const [locale, setLocale] = useState<PlayLocale>("ru");
  const [phase, setPhase] = useState<Phase>("intro");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<PlayAnswer[]>([]);
  const [missed, setMissed] = useState<Trait[]>([]);
  const [hits, setHits] = useState(0);
  const [confirmed, setConfirmed] = useState<Trait[]>([]);
  const [guess, setGuess] = useState<{ trait: Trait; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [from, setFrom] = useState<Trait | null>(null);
  const [rated, setRated] = useState<number | null>(null);
  const [stepDone, setStepDone] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const ui = UI[locale];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lang = params.get("lang");
    setLocale(lang === "en" || lang === "ru" ? lang : navigator.language?.toLowerCase().startsWith("ru") ? "ru" : "en");
    const friend = params.get("from");
    if (isTrait(friend)) setFrom(friend);
    trackProductEvent("play_opened", { from: isTrait(friend) ? friend : null, source: params.get("utm_source") });
  }, []);

  const card = PLAY_CARDS[index];
  const result = useMemo(() => (phase === "result" ? playResult(answers, locale, missed, PLAY_CARDS, confirmed) : null), [phase, answers, locale, missed, confirmed]);

  function begin() {
    setPhase("card");
    trackProductEvent("play_started", {});
  }

  function answer(choice: PlayAnswer["choice"]) {
    if (!card) return;
    const next = [...answers, { key: card.key, choice }];
    setAnswers(next);
    setDrag(0);
    const nextIndex = index + 1;
    if (nextIndex >= PLAY_CARDS.length) {
      finish(next);
      return;
    }
    setIndex(nextIndex);
    if (nextIndex % GUESS_EVERY === 0) {
      setGuess(guessFor(scoreAnswers(next, PLAY_CARDS, missed, confirmed), locale, [...missed, ...confirmed]));
      setPhase("guess");
    }
  }

  function answerGuess(right: boolean) {
    if (!guess) return;
    if (right) { setHits((value) => value + 1); setConfirmed((list) => [...list, guess.trait]); }
    else setMissed((list) => [...list, guess.trait]);
    trackProductEvent("play_guess", { trait: guess.trait, right });
    setToast(right ? ui.guessHit : ui.guessMiss);
    window.setTimeout(() => setToast(null), 1400);
    setGuess(null);
    setPhase("card");
  }

  function finish(all: PlayAnswer[]) {
    const final = playResult(all, locale, missed, PLAY_CARDS, confirmed);
    setPhase("result");
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ type: final.type, wishes: final.wishes, at: Date.now() })); } catch { /* private mode */ }
    trackProductEvent("play_finished", { type: final.type, second: final.second, likes: all.filter((a) => a.choice === "yes").length, guess_hits: hits });
  }

  function restart() {
    setAnswers([]); setMissed([]); setConfirmed([]); setHits(0); setIndex(0); setRated(null); setStepDone(false); setPhase("card");
    trackProductEvent("play_restarted", {});
  }

  async function share() {
    if (!result) return;
    const url = `${window.location.origin}/play?from=${result.type}&utm_source=play_share`;
    const text = ui.shareText(result.archetype.name[locale]);
    trackProductEvent("play_shared", { type: result.type });
    if (navigator.share) {
      await navigator.share({ title: PLAY_GAME_NAME[locale], text, url }).catch(() => null);
      return;
    }
    await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => null);
    setToast(ui.copied);
    window.setTimeout(() => setToast(null), 1400);
  }

  function rate(value: number) {
    setRated(value);
    trackProductEvent("play_rated", { value, type: result?.type ?? null });
  }

  function onPointerDown(event: React.PointerEvent) { start.current = { x: event.clientX, y: event.clientY }; }
  function onPointerMove(event: React.PointerEvent) { if (start.current) setDrag(event.clientX - start.current.x); }
  function onPointerUp(event: React.PointerEvent) {
    if (!start.current || !card || card.options) { start.current = null; setDrag(0); return; }
    const swipe = classifySwipe(event.clientX - start.current.x, event.clientY - start.current.y);
    start.current = null;
    if (swipe === "right") answer("yes");
    else if (swipe === "left") answer("no");
    else setDrag(0);
  }

  const progress = Math.round((Math.min(index, PLAY_CARDS.length) / PLAY_CARDS.length) * 100);
  const yesLabel = card?.kind === "joke" ? ui.jokeYes : card?.kind === "person" ? ui.personYes : ui.yes;
  const noLabel = card?.kind === "joke" ? ui.jokeNo : ui.no;
  const signUpHref = result ? `/?utm_source=play&utm_campaign=${result.type}` : "/?utm_source=play";

  return (
    <main className={s.page} lang={locale}>
      <header className={s.top}>
        <span className={s.brand}>{PLAY_GAME_NAME[locale]}</span>
        {phase === "card" || phase === "guess" ? <span className={s.counter}>{Math.min(index + 1, PLAY_CARDS.length)} / {PLAY_CARDS.length}</span> : null}
      </header>
      {phase === "card" || phase === "guess" ? <div className={s.bar}><span style={{ width: `${progress}%` }} /></div> : null}

      {phase === "intro" ? (
        <section className={s.intro}>
          <img className={s.nova} src="/nova-fox-robot.webp" alt="" />
          {from ? <p className={s.friend}>{ARCHETYPES[from].emoji} {ui.friend(ARCHETYPES[from].name[locale])}</p> : null}
          <h1>{PLAY_GAME_NAME[locale]}</h1>
          <p>{ui.intro}</p>
          <button type="button" className={s.primary} onClick={begin}>{ui.start}</button>
        </section>
      ) : null}

      {phase === "card" && card ? (
        <section className={s.stage}>
          <article
            key={card.key}
            className={s.card}
            style={{ background: card.gradient, transform: `translateX(${drag}px) rotate(${drag / 18}deg)` }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { start.current = null; setDrag(0); }}
          >
            {drag > 40 ? <span className={`${s.stamp} ${s.stampYes}`}>{yesLabel}</span> : null}
            {drag < -40 ? <span className={`${s.stamp} ${s.stampNo}`}>{noLabel}</span> : null}
            <span className={s.emoji} aria-hidden="true">{card.emoji}</span>
            <h2>{card.title[locale]}</h2>
            {card.text ? <p>{card.text[locale]}</p> : null}
            {card.kind === "person" ? <small className={s.madeUp}>{ui.madeUp}</small> : null}
          </article>
          {card.options ? (
            <div className={s.options}>
              {card.options.map((option, i) => (
                <button key={i} type="button" className={s.option} onClick={() => answer(i as 0 | 1)}>{option.label[locale]}</button>
              ))}
            </div>
          ) : (
            <div className={s.actions}>
              <button type="button" className={s.no} onClick={() => answer("no")}>✕ {noLabel}</button>
              <button type="button" className={s.yes} onClick={() => answer("yes")}>♥ {yesLabel}</button>
            </div>
          )}
        </section>
      ) : null}

      {phase === "guess" && guess ? (
        <section className={s.guess}>
          <img className={s.nova} src="/nova-fox-robot.webp" alt="" />
          <p className={s.bubble}>{guess.text}</p>
          <div className={s.actions}>
            <button type="button" className={s.no} onClick={() => answerGuess(false)}>{ui.guessNo}</button>
            <button type="button" className={s.yes} onClick={() => answerGuess(true)}>{ui.guessYes}</button>
          </div>
        </section>
      ) : null}

      {phase === "result" && result ? (
        <section className={s.result}>
          <div className={s.hero}>
            <span className={s.eyebrow}>{ui.resultEyebrow}</span>
            <span className={s.typeEmoji} aria-hidden="true">{result.archetype.emoji}</span>
            <h1>{result.archetype.name[locale]}</h1>
            <p className={s.traits}>{traitLine(result.type, result.second, locale)}</p>
          </div>
          <div className={s.block}>
            <h3>{ui.future}</h3>
            <p>{result.archetype.future[locale]}</p>
          </div>
          <div className={s.block}>
            <h3>{ui.wishes}</h3>
            {result.wishes.length ? <ol>{result.wishes.map((wish) => <li key={wish}>{wish}</li>)}</ol> : <p>{ui.noWishes}</p>}
          </div>
          <div className={`${s.block} ${s.stepBlock}`}>
            <h3>{ui.step}</h3>
            <p>{result.archetype.step[locale]}</p>
            <div className={s.actions}>
              <button type="button" className={s.no} disabled={stepDone} onClick={() => { setStepDone(true); trackProductEvent("play_step_done", { type: result.type }); }}>{stepDone ? "✓" : ui.stepDone}</button>
              <a className={s.yes} href={signUpHref} onClick={() => trackProductEvent("play_cta", { type: result.type })}>{ui.stepCta}</a>
            </div>
          </div>
          <div className={s.block}>
            <h3>{ui.rate}</h3>
            {rated === null ? (
              <div className={s.rate}>
                {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" onClick={() => rate(value)}>{value}</button>)}
              </div>
            ) : <p>{ui.thanks}</p>}
          </div>
          <div className={s.actions}>
            <button type="button" className={s.no} onClick={restart}>{ui.again}</button>
            <button type="button" className={s.primary} onClick={() => void share()}>{ui.share}</button>
          </div>
        </section>
      ) : null}

      {toast ? <div className={s.toast} role="status">{toast}</div> : null}
    </main>
  );
}

function traitLine(top: Trait, second: Trait, locale: PlayLocale): string {
  const words = { ru: { freedom: "свобода", create: "своё дело", warmth: "близкие", adventure: "впечатления", status: "признание", mastery: "рост", health: "энергия", calm: "надёжность" },
    en: { freedom: "freedom", create: "own thing", warmth: "close people", adventure: "experiences", status: "recognition", mastery: "growth", health: "energy", calm: "certainty" } }[locale];
  return `${words[top]} · ${words[second]}`;
}
