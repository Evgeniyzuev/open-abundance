"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { classifySwipe } from "@/lib/swipe";
import { trackProductEvent } from "@/lib/productAnalytics";
import {
  ARCHETYPES,
  DAY2_CARDS,
  GUESS_EVERY,
  PLAY_GAME_NAME,
  ROLE_LABELS,
  ROLES,
  TRAIT_WORDS,
  type PlayAnswer,
  type PlayCard,
  type PlayLocale,
  type Role,
  type Trait,
  deckFor,
  evidenceFor,
  guessFor,
  insightsFor,
  isRole,
  isTrait,
  playGuestQuest,
  playResult,
  scoreAnswers,
  sharedWithFriend
} from "@/lib/playGame";
import { renderPlayCard } from "@/lib/playShareCard";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { storeGuestQuest } from "@/lib/guestQuest";
import { consumePlayAfterSignup } from "@/lib/firstScreenTest";
import { learnTraits, updateStoredProfile } from "@/lib/interestProfile";
import s from "./PlayGame.module.css";

const STORAGE_KEY = "oa.playGame";
const DAY_MS = 86400000;

type Saved = {
  role: Role | null;
  answers: PlayAnswer[];
  missed: Trait[];
  confirmed: Trait[];
  finishedAt: number;
  day2Done?: boolean;
  stepChecked?: "done" | "not_yet" | null;
};

const UI = {
  ru: {
    intro: "Свайпай карточки: «хочу» или «не моё». Через 2 минуты Нова покажет, чего ты хочешь, почему она так решила и каким ты можешь быть через 3 года.",
    honest: "Бесплатно, без регистрации и без вложений.",
    start: "Играть",
    roleQ: "Сначала одно: чем ты сейчас занимаешься?",
    yes: "Хочу",
    no: "Не моё",
    jokeYes: "Это я 😅",
    jokeNo: "Не про меня",
    pathYes: "Хочу так же",
    pathLabel: "Типичный путь",
    guessYes: "Да, угадала",
    guessNo: "Нет",
    guessMiss: "Поняла, ищу дальше 🔍",
    guessHit: "Есть! Запомнила 💜",
    friend: (name: string) => `Друг прислал свой результат: «${name}». А ты кто?`,
    resultEyebrow: "Твой результат",
    why: "Почему так",
    whyConfirmed: (word: string) => `На догадку Новы был ответ «да»: главное для тебя сейчас ${word}.`,
    future: "Ты через 3 года",
    wishes: "Чего ты хочешь",
    noWishes: "С желаниями ты осторожничаешь. Это тоже ответ: начнём с малого.",
    friendShared: (words: string) => `С другом у вас общее: ${words}.`,
    friendDiff: (mine: string, theirs: string) => `Вы с другом разные: у тебя ${mine}, у друга ${theirs}. Есть о чём поговорить.`,
    step: "Первый шаг на 2 минуты",
    stepDone: "Готово",
    stepCta: "Сделать с Новой",
    stepCtaHint: "Откроется приложение Open Abundance: вход по почте или Google, бесплатно. Нова поможет со следующим шагом.",
    tomorrow: "Завтра",
    tomorrowText: "Нова спросит, как прошёл первый шаг, и откроет новую колоду из 8 карточек. Итог уточнится.",
    rate: "Насколько точно угадала?",
    thanks: "Спасибо! Это помогает Нове угадывать лучше.",
    share: "Отправить картинку",
    copied: "Ссылка скопирована",
    saved: "Картинка сохранена",
    again: "Сыграть заново",
    shareText: (name: string) => `Нова угадала: я «${name}». А ты кто? Сыграй 2 минуты:`,
    backTitle: "С возвращением!",
    backStep: (step: string) => `Вчера твой первый шаг был: «${step}». Получилось?`,
    backYes: "Да, сделано",
    backNo: "Пока нет",
    backYesReply: "Отлично. Это и есть движение. Держи новую колоду 👇",
    backNoReply: "Нормально, бывает. Сделай его сегодня, это 2 минуты. А пока новая колода 👇",
    day2Start: "Открыть новую колоду",
    day2Wait: "Вторая колода пройдена. Новые карточки появятся, загляни через пару дней."
  },
  en: {
    intro: "Swipe the cards: «want» or «not me». In 2 minutes Nova will show what you want, why she thinks so, and who you could be in 3 years.",
    honest: "Free, no sign-up, no payments.",
    start: "Play",
    roleQ: "First, one thing: what do you do now?",
    yes: "Want",
    no: "Not me",
    jokeYes: "That's me 😅",
    jokeNo: "Not me",
    pathYes: "Want the same",
    pathLabel: "A typical path",
    guessYes: "Yes, right",
    guessNo: "No",
    guessMiss: "Got it, looking further 🔍",
    guessHit: "Yes! Noted 💜",
    friend: (name: string) => `A friend sent their result: «${name}». Who are you?`,
    resultEyebrow: "Your result",
    why: "Why this",
    whyConfirmed: (word: string) => `You said «yes» to Nova's guess: what matters most now is ${word}.`,
    future: "You in 3 years",
    wishes: "What you want",
    noWishes: "You are careful with wishes. That's an answer too: let's start small.",
    friendShared: (words: string) => `You and your friend share: ${words}.`,
    friendDiff: (mine: string, theirs: string) => `You and your friend differ: you're about ${mine}, they're about ${theirs}. Something to talk about.`,
    step: "First step, 2 minutes",
    stepDone: "Done",
    stepCta: "Do it with Nova",
    stepCtaHint: "Opens the Open Abundance app: sign in with email or Google, free. Nova helps with the next step.",
    tomorrow: "Tomorrow",
    tomorrowText: "Nova will ask how your first step went and open a new deck of 8 cards. Your result will get sharper.",
    rate: "How accurate was the guess?",
    thanks: "Thank you! This helps Nova guess better.",
    share: "Send the picture",
    copied: "Link copied",
    saved: "Picture saved",
    again: "Play again",
    shareText: (name: string) => `Nova guessed: I'm «${name}». Who are you? Play for 2 minutes:`,
    backTitle: "Welcome back!",
    backStep: (step: string) => `Yesterday your first step was: «${step}». Did it work out?`,
    backYes: "Yes, done",
    backNo: "Not yet",
    backYesReply: "Great. That's real movement. Here's a new deck 👇",
    backNoReply: "That's fine. Do it today, it takes 2 minutes. Meanwhile, a new deck 👇",
    day2Start: "Open the new deck",
    day2Wait: "The second deck is done too. New cards are coming, check back in a couple of days."
  }
} as const;

