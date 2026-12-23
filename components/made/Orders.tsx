"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Send } from "lucide-react";
import { NAME_MAX, PROMPT_MAX, PROMPT_MIN } from "@/lib/contentOrderLimits";
import type { MadeLang } from "@/lib/aiMade";
import { trackProductEvent } from "@/lib/productAnalytics";
import { apiJson, shrinkImage, uploadWithPresign } from "./orderClient";
import s from "./made.module.css";

type Order = {
  id: string;
  prompt: string;
  recipientName: string;
  referenceUrl: string | null;
  status: "queued" | "in_work" | "done" | "failed" | "cancelled";
  resultUrl: string | null;
  note: string;
  rating: "love" | "ok" | "bad" | null;
  feedback: string;
  createdAt: string;
};

const T = {
  title: { ru: "Открытка по твоему описанию", en: "A postcard from your description" },
  test: { ru: "Тест", en: "Test" },
  intro: { ru: "Опиши картинку и приложи референс, если хочешь. ИИ нарисует, и открытка придёт сюда.", en: "Describe the picture and attach a reference if you like. The AI draws it and the postcard comes back here." },
  prompt: { ru: "Что нарисовать", en: "What to draw" },
  promptPlaceholder: { ru: "Например: зимний лес на закате, лисёнок в шарфе держит фонарик, тёплые цвета, акварель", en: "E.g. a winter forest at sunset, a fox cub in a scarf holding a lantern, warm colours, watercolour" },
  name: { ru: "Имя на открытке (необязательно)", en: "Name on the postcard (optional)" },
  reference: { ru: "Референс (необязательно)", en: "Reference (optional)" },
  addReference: { ru: "Добавить картинку", en: "Add a picture" },
  consent: { ru: "Понимаю, что картинку обработает ChatGPT (OpenAI). Не загружаю фото детей и чужих людей без их согласия.", en: "I understand the picture will be processed by ChatGPT (OpenAI). I do not upload photos of children or of other people without their consent." },
  send: { ru: "Заказать", en: "Order" },
  sending: { ru: "Отправляю…", en: "Sending…" },
  mine: { ru: "Мои заказы", en: "My orders" },
  queued: { ru: "В очереди", en: "Queued" },
  in_work: { ru: "Рисуется", en: "Being drawn" },
  done: { ru: "Готово", en: "Ready" },
  failed: { ru: "Не получилось", en: "Could not make it" },
  cancelled: { ru: "Отменён", en: "Cancelled" },
  howLike: { ru: "Как тебе?", en: "How do you like it?" },
  love: { ru: "Супер", en: "Love it" },
  ok: { ru: "Нормально", en: "OK" },
  bad: { ru: "Не то", en: "Not it" },
  feedbackPlaceholder: { ru: "Что понравилось, что поправить (необязательно)", en: "What you liked, what to change (optional)" },
  saveFeedback: { ru: "Отправить отзыв", en: "Send feedback" },
  thanks: { ru: "Спасибо за отзыв!", en: "Thanks for the feedback!" },
  download: { ru: "Скачать", en: "Download" },
  error: { ru: "Не получилось отправить. Попробуй ещё раз.", en: "Could not send. Please try again." },
  limit: { ru: "Пока хватит заказов: дождись готовых.", en: "Enough orders for now: wait for the ready ones." }
} satisfies Record<string, { ru: string; en: string }>;

