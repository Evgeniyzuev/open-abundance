"use client";

import Image from "next/image";
import Link from "next/link";
import ProtectedImage from "@/components/ProtectedImage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, ChevronRight, CircleHelp, Mic, Square, Plus, Send, Settings2, Sparkles, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import AlinaPortrait from "@/components/AlinaPortrait";
import { useNovaVoice } from "@/components/useNovaVoice";
import Nova3D from "@/components/Nova3D";
import NovaPortrait from "@/components/NovaPortrait";
import { DEFAULT_CHARACTER, CHARACTER_STORAGE_KEY, CHARACTER_UI, OWN_FIELD_MAX, OWN_LOOKS, OWN_NAME_MAX, characterView, emotionForReply, lookLabel, parseCharacterChoice, portraitFor, type PortraitEmotion, type CharacterChoice, type CharacterKey, type OwnCharacter } from "@/lib/novaCharacters";
import {
  NOVA_NAME,
  SUGGESTED_PROMPTS,
  type AiPrompt,
  type AiPromptCategory
} from "@/lib/ai/clientContent";
import {
  consumeLocalMessage,
  refundLocalMessage,
  clearMemory,
  deleteChat,
  getDraftChat,
  getMemoryItems,
  getMemorySettings,
  getLocalQuota,
  getSavedChats,
  saveMemoryItem,
  setMemoryEnabled,
  setContextShare,
  deleteMemoryItem,
  saveChat,
  type AiLocalChat,
  type AiMemoryItem,
  type AiLocalMessage,
  type LocalQuota
} from "@/lib/ai/localChatStore";
import { trackClientEvent } from "@/lib/clientAnalytics";
import { keepNova3d, nova3dChoice, skipNova3d } from "@/lib/nova3dDevice";
import { AI_CONTEXT_SHARE_KEYS, buildSharedContextLines, DEFAULT_AI_CONTEXT_SHARE, type AiContextShare } from "@/lib/ai/contextShare";
import { getLists, getNotes } from "@/lib/notesStore";
import { todayKey } from "@/lib/taskSchedule";
import { getTaskCompletions, getTasks } from "@/lib/tasksStore";
import { plainChatText } from "@/lib/ai/plainText";
import { isSeriousQuestion } from "@/lib/ai/seriousness";
import type { MessageKey } from "@/lib/i18n";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { getSoundsEnabled, playUiSound, setSoundsEnabled } from "@/lib/ui/sound";
import { readPrimaryWish } from "@/lib/wishJourney";
import { currentAiPreferenceKeys, recordAiFeedback, removeAiFeedback } from "@/lib/aiPreferencesStore";
import type { AppLocale } from "@/lib/locales";

type ChatMessage = AiLocalMessage;

type AiChatAppProps = {
  active: boolean;
  contentPostId?: string | null;
  contentPostNonce?: number;
  /** A prepared message to put into the input (from a note's "support" or "discuss"). */
  prompt?: { text: string; nonce: number } | null;
};

type PendingChatAction =
  | { type: "new" }
  | { type: "open"; chat: AiLocalChat };

const PROMPT_CATEGORIES: AiPromptCategory[] = ["mechanics", "route", "ai", "trust"];

type AiSettingsModel = {
  id: string;
  key: string;
  titleKey: string;
};

type AiChatSettings = {
  routeMode: "system" | "byok";
  modelId: string;
  connection: {
    maskedKey: string;
    status: "active" | "invalid" | "revoked";
  } | null;
  encryptionConfigured: boolean;
  models: AiSettingsModel[];
};

