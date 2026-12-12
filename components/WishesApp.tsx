"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { Archive, Check, Ellipsis, ImagePlus, Pencil, Plus, Send, Sparkles, Target, Trash2, X } from "lucide-react";
import type { Json, Tables } from "@/lib/database.types";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { useUserContext } from "@/components/UserProvider";
import HelpProfileCard from "@/components/HelpProfileCard";
import WishProducts from "@/components/WishProducts";
import MediaUrlHelp from "@/components/MediaUrlHelp";
import { uploadWishPhoto } from "@/lib/wishImageUpload";
import { WISH_IMAGES_PER_DAY, WISH_IMAGES_TOTAL } from "@/lib/wishImageLimits";
import type { AppLocale } from "@/lib/i18n";
import { formatRoundedMoney } from "@/lib/moneyFormat";
import { findDaysToTarget, formatDurationParts } from "@/lib/coreCalculator";
import { playUiSound } from "@/lib/ui/sound";
import {
  FIRST_WISH_CATEGORIES,
  FIRST_WISH_DAILY_ADDITIONS,
  type FirstWishCategory,
  type FirstWishOption
} from "@/lib/firstWishGuide";
import { PRIMARY_WISH_CHANGED_EVENT, readPrimaryWish, storePrimaryWish, type PrimaryWishSummary } from "@/lib/wishJourney";
import ProtectedImage from "@/components/ProtectedImage";
import TaskStepSuggester from "@/components/TaskStepSuggester";
import { createPortal } from "react-dom";
import DreamFeed from "@/components/DreamFeed";
import { currentDreamRound, dreamEntryMode, roundUi, type DreamState } from "@/lib/dreamRounds";
import { useHistoryLayer } from "@/lib/historyLayer";
import WishWoopSheet from "@/components/WishWoopSheet";
import { saveTask } from "@/lib/tasksStore";
import { todayKey } from "@/lib/taskSchedule";
import { pick } from "@/lib/locales";
import { WISH_COMPLETION_STORY_MAX } from "@/lib/growthStories";
import SmallWishOffer from "@/components/SmallWishOffer";
import ProjectReviewSheet from "@/components/ProjectReviewSheet";
import { isProjectWish } from "@/lib/projectReview";
import { smallWishText, type SmallWish } from "@/lib/smallWishes";
import { summarizeWishPrice, wishLevelForPrice } from "@/lib/wishPrice";
import SafeImage from "@/components/ui/SafeImage";

type Wish = Tables<"wishes">;
type RecommendedWish = Pick<
  Tables<"recommended_wishes">,
  "id" | "title" | "description" | "image_url" | "category" | "estimated_cost" | "difficulty_level"
>;
type WishStatus = Wish["status"];
type WishVisibility = Wish["visibility"];
type WishTab = "recommended" | "mine" | "completed" | "small";
type LocaleText = Json;

type WishesResponse = {
  wishes?: Wish[];
  recommendedWishes?: RecommendedWish[];
  attachedContent?: Record<string, AttachedWishContent[]>;
  error?: string;
};

type AttachedWishContent = {
  postId: string;
  title: string | null;
  sourceTitle: string | null;
  description: string | null;
  provider: string;
  sourceUrl: string;
  thumbnailUrl: string | null;
};

type WishMutationResponse = {
  feedPost?: unknown;
  wish?: Wish;
  deletedWishId?: string;
  error?: string;
  notice?: string;
};

type WishesAppProps = {
  active: boolean;
  topNavCollapsed: boolean;
  focusNonce?: number;
  focusWishId?: string | null;
  onOpenPrimaryWish?: () => void;
  refreshNonce: number;
};

type SelectedWish =
  | { type: "wish"; wish: Wish }
  | { type: "recommended"; wish: RecommendedWish };

type FormState = {
  title: string;
  description: string;
  category: string;
  imageUrl: string;
  targetAmount: string;
  targetCurrency: string;
  difficultyLevel: string;
  publishToFeed: boolean;
  visibility: WishVisibility;
  sourceRecommendedWishId: string | null;
};

const emptyForm: FormState = {
  title: "",
  description: "",
  category: "",
  imageUrl: "",
  targetAmount: "",
  targetCurrency: "USD",
  difficultyLevel: "1",
  publishToFeed: true,
  visibility: "private",
  sourceRecommendedWishId: null
};

type SavedWishResult = {
  notice?: string;
  wish: Wish;
};

