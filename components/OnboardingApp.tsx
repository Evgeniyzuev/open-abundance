"use client";

import { duoRu } from "@/lib/duo";
import { cleanInviterPath, inviterPathFacts, inviterPathWish, type InviterPath } from "@/lib/inviterPath";
import { localeDirection } from "@/lib/locales";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, LogIn, Mail, Sparkles } from "lucide-react";
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import LegalDisclosure from "@/components/LegalDisclosure";
import { useUserContext, type UserProfile } from "@/components/UserProvider";
import {
  consumePostAuthReward,
  getBrowserSupabaseClient,
  requestEmailOtp,
  signInWithGoogle,
  verifyEmailOtp,
  type AuthMethod,
  type RegistrationReward
} from "@/lib/supabaseClient";
import {
  ONBOARDING_DRAFT_STORAGE_KEY,
  ONBOARDING_LOCALES,
  ONBOARDING_LOCALE_LABELS,
  ONBOARDING_SEEN_STORAGE_KEY,
  detectPreferredOnboardingLocale,
  normalizeOnboardingLocale,
  onboardingContent,
  onboardingText,
  storeOnboardingLocalePreference,
  type OnboardingLocale
} from "@/lib/onboardingContent";
import { trackProductEvent } from "@/lib/productAnalytics";
import { FirstStepQuest } from "@/components/QuestScenes";
import { readLocalGuest } from "@/lib/guestIdentity";
import { readPendingPayTo, type PendingPayTo } from "@/lib/payToLink";
import { readAcquisitionContext, rememberAcquisitionCohort } from "@/lib/acquisition";
import { assignFirstScreenVariant, FIRST_SCREEN_COHORT, hasFinishedPlayGame, isPlayAfterSignupPending, readFirstScreenVariant, type FirstScreenVariant } from "@/lib/firstScreenTest";
import {
  clearGuestQuest,
  consumeOpenQuestsAfterAuth,
  markOpenQuestsAfterAuth,
  openQuestsTab,
  readGuestQuest,
  storeInvitedBy,
  syncGuestQuest
} from "@/lib/guestQuest";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { readPrimaryWish, storePrimaryWish, type PrimaryWishSummary } from "@/lib/wishJourney";

type StoryStepId = "mission" | "stories" | "program";
// "quest": the opening screen for a new guest. The first quest is played before sign-in and the sign-up claims its reward
// (lib/guestQuest.ts). The three story slides stay reachable with "back" from the sign-in screen.
type StepId = StoryStepId | "quest" | "auth" | "email";
type OnboardingState = Record<string, unknown> & {
  firstExperienceCompleted?: boolean;
  firstPlanDraft?: OnboardingDraft;
};
type OnboardingDraft = {
  dailyCoreTarget: number;
  effort: "light" | "steady" | "focused";
  estimatedDays: number | null;
  mainWish: string;
  targetCore: number;
};

const steps: StoryStepId[] = ["mission", "stories", "program"];
// Vertical 9:16 art used as the full-screen background on phones.
const STORY_ARTWORK: Record<StoryStepId, string> = {
  mission: "/onboarding/ai-abundance-path-9-16.jpg",
  stories: "/onboarding/people-stories-9-16.jpg",
  program: "/onboarding/twenty-levels-9-16.jpg"
};
// Wide versions of the slide art: the growth path over the question, people with their wishes over the answer.
const GUEST_QUEST_ART = { question: "/onboarding/growth-path-wide.webp", answer: "/onboarding/people-wishes-wide.webp" };
const PENDING_EMAIL_OTP_STORAGE_KEY = "openAbundancePendingEmailOtp";
const PENDING_EMAIL_OTP_TTL_MS = 15 * 60 * 1000;
const EMAIL_OTP_RESEND_SECONDS = 60;

