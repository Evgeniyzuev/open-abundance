"use client";

import { useEffect, useRef, useState } from "react";
import { duoRu } from "@/lib/duo";
import { QRCodeCanvas } from "qrcode.react";
import { describeRoute, readRoute, rounds } from "@/lib/fork";
import { capturePendingReferral } from "@/lib/guestIdentity";
import { loadMyInviteCode, withInviteCode } from "@/lib/myInviteCode";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import s from "./fork.module.css";

const KEY = "oa.fork.v1";
const FIELD = "oa_fork_v1";
const scene = (id: string) => "/challenges/scenes/" + id + ".webp";

function store(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export default function Fork() {
  const [account, setAccount] = useState("");
  const [saved, setSaved] = useState("");
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState("");
  const [action, setAction] = useState("");
  const [share, setShare] = useState("");
  const qr = useRef<HTMLDivElement>(null);
  const result = describeRoute(code);
  const round = rounds[code.length];
  const storage = account ? KEY + "." + account : KEY;

  useEffect(() => {
    let active = true;
    const link = new URL("/fork", location.origin).href;
    setUrl(link);
    const params = new URLSearchParams(location.search);
    const ref = params.get("ref");
    if (ref) void capturePendingReferral(ref, location.pathname + location.search).catch(() => {});
    let guest = "";
    try {
      guest = readRoute(localStorage.getItem(KEY));
    } catch {}
    function restore(id: string, cloud: string) {
      if (!active) return;
      let local = "";
      try {
        if (id) local = readRoute(localStorage.getItem(KEY + "." + id));
      } catch {}
      const importing = params.has("resume") && guest.length === rounds.length;
      const initial = importing ? guest : local || cloud || guest;
      setAccount(id);
      setReady(true);
      setSaved(cloud);
      setCode(initial);
      setStarted(!!initial);
      if (id) {
        void loadMyInviteCode(id).then((value) => {
          if (active && value) setUrl(withInviteCode(link, value));
        });
      }
    }
    async function init() {
      try {
        const { data } = await getBrowserSupabaseClient().auth.getSession();
        const user = data.session?.user;
        const cloud = readRoute(user?.user_metadata?.[FIELD]);
        restore(user?.id ?? "", cloud.length === rounds.length ? cloud : "");
      } catch {
        restore("", "");
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  function choose(next: string, start = true) {
    setStarted(start);
    setCode(next);
    setDraft("");
    setAction("");
    setMessage("");
    setShare("");
    store(storage, next);
    if (!account && !next) store("oa.fork.return", "");
    window.scrollTo(0, 0);
  }

  async function save() {
    if (!account) {
      if (!store(KEY, code) || !store("oa.fork.return", String(Date.now()))) {
        setMessage("Браузер блокирует сохранение. Скачай карточку перед входом.");
        return;
      }
      location.assign("/?auth=signin");
      return;
    }
    setBusy(true);
    try {
      const auth = getBrowserSupabaseClient().auth;
      if ((await auth.getSession()).data.session?.user.id !== account) throw Error();
      const { data, error } = await auth.updateUser({ data: { [FIELD]: code } });
      if (error || data.user?.user_metadata?.[FIELD] !== code) throw Error();
      setSaved(code);
      store(storage, code);
      if (localStorage.getItem(KEY) === code) store(KEY, "");
      history.replaceState(null, "", "/fork");
      setMessage("");
    } catch {
      setMessage("Не удалось сохранить в аккаунте. Проверь вход и попробуй ещё раз.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string, done: (status: string) => void) {
    try {
      await navigator.clipboard.writeText(text);
      done("Скопировано");
    } catch {
      done("Выдели и скопируй текст вручную.");
    }
  }

  async function download() {
    if (!result) return;
    try {
      const photo = new Image();
      photo.src = scene(result.image);
      await photo.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d")!;
      const scale = Math.max(1080 / photo.width, 840 / photo.height);
      ctx.drawImage(photo, (1080 - photo.width * scale) / 2, 0, photo.width * scale, photo.height * scale);
      const fade = ctx.createLinearGradient(0, 320, 0, 820);
      fade.addColorStop(0, "#102d3600");
      fade.addColorStop(1, "#102d36");
      ctx.fillStyle = fade;
      ctx.fillRect(0, 320, 1080, 1030);
      ctx.fillStyle = "#ffdf94";
      ctx.font = "bold 34px sans-serif";
      ctx.fillText("РАЗВИЛКА    /    OPEN ABUNDANCE", 64, 754);
      ctx.fillStyle = "white";
      ctx.font = "bold 86px sans-serif";
      ctx.fillText(result.name, 60, 870, 960);
      ctx.font = "42px sans-serif";
      ctx.fillText("Мне важно " + result.path.wish, 64, 960, 956);
      ctx.fillText("А куда свернёшь ты?", 64, 1130);
      ctx.font = "30px sans-serif";
      ctx.fillText(url, 64, 1210, 680);
      ctx.drawImage(qr.current!.querySelector("canvas")!, 796, 1050, 224, 224);
      const a = document.createElement("a");
      a.download = "razvilka.png";
      a.href = canvas.toDataURL();
      a.click();
    } catch {
      setShare("Картинка не загрузилась. Попробуй ещё раз или скопируй ссылку.");
    }
  }

  return (
    <main className={s.page} lang="ru">
      <header>
        <a href="/">Open Abundance</a>
        <a href="/duo">{duoRu.brand} ↗</a>
      </header>
      {!started ? (
        <section className={s.intro}>
          <img src={scene("first_step_motive")} alt="Тропа в горах" />
          <div>
            <small>12 выборов · около 2 минут</small>
            <h1>Куда тебя тянет?</h1>
            <p>
              Я Алина. Покажу тебе четыре картинки за раз. Выбирай ту, в которой хочется оказаться. А потом вместе
              заглянем в три версии твоего будущего.
            </p>
            <button disabled={!ready} onClick={() => choose("")}>
              Начать путешествие →
            </button>
            <p>Бесплатно · Без регистрации</p>
          </div>
        </section>
      ) : result ? (
        <>
          <button disabled={busy} className={s.light} onClick={() => choose(code.slice(0, -1))}>
            ← Изменить последний выбор
          </button>
          <section><a href="/duo">{duoRu.entry} →</a></section>
          <section className={s.hero}>
            <img src={scene(result.image)} alt="" />
            <div>
              <small>Твой архетип</small>
              <h1>{result.name}</h1>
              Мне важно {result.path.wish}
            </div>
          </section>
          <section>
            <h2>
              <img className={s.avatar} src="/feed/mentors/alina-agitova-avatar.jpg" alt="" />
              Алина · мой разбор
            </h2>
            <p>{result.reading}</p>
            <small>Это подсказка для размышления. Решать, что тебе подходит, только тебе.</small>
          </section>
          <section>
            <h2>Три версии будущего</h2>
            {result.futures.map(([title, text], i) => (
              <article key={title}>
                <b>
                  0{i + 1}　{title}
                </b>
                <p>{text}</p>
              </article>
            ))}
          </section>
          <section>
            <small>Твой шаг · 2 минуты</small>
            <h2>
              <label htmlFor="step">{result.path.prompt}</label>
            </h2>
            <textarea
              id="step"
              rows={3}
              value={draft}
              maxLength={500}
              placeholder={result.path.example}
              onChange={(e) => {
                setDraft(e.target.value);
                setAction("");
              }}
            />
            <button disabled={!draft.trim()} onClick={() => copy(draft, setAction)}>
              Скопировать в буфер
            </button>
            <small role="status">{action || "Черновик останется только на этом экране."}</small>
          </section>
          <section>
            <h2>Сохранить маршрут</h2>
            <p>
              {account
                ? "В аккаунте сохранится один результат вместе с 12 выборами."
                : "После входа вернись к разбору и подтверди сохранение в аккаунте."}
            </p>
            <button disabled={busy || saved === code} onClick={save}>
              {saved === code
                ? "✓ Сохранено в аккаунте"
                : busy
                  ? "Сохраняю…"
                  : account
                    ? saved
                      ? "Заменить сохранённый результат"
                      : "Сохранить в аккаунте"
                    : "Войти и сохранить"}
            </button>
            {message && <p role="status">{message}</p>}
          </section>
          <section>
            <h2>Поделиться карточкой</h2>
            <p>На картинке будут архетип, главное желание и QR-код. Ответы останутся у тебя.</p>
            <div ref={qr} hidden>
              <QRCodeCanvas value={url} size={448} marginSize={4} />
            </div>
            <button onClick={download}>Скачать карточку PNG</button>
            <button className={s.light} onClick={() => copy(url, setShare)}>
              Скопировать ссылку
            </button>
            <small role="status">{share}</small>
            <small>
              {url.includes("?ref=")
                ? "Твоя реферальная ссылка"
                : "Обычная ссылка" +
                  (account
                    ? ". Реферальный код пока недоступен."
                    : ". Войди, чтобы добавить свой реферальный код.")}
            </small>
            <a href={url}>{url}</a>
          </section>
          <button className={s.light} disabled={busy} onClick={() => choose("")}>
            Пройти заново
          </button>
        </>
      ) : (
        <div aria-live="polite">
          <div className={s.row}>
            <button onClick={() => choose(code.slice(0, -1), !!code)}>← Назад</button>
            <b>
              {code.length + 1} / {rounds.length}
            </b>
          </div>
          <progress value={code.length + 1} max={rounds.length} />
          <h1>{round[0]}</h1>
          <div className={s.grid} key={code}>
            {round.slice(1).map((choice, i) => {
              const [, label, image] = choice;
              return (
                <button key={image} onClick={() => choose(code + i)}>
                  <img alt="" src={scene(image)} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {saved && saved !== code && (
        <button className={s.light} onClick={() => choose(saved)}>
          Открыть сохранённый маршрут
        </button>
      )}
    </main>
  );
}
