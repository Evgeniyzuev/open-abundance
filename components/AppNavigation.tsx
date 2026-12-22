"use client";

import PathHomeSky from "@/components/PathHomeSky";
import CreateHub from "@/components/CreateHub";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import HumanityCard from "@/components/HumanityCard";
import PayRequestEntry from "@/components/PayRequestEntry";
import ArtifactWatcher from "@/components/ArtifactWatcher";
import ReferralRewardNotice from "@/components/ReferralRewardNotice";
import { Backpack, BookOpen, CheckSquare, CircleUserRound, Compass, FileText, Hammer, Flame, Heart, HelpCircle, House, Map, MoreHorizontal, MessageCircle, Newspaper, Rocket, Route, ShoppingBag, Sparkles, Trophy, TrendingUp, UserRound, Users, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ChallengeTab as ChallengeListTab } from "@/components/ChallengesApp";

type ChallengeTab = ChallengeListTab | "calls";
import CoreJourneyCard from "@/components/CoreJourneyCard";
import type { AppTestingNavigationTarget } from "@/components/AppTestingSurvey";
import InstallPingAck from "@/components/InstallPingAck";
import NicknameNotice from "@/components/NicknameNotice";
import NovaDailyCard from "@/components/NovaDailyCard";
import LeadMeetingCard from "@/components/LeadMeetingCard";
import SelfServeCheckIn from "@/components/SelfServeCheckIn";
import { StoryFollowups } from "./StoryStep";
import WishOutcomeCheck from "@/components/WishOutcomeCheck";
import WeeklyWishesCard from "@/components/WeeklyWishesCard";
import NovaRequestsCard from "@/components/NovaRequestsCard";
import HomeFold from "@/components/HomeFold";
import { mentorGroup } from "@/lib/novaPath";
import { pathHomeEnabled, pathUi } from "@/lib/pathTrail";
import { PENDING_CALL_KEY } from "@/lib/wordCalls";
import HomeTodayApp, { type HomePlanDraft } from "@/components/HomeTodayApp";
import KeepAliveView from "@/components/KeepAliveView";
import Skeleton from "@/components/ui/Skeleton";
import TasksApp from "@/components/TasksApp";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { OPEN_CORE_CALCULATOR_EVENT } from "@/lib/corePowerQuest";
import NotesApp from "@/components/NotesApp";
import { useUserContext } from "@/components/UserProvider";
import CoreSeedIcon from "@/components/icons/CoreSeedIcon";
import { captureShareTargetDraftFromLocation, readShareTargetDraft, saveShareTargetDraft, selectShareTargetDraft, SHARE_TARGET_DRAFT_STORAGE_KEY, type ShareTargetDraft } from "@/components/ShareTargetBootstrap";
import { markChallengesViewed, markTodayViewed, readDailyUnreadState } from "@/lib/dailyUnread";
import type { MessageKey } from "@/lib/i18n";
import type { WalletCalculatorRequest } from "@/components/WalletApp";
import { readPrimaryWish } from "@/lib/wishJourney";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

// Heavy tabs load on first visit; KeepAliveView keeps them mounted afterwards.
function TabLoading() {
  return <div className="tab-loading" aria-busy="true"><Skeleton className="tab-loading-block" /></div>;
}
const AiChatApp = dynamic(() => import("@/components/AiChatApp"), { ssr: false, loading: TabLoading });
const LifeChoicesOverlay = dynamic(() => import("@/components/LifeChoices").then((module) => module.LifeChoicesOverlay), { ssr: false });
const PathHome = dynamic(() => import("@/components/PathHome"), { ssr: false, loading: PathHomeSky });
const WordCallsApp = dynamic(() => import("@/components/WordCallsApp"), { ssr: false });
const NoticedCard = dynamic(() => import("@/components/NoticedCard").then((module) => module.NoticedCard), { ssr: false });
const ChallengesApp = dynamic(() => import("@/components/ChallengesApp"), { ssr: false, loading: TabLoading });
const GrowthMapApp = dynamic(() => import("@/components/GrowthMapApp"), { ssr: false, loading: TabLoading });
const ResultsApp = dynamic(() => import("@/components/ResultsApp"), { ssr: false, loading: TabLoading });
const SocialApp = dynamic(() => import("@/components/SocialApp"), { ssr: false, loading: TabLoading });
const WalletApp = dynamic(() => import("@/components/WalletApp"), { ssr: false, loading: TabLoading });
const WishesApp = dynamic(() => import("@/components/WishesApp"), { ssr: false, loading: TabLoading });

type MainTabId = "home" | "goals" | "challenges" | "wallet" | "people";
type HomeTabId = "home" | "ideas";
type GoalTabId = "desires" | "notes" | "checks" | "map" | "results" | "backpack";
type WalletTabId = "wallet" | "core" | "market" | "p2p";
type SocialTabId = "feed" | "people" | "blog" | "teams" | "profile" | "create";
type TFunction = (key: MessageKey, values?: Record<string, string | number>) => string;

type MainTab = {
  id: MainTabId;
  titleKey: MessageKey;
  icon: LucideIcon;
};

type GoalTab = {
  id: GoalTabId;
  titleKey: MessageKey;
  icon: LucideIcon;
};

type TopTab = {
  id: string;
  titleKey: MessageKey;
  icon: LucideIcon;
};

type NavigationState = {
  mainTab: MainTabId;
  homeTab: HomeTabId;
  goalTab: GoalTabId;
  walletTab: WalletTabId;
  socialTab: SocialTabId;
  challengeTab: ChallengeTab;
};

const mainTabs: MainTab[] = [
  { id: "home", titleKey: "journey.today", icon: House },
  { id: "people", titleKey: "social.feed.title", icon: Newspaper },
  { id: "goals", titleKey: "app.nav.desires", icon: Heart },
  { id: "challenges", titleKey: "app.nav.challenges", icon: Trophy },
  { id: "wallet", titleKey: "journey.growth", icon: TrendingUp }
];

const homeTabs: TopTab[] = [
  { id: "home", titleKey: "app.nav.home", icon: House },
  { id: "ideas", titleKey: "app.nav.spark", icon: Sparkles }
];

const goalTabs: GoalTab[] = [
  { id: "desires", titleKey: "app.nav.desires", icon: Heart },
  { id: "notes", titleKey: "app.nav.notes", icon: FileText },
  { id: "checks", titleKey: "app.nav.checks", icon: CheckSquare },
  { id: "map", titleKey: "app.nav.map", icon: Map },
  { id: "backpack", titleKey: "app.nav.backpack", icon: Backpack },
  { id: "results", titleKey: "app.nav.results", icon: TrendingUp }
];

const walletTabs: TopTab[] = [
  { id: "wallet", titleKey: "app.nav.wallet", icon: Wallet },
  { id: "core", titleKey: "wallet.core", icon: CoreSeedIcon },
  { id: "market", titleKey: "app.nav.market", icon: ShoppingBag }
];

const challengeTabs: TopTab[] = [
  { id: "challenges", titleKey: "challenges.tabs.challenges", icon: Trophy },
  { id: "projects", titleKey: "challenges.tabs.projects", icon: Rocket },
  { id: "calls", titleKey: "challenges.tabs.calls", icon: Flame }
];

const socialTabs: TopTab[] = [
  { id: "feed", titleKey: "social.feed.title", icon: Newspaper },
  { id: "people", titleKey: "social.people.title", icon: UserRound },
  { id: "blog", titleKey: "social.blog.title", icon: BookOpen },
  { id: "teams", titleKey: "social.teams.title", icon: Users },
  { id: "profile", titleKey: "profile.title", icon: UserRound }
];