export function OnboardingGate({ children }: { children: ReactNode }) {
  const { applyServerData, authResolved, holdLevelUps, locale, profile, t, user } = useUserContext();
  const [onboardingSeen, setOnboardingSeen] = useState<boolean | null>(null);
  const [onboardingLocale, setOnboardingLocale] = useState<OnboardingLocale | null>(null);
  // A guest who came by a payment link (/pay/@nick) goes straight to sign-in, with the transfer named above it.
  const [pendingPay, setPendingPay] = useState<PendingPayTo | null>(null);
  const [registrationReward, setRegistrationReward] = useState<RegistrationReward | null>(null);
  const rewardShownRef = useRef(false);
  rewardShownRef.current = Boolean(registrationReward);
  const userId = user?.id ?? null;
  // First-screen test for new guests: undefined until decided, null when the guest is not in it.
  const [firstScreen, setFirstScreen] = useState<FirstScreenVariant | null | undefined>(undefined);
  // In the Telegram Mini App the sign-in runs by itself; if it hasn't finished in 8 s, the sign-in screen shows.
  const [telegramWaitOver, setTelegramWaitOver] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setTelegramWaitOver(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  // After sign-in the quests open first: right away, or when the registration reward window closes.
  const openQuestsAfterAuth = useCallback(() => {
    if (rewardShownRef.current) markOpenQuestsAfterAuth();
    else openQuestsTab();
  }, []);

  // Answers a guest gave in onboarding go to the new account (proofs only: the rewards are claimed in the quests).
  const guestSyncRef = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || guestSyncRef.current === userId) return;
    const guest = readGuestQuest();
    if (!guest) return;
    guestSyncRef.current = userId;
    void syncGuestQuest(guest, (input, init) => fetchWithSupabaseAuth(input, init, { authRequired: true }), locale)
      .then(({ wish }) => {
        clearGuestQuest();
        if (wish && !readPrimaryWish(userId)) storePrimaryWish(userId, wish as PrimaryWishSummary);
        trackProductEvent("guest_quest_saved", { motives: Boolean(guest.motives?.length), wish: Boolean(guest.wish) });
        openQuestsAfterAuth();
      })
      .catch((syncError) => console.warn("Guest quest sync failed", syncError));
  }, [locale, openQuestsAfterAuth, userId]);

  // A person who came by a friend's link starts on the first quest, with the friend's name over it. Asked once per
  // account on this device; the referral is claimed a moment after sign-in, so one later retry.
  useEffect(() => {
    if (!userId) return;
    const key = `oa.invitedEntry.${userId}`;
    try {
      if (window.localStorage.getItem(key)) return;
    } catch {
      return;
    }
    let cancelled = false;
    const ask = async (attempt: number) => {
      const response = await fetchWithSupabaseAuth("/api/referrals/inviter", { cache: "no-store" }, { authRequired: true });
      const payload = (await response.json().catch(() => ({}))) as { name?: string; firstStepDone?: boolean };
      if (cancelled) return;
      if (!payload.name) {
        if (attempt === 0) window.setTimeout(() => void ask(1).catch(() => undefined), 5000);
        else window.localStorage.setItem(key, "none");
        return;
      }
      window.localStorage.setItem(key, "1");
      storeInvitedBy(payload.name);
      if (!payload.firstStepDone) {
        trackProductEvent("invited_entry_opened", {});
        openQuestsAfterAuth();
      }
    };
    void ask(0).catch(() => undefined);
    return () => { cancelled = true; };
  }, [openQuestsAfterAuth, userId]);

  useEffect(() => {
    setOnboardingSeen(readOnboardingSeen());
    const reward = consumePostAuthReward();
    if (reward) {
      setRegistrationReward(reward);
      holdLevelUps(true);
      trackProductEvent("registration_reward_viewed", {
        core_amount: reward.coreAmount,
        wallet_amount: reward.walletAmount,
        version: "first_step_v4"
      });
    }
  }, [holdLevelUps]);

  useEffect(() => {
    setOnboardingLocale(detectPreferredOnboardingLocale());
    // PayToEntry saves the link a moment earlier in the same commit; read it after that.
    const timer = window.setTimeout(() => setPendingPay(readPendingPayTo()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!authResolved || firstScreen !== undefined || onboardingSeen === null) return;
    if (user) {
      setFirstScreen(isPlayAfterSignupPending() ? readFirstScreenVariant() : null);
      return;
    }
    if (onboardingSeen !== false || readPendingPayTo() || isAuthScreenRequested()) {
      setFirstScreen(null);
      return;
    }
    const telegram = (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram;
    const variant = assignFirstScreenVariant({
      pathname: window.location.pathname,
      search: window.location.search,
      acquisition: readAcquisitionContext(),
      // Telegram's script may not be loaded yet: its launch data in the URL counts too (TelegramMiniApp decides there).
      inTelegram: Boolean(telegram?.WebApp?.initData) || window.location.hash.includes("tgWebAppData")
    });
    if (variant) {
      rememberAcquisitionCohort(FIRST_SCREEN_COHORT[variant]);
      trackProductEvent("first_screen_assigned", { variant });
    }
    setFirstScreen(variant);
  }, [authResolved, firstScreen, onboardingSeen, user]);

  // A guest of the game group, or a new Telegram account of it that left the game before the end.
  const sendToGame = firstScreen === "play" && !hasFinishedPlayGame() && (!user || isPlayAfterSignupPending());
  useEffect(() => {
    if (sendToGame) window.location.replace("/play?entry=first");
  }, [sendToGame]);

  const profileCompleted = hasCompletedFirstExperience(profile);

  useEffect(() => {
    if (!user || !profile || profileCompleted) return;
    const draft = readOnboardingDraft();
    void saveProfileCompletion(profile, applyServerData, draft);
  }, [applyServerData, profile, profileCompleted, user]);

  if (onboardingSeen === null) return <StartupRecovery />;

  const authScreenRequested = isAuthScreenRequested();
  const appShell = (
    <>
      {children}
      {user && registrationReward ? (
        <FirstRewardModal
          reward={registrationReward}
          t={t}
          onClose={() => {
            trackProductEvent("registration_reward_closed", {
              core_amount: registrationReward.coreAmount,
              wallet_amount: registrationReward.walletAmount,
              version: "first_step_v4"
            });
            setRegistrationReward(null);
            holdLevelUps(false);
            // A new account starts on "First step": the quest log, not the feed (Oct 29 2026: 4 of 10 new people
            // were left in the feed and never answered it).
            consumeOpenQuestsAfterAuth();
            openQuestsTab();
          }}
        />
      ) : null}
    </>
  );

  // No guest mode inside the app (Evgen, Dec 25 2026): without an account a person gets the game or the sign-in screen.
  // A returning account opens at once from its stored session, before the auth check finishes.
  if (user || (!authResolved && onboardingSeen && !authScreenRequested && hasStoredSession())) return appShell;
  if (!authResolved) return <StartupRecovery />;
  // The Telegram Mini App signs in by itself (components/TelegramMiniApp.tsx draws its own screen meanwhile).
  if (!telegramWaitOver && isTelegramLaunch()) return <StartupRecovery />;

  if (onboardingLocale === null) return <StartupRecovery />;
  if (firstScreen === undefined || sendToGame) return <StartupRecovery />;

  const payBanner = pendingPay ? (
    <div role="status" style={{ margin: "12px auto 0", maxWidth: 520, padding: "12px 16px", borderRadius: 16, background: "var(--surface)", border: "1px solid var(--line-subtle)", textAlign: "center", fontWeight: 700 }}>
      {onboardingLocale === "ru"
        ? `Войдите, чтобы перевести${pendingPay.amount ? ` $${pendingPay.amount}` : ""} @${pendingPay.nickname} без комиссии. Перевод сохранится.`
        : `Sign in to send${pendingPay.amount ? ` $${pendingPay.amount}` : ""} to @${pendingPay.nickname} with no fee. The transfer is kept.`}
    </div>
  ) : null;

  return (
    <>
    {payBanner}
    <OnboardingApp
      key={pendingPay ? "pay" : "default"}
      initialStep={pendingPay || onboardingSeen || authScreenRequested || firstScreen === "play" ? "auth" : "quest"}
      locale={onboardingLocale}
      onLocaleChange={async (nextLocale) => {
        storeOnboardingLocalePreference(nextLocale);
        setOnboardingLocale(nextLocale);
      }}
      onAuthScreenOpened={() => {
        markOnboardingSeen();
        markAuthScreenRequested();
      }}
      onGoogleSignIn={async () => {
        await signInWithGoogle();
      }}
      onEmailOtpRequest={requestEmailOtp}
      onEmailOtpVerify={verifyEmailOtp}
    />
    </>
  );
}

function StartupRecovery() {
  const { t } = useUserContext();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="startup-recovery-screen">
      <section className="startup-recovery-card" aria-live="polite">
        <span className="startup-recovery-spinner" aria-hidden="true" />
        <strong>{t("startup.loading")}</strong>
        {slow ? (
          <>
            <p>{t("startup.slow")}</p>
            <button type="button" onClick={() => window.location.reload()}>{t("startup.retry")}</button>
          </>
        ) : null}
      </section>
    </main>
  );
}

