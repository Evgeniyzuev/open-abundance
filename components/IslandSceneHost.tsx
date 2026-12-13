"use client";

import { useEffect, useRef } from "react";
import type { IslandPoint } from "@/lib/islandPoints";
import { mountIslands } from "@/app/islands/world";
import "@/app/islands/islands.css";

export default function IslandSceneHost({
  level,
  points,
  onClose,
  onOpen,
}: {
  level: number;
  points: IslandPoint[];
  onClose: () => void;
  onOpen: (point: IslandPoint) => void;
}) {
  const open = useRef(onOpen);
  open.current = onOpen;
  const dialog = useRef<HTMLDialogElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = dialog.current!;
    host.showModal();
    const dispose = mountIslands(scene.current!, level, () => host.close(), {
      points,
      open: (point: IslandPoint) => open.current(point),
    });
    return () => {
      dispose?.();
      host.close();
    };
  }, [level, points]);

  return (
    <dialog
      ref={dialog}
      className="island-dialog"
      aria-label="Мои острова"
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
    >
      <div ref={scene} className="archipelago" lang="ru" />
    </dialog>
  );
}
