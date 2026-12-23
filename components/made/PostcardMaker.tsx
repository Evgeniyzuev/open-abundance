"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, RefreshCw, Send } from "lucide-react";
import {
  CARD_STYLES,
  FROM_MAX,
  MADE_TEXT,
  POSTCARD_UTM_SOURCE,
  NAME_MAX,
  OCCASIONS,
  WISH_MAX,
  cleanCardText,
  findOccasion,
  postcardFileName,
  type CardStyleKey,
  type MadeLang,
  type OccasionKey
} from "@/lib/aiMade";
import { loadMyInviteCode } from "@/lib/myInviteCode";
import { trackProductEvent } from "@/lib/productAnalytics";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { drawPostcard, loadPostcardFont, postcardQr } from "./drawPostcard";
import s from "./made.module.css";

export default function PostcardMaker({ lang }: { lang: MadeLang }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [occasion, setOccasion] = useState<OccasionKey>("newyear");
  const [style, setStyle] = useState<CardStyleKey>("chalk");
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [wishIndex, setWishIndex] = useState(0);
  const [ownWish, setOwnWish] = useState<string | null>(null);
  const [fontReady, setFontReady] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const t = (key: keyof typeof MADE_TEXT) => MADE_TEXT[key][lang];

  const templates = findOccasion(occasion).wishes;
  const wish = ownWish ?? templates[wishIndex % templates.length][lang];

  const [qr, setQr] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    void loadPostcardFont().then(() => setFontReady(true));
    // A signed-in sender gets a QR of their invite link on the card: whoever scans it lands in OA as their referral
    // (utm_source=postcard, counted by the «Открытка близкому» task).
    void (async () => {
      try {
        const { data } = await getBrowserSupabaseClient().auth.getSession();
        const code = await loadMyInviteCode(data.session?.user.id ?? null);
        if (!code) return;
        const link = new URL(`/i/${encodeURIComponent(code)}`, window.location.origin);
        link.searchParams.set("utm_source", POSTCARD_UTM_SOURCE);
        setQr(await postcardQr(link.toString()));
      } catch {
        /* a guest's card has no QR */
      }
    })();
  }, []);

  const input = useMemo(
    () => ({
      occasion,
      style,
      name: cleanCardText(name, NAME_MAX),
      wish: cleanCardText(wish, WISH_MAX),
      from: cleanCardText(from, FROM_MAX),
      lang,
      fromPrefix: MADE_TEXT.fromPrefix[lang],
      footer: MADE_TEXT.footer[lang],
      qr,
      qrCaption: MADE_TEXT.qrCaption[lang]
    }),
    [occasion, style, name, wish, from, lang, qr]
  );

  useEffect(() => {
    if (canvasRef.current) drawPostcard(canvasRef.current, input);
  }, [input, fontReady]);

  function toBlob(): Promise<Blob | null> {
    return new Promise((resolve) => (canvasRef.current ? canvasRef.current.toBlob(resolve, "image/png") : resolve(null)));
  }

  async function save() {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = postcardFileName(occasion, name);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus(t("saved"));
    trackProductEvent("made_postcard_saved", { occasion, style, lang });
  }

  async function share() {
    const blob = await toBlob();
    if (!blob) return;
    const file = new File([blob], postcardFileName(occasion, name), { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: input.name || MADE_TEXT.makeCard[lang] });
        trackProductEvent("made_postcard_shared", { occasion, style, lang });
      } catch {
        /* the person closed the share sheet */
      }
      return;
    }
    await save();
  }

  return (
    <section className={s.maker} id="postcard">
      <div className={s.itemHead}>
        <h2>{t("makeCard")}</h2>
        <span className={s.badgeFree}>{t("free")}</span>
      </div>
      <div className={s.makerGrid}>
        <canvas ref={canvasRef} className={s.canvas} width={1080} height={1350} role="img" aria-label={input.name ? `${input.name}: ${input.wish}` : input.wish} />
        <div className={s.form}>
          <label>
            {t("forWhom")}
            <input value={name} maxLength={NAME_MAX} placeholder={t("forWhomPlaceholder")} onChange={(e) => setName(e.target.value)} />
          </label>
          <fieldset>
            <legend>{t("occasion")}</legend>
            <div className={s.chips}>
              {OCCASIONS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={occasion === item.key}
                  onClick={() => {
                    setOccasion(item.key);
                    setWishIndex(0);
                    setOwnWish(null);
                  }}
                >
                  {item.label[lang]}
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            {t("wish")}
            <textarea value={wish} maxLength={WISH_MAX} rows={4} onChange={(e) => setOwnWish(e.target.value)} />
          </label>
          <button
            type="button"
            className={s.link}
            onClick={() => {
              setOwnWish(null);
              setWishIndex((i) => i + 1);
            }}
          >
            <RefreshCw size={16} /> {t("anotherWish")}
          </button>
          <label>
            {t("from")}
            <input value={from} maxLength={FROM_MAX} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <fieldset>
            <legend>{t("style")}</legend>
            <div className={s.chips}>
              {CARD_STYLES.map((item) => (
                <button key={item.key} type="button" aria-pressed={style === item.key} onClick={() => setStyle(item.key)}>
                  {item.label[lang]}
                </button>
              ))}
            </div>
          </fieldset>
          <div className={s.actions}>
            <button type="button" className={s.primary} onClick={() => void share()}>
              <Send size={18} /> {t("share")}
            </button>
            <button type="button" className={s.secondary} onClick={() => void save()}>
              <Download size={18} /> {t("save")}
            </button>
          </div>
          {status ? <p className={s.status} role="status">{status}</p> : null}
          <small className={s.note}>{t("note")}</small>
        </div>
      </div>
    </section>
  );
}
