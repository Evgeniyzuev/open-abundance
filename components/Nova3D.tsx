"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import AlinaActions from "./AlinaActions";
import type { PlayingClip } from "@/lib/alinaVoice";
import { Maximize2 } from "lucide-react";
import type { PortraitEmotion } from "@/lib/novaCharacters";
import type { Nova3DScene, Nova3DSize } from "@/lib/nova3d";

type Props = {
  size: Exclude<Nova3DSize, "studio">;
  onExpand?: () => void;
  expandLabel: string;
  listening: boolean;
  emotion: PortraitEmotion;
  talking: boolean;
  /** Shown while the model loads; also the answer for weak devices (onFail). */
  fallback: ReactNode;
  onFail: () => void;
  locale: string;
};

/** 3D Nova (VRM). three.js and the model load only when this mounts, so the 2D chat pays nothing. */
export default function Nova3D({ size, emotion, talking, listening, fallback, onFail, locale, onExpand, expandLabel }: Props) {
  const clip = useRef<PlayingClip | null>(null);
  const down = useRef<{x: number; y: number} | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Nova3DScene | null>(null);
  const failRef = useRef(onFail);
  failRef.current = onFail;

  useEffect(() => {
    let alive = true;
    import("@/lib/nova3d")
      .then(async (mod) => {
        if (!mod.canRunNova3D()) throw new Error("nova3d: device");
        const loaded = await mod.loadNova3D();
        if (alive) setScene(loaded);
      })
      .catch(() => { if (alive) failRef.current(); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!scene || !host.current) return;
    return scene.attach(host.current, size);
  }, [scene, size]);

  // The browser took the GPU back (low memory): the portrait again instead of a blank stage.
  useEffect(() => scene?.onLost(() => failRef.current()), [scene]);

  useEffect(() => { scene?.set({ emotion, talking, listening, mouth: () => clip.current?.mouth() ?? 0 }); }, [scene, emotion, talking, listening]);

  return (
    <div className={`nova-portrait nova-portrait-${size} nova3d-stage`} data-ready={Boolean(scene)}>
      {scene ? null : fallback}
      <div className="nova3d-host" ref={host} />
      {onExpand && <button className="nova-expand" type="button" aria-label={expandLabel} aria-haspopup="dialog"
        onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY }; }}
        onClick={e => {
          const start = down.current;
          if (!e.detail || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) onExpand();
        }}><Maximize2 size={18} /></button>}
      {scene && size === "hero" && (
        <AlinaActions locale={locale} clip={clip} onGesture={action => scene.gesture(action === "hello" ? "wave" : "wink")} />
      )}
    </div>
  );
}
