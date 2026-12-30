"use client";

import { useEffect, useRef } from "react";
import type { IslandPoint } from "@/lib/islandPoints";
import { mountIslands } from "@/app/islands/world";
import "@/app/islands/islands.css";
import { pathUi } from "@/lib/pathTrail";

export default function IslandSceneHost({
  level,
  points,
  locale,
  onClose,
  onOpen,
}: {
  level: number;
  points: IslandPoint[];
  locale: string;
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
      locale,
      open: (point: IslandPoint) => open.current(point),
    });
    return () => {
      dispose?.();
      host.close();
    };
  }, [level, points, locale]);

  return (
    <dialog
      ref={dialog}
      className="island-dialog"
      aria-label={locale === "ru" ? "Мои острова" : "My islands"}
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
    >
      <div ref={scene} className="archipelago" lang={locale === "ru" ? "ru" : "en"} />
    </dialog>
  );
}