// «Один путь» (founder 2026-11-27, docs/PATH_EXPERIENCE.md): five places. Each top tab still opens
// an existing screen ("main.sub"), so ?view= links and every screen stay as they were; /?path=0 brings the old tabs back.
type PlaceId = "path" | "trails" | "nova" | "stock" | "community";
type PlaceTab = { id: string; titleKey: MessageKey; icon: LucideIcon };
const places: Array<{ id: PlaceId; titleKey: MessageKey; icon: LucideIcon; tabs: PlaceTab[] }> = [
  { id: "path", titleKey: "app.nav.path", icon: Route, tabs: [
    { id: "home.home", titleKey: "app.nav.path", icon: Route },
    { id: "goals.desires", titleKey: "app.nav.desires", icon: Heart },
    { id: "challenges.challenges", titleKey: "challenges.tabs.challenges", icon: Trophy },
    { id: "challenges.calls", titleKey: "challenges.tabs.calls", icon: Flame }
  ] },
  { id: "trails", titleKey: "app.nav.trails", icon: Compass, tabs: [
    { id: "people.feed", titleKey: "social.feed.title", icon: Newspaper },
    { id: "people.create", titleKey: "app.nav.create", icon: Hammer },
    { id: "people.blog", titleKey: "social.blog.title", icon: BookOpen },
    { id: "challenges.projects", titleKey: "challenges.tabs.projects", icon: Rocket },
  ] },
  { id: "nova", titleKey: "app.nav.nova", icon: Sparkles, tabs: [
    { id: "home.ideas", titleKey: "app.nav.novaChat", icon: MessageCircle },
    { id: "goals.checks", titleKey: "app.nav.checks", icon: CheckSquare },
    { id: "goals.notes", titleKey: "app.nav.notes", icon: FileText },
    { id: "goals.results", titleKey: "app.nav.results", icon: TrendingUp }
  ] },
  { id: "stock", titleKey: "app.nav.stock", icon: Backpack, tabs: [
    { id: "wallet.core", titleKey: "wallet.core", icon: CoreSeedIcon },
    { id: "goals.backpack", titleKey: "app.nav.backpack", icon: Backpack },
    { id: "wallet.wallet", titleKey: "app.nav.wallet", icon: Wallet },
    { id: "wallet.market", titleKey: "app.nav.market", icon: ShoppingBag }
  ] },
  { id: "community", titleKey: "social.people.title", icon: Users, tabs: [
    { id: "people.people", titleKey: "social.people.section.contacts", icon: UserRound },
    { id: "people.teams", titleKey: "social.teams.title", icon: Users },
    { id: "people.profile", titleKey: "profile.title", icon: CircleUserRound }
  ] }
];

function placeOf(screen: string): PlaceId {
  return places.find((place) => place.tabs.some((tab) => tab.id === screen))?.id ?? "path";
}

const PULL_THRESHOLD_PX = 72;
const NAV_HIDE_DELTA_PX = 8;
const VIEW_QUERY_PARAM = "view";
const DEFAULT_NAVIGATION_STATE: NavigationState = {
  mainTab: "goals",
  homeTab: "home",
  goalTab: "notes",
  walletTab: "wallet",
  socialTab: "feed",
  challengeTab: "challenges"
};

