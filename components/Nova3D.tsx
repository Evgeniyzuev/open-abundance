"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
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
  labels?: { hello: string; tease: string };
};

/** Trial 3D Nova (VRM). three.js and the model load only when this mounts, so the 2D chat pays nothing. */
export default function Nova3D({ size, emotion, talking, listening, fallback, onFail, labels, onExpand, expandLabel }: Props) {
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

  useEffect(() => { scene?.set({ emotion, talking, listening }); }, [scene, emotion, talking, listening]);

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
      {scene && size === "hero" && labels ? (
        <div className="alina-actions">
          <button type="button" onClick={() => scene.gesture("wave")}>{labels.hello} 👋</button>
          <button type="button" onClick={() => scene.gesture("wink")}>{labels.tease} 😜</button>
        </div>
      ) : null}
    </div>
  );
}
