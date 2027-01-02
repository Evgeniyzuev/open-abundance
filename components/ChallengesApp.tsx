"use client";

import CoreJourneyCard from "@/components/CoreJourneyCard";
import MomentShare from "@/components/MomentShare";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, BadgeCheck, BookOpen, Bot, CalendarDays, CheckCircle2, CircleHelp, Clock3, Compass, HandHeart, Hourglass, KeyRound, Megaphone, PenLine, Rocket, Send, ShieldCheck, Smartphone, Store, Target, Trophy, UserRoundCheck, WalletCards, type LucideIcon, Users } from "lucide-react";
import Sheet from "@/components/ui/Sheet";
import AttentionValueChallenge from "@/components/AttentionValueChallenge";
import InstallPingChallenge from "@/components/InstallPingChallenge";
import ChannelCodeChallenge from "@/components/ChannelCodeChallenge";
import { CHANNEL_CODE_CHALLENGES, isChannelCodeLogic } from "@/lib/channelCodes";
import HumanityCard from "@/components/HumanityCard";
import InviteFriendQuest from "@/components/InviteFriendQuest";
import InviteKit from "@/components/InviteKit";
import ReferralProgramSummary from "@/components/ReferralProgramSummary";
import NicheTaskChallenge from "@/components/NicheTaskChallenge";
import ValuesGoalsActivity from "@/components/ValuesGoalsActivity";
import AiEssayChallenge from "@/components/AiEssayChallenge";
import AppTestingSurvey, { type AppTestingNavigationTarget } from "@/components/AppTestingSurvey";
import CoreLawGrowthChallenge from "@/components/CoreLawGrowthChallenge";
import AcquisitionChallengePanel from "@/components/AcquisitionChallengePanel";
import PeerReviewsPanel from "@/components/PeerReviewsPanel";
import ChallengesExplainer from "@/components/ChallengesExplainer";
import TrailEntryCard from "@/components/TrailEntryCard";
import { LIFE_CHOICES_ANSWERED_EVENT, LifeChoicesResult, OPEN_LIFE_CHOICES_EVENT } from "@/components/LifeChoices";
import { lifeChoicesEnabled, lifeUi } from "@/lib/lifeChoices";
import { AbundanceQuiz, AppInstalledQuest, ChooseWishQuest, ContinueQuestion, CorePowerQuest, FirstStepQuest, NovaBubble, PathMap, PathTree, QuestLeaders, novaLine, type PathMapItem } from "@/components/QuestScenes";
import { ABUNDANCE_QUIZ_LOGIC } from "@/lib/abundanceQuiz";
import DreamRoundQuest from "@/components/DreamRoundQuest";
import DreamStepCard from "@/components/DreamStepCard";
import { dreamRoundFromLogic } from "@/lib/dreamRounds";
import { TOPUP_BONUS_LOGIC, TOPUP_BONUS_MAX_USD, TOPUP_BONUS_PERCENT } from "@/lib/stayStreak";
import { APP_INSTALLED_LOGIC, FIRST_STEP_LOGIC, parseMotives, type QuestPlacement } from "@/lib/questPath";
import { getOrCreateLocalGuest } from "@/lib/guestIdentity";
import { signInWithGoogle } from "@/lib/supabaseClient";
import { type CoreAccount, useUserContext, type WalletAccount } from "@/components/UserProvider";
import type { AppLocale, MessageKey } from "@/lib/i18n";
import { formatRoundedMoney } from "@/lib/moneyFormat";
import { playUiSound } from "@/lib/ui/sound";
import ChallengeGlyphIcon from "@/components/ChallengeGlyphIcon";
import { artSeed, challengeBadge, challengeCover, challengeGlyph, isOwnImage } from "@/lib/challengeArt";
import { parseChallengeRewardAmount, splitChallengeInstructions } from "@/lib/challengePresentation";
import type { ChallengeCheckReasonCode } from "@/lib/challengeCheckReasons";
import { trackClientEvent } from "@/lib/clientAnalytics";
import QuestShareBox from "@/components/QuestShareBox";
import { DailyChestCard } from "@/components/DailyChests";
import { Confetti, NovaCheer } from "@/components/ui/Celebration";
import { DuoQuestPanel } from "@/components/DuoQuest";
import { DUO_LOGIC } from "@/lib/duoQuest";
import { FocusDaysPanel, HelpNewcomerPanel } from "@/components/SimpleQuests";
import { FOCUS_DAYS_LOGIC, HELP_NEWCOMER_LOGIC } from "@/lib/simpleQuests";
import { FIRST_POST_LOGIC, FIRST_COMMENT_LOGIC } from "@/lib/achievements";
import { CommunityBadge, FirstFuturePost } from "@/components/CommunityPage";
import { communityById, communityLang, futureUi, FUTURE_SLUG } from "@/lib/communities";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { getChallengeAccessReasons, isChallengeAlmostAvailable, type ChallengeAccessReason } from "@/lib/challengeEligibility";
import { trackProductEvent } from "@/lib/productAnalytics";

// «Тропа роста» in 3D, opened from the card at the top of the tasks (the same trail opens from Home); three.js loads only then.
const TrailSceneHost = dynamic(() => import("@/components/TrailSceneHost"), { ssr: false });

type LocaleText = Record<string, string> | null;
type RewardLabel = LocaleText | string | number | null;
type ChallengeStatus = "accepted" | "completed" | "declined" | "failed";
type ProjectApplicationStatus = "pending" | "approved" | "rejected" | "withdrawn";
export type ChallengeTab = "challenges" | "projects";
/** One-tap reasons asked on "Skip"; they go to the daily analytics (section "Path"). */
const QUEST_SKIP_REASONS = ["unclear", "boring", "later", "dont_believe", "other"] as const;

type TFunction = (key: MessageKey, values?: Record<string, string | number>) => string;

type Challenge = {
  id: string;
  title: LocaleText;
  description: LocaleText;
  instructions: LocaleText;
  requirements: LocaleText;
  core_reward_amount: number;
  wallet_reward_amount: number;
  category: string;
  difficulty_level: number;
  duration_days: number | null;
  image_url: string | null;
  verification_type: "auto" | "manual" | "community";
  verification_logic: string | null;
  sort_order: number;
  track_key: string | null;
  track_step: number | null;
  action_view: string | null;
  prerequisite_challenge_id?: string | null;
  prerequisite_completed?: boolean;
  can_accept?: boolean;
  access_reasons?: ChallengeAccessReason[];
  progress?: { current: number; target: number; unit: "usd" | "days" } | null;
  acquisition_series?: string | null;
  acquisition_target?: number | null;
  acquisition_metric_key?: string | null;
  is_permanent?: boolean;
  user_challenge_status?: ChallengeStatus | null;
  user_challenge_active?: boolean;
  user_challenge_updated_at?: string | null;
  path_order?: number | null;
  quest_placement?: QuestPlacement;
  quests_missing?: number | null;
};

type QuestInfo = {
  activeId: string | null;
  pathTotal: number;
  pathDone: number;
  activePathStep: number | null;
  motives?: string[];
};

type ChallengesResponse = {
  authenticated?: boolean;
  viewerUserId?: string | null;
  challenges?: Challenge[];
  viewerLevel?: number;
  quest?: QuestInfo;
  error?: string;
};

type ProjectTask = {
  id: string;
  title: LocaleText;
  description: LocaleText;
  reward_label: RewardLabel;
  difficulty_level: number;
  verification_type: "auto" | "manual" | "community";
  sort_order: number;
};

type Project = {
  id: string;
  title: LocaleText;
  description: LocaleText;
  instructions: LocaleText;
  requirements: LocaleText;
  category: string;
  level: number;
  max_participants: number;
  current_participants: number;
  deadline: string | null;
  owner_name: string;
  image_url: string | null;
  priority: number;
  project_tasks: ProjectTask[];
  user_application_status?: ProjectApplicationStatus | null;
};

type ProjectsResponse = {
  authenticated?: boolean;
  viewerUserId?: string | null;
  projects?: Project[];
  error?: string;
};

type CheckChallengeResponse = {
  userId?: string;
  challengeId?: string;
  status?: ChallengeStatus;
  completed?: boolean;
  core?: CoreAccount | null;
  wallet?: WalletAccount | null;
  message?: string;
  reasonCode?: ChallengeCheckReasonCode;
  reasonParams?: Record<string, number> | null;
  coreRewardAmount?: number;
  walletRewardAmount?: number;
  rewardClaimed?: boolean;
  /** The quest's result post (a draft), offered for sharing right after the reward. */
  feedPostId?: string | null;
  error?: string;
};

type CompletionReward = {
  coreAmount: number;
  walletAmount: number;
  claimed: boolean;
  coreBalanceAfter?: number | null;
  walletBalanceAfter?: number | null;
  feedPostId?: string | null;
};
type TodayItem = {
  id: string;
  item_key: string;
  sort_order: number;
  source_type: string;
  status: "pending" | "done" | "skipped";
  title: LocaleText;
};
type TodayPayload = {
  checkInStreak: number;
  completionStreak: number;
  totalCompletions: number;
  credit?: { today: string; countedStreak: number; keptStreak: number; fullTotal: number };
  completed?: boolean;
  error?: string;
  items: TodayItem[];
  setupRequired: boolean;
  showIntro: boolean;
  today: {
    local_date: string;
    progress_core: number;
    status: "accepted" | "completed" | "expired";
    target_core: number;
  };
};

const DEFAULT_USER_LEVEL = 1;
const EXPLAINER_SEEN_KEY = "oa-challenges-explainer-seen.v1";
const EXPLAINER_DELAY_MS = 700;
const SECTION_TABS = new Set(["home", "goals", "wallet", "people"]);