export default function AppNavigation() {
  const { authResolved, locale, refreshUserData, t, user } = useUserContext();
  const [activeMainTab, setActiveMainTab] = useState<MainTabId>(DEFAULT_NAVIGATION_STATE.mainTab);
  const [activeHomeTab, setActiveHomeTab] = useState<HomeTabId>(DEFAULT_NAVIGATION_STATE.homeTab);
  const [activeGoalTab, setActiveGoalTab] = useState<GoalTabId>(DEFAULT_NAVIGATION_STATE.goalTab);
  const [activeWalletTab, setActiveWalletTab] = useState<WalletTabId>(DEFAULT_NAVIGATION_STATE.walletTab);
  const [activeSocialTab, setActiveSocialTab] = useState<SocialTabId>(DEFAULT_NAVIGATION_STATE.socialTab);
  const [activeChallengeTab, setActiveChallengeTab] = useState<ChallengeTab>("challenges");
  const [navHidden, setNavHidden] = useState(false);
  const [topNavExpanded, setTopNavExpanded] = useState(true);
  const [bottomNavExpanded, setBottomNavExpanded] = useState(true);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [challengeFocusNonce, setChallengeFocusNonce] = useState(0);
  const [challengeFocusId, setChallengeFocusId] = useState<string | null>(null);
  const [walletCalculatorRequest, setWalletCalculatorRequest] = useState<WalletCalculatorRequest | null>(null);
  const [taskOpenRequest, setTaskOpenRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [feedDraftFocusNonce, setFeedDraftFocusNonce] = useState(0);
  const [shareTargetDraft, setShareTargetDraft] = useState<ShareTargetDraft | null>(null);
  const [shareTargetToDispatch, setShareTargetToDispatch] = useState<ShareTargetDraft | null>(null);
  const [aiContentPostId, setAiContentPostId] = useState<string | null>(null);
  const [aiContentNonce, setAiContentNonce] = useState(0);
  const [aiPrompt, setAiPrompt] = useState<{ text: string; nonce: number } | null>(null);
  const [wishFocusRequest, setWishFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  const [, setDailyUnreadVersion] = useState(0);
  const [visitedServerViews, setVisitedServerViews] = useState({
    wishes: false,
    map: false,
    challenges: false,
    wallet: false,
    people: false
  });
  const [visitedHomeViews, setVisitedHomeViews] = useState({ ideas: false });

  // Warm up the feed tab while the app is idle: mounting it (hidden) loads its code and first page, so opening it is instant.
  useEffect(() => {
    if (!authResolved || !user || visitedServerViews.people) return;
    let idleId: number | null = null;
    const timer = window.setTimeout(() => {
      const warm = () => setVisitedServerViews((current) => (current.people ? current : { ...current, people: true }));
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(warm, { timeout: 6000 });
      else warm();
    }, 2500);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null) window.cancelIdleCallback(idleId);
    };
  }, [authResolved, user, visitedServerViews.people]);
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const refreshQueueResolversRef = useRef<Array<() => void>>([]);
  const pullDistanceRef = useRef(0);
  const touchStartYRef = useRef(0);
  const lastGestureTouchYRef = useRef(0);
  const navigationHydratedRef = useRef(false);
  const journeyEntryUserRef = useRef<string | null>(null);
  const suppressHistoryPushRef = useRef(false);
  const navigationStateRef = useRef<NavigationState>(DEFAULT_NAVIGATION_STATE);
  const openedShareTargetRef = useRef<string | null>(null);

  useEffect(() => {
    const captured = captureShareTargetDraftFromLocation();
    setShareTargetDraft(captured ?? readShareTargetDraft());
  }, []);

  useEffect(() => {
    if (!authResolved || !user || !shareTargetDraft?.url || openedShareTargetRef.current === shareTargetDraft.receivedAt) return;
    openedShareTargetRef.current = shareTargetDraft.receivedAt;
    setShareTargetToDispatch(shareTargetDraft);
    setFeedDraftFocusNonce((value) => value + 1);
    setActiveSocialTab("blog");
    setActiveMainTab("people");
    setVisitedServerViews((current) => ({ ...current, people: true }));
  }, [authResolved, shareTargetDraft, user]);

  useEffect(() => {
    if (!authResolved || !user || !shareTargetToDispatch || !visitedServerViews.people || activeMainTab !== "people" || activeSocialTab !== "blog") return;
    window.dispatchEvent(new CustomEvent("oa:share-target-draft", { detail: shareTargetToDispatch }));
    setShareTargetToDispatch(null);
  }, [activeMainTab, activeSocialTab, authResolved, shareTargetToDispatch, user, visitedServerViews.people]);

  useEffect(() => {
    const openSavedLinkEditor = (event: Event) => {
      const detail = (event as CustomEvent<{ url?: unknown; title?: unknown; text?: unknown }>).detail;
      if (typeof detail?.url !== "string" || !detail.url.trim()) return;
      const draft: ShareTargetDraft = {
        url: detail.url.trim(),
        title: typeof detail.title === "string" ? detail.title.slice(0, 120) : "",
        text: typeof detail.text === "string" ? detail.text.slice(0, 4000) : "",
        candidates: [detail.url.trim()],
        receivedAt: new Date().toISOString()
      };
      setShareTargetToDispatch(draft);
      setFeedDraftFocusNonce((value) => value + 1);
      setActiveSocialTab("blog");
      setActiveMainTab("people");
      setVisitedServerViews((current) => ({ ...current, people: true }));
    };
    window.addEventListener("oa:open-saved-link-editor", openSavedLinkEditor);
    return () => window.removeEventListener("oa:open-saved-link-editor", openSavedLinkEditor);
  }, []);

  useEffect(() => {
    const onAiContent = (event: Event) => {
      const contentPostId = (event as CustomEvent<{ contentPostId?: unknown }>).detail?.contentPostId;
      if (typeof contentPostId !== "string") return;
      setAiContentPostId(contentPostId);
      setAiContentNonce((value) => value + 1);
      setVisitedHomeViews((current) => ({ ...current, ideas: true }));
      setActiveHomeTab("ideas");
      setActiveMainTab("home");
    };
    window.addEventListener("oa:open-ai-content", onAiContent);
    return () => window.removeEventListener("oa:open-ai-content", onAiContent);
  }, []);

  useEffect(() => {
    // A note's "support" or "discuss" opens the Nova chat with the message ready; the person still presses Send.
    const onAiPrompt = (event: Event) => {
      const text = (event as CustomEvent<{ text?: unknown }>).detail?.text;
      if (typeof text !== "string" || !text.trim()) return;
      setAiPrompt((current) => ({ text, nonce: (current?.nonce ?? 0) + 1 }));
      setVisitedHomeViews((current) => ({ ...current, ideas: true }));
      setActiveHomeTab("ideas");
      setActiveMainTab("home");
    };
    window.addEventListener(OPEN_AI_PROMPT_EVENT, onAiPrompt);
    return () => window.removeEventListener(OPEN_AI_PROMPT_EVENT, onAiPrompt);
  }, []);

  useEffect(() => {
    // Pages outside the app (e.g. «Сделает ИИ» /made) link to /?ask=<text>: Nova opens with the text ready, nothing is sent.
    if (!user || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const ask = url.searchParams.get("ask")?.trim().slice(0, 500);
    if (!ask) return;
    url.searchParams.delete("ask");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text: ask } })), 300);
  }, [user]);

  const dailyUnread = user
    ? readDailyUnreadState(user.id)
    : { dateKey: "guest", challengesViewed: true, todayViewed: true };
  const challengesUnread = Boolean(user) && !dailyUnread.challengesViewed;
  const novaUnread = useNovaInboxUnread(user?.id ?? null, activeMainTab === "home" && activeHomeTab === "ideas");
  const todayUnread = Boolean(user) && (!dailyUnread.todayViewed || novaUnread);

  const markChallengesSeen = useCallback(() => {
    if (!user) return;
    markChallengesViewed(user.id);
    setDailyUnreadVersion((value) => value + 1);
  }, [user]);

  const markTodaySeen = useCallback(() => {
    if (!user) return;
    markTodayViewed(user.id);
    setDailyUnreadVersion((value) => value + 1);
  }, [user]);

  const navigationState = {
    mainTab: activeMainTab,
    homeTab: activeHomeTab,
    goalTab: activeGoalTab,
    walletTab: activeWalletTab,
    socialTab: activeSocialTab,
    challengeTab: activeChallengeTab
  };
  navigationStateRef.current = navigationState;

  const applyNavigationState = useCallback((nextState: NavigationState) => {
    const currentState = navigationStateRef.current;
    if (isSameNavigationState(currentState, nextState)) return false;

    navigationStateRef.current = nextState;
    setActiveMainTab(nextState.mainTab);
    setActiveHomeTab(nextState.homeTab);
    setActiveGoalTab(nextState.goalTab);
    setActiveWalletTab(nextState.walletTab);
    setActiveSocialTab(nextState.socialTab);
    setActiveChallengeTab(nextState.challengeTab);
    return true;
  }, []);

  // «Вызовы»: a friend's challenge link (?call=<key>) is kept on the device until the person takes or dismisses it;
  // a notification link (?view=challenges&tab=calls) opens the tab.
  const [pendingCall, setPendingCall] = useState(false);
  // «Путь» instead of Home, behind /?path=1 for now (docs/PATH_EXPERIENCE.md).
  const [pathHome, setPathHome] = useState(false);
  useEffect(() => {
    try {
      setPathHome(pathHomeEnabled(window.location.search, (key) => window.localStorage.getItem(key), (key, value) => window.localStorage.setItem(key, value)));
    } catch { /* without storage the old Home stays */ }
  }, []);
  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const call = params.get("call");
    try {
      if (call && /^[a-z0-9_]{3,40}$/.test(call)) window.localStorage.setItem(PENDING_CALL_KEY, call);
      setPendingCall(Boolean(window.localStorage.getItem(PENDING_CALL_KEY)));
    } catch { /* without storage the challenge is just not remembered */ }
    if (params.get("tab") === "calls") { setActiveChallengeTab("calls"); setActiveMainTab("challenges"); }
    const cleared = () => setPendingCall(false);
    window.addEventListener("oa:pending-call-cleared", cleared);
    return () => window.removeEventListener("oa:pending-call-cleared", cleared);
  }, [user]);

  // The "Artifact opened" window (and other places) ask to open a screen by name.
  useEffect(() => {
    const openTab = (event: Event) => {
      const detail = (event as CustomEvent<{ main?: string; sub?: string; challengeId?: string }>).detail;
      const main = detail?.main;
      if (main !== "home" && main !== "goals" && main !== "challenges" && main !== "wallet" && main !== "people") return;
      const sub = detail?.sub;
      const current = navigationStateRef.current;
      applyNavigationState({
        mainTab: main,
        homeTab: current.homeTab,
        goalTab: main === "goals" && sub ? (sub as GoalTabId) : current.goalTab,
        walletTab: main === "wallet" && sub ? (sub as WalletTabId) : current.walletTab,
        socialTab: main === "people" && sub ? (sub as SocialTabId) : current.socialTab,
        challengeTab: main === "challenges" ? (sub === "calls" && !detail?.challengeId ? "calls" : sub === "projects" ? "projects" : "challenges") : current.challengeTab
      });
      if (main === "challenges") setActiveChallengeTab(sub === "calls" && !detail?.challengeId ? "calls" : "challenges");
      // The feed opens a quest from a story or the quest of the day.
      if (main === "challenges" && detail?.challengeId) {
        setChallengeFocusId(detail.challengeId);
        setChallengeFocusNonce((value) => value + 1);
      }
    };
    window.addEventListener("oa:open-tab", openTab);
    return () => window.removeEventListener("oa:open-tab", openTab);
  }, [applyNavigationState]);

  const updateNavFromScrollIntent = useCallback((delta: number) => {
    if (window.scrollY <= 0) {
      setNavHidden(false);
      setTopNavExpanded(true);
      setBottomNavExpanded(true);
      return;
    }
    if (Math.abs(delta) <= NAV_HIDE_DELTA_PX) return;
    if (delta < 0) {
      setNavHidden(false);
      setTopNavExpanded(true);
      setBottomNavExpanded(true);
      return;
    }

    setNavHidden(true);
    setTopNavExpanded(false);
    setBottomNavExpanded(false);
  }, []);

  const navigateFromAppTesting = useCallback((target: AppTestingNavigationTarget) => {
    applyNavigationState(parseNavigationView(target));
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }, [applyNavigationState]);

  const requestServerRefresh = useCallback(async (reason: string) => {
    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return new Promise<void>((resolve) => {
        refreshQueueResolversRef.current.push(resolve);
      });
    }

    refreshInFlightRef.current = true;

    try {
      do {
        refreshQueuedRef.current = false;
        await refreshUserData();
        setRefreshNonce((value) => value + 1);
      } while (refreshQueuedRef.current);
    } catch (refreshError) {
      console.warn(`Server refresh failed after ${reason}`, refreshError);
    } finally {
      refreshInFlightRef.current = false;
      const resolvers = refreshQueueResolversRef.current;
      refreshQueueResolversRef.current = [];
      resolvers.forEach((resolve) => resolve());
    }
  }, [refreshUserData]);

  useEffect(() => {
    suppressHistoryPushRef.current = true;
    const initialState = readNavigationStateFromLocation();
    applyNavigationState(initialState);
    navigationHydratedRef.current = true;

    const handlePopState = () => {
      suppressHistoryPushRef.current = true;
      if (!applyNavigationState(readNavigationStateFromLocation())) {
        suppressHistoryPushRef.current = false;
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [applyNavigationState]);

  useEffect(() => {
    if (!authResolved || !user || journeyEntryUserRef.current === user.id || typeof window === "undefined") return;
    journeyEntryUserRef.current = user.id;
    if (new URLSearchParams(window.location.search).has(VIEW_QUERY_PARAM)) return;
    // With «Путь» the app always opens on the trail, wish or not (it offers to choose one).
    let trail = false;
    try { trail = pathHomeEnabled(window.location.search, (key) => window.localStorage.getItem(key), () => undefined); } catch { /* storage off */ }
    const nextState: NavigationState = trail || readPrimaryWish(user.id)
      ? { ...DEFAULT_NAVIGATION_STATE, mainTab: "home", homeTab: "home" }
      : { ...DEFAULT_NAVIGATION_STATE, mainTab: "people", socialTab: "feed" };
    suppressHistoryPushRef.current = true;
    applyNavigationState(nextState);
    // The entry the app opened on keeps this screen, so Back to it shows Home (or the feed), not Notes.
    writeNavigationStateToHistory(nextState, "replace");
    // Until "First step" is done the app opens on the quest log, where it is the active quest. Not cancelled when the
    // user object is replaced by a refresh (the ref above keeps this from running again); only a different account
    // drops the answer.
    const entryUserId = user.id;
    void fetchWithSupabaseAuth("/api/quests/active", { cache: "no-store" }, { authRequired: true })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { firstStepDone?: boolean } | null) => {
        if (journeyEntryUserRef.current !== entryUserId || !payload || payload.firstStepDone !== false) return;
        // The person already went somewhere else while this loaded: leave them there.
        if (navigationStateRef.current.mainTab !== nextState.mainTab) return;
        const questState: NavigationState = { ...DEFAULT_NAVIGATION_STATE, mainTab: "challenges" };
        suppressHistoryPushRef.current = true;
        applyNavigationState(questState);
        // Keep the address in step, so a reload or remount stays on the quest log instead of the old ?view.
        writeNavigationStateToHistory(questState, "replace");
      })
      .catch(() => undefined);
  }, [applyNavigationState, authResolved, user]);

  useEffect(() => {
    if (!navigationHydratedRef.current) return;
    if (suppressHistoryPushRef.current) {
      suppressHistoryPushRef.current = false;
      return;
    }

    writeNavigationStateToHistory(navigationStateRef.current, "push");
  }, [activeChallengeTab, activeGoalTab, activeHomeTab, activeMainTab, activeSocialTab, activeWalletTab]);

  // Sticky in-page bars (feed filters, wish tabs) hide completely while the top bar is folded (app/styles/screens.css).
  const topNavCollapsed = navHidden && !topNavExpanded;
  useEffect(() => {
    document.documentElement.classList.toggle("top-nav-collapsed", topNavCollapsed);
    return () => document.documentElement.classList.remove("top-nav-collapsed");
  }, [topNavCollapsed]);

  useEffect(() => {
    let lastScrollY = Math.max(0, window.scrollY);

    const handleScroll = () => {
      const currentScrollY = Math.max(0, window.scrollY);
      if (currentScrollY === 0) {
        setNavHidden(false);
        setTopNavExpanded(true);
        setBottomNavExpanded(true);
        lastScrollY = 0;
        return;
      }
      const delta = currentScrollY - lastScrollY;

      if (Math.abs(delta) > NAV_HIDE_DELTA_PX) {
        updateNavFromScrollIntent(delta);
        lastScrollY = currentScrollY;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [updateNavFromScrollIntent]);

  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      updateNavFromScrollIntent(event.deltaY);
    };

    window.addEventListener("wheel", handleWheel, { passive: true });
    return () => window.removeEventListener("wheel", handleWheel);
  }, [updateNavFromScrollIntent]);

  useEffect(() => {
    setNavHidden(false);
    setTopNavExpanded(true);
    setBottomNavExpanded(true);
  }, [activeMainTab, activeHomeTab, activeGoalTab, activeWalletTab, activeSocialTab]);

  useEffect(() => {
    if (!isServerBackedView(activeMainTab, activeHomeTab, activeGoalTab)) return;

    void requestServerRefresh("tab change");
  }, [activeGoalTab, activeHomeTab, activeMainTab, activeSocialTab, activeWalletTab, requestServerRefresh]);

  useEffect(() => {
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touchY = event.touches[0].clientY;
      lastGestureTouchYRef.current = touchY;
      if (window.scrollY > 0) return;
      touchStartYRef.current = touchY;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touchY = event.touches[0].clientY;
      if (lastGestureTouchYRef.current !== 0) {
        updateNavFromScrollIntent(lastGestureTouchYRef.current - touchY);
      }
      lastGestureTouchYRef.current = touchY;

      if (window.scrollY > 0 || touchStartYRef.current === 0) return;
      const distance = touchY - touchStartYRef.current;
      if (distance <= 0) return;
      const nextDistance = Math.min(distance, PULL_THRESHOLD_PX);
      pullDistanceRef.current = nextDistance;
      setIsPulling(true);
      setPullDistance(nextDistance);
    };

    const handleTouchEnd = () => {
      if (pullDistanceRef.current >= PULL_THRESHOLD_PX && isServerBackedView(activeMainTab, activeHomeTab, activeGoalTab)) {
        void requestServerRefresh("pull-to-refresh");
      }
      touchStartYRef.current = 0;
      lastGestureTouchYRef.current = 0;
      pullDistanceRef.current = 0;
      setIsPulling(false);
      setPullDistance(0);
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd);
    window.addEventListener("touchcancel", handleTouchEnd);

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [activeGoalTab, activeHomeTab, activeMainTab, requestServerRefresh, updateNavFromScrollIntent]);

  const currentTitle = getCurrentTitle(activeMainTab, activeHomeTab, activeGoalTab, t);
  const showHome = activeMainTab === "home" && activeHomeTab === "home";
  const showIdeas = activeMainTab === "home" && activeHomeTab === "ideas";
  const showNotes = activeMainTab === "goals" && activeGoalTab === "notes";
  const showWishes = activeMainTab === "goals" && activeGoalTab === "desires";
  const showChecks = activeMainTab === "goals" && activeGoalTab === "checks";
  const showMap = activeMainTab === "goals" && activeGoalTab === "map";
  const showResults = activeMainTab === "goals" && (activeGoalTab === "results" || activeGoalTab === "backpack");
  const showChallenges = activeMainTab === "challenges";
  const showWallet = activeMainTab === "wallet";
  const showPeople = activeMainTab === "people";
  const activeSubTab = getActiveTopTab(activeMainTab, activeHomeTab, activeGoalTab, activeChallengeTab, activeWalletTab, activeSocialTab);
  const activeScreen = `${activeMainTab}.${activeSubTab ?? ""}`;
  const activePlace = places.find((place) => place.id === placeOf(activeScreen)) ?? places[0];
  const topTabs = pathHome ? activePlace.tabs : getTopTabs(activeMainTab);
  const activeTopTab = pathHome ? activeScreen : activeSubTab;

  useEffect(() => {
    const intervalId = window.setInterval(() => setDailyUnreadVersion((value) => value + 1), 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (showHome && activeHomeTab === "home") markTodaySeen();
  }, [activeHomeTab, markTodaySeen, showHome]);

  useEffect(() => {
    if (!showWishes && !showMap && !showChallenges && !showWallet && !showPeople) return;

    setVisitedServerViews((current) => ({
      wishes: current.wishes || showWishes,
      map: current.map || showMap,
      challenges: current.challenges || showChallenges,
      wallet: current.wallet || showWallet,
      people: current.people || showPeople
    }));
  }, [showChallenges, showMap, showPeople, showWallet, showWishes]);

  useEffect(() => {
    if (!showIdeas) return;
    setVisitedHomeViews((current) => ({ ...current, ideas: true }));
  }, [showIdeas]);

  function screenUnread(screen: string): boolean {
    return (screen === "home.home" && todayUnread) || (screen === "challenges.challenges" && challengesUnread) || (screen === "home.ideas" && novaUnread);
  }

  function openScreen(screen: string) {
    const [main, sub] = screen.split(".");
    if (main === "home") setActiveHomeTab(sub as HomeTabId);
    if (main === "goals") setActiveGoalTab(sub as GoalTabId);
    if (main === "challenges") setActiveChallengeTab(sub as ChallengeTab);
    if (main === "wallet") setActiveWalletTab(sub as WalletTabId);
    if (main === "people") setActiveSocialTab(sub as SocialTabId);
    setActiveMainTab(main as MainTabId);
  }

  function handleTopTabChange(tab: string) {
    if (pathHome) return openScreen(tab);
    if (activeMainTab === "home") setActiveHomeTab(tab as HomeTabId);
    if (activeMainTab === "goals") setActiveGoalTab(tab as GoalTabId);
    if (activeMainTab === "challenges") setActiveChallengeTab(tab as ChallengeTab);
    if (activeMainTab === "wallet") setActiveWalletTab(tab as WalletTabId);
    if (activeMainTab === "people") setActiveSocialTab(tab as SocialTabId);
  }

  function openToday() {
    setActiveChallengeTab("challenges");
    setActiveMainTab("challenges");
  }

  function openNextChallenge() {
    setChallengeFocusId(null);
    setChallengeFocusNonce((value) => value + 1);
    setActiveChallengeTab("challenges");
    setActiveMainTab("challenges");
  }

  function openFeedDrafts() {
    setFeedDraftFocusNonce((value) => value + 1);
    setActiveSocialTab("blog");
    setActiveMainTab("people");
  }

  // "The power of Core" quest opens the calculator on its 30-year example (lib/corePowerQuest.ts).
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ dailyAdditions?: number; termYears?: number; reinvestPercent?: number; fromQuest?: boolean }>).detail ?? {};
      setWalletCalculatorRequest((current) => ({
        nonce: (current?.nonce ?? 0) + 1,
        mode: "future",
        dailyAdditions: detail.dailyAdditions,
        termYears: detail.termYears,
        reinvestPercent: detail.reinvestPercent,
        fromQuest: detail.fromQuest === true
      }));
      setActiveWalletTab("core");
      setActiveMainTab("wallet");
    };
    window.addEventListener(OPEN_CORE_CALCULATOR_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CORE_CALCULATOR_EVENT, onOpen);
  }, []);

  function openCalculator(draft: HomePlanDraft | null) {
    setWalletCalculatorRequest((current) => ({
      dailyAdditions: draft?.dailyCoreTarget,
      nonce: (current?.nonce ?? 0) + 1,
      targetCore: draft?.targetCore
    }));
    setActiveWalletTab("core");
    setActiveMainTab("wallet");
  }

  function openTaskFromHome(taskId: string) {
    setTaskOpenRequest((current) => ({ id: taskId, nonce: (current?.nonce ?? 0) + 1 }));
    setActiveGoalTab("checks");
    setActiveMainTab("goals");
  }

  // A quest opened from the trail: closing its card (cross or Back) returns to the trail in the same press.
  const questFromPathRef = useRef(false);
  function closeQuestFromPath() {
    if (!questFromPathRef.current) return;
    questFromPathRef.current = false;
    if (navigationStateRef.current.mainTab === "challenges") window.history.back();
  }

  function openJourneyChallenge(id: string) {
    setChallengeFocusId(id);
    setChallengeFocusNonce((value) => value + 1);
    setActiveChallengeTab("challenges");
    setActiveMainTab("challenges");
  }

  function openCore() {
    setActiveWalletTab("core");
    setActiveMainTab("wallet");
  }

  function openFeed() {
    setActiveSocialTab("feed");
    setActiveMainTab("people");
  }

  function openExpedition() {
    setActiveGoalTab("map");
    setActiveMainTab("goals");
  }

  function openMainDestination(tab: MainTabId) {
    if (tab === "home") setActiveHomeTab("home");
    if (tab === "people") setActiveSocialTab("feed");
    if (tab === "goals") setActiveGoalTab("desires");
    if (tab === "challenges") setActiveChallengeTab("challenges");
    if (tab === "wallet") setActiveWalletTab("core");
    setActiveMainTab(tab);
  }

  function openWishJourney(wishId: string) {
    setWishFocusRequest({ id: wishId, nonce: Date.now() });
    setActiveGoalTab("desires");
    setActiveMainTab("goals");
  }

  function chooseShareTargetUrl(url: string) {
    if (!shareTargetDraft) return;
    const selected = selectShareTargetDraft(shareTargetDraft, url);
    if (!selected) return;
    saveShareTargetDraft(selected);
    setShareTargetDraft(selected);
  }

  function dismissInvalidShareTarget() {
    try { window.localStorage.removeItem(SHARE_TARGET_DRAFT_STORAGE_KEY); } catch { /* Storage may be unavailable. */ }
    setShareTargetDraft(null);
  }

  const mentorWeek = pathHome && user && mentorGroup(user.id, user.created_at) && Date.now() - Date.parse(user.created_at) < 7 * 86400000;
  const homeNotices = (
    <>
      <InstallPingAck />
      <StoryFollowups active={showHome} />
      <NicknameNotice active={showHome} />
      {!mentorWeek && <SelfServeCheckIn active={showHome} />}
      <HumanityCard active={showHome} />
      {!mentorWeek && <HomeFold icon={<HelpCircle size={17} />} label={t("home.fold.outcome")} hint={t("home.fold.outcomeHint")}>
        <WishOutcomeCheck active={showHome} />
      </HomeFold>}
    </>
  );

  // Everything Home showed before «Путь»; with the trail on it lives under one fold, nothing removed.
  // Under the Path the folded cards ask the server for quests and more on their own; they wait a little so the map's
  // requests are not slowed by parallel copies (docs/PATH_EXPERIENCE.md, fast map loading).
  const [pathRestReady, setPathRestReady] = useState(false);
  useEffect(() => {
    if (!pathHome || !showHome || pathRestReady) return;
    const timer = window.setTimeout(() => setPathRestReady(true), 4000);
    return () => window.clearTimeout(timer);
  }, [pathHome, showHome, pathRestReady]);
  const homeRest = (
    <>
      {!mentorWeek && <NovaDailyCard
        active={showHome}
        onOpenChat={() => { setVisitedHomeViews((current) => ({ ...current, ideas: true })); setActiveHomeTab("ideas"); setActiveMainTab("home"); }}
        onOpenCore={openCore}
      />}
      <HomeFold icon={<Users size={17} />} label={t("leadMeeting.label")} hint={t("home.fold.leadHint")}>
        <LeadMeetingCard active={showHome} />
      </HomeFold>
      <HomeTodayApp
        active={showHome}
        onOpenCalculator={openCalculator}
        onOpenNextChallenge={openNextChallenge}
        onOpenChallenge={openJourneyChallenge}
        onOpenFeed={openFeed}
        onOpenToday={openToday}
        onOpenTeams={() => { setActiveSocialTab("teams"); setActiveMainTab("people"); }}
        onOpenWishes={() => { setActiveGoalTab("desires"); setActiveMainTab("goals"); }}
        onOpenExpedition={openExpedition}
        onOpenTask={openTaskFromHome}
        onOpenTasks={() => { setActiveGoalTab("checks"); setActiveMainTab("goals"); }}
        todayUnread={todayUnread}
        refreshNonce={refreshNonce}
        moreSlot={
          <>
            <WeeklyWishesCard
              active={showHome}
              onOpenWishes={() => { setActiveGoalTab("desires"); setActiveMainTab("goals"); }}
              onOpenQuests={openNextChallenge}
            />
            <NovaRequestsCard active={showHome} />
          </>
        }
      />
      {pathHome ? homeNotices : null}
    </>
  );

  return (
    <>
      {user ? <LifeChoicesOverlay locale={locale} userId={user.id} /> : null}
      <div className={`pull-refresh-indicator ${isPulling ? "visible" : ""}`} style={{ transform: `translate(-50%, ${pullDistance}px)` }}>
        {pullDistance >= PULL_THRESHOLD_PX ? t("app.pull.release") : t("app.pull.drag")}
      </div>
      <TopTabBar
        activeMainTab={activeMainTab}
        activeTab={activeTopTab}
        collapsed={topNavCollapsed}
        tabs={topTabs}
        t={t}
        unreadChallenges={challengesUnread}
        unreadToday={todayUnread}
        unreadNova={novaUnread}
        onExpand={() => setTopNavExpanded(true)}
        onTabChange={handleTopTabChange}
        unreadOf={pathHome ? screenUnread : undefined}
      />
      <section className="app-content">
        {showHome && !pathHome ? <CoreJourneyCard onOpen={openCore} /> : null}
        <div className="app-view" hidden={!showHome}>
          {pathHome ? (
            <PathHome
              key={user?.id ?? "guest"}
              active={showHome}
              refreshNonce={refreshNonce}
              onOpenChallenge={(id) => { questFromPathRef.current = true; openJourneyChallenge(id); }}
              onOpenNextChallenge={openNextChallenge}
              onOpenCalls={() => { setActiveChallengeTab("calls"); setActiveMainTab("challenges"); }}
              onOpenWishes={() => { setActiveGoalTab("desires"); setActiveMainTab("goals"); }}
              onOpenWish={openWishJourney}
              onOpenNotes={() => { setActiveGoalTab("checks"); setActiveMainTab("goals"); }}
              onOpenFeed={(tab) => { setActiveSocialTab(tab); setActiveMainTab("people"); }}
              onOpenCore={openCore}
              onOpenTask={openTaskFromHome}
              onOpenScreen={openScreen}
              onOpenNova={() => { setVisitedHomeViews((current) => ({ ...current, ideas: true })); setActiveHomeTab("ideas"); setActiveMainTab("home"); }}
            />
          ) : null}
          {pendingCall ? (
            <button className="home-fold-banner" type="button" onClick={() => { setActiveChallengeTab("calls"); setActiveMainTab("challenges"); }}>
              <Flame size={18} aria-hidden="true" /><span>{t("calls.pendingBanner")}</span>
            </button>
          ) : null}
          {pathHome ? (
            <HomeFold icon={<Sparkles size={17} />} label={pathUi("more", locale)} hint={pathUi("moreHint", locale)}>
              {pathRestReady ? homeRest : null}
            </HomeFold>
          ) : homeRest}
          {pathHome ? null : homeNotices}
        </div>
        <KeepAliveView active={showNotes} visited>
          <NotesApp />
        </KeepAliveView>
        <KeepAliveView active={showWishes} visited={visitedServerViews.wishes}>
          <WishesApp
            active={showWishes}
            topNavCollapsed={topNavCollapsed}
            focusNonce={wishFocusRequest?.nonce ?? 0}
            focusWishId={wishFocusRequest?.id ?? null}
            refreshNonce={refreshNonce}
            onOpenPrimaryWish={() => { setActiveHomeTab("home"); setActiveMainTab("home"); }}
          />
        </KeepAliveView>
        <KeepAliveView active={showIdeas} visited={visitedHomeViews.ideas}>
          <AiChatApp active={showIdeas} contentPostId={aiContentPostId} contentPostNonce={aiContentNonce} prompt={aiPrompt} />
        </KeepAliveView>
        <KeepAliveView active={showChecks} visited>
          <div className="quick-note-slot"><NoticedCard active={showChecks} /></div>
          <TasksApp openTaskRequest={taskOpenRequest} />
        </KeepAliveView>
        <KeepAliveView active={showMap} visited={visitedServerViews.map}>
          <GrowthMapApp
            active={showMap}
            refreshNonce={refreshNonce}
            onOpenChallenge={openJourneyChallenge}
            onOpenFeed={openFeed}
            onOpenTeams={() => { setActiveSocialTab("teams"); setActiveMainTab("people"); }}
            onOpenWishes={() => { setActiveGoalTab("desires"); setActiveMainTab("goals"); }}
            onOpenBlog={() => { setActiveSocialTab("blog"); setActiveMainTab("people"); }}
          />
        </KeepAliveView>
        {showResults ? <ResultsApp key={activeGoalTab} backpack={activeGoalTab === "backpack"} onOpenBackpack={() => openScreen("goals.backpack")} /> : null}
        {showChallenges && activeChallengeTab === "calls" ? <WordCallsApp active /> : null}
        <KeepAliveView active={showChallenges && activeChallengeTab !== "calls"} visited={visitedServerViews.challenges}>
          <ChallengesApp
            active={showChallenges && activeChallengeTab !== "calls"}
            activeTab={activeChallengeTab === "calls" ? "challenges" : activeChallengeTab}
            focusNextChallengeNonce={challengeFocusNonce}
            focusChallengeId={challengeFocusId}
            challengesUnread={challengesUnread}
            onChallengesViewed={markChallengesSeen}
            onTodayViewed={markTodaySeen}
            onOpenFeedDrafts={openFeedDrafts}
            onOpenWishes={id => id ? openWishJourney(id) : openScreen("goals.desires")}
            onOpenCore={openCore}
            onOpenNova={() => { setVisitedHomeViews((current) => ({ ...current, ideas: true })); setActiveHomeTab("ideas"); setActiveMainTab("home"); }}
            todayUnread={todayUnread}
            onNavigateTesting={navigateFromAppTesting}
            refreshNonce={refreshNonce}
            onRefresh={() => requestServerRefresh("challenges")}
            onFocusedClosed={closeQuestFromPath}
          />
        </KeepAliveView>
        <KeepAliveView active={showWallet} visited={visitedServerViews.wallet}>
          <WalletApp
            active={showWallet}
            activeTab={activeWalletTab}
            onWalletTab={setActiveWalletTab}
            calculatorRequest={walletCalculatorRequest}
            refreshNonce={refreshNonce}
            onRefresh={() => requestServerRefresh("wallet")}
          />
        </KeepAliveView>
        <KeepAliveView active={showPeople && activeSocialTab !== "create"} visited={visitedServerViews.people}>
          <SocialApp active={showPeople && activeSocialTab !== "create"} activeTab={activeSocialTab === "create" ? "feed" : activeSocialTab} openFeedDraftsNonce={feedDraftFocusNonce} refreshNonce={refreshNonce} onTabChange={setActiveSocialTab} onOpenChallenge={openNextChallenge} onOpenWishJourney={openWishJourney} />
        </KeepAliveView>
        {showPeople && activeSocialTab === "create" ? <div className="app-view"><CreateHub active onOpenScreen={openScreen} /></div> : null}
        {!showHome && !showIdeas && !showNotes && !showWishes && !showChecks && !showMap && !showResults && !showChallenges && !showWallet && !showPeople ? <PlaceholderScreen title={currentTitle} /> : null}
      </section>
      <PayRequestEntry />
      <ReferralRewardNotice />
      <ArtifactWatcher />
      <BottomTabBar
        activeTab={activeMainTab}
        collapsed={navHidden && !bottomNavExpanded}
        t={t}
        unreadChallenges={challengesUnread}
        unreadToday={todayUnread}
        onExpand={() => setBottomNavExpanded(true)}
        onTabChange={openMainDestination}
        placeItems={pathHome ? places.map((place) => ({ id: place.id, titleKey: place.titleKey, icon: place.icon, unread: place.tabs.some((tab) => screenUnread(tab.id)) })) : undefined}
        activePlace={activePlace.id}
        onPlace={(place) => openScreen(places.find((item) => item.id === place)?.tabs[0].id ?? "home.home")}
      />
      {authResolved && shareTargetDraft && (!shareTargetDraft.url || !user) ? (
        <Sheet bare dismissible={false} className="small" titleId="share-target-title">
            <h2 id="share-target-title">{t("shareTarget.title")}</h2>
            {!shareTargetDraft.url && shareTargetDraft.candidates.length > 1 ? <>
              <p>{t("shareTarget.chooseLink")}</p>
              <div className="share-target-candidates">
                {shareTargetDraft.candidates.map((candidate) => <button key={candidate} type="button" className="secondary-button" style={{ overflowWrap: "anywhere", textAlign: "left" }} onClick={() => chooseShareTargetUrl(candidate)}>
                  {getShareTargetLabel(candidate)}
                </button>)}
              </div>
            </> : !shareTargetDraft.url ? <>
              <p>{t("shareTarget.noLink")}</p>
              <button className="secondary-button" type="button" onClick={dismissInvalidShareTarget}>{t("app.common.close")}</button>
            </> : <>
              <p>{t("shareTarget.savedOnDevice")}</p>
              {shareTargetDraft.title ? <strong>{shareTargetDraft.title}</strong> : null}
              <p className="share-target-url">{shareTargetDraft.url}</p>
              <button className="primary-button" type="button" onClick={() => window.location.assign("/?auth=signin")}>{t("shareTarget.signIn")}</button>
            </>}
        </Sheet>
      ) : null}
    </>
  );
}