function OnboardingApp({
  initialStep,
  locale,
  onLocaleChange,
  onAuthScreenOpened,
  onEmailOtpRequest,
  onEmailOtpVerify,
  onGoogleSignIn,
}: {
  initialStep: StepId;
  locale: OnboardingLocale;
  onLocaleChange: (locale: OnboardingLocale) => Promise<void>;
  onAuthScreenOpened: () => void;
  onEmailOtpRequest: (email: string) => Promise<void>;
  onEmailOtpVerify: (email: string, token: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
}) {
  const { locale: appLocale, t } = useUserContext();
  const [inviter, setInviter] = useState<string | null>(null);
  const [inviterPath, setInviterPath] = useState<InviterPath | null>(null);
  const [guestPlayed, setGuestPlayed] = useState(false);
  // Answered as a guest before a reload: the quest opens on its summary and reward, not on the question again.
  const [guestMotives] = useState(() => readGuestQuest()?.motives);
  // Once answered, the reward button leads on; "skip" would only compete with it.
  const [questAnswered, setQuestAnswered] = useState(() => Boolean(guestMotives?.length));

  // Came by a friend's link: the first screen names the friend and leads straight to the first quest.
  useEffect(() => {
    let cancelled = false;
    const read = () => readLocalGuest().then(async (guest) => {
      const pending = guest?.pendingReferral;
      if (cancelled || !pending || pending.claimedAt) return;
      const response = await fetch(`/api/referrals/inviter?code=${encodeURIComponent(pending.referralCode)}`, { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as { name?: string; path?: unknown };
      if (!cancelled && payload.name) {
        setInviter(payload.name);
        setInviterPath(cleanInviterPath(payload.path));
      }
    }).catch(() => undefined);
    void read();
    const timer = window.setTimeout(() => void read(), 1200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);
  const appLocaleRef = useRef(appLocale);
  appLocaleRef.current = appLocale;
  const [step, setStep] = useState<StepId>(initialStep);

  // While onboarding is on screen it has its own language: follow it with <html lang> and dir (right-to-left for Arabic).
  // On leaving, hand both back to the app language (the provider only re-applies them when its own locale changes).
  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = localeDirection(locale);
    return () => {
      root.lang = appLocaleRef.current;
      root.dir = localeDirection(appLocaleRef.current);
    };
  }, [locale]);
  const [activeAuthMethod, setActiveAuthMethod] = useState<AuthMethod | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [emailOtpSentTo, setEmailOtpSentTo] = useState<string | null>(null);
  const [emailOtp, setEmailOtp] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const storyStep = step === "mission" || step === "stories" || step === "program";
  const currentIndex = storyStep ? steps.indexOf(step) : steps.length - 1;

  useEffect(() => {
    trackProductEvent("onboarding_viewed", { locale, version: "first_step_v4" });
  }, [locale]);

  useEffect(() => {
    const pendingOtp = readPendingEmailOtp();
    if (!pendingOtp) return;
    const elapsedSeconds = Math.floor((Date.now() - pendingOtp.sentAt) / 1000);
    setEmail(pendingOtp.email);
    setEmailOtpSentTo(pendingOtp.email);
    setResendSeconds(Math.max(0, EMAIL_OTP_RESEND_SECONDS - elapsedSeconds));
    setStep("email");
  }, []);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timeoutId = window.setTimeout(() => setResendSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timeoutId);
  }, [resendSeconds]);

  function goTo(nextStep: StepId) {
    setActionError(null);
    setStep(nextStep);
    trackProductEvent("onboarding_step_viewed", { step: nextStep, version: "first_step_v4" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openAuthScreen() {
    onAuthScreenOpened();
    goTo("auth");
  }

  async function handleGoogleSignIn() {
    setActiveAuthMethod("google");
    setActionError(null);
    trackProductEvent("onboarding_auth_started", { method: "google", retry: false, version: "first_step_v4" });

    try {
      await onGoogleSignIn();
    } catch {
      setActionError(onboardingText(onboardingContent.errors.auth, locale));
      setActiveAuthMethod(null);
    }
  }

  async function handleEmailOtpRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    setEmailOtpSentTo(null);

    if (!isValidEmail(normalizedEmail)) {
      setActionError(onboardingText(onboardingContent.errors.emailInvalid, locale));
      return;
    }

    await sendEmailOtp(normalizedEmail, false);
  }

  async function sendEmailOtp(address: string, retry: boolean) {
    setActiveAuthMethod("email");
    setActionError(null);
    trackProductEvent("onboarding_auth_started", { method: "email", retry, version: "first_step_v4" });

    try {
      await onEmailOtpRequest(address);
      setEmailOtpSentTo(address);
      setEmailOtp("");
      setResendSeconds(EMAIL_OTP_RESEND_SECONDS);
      storePendingEmailOtp(address);
      trackProductEvent("onboarding_auth_email_sent", { method: "email", retry, version: "first_step_v4" });
    } catch {
      setActionError(onboardingText(onboardingContent.errors.emailOtpSend, locale));
    } finally {
      setActiveAuthMethod(null);
    }
  }

  async function handleEmailOtpVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!emailOtpSentTo) return;

    if (!/^\d{6}$/.test(emailOtp)) {
      setActionError(onboardingText(onboardingContent.errors.emailOtpInvalid, locale));
      return;
    }

    setActiveAuthMethod("email");
    setActionError(null);
    trackProductEvent("onboarding_auth_email_verification_started", { method: "email", version: "first_step_v4" });

    try {
      await onEmailOtpVerify(emailOtpSentTo, emailOtp);
      clearPendingEmailOtp();
      window.location.assign("/auth/callback?method=email");
    } catch {
      setActionError(onboardingText(onboardingContent.errors.emailOtpVerify, locale));
      setActiveAuthMethod(null);
    }
  }

  function changeEmail() {
    setEmailOtpSentTo(null);
    setEmailOtp("");
    setResendSeconds(0);
    setActionError(null);
    clearPendingEmailOtp();
  }

  const backdropSrc = storyStep ? STORY_ARTWORK[step] : null;
  const backdropAlt = storyStep ? onboardingText(onboardingContent[step].imageAlt, locale) : null;
  const previousStep: StepId | null = step === "email" ? "auth"
    : step === "auth" ? (guestPlayed ? "quest" : "program")
        : step === "quest" ? null
          : step === "mission" ? (guestPlayed ? null : "quest")
          : currentIndex > 0 ? steps[currentIndex - 1] : null;

  return (
    <main className={`onboarding-screen onboarding-theme-${step}`}>
      {backdropSrc && backdropAlt ? (
        <div className="onboarding-backdrop">
          <Image alt={backdropAlt} fill priority sizes="(max-width: 480px) 100vw, 480px" src={backdropSrc} />
        </div>
      ) : null}
      <section className="onboarding-shell" aria-live="polite">
        <header className="onboarding-top">
          <div className="onboarding-brand-row">
            {previousStep ? (
              <button
                className="onboarding-back-button"
                type="button"
                aria-label={onboardingText(onboardingContent.actions.back, locale)}
                onClick={() => goTo(previousStep)}
              >
                <ArrowLeft size={19} />
              </button>
            ) : (
              <span className="onboarding-brand-mark" aria-hidden="true"><Sparkles size={17} /></span>
            )}
            <strong>{onboardingText(onboardingContent.brand, locale)}</strong>
          </div>
          <div className="onboarding-top-tools">
            <select
              className="onboarding-language-select"
              aria-label={onboardingText(onboardingContent.actions.language, locale)}
              value={locale}
              onChange={(event) => void onLocaleChange(normalizeOnboardingLocale(event.target.value))}
            >
              {ONBOARDING_LOCALES.map((item) => (
                <option key={item} value={item}>{ONBOARDING_LOCALE_LABELS[item]}</option>
              ))}
            </select>
            {storyStep ? (
              <div
                className="onboarding-progress"
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={steps.length}
                aria-valuenow={currentIndex + 1}
              >
                {steps.map((item) => (
                  <i className={steps.indexOf(item) <= currentIndex ? "active" : ""} key={item} />
                ))}
              </div>
            ) : null}
          </div>
        </header>

        {step === "mission" ? (
          <section className="onboarding-slide">
            <div className="onboarding-copy">
              <span>{onboardingText(onboardingContent.mission.eyebrow, locale)}</span>
              <h1>{onboardingText(onboardingContent.mission.title, locale)}</h1>
              <p>{onboardingText(onboardingContent.mission.body, locale)}</p>
              <strong className="onboarding-gift">{onboardingText(onboardingContent.mission.gift, locale)}</strong>
              {inviter ? <InviterPathCard text={onboardingText(onboardingContent.guest.invitedBy, locale).replace("{name}", inviter)} path={inviterPath} locale={locale} /> : null}
            </div>
            <button className="onboarding-primary-action" type="button" onClick={() => goTo("stories")}>
              {onboardingText(onboardingContent.actions.continue, locale)}
              <ArrowRight size={18} />
            </button>
          </section>
        ) : null}

        {step === "stories" ? (
          <section className="onboarding-slide">
            <div className="onboarding-copy">
              <span>{onboardingText(onboardingContent.stories.eyebrow, locale)}</span>
              <h1>{onboardingText(onboardingContent.stories.title, locale)}</h1>
              <p>{onboardingText(onboardingContent.stories.body, locale)}</p>
            </div>
            <button className="onboarding-primary-action" type="button" onClick={() => goTo("program")}>
              {onboardingText(onboardingContent.actions.viewStories, locale)}
              <ArrowRight size={18} />
            </button>
          </section>
        ) : null}

        {step === "program" ? (
          <section className="onboarding-slide onboarding-program-slide">
            <div className="onboarding-copy">
              <span>{onboardingText(onboardingContent.program.eyebrow, locale)}</span>
              <h1>{onboardingText(onboardingContent.program.title, locale)}</h1>
              <p>{onboardingText(onboardingContent.program.body, locale)}</p>
              <p className="onboarding-program-prompt">{onboardingText(onboardingContent.program.prompt, locale)}</p>
            </div>
            <div className="onboarding-final-actions">
              <button className="onboarding-primary-action" type="button" onClick={openAuthScreen}>
                {onboardingText(onboardingContent.actions.go, locale)}
                <ArrowRight size={18} />
              </button>
            </div>
          </section>
        ) : null}

        {step === "quest" ? (
          <section className="onboarding-slide onboarding-guest-slide">
            <div className="onboarding-copy">
              <span>{onboardingText(onboardingContent.guest.questEyebrow, locale)}</span>
              {inviter ? <InviterPathCard text={onboardingText(onboardingContent.guest.invitedBy, locale).replace("{name}", inviter)} path={inviterPath} locale={locale} /> : null}
            </div>
            <a className="oa-why-link" href="/why" target="_blank" rel="noopener">{t("why.open")}</a>
            <a className="oa-why-link" href="/duo">{locale === "ru" ? duoRu.entry : "How well do you know me? · A game for two (RU)"}</a>
            <FirstStepQuest
              art={GUEST_QUEST_ART}
              guest
              savedMotives={guestMotives}
              onSaved={() => setQuestAnswered(true)}
              guestReward={onboardingText(onboardingContent.guest.reward, locale)}
              question={onboardingText(onboardingContent.guest.question, locale)}
              t={t}
              onAnswered={() => {
                setGuestPlayed(true);
                openAuthScreen();
              }}
            />
            {questAnswered ? null : <button className="challenge-secondary-action onboarding-quest-skip" type="button" onClick={openAuthScreen}>{onboardingText(onboardingContent.guest.skip, locale)}</button>}
          </section>
        ) : null}

        {step === "auth" ? (
          <section className="onboarding-slide onboarding-auth-slide">
            <div className="onboarding-copy onboarding-auth-copy">
              <span>{onboardingText(onboardingContent.auth.eyebrow, locale)}</span>
              <h1>{onboardingText(onboardingContent.auth.title, locale)}</h1>
              <p>{onboardingText(onboardingContent.auth.body, locale)}</p>
              {guestPlayed || readGuestQuest() ? <strong className="onboarding-gift">{onboardingText(onboardingContent.guest.saveGift, locale)}</strong> : null}
            </div>
            <div className="onboarding-auth-panel onboarding-auth-methods">
              <button
                className="onboarding-primary-action"
                type="button"
                disabled={activeAuthMethod !== null}
                onClick={() => void handleGoogleSignIn()}
              >
                <LogIn size={18} />
                {onboardingText(onboardingContent.actions.signInGoogle, locale)}
              </button>
              <button className="onboarding-secondary-action" type="button" onClick={() => goTo("email")}>
                <Mail size={18} />
                {onboardingText(onboardingContent.actions.signInEmail, locale)}
              </button>
              {!guestPlayed ? (
                <a className="onboarding-secondary-action" href="/play">
                  {onboardingText(onboardingContent.guest.start, locale)}
                </a>
              ) : null}
              {actionError ? <p className="onboarding-error" role="alert">{actionError}</p> : null}
              <a className="oa-why-link" href="/why" target="_blank" rel="noopener">{t("why.open")}</a>
              <LegalDisclosure
                acknowledgement={onboardingText(onboardingContent.legal.acknowledgement, locale)}
                contact={onboardingText(onboardingContent.legal.contact, locale)}
                locale={locale === "ru" ? "ru" : "en"}
                privacy={onboardingText(onboardingContent.legal.privacy, locale)}
                summary={onboardingText(onboardingContent.legal.summary, locale)}
                terms={onboardingText(onboardingContent.legal.terms, locale)}
              />
            </div>
          </section>
        ) : null}

        {step === "email" ? (
          <section className="onboarding-slide onboarding-auth-slide onboarding-email-auth-slide">
            <div className="onboarding-copy onboarding-auth-copy">
              <span>{onboardingText(onboardingContent.emailAuth.eyebrow, locale)}</span>
              <h1>{onboardingText(onboardingContent.emailAuth.title, locale)}</h1>
              <p>{onboardingText(onboardingContent.emailAuth.body, locale)}</p>
            </div>
            <div className="onboarding-auth-panel">
              <form className="onboarding-email-form" noValidate onSubmit={(event) => void handleEmailOtpRequest(event)}>
                <label htmlFor="onboarding-email">{onboardingText(onboardingContent.emailAuth.emailLabel, locale)}</label>
                <div className="onboarding-email-row">
                  <input
                    id="onboarding-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    disabled={emailOtpSentTo !== null}
                    placeholder={onboardingText(onboardingContent.emailAuth.emailPlaceholder, locale)}
                    aria-invalid={actionError === onboardingText(onboardingContent.errors.emailInvalid, locale)}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setActionError(null);
                    }}
                  />
                  <button
                    type="submit"
                    disabled={activeAuthMethod !== null || emailOtpSentTo !== null}
                    aria-label={onboardingText(onboardingContent.actions.sendEmailCode, locale)}
                    title={onboardingText(onboardingContent.actions.sendEmailCode, locale)}
                  >
                    <Check size={22} />
                  </button>
                </div>
              </form>

              {emailOtpSentTo ? (
                <p className="onboarding-auth-status" role="status">
                  <span>{onboardingText(onboardingContent.emailAuth.otpSent, locale)}</span>
                  <strong>{emailOtpSentTo}</strong>
                </p>
              ) : null}

              <form className="onboarding-otp-form" noValidate onSubmit={(event) => void handleEmailOtpVerify(event)}>
                <label htmlFor="onboarding-email-otp">{onboardingText(onboardingContent.emailAuth.otpLabel, locale)}</label>
                <input
                  id="onboarding-email-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={emailOtp}
                  disabled={emailOtpSentTo === null}
                  placeholder={onboardingText(onboardingContent.emailAuth.otpPlaceholder, locale)}
                  aria-invalid={actionError === onboardingText(onboardingContent.errors.emailOtpInvalid, locale) || actionError === onboardingText(onboardingContent.errors.emailOtpVerify, locale)}
                  onChange={(event) => {
                    setEmailOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                    setActionError(null);
                  }}
                />
                <button className="onboarding-primary-action" type="submit" disabled={activeAuthMethod !== null || emailOtpSentTo === null}>
                  {onboardingText(onboardingContent.actions.verifyEmailCode, locale)}
                </button>
              </form>

              {emailOtpSentTo ? (
                <div className="onboarding-auth-secondary-actions">
                  <button
                    type="button"
                    disabled={activeAuthMethod !== null || resendSeconds > 0}
                    onClick={() => void sendEmailOtp(emailOtpSentTo, true)}
                  >
                    {resendSeconds > 0
                      ? onboardingText(onboardingContent.emailAuth.resendIn, locale).replace("{seconds}", String(resendSeconds))
                      : onboardingText(onboardingContent.actions.resendEmailCode, locale)}
                  </button>
                  <button type="button" disabled={activeAuthMethod !== null} onClick={changeEmail}>
                    {onboardingText(onboardingContent.actions.changeEmail, locale)}
                  </button>
                </div>
              ) : null}
              {actionError ? <p className="onboarding-error" role="alert">{actionError}</p> : null}
              <LegalDisclosure
                acknowledgement={onboardingText(onboardingContent.legal.acknowledgement, locale)}
                contact={onboardingText(onboardingContent.legal.contact, locale)}
                locale={locale === "ru" ? "ru" : "en"}
                privacy={onboardingText(onboardingContent.legal.privacy, locale)}
                summary={onboardingText(onboardingContent.legal.summary, locale)}
                terms={onboardingText(onboardingContent.legal.terms, locale)}
              />
            </div>
          </section>
        ) : null}
      </section>
    </main>
  );
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+$/.test(value);
}

