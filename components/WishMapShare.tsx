"use client";

import { useState } from "react";
import { Download, ImageDown, Share2, X } from "lucide-react";
import type { WishMapStar } from "@/components/WishMap";
import { DREAM_SPHERES, SPHERE_LOOK, wishMapPoint } from "@/lib/dreamRounds";
import { trackProductEvent } from "@/lib/productAnalytics";
import { WISH_MAP_YEAR, wishMapCardLines, wishMapFileName, wishMapYearUi } from "@/lib/wishMapYear";

const W = 1080;
const H = 1920;
const MAP = 860;
const SITE = "open-abundance.vercel.app";

/** Draws the person's wish map as a 9:16 picture: title with the year, the star map, their wishes, the site. */
function drawWishMapCard(canvas: HTMLCanvasElement, stars: WishMapStar[], mainTitle: string | null, userLevel: number, locale: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const font = (weight: number, size: number) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#241640");
  bg.addColorStop(1, "#0d0916");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd27a";
  ctx.font = font(900, 150);
  ctx.fillText(String(WISH_MAP_YEAR), W / 2, 230);
  ctx.fillStyle = "#ffffff";
  ctx.font = font(800, 64);
  ctx.fillText(wishMapYearUi("cardTitle", locale), W / 2, 320);

  // The map, the same geometry as components/WishMap.tsx scaled to MAP px.
  const ox = (W - MAP) / 2;
  const oy = 380;
  const c = MAP / 2;
  const ring = (level: number) => c * (0.2 + 0.72 * Math.min(1, level / 20));
  const sky = ctx.createRadialGradient(ox + c, oy + c, 0, ox + c, oy + c, c);
  sky.addColorStop(0, "#3a2560");
  sky.addColorStop(1, "#120c1d");
  ctx.fillStyle = sky;
  ctx.beginPath();
  ctx.arc(ox + c, oy + c, c - 2, 0, Math.PI * 2);
  ctx.fill();
  DREAM_SPHERES.forEach((sphere, index) => {
    const angle = (index / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
    const mid = ((index + 0.5) / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + c, oy + c);
    ctx.lineTo(ox + c + Math.cos(angle) * (c - 4), oy + c + Math.sin(angle) * (c - 4));
    ctx.stroke();
    ctx.font = font(400, 40);
    ctx.fillText(SPHERE_LOOK[sphere].emoji, ox + c + Math.cos(mid) * (c - 44), oy + c + Math.sin(mid) * (c - 44) + 14);
  });
  ctx.setLineDash([6, 12]);
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  for (const level of [5, 10, 15, 20]) {
    ctx.beginPath();
    ctx.arc(ox + c, oy + c, ring(level), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  stars.forEach((star, index) => {
    const p = wishMapPoint(star.sphere, star.level, index, MAP);
    const color = star.level <= userLevel ? "#ffd27a" : SPHERE_LOOK[star.sphere].color;
    const glow = ctx.createRadialGradient(ox + p.x, oy + p.y, 0, ox + p.x, oy + p.y, 40);
    glow.addColorStop(0, color);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ox + p.x, oy + p.y, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ox + p.x, oy + p.y, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  ctx.fillStyle = "#ffd27a";
  ctx.beginPath();
  ctx.arc(ox + c, oy + c, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a1a3a";
  ctx.font = font(900, 30);
  ctx.fillText(locale === "ru" ? "я" : "me", ox + c, oy + c + 11);

  // The wishes, main first.
  const { lines, more } = wishMapCardLines(stars.map((star) => star.title), mainTitle);
  const byTitle = new Map(stars.map((star) => [star.title.trim(), star]));
  ctx.textAlign = "left";
  let y = oy + MAP + 110;
  lines.forEach((line, index) => {
    const star = byTitle.get(line) ?? stars.find((item) => line.startsWith(item.title.slice(0, 30)));
    ctx.font = font(400, 44);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(star ? SPHERE_LOOK[star.sphere].emoji : "✨", 120, y);
    ctx.font = font(index === 0 ? 800 : 600, index === 0 ? 46 : 42);
    ctx.fillStyle = index === 0 ? "#ffd27a" : "rgba(255,255,255,0.92)";
    ctx.fillText(line, 196, y);
    y += 74;
  });
  if (more) {
    ctx.font = font(600, 36);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(wishMapYearUi("cardMore", locale, { n: more }), 196, y);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = font(600, 38);
  ctx.fillText(wishMapYearUi("cardFooter", locale), W / 2, H - 130);
  ctx.fillStyle = "#ffd27a";
  ctx.font = font(800, 42);
  ctx.fillText(SITE, W / 2, H - 72);
}

/**
 * «Сохранить карту картинкой» under the wish map. Shows the picture first, because a plain download does not work in
 * the Telegram Mini App: there the person shares it or presses and holds the image.
 */
export default function WishMapShare({ stars, mainTitle, userLevel, locale }: { stars: WishMapStar[]; mainTitle: string | null; userLevel: number; locale: string }) {
  const [image, setImage] = useState<{ url: string; blob: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  if (stars.length === 0) return null;

  async function make() {
    setBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      drawWishMapCard(canvas, stars, mainTitle, userLevel, locale);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) {
        setImage({ url: URL.createObjectURL(blob), blob });
        trackProductEvent("wish_map_year_image", { stars: stars.length });
      }
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (image) URL.revokeObjectURL(image.url);
    setImage(null);
  }

  function download() {
    if (!image) return;
    const link = document.createElement("a");
    link.href = image.url;
    link.download = wishMapFileName();
    link.click();
    trackProductEvent("wish_map_year_saved", { via: "download" });
  }

  async function share() {
    if (!image) return;
    const file = new File([image.blob], wishMapFileName(), { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: wishMapYearUi("mapTitle", locale) });
        trackProductEvent("wish_map_year_saved", { via: "share" });
      } catch { /* the person closed the share sheet */ }
      return;
    }
    download();
  }

  return (
    <>
      <button type="button" className="dream-ghost wish-map-save" disabled={busy} onClick={() => void make()}>
        <ImageDown size={18} /> {busy ? wishMapYearUi("making", locale) : wishMapYearUi("save", locale)}
      </button>
      {image ? (
        <div className="wish-map-share" role="dialog" aria-modal="true" aria-label={wishMapYearUi("mapTitle", locale)}>
          <button className="dream-close" type="button" aria-label={wishMapYearUi("close", locale)} onClick={close}><X size={22} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt={wishMapYearUi("mapTitle", locale)} />
          <p>{wishMapYearUi("holdHint", locale)}</p>
          <div className="wish-map-share-actions">
            <button type="button" className="dream-start" onClick={() => void share()}><Share2 size={18} /> {wishMapYearUi("share", locale)}</button>
            <button type="button" className="dream-ghost" onClick={download}><Download size={18} /> {wishMapYearUi("download", locale)}</button>
          </div>
        </div>
      ) : null}
    </>
  );
}