function getShareTargetLabel(value: string): string {
  try {
    const url = new URL(value);
    return `${url.host}${url.pathname}${url.search}`;
  } catch { return value; }
}

type TopTabBarProps = {
  activeMainTab: MainTabId;
  activeTab?: string;
  collapsed: boolean;
  tabs: TopTab[];
  t: TFunction;
  unreadChallenges: boolean;
  unreadToday: boolean;
  unreadNova: boolean;
  onExpand: () => void;
  onTabChange: (tab: string) => void;
  /** «Один путь» tabs carry "main.sub" ids and say themselves which one has news. */
  unreadOf?: (tab: string) => boolean;
};

function TopTabBar({ activeMainTab, activeTab, collapsed, tabs, t, unreadChallenges, unreadToday, unreadNova, onExpand, onTabChange, unreadOf }: TopTabBarProps) {
  const tabUnread = (id: string) => unreadOf
    ? unreadOf(id)
    : (activeMainTab === "challenges" && id === "challenges" && unreadChallenges) || (activeMainTab === "home" && id === "home" && unreadToday) || (activeMainTab === "home" && id === "ideas" && unreadNova);
  const unread = tabs.some((tab) => tabUnread(tab.id));

  return (
    <nav className={`glass-tabbar top-tabbar ${collapsed ? "nav-collapsed" : ""}`} aria-label={t("app.nav.top")}>
      {collapsed ? (
        <CollapsedNavButton
          icon={MoreHorizontal}
          unread={unread}
          unreadLabel={t("app.nav.newActivity")}
          label={t("app.nav.expandTop")}
          onClick={onExpand}
        />
      ) : tabs.length > 0 ? (
        tabs.map((tab) => (
          <TabButton
            active={tab.id === activeTab}
            icon={tab.icon}
            key={tab.id}
            title={t(tab.titleKey)}
            unread={tabUnread(tab.id)}
            unreadLabel={t("app.nav.newActivity")}
            onClick={() => onTabChange(tab.id)}
          />
        ))
      ) : (
        <span className="tabbar-title">{getMainTabTitle(activeMainTab, t)}</span>
      )}
    </nav>
  );
}