export default function WishesApp({ active, topNavCollapsed, focusNonce = 0, focusWishId = null, onOpenPrimaryWish, refreshNonce }: WishesAppProps) {
  const { core, loading: userLoading, locale, profile, t, user } = useUserContext();
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [recommendedWishes, setRecommendedWishes] = useState<RecommendedWish[]>([]);
  const [attachedContent, setAttachedContent] = useState<Record<string, AttachedWishContent[]>>({});
  const [activeTab, setActiveTab] = useState<WishTab>("recommended");
  const [panel, setPanel] = useState<"menu" | "round" | null>(null);
  const [roundRefresh, setRoundRefresh] = useState(0);
  const [availableFor, setAvailableFor] = useState<string>();
  const roundAvailable = Boolean(user && availableFor === user.id);
  useEffect(() => {
    const accountId = user?.id;
    if (!active || !accountId) return;
    let cancelled = false;
    let midnight: number;
    let sequence = 0;
    async function refresh() {
      const current = ++sequence;
      try {
        const state = await readDreamState();
        if (cancelled || sequence !== current) return;
        const target = currentDreamRound(state, new Date());
        setAvailableFor(dreamEntryMode(target) === "quest" ? accountId : undefined);
        window.clearTimeout(midnight);
        if (target.status === "tomorrow") {
          const next = new Date();
          next.setHours(24, 0, 0, 0);
          midnight = window.setTimeout(refresh, next.getTime() - Date.now() + 100);
        }
      } catch { /* Selecting discovery checks the server again. */ }
    }
    void refresh();
    window.addEventListener("oa:life-choices-answered", refresh);
    return () => {
      cancelled = true;
      window.clearTimeout(midnight);
      window.removeEventListener("oa:life-choices-answered", refresh);
    };
  }, [active, user?.id]);

  const [status, setStatus] = useState<"loading" | "ready" | "offline" | "unauthenticated" | "error">("loading");
  const menuRef = useRef<HTMLDivElement>(null);
  const menuOpen = active && !topNavCollapsed && status !== "unauthenticated" && panel === "menu";
  useEffect(() => {
    if (panel !== "menu") return;
    if (!menuOpen) {
      setPanel(null);
      return;
    }
    const dismissOutside = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) setPanel(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setPanel(null);
      menuRef.current?.querySelector("button")?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [menuOpen, panel]);

  const scrollPositions = useRef<Partial<Record<WishTab, number>>>({});
  const tabTitle = (tab: WishTab) => tab === "small" ? t("wishes.dock.small") : t(`wishes.tabs.${tab}`);

  function selectTab(tab: WishTab) {
    scrollPositions.current[activeTab] = window.scrollY;
    setActiveTab(tab);
    setPanel(null);
    requestAnimationFrame(() => window.scrollTo({ top: scrollPositions.current[tab] ?? 0, behavior: "instant" }));
  }
  const [selectedWish, setSelectedWish] = useState<SelectedWish | null>(null);
  const [completingWish, setCompletingWish] = useState<Wish | null>(null);
  const [editingWish, setEditingWish] = useState<Wish | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createInitial, setCreateInitial] = useState<FormState>(emptyForm);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [recommendedDraft, setRecommendedDraft] = useState<RecommendedWish | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [primaryWish, setPrimaryWish] = useState<PrimaryWishSummary | null>(null);
  const lastFocusNonceRef = useRef(0);

  const myWishes = useMemo(() => wishes.filter((wish) => wish.status !== "completed"), [wishes]);

  // Wishes added by "I want" swipes in Values and goals go into their own collapsible list, so the person's own wishes stay first.
  const [valuesWishIds, setValuesWishIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetchWithSupabaseAuth("/api/values", { cache: "no-store" }, { authRequired: true });
        if (!response.ok) return;
        const payload = (await response.json()) as { profile?: { wishIds?: string[] } };
        if (!cancelled) setValuesWishIds(new Set(payload.profile?.wishIds ?? []));
      } catch {
        // Without the list everything simply stays in one grid.
      }
    })();
    return () => { cancelled = true; };
  }, [user, wishes.length]);
  const valuesWishes = useMemo(() => myWishes.filter((wish) => valuesWishIds.has(wish.id) && primaryWish?.id !== wish.id), [myWishes, valuesWishIds, primaryWish]);
  const ownWishes = useMemo(() => myWishes.filter((wish) => !valuesWishes.includes(wish)), [myWishes, valuesWishes]);
  const completedWishes = useMemo(() => wishes.filter((wish) => wish.status === "completed"), [wishes]);

  useEffect(() => {
    setPrimaryWish(readPrimaryWish(user?.id));
    const syncPrimaryWish = () => setPrimaryWish(readPrimaryWish(user?.id));
    window.addEventListener(PRIMARY_WISH_CHANGED_EVENT, syncPrimaryWish);
    return () => window.removeEventListener(PRIMARY_WISH_CHANGED_EVENT, syncPrimaryWish);
  }, [user?.id]);
  useEffect(() => {
    if (!active || !focusNonce || focusNonce === lastFocusNonceRef.current || !focusWishId) return;
    const wish = wishes.find((item) => item.id === focusWishId);
    if (!wish) return;
    lastFocusNonceRef.current = focusNonce;
    setActiveTab("mine");
    setSelectedWish({ type: "wish", wish });
  }, [active, focusNonce, focusWishId, wishes]);

  useEffect(() => {
    let mounted = true;

    async function loadWishes() {
      if (!active) return;
      if (userLoading) return;
      if (!user) {
        setStatus("unauthenticated");
        setWishes([]);
        return;
      }

      if (!navigator.onLine) {
        setStatus((current) => current === "ready" ? current : "offline");
        return;
      }

      setStatus((current) => current === "ready" ? current : "loading");
      setIsRefreshing(true);
      setErrorMessage(null);

      try {
        const accessToken = await getAccessToken();
        if (!accessToken) {
          if (mounted) setStatus("unauthenticated");
          return;
        }

        const response = await fetch(`/api/wishes?status=all&includeRecommended=true&ts=${Date.now()}`, {
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Cache-Control": "no-cache"
          }
        });
        const payload = (await response.json()) as WishesResponse;

        if (!response.ok || payload.error) throw new Error(payload.error ?? "Failed to load wishes.");

        if (mounted) {
          setWishes(payload.wishes ?? []);
          setRecommendedWishes(payload.recommendedWishes ?? []);
          setAttachedContent(payload.attachedContent ?? {});
          setStatus("ready");
        }
      } catch (loadError) {
        if (mounted) {
          setErrorMessage(loadError instanceof Error ? loadError.message : t("wishes.error"));
          setStatus((current) => current === "ready" ? current : "error");
        }
      } finally {
        if (mounted) setIsRefreshing(false);
      }
    }

    void loadWishes();
    return () => {
      mounted = false;
    };
  }, [active, focusNonce, refreshNonce, roundRefresh, t, user, userLoading]);

  async function createWish(values: FormState) {
    setErrorMessage(null);
    const { notice, wish } = await sendWishRequest("/api/wishes", "POST", formToPayload(values));
    setWishes((current) => [wish, ...current]);
    if (wish.source_recommended_wish_id) {
      setRecommendedWishes((current) => current.filter((item) => item.id !== wish.source_recommended_wish_id));
    }
    // The first wish becomes the main one, so Home and the calculator show it without a separate choice.
    if (user && wish.status === "active" && !readPrimaryWish(user.id)) storePrimaryWish(user.id, wish);
    if (notice) setErrorMessage(notice);
    setIsCreateOpen(false);
    setRecommendedDraft(null);
    setCreateInitial(emptyForm);
    setActiveTab("mine");
  }

  async function updateWish(wish: Wish, values: FormState) {
    setErrorMessage(null);
    const { notice, wish: updatedWish } = await sendWishRequest(`/api/wishes/${wish.id}`, "PATCH", formToPayload(values));
    replaceWish(updatedWish);
    if (notice) setErrorMessage(notice);
    setEditingWish(null);
    setSelectedWish({ type: "wish", wish: updatedWish });
    if (primaryWish?.id === updatedWish.id && user) storePrimaryWish(user.id, updatedWish);
  }

  async function publishWish(wish: Wish) {
    setErrorMessage(null);
    const { notice, wish: updatedWish } = await sendWishRequest(`/api/wishes/${wish.id}`, "PATCH", { publishToFeed: true });
    replaceWish(updatedWish);
    if (notice) setErrorMessage(notice);
    setSelectedWish({ type: "wish", wish: updatedWish });
  }

  async function setWishStatus(wish: Wish, nextStatus: WishStatus) {
    const { wish: updatedWish } = await sendWishRequest(`/api/wishes/${wish.id}`, "PATCH", { status: nextStatus });
    replaceWish(updatedWish);
    setSelectedWish(null);
    setActiveTab(nextStatus === "completed" ? "completed" : "mine");
    if (primaryWish?.id === wish.id && nextStatus !== "active" && user) storePrimaryWish(user.id, null);
  }

  async function completeWish(wish: Wish, publishToFeed: boolean, story: string) {
    setErrorMessage(null);
    const { notice, wish: updatedWish } = await sendWishRequest(`/api/wishes/${wish.id}`, "PATCH", {
      completionPostLocale: locale,
      completionStory: publishToFeed ? story : undefined,
      publishCompletionToFeed: publishToFeed,
      status: "completed"
    });
    replaceWish(updatedWish);
    setCompletingWish(null);
    setSelectedWish(null);
    setActiveTab("completed");
    if (notice) setErrorMessage(notice);
  }

  async function deleteWish(wish: Wish) {
    if (!confirm(t("wishes.deleteConfirm", { title: wish.title }))) return;
    const accessToken = await getAccessToken();
    if (!accessToken) throw new Error(t("wishes.signInFirst"));

    const response = await fetch(`/api/wishes/${wish.id}`, {
      method: "DELETE",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Cache-Control": "no-cache"
      }
    });
    const payload = (await response.json()) as WishMutationResponse;
    if (!response.ok || payload.error) throw new Error(payload.error ?? "Failed to delete wish.");

    setWishes((current) => current.filter((item) => item.id !== wish.id));
    setSelectedWish(null);
    if (primaryWish?.id === wish.id && user) storePrimaryWish(user.id, null);
  }

  function choosePrimaryWish(wish: Wish) {
    if (!user || wish.status !== "active") return;
    storePrimaryWish(user.id, wish);
    setSelectedWish(null);
    setActiveTab("mine");
    playUiSound("action");
    onOpenPrimaryWish?.();
  }

  function replaceWish(nextWish: Wish) {
    setWishes((current) => current.map((item) => item.id === nextWish.id ? nextWish : item));
  }

  function openWishCreation() {
    if (wishes.length === 0) {
      setIsGuideOpen(true);
      return;
    }
    setCreateInitial(emptyForm);
    setIsCreateOpen(true);
  }

  async function sendWishRequest(url: string, method: "POST" | "PATCH", body: unknown): Promise<SavedWishResult> {
    const accessToken = await getAccessToken();
    if (!accessToken) throw new Error(t("wishes.signInFirst"));

    const response = await fetch(url, {
      method,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        "Cache-Control": "no-cache"
      },
      body: JSON.stringify(body)
    });
    const payload = (await response.json()) as WishMutationResponse;
    if (!response.ok || payload.error || !payload.wish) {
      throw new Error(payload.error ?? "Failed to save wish.");
    }

    return { notice: payload.notice, wish: payload.wish };
  }

  function renderRecommendation(wish: RecommendedWish) {
    return (
      <WishTile
        key={wish.id}
        title={text(wish.title, locale)}
        imageUrl={wish.image_url}
        onClick={() => setSelectedWish({ type: "recommended", wish })}
      />
    );
  }

  return (
    <section className="wishes-screen">
      {status !== "unauthenticated" ? (
        <div className="wish-menu" ref={menuRef}>
          <button type="button" className={roundAvailable ? "wish-round-dot" : undefined}
            aria-label={roundAvailable ? `${t("wishes.tabs.label")}, ${roundUi("available", locale)}` : t("wishes.tabs.label")}
            aria-expanded={menuOpen} aria-controls={menuOpen ? "wish-sections" : undefined}
            onClick={() => setPanel(menuOpen ? null : "menu")}>
            <Ellipsis />
          </button>
          {menuOpen ? (
              <nav id="wish-sections" onWheel={(event) => event.stopPropagation()} onTouchMove={(event) => event.stopPropagation()} aria-label={t("wishes.tabs.label")}>
                {(["recommended", "mine", "completed", "small"] as const).map((tab) => (
                  <button key={tab} type="button" aria-current={activeTab === tab || undefined} onClick={() => selectTab(tab)}>
                    {tabTitle(tab)}
                    {activeTab === tab ? <Check size={18} /> : null}
                  </button>
                ))}
                <button type="button" className={roundAvailable ? "wish-round-ready" : undefined} onClick={() => setPanel("round")}>
                  {roundAvailable ? <><span aria-hidden="true">🔥</span><span className="sr-only">{roundUi("available", locale)} </span></> : null}
                  {t("wishes.dock.values")}
                </button>
              </nav>
          ) : null}
        </div>
      ) : null}
      <header className="wish-heading">
        <h1>{activeTab === "recommended" ? t("app.nav.desires") : tabTitle(activeTab)}</h1>
        {isRefreshing && wishes.length > 0 ? <span className="wish-tabs-spinner" role="status" aria-label={t("wishes.refreshing")} /> : null}
      </header>
      {active && panel === "round" && user ? createPortal(
        <CurrentDreamRound key={user.id} userId={user.id} locale={locale} onClose={() => {
          setPanel(null);
          setRoundRefresh((value) => value + 1);
        }} />,
        document.body
      ) : null}
      {errorMessage && status === "ready" ? <p className="finance-error neutral">{errorMessage}</p> : null}
      {status === "loading" && wishes.length === 0 ? <WishState title={t("app.common.loading")} description={t("wishes.loading.description")} /> : null}
      {status === "offline" && wishes.length === 0 ? <WishState title={t("app.common.offline")} description={t("wishes.offline.description")} /> : null}
      {status === "unauthenticated" ? <WishState title={t("wishes.authRequiredTitle")} description={t("wishes.authRequiredDescription")} /> : null}
      {status === "error" && wishes.length === 0 ? <WishState title={t("wishes.error")} description={errorMessage ?? t("wishes.errorDescription")} /> : null}

      {status !== "unauthenticated" && (status === "ready" || wishes.length > 0 || recommendedWishes.length > 0) ? (
        <>
          {activeTab === "small" ? (
            <SmallWishOffer
              coreBalance={Math.max(0, core?.balance ?? 0)}
              wishes={myWishes}
              onAdd={(wish) => createWish(smallWishToForm(wish, locale))}
            />
          ) : null}
          {activeTab === "recommended" ? (
            <WishSection id="wish-panel-recommended" label={t("wishes.tabs.recommended")} emptyText={t("wishes.emptyRecommendations")} itemsCount={recommendedWishes.length}>
              {recommendedWishes.map(renderRecommendation)}
            </WishSection>
          ) : null}

          {activeTab === "mine" ? (
            <WishSection id="wish-panel-mine" label={t("wishes.tabs.mine")} emptyText={t("wishes.emptyMine")} itemsCount={ownWishes.length}>
              <button className="wish-tile wish-add-tile" type="button" onClick={openWishCreation}>
                <Plus size={28} />
                <span>{t("wishes.add")}</span>
              </button>
              {ownWishes.map((wish) => (
                <WishTile
                  key={wish.id}
                  title={wish.title}
                  imageUrl={wish.image_url}
                  badge={wish.status === "archived" ? t("wishes.status.archived") : visibilityLabel(wish.visibility, t)}
                  primary={primaryWish?.id === wish.id}
                  onClick={() => setSelectedWish({ type: "wish", wish })}
                />
              ))}
            </WishSection>
          ) : null}

          {activeTab === "mine" && valuesWishes.length > 0 ? (
            <details className="help-profile values-wishes">
              <summary>{t("wishes.fromValues", { count: valuesWishes.length })}</summary>
              <div className="wish-grid">
                {valuesWishes.map((wish) => (
                  <WishTile
                    key={wish.id}
                    title={wish.title}
                    imageUrl={wish.image_url}
                    badge={wish.status === "archived" ? t("wishes.status.archived") : visibilityLabel(wish.visibility, t)}
                    onClick={() => setSelectedWish({ type: "wish", wish })}
                  />
                ))}
              </div>
            </details>
          ) : null}
          {activeTab === "mine" ? <WishProducts /> : null}
          {activeTab === "mine" ? <HelpProfileCard /> : null}

          {activeTab === "completed" ? (
            <WishSection id="wish-panel-completed" label={t("wishes.tabs.completed")} emptyText={t("wishes.emptyCompleted")} itemsCount={completedWishes.length}>
              {completedWishes.map((wish) => (
                <WishTile key={wish.id} title={wish.title} imageUrl={wish.image_url} badge={t("wishes.status.completed")} onClick={() => setSelectedWish({ type: "wish", wish })} />
              ))}
            </WishSection>
          ) : null}
        </>
      ) : null}

      {selectedWish ? (
        <WishDetailModal
          selectedWish={selectedWish}
          attachedContent={selectedWish.type === "wish" ? attachedContent[selectedWish.wish.id] ?? [] : []}
          onArchive={(wish) => setWishStatus(wish, "archived").catch((detailError) => setErrorMessage(detailError instanceof Error ? detailError.message : t("wishes.error")))}
          onClose={() => setSelectedWish(null)}
          onComplete={(wish) => {
            setSelectedWish(null);
            setCompletingWish(wish);
          }}
          onDelete={(wish) => deleteWish(wish).catch((detailError) => setErrorMessage(detailError instanceof Error ? detailError.message : t("wishes.error")))}
          onEdit={(wish) => {
            setSelectedWish(null);
            setEditingWish(wish);
          }}
          onPublish={(wish) => publishWish(wish).catch((detailError) => setErrorMessage(detailError instanceof Error ? detailError.message : t("wishes.error")))}
          onUseTemplate={(wish) => {
            setSelectedWish(null);
            setRecommendedDraft(wish);
          }}
          onRestore={(wish) => setWishStatus(wish, "active").catch((detailError) => setErrorMessage(detailError instanceof Error ? detailError.message : t("wishes.error")))}
          isPrimary={selectedWish.type === "wish" && primaryWish?.id === selectedWish.wish.id}
          onMakePrimary={choosePrimaryWish}
        />
      ) : null}

      {completingWish ? (
        <WishCompletionModal
          displayName={profileDisplayName(profile, t("profile.guest"))}
          wish={completingWish}
          onClose={() => setCompletingWish(null)}
          onComplete={(publishToFeed, story) => completeWish(completingWish, publishToFeed, story)}
        />
      ) : null}

      {isGuideOpen ? (
        <FirstWishGuideModal
          core={core}
          locale={locale}
          onClose={() => setIsGuideOpen(false)}
          onAdd={(category, option) => {
            setIsGuideOpen(false);
            void createWish(firstWishToForm(category, option, locale));
          }}
          onCustomize={(category, option) => {
            setIsGuideOpen(false);
            setCreateInitial(firstWishToForm(category, option, locale));
            setIsCreateOpen(true);
          }}
        />
      ) : null}

      {isCreateOpen ? (
        <WishFormModal
          title={t("wishes.createTitle")}
          initialState={createInitial}
          onClose={() => setIsCreateOpen(false)}
          onSave={createWish}
        />
      ) : null}

      {recommendedDraft ? (
        <WishFormModal
          title={t("wishes.createTitle")}
          initialState={recommendedToForm(recommendedDraft, locale)}
          onClose={() => setRecommendedDraft(null)}
          onSave={createWish}
        />
      ) : null}

      {editingWish ? (
        <WishFormModal
          title={t("wishes.editTitle")}
          initialState={wishToForm(editingWish)}
          onClose={() => setEditingWish(null)}
          onSave={(values) => updateWish(editingWish, values)}
        />
      ) : null}
    </section>
  );
}

