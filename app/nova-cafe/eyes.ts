import { Sprite, Texture } from "pixi.js";

type Brush = CanvasRenderingContext2D;

function disc(c: Brush, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

// Local coordinates run from the inner corner (-21) to the temple (+22).
// Both eyelids converge on the same curve, so the iris never leaks past a lash.
function eye(c: Brush, left: boolean, gazeX: number, gazeY: number, blink: number, smile: number) {
  const side = left ? -1 : 1;
  c.save();
  c.translate(left ? 298 : 379, left ? 244 : 231);
  c.rotate(left ? .045 : -.36);
  c.scale(side, 1);
  const skin = c.createRadialGradient(3, -4, 9, 3, -4, 32);
  skin.addColorStop(0, "#e29c6c");
  skin.addColorStop(.75, left ? "#d68a5c" : "#df9768");
  skin.addColorStop(1, "#df936000");
  c.save();
  c.scale(1, .72);
  disc(c, 3, -4, 32, skin);
  c.restore();

  if (!left) {
    const corner = c.createRadialGradient(31, -3, 5, 31, -3, 10);
    corner.addColorStop(0, "#cc8054");
    corner.addColorStop(1, "#cc805400");
    disc(c, 31, -3, 10, corner);
  }
  const top = -14.5 + 24.5 * blink + smile * 2 * (1 - blink);
  const bottom = 10 - 5 * smile * (1 - blink);
  const upper = (path: Path2D) => {
    path.moveTo(-21, 0);
    path.bezierCurveTo(-12, top, 8, top, 22, 0);
  };
  const aperture = new Path2D();
  upper(aperture);
  aperture.bezierCurveTo(8, bottom, -12, bottom, -21, 0);
  c.save();
  c.clip(aperture);
  const white = c.createLinearGradient(0, -10, 0, 8);
  white.addColorStop(0, "#9d7261");
  white.addColorStop(.65, "#f7e5cd");
  white.addColorStop(1, "#eac6a9");
  c.fillStyle = white;
  c.fillRect(-22, -18, 46, 34);

  const x = (left ? -1.6 : 0) + side * gazeX * 5.3;
  const y = -2.9 + gazeY * 2.8 + (left ? 0 : gazeX * 1.6);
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
  disc(c, x + side * 2.4, y - 3, 1.45, "#fffdf1");
  disc(c, x - side * 3, y + 2, .75, "#ffffeaad");
  c.restore();

  c.strokeStyle = "#653324";
  c.lineWidth = .85;
  c.stroke(aperture);
  c.beginPath();
  c.moveTo(-20, -4);
  c.bezierCurveTo(-12, -21 + blink * 10, 10, -23 + blink * 8, 21, -9);
  c.strokeStyle = "#75381a91";
  c.lineWidth = .75;
  c.stroke();
  const lashes = new Path2D();
  upper(lashes);
  lashes.quadraticCurveTo(27, 0, 33, -7 + 4 * blink);
  lashes.quadraticCurveTo(28, -3, 21, -4);
  lashes.bezierCurveTo(10, top - 7, -13, top - 3, -21, 0);
  c.fillStyle = "#1c0c0b";
  c.fill(lashes);
  for (let i = 0; i < 9; i++) {
    const u = .39 + i * .073;
    const px = -21 + 43 * u;
    const py = 3 * u * (1 - u) * top;
    c.beginPath();
    c.moveTo(px - 1, py - 1);
    c.quadraticCurveTo(px + 2, py - 2, px + 3 + u, py - 8 + blink * 13 + Math.sin(i * 4));
    c.lineTo(px + 1.8, py);
    c.fill();
  }
  c.restore();
}

// Upload only a small transparent strip. The rest of the café stays on the GPU.
export function eyeLayer() {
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
    draw(x: number, y: number, blink: number, smile: number) {
      // Skip texture uploads once the eyes have settled between gestures.
      const key = [x, y, blink, smile].map(value => Math.round(value * 100)).join(",");
      if (key === previous) return;
      previous = key;
      c.clearRect(248, 196, 184, 78);
      eye(c, true, x, y, blink, smile);
      eye(c, false, x, y, blink, smile);
      sprite.texture.source.update();
    }
  };
}