export default function Orders({ lang }: { lang: MadeLang }) {
  const t = (key: keyof typeof T) => T[key][lang];
  const [allowed, setAllowed] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [prompt, setPrompt] = useState("");
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function load() {
    const result = await apiJson("/api/content-orders").catch(() => null);
    if (!result?.ok) return;
    setAllowed(Boolean(result.data.canOrder));
    setOrders(result.data.orders ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!allowed) return null;

  const ready = Array.from(prompt.trim()).length >= PROMPT_MIN && (!file || consent) && !busy;

  async function submit() {
    setBusy(true);
    setMessage(null);
    try {
      const referenceKey = file ? await uploadWithPresign("/api/content-orders/reference", await shrinkImage(file)) : null;
      const result = await apiJson("/api/content-orders", {
        method: "POST",
        body: JSON.stringify({ kind: "postcard_art", prompt, recipientName: name, referenceKey, referenceConsent: Boolean(file && consent) })
      });
      if (!result.ok) {
        setMessage(result.status === 429 ? t("limit") : t("error"));
        return;
      }
      trackProductEvent("made_order_created", { kind: "postcard_art", reference: Boolean(file) });
      setPrompt("");
      setName("");
      setFile(null);
      setConsent(false);
      setOrders((current) => [result.data.order, ...current]);
    } catch {
      setMessage(t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={s.maker} id="orders">
      <div className={s.itemHead}>
        <h2>{t("title")}</h2>
        <span className={s.badgeSoon}>{t("test")}</span>
      </div>
      <p className={s.orderIntro}>{t("intro")}</p>
      <div className={s.form}>
        <label>
          {t("prompt")}
          <textarea value={prompt} maxLength={PROMPT_MAX} rows={4} placeholder={t("promptPlaceholder")} onChange={(e) => setPrompt(e.target.value)} />
        </label>
        <label>
          {t("name")}
          <input value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className={s.refRow}>
          <span>{t("reference")}</span>
          {preview ? <img src={preview} alt="" className={s.refPreview} /> : null}
          <button type="button" className={s.secondary} onClick={() => fileInput.current?.click()}>
            <ImagePlus size={18} /> {t("addReference")}
          </button>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        {file ? (
          <label className={s.consent}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{t("consent")}</span>
          </label>
        ) : null}
        <button type="button" className={s.primary} disabled={!ready} onClick={() => void submit()}>
          <Send size={18} /> {busy ? t("sending") : t("send")}
        </button>
        {message ? <p className={s.error} role="alert">{message}</p> : null}
      </div>
      {orders.length ? (
        <div className={s.orders}>
          <h3>{t("mine")}</h3>
          {orders.map((order) => (
            <OrderItem key={order.id} order={order} lang={lang} onChange={(next) => setOrders((list) => list.map((o) => (o.id === next.id ? next : o)))} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function OrderItem({ order, lang, onChange }: { order: Order; lang: MadeLang; onChange: (order: Order) => void }) {
  const t = (key: keyof typeof T) => T[key][lang];
  const [rating, setRating] = useState(order.rating);
  const [text, setText] = useState(order.feedback);
  const [saved, setSaved] = useState(false);

  async function send(nextRating = rating) {
    if (!nextRating) return;
    const result = await apiJson("/api/content-orders", { method: "PATCH", body: JSON.stringify({ id: order.id, rating: nextRating, text }) });
    if (result.ok) {
      onChange(result.data.order);
      setSaved(true);
      trackProductEvent("made_order_feedback", { rating: nextRating, text: Boolean(text.trim()) });
    }
  }

  return (
    <article className={s.order}>
      <div className={s.orderHead}>
        <span className={order.status === "done" ? s.badgeFree : s.badgeSoon}>{t(order.status)}</span>
        <small>{new Date(order.createdAt).toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB")}</small>
      </div>
      <p className={s.orderPrompt}>{order.prompt}</p>
      {order.resultUrl ? (
        <>
          <img src={order.resultUrl} alt={order.prompt} className={s.orderResult} />
          <a className={s.secondary} href={order.resultUrl} download target="_blank" rel="noreferrer">
            <Download size={18} /> {t("download")}
          </a>
        </>
      ) : null}
      {order.note ? <p className={s.note}>{order.note}</p> : null}
      {order.status === "done" || order.status === "failed" ? (
        <div className={s.feedback}>
          <strong>{t("howLike")}</strong>
          <div className={s.chips}>
            {(["love", "ok", "bad"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={rating === value} onClick={() => { setRating(value); setSaved(false); void send(value); }}>
                {value === "love" ? "😍 " : value === "ok" ? "🙂 " : "😕 "}{t(value)}
              </button>
            ))}
          </div>
          {rating ? (
            <>
              <textarea rows={2} maxLength={1000} value={text} placeholder={t("feedbackPlaceholder")} onChange={(e) => { setText(e.target.value); setSaved(false); }} />
              <button type="button" className={s.secondary} onClick={() => void send()}>{t("saveFeedback")}</button>
            </>
          ) : null}
          {saved ? <p className={s.status}>{t("thanks")}</p> : null}
        </div>
      ) : null}
    </article>
  );
}
