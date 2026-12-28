"use client";
import Photo from "./Photo";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Copy, Share2, Star } from "lucide-react";
import {
  duoRu as t,
  themes,
  invitation,
  cardKey,
  publicCard,
  day,
  packs,
  decode,
  encode,
  score,
  scene,
  type Round,
} from "@/lib/duo";
import { loadMyInviteCode, withInviteCode } from "@/lib/myInviteCode";
import { capturePendingReferral } from "@/lib/guestIdentity";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { trackClientEvent } from "@/lib/clientAnalytics";
import s from "./duo.module.css";

type View = "intro" | "pick" | "secret" | "invite" | "result" | "broken";
const empty = (pack: number): Round => ({
  pack,
  picks: "",
  guesses: "",
  note: "",
  star: 0,
});
function today(firstPack = 0) {
  const now = day(new Date());
  try {
    const key = "oa.duo.first.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(key, String(now - firstPack));
    const delta = now - Number(localStorage.getItem(key));
    if (Number.isSafeInteger(delta) && delta >= 0) return delta % packs.length;
  } catch {}
  return now % packs.length;
}
export default function Duo() {
  const [view, setView] = useState<View>("intro");
  const [data, setData] = useState<Round>(empty(0));
  const [guest, setGuest] = useState(false);
  const [returned, setReturned] = useState(false);
  const [daily, setDaily] = useState(0);
  const [base, setBase] = useState("");
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState(false);
  const pack = packs[data.pack];
  const key = guest ? "guesses" : "picks";
  const i = data[key].length;
  const q = pack.questions[i];
  const special = pack.questions[data.star];
  const choice = (n: number) => Number(data.picks[n]);
  const { points, surprise, hits } = score(data);
  const card = cardKey(data);
  const url = base + (card ? "&card=" + card : "") + "#" + encode(data);
  const headline = publicCard(card).headline;
  const selected = themes[data.kind ?? 0];
  const message = guest
    ? t.sendScore(points)
    : invitation(data) + " " + (data.note.trim() ? t.noteHint : t.shareText);
  const tomorrow = packs[(daily + 1) % packs.length];

  useEffect(() => {
    let active = true;
    const link = new URL("/duo?play=1", location.origin).href;
    setBase(link);
    function open() {
      const hash = location.hash.slice(1);
      const received = decode(hash);
      const index = today(received?.pack);
      setDaily(index);
      setData(received ?? empty(index));
      setGuest(!!received && !received.guesses);
      setReturned(!!received?.guesses);
      setStatus("");
      setManual(false);
      setView(
        received?.guesses
          ? "result"
          : !received &&
              (new URLSearchParams(location.search).has("play") ||
                (hash && !hash.includes("tgWebAppData=")))
            ? "broken"
            : "intro",
      );
    }
    open();
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref)
      void capturePendingReferral(
        ref,
        location.pathname + location.search,
      ).catch(() => {});
    void (async () => {
      try {
        const user = (await getBrowserSupabaseClient().auth.getSession()).data
          .session?.user;
        if (user) {
          const code = await loadMyInviteCode(user.id);
          if (active) setBase(withInviteCode(link, code));
        }
      } catch {}
    })();
    function refreshDay() {
      if (document.hidden) return;
      const next = today();
      setDaily(next);
      setData((current) => (current.picks ? current : empty(next)));
    }
    document.addEventListener("visibilitychange", refreshDay);
    window.addEventListener("hashchange", open);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", refreshDay);
      window.removeEventListener("hashchange", open);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    setStatus("");
    setManual(false);
  }, [view, i]);

  function start(index: number) {
    history.replaceState(null, "", location.pathname);
    setGuest(false);
    setReturned(false);
    setData(empty(index));
    setView("pick");
    void trackClientEvent("duo_started", { role: "author" });
  }
  function pick(n: number) {
    const next = { ...data, [key]: data[key] + n };
    setData(next);
    if (i === 4) {
      setView(guest ? "result" : "secret");
      if (guest) void trackClientEvent("duo_finished", { role: "friend" });
    }
  }
  function back() {
    if (view === "invite") {
      setView("secret");
      return;
    }
    if (!i) {
      setView("intro");
      return;
    }
    setData({ ...data, [key]: data[key].slice(0, -1) });
    setView("pick");
  }
  async function share(copy: boolean) {
    const text = message;
    try {
      if (!copy && navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(copy ? url : text + "\n" + url);
        setStatus(t.copied);
      }
      void trackClientEvent("duo_shared", {
        role: guest ? "friend" : "author",
      });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setManual(true);
    }
  }
  const sharing = (
    <>
      <button className={s.cta} onClick={() => share(false)}>
        <Share2 size={19} />
        {guest ? t.reply : t.send}
      </button>
      <button className={s.link} onClick={() => share(true)}>
        <Copy size={16} />
        {t.copy}
      </button>
      {manual && (
        <label>
          {t.manual}
          <input readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      )}
      <div role="status">{status}</div>
    </>
  );
  const tomorrowCard = (
    <aside>
      <small>{t.next}</small>
      <strong>{tomorrow.title}</strong>
      {t.return} <a href="/duo">{t.bookmark}</a>
    </aside>
  );
  return (
    <main className={s.page} lang="ru">
      <div className={s.inner}>
        <header>
          {["pick", "invite", "secret"].includes(view) ? (
            <button onClick={back} aria-label={t.back}>
              <ArrowLeft />
            </button>
          ) : (
            <a href="/">{t.home}</a>
          )}
          <b>✦ {t.brand}</b>
          <span>{view === "pick" ? `${i + 1} / 5` : "OA"}</span>
        </header>
        {view === "broken" && (
          <>
            <h1>{t.bad}</h1>
            <p>{t.retry}</p>
            <button className={s.cta} onClick={() => start(daily)}>
              {t.start}
            </button>
          </>
        )}
        {view === "intro" && base && (
          <>
            <div className={s.fan}>
              {pack.cover.map((id, j) => (
                <img
                  key={id}
                  src={scene(id)}
                  alt=""
                  style={{ zIndex: j === 1 ? 2 : 1 }}
                />
              ))}
              <b>?</b>
            </div>
            <small>{pack.title}</small>
            {guest && data.name?.trim() && (
              <div className={s.byline}>{t.sign(data.name)}</div>
            )}
            <h1>{guest ? headline : t.title}</h1>
            <p>
              {guest ? (data.note.trim() ? t.noteHint : t.accept) : t.invite}
            </p>
            <button
              className={s.cta}
              onClick={() => {
                setView("pick");
                void trackClientEvent("duo_started", {
                  role: guest ? "friend" : "author",
                });
              }}
            >
              {guest ? t.guess : t.start}
              <ArrowRight />
            </button>
            <footer>{t.intro}</footer>
            {!guest && (
              <a className={s.link} href="/fork">
                {t.fork}
              </a>
            )}
          </>
        )}
        {view === "pick" && q && (
          <section key={i}>
            <div className={s.progress}>
              {pack.questions.map((_, j) => (
                <i key={j} className={j <= i ? s.fill : ""} />
              ))}
            </div>
            <small>{guest ? t.theirs : pack.title}</small>
            <h2 aria-live="polite">{q[guest ? 1 : 0]}</h2>
            <div className={s.grid}>
              {q[2].map((id, n) => (
                <button key={id} onClick={() => pick(n)}>
                  <img alt="" src={scene(id)} />
                  <span>{q[3][n]}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {view === "secret" && (
          <>
            <h2>{t.surprise}</h2>
            <p>{t.surpriseHint}</p>
            {pack.questions.map((row, n) => (
              <button
                key={n}
                className={s.row}
                aria-pressed={data.star === n}
                onClick={() => setData({ ...data, star: n })}
              >
                <img alt="" src={scene(row[2][choice(n)])} />
                {row[3][choice(n)]}
                <Star fill={data.star === n ? "currentColor" : "none"} />
              </button>
            ))}
            <fieldset className={s.topics}>
              <legend>{t.theme}</legend>
              {themes.map((item, k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={(data.kind ?? 0) === k}
                  onClick={() => setData({ ...data, kind: k })}
                >
                  {item.tag}
                </button>
              ))}
            </fieldset>
            <label>
              {t.why}
              <textarea
                value={data.note}
                maxLength={90}
                rows={2}
                placeholder={selected.hint}
                onChange={(e) => setData({ ...data, note: e.target.value })}
              />
            </label>
            <label>
              {t.name}
              <input
                type="text"
                maxLength={32}
                placeholder={t.nickname}
                autoComplete="off"
                value={data.name ?? ""}
                onChange={(e) =>
                  setData({
                    ...data,
                    name: e.target.value.replace(
                      /[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,
                      "",
                    ),
                  })
                }
              />
            </label>
            <button
              className={s.cta}
              onClick={() => {
                setView("invite");
                void trackClientEvent("duo_finished", { role: "author" });
              }}
            >
              {t.prepare}
              <ArrowRight />
            </button>
          </>
        )}
        {view === "invite" && (
          <>
            <small>{t.preview}</small>
            <section className={s.preview}>
              <img src={scene(publicCard(card).art)} alt="" />
              <h2>{invitation(data)}</h2>
              <p>{data.note.trim() ? t.noteHint : t.shareText}</p>
            </section>
            <footer>{t.privacy}</footer>
            {sharing}
            <Photo name={data.name ?? ""} headline={headline} />
            <p>{t.sentHint}</p>
            {tomorrowCard}
          </>
        )}
        {view === "result" && (
          <>
            <section className={s.ticket}>
              <small>{returned ? t.result : pack.title}</small>
              <div className={s.points}>
                {points}
                <span> / 5</span>
              </div>
              <h2>{t.scoreTitles[points]}</h2>
              <div className={s.strip}>
                {pack.questions.map((row, n) => (
                  <div key={n}>
                    <img src={scene(row[2][choice(n)])} alt="" />
                    <b className={hits[n] ? s.fill : ""}>
                      {hits[n] ? <Check size={16} /> : "×"}
                    </b>
                  </div>
                ))}
              </div>
              <small>
                ★ {t.reveal} · {surprise ? t.hit : t.missed}
              </small>
              <h3>{special[3][choice(data.star)]}</h3>
              {data.note.trim() && (
                <details className={s.letter}>
                  <summary>💌 {t.envelope}</summary>
                  <blockquote>{data.note}</blockquote>
                </details>
              )}
            </section>
            <details>
              <summary>{t.compare}</summary>
              {pack.questions.map((row, n) => (
                <article key={n}>
                  <strong>
                    {hits[n] ? "✓" : "×"} {row[0]}
                  </strong>
                  {t.guesses} · {row[3][Number(data.guesses[n])]}
                  <br />
                  {t.actual} · {row[3][choice(n)]}
                </article>
              ))}
            </details>
            <aside>
              <small>{t.talk}</small>
              <strong>{special[4]}</strong>
            </aside>
            {returned && data.reply?.trim() && (
              <section className={s.ticket}>
                <small>{t.replyTitle}</small>
                <blockquote>{data.reply}</blockquote>
              </section>
            )}
            {guest && (
              <>
                <label>
                  {t.answerNote}
                  <textarea
                    rows={2}
                    maxLength={90}
                    value={data.reply ?? ""}
                    placeholder={t.replyExample}
                    onChange={(e) => {
                      setData({ ...data, reply: e.target.value });
                      setStatus("");
                      setManual(false);
                    }}
                  />
                </label>
                <footer>{t.replyHint}</footer>
                {sharing}
              </>
            )}
            <button
              className={guest ? s.link : s.cta}
              onClick={() => start(guest ? data.pack : daily)}
            >
              {guest ? t.swap : t.nextLink} <ArrowRight size={18} />
            </button>
            {tomorrowCard}
          </>
        )}
      </div>
    </main>
  );
}