type TabButtonProps = {
  active: boolean;
  icon: LucideIcon;
  title: string;
  showLabel?: boolean;
  unread?: boolean;
  unreadLabel?: string;
  onClick: () => void;
};

function TabButton({ active, icon: Icon, title, showLabel = false, unread = false, unreadLabel, onClick }: TabButtonProps) {
  return (
    <button
      className={active ? "tab-button active" : "tab-button"}
      type="button"
      aria-label={unread && unreadLabel ? `${title}. ${unreadLabel}` : title}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      <span className="tab-button-icon">
        <Icon size={28} strokeWidth={active ? 2.5 : 2} />
        {unread ? <i aria-hidden="true" className="tab-unread-dot" /> : null}
      </span>
      {showLabel ? <span className="tab-button-label" aria-hidden="true">{title}</span> : null}
    </button>
  );
}

type BottomTabBarProps = {
  activeTab: MainTabId;
  collapsed: boolean;
  t: TFunction;
  unreadChallenges: boolean;
  unreadToday: boolean;
  onExpand: () => void;
  onTabChange: (tab: MainTabId) => void;
  /** «Один путь»: five places. */
  placeItems?: Array<{ id: string; titleKey: MessageKey; icon: LucideIcon; unread: boolean }>;
  activePlace?: string;
  onPlace?: (place: string) => void;
};

