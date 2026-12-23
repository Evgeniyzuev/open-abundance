"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Upload } from "lucide-react";
import { apiJson, uploadWithPresign } from "@/components/made/orderClient";
import s from "@/components/made/made.module.css";

type WorkerOrder = {
  id: string;
  status: string;
  recipientName: string;
  prompt: string;
  referenceUrl: string | null;
  createdAt: string;
  brief: string;
  stale?: boolean;
  resultUrl?: string | null;
  note?: string;
  rating?: string | null;
  feedback?: string;
};

/**
 * Operator screen of content orders (docs/CONTENT_ON_DEMAND_PLAN.md §8б): take an order, copy the task into ChatGPT
 * together with the reference, upload the finished picture. Only growth operators get data; others see «нет доступа».
 */
export default function Queue() {
  const [orders, setOrders] = useState<WorkerOrder[]>([]);
  const [finished, setFinished] = useState<WorkerOrder[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "denied">("loading");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const result = await apiJson("/api/internal/content-orders?done=1").catch(() => null);
    if (!result?.ok) return setState("denied");
    setOrders(result.data.orders ?? []);
    setFinished(result.data.finished ?? []);
    setState("ok");
  }

  useEffect(() => {
    void load();
  }, []);

  async function act(id: string, body: Record<string, unknown>) {
    setError(null);
    const result = await apiJson(`/api/internal/content-orders/${id}`, { method: "POST", body: JSON.stringify(body) });
    if (!result.ok) setError(`${body.action}: ${result.data.error ?? result.status}`);
    await load();
    return result.ok;
  }

  async function upload(order: WorkerOrder, file: File) {
    setError(null);
    try {
      if (order.status !== "in_work" && !(await act(order.id, { action: "claim" }))) return;
      const key = await uploadWithPresign(`/api/internal/content-orders/${order.id}`, file, { action: "presign" });
      await act(order.id, { action: "complete", key });
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "upload failed");
    }
  }

  if (state === "loading") return <main className={s.page}><p className={s.hero}>…</p></main>;
  if (state === "denied") return <main className={s.page}><p className={s.hero}>Нет доступа. Войди в Open Abundance аккаунтом оператора и открой страницу снова.</p></main>;

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <h1>Очередь заказов</h1>
        <p>Возьми заказ, скопируй задание в ChatGPT, приложи референс (если есть), нарисуй и загрузи готовую картинку. Человек получит пуш.</p>
      </header>
      {error ? <p className={`${s.error} ${s.hero}`}>{error}</p> : null}
      <section className={`${s.catalog} ${s.queue}`}>
        {orders.length === 0 ? <p>Заказов нет.</p> : null}
        {orders.map((order) => (
          <QueueItem key={order.id} order={order} onAct={(body) => void act(order.id, body)} onUpload={(file) => void upload(order, file)} />
        ))}
      </section>
      {finished.length ? (
        <section className={`${s.catalog} ${s.queue}`} style={{ marginTop: 24 }}>
          <h2>Готовые и отзывы</h2>
          {finished.map((order) => (
            <article key={order.id} className={s.item}>
              <div className={s.itemHead}>
                <span className={order.status === "done" ? s.badgeFree : s.badgeSoon}>{order.status}</span>
                <small>{order.rating ? `Оценка: ${order.rating}` : "Без отзыва"}</small>
              </div>
              <p>{order.prompt}</p>
              {order.resultUrl ? <img src={order.resultUrl} alt="" className={s.orderResult} /> : null}
              {order.feedback ? <blockquote className={s.example}>{order.feedback}</blockquote> : null}
              {order.note ? <small className={s.note}>{order.note}</small> : null}
            </article>
          ))}
        </section>
      ) : null}
    </main>
  );
}

function QueueItem({ order, onAct, onUpload }: { order: WorkerOrder; onAct: (body: Record<string, unknown>) => void; onUpload: (file: File) => void }) {
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  return (
    <article className={s.item}>
      <div className={s.itemHead}>
        <span className={s.badgeSoon}>{order.status === "in_work" ? (order.stale ? "взят давно" : "в работе") : "в очереди"}</span>
        <small>{new Date(order.createdAt).toLocaleString("ru-RU")}</small>
      </div>
      <pre className={s.brief}>{order.brief}</pre>
      {order.referenceUrl ? (
        <a href={order.referenceUrl} target="_blank" rel="noreferrer" download>
          <img src={order.referenceUrl} alt="Референс" className={s.refPreview} style={{ width: 120, height: 120 }} />
        </a>
      ) : null}
      <div className={s.actions}>
        <button type="button" className={s.secondary} onClick={() => void navigator.clipboard.writeText(order.brief).then(() => setCopied(true))}>
          {copied ? <Check size={18} /> : <Copy size={18} />} Скопировать задание
        </button>
        {order.status !== "in_work" ? <button type="button" className={s.secondary} onClick={() => onAct({ action: "claim" })}>Взять</button> : null}
        <label className={s.primary}>
          <Upload size={18} /> Загрузить готовую
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) onUpload(file); }} />
        </label>
      </div>
      <div className={s.actions}>
        <input className={s.noteInput} value={note} placeholder="Почему не получилось (увидит человек)" onChange={(e) => setNote(e.target.value)} />
        <button type="button" className={s.secondary} disabled={!note.trim()} onClick={() => onAct({ action: "fail", note })}>Не получилось</button>
        {order.status === "in_work" ? <button type="button" className={s.secondary} onClick={() => onAct({ action: "release" })}>Вернуть в очередь</button> : null}
      </div>
    </article>
  );
}
