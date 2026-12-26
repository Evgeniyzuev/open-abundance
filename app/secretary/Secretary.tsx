"use client";
import { playLocalSpeech, preferredVoice, rememberVoice, watchVoices } from "@/lib/localSpeech";
import { testTrailSound } from "@/lib/ui/sound";
import { playAlinaClip, type Clip } from "@/lib/alinaVoice";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Coffee,
  Copy,
  Hand,
  Maximize2,
  QrCode,
  RotateCcw,
  Square,
  Users,
  X,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import {
  alinaGreetings, englishGreetings, englishHelpers, recordingUi, audioTest,
  availableVoices,
  lines,
  readScene,
  replyURL,
  scenes,
  secretaryLanguages,
  type Language,
  type Scene,
} from "@/lib/secretary";
import s from "./secretary.module.css";

export default function Secretary() {
  const [ui, setUI] = useState<Language>("ru");
  const [lang, setLang] = useState<Language>("ru");
  const [scene, setScene] = useState<Scene>("hello");
  const [reply, setReply] = useState(false);
  const [tone, setTone] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceId, setVoiceId] = useState("");
  const [recording, setRecording] = useState<"idle" | "playing" | "failed">("idle");
  const [selected, setSelected] = useState<Clip>();
  const greeting = (lang === "en" ? englishGreetings : alinaGreetings)[scene];
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState<string>("");
  const [origin, setOrigin] = useState("");
  const live = useRef<{ cancel(): void } | null>(null);
  const large = useRef<HTMLDialogElement>(null);
  const qr = useRef<HTMLDialogElement>(null);
  const l = (ru: string, en: string) => (ui === "ru" ? ru : en);
  const key = [scene, reply, tone, lang].join("/");
  const pair = lines[scene][reply ? "reply" : "open"][tone];
  const text = drafts[key] ?? pair[lang];
  const local = availableVoices(voices, lang);
  const voice = local.find((v) => v.voiceURI === voiceId) ?? local.find(v => v.default) ?? local[0];
  const url = origin ? replyURL(origin, scene, lang) : "";
  function stop() {
    if (live.current) {
      const session = live.current;
      live.current = null;
      session.cancel();
    }
    setSpeaking(false);
    setRecording("idle");
  }
  function playGreeting(clip: Clip) {
    if (live.current) {
      stop();
      if (selected === clip) return;
    }
    setSelected(clip);
    setError(false);
    const session = { cancel: () => {} };
    live.current = session;
    setRecording("playing");
    try {
      session.cancel = playAlinaClip(clip, failed => {
        if (live.current !== session) return;
        live.current = null;
        setRecording(failed ? "failed" : "idle");
      }).stop;
    } catch {
      stop();
      setRecording("failed");
    }
  }
  function reset() {
    stop();
    setCopied("");
    setError(false);
  }
  useEffect(() => {
    setOrigin(location.origin);
    const params = new URLSearchParams(location.search);
    const language = params.get("lang") === "en" ? "en" : "ru";
    setUI(language);
    setLang(language);
    setVoiceId(preferredVoice(language));
    const incoming = params.get("reply");
    if (incoming && incoming === readScene(incoming)) {
      setScene(readScene(incoming));
      setReply(true);
    }
    const synth = window.speechSynthesis;
    const refresh = () => setVoices(synth?.getVoices() ?? []);
    const unsubscribe = watchVoices(refresh);
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  function speak(test = false) {
    if (live.current) {
      stop();
      return;
    }
    if (!voice || (!test && !text.trim())) return;
    setError(false);
    try {
      const session = { cancel: () => {} };
      live.current = session;
      setSpeaking(true);
      session.cancel = playLocalSpeech(test ? audioTest[lang].phrase : text, lang, voice?.voiceURI ?? "",
        () => {}, failed => {
          if (live.current !== session) return;
          live.current = null;
          setSpeaking(false);
          setError(failed);
        });
    } catch {
      stop();
      setError(true);
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      setCopied("failed-copy");
    }
  }
  function audioButton(item: { clip: Clip; text: string; ru?: string }) {
    const playing = recording === "playing" && selected === item.clip;
    return (
      <button key={item.clip} type="button" className={s.recording} onClick={() => playGreeting(item.clip)} disabled={speaking}>
        {playing ? <Square size={18} fill="currentColor" /> : <AudioLines size={22} />}
        <span>
          <strong>{playing ? l("Стоп", "Stop") : recordingUi[ui].title}</strong>
          <span lang={lang}>{item.text}</span>
          {ui === "ru" && item.ru && <small>{item.ru}</small>}
        </span>
      </button>
    );
  }
  const icons = [Hand, Users, Coffee];
  const names = [
    l("Знакомство", "Meet"),
    l("В компанию", "Join in"),
    l("На кофе", "Coffee"),
  ];
  const tones = [
    l("С юмором", "Playful"),
    l("Вежливо", "Polite"),
    reply ? l("Отказаться", "Decline") : l("Прямо", "Direct"),
  ];
  const close = l("Закрыть", "Close");
  const empty = !text.trim();
  return (
    <main className={s.page} lang={ui}>
      <div className={s.wrap}>
        <header>
          <a href="/">✦ Open Abundance</a>
          <button onClick={() => setUI(ui === "ru" ? "en" : "ru")}>
            {l("English", "Русский")}
          </button>
        </header>
        <div className={s.hero}>
          <div>
            <small>{l("НОВА • ИИ-СЕКРЕТАРЬ", "NOVA • AI ASSISTANT")}</small>
            <h1>
              {reply
                ? l("Твой ответ", "Your reply")
                : l("Скажи за меня", "Say it for me")}
            </h1>
            <p>
              {reply
                ? l("Теперь слово за тобой.", "Your turn to speak.")
                : l(
                    "Я начну, а дальше ты.",
                    "I’ll start. You take it from there.",
                  )}
            </p>
          </div>
          <Image
            src="/characters/alina-face.webp"
            alt=""
            width={120}
            height={120}
            priority
            unoptimized
          />
        </div>
        <a className="oa-why-link" href={ui === "ru" ? "/secretary/live" : "/secretary/live?lang=en"}>{l("Свободный разговор · Поручить Алине →", "Live conversation · Ask Alina →")}</a>
        <div className={s.scenes}>
          {scenes.map((item, i) => {
            const Icon = icons[i];
            return (
              <button
                key={item}
                aria-pressed={scene === item}
                onClick={() => {
                  reset();
                  setScene(item);
                }}
              >
                <Icon size={20} />
                {names[i]}
              </button>
            );
          })}
        </div>
        <section className={s.card}>
          {!reply && audioButton(greeting)}
          {lang === "en" && (
            <details className={s.extras} onToggle={event => {
              if (!event.currentTarget.open && selected !== greeting.clip && recording === "playing") stop();
            }}>
              <summary>{l("Ещё 3 реплики Алины", "3 more phrases from Alina")}</summary>
              {englishHelpers.map(item => audioButton(item))}
            </details>
          )}
          {recording === "failed" && <p role="alert">{recordingUi[ui].error}</p>}
          <div className={s.tones}>
            {tones.map((name, i) => (
              <button
                key={i}
                aria-pressed={tone === i}
                onClick={() => {
                  reset();
                  setTone(i);
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <div className={s.row}>
            <span>{l("Язык реплики", "Speak in")}</span>
            <div className={s.lang}>
              {secretaryLanguages.map((item) => (
                <button
                  key={item}
                  aria-pressed={lang === item}
                  onClick={() => {
                    reset();
                    setLang(item);
                    setVoiceId(preferredVoice(item));
                  }}
                >
                  {item.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <textarea
            key={key}
            lang={lang}
            value={text}
            aria-label={l("Текст реплики", "Line")}
            maxLength={360}
            rows={6}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              reset();
              setDrafts({ ...drafts, [key]: e.target.value });
            }}
          />
          {text !== pair[lang] ? (
            <button
              className={s.restore}
              onClick={() => {
                reset();
                setDrafts({ ...drafts, [key]: pair[lang] });
              }}
            >
              <RotateCcw size={15} />
              {l("Вернуть шаблон", "Restore template")}
            </button>
          ) : lang !== ui ? (
            <p className={s.meaning}>{pair[ui]}</p>
          ) : null}
          <p className={s.hint}>
            {l(
              "Текст можно менять. RU и EN — отдельные версии шаблона.",
              "Edit either version. RU and EN are separate drafts.",
            )}
          </p>
          {voice ? (
            <label className={s.voice}>
              {l("Голос", "Voice")}
              <select
                value={voice.voiceURI}
                onChange={(e) => {
                  reset();
                  setVoiceId(e.target.value);
                  rememberVoice(lang, e.target.value);
                }}
              >
                {local.map((v, i) => (
                  <option key={i} value={v.voiceURI}>
                    {v.name} · {v.lang}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button
            className={s.say}
            disabled={recording === "playing" || (!speaking && (!voice || empty))}
            onClick={() => speak()}
          >
            {speaking ? (
              <>
                <Square size={19} fill="currentColor" />
                {l("Стоп", "Stop")}
              </>
            ) : (
              <>
                <AudioLines />
                {l("Сказать", "Speak")}
              </>
            )}
          </button>
          <details className={s.diagnostic}>
            <summary>{l("Проверить звук", "Check audio")}</summary>
            <div>
              <button type="button" disabled={speaking || recording === "playing"} onClick={testTrailSound}>
                {l("1. Звук Тропы", "1. Trail sound")}
              </button>
              <button type="button" disabled={speaking || recording === "playing" || !voice} onClick={() => speak(true)}>
                {audioTest[ui].label}
              </button>
            </div>
            <p>{l(
              "Нажми по очереди. Если слышна только мелодия, выключи беззвучный режим iPhone и повтори тест голоса. Если не помогло, попробуй другой голос.",
              "Tap in order. If only the tune plays, turn off Silent Mode on iPhone and test the voice again. If needed, try another voice."
            )}</p>
          </details>
          {(!voice || error) && (
            <p className={s.hint} role="status">
              {error && voice
                ? audioTest[ui].error
                : l(
                    "На устройстве нет доступного голоса для этого языка. Покажи текст или выбери другой язык.",
                    "No local voice for this language. Show the text or switch languages.",
                  )}
            </p>
          )}
          <div className={s.tools}>
            <button
              disabled={empty}
              onClick={() => {
                reset();
                large.current?.showModal();
              }}
            >
              <Maximize2 />
              {l("Крупно", "Show")}
            </button>
            <button disabled={empty} onClick={() => void copy(text)}>
              {copied === text ? <Check /> : <Copy />}
              {copied === text
                ? l("Готово", "Copied")
                : l("Копировать", "Copy")}
            </button>
            <button
              onClick={() => {
                reset();
                qr.current?.showModal();
              }}
            >
              <QrCode />
              {l("Ответ по QR", "Reply via QR")}
            </button>
          </div>
          {copied === "failed-copy" && (
            <p role="status">
              {l(
                "Выдели и скопируй текст вручную.",
                "Select and copy the text manually.",
              )}
            </p>
          )}
        </section>
        <button
          className={s.switch}
          onClick={() => {
            reset();
            setReply(!reply);
            setTone(0);
          }}
        >
          {reply
            ? l("Начать новый разговор", "Start a conversation")
            : l("Поменяться ролями", "Swap roles")}{" "}
          ↔
        </button>
        <p className={s.privacy}>
          {l(
            "Без микрофона и записи. Озвучка на устройстве.",
            "No microphone or recording. On-device speech.",
          )}
        </p>
      </div>
      <dialog ref={large} className={s.modal}>
        <button aria-label={close} onClick={() => large.current?.close()}>
          <X />
        </button>
        <p className={s.big} lang={lang}>
          {text}
        </p>
      </dialog>
      <dialog ref={qr} className={s.modal}>
        <button aria-label={close} onClick={() => qr.current?.close()}>
          <X />
        </button>
        <h2>{l("Ответить с Новой", "Reply with Nova")}</h2>
        <p>
          {l(
            "Покажи код собеседнику. Откроется шаблон ответа без твоего текста.",
            "Let them scan to open a reply template. Your text stays private.",
          )}
        </p>
        {url && <QRCodeCanvas size={222} value={url} marginSize={4} />}
        <button className={s.say} onClick={() => void copy(url)}>
          {copied === url
            ? l("Ссылка скопирована", "Link copied")
            : l("Скопировать ссылку", "Copy link")}
        </button>
        {copied === "failed-copy" && <p>{url}</p>}
      </dialog>
    </main>
  );
}