function BottomTabBar({ activeTab, collapsed, t, unreadChallenges, unreadToday, onExpand, onTabChange, placeItems, activePlace, onPlace }: BottomTabBarProps) {
  const activeItem = placeItems?.find((item) => item.id === activePlace) ?? mainTabs.find((tab) => tab.id === activeTab) ?? mainTabs[0];
  const unread = placeItems ? placeItems.some((item) => item.unread) : (activeTab === "challenges" && unreadChallenges) || (activeTab === "home" && unreadToday);

  return (
    <nav className={`glass-tabbar bottom-tabbar ${collapsed ? "nav-collapsed" : ""}`} aria-label={t("app.nav.bottom")}>
      {collapsed ? (
        <CollapsedNavButton
          icon={activeItem.icon}
          unread={unread}
          unreadLabel={t("app.nav.newActivity")}
          label={t("app.nav.expandBottom")}
          onClick={onExpand}
        />
      ) : placeItems ? (
        placeItems.map((item) => (
          <TabButton
            active={item.id === activePlace}
            icon={item.icon}
            key={item.id}
            title={t(item.titleKey)}
            unread={item.unread}
            showLabel
            unreadLabel={t("app.nav.newActivity")}
            onClick={() => onPlace?.(item.id)}
          />
        ))
      ) : (
        mainTabs.map((tab) => (
          <TabButton
            active={tab.id === activeTab}
            icon={tab.icon}
            key={tab.id}
            title={t(tab.titleKey)}
            unread={(tab.id === "challenges" && unreadChallenges) || (tab.id === "home" && unreadToday)}
            showLabel
            unreadLabel={t("app.nav.newActivity")}
            onClick={() => onTabChange(tab.id)}
          />
        ))
      )}
    </nav>
  );
}

