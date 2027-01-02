"use client";
import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { useUserContext } from "@/components/UserProvider";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { studioInvite } from "@/lib/studio";
import { paint, picture, record } from "./film";
import s from "./studio.module.css";

type Task = {
  id: string;
  logic: string | null;
  ru: string;
  en: string;
  core: number;
  wallet: number;
  level: number | null;
};
export default function Studio({ tasks }: { tasks: Task[] }) {
  const { user, locale, authResolved } = useUserContext();
  const ru = locale === "ru";
  const l = (a: string, b: string) => (ru ? a : b);
  const [values, setValues] = useState(["", "", ""]);
  const defaults = ru
    ? [
        "Мой офис теперь у моря",
        "Я создаю игры с друзьями",
        "И пятницы у нас свободны",
      ]
    : [
        "My office overlooks the sea",
        "I make games with friends",
        "And Fridays are ours",
      ];
  const [role, setRole] = useState(0);
  const roles = [
    [
      l("Автор", "Creator"),
      l(
        "Сними свой день и предложи местной кофейне такой же ролик.",
        "Make a short and offer a similar one to a local café.",
      ),
      "first_post_published",
      "acquisition_publications_milestone",
    ],
    [
      l("Разработчик", "Developer"),
      l(
        "Проверь один сценарий ОА. Опиши проблему и покажи исправление в прототипе.",
        "Test a flow in OA. Explain a problem and prototype a fix.",
      ),
      "app_testing_feedback",
    ],
    [
      l("Дизайнер", "Designer"),
      l(
        "Собери три обложки для одной истории. Спроси автора, какую он бы выбрал.",
        "Create three covers for one story. Ask the author to choose.",
      ),
      "skill_profile_completed",
    ],
    [
      l("Наставник", "Mentor"),
      l(
        "Помоги новичку пройти первый шаг и попроси отзыв.",
        "Help a newcomer take a first step and ask for feedback.",
      ),
      "has_referral",
    ],
    [
      l("Организатор", "Organizer"),
      l(
        "Собери идеи для общего проекта и найди первого участника.",
        "Collect project ideas and find a first contributor.",
      ),
      "ai_essay_review",
    ],
  ];
  const [price, setPrice] = useState("10"),
    [count, setCount] = useState("3");
  const [link, setLink] = useState<{ owner: string; url: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const [photo, setPhoto] = useState("");
  const [images, setImages] = useState<HTMLImageElement[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState<{
    url: string;
    key: string;
    ext: string;
  } | null>(null);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    if (location.hash === "#paths")
      document.getElementById("paths")?.scrollIntoView();
  }, []);
  const qr = useRef<HTMLCanvasElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const owner = user?.id ?? "guest";
  const url = link?.owner === owner ? link.url : "";
  const key = JSON.stringify([url, values, photo, ru]);
  useEffect(() => {
    if (!authResolved) return;
    let live = true;
    async function prepare() {
      let code = null;
      if (owner !== "guest") {
        const res = await fetchWithSupabaseAuth(
          "/api/referrals/me",
          { cache: "no-store" },
          { authRequired: true },
        );
        const data = await res.json();
        if (!res.ok || !data.available || !data.code) throw new Error();
        code = data.code;
      }
      const task = new URLSearchParams(location.search).get("task");
      if (live)
        setLink({ owner, url: studioInvite(location.origin, code, task) });
    }
    prepare().catch(() => {
      if (live) setLink({ owner, url: "" });
    });
    return () => {
      live = false;
    };
  }, [authResolved, owner, retry]);
  useEffect(() => {
    let live = true;
    setImages([]);
    Promise.all(
      [
        photo || "/why/friday.webp",
        "/why/workshop.webp",
        "/why/evening.webp",
      ].map(picture),
    )
      .then((items) => {
        if (live) setImages(items);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
      if (photo) URL.revokeObjectURL(photo);
    };
  }, [photo]);
  useEffect(
    () => () => {
      if (saved) URL.revokeObjectURL(saved.url);
    },
    [saved],
  );
  const [play, setPlay] = useState(0);
  const [progress, setProgress] = useState(0);
  function showPreview() {
    canvas.current?.scrollIntoView({ block: "center" });
  }
  useEffect(() => {
    if (!url || !images.length) return;
    const controller = new AbortController();
    const draw = (time: number) => {
      paint(
        canvas.current!,
        images,
        values.map((v, i) => v.trim() || defaults[i]),
        qr.current!,
        time,
        ru,
      );
      setProgress(Math.floor(time));
    };
    draw(0);
    if (busy) {
      record(canvas.current!, draw, controller.signal)
        .then((blob) => {
          if (!controller.signal.aborted)
            setSaved({
              key,
              url: URL.createObjectURL(blob),
              ext: blob.type === "video/mp4" ? "mp4" : "webm",
            });
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false);
        });
    } else if (play) {
      const start = performance.now();
      const timer = window.setInterval(() => {
        const time = (performance.now() - start) / 1000;
        draw(Math.min(time, 9));
        if (time >= 9) clearInterval(timer);
      }, 50);
      return () => clearInterval(timer);
    }
    return () => controller.abort();
  }, [url, images, values, play, busy, key, ru]); // eslint-disable-line react-hooks/exhaustive-deps
  const story = l("Моя жизнь через 10 лет", "My life in 10 years");
  const caption =
    l(
      "А каким будет твой день через 10 лет? Сделай свой ролик",
      "What will your day look like in ten years? Make yours",
    ) +
    (user
      ? l(
          " по моей пригласительной ссылке. Я могу получить бонус.",
          " with my invite. I may earn a bonus.",
        )
      : "");
  const examples = tasks
    .filter((t) => roles[role].slice(2).includes(t.logic ?? ""))
    .slice(0, 3);
  return (
    <main className={s.page}>
      <header>
        <a href="/">← Open Abundance</a>
        <a href="#paths">{l("Кем я могу стать?", "Explore roles")} ↓</a>
      </header>
      <section className={s.grid}>
        <div className={s.preview}>
          <canvas width={720} height={1280} ref={canvas} aria-label={story} />
          {url && (
            <div hidden>
              <QRCodeCanvas value={url} ref={qr} size={204} marginSize={4} />
            </div>
          )}
        </div>
        <div>
          <small>OA STUDIO　 /　 9:16　 /　 9 {l("сек", "sec")}</small>
          <h1>{story}</h1>
          <p>
            {l(
              "Представь одну пятницу. Где ты просыпаешься? Чем занят день? С кем встречаешь вечер?",
              "Picture a Friday. Where do you wake up? What do you do? Who joins you in the evening?",
            )}
          </p>
          <fieldset disabled={busy}>
            {values.map((v, i) => (
              <label key={i}>
                {
                  (ru
                    ? ["Утро", "День", "Вечер"]
                    : ["Morning", "Day", "Evening"])[i]
                }
                <input
                  maxLength={36}
                  placeholder={defaults[i]}
                  value={v}
                  onChange={(e) => {
                    setPlay(0);
                    setValues(
                      values.map((old, j) => (j === i ? e.target.value : old)),
                    );
                  }}
                />
              </label>
            ))}
            <label>
              {l("Своё фото для утра · по желанию", "Optional morning photo")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError(false);
                  setPhoto(URL.createObjectURL(file));
                  e.target.value = "";
                }}
              />
            </label>
            {photo && (
              <button
                onClick={() => {
                  setPhoto("");
                  setError(false);
                }}
              >
                {l("Вернуть иллюстрацию", "Use artwork")}
              </button>
            )}
          </fieldset>
          <p>
            {l(
              "Текст и фото остаются на устройстве. В готовом видео они видны всем, кому ты его отправишь.",
              "Text and photo stay on this device. Anyone you send the video to can see them.",
            )}
          </p>
          {link?.owner === owner && !url ? (
            <button onClick={() => setRetry(retry + 1)}>
              {l("Загрузить личную ссылку ещё раз", "Retry invite link")}
            </button>
          ) : null}
          <div className={s.row}>
            <button
              disabled={busy || !url || !images.length}
              onClick={() => {
                showPreview();
                setPlay(play + 1);
              }}
            >
              ▷ {l("Смотреть", "Preview")}
            </button>
            <button
              className={s.cta}
              disabled={busy || !url || !images.length}
              onClick={() => {
                showPreview();
                setError(false);
                setPlay(0);
                setBusy(true);
              }}
            >
              {busy ? progress + " / 9" : l("Собрать видео", "Make video")}
            </button>
          </div>
          {busy && (
            <p>{l("Оставь вкладку открытой.", "Keep this tab visible.")}</p>
          )}
          {error && (
            <p role="alert">
              {l(
                "Проверь фото или попробуй другой браузер. Можно записать просмотр с экрана.",
                "Check your photo or browser. You can also screen record the preview.",
              )}
            </p>
          )}
          {saved?.key === key && (
            <a
              className={s.cta}
              href={saved.url}
              download={"oa-future." + saved.ext}
            >
              {l("Скачать", "Download")} · {saved.ext.toUpperCase()}
            </a>
          )}
        </div>
      </section>
      <section>
        <h2>{l("Сделай так же", "Make yours")}</h2>
        <p>
          {user
            ? l(
                "QR и подпись ведут в студию с твоим кодом. Бонусы зависят от действий приглашённого по правилам ОА. Просмотр ролика сам по себе не оплачивается.",
                "QR and caption carry your invite. Rewards depend on the invitee’s actions under OA rules. Views alone do not pay.",
              )
            : l(
                "Сейчас QR ведёт в студию без личного кода. Для реферальных бонусов войди в ОА и создай ролик заново.",
                "Guest QR has no referral code. Sign in to OA and make a new video to use your invite.",
              )}
        </p>
        {url && (
          <>
            <textarea
              aria-label={l("Подпись и ссылка", "Caption and link")}
              readOnly
              value={caption + " " + url}
              onFocus={(e) => e.target.select()}
            />
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(caption + " " + url);
                  setCopied(url);
                } catch {
                  document.querySelector("textarea")?.select();
                }
              }}
            >
              {copied === url
                ? l("Скопировано", "Copied")
                : l("Скопировать подпись и ссылку", "Copy caption and link")}
            </button>
            {user && (
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied("url:" + url);
                  } catch {
                    window.prompt(
                      l("Ссылка для проверки публикации", "Publication link"),
                      url,
                    );
                  }
                }}
              >
                {copied === "url:" + url
                  ? l("Скопировано", "Copied")
                  : l("Только ссылка для проверки", "Copy link only")}
              </button>
            )}
          </>
        )}
      </section>
      <section id="paths">
        <small>01　 /　 30</small>
        <h2>{l("Кем я могу стать в ОА?", "Who could I become in OA?")}</h2>
        <div className={s.row}>
          {roles.map(([title], i) => (
            <button
              key={title}
              aria-pressed={i === role}
              onClick={() => setRole(i)}
            >
              {title}
            </button>
          ))}
        </div>
        <h3>{roles[role][1]}</h3>
        <a
          href={
            ru
              ? "/guide/podrabotka-s-ii#offer"
              : "/en/guide/ai-side-income#offer"
          }
        >
          {l("Составить предложение для заказчика", "Draft an offer")} →
        </a>
        <p>
          {l(
            "Первая неделя — проба. Во вторую собери пример, в третью покажи его заказчику, в четвёртую попроси отзыв и обсуди повторный заказ.",
            "Week one is for exploring. Build a sample in week two, pitch it in week three and ask for feedback and repeat work in week four.",
          )}
        </p>
        <div className={s.row}>
          {[price, count].map((v, i) => (
            <label key={i}>
              {i
                ? l("Заказов в месяц", "Jobs per month")
                : l("Цена заказа, $", "Fee, $")}
              <input
                inputMode="numeric"
                value={v}
                onChange={(e) =>
                  (i ? setCount : setPrice)(
                    e.target.value.replace(/\D/g, "").slice(0, 5),
                  )
                }
              />
            </label>
          ))}
        </div>
        <h3>
          {Number(price) * Number(count)} $ ·{" "}
          {l("пример выручки до расходов", "example gross revenue")}
        </h3>
        <p>
          {l(
            "Это твой расчёт. Заказы и доход не гарантированы. Ниже — системные задания, доступ зависит от уровня и условий. Ядро вывести нельзя.",
            "Your scenario only. Work and income are not guaranteed. System tasks depend on level and eligibility. Core cannot be withdrawn.",
          )}
        </p>
        {examples.map((t) => (
          <p key={t.id}>
            <b>{ru ? t.ru : t.en}</b> · {l("ур.", "lvl")} {t.level} · {l("Ядро", "Core")} +
            {t.core} $ · {l("Кошелёк", "Wallet")} +{t.wallet} $
          </p>
        ))}
        {!examples.length && (
          <p>
            {l(
              "Сейчас в подборке нет заданий для этой роли.",
              "No matching tasks right now.",
            )}
          </p>
        )}
        <a
          className={s.cta}
          href="/?view=challenges&utm_source=studio&utm_campaign=future10"
        >
          {l("Открыть задания", "Browse tasks")} →
        </a>
      </section>
    </main>
  );
}
