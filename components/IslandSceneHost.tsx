"use client";

import { useEffect, useRef } from "react";
import { mountIslands } from "@/app/islands/world";
import "@/app/islands/islands.css";

export default function IslandSceneHost({ level, onClose }: { level: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = dialog.current!;
    host.showModal();
    const dispose = mountIslands(scene.current!, level, () => host.close());
    return () => {
      dispose?.();
      host.close();
    };
  }, [level]);

  return (
    <dialog ref={dialog} className="island-dialog" aria-label="Острова · демо" onClose={(e) => {
      if (!e.currentTarget.open) onClose();
    }}>
      <div ref={scene} className="archipelago" lang="ru" />
    </dialog>
  );
}