function readExplainerSeen(): boolean {
  try {
    return window.localStorage.getItem(EXPLAINER_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

function markExplainerSeen() {
  try {
    window.localStorage.setItem(EXPLAINER_SEEN_KEY, "1");
  } catch {
    // Storage is unavailable: the explainer stays reachable from the (?) button.
  }
}

/** "wallet.core" → the screen the "Open section" button leads to; challenges themselves have no target. */
function parseActionView(view: string | null): { main: string; sub?: string } | null {
  const [main, sub] = (view ?? "").split(".");
  return SECTION_TABS.has(main) ? { main, sub: sub || undefined } : null;
}
const VISIBLE_REFRESH_COOLDOWN_MS = 30_000;

type ChallengesAppProps = {
  active: boolean;
  activeTab: ChallengeTab;
  challengesUnread?: boolean;
  focusNextChallengeNonce?: number;
  focusChallengeId?: string | null;
  /** The card opened by focusChallengeId was closed (cross or Back) without opening another one. */
  onFocusedClosed?: () => void;
  onChallengesViewed?: () => void;
  onTodayViewed?: () => void;
  onOpenFeedDrafts: () => void;
  onOpenWishes: (wishId?: string) => void;
  onOpenCore: () => void;
  /** Nova, for the hero of the trail. */
  onOpenNova?: () => void;
  onNavigateTesting: (target: AppTestingNavigationTarget) => void;
  refreshNonce: number;
  todayUnread?: boolean;
  onRefresh: () => Promise<void>;
};

export default function ChallengesApp({ active, activeTab, challengesUnread = false, focusNextChallengeNonce = 0, focusChallengeId = null, onFocusedClosed, onChallengesViewed, onTodayViewed, onOpenFeedDrafts, onOpenWishes, onOpenCore, onOpenNova, onNavigateTesting, refreshNonce, todayUnread = false, onRefresh }: ChallengesAppProps) {
  const [acceptedChallenges, setAcceptedChallenges] = useState<Challenge[]>([]);
  const [completedChallenges, setCompletedChallenges] = useState<Challenge[]>([]);
  const [availableChallenges, setAvailableChallenges] = useState<Challenge[]>([]);
  const [almostAvailableChallenges, setAlmostAvailableChallenges] = useState<Challenge[]>([]);
  const [permanentChallenges, setPermanentChallenges] = useState<Challenge[]>([]);
  const [activeQuest, setActiveQuest] = useState<Challenge | null>(null);
  const [moreChallenges, setMoreChallenges] = useState<Challenge[]>([]);
  const [questInfo, setQuestInfo] = useState<QuestInfo | null>(null);
  const [pathItems, setPathItems] = useState<Array<Omit<PathMapItem, "title"> & { title: Challenge["title"] }>>([]);
  const [pathMapOpen, setPathMapOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [today, setToday] = useState<TodayPayload | null>(null);
  const [expandedChallengeId, setExpandedChallengeId] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [completionReward, setCompletionReward] = useState<{ challenge: Challenge; reward: CompletionReward } | null>(null);
  const [acceptedOpen, setAcceptedOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [almostAvailableOpen, setAlmostAvailableOpen] = useState(false);
  const [permanentOpen, setPermanentOpen] = useState(false);
  const [availableOpen, setAvailableOpen] = useState(true);
  const [status, setStatus] = useState<"loading" | "ready" | "offline">("loading");
  const [projectStatus, setProjectStatus] = useState<"loading" | "ready" | "offline">("loading");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isProjectsRefreshing, setIsProjectsRefreshing] = useState(false);
  const [todayChecking, setTodayChecking] = useState(false);
  const [todayMessage, setTodayMessage] = useState<string | null>(null);
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [trailOpen, setTrailOpen] = useState(false);
  // A task picked on the trail: opened in the list as soon as the list has it.
  const [revealRequest, setRevealRequest] = useState<string | null>(null);
  const { user, profile, core, locale, applyServerData, t } = useUserContext();
  const loadRequestIdRef = useRef(0);
  const projectLoadRequestIdRef = useRef(0);
  const challengeMutationVersionRef = useRef(0);
  const projectMutationVersionRef = useRef(0);
  const handledFocusNextChallengeRef = useRef(0);
  const lastVisibleRefreshAtRef = useRef(0);
  const userLevel = core?.level ?? profile?.level ?? DEFAULT_USER_LEVEL;
  const [serverUserLevel, setServerUserLevel] = useState<number | null>(null);
  const effectiveUserLevel = serverUserLevel ?? userLevel;
  const hasChallenges = Boolean(activeQuest) || moreChallenges.length > 0 || availableChallenges.length > 0 || almostAvailableChallenges.length > 0 || permanentChallenges.length > 0 || acceptedChallenges.length > 0 || completedChallenges.length > 0;
  const hasProjects = projects.length > 0;

  const loadToday = useCallback(async ({ isMounted = () => true }: { isMounted?: () => boolean } = {}) => {
    if (!user || !navigator.onLine) {
      if (!user) setToday(null);
      return;
    }

    try {
      const params = new URLSearchParams({
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        ts: String(Date.now())
      });
      const response = await fetchWithSupabaseAuth(`/api/today?${params.toString()}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache"
        }
      }, { authRequired: true });
      const payload = (await response.json()) as TodayPayload;
      if (!response.ok || payload.error) throw new Error(payload.error ?? "Failed to load Today.");
      if (isMounted()) setToday(payload);
    } catch (error) {
      console.warn("Today load failed", error);
    }
  }, [user]);

  const loadChallenges = useCallback(async ({ isMounted = () => true }: { isMounted?: () => boolean } = {}) => {
    const requestId = loadRequestIdRef.current + 1;
    const mutationVersionAtStart = challengeMutationVersionRef.current;
    loadRequestIdRef.current = requestId;
    setStatus((current) => current === "ready" ? current : "loading");

    if (!navigator.onLine) {
      setStatus((current) => current === "ready" ? current : "offline");
      return;
    }

    setIsRefreshing(true);

    try {
      const params = new URLSearchParams({ ts: String(Date.now()) });
      if (user) params.set("auth", "required");
      const response = await fetchWithSupabaseAuth(`/api/challenges?${params.toString()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" }
      }, { authRequired: Boolean(user) });
      const payload = (await response.json()) as ChallengesResponse;

      if (!response.ok || payload.error) {
        throw new Error(payload.error ?? "Failed to load challenges.");
      }

      if (user && (!payload.authenticated || payload.viewerUserId !== user.id)) {
        throw new Error("Challenge data belongs to a different or guest session.");
      }

      if (!isMounted()) return;
      if (requestId !== loadRequestIdRef.current) return;
      if (mutationVersionAtStart !== challengeMutationVersionRef.current) return;

      const nextChallenges = payload.challenges ?? [];
      const serverUserLevel = Number(payload.viewerLevel ?? userLevel);
      if (payload.quest) {
        // The server placed every quest on the path (lib/questPath.ts): one active, a short list, the rest waits.
        const placed = (placement: QuestPlacement) => nextChallenges.filter((challenge) => challenge.quest_placement === placement);
        const active = nextChallenges.find((challenge) => challenge.id === payload.quest?.activeId) ?? null;
        setActiveQuest(active);
        setQuestInfo(payload.quest);
        // The whole path for the "Whole path" list: every step with its state, hidden ones included.
        setPathItems(nextChallenges
          .filter((challenge) => challenge.path_order != null)
          .sort((left, right) => Number(left.path_order) - Number(right.path_order))
          .map((challenge, index) => ({
            id: challenge.id,
            step: index + 1,
            title: challenge.title,
            state: challenge.id === payload.quest?.activeId ? "active"
              : challenge.user_challenge_status === "completed" ? "done"
              : challenge.user_challenge_status === "declined" ? "skipped"
              : challenge.user_challenge_status === "accepted" || challenge.user_challenge_status === "failed" ? "taken"
              : challenge.quest_placement === "hidden" ? "locked" : "open"
          })));
        setPermanentChallenges(placed("permanent"));
        setAcceptedChallenges(placed("accepted"));
        setCompletedChallenges(placed("completed"));
        setAlmostAvailableChallenges(placed("almost"));
        setAvailableChallenges([...placed("path_next"), ...placed("available")]);
        setMoreChallenges(sortChallenges(placed("more")));
        setServerUserLevel(payload.viewerLevel == null ? null : serverUserLevel);
        setStatus("ready");
        return;
      }
      setActiveQuest(null);
      setQuestInfo(null);
      setPathItems([]);
      setMoreChallenges([]);
      const serverPermanentChallenges = nextChallenges.filter((challenge) => challenge.is_permanent && (isActiveChallenge(challenge) || isCompletedChallenge(challenge)));
      const serverCompletedChallenges = nextChallenges.filter((challenge) => !challenge.is_permanent && isCompletedChallenge(challenge));
      const serverAcceptedChallenges = nextChallenges.filter((challenge) => !challenge.is_permanent && isActiveChallenge(challenge));
      const permanentIds = new Set(serverPermanentChallenges.map((challenge) => challenge.id));
      const acceptedIds = new Set(serverAcceptedChallenges.map((challenge) => challenge.id));
      const completedIds = new Set(serverCompletedChallenges.map((challenge) => challenge.id));
      const unstartedChallenges = nextChallenges.filter((challenge) => !permanentIds.has(challenge.id) && !acceptedIds.has(challenge.id) && !completedIds.has(challenge.id));

      setPermanentChallenges(serverPermanentChallenges);
      setAcceptedChallenges(serverAcceptedChallenges);
      setCompletedChallenges(serverCompletedChallenges);
      setAlmostAvailableChallenges(unstartedChallenges.filter((challenge) => !challenge.can_accept && isChallengeAlmostAvailable(challenge, serverUserLevel, nextChallenges)));
      setAvailableChallenges(unstartedChallenges.filter((challenge) => challenge.can_accept !== false && getChallengeAccessReasons(challenge, serverUserLevel).length === 0));
      setServerUserLevel(payload.viewerLevel == null ? null : serverUserLevel);
      setStatus("ready");
    } catch {
      if (isMounted() && requestId === loadRequestIdRef.current && mutationVersionAtStart === challengeMutationVersionRef.current) {
        setStatus((current) => current === "ready" ? current : "offline");
      }
    } finally {
      if (isMounted() && requestId === loadRequestIdRef.current) setIsRefreshing(false);
    }
  }, [user, userLevel]);

  const loadProjects = useCallback(async ({ isMounted = () => true }: { isMounted?: () => boolean } = {}) => {
    const requestId = projectLoadRequestIdRef.current + 1;
    const mutationVersionAtStart = projectMutationVersionRef.current;
    projectLoadRequestIdRef.current = requestId;
    setProjectStatus((current) => current === "ready" ? current : "loading");

    if (!navigator.onLine) {
      setProjectStatus((current) => current === "ready" ? current : "offline");
      return;
    }

    setIsProjectsRefreshing(true);

    try {
      const params = new URLSearchParams({ ts: String(Date.now()) });
      if (user) params.set("auth", "required");
      const response = await fetchWithSupabaseAuth(`/api/projects?${params.toString()}`, {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" }
      }, { authRequired: Boolean(user) });
      const payload = (await response.json()) as ProjectsResponse;

      if (!response.ok || payload.error) {
        throw new Error(payload.error ?? "Failed to load projects.");
      }

      if (user && (!payload.authenticated || payload.viewerUserId !== user.id)) {
        throw new Error("Project data belongs to a different or guest session.");
      }

      if (!isMounted()) return;
      if (requestId !== projectLoadRequestIdRef.current) return;
      if (mutationVersionAtStart !== projectMutationVersionRef.current) return;

      setProjects(payload.projects ?? []);
      setProjectStatus("ready");
    } catch {
      if (isMounted() && requestId === projectLoadRequestIdRef.current && mutationVersionAtStart === projectMutationVersionRef.current) {
        setProjectStatus((current) => current === "ready" ? current : "offline");
      }
    } finally {
      if (isMounted() && requestId === projectLoadRequestIdRef.current) setIsProjectsRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    if (!active) return;
    if (!selectedProject && !completionReward) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [active, completionReward, selectedProject]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;

    if (activeTab === "challenges") {
      loadChallenges({ isMounted: () => mounted });
      loadToday({ isMounted: () => mounted });
    } else {
      loadProjects({ isMounted: () => mounted });
    }

    return () => {
      mounted = false;
    };
  }, [active, activeTab, loadChallenges, loadProjects, loadToday, refreshNonce, user?.id]);

  // The adventure saves the first quest's answer from outside this list: reload so the card shows the result and the
  // reward button, not «Продолжить приключение» again (found on a fresh account, 2026-12-03).
  useEffect(() => {
    // The dream feed also claims the reward there, so Core and level refresh too (QA 2026-12-10).
    const reload = () => { void loadChallenges(); void onRefresh(); };
    window.addEventListener(LIFE_CHOICES_ANSWERED_EVENT, reload);
    return () => window.removeEventListener(LIFE_CHOICES_ANSWERED_EVENT, reload);
  }, [loadChallenges, onRefresh]);

  useEffect(() => {
    if (active && activeTab === "challenges" && status === "ready") onChallengesViewed?.();
  }, [active, activeTab, onChallengesViewed, status]);

  useEffect(() => {
    if (active && activeTab === "challenges" && today) onTodayViewed?.();
  }, [active, activeTab, onTodayViewed, today]);

  const focusedOpenRef = useRef<string | null>(null);
  const onFocusedClosedRef = useRef(onFocusedClosed);
  onFocusedClosedRef.current = onFocusedClosed;
  useEffect(() => {
    const focused = focusedOpenRef.current;
    if (!focused || expandedChallengeId === focused) return;
    focusedOpenRef.current = null;
    if (expandedChallengeId === null) onFocusedClosedRef.current?.();
  }, [expandedChallengeId]);

  useEffect(() => {
    if (!active || !focusNextChallengeNonce || handledFocusNextChallengeRef.current === focusNextChallengeNonce) return;

    const nextChallenge = focusChallengeId
      ? [...(activeQuest ? [activeQuest] : []), ...acceptedChallenges, ...permanentChallenges, ...availableChallenges, ...almostAvailableChallenges, ...moreChallenges, ...completedChallenges].find((challenge) => challenge.id === focusChallengeId)
      : activeQuest ?? [...acceptedChallenges, ...availableChallenges]
        .filter((challenge) => challenge.can_accept !== false && challenge.difficulty_level <= effectiveUserLevel && challenge.prerequisite_completed !== false && (!challenge.prerequisite_challenge_id || challenge.prerequisite_completed))
        .sort((a, b) => Number(b.user_challenge_status === "accepted") - Number(a.user_challenge_status === "accepted") || compareRecommendedChallenges(a, b))[0];
    if (!nextChallenge) return;

    handledFocusNextChallengeRef.current = focusNextChallengeNonce;
    setAvailableOpen(availableChallenges.some((challenge) => challenge.id === nextChallenge.id));
    setAcceptedOpen(acceptedChallenges.some((challenge) => challenge.id === nextChallenge.id));
    setAlmostAvailableOpen(almostAvailableChallenges.some((challenge) => challenge.id === nextChallenge.id));
    setPermanentOpen(permanentChallenges.some((challenge) => challenge.id === nextChallenge.id));
    setCompletedOpen(completedChallenges.some((challenge) => challenge.id === nextChallenge.id));
    setMoreOpen(moreChallenges.some((challenge) => challenge.id === nextChallenge.id));
    setExpandedChallengeId(nextChallenge.id);
    focusedOpenRef.current = focusChallengeId ? nextChallenge.id : null;
    requestAnimationFrame(() => {
      const row = document.getElementById(`challenge-${nextChallenge.id}`);
      row?.scrollIntoView({ block: "start", behavior: "auto" });
      row?.querySelector("summary")?.focus();
    });
  }, [active, activeQuest, availableChallenges, acceptedChallenges, almostAvailableChallenges, moreChallenges, permanentChallenges, completedChallenges, focusChallengeId, focusNextChallengeNonce, effectiveUserLevel]);

  // «Open the task» on the trail: the same reveal as a focused task, once the list has it (a task just taken may need a moment).
  useEffect(() => {
    if (!revealRequest) return;
    const found = [...(activeQuest ? [activeQuest] : []), ...acceptedChallenges, ...permanentChallenges, ...availableChallenges, ...almostAvailableChallenges, ...moreChallenges, ...completedChallenges].find((challenge) => challenge.id === revealRequest);
    if (!found) return;
    setRevealRequest(null);
    setAvailableOpen(availableChallenges.some((challenge) => challenge.id === found.id));
    setAcceptedOpen(acceptedChallenges.some((challenge) => challenge.id === found.id));
    setAlmostAvailableOpen(almostAvailableChallenges.some((challenge) => challenge.id === found.id));
    setPermanentOpen(permanentChallenges.some((challenge) => challenge.id === found.id));
    setCompletedOpen(completedChallenges.some((challenge) => challenge.id === found.id));
    setMoreOpen(moreChallenges.some((challenge) => challenge.id === found.id));
    setExpandedChallengeId(found.id);
    requestAnimationFrame(() => {
      const row = document.getElementById(`challenge-${found.id}`);
      row?.scrollIntoView({ block: "start", behavior: "auto" });
      row?.querySelector("summary")?.focus();
    });
  }, [revealRequest, activeQuest, acceptedChallenges, availableChallenges, almostAvailableChallenges, moreChallenges, permanentChallenges, completedChallenges]);

  useEffect(() => {
    if (!revealRequest) return;
    const timer = window.setTimeout(() => setRevealRequest(null), 5000);
    return () => window.clearTimeout(timer);
  }, [revealRequest]);

  useEffect(() => {
    if (!active) return;
    let mounted = true;

    const refreshVisibleChallenges = () => {
      if (document.visibilityState !== "visible") return;

      const now = Date.now();
      if (now - lastVisibleRefreshAtRef.current < VISIBLE_REFRESH_COOLDOWN_MS) return;
      lastVisibleRefreshAtRef.current = now;
      if (activeTab === "challenges") {
        loadChallenges({ isMounted: () => mounted });
        loadToday({ isMounted: () => mounted });
      } else {
        loadProjects({ isMounted: () => mounted });
      }
    };

    window.addEventListener("focus", refreshVisibleChallenges);
    document.addEventListener("visibilitychange", refreshVisibleChallenges);

    return () => {
      mounted = false;
      window.removeEventListener("focus", refreshVisibleChallenges);
      document.removeEventListener("visibilitychange", refreshVisibleChallenges);
    };
  }, [active, activeTab, loadChallenges, loadProjects, loadToday]);

  async function acceptChallenge(challenge: Challenge) {
    const response = await fetchWithSupabaseAuth("/api/challenges/accept", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ challengeId: challenge.id })
    }, { authRequired: true });
    const payload = (await response.json()) as { userId?: string; challengeId?: string; status?: ChallengeStatus; error?: string };

    if (!response.ok || payload.error) {
      throw new Error(payload.error ?? "Failed to accept challenge.");
    }

    if (payload.userId && user?.id && payload.userId !== user.id) {
      throw new Error("Challenge acceptance returned a different user.");
    }

    applyChallengeStatus(payload.challengeId ?? challenge.id, payload.status ?? "accepted");
    setExpandedChallengeId(null);
    await onRefresh();
    await loadChallenges();
  }

  async function makeQuestActive(challenge: Challenge) {
    const response = await fetchWithSupabaseAuth("/api/quests/active", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: challenge.id })
    }, { authRequired: true });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok || payload.error) throw new Error(payload.error ?? t("quests.makeActiveFailed"));
    challengeMutationVersionRef.current += 1;
    setExpandedChallengeId(null);
    await loadChallenges();
  }

  /**
   * "Skip": the quest stays taken and checkable, another one becomes active: the next path quest, otherwise another
   * taken quest, otherwise the first available one.
   */
  async function skipQuest(challenge: Challenge) {
    const notThis = (item: Challenge) => item.id !== challenge.id;
    const pathNext = availableChallenges.find((item) => item.quest_placement === "path_next" && notThis(item));
    const taken = acceptedChallenges.find((item) => notThis(item) && !item.is_permanent && item.verification_logic !== "day_2_return");
    const available = availableChallenges.find((item) => notThis(item) && item.can_accept !== false);
    const other = moreChallenges.find((item) => notThis(item) && item.can_accept !== false && item.user_challenge_status !== "declined");
    const next = pathNext ?? taken ?? available ?? other;
    if (!next) throw new Error(t("quests.skipNothing"));
    if (next !== taken) await acceptChallenge(next);
    await makeQuestActive(next);
    void trackClientEvent("quest_skipped", { from: challenge.id, to: next.id });
  }

  async function giveUpChallenge(challenge: Challenge) {
    const response = await fetchWithSupabaseAuth("/api/challenges/giveup", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ challengeId: challenge.id })
    }, { authRequired: true });
    const payload = (await response.json()) as { userId?: string; challengeId?: string; status?: ChallengeStatus; error?: string };

    if (!response.ok || payload.error) {
      throw new Error(payload.error ?? "Failed to give up challenge.");
    }

    if (payload.userId && user?.id && payload.userId !== user.id) {
      throw new Error("Challenge give up returned a different user.");
    }

    applyChallengeStatus(payload.challengeId ?? challenge.id, "declined");
    setExpandedChallengeId(null);
    await loadChallenges();
  }

  async function applyToProject(project: Project, message: string) {
    const response = await fetchWithSupabaseAuth("/api/projects/apply", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ projectId: project.id, message })
    }, { authRequired: true });
    const payload = (await response.json()) as { userId?: string; projectId?: string; status?: ProjectApplicationStatus; error?: string };

    if (!response.ok || payload.error) {
      throw new Error(payload.error ?? "Failed to apply to project.");
    }

    if (payload.userId && user?.id && payload.userId !== user.id) {
      throw new Error("Project application returned a different user.");
    }

    applyProjectStatus(payload.projectId ?? project.id, payload.status ?? "pending");
    setSelectedProject(null);
    await loadProjects();
  }

  function completeChallenge(challenge: Challenge, reward: CompletionReward) {
    applyChallengeStatus(challenge.id, "completed");
    setExpandedChallengeId(null);
    setCompletionReward({ challenge, reward });
    void loadChallenges();
    void loadToday();
  }

  async function checkToday() {
    if (!user) return;

    setTodayChecking(true);
    setTodayMessage(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/today/check", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        })
      }, { authRequired: true });
      const payload = (await response.json()) as TodayPayload;
      if (!response.ok || payload.error) throw new Error(payload.error ?? t("today.checkFailed"));

      setToday(payload);
      setTodayMessage(payload.completed ? t("today.completedMessage") : t("today.notReady"));
    } catch (error) {
      setTodayMessage(error instanceof Error ? error.message : t("today.checkFailed"));
    } finally {
      setTodayChecking(false);
    }
  }

  function applyChallengeStatus(challengeId: string, status: ChallengeStatus) {
    challengeMutationVersionRef.current += 1;
    const updateChallenge = (challenge: Challenge): Challenge => challenge.id === challengeId ? { ...challenge, user_challenge_status: status } : challenge;
    const isTarget = (challenge: Challenge) => challenge.id === challengeId;
    const currentChallenge = [...availableChallenges, ...acceptedChallenges, ...completedChallenges].find(isTarget);
    const nextChallenge = currentChallenge ? updateChallenge(currentChallenge) : undefined;

    setPermanentChallenges((challenges) => challenges.map(updateChallenge));
    setAvailableChallenges((challenges) => {
      const nextChallenges = challenges.filter((challenge) => challenge.id !== challengeId).map(updateChallenge);
      return status === "declined"
        ? sortChallenges([...nextChallenges, nextChallenge].filter(Boolean) as Challenge[])
        : nextChallenges;
    });
    setAcceptedChallenges((challenges) => {
      const nextChallenges = challenges.filter((challenge) => challenge.id !== challengeId).map(updateChallenge);
      return status === "accepted" || status === "failed"
        ? [...nextChallenges, nextChallenge].filter(Boolean) as Challenge[]
        : nextChallenges;
    });
    setCompletedChallenges((challenges) => {
      const nextChallenges = challenges.filter((challenge) => challenge.id !== challengeId).map(updateChallenge);
      return status === "completed"
        ? [...nextChallenges, nextChallenge].filter(Boolean) as Challenge[]
        : nextChallenges;
    });
  }

  function applyProjectStatus(projectId: string, status: ProjectApplicationStatus) {
    projectMutationVersionRef.current += 1;
    const updateProject = (project: Project): Project => project.id === projectId ? { ...project, user_application_status: status } : project;

    setProjects((currentProjects) => currentProjects.map(updateProject));
    setSelectedProject((project) => project && project.id === projectId ? updateProject(project) : project);
  }

  // The explainer opens by itself on the first visit to the challenges tab, then only from the (?) button.
  useEffect(() => {
    if (!active || activeTab !== "challenges" || readExplainerSeen()) return;
    const timer = window.setTimeout(() => {
      if (document.querySelector('[role="dialog"]')) return;
      markExplainerSeen();
      setExplainerOpen(true);
      void trackClientEvent("soft_prompt_shown", { kind: "challenges_explainer", trigger: "first_visit" });
    }, EXPLAINER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [active, activeTab]);

  function openExplainer() {
    markExplainerSeen();
    setExplainerOpen(true);
    void trackClientEvent("soft_prompt_shown", { kind: "challenges_explainer", trigger: "help" });
  }

  function closeExplainer() {
    setExplainerOpen(false);
    void trackClientEvent("soft_prompt_action", { kind: "challenges_explainer", action: "dismiss" });
  }

  function renderChallenge(challenge: Challenge) {
    const expanded = expandedChallengeId === challenge.id;
    return (
      <ChallengeRow
        hero={activeQuest?.id === challenge.id}
        challenge={challenge}
        expanded={expanded}
        key={challenge.id}
        locale={locale}
        userLevel={effectiveUserLevel}
        t={t}
        onToggle={() => setExpandedChallengeId((current) => current === challenge.id ? null : challenge.id)}
      >
        <ChallengeDetailContent
          author={{
            avatarUrl: profile?.avatar_url ?? null,
            displayName: profile?.display_name ?? (profile?.username ? `@${profile.username}` : t("profile.guest")),
            level: effectiveUserLevel
          }}
          challenge={challenge}
          coreBalance={Number(core?.balance ?? 0)}
          questMotives={questInfo?.motives}
          viewerId={user?.id ?? null}
          isActiveQuest={challenge.id === activeQuest?.id}
          isRegistered={Boolean(user)}
          locale={locale}
          userLevel={effectiveUserLevel}
          t={t}
          onAccept={() => acceptChallenge(challenge)}
          onMakeActive={() => makeQuestActive(challenge)}
          onSkip={() => skipQuest(challenge)}
          onGiveUp={() => giveUpChallenge(challenge)}
          onNavigateTesting={onNavigateTesting}
          onComplete={completeChallenge}
          onApplyServerData={applyServerData}
          onRefreshUserData={onRefresh}
        />
      </ChallengeRow>
    );
  }

  return (
    <section className={activeTab === "challenges" ? "challenges-screen quest-hub" : "challenges-screen"}>
      <header className="challenges-header">
        <h1 className={activeTab === "challenges" ? "section-title-with-dot" : undefined}>
          {activeTab === "challenges" ? t("challenges.title") : t("projects.title")}
          {activeTab === "challenges" && challengesUnread ? <i aria-label={t("app.nav.newActivity")} className="unread-dot" role="img" /> : null}
        </h1>
        <span className="challenges-header-actions">
          {(activeTab === "challenges" ? isRefreshing : isProjectsRefreshing) ? <small>{t("wishes.refreshing")}</small> : null}
          {activeTab === "challenges" ? (
            <button className="challenges-help-button" type="button" aria-label={t("challenges.help")} title={t("challenges.help")} onClick={openExplainer}>
              <CircleHelp size={20} aria-hidden="true" />
            </button>
          ) : null}
        </span>
      </header>
      {explainerOpen ? <ChallengesExplainer t={t} onClose={closeExplainer} /> : null}

      {activeTab === "challenges" ? (
        <>
          {status === "loading" && !hasChallenges ? <ChallengeState title={t("app.common.loading")} description={t("challenges.loading.description")} /> : null}
          {status === "offline" && !hasChallenges ? <ChallengeState title={t("app.common.offline")} description={t("challenges.offline.description")} /> : null}

          {today ? (
            <TodayChallengeCard
              expanded={expandedChallengeId === "today"}
              locale={locale}
              message={todayMessage}
              payload={today}
              checking={todayChecking}
              todayUnread={todayUnread}
              t={t}
              onOpenCore={onOpenCore}
              onCheck={checkToday}
              onToggle={() => setExpandedChallengeId((current) => current === "today" ? null : "today")}
            />
          ) : null}
          {activeQuest ? (
            <section className="quest-log" aria-label={t("quests.active.label")}>
              <div className="quest-hero">
                <header className="quest-log-head">
                  <span>{t("quests.active.label")}</span>
                  <small>{questInfo?.activePathStep ? t("quests.active.pathStepShort", { step: questInfo.activePathStep }) : t("quests.active.side")}</small>
                </header>
                {renderChallenge(activeQuest)}
              </div>
              {questInfo && questInfo.pathTotal > 0 ? (
                <button aria-expanded={pathMapOpen} className="quest-route-toggle" type="button" onClick={() => setPathMapOpen((open) => !open)}>
                  <span>{t("quests.active.pathDone", { done: questInfo.pathDone, total: questInfo.pathTotal })}</span>
                  <progress max={questInfo.pathTotal} value={questInfo.pathDone} />
                  <span aria-hidden="true">{pathMapOpen ? "−" : "+"}</span>
                </button>
              ) : null}
              {pathMapOpen && questInfo ? (
                <div className="quest-route-detail">
                  <PathTree done={questInfo.pathDone} total={questInfo.pathTotal} />
                  <PathMap items={visiblePath(pathItems).map((item) => ({ ...item, title: displayText(item.title, "", locale) }))} t={t} />
                </div>
              ) : null}
              {questStandsStill(activeQuest) ? (
                <NovaBubble askText={t("quests.nova.smallerPrompt", { title: displayText(activeQuest.title, "", locale) })} text={t("quests.nova.smaller")} t={t} />
              ) : (
                <NovaBubble askText={t("quests.nova.askPrompt", { title: displayText(activeQuest.title, "", locale) })} text={novaLine(activeQuest.verification_logic, t)} t={t} />
              )}
              {acceptedChallenges.some((challenge) => challenge.verification_logic === "day_2_return" && challenge.user_challenge_status === "accepted") ? (
                <NovaBubble text={t("quests.nova.tomorrowHook")} t={t} />
              ) : null}
            </section>
          ) : null}
          {user && core?.user_id === user.id ? (
            <TrailEntryCard
              level={core.level ?? serverUserLevel ?? 0}
              balance={Number(core.balance ?? 0)}
              userId={user.id}
              locale={locale}
              onOpen={() => { trackProductEvent("trail_scene_entry", { from: "tasks" }); setTrailOpen(true); }}
            />
          ) : null}
          <DreamStepCard locale={locale} />
          {questInfo && user ? <ContinueQuestion locale={locale} registeredAt={user.created_at ?? null} t={t} userId={user.id} /> : null}

          <ChallengeSection
            challenges={availableChallenges}
            emptyMessage={t("challenges.emptyArchive")}
            title={t("challenges.available")}
            unread={challengesUnread}
            t={t}
            renderChallenge={renderChallenge}
            open={availableOpen}
            onToggle={() => {
              setAvailableOpen((current) => !current);
              if (availableOpen) setExpandedChallengeId(null);
            }}
            count={availableChallenges.length}
          />

          <ChallengeSection
            challenges={acceptedChallenges}
            emptyMessage={t("challenges.emptyArchive")}
            title={t("challenges.accepted")}
            unread={false}
            t={t}
            renderChallenge={renderChallenge}
            open={acceptedOpen}
            onToggle={() => {
              setAcceptedOpen((current) => !current);
              if (acceptedOpen) setExpandedChallengeId(null);
            }}
            count={acceptedChallenges.length}
          />

          <ChallengeSection
            challenges={almostAvailableChallenges}
            emptyMessage={t("challenges.emptyArchive")}
            title={t("challenges.almostAvailable")}
            unread={false}
            t={t}
            renderChallenge={renderChallenge}
            open={almostAvailableOpen}
            onToggle={() => {
              setAlmostAvailableOpen((current) => !current);
              if (almostAvailableOpen) setExpandedChallengeId(null);
            }}
            count={almostAvailableChallenges.length}
          />

          {moreChallenges.length > 0 ? (
            <ChallengeSection
              challenges={moreChallenges}
              emptyMessage={t("challenges.emptyArchive")}
              title={t("quests.more")}
              unread={false}
              t={t}
              renderChallenge={renderChallenge}
              open={moreOpen}
              onToggle={() => {
                setMoreOpen((current) => !current);
                if (moreOpen) setExpandedChallengeId(null);
              }}
              count={moreChallenges.length}
            />
          ) : null}

          <ChallengeSection
            challenges={permanentChallenges}
            emptyMessage={t("challenges.emptyArchive")}
            title={t("challenges.permanent")}
            unread={false}
            t={t}
            renderChallenge={renderChallenge}
            open={permanentOpen}
            onToggle={() => {
              setPermanentOpen((current) => !current);
              if (permanentOpen) setExpandedChallengeId(null);
            }}
            count={permanentChallenges.length}
          />

          <ChallengeSection
            challenges={completedChallenges}
            emptyMessage={t("challenges.emptyArchive")}
            title={t("challenges.completedPlural")}
            unread={false}
            t={t}
            renderChallenge={renderChallenge}
            open={completedOpen}
            onToggle={() => {
              setCompletedOpen((current) => !current);
              if (completedOpen) setExpandedChallengeId(null);
            }}
            count={completedChallenges.length}
          />
          <CoreJourneyCard onOpen={onOpenCore} />
          {questInfo ? <QuestLeaders refreshKey={questInfo.pathDone} t={t} /> : null}
        </>
      ) : (
        <>
          {projectStatus === "loading" && !hasProjects ? <ChallengeState title={t("app.common.loading")} description={t("projects.loading.description")} /> : null}
          {projectStatus === "offline" && !hasProjects ? <ChallengeState title={t("app.common.offline")} description={t("projects.offline.description")} /> : null}

          {projectStatus === "loading" && !hasProjects ? null : (
            <ProjectSection projects={projects} emptyMessage={t("projects.no_projects")} locale={locale} t={t} onOpen={(project) => {
              // A project with a community page opens it (feed, join, tasks, mission); others keep the detail sheet.
              const community = communityById(project.id);
              if (community) window.location.assign(`/c/${community.slug}`);
              else setSelectedProject(project);
            }} />
          )}
        </>
      )}

      {selectedProject ? (
        <ProjectDetailModal
          isRegistered={Boolean(user)}
          locale={locale}
          project={selectedProject}
          t={t}
          onApply={(message) => applyToProject(selectedProject, message)}
          onClose={() => setSelectedProject(null)}
        />
      ) : null}

      {completionReward ? <ChallengeCompleteModal challenge={completionReward.challenge} reward={completionReward.reward} locale={locale} t={t} onClose={() => setCompletionReward(null)} onOpenFeedDrafts={onOpenFeedDrafts} onOpenCore={onOpenCore} /> : null}

      {trailOpen ? (
        <TrailSceneHost
          key={user?.id}
          viewActive={active}
          onOpenWishes={onOpenWishes}
          onOpenChallenge={(id) => setRevealRequest(id)}
          onOpenTasks={() => { setAvailableOpen(true); window.scrollTo({ top: 0, behavior: "auto" }); }}
          onOpenCore={onOpenCore}
          onOpenNova={onOpenNova}
          onTaken={() => { void loadChallenges(); }}
          onClose={() => setTrailOpen(false)}
        />
      ) : null}
    </section>
  );
}

function ChallengeSection({
  challenges,
  emptyMessage,
  title,
  unread,
  t,
  renderChallenge,
  open,
  onToggle,
  count
}: {
  challenges: Challenge[];
  emptyMessage: string;
  title: string;
  unread?: boolean;
  t: TFunction;
  renderChallenge: (challenge: Challenge) => ReactNode;
  open: boolean;
  onToggle: () => void;
  count: number;
}) {
  return (
    <section className="challenge-section">
      <h2 className="challenge-section-heading">
        <button className="challenge-section-toggle" type="button" aria-expanded={open} onClick={onToggle}>
          <span className="section-title-with-dot">
            {title}
            {unread ? <i aria-label={t("app.nav.newActivity")} className="unread-dot" role="img" /> : null}
          </span>
          <span className="challenge-section-meta">
            <strong>{count}</strong>
            <span aria-hidden="true" className={`challenge-section-chevron${open ? " is-open" : ""}`}>⌄</span>
          </span>
        </button>
      </h2>
      {open ? (challenges.length === 0 ? (
        <div className="task-empty">{emptyMessage}</div>
      ) : (
        <div className="challenge-list">
          {challenges.map(renderChallenge)}
        </div>
      )) : null}
    </section>
  );
}

function ProjectSection({ projects, emptyMessage, locale, t, onOpen }: { projects: Project[]; emptyMessage: string; locale: AppLocale; t: TFunction; onOpen: (project: Project) => void }) {
  if (projects.length === 0) {
    return (
      <section className="challenge-section">
        <div className="task-empty">{emptyMessage}</div>
      </section>
    );
  }

  // Projects the user already applied to come first, approved before pending, like "Accepted" in challenges.
  const mine = projects
    .filter((project) => project.user_application_status === "approved" || project.user_application_status === "pending")
    .sort((a, b) => Number(b.user_application_status === "approved") - Number(a.user_application_status === "approved"));
  const open = projects.filter((project) => !mine.includes(project));

  return (
    <>
      {mine.length > 0 ? <ProjectGroup title={t("projects.mine")} projects={mine} locale={locale} t={t} onOpen={onOpen} /> : null}
      {open.length > 0 ? <ProjectGroup title={t("projects.open")} projects={open} locale={locale} t={t} onOpen={onOpen} /> : null}
    </>
  );
}

function ProjectGroup({ title, projects, locale, t, onOpen }: { title: string; projects: Project[]; locale: AppLocale; t: TFunction; onOpen: (project: Project) => void }) {
  const [open, setOpen] = useState(true);

  return (
    <section className="challenge-section">
      <h2 className="challenge-section-heading">
        <button className="challenge-section-toggle" type="button" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
          <span>{title}</span>
          <span className="challenge-section-meta">
            <strong>{projects.length}</strong>
            <span aria-hidden="true" className={`challenge-section-chevron${open ? " is-open" : ""}`}>⌄</span>
          </span>
        </button>
      </h2>
      {open ? (
        <div className="challenge-list">
          {projects.map((project) => (
            <ProjectRow key={project.id} locale={locale} project={project} t={t} onOpen={() => onOpen(project)} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function TodayChallengeCard({
  onOpenCore,
  checking,
  expanded,
  locale,
  message,
  payload,
  todayUnread,
  t,
  onCheck,
  onToggle
}: {
  checking: boolean;
  expanded: boolean;
  locale: AppLocale;
  message: string | null;
  payload: TodayPayload;
  onOpenCore: () => void;
  todayUnread: boolean;
  t: TFunction;
  onCheck: () => void;
  onToggle: () => void;
}) {
  const [artFailed, setArtFailed] = useState(false);
  const progress = Number(payload.today.progress_core ?? 0);
  const target = Math.max(0, Number(payload.today.target_core ?? 0));
  const complete = payload.today.status === "completed";
  const percent = target > 0 ? Math.min(100, Math.max(0, progress / target * 100)) : 0;

  return (
    <>
    <button className="quest-day" type="button" onClick={onToggle} aria-haspopup="dialog">
      {artFailed ? <Trophy size={30} /> : <img alt="" src="/challenges/today-medallion.png" onError={() => setArtFailed(true)} />}
      <span className="quest-day-body">
        <span className="quest-day-line">
          <strong>{t("home.dailyGoal.title")}{todayUnread ? <i aria-label={t("app.nav.newActivity")} className="unread-dot" role="img" /> : null}</strong>
          <span>{formatTodayMoney(progress, locale)} / {formatTodayMoney(target, locale)} Core</span>
        </span>
        <progress aria-label={t("today.progress")} max={100} value={percent} />
        {payload.setupRequired ? <small>{t("home.dailyGoal.setup")}</small> : null}
      </span>
      {complete ? <CheckCircle2 size={18} /> : <ArrowRight size={17} />}
    </button>
    {expanded ? (
      <Sheet bare fullscreen className="challenge-detail-sheet" ariaLabel={t("today.title")} closeLabel={t("app.common.close")} onClose={onToggle}>
      <div className="today-challenge-card">
        <div className="today-challenge-head">
          <span>
            <strong>{complete ? t("today.challengeTitle") : t("home.dailyGoal.title")}</strong>
            <small>{payload.showIntro ? t("today.intro") : t("today.subtitle")}</small>
          </span>
        </div>

        <div className="today-progress" aria-label={t("today.progress")}>
          <span style={{ width: `${percent}%` }} />
        </div>

        <div className="today-streak-row">
          <span>{t("today.checkInStreak", { count: payload.checkInStreak })}</span>
          <span>{t("today.completionStreak", { count: payload.completionStreak })}</span>
          {payload.credit ? <span>{t("today.halfStreak", { count: payload.credit.countedStreak })}</span> : null}
        </div>

        <div className="today-checklist">
          {payload.items.map((item) => (
            <span className={item.status === "done" ? "done" : ""} key={item.id}>
              <CheckCircle2 size={15} />
              {text(item.title, item.item_key, locale)}
            </span>
          ))}
        </div>

        {payload.setupRequired ? <div className="today-note">
          <p>{t("today.setupRequired")}</p>
          <button type="button" className="text-button" onClick={() => { onToggle(); onOpenCore(); }}>{t("journey.growthPlan")} →</button>
        </div> : null}
        {message ? <p className={complete ? "today-note success" : "today-note"}>{message}</p> : null}

        <button className="challenge-primary-action today-check-action" type="button" disabled={checking || complete} onClick={onCheck}>
          {complete ? t("today.completed") : checking ? t("challenges.checking") : t("today.check")}
        </button>
      </div>
      </Sheet>
    ) : null}
    </>
  );
}

function ProjectRow({ project, locale, t, onOpen }: { project: Project; locale: AppLocale; t: TFunction; onOpen: () => void }) {
  const status = project.user_application_status;
  const community = communityById(project.id);
  if (community) {
    // A community row: its own badge, the current title and tagline from the catalog, members, and whether you joined.
    const lang = communityLang(locale);
    const joined = status === "approved" || status === "pending";
    return (
      <button className="challenge-row project-row community-row" type="button" onClick={onOpen}>
        <CommunityBadge content={community} size={56} />
        <span className="challenge-row-body">
          <span className="challenge-row-title">{community.title[lang]}</span>
          <small>{community.tagline[lang]}</small>
          <span className="challenge-meta">
            {joined ? <span className="project-status approved">{t("projects.approved")}</span> : null}
            <span><Users size={12} aria-hidden="true" />{project.current_participants}</span>
          </span>
        </span>
      </button>
    );
  }

  return (
    <button className="challenge-row project-row" type="button" onClick={onOpen}>
      <ChallengeVisual challenge={{ id: project.id, category: project.category, image_url: project.image_url, verification_logic: null, title: project.title }} fallbackIcon={Rocket} />
      <span className="challenge-row-body">
        <span className="challenge-row-title">{displayText(project.title, t("projects.project"), locale)}</span>
        <small>{displayText(project.description, "", locale)}</small>
        <span className="challenge-meta">
          {status ? <span className={`project-status ${status}`}>{getProjectStatusLabel(status, t)}</span> : null}
          <span><Users size={12} aria-hidden="true" />{participantsText(project)}</span>
          <span>{t("app.common.level")} {project.level}</span>
          {project.deadline ? <span><Clock3 size={12} aria-hidden="true" />{formatDate(project.deadline, locale)}</span> : null}
        </span>
      </span>
    </button>
  );
}

export function ChallengeVisual({ challenge, title = "", fallbackIcon }: { challenge: Pick<Challenge, "id" | "category" | "image_url" | "verification_logic" | "title" | "acquisition_target">; title?: string; fallbackIcon?: LucideIcon }) {
  const Icon = fallbackIcon ?? getChallengeIcon(challenge as Challenge);
  const tone = getChallengeTone(challenge as Challenge);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const own = isOwnImage(challenge.image_url) ? challenge.image_url : null;
  const cover = own ?? challengeCover(challenge.verification_logic, challenge.acquisition_target);
  const imageUrl = cover && failedImageUrl !== cover ? cover : null;
  const milestoneArt = Boolean(imageUrl?.startsWith("/milestones/"));
  const objectArt = Boolean(imageUrl && ((imageUrl.startsWith("/challenges/") && imageUrl.endsWith(".png")) || imageUrl === "/core/core-reactor-pearl.webp"));
  const visualClass = imageUrl ? (milestoneArt ? " challenge-art-milestone" : objectArt ? " challenge-art-object" : "") : " challenge-art-fallback";
  const glyph = challengeGlyph(challenge.verification_logic, challenge.category);
  const badge = challenge.verification_logic?.startsWith("acquisition_") || challenge.verification_logic?.startsWith("sales_total_") ? challengeBadge(title) : null;
  const stage = challenge.verification_logic?.match(/^achievement:[a-z_]+:(\d+)$/)?.[1];
  const seed = artSeed(challenge.id);
  const style = imageUrl ? undefined : ({ "--art-shift": `${seed.shift}deg`, "--art-x": `${seed.x}%`, "--art-y": `${seed.y}%` } as React.CSSProperties);

  return (
    <span className={`challenge-thumb challenge-visual-${tone}${visualClass}`} style={style}>
      {imageUrl ? <img alt="" src={imageUrl} loading="lazy" onError={() => setFailedImageUrl(imageUrl)} /> : glyph ? <span className="challenge-art-glyph" aria-hidden="true"><ChallengeGlyphIcon name={glyph} /></span> : <span className="challenge-art-icon"><Icon size={25} /></span>}
      {stage || (!imageUrl && badge) ? <b className="challenge-art-badge" aria-hidden="true">{stage ?? badge}</b> : null}
    </span>
  );
}

function ChallengeRow({ challenge, children, expanded, locale, userLevel, t, onToggle, hero }: { hero: boolean; challenge: Challenge; children: ReactNode; expanded: boolean; locale: AppLocale; userLevel: number; t: TFunction; onToggle: () => void }) {
  const accepted = isActiveChallenge(challenge);
  const completed = challenge.user_challenge_status === "completed";
  const accessReasons = challenge.access_reasons ?? getChallengeAccessReasons(challenge, userLevel);
  const locked = !accepted && !completed && (challenge.can_accept === false || accessReasons.length > 0);
  const title = displayText(challenge.title, t("challenges.challenge"), locale);
  const reward = challengeRewardText(challenge, locale);
  const rewardLabel = reward || t("challenges.rewardUnknown");
  const description = hero ? displayText(challenge.description, "", locale) : "";
  const state = getChallengeRowState(challenge, userLevel, t);

  return (
    <>
    <details className="challenge-disclosure" id={`challenge-${challenge.id}`} open={false}>
      <summary aria-label={[title, rewardLabel, state].filter(Boolean).join(". ")} className={locked ? "challenge-row locked" : "challenge-row"} onClick={(event) => { event.preventDefault(); onToggle(); }}>
        <ChallengeVisual challenge={challenge} title={title} />
        <span className="challenge-row-body">
          <span className="challenge-row-title">{title}</span>
          {description && description !== title ? <span className="quest-brief">{description}</span> : null}
          <span className="challenge-row-summary">
            <span className={reward ? "challenge-row-reward" : "challenge-row-reward unknown"}>{rewardLabel}</span>
            {state ? <span className="challenge-row-state">{state}</span> : challenge.progress ? <span className="challenge-row-state">{challenge.progress.unit === "usd" ? `${formatRoundedMoney(challenge.progress.current, locale)} / ${formatRoundedMoney(challenge.progress.target, locale)}` : t("challenges.progressDays", { current: challenge.progress.current, target: challenge.progress.target })}</span> : null}
          </span>
          {hero ? <span className="quest-continue">{t("nextHook.continue")} <ArrowRight size={17} /></span> : null}
        </span>
      </summary>
    </details>
    {expanded ? (
      <Sheet bare fullscreen className="challenge-detail-sheet" ariaLabel={title} closeLabel={t("app.common.close")} onClose={onToggle}>
        <header className="challenge-detail-head">
          <ChallengeVisual challenge={challenge} title={title} />
          <span>
            <h2>{title}</h2>
            <span className={reward ? "challenge-row-reward" : "challenge-row-reward unknown"}>{rewardLabel}</span>
          </span>
        </header>
        {children}
      </Sheet>
    ) : null}
    </>
  );
}

function ChallengeDetailContent({
  author,
  challenge,
  coreBalance,
  questMotives,
  viewerId,
  isActiveQuest,
  isRegistered,
  locale,
  userLevel,
  t,
  onAccept,
  onMakeActive,
  onSkip,
  onGiveUp,
  onNavigateTesting,
  onComplete,
  onApplyServerData,
  onRefreshUserData
}: {
  author: { avatarUrl: string | null; displayName: string; level: number };
  challenge: Challenge;
  coreBalance: number;
  questMotives?: string[];
  viewerId: string | null;
  isActiveQuest: boolean;
  isRegistered: boolean;
  locale: AppLocale;
  userLevel: number;
  t: TFunction;
  onAccept: () => Promise<void>;
  onMakeActive: () => Promise<void>;
  onSkip: () => Promise<void>;
  onGiveUp: () => Promise<void>;
  onNavigateTesting: (target: AppTestingNavigationTarget) => void;
  onComplete: (challenge: Challenge, reward: CompletionReward) => void;
  onApplyServerData: (data: { core?: CoreAccount | null; wallet?: WalletAccount | null }) => void;
  onRefreshUserData: () => Promise<void>;
}) {
  const completed = challenge.user_challenge_status === "completed";
  const accepted = isActiveChallenge(challenge);
  const accessReasons = challenge.access_reasons ?? getChallengeAccessReasons(challenge, userLevel);
  const locked = !accepted && !completed && (challenge.can_accept === false || accessReasons.length > 0);
  const needsGoalPlan = challenge.verification_logic === "calculate_time_to_goal" && accepted && !completed && !locked;
  const needsFirstStep = challenge.verification_logic === FIRST_STEP_LOGIC && accepted && !completed && !locked;
  // The visual mini path replaces the first-step question where turned on (/?story=1, docs/SIMPLE_CORE_LOOP_PLAN.md).
  const [lifeChoices, setLifeChoices] = useState(false);
  useEffect(() => {
    if (!needsFirstStep) return;
    try {
      setLifeChoices(lifeChoicesEnabled(window.location.search, (key) => window.localStorage.getItem(key), (key, value) => window.localStorage.setItem(key, value)));
    } catch {
      setLifeChoices(new URLSearchParams(window.location.search).get("story") === "1");
    }
  }, [needsFirstStep]);
  const needsWish = challenge.verification_logic === "has_wish" && accepted && !completed && !locked;
  // Quests with their own step-by-step scene: the generic instructions from the database would repeat or contradict it.
  const needsInvite = challenge.verification_logic === "has_referral" && accepted && !completed && !locked;
  const needsAppInstalled = challenge.verification_logic === APP_INSTALLED_LOGIC && accepted && !completed && !locked;
  const needsAbundanceQuiz = challenge.verification_logic === ABUNDANCE_QUIZ_LOGIC && accepted && !completed && !locked;
  const needsDuo = challenge.verification_logic === DUO_LOGIC && accepted && !completed && !locked;
  const needsFocusDays = challenge.verification_logic === FOCUS_DAYS_LOGIC && accepted && !completed && !locked;
  const needsHelpNewcomer = challenge.verification_logic === HELP_NEWCOMER_LOGIC && accepted && !completed && !locked;
  const dreamRound = !completed && !locked ? dreamRoundFromLogic(challenge.verification_logic) : null;
  const firstPost = challenge.verification_logic === FIRST_POST_LOGIC && accepted && !completed && !locked;
  const hasOwnScene = firstPost || Boolean(dreamRound) || needsFirstStep || needsWish || needsGoalPlan || needsInvite || needsAppInstalled || needsAbundanceQuiz || needsDuo || needsFocusDays || needsHelpNewcomer;
  const needsAttentionChallenge = challenge.verification_logic === "attention_value_audit" && accepted && !completed && !locked;
  const needsNicheChallenge = challenge.verification_logic === "niche_task_chosen" && accepted && !completed && !locked;
  const needsValuesChallenge = challenge.verification_logic === "values_goals_defined" && accepted && !completed && !locked;
  const needsInstallPingChallenge = challenge.verification_logic === "install_ping_answered" && accepted && !completed && !locked;
  const needsCoreLawChallenge = challenge.verification_logic === "core_law_understood" && accepted && !completed && !locked;
  const codeChannel = isChannelCodeLogic(challenge.verification_logic) && accepted && !completed && !locked ? CHANNEL_CODE_CHALLENGES[challenge.verification_logic] : null;
  const needsAppTesting = challenge.verification_logic === "app_testing_feedback" && accepted && !completed && !locked;
  const needsAcquisition = challenge.verification_logic === "acquisition_publications_milestone" || challenge.verification_logic?.startsWith("acquisition_metric_") === true;
  const needsPeerReviews = challenge.verification_logic === "peer_reviews";
  // Scored by the AI reviewer, so there is no "Check completion" button; the card shows the answer form and the review.
  const needsAiEssay = challenge.verification_logic === "ai_essay_review";
  const [acceptStatus, setAcceptStatus] = useState<"idle" | "loading" | "error">("idle");
  const [checkStatus, setCheckStatus] = useState<"idle" | "loading" | "error">("idle");
  const [giveUpStatus, setGiveUpStatus] = useState<"idle" | "loading" | "error">("idle");
  const [activeStatus, setActiveStatus] = useState<"idle" | "loading" | "error">("idle");
  const [skipAsk, setSkipAsk] = useState(false);
  const [authStatus, setAuthStatus] = useState<"idle" | "loading" | "error">("idle");
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [checkReason, setCheckReason] = useState<ChallengeCheckReasonCode | null>(null);
  const sectionTarget = parseActionView(challenge.action_view);
  const instructionParts = splitChallengeInstructions(displayText(challenge.instructions, "", locale));
  const [attentionProofRecorded, setAttentionProofRecorded] = useState(false);
  const [coreLawPassed, setCoreLawPassed] = useState(false);
  const [nicheTaskChosen, setNicheTaskChosen] = useState(false);
  const [valuesDone, setValuesDone] = useState(false);
  const [installPingPassed, setInstallPingPassed] = useState(false);
  const [channelCode, setChannelCode] = useState("");

  useEffect(() => {
    setAttentionProofRecorded(false);
    setCoreLawPassed(false);
    setNicheTaskChosen(false);
    setValuesDone(false);
    setInstallPingPassed(false);
  }, [challenge.id]);

  async function handleCheck({ proofJustSaved = false }: { proofJustSaved?: boolean } = {}) {

    if (needsAttentionChallenge && !attentionProofRecorded) {
      setCheckMessage(t("challenges.attention.required"));
      setCheckStatus("idle");
      return;
    }

    if (needsNicheChallenge && !nicheTaskChosen) {
      setCheckMessage(t("challenges.niche.required"));
      setCheckStatus("idle");
      return;
    }

    if (needsValuesChallenge && !valuesDone) {
      setCheckMessage(t("challenges.values.required"));
      setCheckStatus("idle");
      return;
    }

    if (needsInstallPingChallenge && !installPingPassed) {
      setCheckMessage(t("challenges.install.required"));
      setCheckStatus("idle");
      return;
    }

    if (codeChannel && channelCode.length !== 6) {
      setCheckMessage(t("challenges.code.required"));
      setCheckStatus("idle");
      return;
    }

    if (needsCoreLawChallenge && !coreLawPassed) {
      setCheckMessage(t("challenges.coreQuiz.required"));
      setCheckStatus("idle");
      return;
    }

    setCheckStatus("loading");
    // A scene that has just saved its proof checks itself, so the reward comes without another tap.
    setCheckMessage(proofJustSaved ? t("challenges.checking") : null);
    setCheckReason(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/challenges/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(codeChannel ? { challengeId: challenge.id, code: channelCode } : { challengeId: challenge.id })
      }, { authRequired: true });
      const payload = (await response.json()) as CheckChallengeResponse;

      if (!response.ok || payload.error) {
        throw new Error(payload.error ?? t("challenges.checkFailed"));
      }

      if (!payload.completed) {
        // English keeps the detailed server reason; other languages get the translated message for its code.
        const reasonCode = payload.reasonCode ?? null;
        setCheckReason(reasonCode);
        setCheckMessage(reasonCode && (locale !== "en" || !payload.message) ? t(`challenges.reason.${reasonCode}` as MessageKey, payload.reasonParams ?? undefined) : payload.message ?? t("challenges.checkPending"));
        setCheckStatus("idle");
        return;
      }

      const reward = {
        coreAmount: payload.coreRewardAmount ?? challenge.core_reward_amount,
        walletAmount: payload.walletRewardAmount ?? challenge.wallet_reward_amount,
        claimed: Boolean(payload.rewardClaimed),
        coreBalanceAfter: payload.core?.balance ?? null,
        walletBalanceAfter: payload.wallet?.balance ?? null,
        feedPostId: payload.feedPostId ?? null
      };
      onApplyServerData({ core: payload.core, wallet: payload.wallet });
      onComplete(challenge, reward);
      if (reward.claimed) playUiSound("reward");
      await onRefreshUserData();
      setCheckStatus("idle");
    } catch (error) {
      console.error(error);
      setCheckMessage(error instanceof Error ? error.message : t("challenges.checkFailed"));
      setCheckStatus("error");
    }
  }

  async function handleAccept() {
    setAcceptStatus("loading");
    setCheckMessage(null);

    try {
      await onAccept();
      setAcceptStatus("idle");
    } catch (error) {
      console.error(error);
      setCheckMessage(error instanceof Error ? error.message : t("challenges.checkFailed"));
      setAcceptStatus("error");
    }
  }

  async function handleMakeActive() {
    setActiveStatus("loading");
    setCheckMessage(null);
    try {
      await onMakeActive();
      setActiveStatus("idle");
    } catch (error) {
      setCheckMessage(error instanceof Error ? error.message : t("quests.makeActiveFailed"));
      setActiveStatus("error");
    }
  }

  async function handleSkip(reason: string) {
    setSkipAsk(false);
    void trackClientEvent("quest_skip_reason", { challenge_id: challenge.id, logic: challenge.verification_logic ?? null, reason });
    setActiveStatus("loading");
    setCheckMessage(null);
    try {
      await onSkip();
      setActiveStatus("idle");
    } catch (error) {
      setCheckMessage(error instanceof Error ? error.message : t("quests.makeActiveFailed"));
      setActiveStatus("error");
    }
  }

  async function handleGiveUp() {
    setGiveUpStatus("loading");
    setCheckMessage(null);

    try {
      await onGiveUp();
      setGiveUpStatus("idle");
    } catch (error) {
      console.error(error);
      setCheckMessage(error instanceof Error ? error.message : t("challenges.giveUpFailed"));
      setGiveUpStatus("error");
    }
  }

  async function handleSignup() {
    setAuthStatus("loading");
    setCheckMessage(null);
    try {
      await getOrCreateLocalGuest();
      await signInWithGoogle();
    } catch (error) {
      console.error(error);
      setCheckMessage(error instanceof Error ? error.message : t("challenges.signInGoogle"));
      setAuthStatus("error");
    }
  }

  async function recordAttentionProof(minutesPerDay: number, hourlyValueUsd: number) {
    const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        verificationLogic: "attention_value_audit",
        proofKey: "attention_audit_completed",
        minutesPerDay,
        hourlyValueUsd
      })
    }, { authRequired: true });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) throw new Error(payload.error ?? t("challenges.attention.saveFailed"));
  }

  async function recordNicheProof(taskKey: string) {
    const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationLogic: "niche_task_chosen", proofKey: "niche_task_chosen", taskKey })
    }, { authRequired: true });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) throw new Error(payload.error ?? t("challenges.niche.saveFailed"));
  }

  async function recordCoreLawProof(score: number) {
    const response = await fetchWithSupabaseAuth("/api/challenges/progress", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verificationLogic: "core_law_understood", proofKey: "core_law_understood", score })
    }, { authRequired: true });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok || payload.error) throw new Error(payload.error ?? t("challenges.coreQuiz.recordFailed"));
  }

  return (
    <div className="challenge-modal-body challenge-inline-detail">
      {displayText(challenge.description, "", locale) && !needsFirstStep && !needsAppInstalled ? <p>{displayText(challenge.description, "", locale)}</p> : null}

      <div className="challenge-detail-grid">
        <span>
          <Trophy size={17} />
          {challengeRewardText(challenge, locale) || t("challenges.rewardUnknown")}
        </span>
        <span>
          <ShieldCheck size={17} />
          {getVerificationLabel(challenge.verification_type, t)}
        </span>
        {challenge.duration_days ? (
          <span>
            <Clock3 size={17} />
            {challenge.duration_days} {t("app.common.days.short")}
          </span>
        ) : null}
      </div>

      {(needsFirstStep || firstPost || needsInvite) && (
        <a className="challenge-secondary-action" href={firstPost || needsInvite ? "/studio" : "/studio#paths"} target="_blank" rel="noopener noreferrer">
          {t(firstPost || needsInvite ? "studio.open" : "studio.paths")} ↗
        </a>
      )}
      {firstPost ? <FirstFuturePost key={viewerId} /> : null}
      {challenge.verification_logic === FIRST_COMMENT_LOGIC && accepted && !completed && !locked ? (
        <div className="future-quest">
          <span>{futureUi[communityLang(locale)].comment}</span>
          <a href={`/c/${FUTURE_SLUG}`} target="_blank" rel="noopener noreferrer">{futureUi[communityLang(locale)].open}</a>
        </div>
      ) : null}

      {instructionParts.why && !hasOwnScene ? (
        <section>
          <h4>{t("challenges.why")}</h4>
          <p>{instructionParts.why}</p>
        </section>
      ) : null}

      {(instructionParts.steps.length > 0 || instructionParts.note) && !hasOwnScene ? (
        <section>
          <h4>{instructionParts.steps.length > 0 ? t("challenges.steps") : t("challenges.instructions")}</h4>
          {instructionParts.steps.length > 0 ? (
            <ol className="challenge-steps">
              {instructionParts.steps.map((step, index) => <li key={index}>{step}</li>)}
            </ol>
          ) : null}
          {instructionParts.note ? <p>{instructionParts.note}</p> : null}
        </section>
      ) : null}

      {displayText(challenge.requirements, "", locale) && !hasOwnScene ? (
        <section>
          <h4>{t("challenges.acceptance")}</h4>
          <p>{displayText(challenge.requirements, "", locale)}</p>
        </section>
      ) : null}

      {!completed && challenge.progress ? (
        <div className="challenge-access" aria-label={t("challenges.progress")}>
          {challenge.progress.unit === "usd" ? `${formatRoundedMoney(challenge.progress.current, locale)} / ${formatRoundedMoney(challenge.progress.target, locale)}` : t("challenges.progressDays", { current: challenge.progress.current, target: challenge.progress.target })}
        </div>
      ) : null}

      {completed ? (
        <div className="challenge-access completed">
          <CheckCircle2 size={17} />
          {t("challenges.completed")}
        </div>
      ) : null}

      {!completed && locked ? (
        <div className="challenge-access locked">
          {accessReasons.includes("first_result") ? t("challenges.firstResultRequired") : accessReasons.includes("prerequisite") ? t("challenges.prerequisiteRequired") : accessReasons.includes("humanity") ? t("challenges.humanityRequired") : t("challenges.availableFrom", { level: challenge.difficulty_level })}
        </div>
      ) : null}

      {needsFirstStep ? (
        lifeChoices && !parseMotives(questMotives).length
          ? <button className="challenge-primary-action" type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_LIFE_CHOICES_EVENT, { detail: { challengeId: challenge.id } }))}>{lifeUi("continue", locale)}</button>
          : lifeChoices && parseMotives(questMotives).includes("own")
            ? <LifeChoicesResult locale={locale} claimLabel={t("quests.firstStep.claim")} claiming={checkStatus === "loading"} onClaim={() => void handleCheck({ proofJustSaved: true })} fallback={<FirstStepQuest savedMotives={parseMotives(questMotives)} question={displayText(challenge.description, "", locale)} t={t} onAnswered={() => void handleCheck({ proofJustSaved: true })} />} />
            : <FirstStepQuest savedMotives={parseMotives(questMotives)} question={displayText(challenge.description, "", locale)} t={t} onAnswered={() => void handleCheck({ proofJustSaved: true })} />
      ) : null}

      {dreamRound ? <DreamRoundQuest round={dreamRound} challengeId={challenge.id} locale={locale} claiming={checkStatus === "loading"} onClaim={() => void handleCheck({ proofJustSaved: true })} /> : null}

      {needsWish ? <ChooseWishQuest locale={locale} motives={questMotives} t={t} userId={viewerId} onSaved={() => void handleCheck({ proofJustSaved: true })} /> : null}

      {needsAbundanceQuiz ? <AbundanceQuiz locale={locale} t={t} claiming={checkStatus === "loading"} onClaim={() => void handleCheck()} /> : null}
      {needsAppInstalled ? <AppInstalledQuest locale={locale} t={t} claiming={checkStatus === "loading"} onClaim={() => void handleCheck()} /> : null}

      {needsGoalPlan ? <CorePowerQuest coreBalance={coreBalance} locale={locale} t={t} userId={viewerId} onSaved={() => void handleCheck({ proofJustSaved: true })} /> : null}

      {needsAttentionChallenge ? (
        <AttentionValueChallenge
          locale={locale}
          onPassedChange={setAttentionProofRecorded}
          onProof={recordAttentionProof}
          t={t}
        />
      ) : null}

      {needsNicheChallenge ? (
        <NicheTaskChallenge
          locale={locale}
          onPassedChange={setNicheTaskChosen}
          onProof={recordNicheProof}
          t={t}
        />
      ) : null}

      {needsValuesChallenge ? (
        <ValuesGoalsActivity
          locale={locale}
          t={t}
          onProgress={(profile) => setValuesDone(Boolean(profile.wheelSavedAt) && profile.swipeCount >= profile.challengeSwipes)}
        />
      ) : null}

      {needsInstallPingChallenge ? (
        <InstallPingChallenge locale={locale} onPassedChange={setInstallPingPassed} t={t} />
      ) : null}

      {codeChannel ? (
        <ChannelCodeChallenge challengeId={challenge.id} channel={codeChannel} t={t} onCodeChange={setChannelCode} />
      ) : null}

      {needsCoreLawChallenge ? (
        <CoreLawGrowthChallenge
          locale={locale}
          onPassedChange={setCoreLawPassed}
          onProof={recordCoreLawProof}
          t={t}
        />
      ) : null}

      {needsAcquisition && (accepted || completed) && !locked ? (
        <AcquisitionChallengePanel challenge={challenge} locale={locale} readOnly={completed} onRefresh={onRefreshUserData} onComplete={(reward) => onComplete(challenge, reward)} />
      ) : null}

      {needsInvite ? <InviteFriendQuest /> : null}
      {needsDuo ? <DuoQuestPanel /> : null}
      {needsFocusDays ? <FocusDaysPanel /> : null}
      {needsHelpNewcomer ? <HelpNewcomerPanel /> : null}

      {challenge.verification_logic === "referral_program" && accepted && !locked ? (
        <>
          <ReferralProgramSummary />
          <InviteKit />
        </>
      ) : null}

      {challenge.verification_logic === "humanity_confirmed" && accepted && !completed && !locked ? <HumanityCard active showWhenVerified /> : null}

      {needsPeerReviews && (accepted || completed) && !locked ? (
        <PeerReviewsPanel challenge={challenge} locale={locale} />
      ) : null}

      {needsAiEssay && (accepted || completed) && !locked ? (
        <AiEssayChallenge
          locale={locale}
          reward={{ coreAmount: challenge.core_reward_amount, walletAmount: challenge.wallet_reward_amount }}
          t={t}
          onRefresh={onRefreshUserData}
        />
      ) : null}

      {needsAppTesting ? (
        <AppTestingSurvey
          author={author}
          challengeReward={{ coreAmount: challenge.core_reward_amount, walletAmount: challenge.wallet_reward_amount }}
          locale={locale}
          t={t}
          onApplyServerData={onApplyServerData}
          onComplete={(reward) => onComplete(challenge, reward)}
          onNavigate={onNavigateTesting}
          onRefresh={onRefreshUserData}
        />
      ) : null}

      {!completed && !locked && accepted && !dreamRound && !needsFirstStep && !needsAppTesting && !needsAcquisition && !needsPeerReviews && !needsAiEssay && !needsAppInstalled && !needsAbundanceQuiz && challenge.verification_logic !== "referral_program" ? (
        <button className="challenge-primary-action" type="button" disabled={checkStatus === "loading"} onClick={() => void handleCheck()}>
          {checkStatus === "loading" ? t("challenges.checking") : t("challenges.check")}
        </button>
      ) : null}

      {!completed && accepted && !isActiveQuest && isRegistered ? (
        <button className="challenge-secondary-action" type="button" disabled={activeStatus === "loading"} onClick={() => void handleMakeActive()}>
          {activeStatus === "loading" ? t("app.common.loading") : t("quests.makeActive")}
        </button>
      ) : null}

      {!completed && accepted && isActiveQuest && isRegistered ? (
        skipAsk ? (
          <div className="quest-skip-ask">
            <p>{t("quests.skipWhy")}</p>
            <div className="quest-tabs">
              {QUEST_SKIP_REASONS.map((reason) => (
                <button className="quest-tab" key={reason} type="button" onClick={() => void handleSkip(reason)}>{t(`quests.skipReason.${reason}` as MessageKey)}</button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <p className="challenge-note">{t("quests.skipHint")}</p>
            <button className="challenge-secondary-action" type="button" disabled={activeStatus === "loading"} onClick={() => setSkipAsk(true)}>
              {activeStatus === "loading" ? t("app.common.loading") : t("quests.skip")}
            </button>
          </>
        )
      ) : null}

      {!completed && accepted && !challenge.is_permanent ? (
        <button className="challenge-secondary-action" type="button" disabled={giveUpStatus === "loading"} onClick={handleGiveUp}>
          {giveUpStatus === "loading" ? t("app.common.loading") : t("challenges.giveUp")}
        </button>
      ) : null}

      {!completed && !locked && !accepted && !isRegistered ? (
        <button className="challenge-primary-action" type="button" disabled={authStatus === "loading"} onClick={handleSignup}>
          {authStatus === "loading" ? t("challenges.openingGoogle") : t("challenges.signInGoogle")}
        </button>
      ) : null}

      {!completed && !locked && !accepted && isRegistered ? (
        <button className="challenge-primary-action" type="button" disabled={acceptStatus === "loading"} onClick={handleAccept}>
          {acceptStatus === "loading" ? t("app.common.loading") : t("challenges.accept")}
        </button>
      ) : null}

      {checkMessage ? <p className={checkStatus === "error" || acceptStatus === "error" || giveUpStatus === "error" ? "challenge-error" : "challenge-note"}>{checkMessage}</p> : null}
      {sectionTarget && !completed && (accepted || checkReason === "not_done_yet") ? (
        <button className="challenge-secondary-action" type="button" onClick={() => window.dispatchEvent(new CustomEvent("oa:open-tab", { detail: sectionTarget }))}>
          {t("challenges.openSection")}
        </button>
      ) : null}
    </div>
  );
}

function ProjectDetailModal({
  isRegistered,
  locale,
  project,
  t,
  onApply,
  onClose
}: {
  isRegistered: boolean;
  locale: AppLocale;
  project: Project;
  t: TFunction;
  onApply: (message: string) => Promise<void>;
  onClose: () => void;
}) {
  const [message, setMessage] = useState("");
  const [applyStatus, setApplyStatus] = useState<"idle" | "loading" | "error">("idle");
  const [authStatus, setAuthStatus] = useState<"idle" | "loading" | "error">("idle");
  const [applyMessage, setApplyMessage] = useState<string | null>(null);
  const status = project.user_application_status;

  async function handleSignup() {
    setAuthStatus("loading");
    setApplyMessage(null);
    try {
      await getOrCreateLocalGuest();
      await signInWithGoogle();
    } catch (error) {
      console.error(error);
      setAuthStatus("error");
    }
  }

  async function handleApply() {
    setApplyStatus("loading");
    setApplyMessage(null);

    try {
      await onApply(message);
      setApplyStatus("idle");
    } catch (error) {
      console.error(error);
      setApplyMessage(error instanceof Error ? error.message : t("projects.applyFailed"));
      setApplyStatus("error");
    }
  }

  return (
    <Sheet bare dismissible={false} className="challenge-modal project-modal" ariaLabel={t("projects.project")}>
        <div className="modal-header">
          <span aria-hidden="true" />
          <h2>{t("projects.project")}</h2>
          <button className="text-button primary" type="button" onClick={onClose}>{t("app.common.close")}</button>
        </div>

        {project.image_url ? <img className="challenge-modal-image" alt="" src={project.image_url} /> : null}

        <div className="challenge-modal-body">
          <div>
            <strong>{formatProjectCategory(project.category)}</strong>
            <h3>{displayText(project.title, t("projects.project"), locale)}</h3>
            <p>{displayText(project.description, "", locale)}</p>
          </div>

          <div className="challenge-detail-grid">
            <span>
              <Users size={17} />
              {t("projects.participants")}: {participantsText(project)}
            </span>
            <span>
              <Rocket size={17} />
              {t("app.common.level")} {project.level}
            </span>
            <span>
              <Clock3 size={17} />
              {project.deadline ? formatDate(project.deadline, locale) : t("projects.noDeadline")}
            </span>
          </div>

          {displayText(project.requirements, "", locale) ? (
            <section>
              <h4>{t("challenges.requirements")}</h4>
              <p>{displayText(project.requirements, "", locale)}</p>
            </section>
          ) : null}

          {displayText(project.instructions, "", locale) ? (
            <section>
              <h4>{t("challenges.instructions")}</h4>
              <p>{displayText(project.instructions, "", locale)}</p>
            </section>
          ) : null}

          <section className="project-tasks">
            <h4>{t("projects.tasks")}</h4>
            {project.project_tasks.length === 0 ? (
              <p className="challenge-note">{t("projects.noTasks")}</p>
            ) : (
              <div className="project-task-list">
                {project.project_tasks.map((task) => (
                  <article className="project-task" key={task.id}>
                    <strong>{displayText(task.title, t("tasks.task"), locale)}</strong>
                    <p>{displayText(task.description, "", locale)}</p>
                    <span>{projectRewardText(task.reward_label, locale) || t("challenges.rewardUnknown")} - {getVerificationLabel(task.verification_type, t)}</span>
                  </article>
                ))}
              </div>
            )}
          </section>

          {status ? (
            <div className={status === "approved" ? "challenge-access completed" : status === "rejected" ? "challenge-access locked" : "challenge-access"}>
              {getProjectStatusLabel(status, t)}
            </div>
          ) : null}

          {!status && !isRegistered ? (
            <button className="challenge-primary-action" type="button" disabled={authStatus === "loading"} onClick={handleSignup}>
              {authStatus === "loading" ? t("challenges.openingGoogle") : t("challenges.signInGoogle")}
            </button>
          ) : null}

          {!status && isRegistered ? (
            <section className="project-application">
              <h4>{t("projects.application_message")}</h4>
              <textarea value={message} placeholder={t("projects.applicationPlaceholder")} onChange={(event) => setMessage(event.target.value)} />
              <button className="challenge-primary-action" type="button" disabled={applyStatus === "loading"} onClick={handleApply}>
                {applyStatus === "loading" ? t("app.common.loading") : (
                  <>
                    <Send size={17} />
                    {t("projects.send_application")}
                  </>
                )}
              </button>
            </section>
          ) : null}

          {authStatus === "error" ? <p className="challenge-error">{t("challenges.authError")}</p> : null}
          {applyMessage ? <p className={applyStatus === "error" ? "challenge-error" : "challenge-note"}>{applyMessage}</p> : null}
        </div>
    </Sheet>
  );
}

function ChallengeCompleteModal({ challenge, reward, locale, t, onClose, onOpenFeedDrafts, onOpenCore }: { challenge: Challenge; reward: CompletionReward; locale: AppLocale; t: TFunction; onClose: () => void; onOpenFeedDrafts: () => void; onOpenCore: () => void }) {
  const rewardSummary = formatRewardAmounts(reward.coreAmount, reward.walletAmount, locale);
  const [rating, setRating] = useState<number | null>(null);
  const [reasons, setReasons] = useState<string[]>([]);
  const [ratingSent, setRatingSent] = useState(false);
  const [novaLineKey] = useState(() => TASK_CHEERS[Math.floor(Math.random() * TASK_CHEERS.length)]);
  const balanceAfter = typeof reward.coreBalanceAfter === "number" ? reward.coreBalanceAfter : null;
  const shownBalance = useCountUp(balanceAfter !== null && reward.claimed && reward.coreAmount > 0 ? balanceAfter - reward.coreAmount : balanceAfter, balanceAfter);

  function sendRating(value: number, nextReasons: string[]) {
    void trackClientEvent("quest_rated", { challenge_id: challenge.id, logic: challenge.verification_logic ?? null, rating: value, reasons: nextReasons.join(",") || null });
    setRatingSent(true);
  }

  function rate(value: number) {
    setRating(value);
    if (value >= 4) sendRating(value, []);
  }

  return (
    <Sheet bare dismissible={false} className="small challenge-complete-modal" titleId="challenge-receipt-title">
        {reward.claimed ? <Confetti /> : null}
        {reward.claimed && reward.coreAmount > 0 ? (
          <div className="quest-reward-burst" aria-hidden="true">
            <span className="quest-reward-amount">+{formatTodayMoney(reward.coreAmount, locale)}</span>
            {shownBalance !== null ? <small>Core {formatTodayMoney(shownBalance, locale)}</small> : null}
          </div>
        ) : <span className="streak-complete-icon"><CheckCircle2 size={30} aria-hidden="true" /></span>}
        <h2 id="challenge-receipt-title">{t("challenges.completeTitle")}</h2>
        <p>{reward.claimed ? t("challenges.rewardClaimed", { rewards: rewardSummary }) : t("challenges.rewardAlreadyClaimed")}</p>
        {reward.claimed ? <NovaCheer text={t(novaLineKey)} /> : null}
        <DailyChestCard inline />
        {reward.claimed && reward.feedPostId ? (
          <QuestShareBox challengeId={challenge.id} logic={challenge.verification_logic} postId={reward.feedPostId} questTitle={displayText(challenge.title, t("challenges.challenge"), locale)} t={t} />
        ) : null}
        {reward.claimed ? <MomentShare kind="quest" title={displayText(challenge.title, t("challenges.challenge"), locale)} line={reward.coreAmount ? `+${formatTodayMoney(reward.coreAmount, locale)} Core` : undefined} /> : null}
        <div className="challenge-receipt">
          <div className="challenge-receipt-row">
            <span>{t("challenges.receipt.challenge")}</span>
            <strong>{displayText(challenge.title, t("challenges.challenge"), locale)}</strong>
          </div>
          <div className="challenge-receipt-row">
            <span>{t("challenges.receipt.verification")}</span>
            <strong>{getVerificationLabel(challenge.verification_type, t)}</strong>
          </div>
          <div className="challenge-receipt-row emphasis">
            <span>{t("challenges.receipt.reward")}</span>
            <strong>{rewardSummary}</strong>
          </div>
          {reward.coreAmount > 0 && typeof reward.coreBalanceAfter === "number" ? (
            <div className="challenge-receipt-row">
              <span>{t("challenges.receipt.balanceAfter")}</span>
              <strong>{formatTodayMoney(reward.coreBalanceAfter, locale)}</strong>
            </div>
          ) : null}
          {reward.walletAmount > 0 && typeof reward.walletBalanceAfter === "number" ? (
            <div className="challenge-receipt-row">
              <span>{t("challenges.receipt.walletBalanceAfter")}</span>
              <strong>{formatTodayMoney(reward.walletBalanceAfter, locale)}</strong>
            </div>
          ) : null}
        </div>
        <div className="quest-rate">
          {ratingSent ? <p>{t("quests.rate.thanks")}</p> : (
            <>
              <p>{t("quests.rate.question")}</p>
              <div className="quest-rate-faces" role="group" aria-label={t("quests.rate.question")}>
                {QUEST_RATING_FACES.map((face, index) => (
                  <button aria-pressed={rating === index + 1} className={rating === index + 1 ? "selected" : undefined} key={face} type="button" onClick={() => rate(index + 1)}>{face}</button>
                ))}
              </div>
              {rating !== null && rating <= 3 ? (
                <>
                  <div className="quest-tabs">
                    {QUEST_RATING_REASONS.map((reason) => (
                      <button aria-pressed={reasons.includes(reason)} className={reasons.includes(reason) ? "quest-tab selected" : "quest-tab"} key={reason} type="button" onClick={() => setReasons((current) => (current.includes(reason) ? current.filter((item) => item !== reason) : [...current, reason]))}>
                        {t(`quests.rate.reason.${reason}` as MessageKey)}
                      </button>
                    ))}
                  </div>
                  <button className="text-button" type="button" onClick={() => sendRating(rating, reasons)}>{t("quests.rate.send")}</button>
                </>
              ) : null}
            </>
          )}
        </div>
        <div className="challenge-complete-actions">
          <button className="challenge-primary-action" type="button" onClick={onClose}>{t("quests.rate.next")}</button>
          <button className="challenge-secondary-action" type="button" onClick={() => { onClose(); onOpenFeedDrafts(); }}>
            <Send size={16} />
            {t("social.feed.openDrafts")}
          </button>
          {reward.coreAmount > 0 ? <button className="text-button" type="button" onClick={() => { onClose(); onOpenCore(); }}>{t("journey.viewGrowth")}</button> : null}
        </div>
    </Sheet>
  );
}

const TASK_CHEERS = ["celebrate.nova.1", "celebrate.nova.2", "celebrate.nova.3", "celebrate.nova.4", "celebrate.nova.5"] as const;
const QUEST_RATING_FACES = ["😕", "🙁", "😐", "🙂", "🤩"] as const;
/** Reasons offered after a rating of 3 or less; they go to the daily analytics (section "Path"). */
const QUEST_RATING_REASONS = ["unclear", "boring", "too_long", "dont_believe", "want_other"] as const;

/** Counts a number up from `from` to `to` in about a second (at once when motion is reduced). */
function useCountUp(from: number | null, to: number | null): number | null {
  const [value, setValue] = useState(from);
  useEffect(() => {
    if (from === null || to === null) {
      setValue(to);
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || from === to) {
      setValue(to);
      return;
    }
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 1100);
      setValue(from + (to - from) * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return value;
}

function ChallengeState({ title, description }: { title: string; description: string }) {
  return (
    <div className="challenge-state">
      <Trophy size={34} />
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

function text(value: LocaleText, fallback: string, locale: AppLocale): string {
  return value?.[locale] ?? value?.en ?? fallback;
}

function displayText(value: LocaleText, fallback: string, locale: AppLocale): string {
  return replaceUsdAmounts(text(value, fallback, locale), locale);
}

function replaceUsdAmounts(value: string, locale: AppLocale): string {
  const prefixConverted = value.replace(/\$(\d[\d\s,]*(?:\.\d+)?)/g, (_match, raw: string) => formatRoundedMoney(parseUsdTextAmount(raw), locale));
  return prefixConverted.replace(/(\d[\d\s,]*(?:\.\d+)?)\s*\$/g, (_match, raw: string) => formatRoundedMoney(parseUsdTextAmount(raw), locale));
}

function parseUsdTextAmount(value: string): number {
  const compact = value.replace(/\s/g, "");
  const commaCount = (compact.match(/,/g) ?? []).length;
  const normalized = commaCount > 1 || /,\d{3}$/.test(compact)
    ? compact.replace(/,/g, "")
    : compact.replace(",", ".");
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : 0;
}

function projectRewardText(value: RewardLabel, locale: AppLocale): string {
  const amount = parseChallengeRewardAmount(value, locale);
  return amount === null ? "" : formatTodayMoney(amount, locale);
}

function challengeRewardText(challenge: Pick<Challenge, "core_reward_amount" | "wallet_reward_amount" | "verification_logic">, locale: AppLocale): string {
  // The top-up quest pays a share of the top-up, not a fixed amount (lib/stayStreak.ts).
  if (challenge.verification_logic === TOPUP_BONUS_LOGIC) return `${locale === "ru" ? "Ядро" : "Core"} +${formatTodayMoney(challenge.core_reward_amount, locale)} +${TOPUP_BONUS_PERCENT}% (≤ ${formatTodayMoney(TOPUP_BONUS_MAX_USD, locale)})`;
  return formatRewardAmounts(challenge.core_reward_amount, challenge.wallet_reward_amount, locale);
}

function formatRewardAmounts(coreAmount: number, walletAmount: number, locale: AppLocale): string {
  const core = Number.isFinite(Number(coreAmount)) ? Number(coreAmount) : 0;
  const wallet = Number.isFinite(Number(walletAmount)) ? Number(walletAmount) : 0;
  const rewards: string[] = [];
  if (core > 0) rewards.push(`${locale === "ru" ? "Ядро" : "Core"} +${formatTodayMoney(core, locale)}`);
  if (wallet > 0) rewards.push(`${locale === "ru" ? "Кошелёк" : "Wallet"} +${formatTodayMoney(wallet, locale)}`);
  return rewards.length > 0 ? rewards.join(" · ") : `${locale === "ru" ? "Ядро" : "Core"} +${formatTodayMoney(0, locale)}`;
}

function formatTodayMoney(value: number, locale: AppLocale): string {
  return formatRoundedMoney(value, locale);
}

function getVerificationLabel(type: Challenge["verification_type"], t: TFunction): string {
  if (type === "auto") return t("challenges.verification.auto");
  if (type === "community") return t("challenges.verification.community");
  return t("challenges.verification.manual");
}

function getChallengeRowState(challenge: Challenge, userLevel: number, t: TFunction): string {
  if (challenge.user_challenge_status === "completed") return t("challenges.completed");
  if (challenge.user_challenge_status === "accepted") return t("challenges.inProgress");
  if (challenge.user_challenge_status === "failed") return t("challenges.failed");
  if (challenge.user_challenge_status === "declined") return t("challenges.declined");
  const accessReasons = challenge.access_reasons ?? getChallengeAccessReasons(challenge, userLevel);
  if (accessReasons.includes("first_result")) return t("challenges.firstResultRequired");
  if (accessReasons.includes("prerequisite")) return t("challenges.prerequisiteRequired");
  if (accessReasons.includes("humanity")) return t("challenges.humanityRequired");
  if (accessReasons.includes("core_level")) return t("challenges.availableFrom", { level: challenge.difficulty_level });
  return "";
}

function getChallengeIcon(challenge: Challenge): LucideIcon {
  if (challenge.verification_logic?.startsWith("acquisition_metric_") || challenge.verification_logic === "acquisition_publications_milestone") return Megaphone;
  switch (challenge.verification_logic) {
    case "signup":
      return UserRoundCheck;
    case "has_wish":
    case "wish_steps_created":
      return Target;
    case "profile_strengths_filled":
      return Compass;
    case "skill_profile_completed":
      return KeyRound;
    case "attention_value_audit":
      return Hourglass;
    case "core_law_understood":
      return BookOpen;
    case "today_completion_streak_7":
    case "today_completion_total_30":
    case "daily_goal_half_streak_3":
    case "daily_goal_half_streak_7":
    case "daily_goal_full_total_7":
    case "three_day_focus":
    case "day_2_return":
      return CalendarDays;
    case "calculate_time_to_goal":
    case "reinvest_enabled":
    case "today_core_target_reached":
    case "wallet_first_deposit":
    case "wallet_deposit_or_withdrawal":
    case "wallet_first_withdrawal":
    case "wallet_withdraw_then_topup":
    case "wallet_net_deposit_20":
    case "stay_streak_7":
    case "stay_streak_15":
    case "stay_streak_30":
    case "stay_streak_60":
    case "first_wallet_to_core":
    case "first_wallet_transfer":
      return WalletCards;
    case "first_growth_post_published":
    case "app_testing_review":
    case "app_testing_feedback":
      return PenLine;
    case "ai_message_sent":
      return Bot;
    case "niche_task_chosen":
    case "values_goals_defined":
      return Compass;
    case "humanity_confirmed":
      return ShieldCheck;
    case "referral_program":
      return Users;
    case "first_marketplace_listing":
      return Store;
    case "install_ping_answered":
    case "code_push":
      return Smartphone;
    case "code_telegram":
      return Send;
    case "code_nova":
      return Bot;
    case "has_referral":
    case DUO_LOGIC:
    case "team_contact_active":
      return Users;
    case "trust_event_confirmed:help_given":
    case "trust_event_confirmed:proof_added":
      return HandHeart;
    default:
      if (challenge.category === "marketplace") return Store;
      if (challenge.category === "skills") return BadgeCheck;
      if (challenge.category === "core_education") return BookOpen;
      if (challenge.category === "social") return Users;
      if (challenge.category === "trust") return HandHeart;
      if (challenge.category === "focus") return CalendarDays;
      return Trophy;
  }
}

function getChallengeTone(challenge: Challenge): "blue" | "green" | "gold" | "violet" | "rose" {
  if (challenge.category === "finance" || challenge.category === "core_education" || challenge.category === "marketplace") return "green";
  if (challenge.category === "social" || challenge.category === "trust" || challenge.category === "acquisition") return "violet";
  if (challenge.category === "self_discovery" || challenge.category === "skills") return "blue";
  if (challenge.category === "quality_assurance") return "rose";
  return "gold";
}

function getProjectStatusLabel(status: ProjectApplicationStatus, t: TFunction): string {
  if (status === "approved") return t("projects.approved");
  if (status === "rejected") return t("projects.rejected");
  if (status === "withdrawn") return t("projects.withdrawn");
  return t("projects.pending");
}

// Categories are free text from the catalog (snake_case), so show them as a plain phrase.
function formatProjectCategory(category: string): string {
  const words = category.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

function participantsText(project: Project): string {
  if (project.max_participants <= 0) return String(project.current_participants);
  return `${project.current_participants}/${project.max_participants}`;
}

function formatDate(value: string, locale: AppLocale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "en-US", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function isActiveChallenge(challenge: Challenge): boolean {
  return challenge.user_challenge_status === "accepted" || challenge.user_challenge_status === "failed";
}

function isCompletedChallenge(challenge: Challenge): boolean {
  return challenge.user_challenge_status === "completed";
}

function sortChallenges(challenges: Challenge[]): Challenge[] {
  return [...challenges].sort((left, right) => {
    const sortOrder = left.sort_order - right.sort_order;
    if (sortOrder !== 0) return sortOrder;
    return left.difficulty_level - right.difficulty_level;
  });
}

function compareRecommendedChallenges(left: Challenge, right: Challenge): number {
  const sortOrder = left.sort_order - right.sort_order;
  if (sortOrder !== 0) return sortOrder;
  return left.difficulty_level - right.difficulty_level;
}

/** The path as the person sees it: what is behind them and two or three steps ahead, not the whole length. */
function visiblePath<T extends { state: string }>(items: T[]): T[] {
  const started = items.filter((item) => item.state !== "open" && item.state !== "locked");
  const ahead = items.filter((item) => item.state === "open" || item.state === "locked").slice(0, started.some((item) => item.state === "active") ? 2 : 3);
  return items.filter((item) => started.includes(item) || ahead.includes(item));
}

const QUEST_STILL_MS = 24 * 60 * 60 * 1000;

/** The active quest has not moved for a day: Nova offers a five-minute first step instead of the usual line. */
function questStandsStill(challenge: Challenge): boolean {
  if (challenge.user_challenge_status !== "accepted" || !challenge.user_challenge_updated_at) return false;
  return Date.now() - Date.parse(challenge.user_challenge_updated_at) > QUEST_STILL_MS;
}
