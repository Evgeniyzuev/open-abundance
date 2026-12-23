"use client";

import { useEffect, useRef, useState } from "react";
import { Laugh, Smile } from "lucide-react";
import { animateAlina, type Reaction } from "@/lib/alinaMotion";
import { CHARACTER_UI, PORTRAITS, type PortraitEmotion, type PortraitSet } from "@/lib/novaCharacters";
import NovaPortrait from "./NovaPortrait";

type Props = {
  set: PortraitSet;
  emotion: PortraitEmotion;
  talking: boolean;
  size: "hero" | "strip";
  active: boolean;
  locale: string;
};

function LiveFace({ set, reaction }: { set: PortraitSet; reaction: Reaction }) {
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
        player.current = animateAlina(node, set, stop);
        player.current?.react(node.dataset.reaction as Reaction);
      }
    };
    sync();
    motion.addEventListener("change", sync);
    return () => { motion.removeEventListener("change", sync); stop(); };
  }, [set]);
  useEffect(() => { player.current?.react(reaction); }, [reaction]);
  return <canvas className="alina-motion" width={640} height={960} ref={canvas} data-reaction={reaction} aria-hidden="true" />;
}

export default function AlinaPortrait({ set, emotion, talking, size, active, locale }: Props) {
  const [preview, setPreview] = useState<{ value: Reaction } | null>(null);
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setPreview(null), preview.value === "laugh" ? 2130 : 1640);
    return () => window.clearTimeout(timer);
  }, [preview]);
  if (set !== PORTRAITS.alina || !active) return <NovaPortrait {...{ set, emotion, talking, size }} />;
  const face = size === "hero" ? preview?.value ?? "calm" : emotion;
  const labels = CHARACTER_UI[locale === "ru" ? "ru" : "en"];
  return (
    <div className={`nova-portrait nova-portrait-${size} alina-stage`}>
      <NovaPortrait set={set} emotion={face} talking={talking} size={size} />
      {!talking && (face === "calm" || face === "smile" || face === "laugh") &&
        <LiveFace set={set} reaction={face} />}
      {size === "hero" && (
        <div className="alina-actions">
          <button type="button" aria-label={labels.smile} title={labels.smile} aria-pressed={face === "smile"} onClick={() => setPreview({value:"smile"})}><Smile size={21}/></button>
          <button type="button" aria-label={labels.laugh} title={labels.laugh} aria-pressed={face === "laugh"} onClick={() => setPreview({value:"laugh"})}><Laugh size={21}/></button>
        </div>
      )}
    </div>
  );
}
