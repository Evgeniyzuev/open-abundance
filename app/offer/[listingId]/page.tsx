"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { findHeroProduct } from "@/lib/heroProducts";
import { MENTORS } from "@/lib/mentors";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

type Offer = { id: string; title: string; description: string | null; price_amount: number; metadata: Record<string, unknown> | null };

/**
 * A personal offer of an AI hero (docs/mentors/SERVICE_FUNNEL.md): opened by link after the free review, visible and
 * purchasable only by the person it was made for. Buying puts the session in the hero's chat.
 */
export default function HeroOfferPage({ params }: { params: { listingId: string } }) {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "denied" | "bought">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchWithSupabaseAuth(`/api/marketplace/listings/${encodeURIComponent(params.listingId)}`, { cache: "no-store" }, { authRequired: true })
      .then(async (response) => {
        if (!response.ok) { if (!cancelled) setState("denied"); return; }
        const data = (await response.json()) as { listing?: Offer };
        if (cancelled) return;
        if (!data.listing || !findHeroProduct(data.listing.metadata?.hero_product)) { setState("denied"); return; }
        setOffer(data.listing);
        setState("ready");
      })
      .catch(() => { if (!cancelled) setState("denied"); });
    return () => { cancelled = true; };
  }, [params.listingId]);

  const product = findHeroProduct(offer?.metadata?.hero_product);
  const mentor = product ? MENTORS[product.mentor] : null;

  async function buy() {
    if (!offer || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/marketplace/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: offer.id, idempotencyKey: `hero-offer-${offer.id}` })
      }, { authRequired: true });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (response.ok) setState("bought");
      else setMessage(payload?.error ?? "Не получилось оформить покупку. Проверь баланс Кошелька и попробуй ещё раз.");
    } catch {
      setMessage("Нет связи. Попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="legal-page alina-page">
      <article className="oa-mentor">
        {state === "loading" ? <p>Открываю предложение…</p> : null}
        {state === "denied" ? (
          <>
            <h1>Предложение недоступно</h1>
            <p>Это личное предложение: оно открывается только тому, для кого сделано, после входа в аккаунт.</p>
            <Link className="legal-primary-action" href="/">Открыть Open Abundance</Link>
          </>
        ) : null}
        {state === "ready" && offer && mentor ? (
          <>
            <h1>{offer.title}</h1>
            <p>{offer.description}</p>
            <p><strong>{Number(offer.price_amount)} $</strong> из твоего Кошелька. Личное предложение после бесплатного разбора.</p>
            <p className="alina-note">{mentor.firstName.ru} это ИИ-наставник Open Abundance, не терапия и не обещание результата.</p>
            {message ? <p className="alina-chat-error">{message}</p> : null}
            <button className="legal-primary-action" type="button" disabled={busy} onClick={() => void buy()}>{busy ? "Оформляю…" : "Купить сеанс"}</button>
          </>
        ) : null}
        {state === "bought" && mentor ? (
          <>
            <h1>Сеанс твой</h1>
            <p>Открой страницу {mentor.firstName.ru === "Марк" ? "Марка" : "Алины"}, вкладка «Смелые 20 минут», и начинай, когда есть двадцать минут.</p>
            <Link className="legal-primary-action" href={`${mentor.path}#chat`}>Открыть сеанс</Link>
          </>
        ) : null}
      </article>
    </main>
  );
}