function readPendingEmailOtp(): { email: string; sentAt: number } | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(PENDING_EMAIL_OTP_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { email?: unknown; sentAt?: unknown };
    if (typeof value.email !== "string" || typeof value.sentAt !== "number" || Date.now() - value.sentAt > PENDING_EMAIL_OTP_TTL_MS) {
      clearPendingEmailOtp();
      return null;
    }
    return { email: value.email, sentAt: value.sentAt };
  } catch {
    clearPendingEmailOtp();
    return null;
  }
}

function storePendingEmailOtp(email: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_EMAIL_OTP_STORAGE_KEY, JSON.stringify({ email, sentAt: Date.now() }));
  } catch {
    // The active in-memory OTP flow still works when browser storage is unavailable.
  }
}

function clearPendingEmailOtp() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_EMAIL_OTP_STORAGE_KEY);
  } catch {
    // Nothing else to clear when browser storage is unavailable.
  }
}

function FirstRewardModal({
  reward,
  t,
  onClose
}: {
  reward: RegistrationReward;
  t: ReturnType<typeof useUserContext>["t"];
  onClose: () => void;
}) {
  const { money } = useUserContext();
  return (
    <Sheet bare dismissible={false} className="small challenge-complete-modal" titleId="first-reward-title">
        <span className="streak-complete-icon"><CheckCircle2 size={30} aria-hidden="true" /></span>
        <h2 id="first-reward-title">{t("onboarding.reward.title")}</h2>
        <p>{t("onboarding.reward.description")}</p>
        <div className="challenge-receipt">
          {reward.coreAmount > 0 ? <div className="challenge-receipt-row emphasis">
            <span>{t("onboarding.reward.added")}</span>
            <strong>Core +{money.formatRounded(reward.coreAmount)}</strong>
          </div> : null}
          {reward.walletAmount > 0 ? <div className="challenge-receipt-row emphasis">
            <span>{t("onboarding.reward.added")}</span>
            <strong>Wallet +{money.formatRounded(reward.walletAmount)}</strong>
          </div> : null}
          {typeof reward.coreBalanceAfter === "number" ? (
            <div className="challenge-receipt-row">
              <span>Core</span>
              <strong>{money.formatRounded(reward.coreBalanceAfter)}</strong>
            </div>
          ) : null}
          {typeof reward.walletBalanceAfter === "number" ? (
            <div className="challenge-receipt-row">
              <span>Wallet</span>
              <strong>{money.formatRounded(reward.walletBalanceAfter)}</strong>
            </div>
          ) : null}
        </div>
        <button className="challenge-primary-action" type="button" onClick={onClose}>{t("onboarding.reward.openFeed")}</button>
    </Sheet>
  );
}