function FirstWishGuideModal({
  core,
  locale,
  onClose,
  onAdd,
  onCustomize
}: {
  core: ReturnType<typeof useUserContext>["core"];
  locale: AppLocale;
  onClose: () => void;
  onAdd: (category: FirstWishCategory, option: FirstWishOption) => void;
  onCustomize: (category: FirstWishCategory, option: FirstWishOption) => void;
}) {
  const { t } = useUserContext();
  const [step, setStep] = useState<"category" | "option" | "summary">("category");
  const [category, setCategory] = useState<FirstWishCategory | null>(null);
  const [option, setOption] = useState<FirstWishOption | null>(null);

  const timeLabel = useMemo(() => {
    if (!option) return null;
    const calculation = findDaysToTarget({
      startCore: Math.max(0, core?.balance ?? 0),
      dailyAdditions: FIRST_WISH_DAILY_ADDITIONS,
      reinvestPercent: core?.reinvest_percent ?? 100,
      days: 0,
      targetCore: option.targetAmount
    });
    if (calculation.kind !== "estimated") return null;
    const parts = formatDurationParts(calculation.days);
    const chunks = [
      parts.years > 0 ? `${parts.years} ${t("app.common.years.short")}` : "",
      parts.months > 0 ? `${parts.months} ${t("app.common.months.short")}` : ""
    ].filter(Boolean);
    return chunks.join(" ") || `1 ${t("app.common.days.short")}`;
  }, [core, option, t]);

  const heading = step === "category"
    ? t("wishes.guide.title")
    : step === "option" && category
      ? `${category.emoji} ${pick(locale, category.title)}`
      : option ? pick(locale, option.title) : t("wishes.guide.title");

  return (
    <Sheet bare fullscreen className="wish-modal" ariaLabel={t("wishes.guide.title")} onClose={onClose}>
        <div className="modal-header">
          <button
            className="text-button"
            type="button"
            onClick={() => {
              if (step === "summary" && category && option) setStep("option");
              else if (step === "option") setStep("category");
              else onClose();
            }}
          >
            {step === "category" ? t("app.common.cancel") : t("wishes.guide.back")}
          </button>
          <h2>{heading}</h2>
          <span />
        </div>
        <div className="wish-modal-body">
          {step === "category" ? (
            <>
              <p>{t("wishes.guide.description")}</p>
              <div className="wish-grid">
                {FIRST_WISH_CATEGORIES.map((item) => (
                  <button
                    className="wish-tile"
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setCategory(item);
                      setStep("option");
                    }}
                  >
                    <div className="wish-tile-placeholder">{item.emoji}</div>
                    <span>{pick(locale, item.title)}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {step === "option" && category ? (
            <div className="wish-grid">
              {category.options.map((item) => (
                <button
                  className="wish-tile"
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setOption(item);
                    setStep("summary");
                  }}
                >
                  <div className="wish-tile-placeholder">{category.emoji}</div>
                  <span>{pick(locale, item.title)}</span>
                </button>
              ))}
            </div>
          ) : null}
          {step === "summary" && category && option ? (
            <>
              <strong>{pick(locale, option.title)}</strong>
              <p>{pick(locale, option.description)}</p>
              <div className="wish-meta">
                <span>{formatRoundedMoney(option.targetAmount, locale)}</span>
                <span>{t("wishes.guide.levelNeeded", { level: wishLevelForPrice(option.targetAmount) })}</span>
              </div>
              {timeLabel ? (
                <p>{t("wishes.guide.timeToGoal", { daily: formatRoundedMoney(FIRST_WISH_DAILY_ADDITIONS, locale), time: timeLabel })}</p>
              ) : null}
              <div className="wish-detail-actions">
                <button className="task-done-primary-button" type="button" onClick={() => onAdd(category, option)}>
                  <Plus size={16} />
                  {t("wishes.guide.addWish")}
                </button>
                <button className="secondary-button" type="button" onClick={() => onCustomize(category, option)}>
                  {t("wishes.guide.customize")}
                </button>
              </div>
            </>
          ) : null}
        </div>
    </Sheet>
  );
}

function firstWishToForm(category: FirstWishCategory, option: FirstWishOption, locale: AppLocale): FormState {
  return {
    title: pick(locale, option.title),
    description: pick(locale, option.description),
    category: pick(locale, category.title),
    imageUrl: "",
    targetAmount: String(option.targetAmount),
    targetCurrency: "USD",
    difficultyLevel: String(Math.max(1, wishLevelForPrice(option.targetAmount))),
    publishToFeed: false,
    visibility: "private",
    sourceRecommendedWishId: null
  };
}

async function readDreamState(): Promise<DreamState> {
  const response = await fetchWithSupabaseAuth("/api/dreams/state", { cache: "no-store" }, { authRequired: true });
  if (!response.ok) throw new Error("dream_state_failed");
  return response.json();
}

/** Resolve on each opening, including after midnight or progress on another device. */
function CurrentDreamRound({ userId, locale, onClose }: { userId: string; locale: AppLocale; onClose: () => void }) {
  const { t } = useUserContext();
  const [entry, setEntry] = useState<{ state: DreamState; target: ReturnType<typeof currentDreamRound> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [exploring, setExploring] = useState(false);
  const close = useHistoryLayer(true, onClose);

  useEffect(() => {
    let cancelled = false;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    void (async () => {
      try {
        const state = await readDreamState();
        const target = currentDreamRound(state, new Date());
        if (!cancelled) setEntry({ state, target });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; document.body.style.overflow = previous; };
  }, []);

  if (!entry) return (
    <div className="dream-feed dream-finale" role="dialog" aria-modal="true">
      <button className="dream-close" type="button" aria-label={t("app.common.close")} onClick={close}><X size={22} /></button>
      <p role="status">{t(failed ? "wishes.error" : "app.common.loading")}</p>
    </div>
  );
  const { target, state } = entry;
  const free = exploring || dreamEntryMode(target) === "free";
  return (
    <DreamFeed
      locale={locale}
      key={free ? "free" : "quest"}
      onExplore={free ? undefined : () => setExploring(true)}
      round={free ? 0 : target.round}
      freeUserId={free ? userId : undefined}
      initialState={exploring ? undefined : state}
      challengeId={free ? null : target.challengeId}
      mapOnly={!free && target.status === "claim"}
      mapStatus={free ? undefined : target.status}
      onAnswered={() => window.dispatchEvent(new CustomEvent("oa:life-choices-answered"))}
      onDone={close}
      onClose={close}
    />
  );
}

function smallWishToForm(wish: SmallWish, locale: AppLocale): FormState {
  const description = `${smallWishText(wish.description, locale)}\n\n${smallWishText(wish.fulfil, locale)}`;
  return {
    title: smallWishText(wish.title, locale),
    description,
    category: wish.category,
    imageUrl: wish.imageUrl,
    targetAmount: wish.price > 0 ? String(wish.price) : "",
    targetCurrency: "USD",
    difficultyLevel: String(Math.max(1, wishLevelForPrice(wish.price))),
    publishToFeed: false,
    visibility: "private",
    sourceRecommendedWishId: null
  };
}

/** Price -> level and what it means at the person's Core now (one year of income for a significant goal). */
function WishPriceNote({ price, currency }: { price: number | null; currency: string }) {
  const { core, locale, t } = useUserContext();
  if (currency !== "USD") return null;
  const balance = Math.max(0, core?.balance ?? 0);
  const summary = summarizeWishPrice(price, balance);
  if (summary.size === "free") return <p className="wish-price-note">{t("wishes.price.free")}</p>;
  const values = {
    core: formatRoundedMoney(summary.coreNeeded, locale),
    level: summary.level,
    year: formatRoundedMoney(summary.yearIncome, locale),
    month: formatRoundedMoney(summary.monthIncome, locale)
  };
  return (
    <p className="wish-price-note">
      {t("wishes.price.rule", values)} {t(`wishes.price.size.${summary.size}`, values)}
    </p>
  );
}

function WishSection({
  children,
  emptyText,
  id,
  itemsCount,
  label
}: {
  children: ReactNode;
  emptyText: string;
  id: string;
  itemsCount: number;
  label: string;
}) {
  return (
    <section aria-label={label} className="wish-section" id={id}>
      {itemsCount === 0 ? <div className="wish-empty">{emptyText}</div> : null}
      <div className="wish-grid">{children}</div>
    </section>
  );
}

function WishTile({ badge, imageUrl, onClick, primary = false, title }: { badge?: string; imageUrl: string | null; onClick: () => void; primary?: boolean; title: string }) {
  return (
    <button className="wish-photo" type="button" onClick={onClick}>
      <span className="wish-photo-frame">
        {imageUrl ? <SafeImage fallback={<span className="wish-tile-placeholder">OA</span>} loading="lazy" src={imageUrl} /> : <span className="wish-tile-placeholder">OA</span>}
        {badge || primary ? <em>{primary ? "★ " : ""}{badge}</em> : null}
      </span>
      <span className="wish-caption">{title}</span>
    </button>
  );
}

function WishState({ title, description }: { title: string; description: string }) {
  return (
    <div className="wish-offline-state">
      <div className="wish-offline-icon">OA</div>
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  );
}

function WishCompletionModal({
  displayName,
  onClose,
  onComplete,
  wish
}: {
  displayName: string;
  onClose: () => void;
  onComplete: (publishToFeed: boolean, story: string) => Promise<void>;
  wish: Wish;
}) {
  const { t } = useUserContext();
  const [error, setError] = useState<string | null>(null);
  const [story, setStory] = useState("");
  const [savingAction, setSavingAction] = useState<"publish" | "only" | null>(null);

  async function handleComplete(publishToFeed: boolean) {
    setSavingAction(publishToFeed ? "publish" : "only");
    setError(null);
    try {
      await onComplete(publishToFeed, story);
    } catch (completeError) {
      setError(completeError instanceof Error ? completeError.message : t("wishes.error"));
      setSavingAction(null);
    }
  }

  return (
    <Sheet bare className="small wish-completion-modal" ariaLabel={t("wishes.completionPrompt.title")} onClose={() => { if (savingAction === null) onClose(); }}>
        <button className="modal-close" type="button" aria-label={t("app.common.close")} disabled={savingAction !== null} onClick={onClose}>
          <X size={18} />
        </button>
        <span className="wish-completion-icon"><Check size={30} /></span>
        <h2>{t("wishes.completionPrompt.title")}</h2>
        <p>{t("wishes.completionPrompt.description", { name: displayName, title: wish.title })}</p>
        <small>{t("wishes.completionPrompt.visibility")}</small>
        {/* The author's own words next to the system numbers: the base of "growth stories" (/stories). */}
        <label className="finance-field wish-completion-story">
          <span>{t("wishes.completionPrompt.storyLabel")}</span>
          <textarea value={story} maxLength={WISH_COMPLETION_STORY_MAX} placeholder={t("wishes.completionPrompt.storyPlaceholder")} disabled={savingAction !== null} onChange={(event) => setStory(event.target.value)} />
        </label>
        {error ? <p className="finance-error inline">{error}</p> : null}
        <div className="wish-completion-actions">
          <button className="task-done-primary-button" type="button" disabled={savingAction !== null} onClick={() => void handleComplete(true)}>
            <Send size={16} />
            {savingAction === "publish" ? t("wishes.saving") : t("wishes.completeAndPublish")}
          </button>
          <button className="secondary-button" type="button" disabled={savingAction !== null} onClick={() => void handleComplete(false)}>
            {savingAction === "only" ? t("wishes.saving") : t("wishes.completeOnly")}
          </button>
        </div>
    </Sheet>
  );
}

function WishDetailModal({
  onArchive,
  onClose,
  onComplete,
  onDelete,
  onEdit,
  onPublish,
  onUseTemplate,
  onRestore,
  isPrimary,
  onMakePrimary,
  selectedWish,
  attachedContent
}: {
  selectedWish: SelectedWish;
  attachedContent: AttachedWishContent[];
  onArchive: (wish: Wish) => void;
  onClose: () => void;
  onComplete: (wish: Wish) => void;
  onDelete: (wish: Wish) => void;
  onEdit: (wish: Wish) => void;
  onPublish: (wish: Wish) => void;
  onUseTemplate: (wish: RecommendedWish) => void;
  onRestore: (wish: Wish) => void;
  isPrimary: boolean;
  onMakePrimary: (wish: Wish) => void;
}) {
  const { locale, t } = useUserContext();
  const isPersonal = selectedWish.type === "wish";
  const title = isPersonal ? selectedWish.wish.title : text(selectedWish.wish.title, locale);
  const description = isPersonal ? selectedWish.wish.description : text(selectedWish.wish.description, locale);
  const imageUrl = selectedWish.wish.image_url;
  const category = selectedWish.wish.category;
  const [stepsAdded, setStepsAdded] = useState(false);
  const [woopOpen, setWoopOpen] = useState(false);
  const [projectReviewOpen, setProjectReviewOpen] = useState(false);
  const detailPrice = isPersonal
    ? selectedWish.wish.target_amount
    : selectedWish.wish.estimated_cost ? Number(estimatedCostToAmount(selectedWish.wish.estimated_cost)) || null : null;
  const detailCurrency = isPersonal ? selectedWish.wish.target_currency : "USD";

  /** Accepted steps toward the wish become one ordinary local task for today. */
  async function addWishSteps(steps: string[]) {
    await saveTask({
      id: crypto.randomUUID(),
      title: t("wishes.stepsTaskTitle", { title }),
      description: "",
      subtasks: steps,
      schedule: { type: "once", date: todayKey() },
      syncStatus: "local"
    });
    setStepsAdded(true);
    playUiSound("action");
  }

  return (
    <Sheet bare fullscreen className="wish-modal" ariaLabel={title} onClose={onClose}>
        <div className="modal-header">
          <button className="text-button" type="button" onClick={onClose}>{t("app.common.close")}</button>
          <h2>{title}</h2>
          <span />
        </div>
        {imageUrl ? (
          <SafeImage
            className="wish-modal-image"
            fallback={<div className="wish-modal-placeholder">OA{isPersonal ? <small className="wish-image-broken">{t("wishes.imageBroken")}</small> : null}</div>}
            src={imageUrl}
          />
        ) : <div className="wish-modal-placeholder">OA</div>}
        <div className="wish-modal-body">
          {category ? <strong>{category}</strong> : null}
          {description ? <p>{description}</p> : null}
          {isPersonal && attachedContent.length ? <section className="wish-attached-content" aria-label={t("social.share.saved")}>
            {attachedContent.map((item) => <article className="wish-attached-content-card" key={item.postId}>
              {item.thumbnailUrl ? <ProtectedImage src={item.thumbnailUrl} alt="" /> : null}
              <div><strong>{item.title || item.sourceTitle || item.provider}</strong>
                {item.description ? <p>{item.description}</p> : null}
                <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{t("social.share.sourceLink")}</a>
              </div>
            </article>)}
          </section> : null}
          <div className="wish-meta">
            {isPersonal && selectedWish.wish.target_amount ? <span>{formatAmount(selectedWish.wish.target_amount, selectedWish.wish.target_currency, locale)}</span> : null}
            {!isPersonal && selectedWish.wish.estimated_cost ? <span>{formatRoundedMoney(Number(estimatedCostToAmount(selectedWish.wish.estimated_cost)), locale)}</span> : null}
            <span>{t("wishes.level", { level: detailPrice && detailCurrency === "USD" ? wishLevelForPrice(detailPrice) : selectedWish.wish.difficulty_level })}</span>
            {isPersonal ? <span>{visibilityLabel(selectedWish.wish.visibility, t)}</span> : null}
          </div>
          <WishPriceNote price={detailPrice} currency={detailCurrency} />
          {isPersonal && selectedWish.wish.status === "active" ? (
            stepsAdded
              ? <p className="wish-steps-added" role="status">{t("home.help.taskAdded")}</p>
              : <>
                {isProjectWish(title) ? (
                  <button className="task-done-primary-button wish-woop-button" type="button" onClick={() => setProjectReviewOpen(true)}>
                    <Sparkles size={16} />
                    {t("projectReview.open")}
                  </button>
                ) : null}
                <button className="secondary-button wish-woop-button" type="button" onClick={() => setWoopOpen(true)}>
                  <Target size={16} />
                  {t("woop.start")}
                </button>
                <TaskStepSuggester title={title} description={description ?? ""} existingSteps={[]} onAccept={addWishSteps} />
              </>
          ) : null}
          {projectReviewOpen && isPersonal ? (
            <ProjectReviewSheet wishId={selectedWish.wish.id} wishTitle={title} onClose={() => setProjectReviewOpen(false)} />
          ) : null}
          {woopOpen && isPersonal ? (
            <WishWoopSheet wishId={selectedWish.wish.id} wishTitle={title} onClose={() => setWoopOpen(false)} onSaved={() => { setWoopOpen(false); setStepsAdded(true); }} />
          ) : null}
          {isPersonal ? (
            <div className="wish-detail-actions">
              {selectedWish.wish.status === "active" ? (
                <>
                  {!isPrimary ? <p className="wish-primary-hint">{t("wishes.primaryHint")}</p> : null}
                  <button className="task-done-primary-button" type="button" onClick={() => onMakePrimary(selectedWish.wish)}>
                    <Target size={16} />
                    {isPrimary ? t("journey.continueWish") : t("wishes.makeNearest")}
                  </button>
                </>
              ) : null}
              <button className="secondary-button" type="button" onClick={() => onEdit(selectedWish.wish)}>
                <Pencil size={16} />
                {t("app.common.edit")}
              </button>
              {selectedWish.wish.status === "completed" || selectedWish.wish.status === "archived" ? (
                <button className="secondary-button" type="button" onClick={() => onRestore(selectedWish.wish)}>
                  <Plus size={16} />
                  {t("wishes.restore")}
                </button>
              ) : (
                <button className="secondary-button" type="button" onClick={() => onComplete(selectedWish.wish)}>
                  <Check size={16} />
                  {t("wishes.complete")}
                </button>
              )}
              {selectedWish.wish.status !== "archived" ? (
                <button className="secondary-button" type="button" onClick={() => onArchive(selectedWish.wish)}>
                  <Archive size={16} />
                  {t("wishes.archiveAction")}
                </button>
              ) : null}
              {selectedWish.wish.visibility === "public" && selectedWish.wish.status !== "archived" ? (
                <button className="secondary-button" type="button" onClick={() => onPublish(selectedWish.wish)}>
                  <Send size={16} />
                  {t("social.feed.publish")}
                </button>
              ) : null}
              <button className="danger-button" type="button" onClick={() => onDelete(selectedWish.wish)}>
                <Trash2 size={16} />
                {t("app.common.delete")}
              </button>
            </div>
          ) : (
            <button className="task-done-primary-button" type="button" onClick={() => onUseTemplate(selectedWish.wish)}>
              <Plus size={16} />
              {t("wishes.addToMine")}
            </button>
          )}
        </div>
    </Sheet>
  );
}

function WishFormModal({
  initialState,
  onClose,
  onSave,
  title
}: {
  initialState: FormState;
  onClose: () => void;
  onSave: (values: FormState) => Promise<void>;
  title: string;
}) {
  const { t } = useUserContext();
  const [form, setForm] = useState<FormState>(initialState);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const url = await uploadWishPhoto(file);
      setForm((current) => ({ ...current, imageUrl: url }));
    } catch (uploadFailure) {
      const code = uploadFailure instanceof Error ? uploadFailure.message : "";
      setUploadError(
        code === "daily_limit" ? t("wishes.photo.dailyLimit", { count: WISH_IMAGES_PER_DAY })
          : code === "total_limit" ? t("wishes.photo.totalLimit", { count: WISH_IMAGES_TOTAL })
            : code === "not_configured" ? t("wishes.photo.unavailable")
              : t("wishes.photo.failed")
      );
    } finally {
      setUploading(false);
      if (photoRef.current) photoRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.title.trim()) {
      setError(t("wishes.titleRequired"));
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave(form);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t("wishes.error"));
    } finally {
      setIsSaving(false);
    }
  }

  function updateField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <Sheet as="form" bare fullscreen className="wish-form-modal" ariaLabel={title} onSubmit={handleSubmit} onClose={onClose}>
        <div className="modal-header">
          <button className="text-button" type="button" onClick={onClose}>{t("app.common.cancel")}</button>
          <h2>{title}</h2>
          <button className="text-button primary" type="submit" disabled={isSaving}>{isSaving ? t("wishes.saving") : t("app.common.done")}</button>
        </div>
        <div className="wish-form-grid">
          <label className="finance-field">
            <span>{t("wishes.titleLabel")}</span>
            <input value={form.title} placeholder={t("wishes.titlePlaceholder")} onChange={(event) => updateField("title", event.target.value)} />
          </label>
          <label className="finance-field">
            <span>{t("wishes.descriptionLabel")}</span>
            <textarea value={form.description} placeholder={t("wishes.descriptionPlaceholder")} onChange={(event) => updateField("description", event.target.value)} />
          </label>
          <div className="term-row">
            <label className="finance-field">
              <span>{t("wishes.categoryLabel")}</span>
              <input value={form.category} placeholder={t("wishes.categoryPlaceholder")} onChange={(event) => updateField("category", event.target.value)} />
            </label>
            <label className="finance-field">
              <span>{t("wishes.imageUrlLabel")} <MediaUrlHelp t={t} /></span>
              <input value={form.imageUrl} placeholder={t("wishes.imageUrlPlaceholder")} onChange={(event) => updateField("imageUrl", event.target.value)} />
            </label>
          </div>
          <div className="wish-photo-actions">
            <button className="wish-photo-button" type="button" disabled={uploading} onClick={() => photoRef.current?.click()}>
              <ImagePlus size={17} aria-hidden="true" /> {uploading ? t("wishes.photo.uploading") : t("wishes.photo.upload")}
            </button>
            {form.imageUrl ? <button className="text-button" type="button" onClick={() => updateField("imageUrl", "")}>{t("wishes.photo.remove")}</button> : null}
            <input ref={photoRef} type="file" accept="image/*" hidden onChange={(event) => void uploadPhoto(event.target.files?.[0])} />
          </div>
          {uploadError ? <p className="finance-error inline">{uploadError}</p> : null}
          {form.imageUrl ? <img className="wish-form-preview" alt="" src={form.imageUrl} /> : null}
          <div className="term-row">
            <label className="finance-field">
              <span>{t("wishes.targetAmountLabel")}</span>
              <input inputMode="decimal" value={form.targetAmount} onChange={(event) => updateField("targetAmount", event.target.value)} />
            </label>
            <label className="finance-field">
              <span>{t("wishes.targetCurrencyLabel")}</span>
              <input value={form.targetCurrency} onChange={(event) => updateField("targetCurrency", event.target.value.toUpperCase())} />
            </label>
          </div>
          <div className="term-row">
            <label className="finance-field">
              <span>{t("wishes.difficultyLabel")}</span>
              {Number(form.targetAmount) > 0 && form.targetCurrency === "USD"
                ? <input readOnly aria-describedby="wish-level-auto" value={String(wishLevelForPrice(Number(form.targetAmount)))} />
                : <input inputMode="numeric" value={form.difficultyLevel} onChange={(event) => updateField("difficultyLevel", event.target.value)} />}
            </label>
            <label className="finance-field">
              <span>{t("wishes.visibilityLabel")}</span>
              <select value={form.visibility} onChange={(event) => updateField("visibility", event.target.value as WishVisibility)}>
                <option value="private">{t("wishes.visibility.private")}</option>
                <option value="public">{t("wishes.visibility.public")}</option>
                <option value="team">{t("wishes.visibility.team")}</option>
                <option value="contacts">{t("wishes.visibility.contacts")}</option>
              </select>
            </label>
          </div>
          {Number(form.targetAmount) > 0 && form.targetCurrency === "USD" ? <p className="wish-price-note" id="wish-level-auto">{t("wishes.price.formHint")}</p> : null}
          {form.visibility === "public" ? (
            <label className="wish-publish-toggle">
              <input type="checkbox" checked={form.publishToFeed} onChange={(event) => updateField("publishToFeed", event.target.checked)} />
              <span>{t("wishes.publishToFeed")}</span>
            </label>
          ) : null}
          {error ? <p className="finance-error inline">{error}</p> : null}
        </div>
    </Sheet>
  );
}

