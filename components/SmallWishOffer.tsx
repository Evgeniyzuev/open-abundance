"use client";

import SafeImage from "@/components/ui/SafeImage";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { trackProductEvent } from "@/lib/productAnalytics";
import { formatRoundedMoney } from "@/lib/moneyFormat";
import { matchSmallWish, pickSmallWishOffers, smallWishText, type SmallWish } from "@/lib/smallWishes";

type OwnWish = { title: string; category: string | null; status: string };

export default function SmallWishOffer({ coreBalance, onAdd, wishes }: { coreBalance: number; onAdd: (wish: SmallWish) => Promise<void> | void; wishes: OwnWish[] }) {
  const { locale, t, user } = useUserContext();
  const userId = user?.id ?? null;
  const [error, setError] = useState<string | null>(null);
  const tracked = useRef(false);
  const [adding, setAdding] = useState<string | null>(null);

  const ownedKeys = useMemo(() => wishes.map((wish) => matchSmallWish(wish.title)?.key).filter((key): key is string => Boolean(key)), [wishes]);
  const offers = useMemo(() => pickSmallWishOffers({
    coreBalance,
    categories: wishes.map((wish) => wish.category ?? "").filter(Boolean),
    ownedKeys,
    seed: `${userId ?? ""}:${new Date().toISOString().slice(0, 10)}`
  }), [coreBalance, ownedKeys, userId, wishes]);

  useEffect(() => {
    if (!userId || !offers.length || tracked.current) return;
    tracked.current = true;
    trackProductEvent("small_wish_offer_shown", { keys: offers.map((offer) => offer.key).join(",") });
  }, [offers, userId]);

  if (!userId || !offers.length) return <p>{t("wishes.emptyRecommendations")}</p>;

  async function add(wish: SmallWish) {
    setError(null);
    setAdding(wish.key);
    try {
      await onAdd(wish);
      trackProductEvent("small_wish_added", { key: wish.key, kind: wish.kind, price: wish.price });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("wishes.error"));
    } finally {
      setAdding(null);
    }
  }

  const kindLabel = (wish: SmallWish) => wish.kind === "money"
    ? formatRoundedMoney(wish.price, locale)
    : t(wish.kind === "help" ? "wishes.small.kind.help" : "wishes.small.kind.habit", { days: wish.days ?? 0 });

  return (
    <section className="small-wish-options">
      <h3>{t("wishes.small.title")}</h3>
      {offers.map((wish) => (
        <article className="small-wish-option" key={wish.key}>
          <SafeImage src={wish.imageUrl} fallback={<span aria-hidden="true">{wish.emoji}</span>} />
          <div>
            <strong>{smallWishText(wish.title, locale)}</strong>
            <small>{kindLabel(wish)}</small>
          </div>
          <button className="secondary-button" type="button" disabled={adding !== null} onClick={() => void add(wish)}>
            <Plus size={16} />
            {t("wishes.small.take")}
          </button>
        </article>
      ))}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
