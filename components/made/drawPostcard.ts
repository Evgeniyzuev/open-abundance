import { CARD_HEIGHT, CARD_WIDTH, cardTitle, fitText, seededRandom, type CardStyleKey, type MadeLang, type OccasionKey } from "@/lib/aiMade";

// Draws the free postcard of «Сделает ИИ» on a canvas, entirely in the browser (docs/CONTENT_ON_DEMAND_PLAN.md).

export type PostcardInput = {
  occasion: OccasionKey;
  style: CardStyleKey;
  name: string;
  wish: string;
  from: string;
  lang: MadeLang;
  fromPrefix: string;
  footer: string;
  /** QR of the sender's invite link (/i/<code>?utm_source=postcard), drawn in the bottom-left corner. */
  qr?: HTMLImageElement | null;
  qrCaption?: string;
};

type Palette = { bg: [string, string]; ink: string; accent: string; soft: string; deco: string[] };

const PALETTES: Record<CardStyleKey, Palette> = {
  chalk: { bg: ["#1f3b33", "#16302a"], ink: "#f4f1e8", accent: "#ffd77a", soft: "rgba(244,241,232,0.55)", deco: ["#f4f1e8", "#ffd77a", "#9fd8c9", "#f6a6a6"] },
  night: { bg: ["#16205a", "#0b1030"], ink: "#fff8e7", accent: "#ffc94a", soft: "rgba(255,248,231,0.6)", deco: ["#ffc94a", "#ffffff", "#8fb8ff", "#ff8fb1"] },
  soft: { bg: ["#fff4ea", "#ffe4d6"], ink: "#4a2a2a", accent: "#e8574f", soft: "rgba(74,42,42,0.55)", deco: ["#e8574f", "#f2a541", "#7cc6b5", "#b28be0"] }
};

export const HAND_FONT = "OaCaveat";

let fontLoad: Promise<void> | null = null;

export function loadPostcardFont(): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return Promise.resolve();
  fontLoad ??= new FontFace(HAND_FONT, "url(/fonts/Caveat.woff2)", { weight: "400 700" })
    .load()
    .then((face) => {
      document.fonts.add(face);
    })
    .catch(() => {
      // The card falls back to the system font.
    });
  return fontLoad;
}

