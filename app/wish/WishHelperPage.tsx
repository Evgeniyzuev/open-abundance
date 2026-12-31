"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bell, Check, Copy, Heart, Share2, Users } from "lucide-react";
import {
  cleanHelperState,
  dayNumber,
  dayTip,
  findHelper,
  pick,
  startDate,
  type Answers,
  type HelperLocale,
  type HelperState,
  type ShareMode
} from "@/lib/wishHelpers";
import { capturePendingReferral } from "@/lib/guestIdentity";
import { loadMyInviteCode, withInviteCode } from "@/lib/myInviteCode";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { trackClientEvent } from "@/lib/clientAnalytics";
import { rememberNoticed, rememberReturn } from "@/lib/wishHelperReturn";
import s from "./wish.module.css";

type View = "intro" | "questions" | "plan" | "home" | "urge" | "slip";

const UI = {
  ru: {
    start: "Составить план за минуту",
    noSignup: "Без регистрации. Ответы остаются на твоём телефоне.",
    from: (name: string, together: boolean) => (together ? `${name} бросает и зовёт тебя` : `От ${name}, с заботой`),
    back: "Назад",
    next: "Дальше",
    step: (i: number, n: number) => `Вопрос ${i} из ${n}`,
    startToday: "Начинаю сегодня",
    startTomorrow: "Начну завтра",
    why: "Ради чего ты бросаешь? (по желанию)",
    whyPlaceholder: "например, чтобы бегать с детьми",
    go: "Поехали",
    day: (n: number) => (n ? `День ${n}` : "Старт завтра"),
    tip: "Мысль дня",
    body: "Что уже меняется",
    nextBody: (h: number) => (h < 1 ? `через ${Math.max(1, Math.round(h * 60))} мин` : h < 48 ? `через ${Math.round(h)} ч` : `через ${Math.round(h / 24)} дн.`),
    checkin: "Сегодня без сигарет",
    checked: "День отмечен",
    urges: (n: number) => `Переждано тяг: ${n}`,
    save: "Сохранить план и включить напоминания",
    saveText: "Нова будет писать утром и вечером, считать дни и деньги. План не потеряется.",
    keep: "Чтобы план не потерялся",
    remind: "Напоминать в 9:00 и 21:00",
    reminding: "Напоминания включены: 9:00 и 21:00",
    remindFail: "Не получилось включить напоминания. Попробуй позже.",
    who: "Кому ещё это поможет?",
    whoText: "Перешли тому, кому это будет полезно. Без упрёков: или «это для тебя», или «давай вместе».",
    sendFor: "Это для тебя",
    sendTogether: "Давай бросим вместе",
    copied: "Ссылка скопирована",
    copy: "Скопировать ссылку",
    manual: "Скопируй ссылку:",
    timer: "Осталось",
    nextStep: "Следующий шаг",
    passedToast: (n: number) => `Ты переждал(а) тягу. Уже ${n}. Каждая следующая слабее.`,
    continue: "Продолжаю",
    reset: "Начать план заново",
    resetConfirm: "Начать заново? Счётчик дней обнулится.",
    sources: "Источники",
    openApp: "Открыть Open Abundance"
  },
  en: {
    start: "Make a plan in one minute",
    noSignup: "No sign-up. Your answers stay on your phone.",
    from: (name: string, together: boolean) => (together ? `${name} is quitting and invites you` : `From ${name}, with care`),
    back: "Back",
    next: "Next",
    step: (i: number, n: number) => `Question ${i} of ${n}`,
    startToday: "Start today",
    startTomorrow: "Start tomorrow",
    why: "Why are you quitting? (optional)",
    whyPlaceholder: "e.g. to run with my kids",
    go: "Let's go",
    day: (n: number) => (n ? `Day ${n}` : "Starts tomorrow"),
    tip: "Thought of the day",
    body: "What's changing",
    nextBody: (h: number) => (h < 1 ? `in ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `in ${Math.round(h)} h` : `in ${Math.round(h / 24)} days`),
    checkin: "Smoke-free today",
    checked: "Day checked",
    urges: (n: number) => `Cravings ridden out: ${n}`,
    save: "Save the plan and turn on reminders",
    saveText: "Nova will write morning and evening, counting days and money. Your plan won't get lost.",
    keep: "Keep your plan",
    remind: "Remind me at 9:00 and 21:00",
    reminding: "Reminders on: 9:00 and 21:00",
    remindFail: "Couldn't turn on reminders. Try again later.",
    who: "Who else would this help?",
    whoText: "Send it to someone it would help. No lectures: either «this is for you» or «let's do it together».",
    sendFor: "This is for you",
    sendTogether: "Let's quit together",
    copied: "Link copied",
    copy: "Copy link",
    manual: "Copy the link:",
    timer: "Left",
    nextStep: "Next step",
    passedToast: (n: number) => `You rode out a craving. That's ${n}. Each one gets weaker.`,
    continue: "Carry on",
    reset: "Restart the plan",
    resetConfirm: "Start over? The day counter resets.",
    sources: "Sources",
    openApp: "Open Open Abundance"
  }
};

const storageKey = (slug: string) => `oa.wishHelper.${slug}`;
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function WishHelperPage({ slug, locale, mode, sender }: { slug: string; locale: HelperLocale; mode: ShareMode | "self"; sender: string | null }) {
  const helper = findHelper(slug)!;
  const t = UI[locale];
  const [view, setView] = useState<View>("intro");
  const [state, setState] = useState<HelperState | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [qIndex, setQIndex] = useState(0);
  const [numberDraft, setNumberDraft] = useState("");
  const [startsToday, setStartsToday] = useState(true);
  const [why, setWhy] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [reminding, setReminding] = useState(false);
  const [toast, setToast] = useState("");
  const [manualLink, setManualLink] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [urgeStart, setUrgeStart] = useState(0);
  const [urgeStep, setUrgeStep] = useState(0);
  const synced = useRef("");

  const remindersKey = `${storageKey(slug)}.remind`;

  // Restore: the device copy first, then the account copy if the device has none.
  useEffect(() => {
    let active = true;
    let local: HelperState | null = null;
    try { local = cleanHelperState(JSON.parse(localStorage.getItem(storageKey(slug)) ?? "null"), helper); } catch { /* fresh start */ }
    if (local) { setState(local); setView("home"); }
    try { setReminding(localStorage.getItem(remindersKey) === "1"); } catch { /* not known */ }
    const params = new URLSearchParams(location.search);
    const ref = params.get("ref");
    if (ref) void capturePendingReferral(ref, location.pathname + location.search).catch(() => {});
    void trackClientEvent("wish_helper_opened", { slug, mode, returning: Boolean(local) });
    void (async () => {
      try {
        const session = (await getBrowserSupabaseClient().auth.getSession()).data.session;
        const user = session?.user;
        if (!user || !active) return;
        setUserId(user.id);
        void loadMyInviteCode(user.id).then((code) => active && setInviteCode(code));
        const remote = cleanHelperState((user.user_metadata?.wish_helpers as Record<string, unknown> | undefined)?.[slug], helper);
        if (!local && remote) {
          setState(remote);
          setView("home");
          synced.current = JSON.stringify(remote);
        }
        // Back from sign-in: keep the plan on the account and turn on the reminders asked for before.
        if (params.get("save") === "1") {
          history.replaceState(null, "", location.pathname);
          void turnOnReminders();
        }
      } catch { /* the page works without an account */ }
    })();
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => { active = false; window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the device copy and, when signed in, the account copy in step.
  useEffect(() => {
    if (!state) return;
    const json = JSON.stringify(state);
    try { localStorage.setItem(storageKey(slug), json); } catch { /* memory only */ }
    if (!userId || synced.current === json) return;
    synced.current = json;
    void (async () => {
      try {
        const supabase = getBrowserSupabaseClient();
        const user = (await supabase.auth.getSession()).data.session?.user;
        const all = { ...((user?.user_metadata?.wish_helpers as Record<string, unknown> | undefined) ?? {}), [slug]: state };
        await supabase.auth.updateUser({ data: { wish_helpers: all } });
      } catch { /* the device copy stays */ }
    })();
  }, [state, userId, slug]);

  useEffect(() => { window.scrollTo(0, 0); }, [view, qIndex]);

  const flash = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 3500);
  }, []);

  async function turnOnReminders() {
    try {
      const response = await fetchWithSupabaseAuth("/api/wish-helpers/remind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, locale, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
      }, { authRequired: true });
      const payload = (await response.json().catch(() => ({}))) as { id?: string };
      if (!response.ok || !payload.id) throw new Error("not saved");
      rememberNoticed(payload.id, slug);
      try { localStorage.setItem(remindersKey, "1"); } catch { /* shown for this visit */ }
      setReminding(true);
      flash(t.reminding);
      void trackClientEvent("wish_helper_reminders_on", { slug });
    } catch {
      flash(t.remindFail);
    }
  }

  function goSignIn() {
    rememberReturn(`/wish/${slug}?save=1`);
    void trackClientEvent("wish_helper_signin", { slug });
    window.location.assign(`/?auth=signin&utm_source=wish_helper&utm_campaign=${slug}`);
  }

  // ── questions ──
  const question = helper.questions[qIndex];
  function answer(value: number) {
    const next = { ...answers, [question.id]: value };
    setAnswers(next);
    if (qIndex + 1 < helper.questions.length) {
      setQIndex(qIndex + 1);
      setNumberDraft("");
    } else {
      setView("plan");
      void trackClientEvent("wish_helper_planned", { slug });
    }
  }

  const plan = useMemo(() => helper.plan(state?.answers ?? answers, startsToday, locale), [helper, state, answers, startsToday, locale]);

  function begin() {
    const moment = new Date();
    const next: HelperState = { answers, start: startDate(moment, startsToday), why: why.trim() || undefined, urges: 0, slips: 0, checkins: [] };
    setNow(moment);
    setState(next);
    setView("home");
    void trackClientEvent("wish_helper_started", { slug, today: startsToday });
  }

  // ── urge ──
  const urgeSeconds = helper.urge.minutes * 60;
  const urgeLeft = urgeStart ? Math.max(0, urgeSeconds - Math.floor((now.getTime() - urgeStart) / 1000)) : urgeSeconds;
  useEffect(() => {
    if (view !== "urge") return;
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, [view]);
  useEffect(() => {
    if (view !== "urge" || !urgeStart) return;
    const perStep = urgeSeconds / helper.urge.steps.length;
    const auto = Math.min(helper.urge.steps.length - 1, Math.floor((urgeSeconds - urgeLeft) / perStep));
    setUrgeStep((current) => Math.max(current, auto));
  }, [urgeLeft, urgeStart, urgeSeconds, view, helper.urge.steps.length]);

  function openUrge() {
    setUrgeStart(Date.now());
    setUrgeStep(0);
    setNow(new Date());
    setView("urge");
    void trackClientEvent("wish_helper_urge", { slug, hasPlan: Boolean(state) });
  }
  function urgePassed() {
    const urges = (state?.urges ?? 0) + 1;
    if (state) setState({ ...state, urges });
    setView(state ? "home" : "intro");
    flash(t.passedToast(urges));
    void trackClientEvent("wish_helper_urge_passed", { slug });
  }
  function urgeSlip() {
    if (state) setState({ ...state, slips: state.slips + 1 });
    setView("slip");
    void trackClientEvent("wish_helper_slip", { slug });
  }

  // ── share ──
  async function share(kind: ShareMode) {
    const base = new URL(`/wish/${slug}?m=${kind}`, location.origin).toString();
    const link = withInviteCode(base, inviteCode);
    const text = pick(helper.shareText[kind], locale);
    try {
      if (navigator.share) await navigator.share({ text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        flash(t.copied);
      }
      void trackClientEvent("wish_helper_shared", { slug, kind, signedIn: Boolean(userId) });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setManualLink(`${text}\n${link}`);
    }
  }

  const shareCard = (
    <section className={s.card}>
      <h3>{t.who}</h3>
      <p>{t.whoText}</p>
      <button className={s.cta} onClick={() => void share("for")}><Heart size={18} />{t.sendFor}</button>
      <button className={s.secondary} onClick={() => void share("together")}><Users size={18} />{t.sendTogether}</button>
      {manualLink ? (
        <label className={s.manual}>{t.manual}<textarea readOnly value={manualLink} onFocus={(e) => e.target.select()} /></label>
      ) : null}
    </section>
  );

  const urgeButton = (
    <button className={s.urge} onClick={openUrge}>{helper.emoji} {pick(helper.urge.button, locale)}</button>
  );

  const footer = (
    <footer className={s.footer}>
      <p>{pick(helper.notDoctor, locale)}</p>
      <details>
        <summary>{t.sources}</summary>
        <ul>{helper.sources.map((src) => <li key={src.url}><a href={src.url} target="_blank" rel="noreferrer">{src.title}</a></li>)}</ul>
      </details>
      <a href="/">{t.openApp}</a>
    </footer>
  );

  // ── views ──
  let body: React.ReactNode;
  if (view === "urge") {
    const step = helper.urge.steps[urgeStep];
    const mm = Math.floor(urgeLeft / 60);
    const ss = String(urgeLeft % 60).padStart(2, "0");
    const isWhy = urgeStep === helper.urge.steps.length - 1;
    body = (
      <>
        <header className={s.bar}><button onClick={() => setView(state ? "home" : "intro")} aria-label={t.back}><ArrowLeft size={20} /></button><span>{pick(helper.urge.button, locale)}</span><span /></header>
        <p className={s.lead}>{pick(helper.urge.intro, locale)}</p>
        <div className={s.breath} aria-hidden><span /></div>
        <div className={s.timer} aria-live="polite">{t.timer} {mm}:{ss}</div>
        <section className={s.card}>
          <small>{urgeStep + 1} / {helper.urge.steps.length}</small>
          <h2>{pick(step.title, locale)}</h2>
          <p>{isWhy && state?.why ? `«${state.why}». ` : ""}{pick(step.detail, locale)}</p>
          {urgeStep < helper.urge.steps.length - 1 ? <button className={s.secondary} onClick={() => setUrgeStep(urgeStep + 1)}>{t.nextStep}</button> : null}
        </section>
        <button className={s.cta} onClick={urgePassed}><Check size={18} />{pick(helper.urge.passed, locale)}</button>
        <button className={s.secondary} onClick={() => { setUrgeStart(Date.now()); setUrgeStep(0); setNow(new Date()); }}>{pick(helper.urge.still, locale)}</button>
        <button className={s.quiet} onClick={urgeSlip}>{pick(helper.urge.slip, locale)}</button>
      </>
    );
  } else if (view === "slip") {
    body = (
      <>
        <h2>{locale === "ru" ? "Это не конец" : "This is not the end"}</h2>
        <p className={s.lead}>{pick(helper.urge.slipText, locale)}</p>
        <button className={s.cta} onClick={() => setView(state ? "home" : "intro")}>{t.continue}</button>
      </>
    );
  } else if (view === "questions") {
    body = (
      <>
        <header className={s.bar}>
          <button onClick={() => (qIndex ? setQIndex(qIndex - 1) : setView("intro"))} aria-label={t.back}><ArrowLeft size={20} /></button>
          <span>{t.step(qIndex + 1, helper.questions.length)}</span><span />
        </header>
        <h2>{pick(question.title, locale)}</h2>
        {question.hint ? <p className={s.lead}>{pick(question.hint, locale)}</p> : null}
        {question.options ? (
          <div className={s.options}>
            {question.options.map((option) => (
              <button key={option.value} className={s.option} onClick={() => answer(option.value)}>{pick(option.label, locale)}</button>
            ))}
          </div>
        ) : question.number ? (
          <form className={s.numberForm} onSubmit={(e) => { e.preventDefault(); const n = Number(numberDraft.replace(",", ".")); answer(Number.isFinite(n) && n > 0 ? Math.min(n, question.number!.max) : question.number!.defaults[locale]); }}>
            <label>
              <input inputMode="decimal" autoFocus value={numberDraft} onChange={(e) => setNumberDraft(e.target.value.replace(/[^\d.,]/g, "").slice(0, 7))} placeholder={pick(question.number.placeholder, locale)} />
              <span>{pick(question.number.unit, locale)}</span>
            </label>
            <button className={s.cta} type="submit">{t.next}</button>
          </form>
        ) : null}
      </>
    );
  } else if (view === "plan") {
    body = (
      <>
        <small className={s.kicker}>{helper.emoji} {pick(helper.title, locale)}</small>
        <div className={s.toggle} role="group">
          <button className={startsToday ? s.on : ""} onClick={() => setStartsToday(true)}>{t.startToday}</button>
          <button className={!startsToday ? s.on : ""} onClick={() => setStartsToday(false)}>{t.startTomorrow}</button>
        </div>
        <h2>{plan.headline}</h2>
        {plan.care ? <p className={s.care}>{plan.care}</p> : null}
        <ol className={s.steps}>
          {plan.steps.map((step) => <li key={step.title}><b>{step.title}</b>{step.detail ? <span>{step.detail}</span> : null}</li>)}
        </ol>
        <label className={s.why}>{t.why}<input value={why} maxLength={140} onChange={(e) => setWhy(e.target.value)} placeholder={t.whyPlaceholder} /></label>
        <button className={s.cta} onClick={begin}>{t.go}</button>
      </>
    );
  } else if (view === "home" && state) {
    const hours = (now.getTime() - new Date(state.start).getTime()) / 3_600_000;
    const day = dayNumber(state.start, now);
    const stats = helper.stats(state.answers, hours, locale);
    const body0 = helper.milestone(Math.max(hours, 0), locale);
    const checkedToday = state.checkins.includes(localDay(now));
    const shareDay = helper.shareDays.includes(day);
    const todayPlan = helper.plan(state.answers, day >= 1, locale);
    body = (
      <>
        <small className={s.kicker}>{helper.emoji} {pick(helper.title, locale)}</small>
        <h1>{t.day(day)}</h1>
        {day >= 1 ? (
          <div className={s.stats}>{stats.map((stat) => <div key={stat.label}><b>{stat.value}</b><span>{stat.label}</span></div>)}</div>
        ) : null}
        {urgeButton}
        {state.urges ? <p className={s.note}>{t.urges(state.urges)}</p> : null}
        {shareDay ? shareCard : null}
        <section className={s.card}>
          <small>{day >= 1 ? t.tip : todayPlan.headline}</small>
          {day >= 1 ? <p>{dayTip(helper, day, locale)}</p> : (
            <ol className={s.steps}>{todayPlan.steps.map((step) => <li key={step.title}><b>{step.title}</b>{step.detail ? <span>{step.detail}</span> : null}</li>)}</ol>
          )}
          {day >= 1 ? (
            <button className={checkedToday ? s.done : s.secondary} disabled={checkedToday} onClick={() => setState({ ...state, checkins: [...state.checkins, localDay(now)] })}>
              <Check size={18} />{checkedToday ? t.checked : t.checkin}
            </button>
          ) : null}
        </section>
        {day >= 1 && (body0.now || body0.next) ? (
          <section className={s.card}>
            <small>{t.body}</small>
            {body0.now ? <p>✓ {body0.now}</p> : null}
            {body0.next ? <p className={s.note}>{body0.next.title}: {t.nextBody(body0.next.inHours)}</p> : null}
          </section>
        ) : null}
        {!userId ? (
          <section className={s.card}>
            <h3>{t.keep}</h3>
            <p>{t.saveText}</p>
            <button className={s.cta} onClick={goSignIn}><Bell size={18} />{t.save}</button>
          </section>
        ) : reminding ? (
          <p className={s.note}><Bell size={14} /> {t.reminding}</p>
        ) : (
          <button className={s.secondary} onClick={() => void turnOnReminders()}><Bell size={18} />{t.remind}</button>
        )}
        {!shareDay ? shareCard : null}
        <button className={s.quiet} onClick={() => { if (window.confirm(t.resetConfirm)) { setState(null); setAnswers({}); setQIndex(0); setView("intro"); try { localStorage.removeItem(storageKey(slug)); } catch { /* ok */ } } }}>{t.reset}</button>
      </>
    );
  } else {
    const intro = helper.intro[mode];
    body = (
      <>
        <div className={s.emoji} aria-hidden>{helper.emoji}</div>
        {sender ? <small className={s.kicker}>{t.from(sender, mode === "together")}</small> : null}
        <h1>{pick(intro.headline, locale)}</h1>
        <p className={s.lead}>{pick(intro.text, locale)}</p>
        <button className={s.cta} onClick={() => { setView("questions"); setQIndex(0); void trackClientEvent("wish_helper_begin", { slug, mode }); }}>{t.start}</button>
        <p className={s.note}>{t.noSignup}</p>
        {urgeButton}
        {shareCard}
      </>
    );
  }

  return (
    <main className={s.page} lang={locale}>
      <div className={s.inner}>
        {body}
        {toast ? <div className={s.toast} role="status">{toast}</div> : null}
        {view !== "urge" ? footer : null}
      </div>
    </main>
  );
}
