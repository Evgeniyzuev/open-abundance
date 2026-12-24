import { TRAIT_WORDS, type PlayLocale, type PlayResult } from "@/lib/playGame";

/**
 * The picture a person sends after the swipe game (1080×1350, fits Instagram/Telegram feeds and stories): type, the top
 * two traits, up to three wishes and «А ты кто?» with the game's address. Drawn on a canvas in the browser, no server.
 */
export async function renderPlayCard({ result, locale, url }: { result: PlayResult; locale: PlayLocale; url: string }): Promise<Blob> {
  const width = 1080, height = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#4b2fd6");
  bg.addColorStop(1, "#ff5fa8");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath(); ctx.arc(width * 0.85, height * 0.12, 260, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(width * 0.1, height * 0.9, 320, 0, Math.PI * 2); ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `700 40px ${font}`;
  ctx.fillText(locale === "ru" ? "НОВА УГАДАЛА: Я" : "NOVA GUESSED: I'M", width / 2, 170);
  ctx.font = `200px ${font}`;
  ctx.fillText(result.archetype.emoji, width / 2, 420);
  ctx.fillStyle = "#fff";
  ctx.font = `800 120px ${font}`;
  ctx.fillText(result.archetype.name[locale], width / 2, 580);
  ctx.font = `600 46px ${font}`;
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillText(`${TRAIT_WORDS[result.type][locale]} · ${TRAIT_WORDS[result.second][locale]}`, width / 2, 660);

  const wishes = result.wishes.slice(0, 3);
  if (wishes.length) {
    const boxTop = 730, line = 66;
    const boxHeight = 70 + wishes.length * line * 1.6;
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(ctx, 90, boxTop, width - 180, boxHeight, 40);
    ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff";
    ctx.font = `700 34px ${font}`;
    ctx.fillText(locale === "ru" ? "ХОЧУ" : "I WANT", 140, boxTop + 70);
    ctx.font = `600 40px ${font}`;
    let y = boxTop + 140;
    for (const wish of wishes) {
      for (const [i, row] of wrap(ctx, `• ${wish}`, width - 300).slice(0, 2).entries()) {
        ctx.fillText(i ? `  ${row}` : row, 140, y);
        y += 52;
      }
      y += 18;
    }
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = `800 64px ${font}`;
  ctx.fillText(locale === "ru" ? "А ты кто?" : "Who are you?", width / 2, height - 150);
  ctx.font = `600 38px ${font}`;
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillText(url, width / 2, height - 90);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/png"));
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of text.split(" ")) {
    const next = row ? `${row} ${word}` : word;
    if (ctx.measureText(next).width > max && row) { rows.push(row); row = word; } else row = next;
  }
  if (row) rows.push(row);
  return rows;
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
