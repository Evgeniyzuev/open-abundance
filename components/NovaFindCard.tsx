"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BadgeCheck, Search, Store, Sunrise } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { FIND_REQUEST_MAX, type FindRating, type NovaFind } from "@/lib/novaFinds";
import { trackProductEvent } from "@/lib/productAnalytics";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const COPY = {
  ru: {
    label: "Найди мне лучше",
    intro: "Назови одну трату или желание. Утром в 8:00 покажу 3 способа получить это дешевле, быстрее или через людей.",
    examples: ["Плачу $40 в месяц за связь", "Хочу ноутбук до $500", "Хочу выучить английский"],
    placeholder: "На что тратишь или чего хочешь?",
    ask: "Найти к утру",
    asking: "Нова принимает просьбу…",
    waiting: (request: string) => `Ищу для «${request}».`,
    opensAt: (time: string) => `Открою утром, ${time}. Пришлю уведомление.`,
    members: "Что есть у участников",
    offers: "Проверенные сервисы",
    partner: "партнёрская ссылка",
    where: "Где проверить:",
    saving: "Экономия:",
    fit: "Подошло",
    saved: "Сэкономил",
    not: "Не то",
    amount: "Сколько примерно, $",
    confirm: "Записать",
    thanks: { fit: "Отлично. Запомню, что такие варианты тебе подходят.", saved: "Отлично! Записала экономию.", not: "Поняла. В следующий раз поищу иначе." },
    total: (sum: string) => `Нова помогла сэкономить: ${sum}`,
    tomorrow: "Новую просьбу можно завтра.",
    again: "Ещё одна просьба",
    failed: "Не получилось. Попробуй ещё раз",
    oneADay: "Одна просьба в день. Загляни завтра."
  },
  en: {
    label: "Find me something better",
    intro: "Name one spend or wish. At 8:00 in the morning I'll show 3 ways to get it cheaper, faster or through people.",
    examples: ["I pay $40 a month for my phone", "I want a laptop under $500", "I want to learn English"],
    placeholder: "What do you spend on or want?",
    ask: "Find by morning",
    asking: "Nova is taking your ask…",
    waiting: (request: string) => `Looking for «${request}».`,
    opensAt: (time: string) => `Opens in the morning, ${time}. I'll send a notice.`,
    members: "What members offer",
    offers: "Checked services",
    partner: "partner link",
    where: "Where to check:",
    saving: "Saves:",
    fit: "Fits",
    saved: "Saved money",
    not: "Not it",
    amount: "About how much, $",
    confirm: "Save",
    thanks: { fit: "Great. I'll remember options like these suit you.", saved: "Great! Saving noted.", not: "Got it. Next time I'll look differently." },
    total: (sum: string) => `Nova helped you save: ${sum}`,
    tomorrow: "A new ask tomorrow.",
    again: "One more ask",
    failed: "That didn't work. Try again",
    oneADay: "One ask a day. Come back tomorrow."
  }
} as const;

type Payload = { available?: boolean; find?: NovaFind | null; savedTotal?: number; canAsk?: boolean };

function money(value: number, locale: string) {
  return new Intl.NumberFormat(locale === "ru" ? "ru-RU" : "en-US", { style: "currency", currency: "USD", maximumFractionDigits: value < 10 ? 2 : 0 }).format(value);
}

/**
 * «Найди мне лучше» on Path (docs/LIFE_LOOP_PLAN.md 4.1): one ask a day, the answer opens the next morning. The API answers
 * available:false outside the test half, before the migration, or with NEXT_PUBLIC_NOVA_FINDS=0, and the card stays hidden.
 */