function readOnboardingSeen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(ONBOARDING_SEEN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function hasStoredSession(): boolean {
  try {
    return Object.keys(window.localStorage).some((key) => key.startsWith("sb-") && key.endsWith("-auth-token"));
  } catch {
    return false;
  }
}

function isTelegramLaunch(): boolean {
  if (typeof window === "undefined") return false;
  const telegram = (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram;
  if (telegram?.WebApp?.initData) return true;
  if (window.location.hash.includes("tgWebAppData")) return true;
  try {
    return Boolean(window.sessionStorage.getItem("__telegram__initParams"));
  } catch {
    return false;
  }
}

function isAuthScreenRequested(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("auth") === "signin";
}

function markAuthScreenRequested() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("auth", "signin");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

function markOnboardingSeen() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ONBOARDING_SEEN_STORAGE_KEY, "true");
  } catch {
    // The current session can continue when browser storage is unavailable.
  }
}

function readOnboardingDraft(): OnboardingDraft | undefined {
  if (typeof window === "undefined") return undefined;

  try {
    const raw = window.localStorage.getItem(ONBOARDING_DRAFT_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    if (typeof parsed !== "object" || !parsed) return undefined;
    return {
      dailyCoreTarget: typeof parsed.dailyCoreTarget === "number" ? parsed.dailyCoreTarget : 1,
      effort: parsed.effort === "light" || parsed.effort === "focused" ? parsed.effort : "steady",
      estimatedDays: typeof parsed.estimatedDays === "number" ? parsed.estimatedDays : null,
      mainWish: typeof parsed.mainWish === "string" ? parsed.mainWish : "",
      targetCore: typeof parsed.targetCore === "number" ? parsed.targetCore : 1000
    };
  } catch {
    return undefined;
  }
}

async function saveProfileCompletion(
  profile: UserProfile,
  applyServerData: ReturnType<typeof useUserContext>["applyServerData"],
  draft?: OnboardingDraft
) {
  const onboardingState = readOnboardingState(profile.onboarding_state);
  const nextProfile = {
    ...profile,
    onboarding_state: {
      ...onboardingState,
      firstExperienceCompleted: true,
      ...(draft ? { firstPlanDraft: draft } : {})
    },
    updated_at: new Date().toISOString()
  };

  applyServerData({ profile: nextProfile });

  const supabase = getBrowserSupabaseClient();
  const { error } = await supabase
    .from("user_profiles")
    .update({
      onboarding_state: nextProfile.onboarding_state,
      updated_at: nextProfile.updated_at
    })
    .eq("user_id", profile.user_id);

  if (error) throw error;
}

function hasCompletedFirstExperience(profile: UserProfile | null): boolean {
  if (!profile) return false;
  return readOnboardingState(profile.onboarding_state).firstExperienceCompleted === true;
}

function readOnboardingState(value: unknown): OnboardingState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as OnboardingState;
}

/** «Тебя позвала Аня» and, when known, her path: day, level, quests and the wish she walks to (public facts only). */
function InviterPathCard({ text, path, locale }: { text: string; path: InviterPath | null; locale: string }) {
  const facts = path ? inviterPathFacts(path, locale) : "";
  const wish = path ? inviterPathWish(path, locale) : "";
  if (!facts && !wish) return <strong className="onboarding-invited">{text}</strong>;
  return (
    <span className="onboarding-invited onboarding-inviter-path">
      <strong>{text}</strong>
      {facts ? <small>{facts}</small> : null}
      {wish ? <small>{wish}</small> : null}
    </span>
  );
}
