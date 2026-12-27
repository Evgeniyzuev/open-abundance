"use client";

import { DREAM_SPHERES, SPHERE_LOOK, wishMapPoint, type DreamSphere } from "@/lib/dreamRounds";
import { wishMapCardText } from "@/lib/wishMapShare";

export type WishMapCardWish = { title: string; sphere: DreamSphere; level: number };

export const WISHMAP_CARD_WIDTH = 1080;
export const WISHMAP_CARD_HEIGHT = 1920;

/**
 * The 9:16 picture (stories, TikTok, Reels): year, «Моя карта желаний», the map with the level medal in the centre,
 * the chosen wishes, the pledge «показываю открыто / помогаю другим» and the invite QR. Drawn in the browser, no server.
 */
export async function renderWishMapCard(input: { year: number; name: string | null; level: number; wishes: WishMapCardWish[]; locale: string; link: string; qr: HTMLImageElement | null }): Promise<Blob> {
  const W = WISHMAP_CARD_WIDTH, H = WISHMAP_CARD_HEIGHT;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const font = getComputedStyle(document.body).fontFamily || "system-ui, -apple-system, 'Segoe UI', sans-serif";
  const text = wishMapCardText(input.locale);

  // Night sky with a warm glow behind the year.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#2a1650");
  bg.addColorStop(0.55, "#170d2e");
  bg.addColorStop(1, "#0b0716");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 190, 20, W / 2, 190, 520);
  glow.addColorStop(0, "rgba(255,196,92,0.30)");
  glow.addColorStop(1, "rgba(255,196,92,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 720);
  const rand = seeded(input.year * 31 + input.wishes.length);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.5})`;
    const r = rand() * 2.2 + 0.4;
    ctx.beginPath(); ctx.arc(rand() * W, rand() * H, r, 0, Math.PI * 2); ctx.fill();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const gold = ctx.createLinearGradient(0, 70, 0, 260);
  gold.addColorStop(0, "#fff1b8");
  gold.addColorStop(0.5, "#ffc94d");
  gold.addColorStop(1, "#e8902a");
  ctx.fillStyle = gold;
  ctx.shadowColor = "rgba(255,180,60,0.55)";
  ctx.shadowBlur = 40;
  ctx.font = `900 230px ${font}`;
  ctx.fillText(String(input.year), W / 2, 255);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 70px ${font}`;
  ctx.fillText(text.title, W / 2, 355);
  if (input.name) {
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `600 40px ${font}`;
    ctx.fillText(ellipsis(ctx, input.name, W - 200), W / 2, 418);
  }

  // The map: sectors by sphere, distance by level, the person in the centre as a medal.
  const size = 600, top = 440, cx = W / 2, cy = top + size / 2;
  const sky = ctx.createRadialGradient(cx, cy, 10, cx, cy, size / 2);
  sky.addColorStop(0, "#3d2668");
  sky.addColorStop(1, "#140c24");
  ctx.fillStyle = sky;
  ctx.beginPath(); ctx.arc(cx, cy, size / 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,201,77,0.35)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([6, 10]);
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  for (const level of [0, 10, 20]) {
    ctx.beginPath(); ctx.arc(cx, cy, (size / 2) * (0.38 + 0.5 * (level / 20)), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font = `40px ${font}`;
  ctx.textBaseline = "middle";
  DREAM_SPHERES.forEach((sphere, index) => {
    const angle = (index / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
    const mid = ((index + 0.5) / DREAM_SPHERES.length) * Math.PI * 2 - Math.PI / 2;
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angle) * (size / 2 - 3), cy + Math.sin(angle) * (size / 2 - 3)); ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fillText(SPHERE_LOOK[sphere].emoji, cx + Math.cos(mid) * (size / 2 - 44), cy + Math.sin(mid) * (size / 2 - 44));
  });
  input.wishes.forEach((wish, index) => {
    // Same sector as the in-app map, but pushed out of the medal in the centre.
    const point = wishMapPoint(wish.sphere, wish.level, index, size);
    const dx = point.x - size / 2, dy = point.y - size / 2, length = Math.hypot(dx, dy) || 1;
    const ring = (size / 2) * (0.38 + 0.5 * Math.min(1, Math.max(0, wish.level) / 20));
    const x = cx + (dx / length) * ring, y = cy + (dy / length) * ring, color = SPHERE_LOOK[wish.sphere].color;
    const halo = ctx.createRadialGradient(x, y, 2, x, y, 42);
    halo.addColorStop(0, hexAlpha(color, 0.75));
    halo.addColorStop(1, hexAlpha(color, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4;
    ctx.stroke();
  });
  drawMedal(ctx, cx, cy, 74, input.level, text.level, font);

  // The wishes the person chose to show.
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const shown = input.wishes.slice(0, 6);
  let y = 1140;
  shown.forEach((wish, index) => {
    ctx.font = `48px ${font}`;
    ctx.fillStyle = "#fff";
    ctx.fillText(SPHERE_LOOK[wish.sphere].emoji, 120, y);
    ctx.font = `${index === 0 ? 800 : 600} 50px ${font}`;
    ctx.fillStyle = index === 0 ? "#ffc94d" : "#ffffff";
    ctx.fillText(ellipsis(ctx, wish.title, W - 320), 200, y);
    y += 70;
  });
  const hidden = input.wishes.length - shown.length;
  if (hidden > 0) {
    ctx.font = `600 38px ${font}`;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(text.more(hidden), 200, y - 14);
  }

  // The pledge: the point of showing it is to be found and to help.
  ctx.textAlign = "center";
  ctx.font = `italic 600 40px ${font}`;
  ctx.fillStyle = "rgba(255,241,184,0.92)";
  ctx.fillText(text.pledge[0], W / 2, 1596);
  ctx.fillText(text.pledge[1], W / 2, 1646);

  // Footer: invite QR and the address.
  const short = shortHost(input.link);
  if (input.qr) {
    const box = 180, bx = 120, by = H - box - 46;
    ctx.fillStyle = "#fff";
    roundRect(ctx, bx - 14, by - 14, box + 28, box + 28, 24);
    ctx.fill();
    ctx.drawImage(input.qr, bx, by, box, box);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 46px ${font}`;
    ctx.fillText(text.cta, 370, by + 66);
    ctx.fillStyle = "#ffc94d";
    ctx.font = `700 36px ${font}`;
    ctx.fillText(short, 370, by + 118);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `500 30px ${font}`;
    ctx.fillText(text.scan, 370, by + 162);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 46px ${font}`;
    ctx.fillText(text.cta, W / 2, H - 120);
    ctx.fillStyle = "#ffc94d";
    ctx.font = `700 40px ${font}`;
    ctx.fillText(short, W / 2, H - 60);
  }

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/png"));
}

function drawMedal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, level: number, label: string, font: string) {
  ctx.save();
  // Ribbon tails behind the medal.
  ctx.fillStyle = "#c2410c";
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y + r * 0.5); ctx.lineTo(x - r * 0.85, y + r * 1.55); ctx.lineTo(x - r * 0.45, y + r * 1.3); ctx.lineTo(x - r * 0.15, y + r * 1.6); ctx.lineTo(x - r * 0.05, y + r * 0.6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + r * 0.55, y + r * 0.5); ctx.lineTo(x + r * 0.85, y + r * 1.55); ctx.lineTo(x + r * 0.45, y + r * 1.3); ctx.lineTo(x + r * 0.15, y + r * 1.6); ctx.lineTo(x + r * 0.05, y + r * 0.6); ctx.fill();
  ctx.shadowColor = "rgba(255,190,70,0.7)";
  ctx.shadowBlur = 36;
  const disk = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  disk.addColorStop(0, "#fff1b8");
  disk.addColorStop(0.45, "#ffc94d");
  disk.addColorStop(1, "#d97706");
  ctx.fillStyle = disk;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(120,53,15,0.55)";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r * 0.8, 0, Math.PI * 2); ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#5b2a06";
  ctx.font = `800 22px ${font}`;
  ctx.fillText(label, x, y - r * 0.4);
  ctx.font = `900 ${level >= 10 ? 74 : 84}px ${font}`;
  ctx.fillText(String(level), x, y + r * 0.12);
  ctx.restore();
}

function shortHost(link: string): string {
  try {
    return new URL(link).host;
  } catch {
    return link;
  }
}

function ellipsis(ctx: CanvasRenderingContext2D, value: string, max: number): string {
  if (ctx.measureText(value).width <= max) return value;
  let cut = value;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function hexAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function seeded(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