export default function NovaFindCard({ active }: { active: boolean }) {
  const { user, locale } = useUserContext();
  const copy = locale === "ru" ? COPY.ru : COPY.en;
  const [data, setData] = useState<Payload | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [safety, setSafety] = useState<string | null>(null);
  const [savingOpen, setSavingOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [asking, setAsking] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const opened = useRef<string | null>(null);
  const shown = useRef(false);

  const load = useCallback(async () => {
    const response = await fetchWithSupabaseAuth("/api/finds", { cache: "no-store" }, { authRequired: true }).catch(() => null);
    if (!response?.ok) return;
    setData((await response.json().catch(() => null)) as Payload | null);
  }, []);

  useEffect(() => {
    if (!active || !user) return;
    void load();
  }, [active, user, load]);

  const find = data?.find ?? null;

  useEffect(() => {
    if (!data?.available) return;
    if (!shown.current) {
      shown.current = true;
      trackProductEvent("nova_find_shown", { state: !find ? "ask" : find.ready ? "ready" : "waiting" });
    }
    if (find?.ready && opened.current !== find.id) {
      opened.current = find.id;
      trackProductEvent("nova_find_opened", { rated: Boolean(find.rating) });
    }
    if (typeof window !== "undefined" && find && new URLSearchParams(window.location.search).get("find") === find.id) {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [data, find]);

  // A waiting find opens by itself if the page stays open past the morning.
  useEffect(() => {
    if (!find || find.ready) return;
    const wait = Date.parse(find.readyAt) - Date.now();
    if (wait > 6 * 60 * 60 * 1000) return;
    const timer = window.setTimeout(() => void load(), Math.max(wait, 0) + 2_000);
    return () => window.clearTimeout(timer);
  }, [find, load]);

  if (!data?.available) return null;

  async function ask(value: string) {
    const clean = value.trim();
    if (clean.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    setSafety(null);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const response = await fetchWithSupabaseAuth("/api/finds", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean, locale, timezone })
    }, { authRequired: true }).catch(() => null);
    const payload = (await response?.json().catch(() => null)) as { find?: NovaFind; safety?: { message?: string } } | null;
    setBusy(false);
    if (payload?.safety) {
      setSafety(payload.safety.message ?? null);
      return;
    }
    if (!response?.ok || !payload?.find) {
      setError(response?.status === 429 ? copy.oneADay : copy.failed);
      return;
    }
    trackProductEvent("nova_find_asked", { length: clean.length });
    setText("");
    setAsking(false);
    setData((current) => ({ ...current, available: true, find: payload.find, canAsk: false }));
  }

  async function rate(rating: FindRating, savedAmount?: number) {
    if (!find || busy) return;
    setBusy(true);
    const response = await fetchWithSupabaseAuth("/api/finds", {
      method: "PATCH",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: find.id, rating, savedAmount })
    }, { authRequired: true }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      setError(copy.failed);
      return;
    }
    trackProductEvent("nova_find_rated", { rating, amount: savedAmount ?? null });
    setSavingOpen(false);
    await load();
  }

  const readyTime = find
    ? new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "en-US", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(find.readyAt))
    : "";
  const showForm = !find || asking;

  return (
    <section ref={cardRef} className="home-card nova-find" aria-label={copy.label}>
      <span className="home-card-label">{find && !find.ready ? <Sunrise size={14} aria-hidden="true" /> : <Search size={14} aria-hidden="true" />} {copy.label}</span>

      {find && !find.ready ? (
        <div className="nova-find-waiting">
          <strong>{copy.waiting(find.request)}</strong>
          <small>{copy.opensAt(readyTime)}</small>
        </div>
      ) : null}

      {find?.ready ? (
        <div className="nova-find-result">
          <strong className="nova-find-request">«{find.request}»</strong>
          {find.say ? <p className="nova-find-say">{find.say}</p> : null}
          <ol className="nova-find-variants">
            {find.variants.map((variant) => (
              <li key={variant.title}>
                <b>{variant.title}</b>
                <span>{variant.how}</span>
                {variant.where ? <small>{copy.where} {variant.where}</small> : null}
                {variant.saving ? <em>{copy.saving} {variant.saving}</em> : null}
              </li>
            ))}
          </ol>
          {find.listings.length ? (
            <div className="nova-find-members">
              <span><Store size={13} aria-hidden="true" /> {copy.members}</span>
              {find.listings.map((listing) => (
                <a key={listing.id} href={`/m/${listing.id}`}>{listing.title} · {listing.price} {listing.currency}</a>
              ))}
            </div>
          ) : null}
          {find.offers?.length ? (
            <div className="nova-find-members">
              <span><BadgeCheck size={13} aria-hidden="true" /> {copy.offers}</span>
              {find.offers.map((offer) => (
                <a key={offer.key} href={offer.url} target="_blank" rel={offer.partner ? "sponsored noopener" : "noopener noreferrer"}
                  onClick={() => trackProductEvent("nova_find_offer_opened", { offer: offer.key, partner: offer.partner })}>
                  <b>{offer.title}</b> · {offer.text}{offer.partner ? <small> ({copy.partner})</small> : null}
                </a>
              ))}
            </div>
          ) : null}
          {!find.rating && !savingOpen ? (
            <div className="nova-find-rate">
              <button type="button" className="secondary-button" disabled={busy} onClick={() => void rate("fit")}>{copy.fit}</button>
              <button type="button" className="secondary-button" disabled={busy} onClick={() => setSavingOpen(true)}>{copy.saved}</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => void rate("not")}>{copy.not}</button>
            </div>
          ) : null}
          {savingOpen && !find.rating ? (
            <form className="nova-find-amount" onSubmit={(event) => { event.preventDefault(); void rate("saved", Number(amount.replace(",", ".")) || undefined); }}>
              <label>
                <span>{copy.amount}</span>
                <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.slice(0, 10))} />
              </label>
              <button type="submit" className="primary-button" disabled={busy}>{copy.confirm}</button>
            </form>
          ) : null}
          {find.rating ? <p className="nova-find-thanks">{copy.thanks[find.rating]}</p> : null}
          {(data.savedTotal ?? 0) > 0 ? <small className="nova-find-total">{copy.total(money(data.savedTotal ?? 0, locale))}</small> : null}
          {find.rating && !data.canAsk ? <small>{copy.tomorrow}</small> : null}
          {find.rating && data.canAsk && !asking ? <button type="button" className="text-button" onClick={() => setAsking(true)}>{copy.again}</button> : null}
        </div>
      ) : null}

      {showForm && (!find || data.canAsk) ? (
        <form className="nova-find-form" onSubmit={(event) => { event.preventDefault(); void ask(text); }}>
          {!find ? <p>{copy.intro}</p> : null}
          <div className="nova-find-examples">
            {copy.examples.map((example) => (
              <button key={example} type="button" className="nova-find-chip" disabled={busy} onClick={() => setText(example)}>{example}</button>
            ))}
          </div>
          <textarea value={text} maxLength={FIND_REQUEST_MAX} rows={2} placeholder={copy.placeholder} onChange={(event) => setText(event.target.value)} />
          <button type="submit" className="primary-button" disabled={busy || text.trim().length < 3} aria-busy={busy}>{busy ? copy.asking : copy.ask}</button>
        </form>
      ) : null}

      {safety ? <small className="finance-error" role="alert">{safety}</small> : null}
      {error ? <small className="finance-error" role="alert">{error}</small> : null}
    </section>
  );
}
