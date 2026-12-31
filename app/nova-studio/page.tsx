"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Music2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  RotateCcw,
  PersonStanding,
  ScanFace,
  Waves,
  Bot,
  Heart,
  Smile,
  Zap,
  Star,
  Eye,
} from "lucide-react";
import { studio } from "./stage";
import { demoAudio } from "./sound";
import type { Routine } from "@/lib/world/performance";
import { mocapTempo, type Nova3DRoom } from "@/lib/nova3d";

// Places behind Nova (lib/nova3d.ts NOVA_ROOMS); the choice is kept on this device.
const PLACES: [Nova3DRoom, string, string][] = [
  ["office", "Офис", "Office"],
  ["loft", "Лофт", "Loft"],
  ["neon", "Неон", "Neon"],
  ["sunset", "Закат", "Sunset"],
];
const PLACE_KEY = "oa.nova.studio.place";
import "./studio.css";

function demoFor(mode: Routine) {
  return mode === "hearts" ? "/heart-pop.wav" : demoAudio(mocapTempo(mode));
}

export default function NovaStudio() {
  const mount = useRef<HTMLDivElement>(null),
    audio = useRef<HTMLAudioElement>(null),
    file = useRef<HTMLInputElement>(null);
  const scene = useRef<ReturnType<typeof studio>>();
  const [en, setEn] = useState(false);
  const [mode, setMode] = useState<Routine>("hearts"),
    [place, setPlace] = useState<Nova3DRoom>("office");
  const [playing, setPlaying] = useState(false),
    [muted, setMuted] = useState(false),
    [moving, setMoving] = useState(true);
  const [track, setTrack] = useState(""),
    [tempo, setTempo] = useState(120);
  // Recorded dances (motion capture) are shown by default; ?mocap=0 hides them.
  const [mocap, setMocap] = useState(true);
  const [failed, setFailed] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    setEn(new URLSearchParams(location.search).get("lang") === "en");
    setMocap(new URLSearchParams(location.search).get("mocap") !== "0");
    // Harness only (scripts/nova-shots.mjs): ?shots=1 frame-by-frame capture, ?model= a candidate from /models/.
    const query = new URLSearchParams(location.search);
    if (query.get("shots") === "1") {
      const hooks = globalThis as {
        __novaShots?: boolean;
        __novaModel?: string;
      };
      hooks.__novaShots = true;
      if (query.get("model")) hooks.__novaModel = query.get("model")!;
    }
    setMoving(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    try {
      const saved = localStorage.getItem(PLACE_KEY);
      const known = PLACES.find(([id]) => id === saved);
      if (known) setPlace(known[0]);
    } catch {
      /* private mode: the default place */
    }
    try {
      scene.current = studio(mount.current!, audio.current!, () =>
        setFailed(true),
      );
    } catch {
      setFailed(true);
    }
    return () => {
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, []);
  // A recorded dance gets the demo at its own tempo, so the dancer moves at her real speed.
  const demoBpm = mocapTempo(mode),
    demoTempo = useRef(mocapTempo("hearts"));
  useEffect(() => {
    scene.current?.configure(mode, place, track ? tempo : demoBpm, moving);
  }, [mode, place, tempo, moving, track, demoBpm]);
  function choosePlace(next: Nova3DRoom) {
    setPlace(next);
    try {
      localStorage.setItem(PLACE_KEY, next);
    } catch {
      /* not kept */
    }
  }
  // Switching to a dance with another tempo re-makes the demo right in the tap, so phones allow it to play on.
  function choose(next: Routine) {
    setMode(next);
    const el = audio.current,
      bpm = mocapTempo(next);
    if (track || !scene.current || !el?.getAttribute("src")) return;
    if (demoTempo.current === bpm) return;
    demoTempo.current = bpm;
    const resume = !el.paused;
    scene.current.load(demoFor(next), true);
    if (resume) scene.current.play().catch(() => setError(true));
  }
  const t = (ru: string, eng: string) => (en ? eng : ru);
  async function toggle() {
    if (!audio.current || !scene.current) return;
    if (!audio.current.paused) {
      audio.current.pause();
      return;
    }
    setError(false);
    try {
      if (!audio.current.getAttribute("src")) {
        demoTempo.current = demoBpm;
        scene.current.load(demoFor(mode), true);
      }
      await scene.current.play();
    } catch {
      setError(true);
    }
  }
  function changeTrack(f?: File) {
    setError(false);
    setTrack(f?.name ?? "");
    setTempo(120);
    demoTempo.current = demoBpm;
    scene.current?.load(f ?? demoFor(mode), !f);
  }
  return (
    <main
      className="ns"
      lang={en ? "en" : "ru"}
      data-look={place === "neon"}
    >
      <header>
        <button
          aria-label={t("Назад", "Back")}
          onClick={() => {
            if (document.referrer.startsWith(location.origin + "/"))
              history.back();
            else location.assign("/");
          }}
        >
          <ArrowLeft />
        </button>
        <div>
          <small>OPEN ABUNDANCE</small>
          <h1>{t("Студия Новы", "Nova Studio")}</h1>
        </div>
        <button
          aria-label={t("Звук", "Sound")}
          aria-pressed={!muted}
          onClick={() => {
            scene.current?.mute(!muted);
            setMuted(!muted);
          }}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </header>
      <div className="ns-stage">
        <div className="ns-orbit" />
        <div className="ns-world" ref={mount} />
        {failed ? (
          <div className="ns-fallback">
            <div />
            {t("Для сцены нужен WebGL 2", "This stage needs WebGL 2")}
          </div>
        ) : null}
        <div className="ns-looks" role="group" aria-label={t("Место", "Place")}>
          {PLACES.map(([id, ru, eng]) => (
            <button
              key={id}
              aria-pressed={place === id}
              onClick={() => choosePlace(id)}
            >
              {t(ru, eng)}
            </button>
          ))}
        </div>
      </div>
      <section className="ns-console">
        <div className="ns-reactions">
          {(
            [
              ["smile", Heart, "Радость", "Joy"],
              ["wink", Eye, "Подмигнуть", "Wink"],
              ["wow", Star, "Удивление", "Surprise"],
              ["focus", Zap, "Вызов", "Focus"],
              ["laugh", Smile, "Смех", "Laugh"],
            ] as const
          ).map(([m, I, ru, eng]) => (
            <button key={m} onClick={() => scene.current?.react(m)}>
              <I size={19} />
              {t(ru, eng)}
            </button>
          ))}
        </div>
        <div className="ns-modes">
          {(
            [
              ["hearts", Heart, "Сердечки", "Hearts"],
              ["portrait", ScanFace, "Липсинк", "Lip sync"],
              ["groove", PersonStanding, "Кач", "Groove"],
              ["wave", Waves, "Волна", "Wave"],
              ["robot", Bot, "Робот", "Robot"],
            ] as const
          ).map(([m, I, ru, eng]) => (
            <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
              <I size={17} />
              {t(ru, eng)}
            </button>
          ))}
        </div>
        {mocap ? (
          <div className="ns-modes ns-mocap">
            {(
              [
                ["popping", "Поппинг", "Popping"],
                ["locking", "Локинг", "Locking"],
                ["house", "Хаус", "House"],
                ["jazz", "Джаз", "Jazz"],
                ["waacking", "Вакинг", "Waacking"],
              ] as const
            ).map(([m, ru, eng]) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => choose(m)}
              >
                <Music2 size={17} />
                {t(ru, eng)}
              </button>
            ))}
            <small>
              {t("Живая запись движений", "Recorded motion")}: AIST++ (Google),
              CC BY 4.0
            </small>
          </div>
        ) : null}
        <audio
          loop
          ref={audio}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setError(true)}
        />
        <div className="ns-track">
          <button
            className="ns-play"
            disabled={failed}
            aria-label={playing ? t("Пауза", "Pause") : t("Играть", "Play")}
            onClick={toggle}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <div>
            <strong>{track || (mode === "hearts" ? "Nova · Heart Pop" : "Nova · Daylight")}</strong>
            <small>
              {track
                ? t("Липсинк по звуку", "Audio reactive")
                : t(`Демо · ${demoBpm} BPM`, `Demo · ${demoBpm} BPM`)}
            </small>
          </div>
          {track ? (
            <button
              aria-label={t("Вернуть демо", "Restore demo")}
              onClick={() => changeTrack()}
            >
              <RotateCcw size={18} />
            </button>
          ) : null}
          <button onClick={() => file.current?.click()}>
            <Music2 size={17} />
            {t("Мой трек", "My track")}
          </button>
          <input
            ref={file}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) changeTrack(f);
              e.target.value = "";
            }}
          />
        </div>
        {track ? (
          <label className="ns-tempo">
            {tempo} BPM
            <input
              aria-label="BPM"
              type="range"
              min="60"
              max="190"
              value={tempo}
              onChange={(e) => setTempo(Number(e.target.value))}
            />
          </label>
        ) : null}
        {error ? (
          <small role="alert">
            {t(
              "Не удалось воспроизвести. Выберите другой аудиофайл.",
              "Playback failed. Try another audio file.",
            )}
          </small>
        ) : null}
        <footer>
          <small>
            {t("Музыка остаётся на устройстве", "Music stays on your device")}
          </small>
          <label>
            <input
              type="checkbox"
              checked={moving}
              onChange={(e) => setMoving(e.target.checked)}
            />
            {t("Движение", "Motion")}
          </label>
        </footer>
      </section>
    </main>
  );
}