export function drawPostcard(canvas: HTMLCanvasElement, input: PostcardInput): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const p = PALETTES[input.style];
  const rand = seededRandom(`${input.occasion}|${input.style}|${input.name}`);
  const hand = `${HAND_FONT}, "Segoe Print", "Comic Sans MS", cursive`;

  const gradient = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  gradient.addColorStop(0, p.bg[0]);
  gradient.addColorStop(1, p.bg[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  if (input.style === "chalk") chalkDust(ctx, rand);

  decorations(ctx, input.occasion, p, rand, input.style === "chalk", !input.qr);

  // Frame
  ctx.save();
  ctx.strokeStyle = p.soft;
  ctx.lineWidth = 4;
  ctx.setLineDash(input.style === "chalk" ? [18, 10] : []);
  roundRect(ctx, 48, 48, CARD_WIDTH - 96, CARD_HEIGHT - 96, 36);
  ctx.stroke();
  ctx.restore();

  const textWidth = CARD_WIDTH - 220;
  const measureAt = (weight: number) => (value: string, size: number) => {
    ctx.font = `${weight} ${size}px ${hand}`;
    return ctx.measureText(value).width;
  };

  // Title
  const title = fitText(cardTitle(input.occasion, input.name, input.lang), textWidth, 3, [132, 116, 104, 92, 80, 70], measureAt(700));
  ctx.fillStyle = p.accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${title.size}px ${hand}`;
  const titleLine = title.size * 1.02;
  const wishFit = fitText(input.wish, textWidth, 6, [64, 58, 52, 46, 42], measureAt(500));
  // The title, wish and signature are centred as one block in the area under the top decorations.
  const blockHeight = title.size * 0.8 + (title.lines.length - 1) * titleLine + 100 + (wishFit.lines.length - 1) * wishFit.size * 1.25 + (input.from ? 120 : 0);
  const titleTop = 400 + Math.max(0, (760 - blockHeight) / 2) + title.size * 0.8;
  ctx.font = `700 ${title.size}px ${hand}`;
  title.lines.forEach((line, i) => {
    if (input.style === "night") {
      ctx.shadowColor = "rgba(255,201,74,0.45)";
      ctx.shadowBlur = 24;
    }
    ctx.fillText(line, CARD_WIDTH / 2, titleTop + i * titleLine);
    ctx.shadowBlur = 0;
  });

  // Wish
  const wishTop = titleTop + (title.lines.length - 1) * titleLine + 100;
  const wish = wishFit;
  ctx.fillStyle = p.ink;
  ctx.font = `500 ${wish.size}px ${hand}`;
  const wishLine = wish.size * 1.25;
  wish.lines.forEach((line, i) => ctx.fillText(line, CARD_WIDTH / 2, wishTop + i * wishLine));

  // From
  if (input.from) {
    ctx.font = `600 54px ${hand}`;
    ctx.textAlign = "right";
    ctx.fillStyle = p.accent;
    const fromY = Math.min(CARD_HEIGHT - 170, wishTop + wish.lines.length * wishLine + 60);
    ctx.fillText(`${input.fromPrefix} ${input.from}`, CARD_WIDTH - 130, fromY);
  }

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = p.soft;
  ctx.font = `500 30px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillText(input.footer, CARD_WIDTH / 2, CARD_HEIGHT - 82);

  if (input.qr) {
    const x = 100;
    const y = CARD_HEIGHT - 345;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, x, y, 200, 236, 22);
    ctx.fill();
    ctx.drawImage(input.qr, x + 20, y + 18, 160, 160);
    ctx.fillStyle = "#1b2b2e";
    ctx.textAlign = "center";
    ctx.font = `600 24px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillText(input.qrCaption ?? "", x + 100, y + 214);
  }
}

/** The invite link as a QR picture for the postcard (same way as the video end card, lib/videoInviteRender.ts). */
export async function postcardQr(link: string): Promise<HTMLImageElement | null> {
  try {
    const [{ createElement }, { renderToStaticMarkup }, { QRCodeSVG }] = await Promise.all([import("react"), import("react-dom/server"), import("qrcode.react")]);
    const markup = renderToStaticMarkup(createElement(QRCodeSVG, { value: link, size: 320, level: "M", marginSize: 0, bgColor: "#ffffff", fgColor: "#111111" }));
    const svg = markup.includes("xmlns=") ? markup : markup.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await image.decode();
    return image;
  } catch {
    return null;
  }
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

function chalkDust(ctx: CanvasRenderingContext2D, rand: () => number) {
  ctx.save();
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rand() * 0.05})`;
    ctx.fillRect(rand() * CARD_WIDTH, rand() * CARD_HEIGHT, 1 + rand() * 3, 1 + rand() * 2);
  }
  ctx.restore();
}

/**
 * Places decorations in the top band (left and right of the centre motif) and in the bottom-left corner, so the title,
 * the wish and the signature (bottom right) stay clear.
 */
function spots(rand: () => number, count: number, bottom = true): { x: number; y: number; s: number }[] {
  const out: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < count; i++) {
    const top = i % 4 !== 3;
    if (!top && !bottom) {
      rand();
      rand();
      continue;
    }
    const x = top ? 110 + rand() * (CARD_WIDTH - 220) : 110 + rand() * 260;
    const y = top ? 105 + rand() * 230 : CARD_HEIGHT - 290 + rand() * 120;
    if (top && Math.abs(x - CARD_WIDTH / 2) < 190) continue;
    out.push({ x, y, s: 0.6 + rand() * 0.8 });
  }
  return out;
}