export default function AiChatApp({ active, contentPostId = null, contentPostNonce = 0, prompt = null }: AiChatAppProps) {
  const { core, locale, profile, t, user, wallet } = useUserContext();
  const userId = user?.id ?? null;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeChat, setActiveChat] = useState<AiLocalChat | null>(null);
  const [savedChats, setSavedChats] = useState<AiLocalChat[]>([]);
  const [quota, setQuota] = useState<LocalQuota | null>(null);
  const [input, setInput] = useState("");
  const [selectedContentId, setSelectedContentId] = useState<string | null>(contentPostId);
  const [sharedContent, setSharedContent] = useState<{ title: string; body: string; sourceUrl: string; thumbnailUrl: string | null } | null>(null);
  const [sharedContentLoading, setSharedContentLoading] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [isDeep, setIsDeep] = useState(false);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isSavingChat, setIsSavingChat] = useState(false);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [view, setView] = useState<"home" | "list" | "chat">("home");
  const [query, setQuery] = useState("");
  const screenRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const sceneRef = useRef<HTMLDialogElement>(null);
  const sceneLog = useRef<HTMLDivElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiChatSettings | null>(null);
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingChatAction | null>(null);
  const [suggestedPrompts, setSuggestedPrompts] = useState<AiPrompt[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [memoryItems, setMemoryItems] = useState<AiMemoryItem[]>([]);
  const [activeWishTitles, setActiveWishTitles] = useState<string[]>([]);
  const [memoryEnabled, setMemoryEnabledState] = useState(true);
  const [contextShare, setContextShareState] = useState<AiContextShare>(DEFAULT_AI_CONTEXT_SHARE);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memoryCandidate, setMemoryCandidate] = useState<string | null>(null);
  const [soundsOn, setSoundsOn] = useState(false);
  const [character, setCharacter] = useState<CharacterChoice>(DEFAULT_CHARACTER);
  const [ownDraft, setOwnDraft] = useState<OwnCharacter>({ name: "", temper: "", behaviour: "", manners: "", habits: "", look: "nova" });
  const characterRef = useRef<CharacterChoice>(DEFAULT_CHARACTER);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const lastDeepRef = useRef(false);
  const followupAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => followupAbortRef.current?.abort(), []);

  useEffect(() => {
    setSelectedContentId(contentPostId);
    if (contentPostId) setView("chat");
    if (!contentPostId) { setSharedContent(null); return; }
    let cancelled = false;
    setSharedContentLoading(true);
    setSharedContent(null);
    void (async () => {
      try {
        const { data } = await getBrowserSupabaseClient().auth.getSession();
        const headers: Record<string, string> = {};
        if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
        const response = await fetch(`/api/social/content/${contentPostId}`, { headers, cache: "no-store" });
        if (!response.ok) throw new Error("Content unavailable");
        const payload = await response.json() as { post?: { title?: string | null; body?: string | null; externalLinks?: Array<{ title?: string | null; external_url?: string; thumbnail_url?: string | null }> } };
        const source = payload.post?.externalLinks?.[0];
        if (!source?.external_url) throw new Error("Content unavailable");
        if (!cancelled) setSharedContent({ title: payload.post?.title || source.title || source.external_url, body: payload.post?.body ?? "", sourceUrl: source.external_url, thumbnailUrl: source.thumbnail_url ?? null });
      } catch {
        if (!cancelled) setSharedContent(null);
      } finally { if (!cancelled) setSharedContentLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [contentPostId, contentPostNonce]);

  const suggestions = SUGGESTED_PROMPTS[locale] ?? SUGGESTED_PROMPTS.en;
  // Keep the compact starting set available for accessibility/analytics without
  // rendering prompt chips in the empty state. The Questions button owns them.
  const quickActions = suggestions;
  const novaName = NOVA_NAME[locale] ?? NOVA_NAME.en;
  const persona = characterView(character, locale);
  const personaUi = CHARACTER_UI[locale === "ru" ? "ru" : "en"];
  const shownName = persona.isNova ? novaName : persona.name || personaUi.own;
  const portrait = portraitFor(character);
  const lastAssistant = useMemo(() => [...messages].reverse().find((message) => message.role === "assistant")?.content ?? "", [messages]);
  const [portraitEmotion, setPortraitEmotion] = useState<PortraitEmotion>("calm");
  // 3D Nova (VRM; Riya for everyone signed in) opens first on strong devices; the 3D/2D button's pick is kept on the
  // device. Weak phones, and for a week a phone where 3D failed or the tab died loading it, get the drawn portrait.
  const [prefer3d, setNova3d] = useState(false);
  const nova3d = prefer3d && Boolean(portrait);
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const choice = nova3dChoice();
    setNova3d(choice.on);
    if (choice.why === "crash") void trackClientEvent("nova3d_crash_guard", {});
  }, []);
  const toggleNova3d = useCallback((next: boolean) => {
    setNova3d(next);
    keepNova3d(next);
    void trackClientEvent("nova3d_toggle", { to: next ? "3d" : "2d" });
  }, []);
  const failNova3d = useCallback(() => {
    setNova3d(false);
    skipNova3d();
  }, []);
  const hasFace = Boolean(portrait) || nova3d;
  const voice = useNovaVoice(active && expanded && !isLoading && !isRestoring, locale, setInput);
  const speaking = voice.mode === "speaking";
  const playing = speaking || voice.mode === "waiting";
  const listening = voice.mode === "listening";
  // The face follows the tone of the finished answer; laughter and surprise settle into a smile after a few seconds.
  useEffect(() => {
    if (!hasFace) return;
    if (isLoading) { setPortraitEmotion("calm"); return; }
    const next = lastAssistant ? emotionForReply(lastAssistant) : "smile";
    setPortraitEmotion(next);
    if (next !== "laugh" && next !== "wow") return;
    const timer = window.setTimeout(() => setPortraitEmotion("smile"), 4_000);
    return () => window.clearTimeout(timer);
  }, [hasFace, isLoading, lastAssistant]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CHARACTER_STORAGE_KEY);
      if (!raw) return;
      const stored = JSON.parse(raw) as { key?: unknown; own?: unknown };
      const parsed = parseCharacterChoice(stored);
      setCharacter(parsed);
      characterRef.current = parsed;
      const draft = parseCharacterChoice({ key: "own", own: stored.own });
      if (draft.own) setOwnDraft(draft.own);
    } catch { /* storage unavailable: stay with Nova */ }
  }, []);

  const saveCharacter = useCallback((next: CharacterChoice, draft: OwnCharacter) => {
    setCharacter(next);
    characterRef.current = next;
    try { window.localStorage.setItem(CHARACTER_STORAGE_KEY, JSON.stringify({ key: next.key, own: draft })); } catch { /* ignore */ }
  }, []);

  const pickCharacter = useCallback((key: CharacterKey) => {
    if (key === "own") {
      const draft = { ...ownDraft, name: ownDraft.name || (locale === "ru" ? "Мой герой" : "My hero") };
      setOwnDraft(draft);
      requestAnimationFrame(() => editor.current?.scrollIntoView({ block: "nearest" }));
      saveCharacter(parseCharacterChoice({ key: "own", own: draft }), draft);
      return;
    }
    saveCharacter({ key }, ownDraft);
    setSettingsOpen(false);
  }, [locale, ownDraft, saveCharacter]);

  const editOwn = useCallback((field: keyof OwnCharacter, value: string) => {
    const draft = { ...ownDraft, [field]: value } as OwnCharacter;
    setOwnDraft(draft);
    const parsed = parseCharacterChoice({ key: "own", own: draft });
    saveCharacter(parsed.key === "own" ? parsed : { key: "own", own: { ...draft, name: draft.name } }, draft);
  }, [ownDraft, saveCharacter]);
  const persistableMessages = useMemo(() => messages.filter((message) => message.content.trim() && !message.failed), [messages]);
  const isByok = aiSettings?.routeMode === "byok";
  const quotaBlocked = !isByok && Boolean(quota && (quota.dayRemaining <= 0 || quota.monthRemaining <= 0));
  const groupedSuggestions = useMemo(
    () => PROMPT_CATEGORIES.map((category) => ({
      category,
      prompts: suggestions.filter((prompt) => prompt.category === category)
    })),
    [suggestions]
  );

  useEffect(() => {
    if (expanded) {
      const log = sceneLog.current;
      if (log) log.scrollTop = log.scrollHeight;
      return;
    }
    if (active && view === "chat") messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active, messages, view, expanded]);

  useEffect(() => {
    if (active && (view !== "chat" || !messagesEndRef.current)) screenRef.current?.scrollIntoView({ block: "start" });
  }, [active, view]);

  useEffect(() => {
    let cancelled = false;
    abortRef.current?.abort();
    inFlightRef.current = false;
    setIsLoading(false);
    setIsRestoring(true);
    setSavedChats([]);
    setActiveChat(null);
    setMessages([]);
    setQuery("");
    setInput("");
    setActiveWishTitles([]);
    setPendingAction(null);

    if (!userId) {
      setQuota(null);
      setMemoryItems([]);
      setActiveWishTitles([]);
      setMemoryEnabledState(true);
      setIsRestoring(false);
      return () => {
        cancelled = true;
      };
    }

    setSoundsOn(getSoundsEnabled());

    void loadAiWishContext(userId)
      .then((nextWishes) => { if (!cancelled) setActiveWishTitles(nextWishes); })
      .catch(() => { if (!cancelled) setActiveWishTitles([]); });

    void Promise.all([getDraftChat(userId), getSavedChats(userId), getLocalQuota(userId), getMemoryItems(userId), getMemorySettings(userId)])
      .then(([draft, saved, nextQuota, nextMemory, nextMemorySettings]) => {
        if (cancelled) return;
        setActiveChat(draft);
        setMessages(draft?.messages ?? []);
        setSavedChats(saved);
        setQuota(nextQuota);
        setMemoryItems(nextMemory);
        setMemoryEnabledState(nextMemorySettings.enabled);
        setContextShareState(nextMemorySettings.share ?? DEFAULT_AI_CONTEXT_SHARE);
      })
      .catch((error) => {
        if (!cancelled) console.warn("AI local chat restore failed.", error);
      })
      .finally(() => {
        if (!cancelled) setIsRestoring(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    setAiSettings(null);
    setSettingsError(null);
    setOpenrouterKey("");
    setPrivacyAcknowledged(false);

    if (!userId) return () => {
      cancelled = true;
    };

    void loadAiSettings()
      .then((nextSettings) => {
        if (!cancelled && nextSettings) setAiSettings(nextSettings);
      })
      .catch((error) => {
        if (!cancelled) console.warn("AI settings restore failed.", error);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || isRestoring || !activeChat || !persistableMessages.length) return;

    const timeoutId = window.setTimeout(() => {
      const nextChat: AiLocalChat = {
        ...activeChat,
        userId,
        title: getChatTitle(persistableMessages, locale),
        messages: persistableMessages,
        updatedAt: new Date().toISOString()
      };

      void saveChat(nextChat)
        .then(() => {
          if (nextChat.status === "saved") {
            setSavedChats((current) => upsertSavedChat(current, nextChat));
          }
        })
        .catch((error) => console.warn("AI local chat save failed.", error));
    }, 350);

    return () => window.clearTimeout(timeoutId);
  }, [activeChat, isRestoring, locale, persistableMessages, userId]);

  // "Inbox from Nova": personal messages written for this person are added to the chat as Nova's messages,
  // saved on the device first and only then marked delivered (the server deletes them a day later).
  const messagesRef = useRef(messages);
  const activeChatRef = useRef(activeChat);
  useEffect(() => { messagesRef.current = messages; activeChatRef.current = activeChat; }, [messages, activeChat]);
  const inboxCheckedAtRef = useRef(0);
  useEffect(() => {
    if (!userId || isRestoring || !active || Date.now() - inboxCheckedAtRef.current < 60_000) return;
    inboxCheckedAtRef.current = Date.now();
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await getBrowserSupabaseClient().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        // Once saved on the device the message is shown and acknowledged even if this effect re-ran meanwhile.
        const response = await fetch("/api/nova/inbox", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json() as { messages?: Array<{ id: string; body: string }> };
        const known = new Set(messagesRef.current.map((message) => message.inboxId).filter(Boolean));
        const fresh: ChatMessage[] = (payload.messages ?? [])
          .filter((item) => item.id && item.body && !known.has(item.id))
          .map((item) => ({ role: "assistant", content: item.body, inboxId: item.id }));
        if (cancelled || fresh.length === 0) return;
        const chat = activeChatRef.current ?? createDraftChat(userId);
        const nextMessages = [...messagesRef.current.filter((message) => message.content.trim() && !message.failed), ...fresh];
        await saveChat({ ...chat, userId, title: getChatTitle(nextMessages, locale), messages: nextMessages, updatedAt: new Date().toISOString() });
        setActiveChat((current) => current ?? chat);
        setMessages((current) => [...current, ...fresh.filter((item) => !current.some((message) => message.inboxId === item.inboxId))]);
        await fetch("/api/nova/inbox", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ ids: fresh.map((item) => item.inboxId) })
        });
      } catch (error) {
        console.warn("Nova inbox check failed.", error);
      }
    })();
    return () => { cancelled = true; };
  }, [active, isRestoring, locale, userId]);

  const recordAiChallengeProgress = useCallback(async () => {
    try {
      const supabase = getBrowserSupabaseClient();
      const {
        data: { session }
      } = await supabase.auth.getSession();

      if (!session?.access_token) return;

      await fetch("/api/challenges/progress", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ verificationLogic: "ai_message_sent" })
      });
    } catch (progressError) {
      console.warn("AI challenge progress was not recorded.", progressError);
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string, opts?: { retry?: boolean; deep?: boolean }) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading || inFlightRef.current || isRestoring) return;
      setView("chat");
      inFlightRef.current = true;
      // A second look still running must not hold up the new question.
      followupAbortRef.current?.abort();
      setIsLoading(true);
      setSuggestedPrompts([]);
      // Nova always receives the short context (name, level, language, wishes, confirmed memory); see AI settings.
      const includeContext = Boolean(userId);

      try {
        // A deeper answer is only offered on the system route and costs two messages of the limit.
        const deep = Boolean(opts?.deep) && !isByok;
        lastDeepRef.current = deep;
        setIsDeep(deep);
        if (userId && !isByok) {
          let nextQuota = await consumeLocalMessage(userId);
          if (nextQuota.consumed && deep) {
            const second = await consumeLocalMessage(userId);
            if (!second.consumed) {
              await refundLocalMessage(userId);
              setQuota(second);
              return;
            }
            nextQuota = second;
          }
          setQuota(nextQuota);
          if (!nextQuota.consumed) return;
        }

        const userMsg: ChatMessage = { role: "user", content: trimmed };
        const aiMsg: ChatMessage = { role: "assistant", content: "" };
        const nextChat = activeChat ?? (userId ? createDraftChat(userId) : null);
        // A retry replaces the failed exchange: drop the error and the question it answered.
        const base = opts?.retry || opts?.deep ? dropLastExchange(messages) : messages;
        const allMsgs = mergeAdjacentAssistants([...base.filter((message) => message.content.trim() && !message.failed), userMsg]);
        const feedback = base
          .map((message, index) => message.role === "assistant" && message.rating ? { index, rating: message.rating } : null)
          .filter((item): item is { index: number; rating: 1 | 2 | 3 | 4 | 5 } => Boolean(item));

        if (userId && memoryEnabled) {
          const explicit = extractExplicitMemory(trimmed);
          if (explicit) {
            const now = new Date().toISOString();
            const item: AiMemoryItem = { id: `explicit:${userId}:${crypto.randomUUID()}`, userId, ...explicit, createdAt: now, updatedAt: now };
            void saveMemoryItem(item).then(() => setMemoryItems((current) => [item, ...current].slice(0, 40)));
          }
          const feeling = detectFeelingCandidate(trimmed);
          if (feeling) setMemoryCandidate(feeling);
        }

        if (nextChat) setActiveChat(nextChat);
        setMessages(opts?.retry || opts?.deep ? [...base, userMsg, aiMsg] : (prev) => [...prev.filter((message) => !message.failed), userMsg, aiMsg]);
        setAttempt(1);
        setInput("");

        abortRef.current = new AbortController();
        const signal = abortRef.current.signal;
        const supabase = getBrowserSupabaseClient();
        const {
          data: { session }
        } = await supabase.auth.getSession();
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
        const sharedLines = includeContext ? await loadSharedContextLines(contextShare, core?.balance ?? null, wallet?.balance ?? null) : [];
        const contextText = includeContext ? [buildAiContext(locale, profile, core?.level ?? null, userId, memoryEnabled ? memoryItems : [], activeWishTitles), ...sharedLines].filter(Boolean).join("\n") : undefined;
        const requestBody = JSON.stringify({
          messages: allMsgs.map((message) => ({ role: message.role, content: message.content })),
          locale,
          deep: deep || undefined,
          contentPostId: selectedContentId ?? undefined,
          feedback,
          preferences: currentAiPreferenceKeys(),
          context: contextText,
          character: characterRef.current.key === "nova" ? undefined : characterRef.current
        });

        // Up to three visible attempts: transient failures (network, a broken stream, providers down) are
        // retried after a short pause; quota, limit and key errors are shown at once, a retry cannot fix them.
        let acc = "";
        let failure: string | null = null;
        let failureText: string | null = null;
        let failureRetryable = true;
        for (let attempt = 1; attempt <= MAX_CHAT_ATTEMPTS; attempt += 1) {
          if (attempt > 1) {
            setAttempt(attempt);
            setMessages((current) => replaceLastAssistant(current, ""));
            await waitOrAbort(RETRY_DELAYS_MS[attempt - 2] ?? 3_000, signal);
          }
          acc = "";
          failure = null;
          failureText = null;
          try {
            const res = await fetch("/api/ai/chat", { method: "POST", headers, body: requestBody, signal });
            if (!res.ok) {
              const errorPayload = await res.json().catch(() => null) as { error?: string; code?: string; quota?: LocalQuota } | null;
              if (errorPayload?.quota) setQuota(errorPayload.quota);
              failure = errorPayload?.code ?? `http_${res.status}`;
              failureRetryable = res.status >= 500 || res.status === 409 || (errorPayload?.code ? RETRYABLE_CHAT_CODES.has(errorPayload.code) : false);
              const key = errorPayload?.code ? CHAT_ERROR_KEYS[errorPayload.code] : undefined;
              failureText = key ? t(key) : errorPayload?.error ?? null;
              if (failureRetryable && attempt < MAX_CHAT_ATTEMPTS) continue;
              break;
            }
            const reader = res.body?.getReader();
            if (!reader) throw new Error("No stream");
            const decoder = new TextDecoder();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              acc += decoder.decode(value, { stream: true });
              setMessages((current) => replaceLastAssistant(current, acc));
            }
            if (!acc.trim()) {
              failure = "empty_response";
              failureRetryable = true;
              if (attempt < MAX_CHAT_ATTEMPTS) continue;
            }
            break;
          } catch (error: unknown) {
            if (error instanceof DOMException && error.name === "AbortError") return;
            failure = acc ? "stream_broken" : "network_error";
            failureRetryable = true;
            if (attempt < MAX_CHAT_ATTEMPTS) continue;
            break;
          }
        }

        if (failure) {
          // Nothing was delivered: show the error (never saved, never sent back to the model) and give the message back.
          setMessages((current) => replaceLastAssistant(current, failureText ?? t("ai.chat.error"), failureRetryable ? "retry" : "final"));
          if (userId && !isByok) void (async () => { for (let index = 0; index < (deep ? 2 : 1); index += 1) await refundLocalMessage(userId); })().catch(() => undefined);
          void trackClientEvent("ai_chat_failed", { reason: failure, retryable: failureRetryable, attempts: MAX_CHAT_ATTEMPTS });
          return;
        }

        if (acc.trim()) void recordAiChallengeProgress();

        // A serious question gets a quiet second look a few seconds later (a larger model, at most three a day).
        // It adds a short note only when it has something to correct or add; "NOTHING" means silence.
        if (!deep && !opts?.retry && userId && !isByok && acc.trim() && isSeriousQuestion(trimmed) && followupAllowed(userId)) {
          const history = [...allMsgs, { role: "assistant" as const, content: acc }];
          const answer = acc;
          const controller = new AbortController();
          followupAbortRef.current = controller;
          void (async () => {
            try {
              await waitOrAbort(3_000, controller.signal);
              noteFollowup(userId);
              const res = await fetch("/api/ai/chat", {
                method: "POST",
                headers,
                signal: controller.signal,
                body: JSON.stringify({ mode: "followup", messages: history.map((message) => ({ role: message.role, content: message.content })), locale, context: contextText, character: characterRef.current.key === "nova" ? undefined : characterRef.current })
              });
              if (!res.ok) return;
              const note = (await res.text()).trim();
              if (note.length < 20 || /^NOTHING\b/i.test(note)) return;
              setMessages((current) => {
                const last = current.at(-1);
                return last?.role === "assistant" && last.content === answer && !last.failed ? [...current, { role: "assistant", content: note, followup: true }] : current;
              });
            } catch {
              // A background second look never shows an error.
            }
          })();
        }
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setMessages((current) => replaceLastAssistant(current, t("ai.chat.error"), "retry"));
      } finally {
        setAttempt(1);
        setIsDeep(false);
        setIsLoading(false);
        inFlightRef.current = false;
        abortRef.current = null;
      }
    },
    [activeChat, activeWishTitles, contextShare, core?.balance, core?.level, isByok, isLoading, isRestoring, locale, memoryEnabled, memoryItems, messages, profile, recordAiChallengeProgress, selectedContentId, t, userId, wallet?.balance]
  );

  const updateAiSettings = useCallback(async (routeMode: "system" | "byok", modelId = aiSettings?.modelId) => {
    if (!modelId || (routeMode === "byok" && aiSettings?.connection?.status !== "active")) return;
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      const accessToken = await getAiAccessToken();
      if (!accessToken) throw new Error("auth");
      const response = await fetch("/api/ai/settings", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ routeMode, modelId })
      });
      if (!response.ok) throw new Error("settings");
      setAiSettings(await response.json() as AiChatSettings);
    } catch (error) {
      console.warn("AI settings update failed.", error);
      setSettingsError(t("ai.openrouter.settings.saveError"));
    } finally {
      setIsSavingSettings(false);
    }
  }, [aiSettings?.connection?.status, aiSettings?.modelId, t]);

  const connectOpenRouter = useCallback(async () => {
    const key = openrouterKey.trim();
    if (!key || !privacyAcknowledged) return;
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      const accessToken = await getAiAccessToken();
      if (!accessToken) throw new Error("auth");
      const response = await fetch("/api/ai/openrouter/key", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: key, privacyAcknowledged })
      });
      if (!response.ok) throw new Error("connection");
      setAiSettings(await response.json() as AiChatSettings);
      setOpenrouterKey("");
      setPrivacyAcknowledged(false);
    } catch (error) {
      console.warn("OpenRouter connection failed.", error);
      setSettingsError(t("ai.openrouter.settings.saveError"));
    } finally {
      setIsSavingSettings(false);
    }
  }, [openrouterKey, privacyAcknowledged, t]);

  const disconnectOpenRouter = useCallback(async () => {
    setIsSavingSettings(true);
    setSettingsError(null);
    try {
      const accessToken = await getAiAccessToken();
      if (!accessToken) throw new Error("auth");
      const response = await fetch("/api/ai/openrouter/key", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error("connection");
      setAiSettings(await response.json() as AiChatSettings);
    } catch (error) {
      console.warn("OpenRouter disconnect failed.", error);
      setSettingsError(t("ai.openrouter.settings.saveError"));
    } finally {
      setIsSavingSettings(false);
    }
  }, [t]);

  const resetChat = useCallback(() => {
    setMessages([]);
    setInput("");
    setSuggestedPrompts([]);
    setSuggestionsLoading(false);
    setActiveChat(null);
    setQuestionsOpen(false);
    setView("chat");
    setSettingsOpen(false);
    setPendingAction(null);
  }, []);

  const completeOpenChat = useCallback((chat: AiLocalChat) => {
    setActiveChat(chat);
    setMessages(chat.messages);
    setInput("");
    setSuggestedPrompts([]);
    setSuggestionsLoading(false);
    setQuestionsOpen(false);
    setView("chat");
    setSettingsOpen(false);
  }, []);

  const requestChatTransition = useCallback(async (action: PendingChatAction) => {
    if (isLoading || isRestoring) return;
    if (input.trim() && !window.confirm(t("ai.chat.hub.discard"))) return;
    if (activeChat?.status === "draft" && persistableMessages.length) {
      setPendingAction(action);
      return;
    }

    if (userId && activeChat?.status === "saved" && persistableMessages.length) {
      const updatedChat: AiLocalChat = {
        ...activeChat,
        title: getChatTitle(persistableMessages, locale),
        messages: persistableMessages,
        updatedAt: new Date().toISOString()
      };
      try {
        await saveChat(updatedChat);
      } catch (error) {
        console.warn("AI local chat flush failed.", error);
        return;
      }
      setActiveChat(updatedChat);
      setSavedChats((current) => upsertSavedChat(current, updatedChat));
    }

    if (action.type === "new") resetChat();
    else completeOpenChat(action.chat);
  }, [activeChat, completeOpenChat, input, isLoading, isRestoring, locale, persistableMessages, resetChat, t, userId]);

  const resolvePendingAction = useCallback(async (saveDraft: boolean) => {
    if (!pendingAction) return;
    const action = pendingAction;
    setIsSavingChat(true);

    try {
      if (userId && activeChat && persistableMessages.length) {
        if (saveDraft) {
          const savedChat: AiLocalChat = {
            ...activeChat,
            status: "saved",
            title: getChatTitle(persistableMessages, locale),
            messages: persistableMessages,
            updatedAt: new Date().toISOString()
          };
          await saveChat(savedChat);
          setSavedChats((current) => upsertSavedChat(current, savedChat));
        } else {
          await deleteChat(activeChat.id, userId);
        }
      }

      setPendingAction(null);
      if (action.type === "new") resetChat();
      else completeOpenChat(action.chat);
    } catch (error) {
      console.warn("AI chat transition failed.", error);
    } finally {
      setIsSavingChat(false);
    }
  }, [activeChat, completeOpenChat, locale, pendingAction, persistableMessages, resetChat, userId]);

  const handleOpenSavedChat = useCallback((chat: AiLocalChat) => {
    requestChatTransition({ type: "open", chat });
  }, [requestChatTransition]);

  const handleDeleteSavedChat = useCallback(async (chat: AiLocalChat) => {
    if (!userId || !window.confirm(t("ai.chat.hub.delete"))) return;
    await deleteChat(chat.id, userId);
    setSavedChats((current) => current.filter((item) => item.id !== chat.id));
    if (activeChat?.id === chat.id) { resetChat(); setView("list"); }
  }, [activeChat?.id, resetChat, t, userId]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        void sendMessage(input);
      }
    },
    [input, sendMessage]
  );

  const quotaText = quota
    ? t("ai.chat.quota", { day: quota.dayRemaining, month: quota.monthRemaining })
    : null;

  const selectPrompt = useCallback((text: string) => {
    setView("chat");
    setSettingsOpen(false);
    setInput(text);
    setQuestionsOpen(false);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  useEffect(() => {
    if (prompt?.text) selectPrompt(prompt.text);
  }, [prompt?.nonce, prompt?.text, selectPrompt]);

  const openQuestions = useCallback(() => {
    const nextOpen = !questionsOpen;
    setQuestionsOpen(nextOpen);
    if (!nextOpen || suggestionsLoading || suggestedPrompts.length > 0) return;

    const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant" && message.content.trim() && !message.failed);
    if (!lastAssistant) return;
    const previousUserMessage = [...messages].reverse().find((message) => message.role === "user")?.content ?? "";
    setSuggestionsLoading(true);
    void loadSuggestedPrompts(lastAssistant.content, previousUserMessage, locale)
      .then(setSuggestedPrompts)
      .finally(() => setSuggestionsLoading(false));
  }, [locale, messages, questionsOpen, suggestedPrompts.length, suggestionsLoading]);

  const rateMessage = useCallback(async (index: number, rating: 1 | 2 | 3 | 4 | 5) => {
    const nextRating = messages[index]?.rating === rating ? null : rating;
    setMessages((current) => current.map((message, messageIndex) => messageIndex === index ? { ...message, rating: nextRating } : message));
    // Ratings also shape later answers (lib/aiPreferences.ts); kept on this device only.
    const feedbackRef = `chat:${activeChat?.id ?? "draft"}:${index}`;
    if (nextRating === null) removeAiFeedback(feedbackRef);
    else recordAiFeedback({ at: new Date().toISOString(), rating: nextRating, tags: [], source: "chat", ref: feedbackRef });
    if (!userId) return;
    const reactionId = `reaction:${userId}:${index}`;
    if (nextRating === null) {
      await deleteMemoryItem(reactionId, userId);
      setMemoryItems((current) => current.filter((memory) => memory.id !== reactionId));
      return;
    }
    if (!memoryEnabled) return;
    const now = new Date().toISOString();
    const item: AiMemoryItem = {
      id: reactionId,
      userId,
      kind: "reaction",
      content: locale === "ru" ? `Ответ Новы получил оценку ${nextRating}/5` : `Nova's answer received a ${nextRating}/5 rating`,
      sensitivity: "ordinary",
      confirmed: true,
      createdAt: now,
      updatedAt: now
    };
    await saveMemoryItem(item);
    setMemoryItems((current) => [item, ...current.filter((memory) => memory.id !== item.id)]);
  }, [activeChat?.id, locale, memoryEnabled, messages, userId]);

  const saveMemoryCandidate = useCallback(async () => {
    if (!userId || !memoryCandidate || !memoryEnabled) return;
    const now = new Date().toISOString();
    const item: AiMemoryItem = {
      id: `feeling:${userId}:${crypto.randomUUID()}`,
      userId,
      kind: "feeling",
      content: memoryCandidate,
      sensitivity: "sensitive",
      confirmed: true,
      createdAt: now,
      updatedAt: now
    };
    await saveMemoryItem(item);
    setMemoryItems((current) => [item, ...current.filter((memory) => memory.id !== item.id)]);
    setMemoryCandidate(null);
  }, [memoryCandidate, memoryEnabled, userId]);

  const toggleMemory = useCallback(async () => {
    if (!userId) return;
    const next = !memoryEnabled;
    await setMemoryEnabled(userId, next);
    setMemoryEnabledState(next);
    if (!next) setMemoryCandidate(null);
  }, [memoryEnabled, userId]);

  const toggleContextShare = useCallback(async (key: keyof AiContextShare) => {
    if (!userId) return;
    const next = { ...contextShare, [key]: !contextShare[key] };
    setContextShareState(next);
    await setContextShare(userId, next);
  }, [contextShare, userId]);

  const clearAllMemory = useCallback(async () => {
    if (!userId || !window.confirm(t("ai.chat.memory.clearConfirm"))) return;
    await clearMemory(userId);
    setMemoryItems([]);
  }, [t, userId]);

  const toggleSounds = useCallback(() => {
    const next = !soundsOn;
    setSoundsEnabled(next);
    setSoundsOn(next);
    if (next) playUiSound("action");
  }, [soundsOn]);

  const openView = (next: typeof view) => {
    setSettingsOpen(false);
    setQuestionsOpen(false);
    setQuery("");
    setView(next);
  };
  const hasCurrent = messages.length > 0 || (view === "list" && Boolean(input.trim()));
  const currentTitle = messages.length ? getChatTitle(persistableMessages, locale) : input;
  const needle = query.trim().toLocaleLowerCase(locale);
  const matches = (title: string, items: AiLocalChat["messages"]) => !needle ||
    title.toLocaleLowerCase(locale).includes(needle) ||
    items.some(item => item.content.toLocaleLowerCase(locale).includes(needle));
  const recent = savedChats.filter(chat => chat.userId === userId && chat.id !== activeChat?.id);
  const visibleChats = view === "home" ? recent.slice(0, 2) : recent.filter(chat => matches(chat.title, chat.messages));
  const showCurrent = hasCurrent && (view === "home" || matches(currentTitle, messages));
  useEffect(() => {
    if (!expanded) return;
    const scene = sceneRef.current;
    if (!scene || !active || pendingAction) {
      setExpanded(false);
      return;
    }
    scene.showModal();
    const viewport = window.visualViewport;
    const fit = () => {
      scene.style.height = (viewport?.height ?? window.innerHeight) + "px";
      scene.style.top = (viewport?.offsetTop ?? 0) + "px";
      scene.style.setProperty("--scene-height", scene.style.height);
    };
    fit();
    if (sceneLog.current) sceneLog.current.scrollTop = sceneLog.current.scrollHeight;
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      scene.close();
    };
  }, [active, expanded, pendingAction]);

  const expand = () => {
    openView("chat");
    setExpanded(true);
  };
  const showComposer = view === "chat" || (view === "home" && !messages.length);
  const startNew = () => {
    if (!messages.length) {
      openView("chat");
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } else void requestChatTransition({ type: "new" });
  };

  const renderFace = (size: "hero" | "strip" | "call") => {
    const small = size !== "hero" ? "strip" : "hero";
    const onExpand = size === "call" ? undefined : expand;
    const still = portrait
      ? <NovaPortrait set={portrait} emotion={portraitEmotion} talking={false} size={small} />
      : <Image src={persona.hero} alt="" width={640} height={760} className="nova-still" />;
    if (nova3d) return <Nova3D size={size} emotion={isLoading ? "think" : portraitEmotion}
      talking={speaking} listening={listening} onFail={failNova3d}
      onExpand={onExpand} expandLabel={t("ai.chat.voice.expand")} fallback={still}
      locale={locale} />;
    return portrait ? <AlinaPortrait active={active} onExpand={onExpand} locale={locale} set={portrait}
      emotion={speaking ? "calm" : isLoading ? "think" : portraitEmotion} talking={speaking} size={small} /> : still;
  };

  const composer = (<>
      <div className="ai-chat-input-bar">
        {!expanded && <button
          className="ai-chat-icon-btn ai-chat-help-btn"
          type="button"
          onClick={openQuestions}
          aria-label={questionsOpen ? t("ai.chat.questions.close") : t("ai.chat.questions.open")}
          aria-expanded={questionsOpen}
        >
          <CircleHelp size={19} />
        </button>}
        {expanded && lastAssistant && !isLoading && !messages.at(-1)?.failed && (
          <button type="button" className="nova-audio" disabled={!voice.canSpeak}
            aria-label={t(!voice.canSpeak ? "ai.chat.voice.missing" : playing ? "ai.chat.voice.stop" : "ai.chat.voice.play")}
            onClick={() => voice.speak(plainChatText(lastAssistant))}>
            {playing ? <Square size={17} /> : <Volume2 size={20} />}
          </button>
        )}
        <textarea
          ref={inputRef}
          className="ai-chat-textarea"
          placeholder={t("ai.chat.placeholder")}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={listening ? undefined : handleKeyDown}
          rows={1}
          disabled={isLoading || isRestoring || quotaBlocked}
        />
        {expanded && voice.canDictate && !isLoading && !quotaBlocked && (
          <button type="button" className="nova-audio" aria-pressed={listening}
            aria-label={t(listening ? "ai.chat.voice.stop" : "ai.chat.voice.mic")}
            onClick={() => voice.dictate(t("ai.chat.voice.notice"))}>
            {listening ? <Square size={17} /> : <Mic size={20} />}
          </button>
        )}
        <button
          className="ai-send-btn"
          type="button"
          onClick={() => void sendMessage(input)}
          disabled={listening || !input.trim() || isLoading || isRestoring || quotaBlocked}
          aria-label={t("ai.chat.send")}
        >
          <Send size={20} />
        </button>
      </div>

      <div className="ai-chat-status-row">
        {isByok ? <span>{t("ai.openrouter.settings.active")}</span> : null}
        {!isByok && quotaText ? <span>{quotaText}</span> : null}
        {!isByok && quotaBlocked ? <strong>{t("ai.chat.quotaLimited")}</strong> : null}
        {!isByok && quota ? <small>{t("ai.chat.quotaReset")}</small> : null}
      </div>

  </>);

  return (
    <section className="ai-chat-screen" ref={screenRef}>
      <div className="ai-chat-top">
        <nav className="nova-hub-nav" aria-label={t("ai.chat.novaLabel")}>
          <button type="button" aria-pressed={view === "home"} onClick={() => openView("home")}>{t("app.nav.home")}</button>
          <button type="button" aria-pressed={view === "list"} onClick={() => openView("list")}>{t("ai.chat.hub.chats")}</button>
          <Link href={locale === "ru" ? "/secretary" : "/secretary?lang=en"}>
            <AudioLines size={17} aria-hidden="true" />{t("ai.chat.hub.secretary")}
          </Link>
          <button className="ai-chat-icon-btn" type="button" onClick={() => { setSettingsOpen(open => !open); screenRef.current?.scrollIntoView({ block: "start" }); }}
            aria-label={settingsOpen ? t("ai.openrouter.settings.close") : t("ai.openrouter.settings.open")}
            aria-expanded={settingsOpen}><Settings2 size={18} /></button>
        </nav>
        {!hasFace && view === "chat" && messages.length > 0 ? (
          <header className="ai-chat-header">
            <div className="ai-chat-identity">
              <Image className="ai-chat-avatar" src={persona.avatar} alt="" width={44} height={44} priority />
              <div>
                <span className="ai-chat-kicker">{persona.isNova ? t("ai.chat.novaLabel") : personaUi.kicker}</span>
                <h2 className="ai-chat-welcome-title">{shownName}</h2>
              </div>
            </div>
          </header>
        ) : null}
        {active && !expanded && !settingsOpen && view === "chat" && messages.length > 0 && renderFace("strip")}
      </div>

      {selectedContentId ? <aside className="ai-chat-shared-content" aria-live="polite">
        {sharedContentLoading ? <p>{t("app.common.loading")}</p> : sharedContent ? <>
          {sharedContent.thumbnailUrl ? <ProtectedImage src={sharedContent.thumbnailUrl} alt="" /> : null}
          <div><strong>{t("social.share.sharedMaterial")}: {sharedContent.title}</strong>{sharedContent.body ? <p>{sharedContent.body}</p> : null}<a href={sharedContent.sourceUrl} target="_blank" rel="noopener noreferrer">{t("social.share.sourceLink")}</a></div>
        </> : <p>{t("social.share.unavailable")}</p>}
        <button type="button" className="text-button" onClick={() => { setSelectedContentId(null); setSharedContent(null); }}>{t("social.share.removeContext")}</button>
      </aside> : null}

      {settingsOpen ? (
        <aside className="ai-chat-settings" aria-label={t("ai.openrouter.settings.title")}>
          <div className="ai-chat-settings-heading">
            <div>
              <strong>{t("ai.openrouter.settings.title")}</strong>
              <small>{isByok ? t("ai.openrouter.settings.active") : t("ai.openrouter.settings.systemActive")}</small>
            </div>
            <button className="ai-chat-close-btn" type="button" onClick={() => setSettingsOpen(false)} aria-label={t("app.common.close")}>
              <X size={16} />
            </button>
          </div>

          <div className="ai-chat-settings-section ai-chat-character">
            <strong>{personaUi.title}</strong>
            <small>{personaUi.description}</small>
            <a className="ai-chat-openrouter-link" href={locale === "ru" ? "/nova-studio" : "/nova-studio?lang=en"}>{locale === "ru" ? "Студия Новы · 3D, мимика и танцы" : "Nova Studio · 3D, expressions and dance"}</a>
            <div className="ai-chat-character-grid" role="radiogroup" aria-label={personaUi.title}>
              {(["alina", "mark", "nova", "own"] as CharacterKey[]).map((key) => {
                const view = characterView(key === "own" ? { key: "own", own: { ...ownDraft, name: ownDraft.name || personaUi.own } } : { key }, locale);
                return (
                  <button key={key} type="button" role="radio" aria-checked={character.key === key} className="ai-chat-character-option" onClick={() => pickCharacter(key)}>
                    <Image src={view.avatar} alt="" width={48} height={48} />
                    <span>{personaUi[key]}</span>
                  </button>
                );
              })}
            </div>
            {character.key === "own" ? (
              <div ref={editor} className="ai-chat-character-own">
                <small>{personaUi.ownHelp}</small>
                <label className="ai-chat-field"><span>{personaUi.name}</span><input type="text" value={ownDraft.name} maxLength={OWN_NAME_MAX} onChange={(event) => editOwn("name", event.target.value)} /></label>
                <span className="ai-chat-character-look-label">{personaUi.look}</span>
                <div className="ai-chat-character-looks">
                  {OWN_LOOKS.map((look) => (
                    <button key={look} type="button" aria-pressed={ownDraft.look === look} className="ai-chat-character-option" onClick={() => editOwn("look", look)}>
                      <Image src={characterView({ key: look }, locale).avatar} alt="" width={40} height={40} />
                      <span>{lookLabel(look, locale)}</span>
                    </button>
                  ))}
                </div>
                {(["temper", "behaviour", "manners", "habits"] as const).map((field) => (
                  <label className="ai-chat-field" key={field}><span>{personaUi[field]}</span><input type="text" value={ownDraft[field]} maxLength={OWN_FIELD_MAX} placeholder={personaUi[`${field}Hint`]} onChange={(event) => editOwn(field, event.target.value)} /></label>
                ))}
                <button type="button" className="primary-button" disabled={!ownDraft.name.trim()} onClick={() => {
                  const parsed = parseCharacterChoice({ key: "own", own: ownDraft });
                  if (!parsed.own) return;
                  setOwnDraft(parsed.own);
                  saveCharacter(parsed, parsed.own);
                  setSettingsOpen(false);
                }}>{personaUi.done}</button>
              </div>
            ) : null}
          </div>

          <div className="ai-chat-settings-section ai-chat-preferences">
            <div className="ai-chat-preference-row">
              <div>
                <strong>{t("ai.chat.contextSetting.title")}</strong>
                <small>{t("ai.chat.contextSetting.description")}</small>
              </div>
            </div>
            {userId ? (
              <fieldset className="ai-chat-share">
                <legend>{t("ai.chat.share.title")}</legend>
                {AI_CONTEXT_SHARE_KEYS.map((key) => (
                  <label className="ai-chat-share-option" key={key}>
                    <input type="checkbox" checked={contextShare[key]} onChange={() => void toggleContextShare(key)} />
                    <span><strong>{t(`ai.chat.share.${key}` as MessageKey)}</strong><small>{t(`ai.chat.share.${key}Hint` as MessageKey)}</small></span>
                  </label>
                ))}
                <small>{t("ai.chat.share.note")}</small>
              </fieldset>
            ) : null}
            <div className="ai-chat-preference-row">
              <div>
                <strong>{t("ai.chat.memory.title")}</strong>
                <small>{t("ai.chat.memory.description")}</small>
              </div>
              <button className="ai-chat-icon-btn" type="button" onClick={() => void toggleMemory()} aria-pressed={memoryEnabled} aria-label={t("ai.chat.memory.toggle")}>
                {memoryEnabled ? "✓" : "—"}
              </button>
            </div>
            <button className="text-button" type="button" onClick={() => setMemoryOpen((open) => !open)}>{t("ai.chat.memory.manage")}</button>
            {memoryOpen ? (
              <div className="ai-chat-memory-list">
                {memoryItems.length ? memoryItems.map((item) => (
                  <div className="ai-chat-memory-row" key={item.id}>
                    <span>{item.content}</span>
                    <button className="text-button" type="button" onClick={() => void deleteMemoryItem(item.id, item.userId).then(() => setMemoryItems((current) => current.filter((memory) => memory.id !== item.id)))} aria-label={t("ai.chat.memory.delete")}><Trash2 size={14} /></button>
                  </div>
                )) : <small>{t("ai.chat.memory.empty")}</small>}
                {memoryItems.length ? <button className="text-button" type="button" onClick={() => void clearAllMemory()}>{t("ai.chat.memory.clear")}</button> : null}
              </div>
            ) : null}
            <div className="ai-chat-preference-row">
              <div><strong>{t("ai.chat.sound.title")}</strong><small>{t("ai.chat.sound.description")}</small></div>
              <button className="ai-chat-icon-btn" type="button" onClick={toggleSounds} aria-pressed={soundsOn} aria-label={t("ai.chat.sound.toggle")}>{soundsOn ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
            </div>
          </div>

          <div className="ai-chat-mode-grid" aria-label={t("ai.openrouter.settings.mode")}>
            <button
              className={isByok ? "ai-chat-mode-card" : "ai-chat-mode-card is-active"}
              type="button"
              disabled={isSavingSettings}
              onClick={() => void updateAiSettings("system")}
            >
              <strong>{t("ai.openrouter.settings.system")}</strong>
              <span>{t("ai.openrouter.settings.systemDescription")}</span>
            </button>
            <button
              className={isByok ? "ai-chat-mode-card is-active" : "ai-chat-mode-card"}
              type="button"
              disabled={isSavingSettings || aiSettings?.connection?.status !== "active" || aiSettings.encryptionConfigured === false}
              onClick={() => void updateAiSettings("byok")}
            >
              <strong>{t("ai.openrouter.settings.byok")}</strong>
              <span>{t("ai.openrouter.settings.byokDescription")}</span>
            </button>
          </div>

          <div className="ai-chat-settings-section">
            <strong>{t("ai.openrouter.settings.connection")}</strong>
            {aiSettings?.connection?.status === "active" ? (
              <>
                <p className="ai-chat-connection-status">{t("ai.openrouter.settings.connected", { key: aiSettings.connection.maskedKey })}</p>
                <p className="ai-chat-settings-muted">{t("ai.openrouter.settings.activePrivacy")}</p>
                {aiSettings.encryptionConfigured === false ? <p className="ai-chat-settings-warning">{t("ai.openrouter.settings.noEncryption")}</p> : null}
                <label className="ai-chat-field">
                  <span>{t("ai.openrouter.settings.model")}</span>
                  <select
                    value={aiSettings.modelId}
                    disabled={isSavingSettings}
                    onChange={(event) => void updateAiSettings(aiSettings.routeMode, event.target.value)}
                  >
                    {aiSettings.models.map((model) => <option value={model.id} key={model.id}>{t(model.titleKey as MessageKey)}</option>)}
                  </select>
                </label>
                <button className="text-button ai-chat-disconnect" type="button" disabled={isSavingSettings} onClick={() => void disconnectOpenRouter()}>
                  {t("ai.openrouter.settings.disconnect")}
                </button>
              </>
            ) : (
              <>
                <p className="ai-chat-settings-muted">{t("ai.openrouter.settings.notConnected")}</p>
                <strong>{t("ai.openrouter.settings.instructionsTitle")}</strong>
                <ol className="ai-chat-instructions">
                  <li>{t("ai.openrouter.settings.step1")}</li>
                  <li>{t("ai.openrouter.settings.step2")}</li>
                  <li>{t("ai.openrouter.settings.step3")}</li>
                  <li>{t("ai.openrouter.settings.step4")}</li>
                </ol>
                <a className="ai-chat-openrouter-link" href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
                  {t("ai.openrouter.settings.openDashboard")}
                </a>
                <label className="ai-chat-field">
                  <span>{t("ai.openrouter.settings.keyLabel")}</span>
                  <input
                    type="password"
                    value={openrouterKey}
                    onChange={(event) => setOpenrouterKey(event.target.value)}
                    placeholder={t("ai.openrouter.settings.keyPlaceholder")}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isSavingSettings || aiSettings?.encryptionConfigured === false}
                  />
                </label>
                <label className="ai-chat-checkbox">
                  <input
                    type="checkbox"
                    checked={privacyAcknowledged}
                    onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
                    disabled={isSavingSettings || aiSettings?.encryptionConfigured === false}
                  />
                  <span>{t("ai.openrouter.settings.privacy")}</span>
                </label>
                <button
                  className="primary-button ai-chat-connect"
                  type="button"
                  disabled={isSavingSettings || !openrouterKey.trim() || !privacyAcknowledged || aiSettings?.encryptionConfigured === false}
                  onClick={() => void connectOpenRouter()}
                >
                  {t("ai.openrouter.settings.connect")}
                </button>
                {aiSettings?.encryptionConfigured === false ? <p className="ai-chat-settings-warning">{t("ai.openrouter.settings.noEncryption")}</p> : null}
              </>
            )}
            {settingsError ? <p className="ai-chat-settings-error" role="alert">{settingsError}</p> : null}
          </div>
        </aside>
      ) : null}

      {isRestoring ? (
        <div className="ai-chat-loading">{t("ai.chat.loading")}</div>
      ) : view !== "chat" || !messages.length ? (
        <>
        {view !== "list" && <div className="ai-chat-empty nova-home">
          {hasFace ? (!expanded && active && renderFace("hero")) : (
            <div className="ai-chat-welcome-hero" data-starting-prompt-count={quickActions.slice(0, 3).length}>
              <Image className={persona.isNova ? undefined : "ai-chat-hero-character"} src={persona.hero} alt="" width={640} height={persona.isNova ? 760 : 960} priority />
              {persona.heroBlink ? <Image className="ai-chat-hero-character ai-chat-hero-blink" src={persona.heroBlink} alt="" width={640} height={960} /> : null}
            </div>
          )}
          {portrait && <button type="button" className="nova3d-toggle" aria-pressed={nova3d} onClick={() => toggleNova3d(!nova3d)}
            title={locale === "ru" ? (nova3d ? "Вернуть портрет" : "Показать в 3D") : (nova3d ? "Back to portrait" : "Show in 3D")}>{nova3d ? "2D" : "3D"}</button>}
          <h1 className="ai-chat-empty-title">{shownName}</h1>
          {!persona.isNova && <p className="ai-chat-character-note">{personaUi.kicker}</p>}
        </div>}
        {view !== "chat" && <>
          <button type="button" className="nova-new" onClick={startNew} disabled={isLoading || isRestoring}>
            <Plus size={18} />{t("ai.chat.new")}
          </button>
          {view === "home" && <a className="oa-why-link" href="/fork">{locale === "ru" ? "Развилка · 12 выборов с Алиной" : "Fork · 12 choices with Alina (RU)"}</a>}
          {view === "list" && <input className="nova-chat-search" type="search" value={query} onChange={event => setQuery(event.target.value)}
            aria-label={t("ai.chat.hub.search")} placeholder={t("ai.chat.hub.search")} />}
          {(view === "list" || hasCurrent || recent.length > 0) && (
            <section className="ai-chat-history nova-chat-list" aria-label={t("ai.chat.history")}>
              <div className="ai-chat-history-heading">
                <strong>{view === "home" ? t("ai.chat.hub.recent") : t("ai.chat.history")}</strong>
                {view === "home" && <button className="text-button" type="button" onClick={() => openView("list")}>{t("ai.chat.hub.chats")} ›</button>}
              </div>
              {showCurrent && <div className="ai-chat-history-row">
                <button className="nova-current" type="button" onClick={() => openView("chat")}>
                  <small>{t("ai.chat.hub.resume")}</small>
                  <span>{currentTitle || t("ai.chat.new")}</span>
                </button>
                {view === "list" && activeChat?.status === "saved" ? (
                  <button className="ai-chat-history-delete" type="button" disabled={isLoading}
                    onClick={() => void handleDeleteSavedChat(activeChat)} aria-label={t("ai.chat.history.delete")}>
                    <Trash2 size={15} />
                  </button>
                ) : <ChevronRight size={17} aria-hidden="true" />}
              </div>}
              {visibleChats.map(chat => (
                <div className="ai-chat-history-row" key={chat.id}>
                  <button type="button" onClick={() => handleOpenSavedChat(chat)} disabled={isLoading}>
                    <span>{chat.title || t("ai.chat.new")}</span>
                    <small>{formatChatDate(chat.updatedAt, locale)}</small>
                  </button>
                  {view === "list" && <button className="ai-chat-history-delete" type="button" disabled={isLoading}
                    onClick={() => void handleDeleteSavedChat(chat)} aria-label={t("ai.chat.history.delete")}>
                    <Trash2 size={15} />
                  </button>}
                </div>
              ))}
              {!showCurrent && !visibleChats.length && <p className="ai-chat-history-empty">{t(needle ? "ai.chat.hub.none" : "ai.chat.history.empty")}</p>}
              {view === "list" && <small className="ai-chat-history-empty">{t("ai.chat.hub.local")}</small>}
            </section>
          )}
        </>}
        </>
      ) : (
        <div className="ai-chat-messages">
          {messages.map((message, index) => (
            <div className={message.role === "user" ? "ai-msg-user" : "ai-msg-assistant"} key={`${message.role}-${index}`}>
              {message.role === "assistant" ? (
                <Image className="ai-msg-avatar" src={persona.avatar} alt="" width={30} height={30} />
              ) : null}
              <div className="ai-msg-content">
                {message.followup ? <small className="ai-followup-label">{t("ai.chat.followupLabel")}</small> : null}
                {message.inboxId ? <small className="ai-followup-label">{t("ai.chat.inboxLabel")}</small> : null}
                <div className={message.failed ? "ai-msg-bubble ai-msg-failed" : "ai-msg-bubble"}>
                  {message.role === "assistant" ? plainChatText(message.content) : message.content}
                  {message.role === "assistant" && message.content === "" && isLoading ? <span className="ai-typing" role="status" aria-label={t("ai.chat.typing")}><i /><i /><i />{isDeep ? <small>{t("ai.chat.typingDeep")}</small> : attempt > 1 ? <small>{t("ai.chat.attempt", { attempt, max: MAX_CHAT_ATTEMPTS })}</small> : null}</span> : null}
                </div>
                {message.failed === "retry" && index === messages.length - 1 && !isLoading ? (
                  <button className="secondary-button ai-retry" type="button" onClick={() => {
                    const question = [...messages].reverse().find((item) => item.role === "user")?.content;
                    if (question) void sendMessage(question, { retry: true, deep: lastDeepRef.current });
                  }}>{t("ai.chat.retry")}</button>
                ) : null}
                {message.role === "assistant" && message.content.trim() && !message.failed ? (
                  <div className="ai-msg-rating" aria-label={t("ai.chat.rating.label")}>
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <button key={rating} type="button" disabled={isLoading} className={message.rating === rating ? "is-selected" : ""} onClick={() => void rateMessage(index, rating as 1 | 2 | 3 | 4 | 5)} aria-label={`${t("ai.chat.rating.option", { rating })}: ${t(`ai.chat.rating.${rating}` as MessageKey)}`} title={t(`ai.chat.rating.${rating}` as MessageKey)}>
                        {rating === 1 ? "😕" : rating === 2 ? "🙁" : rating === 3 ? "😐" : rating === 4 ? "🙂" : "🤩"}
                      </button>
                    ))}
                  </div>
                ) : null}
                {message.role === "assistant" && message.content.trim() && !message.failed && index === messages.length - 1 && !isLoading && !isByok && userId ? (
                  <DeepAnswerButton
                    t={t}
                    suggested={isSeriousQuestion(messages[index - 1]?.content) || (message.rating !== undefined && message.rating !== null && message.rating <= 2)}
                    disabled={Boolean(quota && quota.dayRemaining < 2)}
                    onClick={() => {
                      const question = [...messages].reverse().find((item) => item.role === "user")?.content;
                      if (question) void sendMessage(question, { deep: true });
                    }}
                  />
                ) : null}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      )}

      {showComposer && <>
      {memoryCandidate ? (
        <div className="ai-chat-memory-candidate" role="status">
          <span>{t("ai.chat.memory.candidate", { value: memoryCandidate })}</span>
          <button className="text-button" type="button" onClick={() => void saveMemoryCandidate()}>{t("ai.chat.memory.save")}</button>
          <button className="text-button" type="button" onClick={() => setMemoryCandidate(null)}>{t("app.common.close")}</button>
        </div>
      ) : null}

      {questionsOpen ? (
        <div className="ai-chat-question-panel">
          <div className="ai-chat-question-heading">
            <strong>{t("ai.chat.questions")}</strong>
            <button className="ai-chat-close-btn" type="button" onClick={() => setQuestionsOpen(false)} aria-label={t("app.common.close")}>
              <X size={16} />
            </button>
          </div>
          {suggestionsLoading ? <p className="ai-chat-settings-muted">...</p> : null}
          {suggestedPrompts.length ? (
            <div className="ai-chat-question-group ai-chat-generated-questions">
              <span>{t("ai.chat.followUps")}</span>
              {suggestedPrompts.map((prompt) => <PromptButton key={prompt.id} prompt={prompt} onSelect={selectPrompt} />)}
            </div>
          ) : null}
          {groupedSuggestions.map(({ category, prompts }) => (
            <div className="ai-chat-question-group" key={category}>
              <span>{t(`ai.chat.category.${category}` as MessageKey)}</span>
              {prompts.map((prompt) => <PromptButton key={prompt.id} prompt={prompt} onSelect={selectPrompt} />)}
            </div>
          ))}
        </div>
      ) : null}

      {!expanded && composer}
      </>}
      {expanded && active && (
        <dialog ref={sceneRef} className="nova-scene" aria-label={shownName}
          onCancel={event => { event.preventDefault(); setExpanded(false); }}>
          {renderFace("call")}
          <header>
            <strong>{shownName} · {personaUi.kicker}</strong>
            <button type="button" aria-pressed={nova3d} onClick={() => toggleNova3d(!nova3d)}>{nova3d ? "2D" : "3D"}</button>
            <button type="button" aria-label={t("app.common.close")} onClick={() => setExpanded(false)}><X size={22} /></button>
          </header>
          <div className="nova-scene-panel">
            <div className="nova-scene-log" role="log" ref={sceneLog}>
              {messages.slice(-3).map((message, index) => (
                <div key={messages.length - Math.min(3, messages.length) + index} data-role={message.role}>
                  {message.role === "assistant" ? plainChatText(message.content) || "…" : message.content}
                </div>
              ))}
            </div>
            {voice.mode === "error" && <div role="status">{t("ai.chat.voice.error")}</div>}
            {composer}
          </div>
        </dialog>
      )}
      {pendingAction ? (
        <div className="ai-chat-modal-backdrop" role="presentation">
          <section className="ai-chat-modal" role="dialog" aria-modal="true" aria-labelledby="ai-chat-save-title">
            <h2 id="ai-chat-save-title">{t("ai.chat.saveDraft.title")}</h2>
            <p>{t("ai.chat.saveDraft.description")}</p>
            <div className="ai-chat-modal-actions">
              <button className="primary-button" type="button" disabled={isSavingChat} onClick={() => void resolvePendingAction(true)}>
                {t("ai.chat.saveDraft.save")}
              </button>
              <button className="secondary-button" type="button" disabled={isSavingChat} onClick={() => void resolvePendingAction(false)}>
                {t("ai.chat.saveDraft.discard")}
              </button>
              <button className="text-button" type="button" disabled={isSavingChat} onClick={() => setPendingAction(null)}>
                {t("ai.chat.saveDraft.cancel")}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function PromptButton({ prompt, onSelect }: { prompt: AiPrompt; onSelect: (text: string) => void }) {
  return (
    <button className="ai-suggestion-chip" type="button" onClick={() => onSelect(prompt.text)}>
      {prompt.text}
    </button>
  );
}

async function getAiAccessToken(): Promise<string | null> {
  const supabase = getBrowserSupabaseClient();
  const {
    data: { session }
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function loadAiSettings(): Promise<AiChatSettings | null> {
  const accessToken = await getAiAccessToken();
  if (!accessToken) return null;
  const response = await fetch("/api/ai/settings", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  if (!response.ok) throw new Error("AI settings unavailable");
  return await response.json() as AiChatSettings;
}

function createDraftChat(userId: string): AiLocalChat {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    userId,
    status: "draft",
    title: "",
    messages: [],
    createdAt: now,
    updatedAt: now
  };
}

function getChatTitle(messages: ChatMessage[], locale: AppLocale): string {
  const firstUserMessage = messages.find((message) => message.role === "user")?.content.trim().replace(/\s+/g, " ");
  return firstUserMessage?.slice(0, 72) || (locale === "ru" ? "Новый чат" : "New chat");
}

function replaceLastAssistant(messages: ChatMessage[], content: string, failed?: ChatMessage["failed"]): ChatMessage[] {
  const next = [...messages];
  const lastIndex = next.length - 1;
  if (lastIndex >= 0 && next[lastIndex].role === "assistant") {
    next[lastIndex] = failed ? { role: "assistant", content, failed } : { role: "assistant", content };
  }
  return next;
}

/** Removes the last answer (or error) and the question it belonged to, so that question can be sent again. */
function dropLastExchange(messages: ChatMessage[]): ChatMessage[] {
  const next = [...messages];
  while (next.at(-1)?.role === "assistant") next.pop();
  if (next.at(-1)?.role === "user") next.pop();
  return next;
}

/** Providers expect alternating roles: a second-look note joins the answer before the next question is sent. */
function mergeAdjacentAssistants(messages: ChatMessage[]): ChatMessage[] {
  const merged: ChatMessage[] = [];
  for (const message of messages) {
    const last = merged.at(-1);
    if (last && last.role === "assistant" && message.role === "assistant") merged[merged.length - 1] = { ...last, content: `${last.content}\n\n${message.content}` };
    else merged.push(message);
  }
  return merged;
}

const FOLLOWUPS_PER_DAY = 3;

function followupKey(userId: string): string {
  return `oa-nova-followups.v1.${userId}`;
}

function followupAllowed(userId: string): boolean {
  try {
    const raw = window.localStorage.getItem(followupKey(userId));
    const value = raw ? (JSON.parse(raw) as { day?: string; count?: number }) : null;
    return !(value?.day === new Date().toISOString().slice(0, 10) && (value.count ?? 0) >= FOLLOWUPS_PER_DAY);
  } catch {
    return true;
  }
}

function noteFollowup(userId: string): void {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const raw = window.localStorage.getItem(followupKey(userId));
    const value = raw ? (JSON.parse(raw) as { day?: string; count?: number }) : null;
    window.localStorage.setItem(followupKey(userId), JSON.stringify({ day, count: value?.day === day ? (value.count ?? 0) + 1 : 1 }));
  } catch { /* the server limit still applies */ }
}

const MAX_CHAT_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [1_000, 3_000];
const RETRYABLE_CHAT_CODES = new Set(["ai_request_in_progress", "ai_providers_unavailable", "ai_providers_failed", "ai_byok_failed", "ai_auth_unavailable", "ai_quota_unavailable"]);
const CHAT_ERROR_KEYS: Record<string, MessageKey> = {
  ai_quota_exhausted: "ai.chat.quotaLimited",
  ai_quota_unavailable: "ai.chat.quotaUnavailable",
  ai_request_in_progress: "ai.chat.requestInProgress",
  ai_rate_limited: "ai.chat.rateLimited",
  ai_auth_required: "ai.chat.authRequired",
  ai_providers_unavailable: "ai.chat.providerUnavailable",
  ai_providers_failed: "ai.chat.providersFailed",
  ai_byok_not_configured: "ai.chat.byokNotConfigured",
  ai_byok_invalid: "ai.chat.byokInvalid",
  ai_byok_credits_exhausted: "ai.chat.byokCredits",
  ai_byok_rate_limited: "ai.chat.byokRateLimited",
  ai_byok_failed: "ai.chat.byokFailed",
  ai_model_not_allowed: "ai.chat.modelNotAllowed"
};

function waitOrAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException("Aborted", "AbortError")); return; }
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { window.clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
  });
}

function upsertSavedChat(chats: AiLocalChat[], chat: AiLocalChat): AiLocalChat[] {
  return [chat, ...chats.filter((item) => item.id !== chat.id)].slice(0, 50);
}

function formatChatDate(value: string, locale: AppLocale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(date);
}

async function loadAiWishContext(userId: string | null): Promise<string[]> {
  if (!userId) return [];
  const token = await getAiAccessToken();
  if (!token) return [];
  const response = await fetch("/api/wishes?status=active&includeRecommended=false", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store"
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as { wishes?: unknown };
  if (!Array.isArray(payload.wishes)) return [];
  return payload.wishes
    .map((wish) => (wish && typeof wish === "object" && typeof (wish as { title?: unknown }).title === "string" ? (wish as { title: string }).title.trim() : ""))
    .filter(Boolean)
    .slice(0, 10);
}

/** Optional context parts, read from this device only when the person asks something. */
async function loadSharedContextLines(share: AiContextShare, coreBalance: number | null, walletBalance: number | null): Promise<string[]> {
  if (!share.tasks && !share.notes && !share.progress && !share.finance) return [];
  try {
    const [tasks, completions, notes, lists] = await Promise.all([
      share.tasks || share.progress ? getTasks() : Promise.resolve([]),
      share.tasks || share.progress ? getTaskCompletions() : Promise.resolve([]),
      share.notes ? getNotes() : Promise.resolve([]),
      share.notes ? getLists() : Promise.resolve([])
    ]);
    return buildSharedContextLines(share, { today: todayKey(), tasks, completions, notes, lists, coreBalance, walletBalance });
  } catch {
    return [];
  }
}

function buildAiContext(locale: AppLocale, profile: ReturnType<typeof useUserContext>["profile"], level: number | null, userId: string | null, memoryItems: AiMemoryItem[], activeWishTitles: string[]): string {
  const wish = readPrimaryWish(userId ?? undefined);
  const profileName = profile?.display_name || profile?.username || "";
  const lines = [`language: ${locale}`, profileName ? `display name: ${profileName}` : "", level !== null ? `level: ${level}` : ""];
  if (wish?.title) lines.push(`nearest wish: ${wish.title}`);
  for (const title of activeWishTitles.filter((item) => item && item !== wish?.title).slice(0, 10)) lines.push(`active wish: ${title}`);
  for (const item of memoryItems.filter((memory) => memory.confirmed).slice(0, 20)) lines.push(`${item.kind}: ${item.content}`);
  return lines.filter(Boolean).join("\n");
}

async function loadSuggestedPrompts(answer: string, previousUserMessage: string, locale: AppLocale): Promise<AiPrompt[]> {
  const fallback = fallbackPrompts(answer, locale);
  try {
    const token = await getAiAccessToken();
    if (!token) return fallback;
    const response = await fetch("/api/ai/suggestions", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ answer, previousUserMessage, locale })
    });
    const payload = (await response.json()) as { suggestions?: unknown };
    if (!response.ok || !Array.isArray(payload.suggestions)) return fallback;
    const items = payload.suggestions.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 5);
    return items.length >= 3 ? items.map((text, index) => ({ id: `generated-${index}-${text.slice(0, 12)}`, category: "route", text })) : fallback;
  } catch {
    return fallback;
  }
}