async function getAccessToken(): Promise<string | null> {
  const supabase = getBrowserSupabaseClient();
  const {
    data: { session },
    error
  } = await supabase.auth.getSession();

  if (error) throw error;
  return session?.access_token ?? null;
}

function formToPayload(form: FormState) {
  return {
    title: form.title,
    description: form.description,
    category: form.category,
    imageUrl: form.imageUrl,
    targetAmount: form.targetAmount,
    targetCurrency: form.targetCurrency,
    difficultyLevel: form.difficultyLevel,
    visibility: form.visibility,
    publishToFeed: form.visibility === "public" && form.publishToFeed,
    sourceRecommendedWishId: form.sourceRecommendedWishId
  };
}

function wishToForm(wish: Wish): FormState {
  return {
    title: wish.title,
    description: wish.description,
    category: wish.category ?? "",
    imageUrl: wish.image_url ?? "",
    targetAmount: wish.target_amount === null ? "" : String(wish.target_amount),
    targetCurrency: wish.target_currency,
    difficultyLevel: String(wish.difficulty_level),
    publishToFeed: false,
    visibility: wish.visibility,
    sourceRecommendedWishId: wish.source_recommended_wish_id
  };
}

function recommendedToForm(wish: RecommendedWish, locale: AppLocale): FormState {
  return {
    title: text(wish.title, locale),
    description: text(wish.description, locale),
    category: wish.category ?? "",
    imageUrl: wish.image_url ?? "",
    targetAmount: estimatedCostToAmount(wish.estimated_cost),
    targetCurrency: "USD",
    difficultyLevel: String(wish.difficulty_level),
    publishToFeed: false,
    visibility: "private",
    sourceRecommendedWishId: wish.id
  };
}