type CollapsedNavButtonProps = {
  icon: LucideIcon;
  label: string;
  unread: boolean;
  unreadLabel: string;
  onClick: () => void;
};

function CollapsedNavButton({ icon: Icon, label, unread, unreadLabel, onClick }: CollapsedNavButtonProps) {
  return (
    <button
      className="nav-collapse-button"
      type="button"
      aria-label={unread ? `${label}. ${unreadLabel}` : label}
      aria-expanded={false}
      onClick={onClick}
    >
      <span className="nav-collapse-icon">
        <Icon size={28} strokeWidth={2.4} />
        {unread ? <i aria-hidden="true" className="tab-unread-dot" /> : null}
      </span>
    </button>
  );
}

function PlaceholderScreen({ title }: { title: string }) {
  return (
    <section className="placeholder-screen">
      <h1>{title}</h1>
    </section>
  );
}

function getMainTabTitle(tab: MainTabId, t: TFunction): string {
  const titleKey = mainTabs.find((item) => item.id === tab)?.titleKey;
  return titleKey ? t(titleKey) : t("app.nav.section");
}

function getTopTabs(tab: MainTabId): TopTab[] {
  if (tab === "home") return homeTabs;
  if (tab === "goals") return goalTabs;
  if (tab === "challenges") return challengeTabs;
  if (tab === "wallet") return walletTabs;
  if (tab === "people") return socialTabs;
  return [];
}

