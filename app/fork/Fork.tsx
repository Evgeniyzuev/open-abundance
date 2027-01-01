"use client";

import { useEffect, useRef, useState } from "react";
import { duoRu } from "@/lib/duo";
import { QRCodeCanvas } from "qrcode.react";
import { describeRoute, readRoute, rounds } from "@/lib/fork";
import { capturePendingReferral } from "@/lib/guestIdentity";
import { loadMyInviteCode, withInviteCode } from "@/lib/myInviteCode";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { forkRu as ui, mornings, trials } from "@/lib/messages/fork";
import type { Trait } from "@/lib/playGame";
import Possibilities from "./Possibilities";
import { mapRu } from "@/lib/messages/possibilities";
import Freedom from "./Freedom";
import { learnTraits, updateStoredProfile } from "@/lib/interestProfile";
import { freedom } from "@/lib/messages/freedom";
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

function Trial({ trait }: { trait: Trait }) {
  const [reply, setReply] = useState<"yes" | "no" | "later" | null>(null);
  const item = trials[trait];
  return (
    <div className={s.trial} aria-live="polite">
      <small>{ui.try}</small>
      <h2>{item.label}</h2>
      <p>{item.moment}</p>
      <p className={s.exercise}>{item.action}</p>
      {reply ? (
        <>
          <p>{reply === "yes" ? item.next : reply === "no" ? ui.pass : ui.pause}</p>
          <button className={s.light} onClick={() => setReply(null)}>{ui.again}</button>
        </>
      ) : (
        <>
          <b>{ui.question}</b>
          <div className={s.replies}>
            {(["yes", "no", "later"] as const).map(key => (
              <button key={key} className={key === "yes" ? undefined : s.light} onClick={() => setReply(key)}>
                {ui[key]}
              </button>
            ))}
          </div>
        </>
      )}
      <small>{ui.privacy}</small>
    </div>
  );
}

function Pair({ first, second }: { first: Trait; second: Trait }) {
  const [selected, select] = useState(first);
  return (
    <section>
      <h2>{ui.result}</h2>
      <div className={s.replies}>
        {[first, second].map(key => (
          <button key={key} aria-pressed={key === selected} className={key === selected ? undefined : s.light}
            onClick={() => select(key)}>{trials[key].label}</button>
        ))}
      </div>
      <Trial key={selected} trait={selected} />
    </section>
  );
}

export default function Fork() {
  const [account, setAccount] = useState("");
  const [saved, setSaved] = useState("");
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [story, setStory] = useState(false);
  const [preview, setPreview] = useState<"intro" | "menu" | Trait>("intro");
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
  // A finished «Развилка» teaches the feed once per route (lib/interestProfile.ts): its two leading motives.
  useEffect(() => {
    const route = describeRoute(code);
    if (!route) return;
    try {
      if (localStorage.getItem("oa.interestProfile.fork") === code) return;
      localStorage.setItem("oa.interestProfile.fork", code);
    } catch { return; }
    updateStoredProfile((profile) => learnTraits(profile, [{ trait: route.first, signal: "want" }, { trait: route.second, signal: "more" }]));
  }, [code]);

  useEffect(() => {
    let active = true;
    if (["#freedom", "#boat"].includes(location.hash)) setStory(true);
    if (location.hash === "#map") setMapOpen(true);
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
    setPreview("intro");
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

  const openDay = <button className={s.storyEntry} onClick={() => setStory(true)}>{freedom.entry} →</button>;
  return (
    <main className={s.page} lang="ru">
      {mapOpen && ready && <Possibilities key={account} account={account} preferences={result ? [result.first, result.second] : []} close={() => {
        setMapOpen(false);
        if (location.hash === "#map") history.replaceState(history.state, "", location.pathname + location.search);
      }} />}
      {story && <Freedom openMap={() => setMapOpen(true)} direct={location.hash === "#boat"} route={result} account={account} url={url} close={() => {
        setStory(false);
        if (["#freedom", "#boat"].includes(location.hash)) history.replaceState(history.state, "", location.pathname + location.search);
      }} />}
      <header>
        <a href="/">Open Abundance</a>
        <button className={s.mapLink} onClick={() => setMapOpen(true)}>{mapRu.title}</button>
        <a href="/duo">{duoRu.brand} ↗</a>
      </header>
      {!started ? (
        preview === "intro" ? (
          <section className={s.intro}>
            <img src={scene("first_step_motive")} alt="" />
            <div>
              <small>{ui.monday}</small>
              <h1>{ui.title}</h1>
              <p>{ui.intro}</p>
              {openDay}
              <button className={s.outline} onClick={() => setPreview("menu")}>{ui.short} →</button>
              <button className={s.outline} disabled={!ready} onClick={() => choose("")}>{ui.full}</button>
              <p>{ui.hint}</p>
            </div>
          </section>
        ) : (
          <div aria-live="polite">
            <button className={s.light} onClick={() => {setPreview("intro"); window.scrollTo(0,0)}}>{ui.back}</button>
            {preview === "menu" ? (
              <>
                <h1>{ui.choose}</h1>
                <div className={s.grid}>
                  {mornings.map(key => (
                    <button key={key} onClick={() => {setPreview(key); window.scrollTo(0,0)}}>
                      <img alt="" src={scene(trials[key].image)} />
                      <span>{trials[key].label}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <section className={s.preview}>
                <img alt="" src={scene(trials[preview].image)} />
                <Trial trait={preview} />
                <button className={s.light} onClick={() => {setPreview("menu"); window.scrollTo(0,0)}}>{ui.other}</button>
              </section>
            )}
            <button disabled={!ready} onClick={() => choose("")}>{ui.full} →</button>
          </div>
        )
      ) : result ? (
        <>
          <button disabled={busy} className={s.light} onClick={() => choose(code.slice(0, -1))}>
            ← Изменить последний выбор
          </button>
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
          {openDay}
          <Pair first={result.first} second={result.second} />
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
          <section><a href="/duo">{duoRu.entry} →</a></section>
          <button className={s.light} disabled={busy} onClick={() => choose("", false)}>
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
