import { Sprite, Texture } from "pixi.js";

type Brush = CanvasRenderingContext2D;

function disc(c: Brush, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

// Trace only the visible whites. Leave the painted liner, lashes and lower
// lid in calm.webp untouched, even when looking to the edge of the screen.
const leftEye = new Path2D("M279 244 Q299 226 318 245 C303 254 286 253 279 244Z");
const rightEye = new Path2D("M359 238 Q376 213 398 224 C391 239 376 238 359 238Z");

function eye(c: Brush, left: boolean, gazeX: number, gazeY: number) {
  c.save();
  c.clip(left ? leftEye : rightEye);
  c.translate(left ? 300 : 378, left ? 241 : 228);
  const white = c.createLinearGradient(0, -10, 0, 8);
  white.addColorStop(0, "#9d7261");
  white.addColorStop(.65, "#f7e5cd");
  white.addColorStop(1, "#eac6a9");
  c.fillStyle = white;
  c.fillRect(-22, -18, 46, 34);

  const x = gazeX * 4.5;
  const y = gazeY * 2.5;
  disc(c, x, y, 10.9, "#261e16");
  const iris = c.createLinearGradient(0, y - 9, 0, y + 10);
  iris.addColorStop(0, "#181610");
  iris.addColorStop(.44, "#42432b");
  iris.addColorStop(1, "#b9c282");
  disc(c, x, y, 9.6, iris);
  for (let i = 0; i < 26; i++) {
    const angle = i * .241;
    disc(c, x + Math.cos(angle) * (7 + Math.sin(i * 5)), y + Math.sin(angle) * 7.7, .52, "#f4ce7919");
  }
  disc(c, x, y - .7, 4.7, "#100e0b");
  disc(c, x + 2.4, y - 3, 1.45, "#fffdf1");
  disc(c, x - 3, y + 2, .75, "#ffffeaad");
  c.restore();
}

// Upload only a small transparent strip. The rest of the café stays on the GPU.
export function eyeLayer(closed: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 368;
  canvas.height = 156;
  const c = canvas.getContext("2d")!;
  c.scale(2, 2);
  c.translate(-248, -196);
  const sprite = new Sprite(Texture.from(canvas));
  sprite.scale.set(.5);
  sprite.pivot.set((340 - 248) * 2, (310 - 196) * 2);
  let previous = "";
  return {
    sprite,
    draw(x: number, y: number, blink: number) {
      // Skip texture uploads once the eyes have settled between gestures.
      const key = [x, y, blink].map(value => Math.round(value * 100)).join(",");
      if (key === previous) return;
      previous = key;
      c.clearRect(248, 196, 184, 78);
      // At rest use the original eyes, including their painted highlights.
      c.globalAlpha = Math.min(1, Math.hypot(x, y) * 5);
      eye(c, true, x, y);
      eye(c, false, x, y);
      c.globalAlpha = Math.min(1, Math.max(0, (blink - .26) / .42));
      if (c.globalAlpha) c.drawImage(closed, 248, 196, 184, 78, 248, 196, 184, 78);
      c.globalAlpha = 1;
      sprite.texture.source.update();
    }
  };
}
