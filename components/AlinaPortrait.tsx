"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import Image from "next/image";
import { animateAlina, chooseReaction, TEASE_IMAGE, WAVE_IMAGE, type Gesture, type Reaction } from "@/lib/alinaMotion";
import { CHARACTER_UI, PORTRAITS, type PortraitEmotion, type PortraitSet } from "@/lib/novaCharacters";
import NovaPortrait from "./NovaPortrait";

type Props = {
  set: PortraitSet;
  emotion: PortraitEmotion;
  talking: boolean;
  size: "hero" | "strip";
  active: boolean;
  locale: string;
  onExpand?: () => void;
};

function LiveFace({ set, reaction, interactive }: { set: PortraitSet; reaction: Reaction; interactive: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ReturnType<typeof animateAlina>>(undefined);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      player.current?.dispose();
      player.current = undefined;
    };
    const sync = () => {
      stop();
      if (!motion.matches && window.IntersectionObserver) {
        player.current = animateAlina(node, set, stop, interactive);
        player.current?.react(node.dataset.reaction as Reaction);
      }
    };
    sync();
    motion.addEventListener("change", sync);
    return () => { motion.removeEventListener("change", sync); stop(); };
  }, [set, interactive]);
  useEffect(() => { player.current?.react(reaction); }, [reaction]);
  return <canvas className="alina-motion" width={640} height={960} ref={canvas} data-reaction={reaction} aria-hidden="true" />;
}

export default function AlinaPortrait({ set, emotion, talking, size, active, locale, onExpand }: Props) {
  const [preview, setPreview] = useState<{ action: Gesture; value: Reaction } | null>(null);
  const last = useRef<{ time: number; value: Reaction } | null>(null);
  function play(action: Gesture) {
    const now = performance.now();
    const previous = last.current;
    const value = chooseReaction(action, previous && now - previous.time < 30000 ? previous.value : undefined);
    last.current = { time: now, value };
    setPreview({ action, value });
  }
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setPreview(null), preview.value === "laugh" ? 2130 : preview.value === "wave" ? 1910 : 1640);
    return () => window.clearTimeout(timer);
  }, [preview]);
  if (set !== PORTRAITS.alina || !active) return <NovaPortrait {...{ set, emotion, talking, size }} />;
  const face = size === "hero" ? preview?.value ?? "calm" : emotion;
  const labels = CHARACTER_UI[locale === "ru" ? "ru" : "en"];
  return (
    <div className={`nova-portrait nova-portrait-${size} alina-stage`}>
      <NovaPortrait set={set} emotion={face === "wink" || face === "wave" || face === "tongue" ? "smile" : face} talking={talking} size={size} />
      {face === "wave" && <Image src={WAVE_IMAGE} alt="" width={640} height={960} unoptimized />}
      {face === "tongue" && <Image src={TEASE_IMAGE} alt="" width={640} height={960} unoptimized />}
      {face === "wink" && <Image src={set.blink} alt="" width={640} height={960} unoptimized style={{clipPath:"inset(0 49% 0 0)"}} />}
      {!talking && (face === "calm" || face === "smile" || face === "laugh" || face === "wave" || face === "wink" || face === "tongue") &&
        <LiveFace set={set} reaction={face} interactive={size === "hero"} />}
      {onExpand && <button className="nova-expand" type="button" onClick={onExpand} aria-haspopup="dialog"
        aria-label={locale === "ru" ? "Развернуть портрет и чат" : "Expand portrait and chat"}>
        <Maximize2 size={18} />
      </button>}
      {size === "hero" && (
        <div className="alina-actions">
          <button type="button" data-active={preview?.action === "hello"} onClick={() => play("hello")}>{labels.hello} 👋</button>
          <button type="button" data-active={preview?.action === "tease"} onClick={() => play("tease")}>{labels.tease} 😜</button>
        </div>
      )}
    </div>
  );
}