type Phase = "intro" | "role" | "card" | "guess" | "result" | "back";

function load(): Saved | null {
  try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null; } catch { return null; }
}
function save(value: Saved) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* private mode */ }
}

/**
 * Two-minute swipe game for a newcomer: one «what do you do» tap, then cards (dreams, jokes, typical paths, showy wins,
 * «what matters more»), Nova's guesses on the way, and a result that shows which of the person's own taps led to it.
 * The next day: «did the first step work?» and a new deck. Guest-only, no sign-in, no money.
 */
export default function PlayGame() {
  const [locale, setLocale] = useState<PlayLocale>("ru");
  const [phase, setPhase] = useState<Phase>("intro");
  const [role, setRole] = useState<Role | null>(null);
  const [deck, setDeck] = useState<PlayCard[]>(deckFor(null));
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<PlayAnswer[]>([]);
  const [missed, setMissed] = useState<Trait[]>([]);
  const [confirmed, setConfirmed] = useState<Trait[]>([]);
  const [guess, setGuess] = useState<{ trait: Trait; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [friend, setFriend] = useState<Trait[]>([]);
  const [rated, setRated] = useState<number | null>(null);
  const [stepDone, setStepDone] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [backReply, setBackReply] = useState<string | null>(null);
  const [day2, setDay2] = useState(false);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const ui = UI[locale];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lang = params.get("lang");
    setLocale(lang === "en" || lang === "ru" ? lang : navigator.language?.toLowerCase().startsWith("ru") ? "ru" : "en");
    const from = [params.get("from"), params.get("from2")].filter(isTrait);
    setFriend(from);
    const previous = load();
    if (previous?.finishedAt) {
      setSaved(previous);
      setRole(isRole(previous.role) ? previous.role : null);
      setAnswers(previous.answers ?? []);
      setMissed(previous.missed ?? []);
      setConfirmed(previous.confirmed ?? []);
      const nextDay = new Date(previous.finishedAt).toDateString() !== new Date().toDateString() && Date.now() - previous.finishedAt > DAY_MS / 3;
      setPhase(nextDay && !previous.day2Done ? "back" : "result");
    }
    trackProductEvent("play_opened", { from: from[0] ?? null, source: params.get("utm_source"), returning: Boolean(previous?.finishedAt) });
  }, []);

  const card = deck[index];
  const result = useMemo(() => (phase === "result" ? playResult(answers, locale, missed, undefined, confirmed) : null), [phase, answers, locale, missed, confirmed]);
  const evidence = useMemo(() => (result ? evidenceFor(answers, result.type, locale) : []), [result, answers, locale]);
  const insights = useMemo(() => (result ? insightsFor(answers, locale) : []), [result, answers, locale]);

  function begin() {
    setPhase("role");
    trackProductEvent("play_started", {});
  }

  function chooseRole(value: Role) {
    setRole(value);
    setDeck(deckFor(value));
    setIndex(0);
    setPhase("card");
    trackProductEvent("play_role", { role: value });
  }

  function answer(choice: PlayAnswer["choice"]) {
    if (!card) return;
    const next = [...answers, { key: card.key, choice }];
    setAnswers(next);
    setDrag(0);
    const nextIndex = index + 1;
    if (nextIndex >= deck.length) {
      finish(next);
      return;
    }
    setIndex(nextIndex);
    if (!day2 && nextIndex % GUESS_EVERY === 0) {
      setGuess(guessFor(scoreAnswers(next, undefined, missed, confirmed), locale, [...missed, ...confirmed]));
      setPhase("guess");
    }
  }

  function answerGuess(right: boolean) {
    if (!guess) return;
    if (right) setConfirmed((list) => [...list, guess.trait]);
    else setMissed((list) => [...list, guess.trait]);
    trackProductEvent("play_guess", { trait: guess.trait, right });
    flash(right ? ui.guessHit : ui.guessMiss);
    setGuess(null);
    setPhase("card");
  }

  function finish(all: PlayAnswer[]) {
    const final = playResult(all, locale, missed, undefined, confirmed);
    const value: Saved = { role, answers: all, missed, confirmed, finishedAt: day2 && saved ? saved.finishedAt : Date.now(), day2Done: day2 || saved?.day2Done, stepChecked: saved?.stepChecked ?? null };
    save(value);
    setSaved(value);
    setPhase("result");
    // The game's result teaches the feed after sign-in (lib/interestProfile.ts): the guessed want first, the second one after.
    updateStoredProfile((profile) => learnTraits(profile, [{ trait: final.type, signal: "want" }, { trait: final.second, signal: "more" }]));
    trackProductEvent(day2 ? "play_day2_finished" : "play_finished", { type: final.type, second: final.second, role, likes: all.filter((a) => a.choice === "yes").length, confirmed: confirmed.length });
  }

  function restart() {
    setAnswers([]); setMissed([]); setConfirmed([]); setIndex(0); setRated(null); setStepDone(false); setDay2(false); setSaved(null); setBackReply(null); setPhase("role");
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ }
    trackProductEvent("play_restarted", {});
  }

  function answerBack(done: boolean) {
    setBackReply(done ? ui.backYesReply : ui.backNoReply);
    if (saved) { const value: Saved = { ...saved, stepChecked: done ? "done" : "not_yet" }; save(value); setSaved(value); }
    trackProductEvent("play_step_checked", { done });
  }

  function openDay2() {
    setDay2(true);
    setDeck(DAY2_CARDS);
    setIndex(0);
    setPhase("card");
    trackProductEvent("play_day2_started", {});
  }

  function flash(text: string) {
    setToast(text);
    window.setTimeout(() => setToast(null), 1500);
  }

  async function share() {
    if (!result) return;
    const url = `${window.location.origin}/play?from=${result.type}&from2=${result.second}&utm_source=play_share`;
    const text = ui.shareText(result.archetype.name[locale]);
    trackProductEvent("play_shared", { type: result.type });
    const blob = await renderPlayCard({ result, locale, url: `${window.location.host}/play` }).catch(() => null);
    const file = blob ? new File([blob], "my-result.png", { type: "image/png" }) : null;
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: PLAY_GAME_NAME[locale], text: `${text} ${url}` }).catch(() => null);
      return;
    }
    if (navigator.share) {
      await navigator.share({ title: PLAY_GAME_NAME[locale], text, url }).catch(() => null);
      return;
    }
    if (blob) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "my-result.png";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    }
    await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => null);
    flash(blob ? ui.saved : ui.copied);
  }

  function rate(value: number) {
    setRated(value);
    trackProductEvent("play_rated", { value, type: result?.type ?? null });
  }

  // A guest's result waits on the device and goes to the new account as the first wish and the first step's answer
  // (lib/guestQuest.ts); someone already signed in keeps their own.
  async function goSignUp(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!result) return;
    event.preventDefault();
    trackProductEvent("play_cta", { type: result.type });
    try {
      const { data } = await getBrowserSupabaseClient().auth.getSession();
      if (!data.session || consumePlayAfterSignup()) storeGuestQuest(playGuestQuest(result, locale));
    } catch {
      // without storage or auth client the person simply answers again inside
    }
    window.location.assign(signUpHref);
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

  const progress = Math.round((Math.min(index, deck.length) / deck.length) * 100);
  const yesLabel = card?.kind === "joke" ? ui.jokeYes : card?.kind === "path" ? ui.pathYes : ui.yes;
  const noLabel = card?.kind === "joke" ? ui.jokeNo : ui.no;
  const signUpHref = result ? `/?auth=signin&utm_source=play&utm_campaign=${result.type}` : "/?auth=signin&utm_source=play";
  const savedType = saved ? playResult(saved.answers, locale, saved.missed, undefined, saved.confirmed) : null;
  const sharedTraits = result && friend.length ? sharedWithFriend([result.type, result.second], friend) : [];
  const friendLine = result && friend.length
    ? sharedTraits.length
      ? ui.friendShared(sharedTraits.map((trait) => TRAIT_WORDS[trait][locale]).join(", "))
      : ui.friendDiff(TRAIT_WORDS[result.type][locale], TRAIT_WORDS[friend[0]][locale])
    : null;
  const lastConfirmed = confirmed.length ? confirmed[confirmed.length - 1] : null;

  return (
    <main className={s.page} lang={locale}>
      <header className={s.top}>
        <span className={s.brand}>{PLAY_GAME_NAME[locale]}</span>
        {phase === "card" || phase === "guess" ? <span className={s.counter}>{Math.min(index + 1, deck.length)} / {deck.length}</span> : null}
      </header>
      {phase === "card" || phase === "guess" ? <div className={s.bar}><span style={{ width: `${progress}%` }} /></div> : null}

      {phase === "intro" ? (
        <section className={s.intro}>
          <img className={s.nova} src="/nova-fox-robot.webp" alt="" />
          {friend[0] ? <p className={s.friend}>{ARCHETYPES[friend[0]].emoji} {ui.friend(ARCHETYPES[friend[0]].name[locale])}</p> : null}
          <h1>{PLAY_GAME_NAME[locale]}</h1>
          <p>{ui.intro}</p>
          <button type="button" className={s.primary} onClick={begin}>{ui.start}</button>
          <a href="/fork">{locale === "ru" ? "Развилка · 12 выборов с Алиной" : "Fork · 12 choices with Alina (RU)"}</a>
          <small className={s.honest}>{ui.honest}</small>
        </section>
      ) : null}

      {phase === "role" ? (
        <section className={s.guess}>
          <img className={s.nova} src="/nova-fox-robot.webp" alt="" />
          <p className={s.bubble}>{ui.roleQ}</p>
          <div className={s.options}>
            {ROLES.map((value) => (
              <button key={value} type="button" className={s.option} onClick={() => chooseRole(value)}>
                {ROLE_LABELS[value].emoji} {ROLE_LABELS[value][locale]}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {phase === "back" && saved && savedType ? (
        <section className={s.guess}>
          <img className={s.nova} src="/nova-fox-robot.webp" alt="" />
          <h1 className={s.backTitle}>{ui.backTitle}</h1>
          <p className={s.bubble}>{backReply ?? ui.backStep(savedType.archetype.step[locale])}</p>
          {backReply ? (
            <button type="button" className={s.primary} onClick={openDay2}>{ui.day2Start}</button>
          ) : (
            <div className={s.actions}>
              <button type="button" className={s.no} onClick={() => answerBack(false)}>{ui.backNo}</button>
              <button type="button" className={s.yes} onClick={() => answerBack(true)}>{ui.backYes}</button>
            </div>
          )}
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
            {card.kind === "path" ? <span className={s.kindChip}>{ui.pathLabel}</span> : null}
            <span className={s.emoji} aria-hidden="true">{card.emoji}</span>
            <h2>{card.title[locale]}</h2>
            {card.text ? <p>{card.text[locale]}</p> : null}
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
            <span className={s.eyebrow}>{ui.resultEyebrow}{role ? ` · ${ROLE_LABELS[role][locale]}` : ""}</span>
            <span className={s.typeEmoji} aria-hidden="true">{result.archetype.emoji}</span>
            <h1>{result.archetype.name[locale]}</h1>
            <p className={s.traits}>{TRAIT_WORDS[result.type][locale]} · {TRAIT_WORDS[result.second][locale]}</p>
          </div>
          <div className={s.block}>
            <h3>{ui.why}</h3>
            {lastConfirmed ? <p>{ui.whyConfirmed(TRAIT_WORDS[lastConfirmed][locale])}</p> : null}
            {evidence.length ? <ul className={s.evidence}>{evidence.map((item) => <li key={item}>«{item}»</li>)}</ul> : null}
            {insights.map((line) => <p key={line} className={s.insight}>{line}</p>)}
            {friendLine ? <p className={s.insight}>{friendLine}</p> : null}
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
              <a className={s.yes} href={signUpHref} onClick={(event) => void goSignUp(event)}>{ui.stepCta}</a>
            </div>
            <small className={s.hint}>{ui.stepCtaHint}</small>
          </div>
          <div className={s.block}>
            <h3>{ui.tomorrow}</h3>
            <p>{saved?.day2Done ? ui.day2Wait : ui.tomorrowText}</p>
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