function getActiveTopTab(
  mainTab: MainTabId,
  homeTab: HomeTabId,
  goalTab: GoalTabId,
  challengeTab: ChallengeTab,
  walletTab: WalletTabId,
  socialTab: SocialTabId
): string | undefined {
  if (mainTab === "home") return homeTab;
  if (mainTab === "goals") return goalTab;
  if (mainTab === "challenges") return challengeTab;
  // P2P keeps its deep link and history entry, but belongs to the wallet action grid.
  if (mainTab === "wallet") return walletTab === "p2p" ? "wallet" : walletTab;
  if (mainTab === "people") return socialTab;
  return undefined;
}

function getCurrentTitle(mainTab: MainTabId, homeTab: HomeTabId, goalTab: GoalTabId, t: TFunction): string {
  if (mainTab === "home") return homeTab === "ideas" ? t("app.nav.spark") : getMainTabTitle(mainTab, t);
  if (mainTab !== "goals") return getMainTabTitle(mainTab, t);
  const titleKey = goalTabs.find((item) => item.id === goalTab)?.titleKey;
  return titleKey ? t(titleKey) : t("app.nav.goals");
}

function isServerBackedView(mainTab: MainTabId, homeTab: HomeTabId, goalTab: GoalTabId): boolean {
  if (mainTab === "home") return homeTab === "home";
  if (mainTab === "challenges" || mainTab === "wallet" || mainTab === "people") return true;
  return mainTab === "goals" && (goalTab === "desires" || goalTab === "map");
}

function readNavigationStateFromLocation(): NavigationState {
  if (typeof window === "undefined") return DEFAULT_NAVIGATION_STATE;

  const params = new URLSearchParams(window.location.search);
  return parseNavigationView(params.get(VIEW_QUERY_PARAM));
}

function parseNavigationView(view: string | null): NavigationState {
  if (!view) return DEFAULT_NAVIGATION_STATE;

  const [mainTab, subTab] = view.split(".");

  if (mainTab === "home") {
    return {
      ...DEFAULT_NAVIGATION_STATE,
      mainTab: "home",
      homeTab: isHomeTabId(subTab) ? subTab : DEFAULT_NAVIGATION_STATE.homeTab
    };
  }

  if (mainTab === "spark") {
    return { ...DEFAULT_NAVIGATION_STATE, homeTab: "ideas" };
  }

  if (mainTab === "challenges") {
    return { ...DEFAULT_NAVIGATION_STATE, mainTab: "challenges", challengeTab: subTab === "calls" || subTab === "projects" ? subTab : "challenges" };
  }

  if (mainTab === "goals") {
    return {
      ...DEFAULT_NAVIGATION_STATE,
      mainTab: "goals",
      // A bare ?view=goals was the old «Желания» tab.
      goalTab: isGoalTabId(subTab) ? subTab : "desires"
    };
  }

  if (mainTab === "wallet") {
    return {
      ...DEFAULT_NAVIGATION_STATE,
      mainTab: "wallet",
      walletTab: isWalletTabId(subTab) ? subTab : DEFAULT_NAVIGATION_STATE.walletTab
    };
  }

  if (mainTab === "people") {
    return {
      ...DEFAULT_NAVIGATION_STATE,
      mainTab: "people",
      socialTab: isSocialTabId(subTab) ? subTab : DEFAULT_NAVIGATION_STATE.socialTab
    };
  }

  return DEFAULT_NAVIGATION_STATE;
}

function writeNavigationStateToHistory(state: NavigationState, mode: "push" | "replace") {
  if (typeof window === "undefined") return;

  const nextView = getNavigationViewParam(state);
  const currentView = new URLSearchParams(window.location.search).get(VIEW_QUERY_PARAM);
  if (nextView === currentView) return;

  const url = new URL(window.location.href);
  if (nextView) {
    url.searchParams.set(VIEW_QUERY_PARAM, nextView);
  } else {
    url.searchParams.delete(VIEW_QUERY_PARAM);
  }

  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  // A sheet's own entry on top (its action opened another screen): the new screen takes that entry over, so Back from
  // it returns to the screen under the sheet in one press instead of landing on a dead entry first.
  const layers = (window.history.state as Record<string, unknown> | null)?.openAbundanceLayers;
  if (mode === "push" && !(Array.isArray(layers) && layers.length > 0)) {
    window.history.pushState({ view: nextView }, "", nextUrl);
    return;
  }

  window.history.replaceState({ view: nextView }, "", nextUrl);
}

function getNavigationViewParam(state: NavigationState): string | null {
  if (state.mainTab === "home") {
    // Home has its own address: a bare address is Notes, so Back to Home used to land on Notes.
    return state.homeTab === DEFAULT_NAVIGATION_STATE.homeTab ? "home" : `home.${state.homeTab}`;
  }

  if (state.mainTab === "goals") {
    return `goals.${state.goalTab}`;
  }

  if (state.mainTab === "wallet") {
    return state.walletTab === DEFAULT_NAVIGATION_STATE.walletTab ? "wallet" : `wallet.${state.walletTab}`;
  }

  if (state.mainTab === "people") {
    return state.socialTab === DEFAULT_NAVIGATION_STATE.socialTab ? "people" : `people.${state.socialTab}`;
  }

  if (state.mainTab === "challenges") {
    return state.challengeTab === "challenges" ? "challenges" : `challenges.${state.challengeTab}`;
  }

  return state.mainTab;
}

function isSameNavigationState(left: NavigationState, right: NavigationState): boolean {
  return (
    left.mainTab === right.mainTab &&
    left.homeTab === right.homeTab &&
    left.goalTab === right.goalTab &&
    left.walletTab === right.walletTab &&
    left.socialTab === right.socialTab &&
    left.challengeTab === right.challengeTab
  );
}

function isHomeTabId(value: string | undefined): value is HomeTabId {
  return value === "home" || value === "ideas";
}

function isGoalTabId(value: string | undefined): value is GoalTabId {
  return value === "desires" || value === "notes" || value === "checks" || value === "map" || value === "results" || value === "backpack";
}

function isWalletTabId(value: string | undefined): value is WalletTabId {
  return value === "wallet" || value === "core" || value === "market" || value === "p2p";
}

function isSocialTabId(value: string | undefined): value is SocialTabId {
  return value === "feed" || value === "people" || value === "blog" || value === "teams" || value === "profile" || value === "create";
}

const NOVA_INBOX_POLL_MS = 5 * 60_000;

/**
 * True while Nova has written first and the person has not opened the chat yet: the chat picks the messages up
 * when it is open, so the dot goes away there. Checks on start, every few minutes and when the app comes back.
 */
function useNovaInboxUnread(userId: string | null, viewingChat: boolean): boolean {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!userId) {
      setWaiting(false);
      return;
    }
    if (viewingChat) {
      setWaiting(false);
      return;
    }
    let cancelled = false;
    const check = async () => {
      try {
        const response = await fetchWithSupabaseAuth("/api/nova/inbox?peek=1", { cache: "no-store" }, { authRequired: true });
        if (!response.ok) return;
        const payload = (await response.json()) as { count?: number };
        if (!cancelled) setWaiting((payload.count ?? 0) > 0);
      } catch {
        // Offline: keep the last known state.
      }
    };
    void check();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void check(); }, NOVA_INBOX_POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, viewingChat]);
  return waiting;
}
