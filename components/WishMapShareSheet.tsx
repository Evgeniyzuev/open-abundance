"use client";

/* eslint-disable @next/next/no-img-element -- the preview is a local blob: URL drawn on a canvas. */
import { Check, Copy, Download, Share2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { postcardQr } from "@/components/made/drawPostcard";
import type { WishMapStar } from "@/components/WishMap";
import { loadMyInviteCode } from "@/lib/myInviteCode";
import { trackProductEvent } from "@/lib/productAnalytics";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { formatUsd, referralTotal, wishMapCaption, wishMapInviteLink, wishMapYear, WISHMAP_MAX_SHOWN, type ReferralAmounts } from "@/lib/wishMapShare";
import { renderWishMapCard } from "@/lib/wishMapShareCard";
import s from "./WishMapShareSheet.module.css";

const UI = {
  ru: {
    title: (year: number) => `Твой кубок ${year}`,
    say: "Картинка про тебя: твой уровень и то, к чему ты идёшь. Открытые цели быстрее находят помощь, а ты показываешь другим, что можно хотеть большего и идти к этому.",
    pick: "Что видно на картинке",
    pickHint: "Нажми на желание, чтобы скрыть его. Покажи только то, чем готов(а) делиться.",
    none: "Отметь хотя бы одно желание.",
    rewardsTitle: "Если по твоей картинке придут люди",
    people: (n: string) => `${n} человек`,
    lucky: "бывает, когда пост случайно залетает",
    rewardsNote: "Считаются не просмотры, а люди, которые зарегистрируются по твоей ссылке, сделают любое задание и пройдут «Я не робот». Сверху 10% от роста Core твоей команды, бессрочно.",
    confirmHint: "Полные суммы идут тем, кто сам прошёл «Я не робот».",
    callTitle: "Лёгкое действие. Сложный выбор.",
    callSay: "Можно оставить всё как есть. А можно показать, куда идёшь, и узнать, на что ты способен(на).",
    share: "Отправиться в путь",
    keep: "Пока оставлю себе",
    download: "Скачать картинку",
    copy: "Скопировать ссылку",
    copied: "Скопировано",
    done: "Отправлено! Кто придёт по картинке, попадёт в твою команду.",
    downloaded: "Картинка сохранена, подпись со ссылкой скопирована: вставь её в пост.",
    drawing: "Рисую…",
    close: "Закрыть"
  },
  en: {
    title: (year: number) => `Your ${year} trophy`,
    say: "A picture about you: your level and where you're heading. Open goals find help faster, and you show others it's fine to want more and go for it.",
    pick: "What the picture shows",
    pickHint: "Tap a wish to hide it. Show only what you're happy to share.",
    none: "Pick at least one wish.",
    rewardsTitle: "If people come through your picture",
    people: (n: string) => `${n} people`,
    lucky: "happens when a post takes off by chance",
    rewardsNote: "Views don't count: people do, once they sign up by your link, do any task and pass «I'm not a robot». On top: 10% of your team's Core growth, for good.",
    confirmHint: "Full amounts go to those who passed «I'm not a robot» themselves.",
    callTitle: "An easy move. A hard choice.",
    callSay: "You can leave everything as it is. Or show where you're heading and find out what you're capable of.",
    share: "Set off",
    keep: "Keep it to myself for now",
    download: "Download the picture",
    copy: "Copy the link",
    copied: "Copied",
    done: "Sent! Whoever comes through the picture joins your team.",
    downloaded: "Picture saved and the caption with the link copied: paste it into your post.",
    drawing: "Drawing…",
    close: "Close"
  }
} as const;

type Summary = { enabled?: boolean; amounts?: ReferralAmounts; viewerConfirmed?: boolean };

/**
 * «Поделиться картой»: a trophy-like 9:16 picture of the person's wish map with their invite QR, shared in one tap.
 * The person picks which wishes are shown and sees, before sharing, what 10, 100 or 1000 invited people bring.
 */
export default function WishMapShareSheet({ stars, userLevel, locale, onClose }: { stars: WishMapStar[]; userLevel: number; locale: string; onClose: () => void }) {
  const ui = UI[locale === "ru" ? "ru" : "en"];
  const year = useMemo(() => wishMapYear(new Date()), []);
  const unique = useMemo(() => {
    const seen = new Set<string>();
    return stars.filter((star) => {
      const key = star.title.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [stars]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(unique.slice(WISHMAP_MAX_SHOWN).map((star) => star.id)));
  const [link, setLink] = useState(() => wishMapInviteLink(typeof window === "undefined" ? "https://open-abundance.vercel.app" : window.location.origin, null));
  const [qr, setQr] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [status, setStatus] = useState<"" | "done" | "downloaded" | "copied">("");
  const shown = unique.filter((star) => !hidden.has(star.id));

  useEffect(() => {
    trackProductEvent("wishmap_share_opened", { wishes: unique.length });
    void (async () => {
      try {
        const { data } = await getBrowserSupabaseClient().auth.getSession();
        const user = data.session?.user ?? null;
        const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
        const metaName = [meta.full_name, meta.name, meta.first_name].find((value) => typeof value === "string" && value.trim());
        if (typeof metaName === "string") setName(metaName.trim().slice(0, 40));
        const code = await loadMyInviteCode(user?.id ?? null);
        const invite = wishMapInviteLink(window.location.origin, code);
        setLink(invite);
        setQr(await postcardQr(invite));
      } catch {
        /* the picture still works with the plain address */
      }
    })();
    void fetchWithSupabaseAuth(`/api/referrals/summary?ts=${Date.now()}`, { cache: "no-store" }, { authRequired: true })
      .then(async (response) => (response.ok ? setSummary((await response.json()) as Summary) : null))
      .catch(() => null);
  }, [unique.length]);

  useEffect(() => {
    let cancelled = false;
    void renderWishMapCard({ year, name, level: userLevel, wishes: shown, locale, link, qr })
      .then((blob) => {
        if (!cancelled) setPreview({ url: URL.createObjectURL(blob), blob });
      })
      .catch((error: unknown) => console.warn("Wish map picture failed", error));
    return () => {
      cancelled = true;
    };
    // shown is derived from hidden + unique
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden, unique, year, name, userLevel, locale, link, qr]);

  // Each new picture frees the previous one's memory once it is off the screen.
  useEffect(() => {
    if (!preview) return;
    const url = preview.url;
    return () => {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }, [preview]);

  function toggle(id: string) {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }

  async function share() {
    if (!preview || !shown.length) return;
    const caption = wishMapCaption(year, link, locale);
    const file = new File([preview.blob], `wish-map-${year}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await copyText(caption); // TikTok and Instagram drop the share text, so it waits in the clipboard
        await navigator.share({ files: [file], text: caption });
        trackProductEvent("wishmap_shared", { method: "share_sheet", wishes: shown.length });
        setStatus("done");
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) download();
      }
      return;
    }
    download();
  }

  function download() {
    if (!preview) return;
    const anchor = document.createElement("a");
    anchor.href = preview.url;
    anchor.download = `wish-map-${year}.png`;
    anchor.click();
    void copyText(wishMapCaption(year, link, locale));
    trackProductEvent("wishmap_shared", { method: "download", wishes: shown.length });
    setStatus("downloaded");
  }

  async function copyLink() {
    if (await copyText(link)) {
      trackProductEvent("wishmap_shared", { method: "copy_link", wishes: shown.length });
      setStatus("copied");
    }
  }

  const amounts = summary?.enabled !== false ? summary?.amounts : undefined;

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={s.backdrop} role="dialog" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} aria-modal="true" aria-label={ui.title(year)}>
      <div className={s.sheet}>
        <button type="button" className={s.close} aria-label={ui.close} onClick={onClose}><X size={22} /></button>
        <h2 className={s.title}>🏆 {ui.title(year)}</h2>
        <p className={s.say}>{ui.say}</p>
        <div className={s.preview}>{preview ? <img src={preview.url} alt={ui.title(year)} /> : <span>{ui.drawing}</span>}</div>

        <h3 className={s.label}>{ui.pick}</h3>
        <p className={s.hint}>{ui.pickHint}</p>
        <div className={s.chips}>
          {unique.map((star) => (
            <button key={star.id} type="button" className={s.chip} aria-pressed={!hidden.has(star.id)} onClick={() => toggle(star.id)}>
              {!hidden.has(star.id) ? <Check size={14} /> : null} {star.title}
            </button>
          ))}
        </div>
        {!shown.length ? <p className={s.warn}>{ui.none}</p> : null}

        {amounts ? (
          <div className={s.rewards}>
            <h3 className={s.label}>{ui.rewardsTitle}</h3>
            {[10, 100, 1000].map((people) => (
              <div key={people} className={s.rewardRow} data-lucky={people === 1000}>
                <span>{ui.people(people.toLocaleString(locale === "ru" ? "ru-RU" : "en-US"))}</span>
                <b>{formatUsd(referralTotal(amounts, people), locale)}</b>
                {people === 1000 ? <small>{ui.lucky}</small> : null}
              </div>
            ))}
            <p className={s.hint}>{ui.rewardsNote}</p>
            {summary?.viewerConfirmed === false ? <p className={s.hint}>{ui.confirmHint}</p> : null}
          </div>
        ) : null}

        <div className={s.actions}>
          <div className={s.call}>
            <h3>{ui.callTitle}</h3>
            <p>{ui.callSay}</p>
          </div>
          <button type="button" className={s.primary} disabled={!preview || !shown.length} onClick={() => void share()}><Share2 size={18} /> {ui.share}</button>
          <button type="button" className={s.quiet} onClick={onClose}>{ui.keep}</button>
          <div className={s.row}>
            <button type="button" className={s.ghost} disabled={!preview || !shown.length} onClick={download}><Download size={16} /> {ui.download}</button>
            <button type="button" className={s.ghost} onClick={() => void copyLink()}><Copy size={16} /> {status === "copied" ? ui.copied : ui.copy}</button>
          </div>
          {status === "done" || status === "downloaded" ? <p className={s.ok} role="status">{ui[status]}</p> : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