function fallbackPrompts(answer: string, locale: AppLocale): AiPrompt[] {
  const lower = answer.toLowerCase();
  const ru = locale === "ru";
  const prompts = lower.includes(ru ? "желан" : "wish")
    ? (ru ? ["Помоги уточнить моё желание", "Какой первый шаг сделать сегодня?", "Как понять, что я продвинулся?"] : ["Help me clarify my wish", "What first step can I take today?", "How will I know I moved forward?"])
    : (ru ? ["Объясни это проще", "Как это применить сегодня?", "Какие есть варианты дальше?"] : ["Explain this more simply", "How can I use this today?", "What options do I have next?"]);
  return prompts.map((text, index) => ({ id: `fallback-${index}`, category: "route", text }));
}

function extractExplicitMemory(content: string): Pick<AiMemoryItem, "kind" | "content" | "sensitivity" | "confirmed"> | null {
  const patterns: Array<{ kind: AiMemoryItem["kind"]; expression: RegExp }> = [
    { kind: "interest", expression: /(?:я люблю|мне нравится|i like|i love)\s+(.+)/i },
    { kind: "goal", expression: /(?:моя цель|я хочу|my goal is|i want to)\s+(.+)/i },
    { kind: "preference", expression: /(?:я предпочитаю|мне важно|i prefer|it matters to me)\s+(.+)/i }
  ];
  for (const pattern of patterns) {
    const match = content.match(pattern.expression);
    if (match?.[1]) return { kind: pattern.kind, content: match[1].trim().slice(0, 180), sensitivity: "ordinary", confirmed: true };
  }
  return null;
}

function detectFeelingCandidate(content: string): string | null {
  const match = content.match(/(?:меня радует|меня беспокоит|я переживаю из-за|makes me happy|i(?:'m| am) worried about)\s+(.+)/i);
  return match?.[0]?.trim().slice(0, 180) ?? null;
}

function DeepAnswerButton({ t, suggested, disabled, onClick }: { t: (key: MessageKey, values?: Record<string, string | number>) => string; suggested: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <>
      {suggested ? <small className="ai-deep-hint">{t("ai.chat.deepHint")}</small> : null}
      <button className={suggested ? "secondary-button ai-deep is-suggested" : "secondary-button ai-deep"} type="button" disabled={disabled} title={t("ai.chat.deepTitle")} onClick={onClick}>
        <Sparkles size={14} />{t("ai.chat.deep")}
      </button>
    </>
  );
}