function decorations(ctx: CanvasRenderingContext2D, occasion: OccasionKey, p: Palette, rand: () => number, sketchy: boolean, bottom: boolean) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const color = (i: number) => p.deco[i % p.deco.length];
  if (occasion === "newyear") {
    tree(ctx, CARD_WIDTH / 2, 150, 1, p, sketchy);
    spots(rand, 22, bottom).forEach((spot, i) => snowflake(ctx, spot.x, spot.y, 22 * spot.s, i % 4 === 1 ? p.accent : p.deco[0]));
  } else if (occasion === "birthday") {
    confetti(ctx, rand, p, 60, bottom);
    [[300, 205, 0], [CARD_WIDTH / 2, 170, 1], [CARD_WIDTH - 300, 205, 2]].forEach(([x, y, c]) => balloon(ctx, x, y, color(c + 1)));
  } else if (occasion === "thanks") {
    heart(ctx, CARD_WIDTH / 2, 230, 90, p.accent, sketchy);
    spots(rand, 14, bottom).forEach((spot, i) => heart(ctx, spot.x, spot.y, 26 * spot.s, color(i + 1), sketchy));
  } else {
    sun(ctx, CARD_WIDTH / 2, 230, 80, p.accent, sketchy);
    spots(rand, 18, bottom).forEach((spot, i) => star(ctx, spot.x, spot.y, 18 * spot.s, color(i)));
  }
  ctx.restore();
}

function snowflake(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2, r / 7);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const ex = x + Math.cos(a) * r;
    const ey = y + Math.sin(a) * r;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    const bx = x + Math.cos(a) * r * 0.6;
    const by = y + Math.sin(a) * r * 0.6;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.7) * r * 0.3, by + Math.sin(a + 0.7) * r * 0.3);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.7) * r * 0.3, by + Math.sin(a - 0.7) * r * 0.3);
    ctx.stroke();
  }
}

function tree(ctx: CanvasRenderingContext2D, x: number, top: number, k: number, p: Palette, sketchy: boolean) {
  const green = sketchy ? "#9fd8c9" : "#3fae6b";
  ctx.fillStyle = sketchy ? "transparent" : green;
  ctx.strokeStyle = green;
  ctx.lineWidth = 6;
  for (let i = 0; i < 3; i++) {
    const y = top + 20 + i * 55 * k;
    const half = (55 + i * 30) * k;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x - half, y + 70 * k);
    ctx.lineTo(x + half, y + 70 * k);
    ctx.closePath();
    if (!sketchy) ctx.fill();
    ctx.stroke();
  }
  star(ctx, x, top - 10, 30 * k, p.accent);
  [[-40, 120], [35, 95], [-60, 180], [55, 165], [0, 150]].forEach(([dx, dy], i) => {
    ctx.fillStyle = p.deco[(i + 1) % p.deco.length];
    ctx.beginPath();
    ctx.arc(x + dx * k, top + dy * k, 9 * k, 0, Math.PI * 2);
    ctx.fill();
  });
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (Math.PI / 5) * i;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function balloon(ctx: CanvasRenderingContext2D, x: number, y: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, 56, 70, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(x - 22, y - 28, 14, 22, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = fill;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y + 70);
  ctx.bezierCurveTo(x - 14, y + 95, x + 14, y + 115, x - 4, y + 140);
  ctx.stroke();
}

function confetti(ctx: CanvasRenderingContext2D, rand: () => number, p: Palette, count: number, bottom = true) {
  spots(rand, count, bottom).forEach((spot, i) => {
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle = p.deco[i % p.deco.length];
    ctx.fillRect(-8 * spot.s, -4 * spot.s, 16 * spot.s, 8 * spot.s);
    ctx.restore();
  });
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, outline: boolean) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.45, y - s, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.45, y - s, x + s, y - s * 0.4, x, y + s * 0.35);
  ctx.closePath();
  if (outline) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, s / 10);
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function sun(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, outline: boolean) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
  if (outline) ctx.stroke();
  else ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI / 6) * i;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75);
    ctx.lineTo(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1);
    ctx.stroke();
  }
}
