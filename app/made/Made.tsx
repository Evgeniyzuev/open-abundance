"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, RefreshCw, Send, Sparkles, Wind } from "lucide-react";
import {
  CARD_STYLES,
  FROM_MAX,
  MADE_ITEMS,
  MADE_TEXT,
  MADE_VIDEOS,
  MEDIA_BASE,
  NAME_MAX,
  OCCASIONS,
  WISH_MAX,
  cleanCardText,
  findOccasion,
  madeLang,
  postcardFileName,
  type CardStyleKey,
  type MadeLang,
  type OccasionKey
} from "@/lib/aiMade";
import { trackProductEvent } from "@/lib/productAnalytics";
import { drawPostcard, loadPostcardFont } from "./drawPostcard";
import Orders from "./Orders";
import s from "./made.module.css";

const LANG_KEY = "openAbundanceLocale";

function initialLang(): MadeLang {
  if (typeof window === "undefined") return "ru";
  const fromQuery = new URLSearchParams(window.location.search).get("lang");
  if (fromQuery) return madeLang(fromQuery);
  try {
    const stored = window.localStorage.getItem(LANG_KEY);
    if (stored) return madeLang(stored);
  } catch {
    /* storage may be unavailable */
  }
  return madeLang(window.navigator.language);
}

export default function Made() {
  const [lang, setLang] = useState<MadeLang>("ru");
  useEffect(() => setLang(initialLang()), []);
  const t = (key: keyof typeof MADE_TEXT) => MADE_TEXT[key][lang];

  return (
    <main className={s.page} lang={lang}>
      <nav className={s.nav}>
        <Link href="/?utm_source=made&utm_medium=made_page">
          <Wind size={22} /> Open Abundance
        </Link>
        <button type="button" className={s.lang} onClick={() => setLang(lang === "ru" ? "en" : "ru")} aria-label="Language">
          {lang === "ru" ? "EN" : "RU"}
        </button>
      </nav>
      <header className={s.hero}>
        <h1>
          <Sparkles size={28} /> {t("title")}
        </h1>
        <p>{t("intro")}</p>
      </header>

      <PostcardMaker lang={lang} />
      <Orders lang={lang} />

      <section className={s.catalog} aria-label={t("title")}>
        {MADE_ITEMS.filter((item) => item.key !== "postcard").map((item) => (
          <article key={item.key} className={s.item}>
            <div className={s.itemHead}>
              <h2>{item.title[lang]}</h2>
              <span className={item.status === "free" ? s.badgeFree : s.badgeSoon}>{item.status === "free" ? t("free") : t("soon")}</span>
            </div>
            <p>{item.what[lang]}</p>
            {item.example.kind === "text" ? (
              <blockquote className={s.example}>
                <small>{t("examples")}</small>
                {item.example.text[lang]}
              </blockquote>
            ) : null}
            {item.example.kind === "videos" ? <VideoExamples lang={lang} /> : null}
            {item.key === "poem" ? (
              <Link
                className={s.secondary}
                href={`/?ask=${encodeURIComponent(lang === "ru" ? "Напиши короткий стих-поздравление. Кому: … Повод: … Что важно упомянуть: …" : "Write a short greeting poem. To: … Occasion: … What to mention: …")}`}
                onClick={() => trackProductEvent("made_poem_ask_nova", { lang })}
              >
                {t("askNova")}
              </Link>
            ) : null}
          </article>
        ))}
      </section>

      <footer className={s.footer}>
        <Link href="/?utm_source=made&utm_medium=made_footer">{t("openApp")}</Link>
      </footer>
    </main>
  );
}

function VideoExamples({ lang }: { lang: MadeLang }) {
  return (
    <div className={s.videos}>
      {MADE_VIDEOS.map((video) => (
        <figure key={video.key}>
          <video src={`${MEDIA_BASE}/${video.video}`} poster={`${MEDIA_BASE}/${video.poster}`} controls playsInline preload="none" />
          <figcaption>{video.title[lang]}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function PostcardMaker({ lang }: { lang: MadeLang }) {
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

  useEffect(() => {
    void loadPostcardFont().then(() => setFontReady(true));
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
      footer: MADE_TEXT.footer[lang]
    }),
    [occasion, style, name, wish, from, lang]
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