function estimatedCostToAmount(value: string | null): string {
  if (!value) return "";

  const normalized = value.replace(/\s/g, "").replace(/[^\d.,]/g, "");
  if (!normalized) return "";

  const lastSeparator = Math.max(normalized.lastIndexOf(","), normalized.lastIndexOf("."));
  const fractionalPart = lastSeparator >= 0 ? normalized.slice(lastSeparator + 1) : "";
  const hasBothSeparators = normalized.includes(",") && normalized.includes(".");
  const isGroupedInteger = /^\d{1,3}(?:[.,]\d{3})+$/.test(normalized);
  const isDecimal = lastSeparator >= 0
    && fractionalPart.length >= 1
    && fractionalPart.length <= 2
    && (hasBothSeparators || !isGroupedInteger);

  if (isDecimal) {
    const wholePart = normalized.slice(0, lastSeparator).replace(/[.,]/g, "");
    return `${wholePart}.${fractionalPart}`;
  }

  if (isGroupedInteger) return normalized.replace(/[.,]/g, "");
  return /^\d+$/.test(normalized) ? normalized : "";
}

function text(value: LocaleText, locale: AppLocale): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, Json | undefined>;
    const localized = record[locale];
    const english = record.en;
    if (typeof localized === "string") return localized;
    if (typeof english === "string") return english;
  }

  return "";
}

function formatAmount(amount: number, currency: string, locale: AppLocale): string {
  if (currency === "USD") return formatRoundedMoney(amount, locale);
  return `${amount.toLocaleString(locale === "ru" ? "ru-RU" : "en-US", { maximumFractionDigits: 2 })} ${currency}`;
}

function visibilityLabel(visibility: WishVisibility, t: ReturnType<typeof useUserContext>["t"]): string {
  if (visibility === "public") return t("wishes.visibility.public");
  if (visibility === "team") return t("wishes.visibility.team");
  if (visibility === "contacts") return t("wishes.visibility.contacts");
  return t("wishes.visibility.private");
}

function profileDisplayName(profile: ReturnType<typeof useUserContext>["profile"], fallback: string): string {
  return profile?.display_name?.trim()
    || profile?.username?.trim()
    || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim()
    || fallback;
}
