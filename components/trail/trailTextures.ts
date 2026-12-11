import * as THREE from "three";
import { fbm, mulberry32 } from "@/lib/trailScene";

// Textures drawn on a canvas, so «Тропа роста» needs no image files. Every function makes a new texture; the caller
// disposes it with the scene.

const TAU = Math.PI * 2;
type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void;

export function canvasTexture(width: number, height: number, draw: Draw, options: { repeat?: boolean; linear?: boolean } = {}): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (!options.linear) texture.colorSpace = THREE.SRGBColorSpace;
  if (options.repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Soft round dot. */
export const glowTexture = () => canvasTexture(64, 64, (c) => {
  const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 64, 64);
});

/** Four-point sparkle. */
export const starTexture = () => canvasTexture(64, 64, (c) => {
  c.translate(32, 32);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 30);
  glow.addColorStop(0, "rgba(255,255,255,0.9)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = glow;
  c.fillRect(-32, -32, 64, 64);
  c.fillStyle = "#ffffff";
  c.beginPath();
  for (let index = 0; index < 8; index += 1) {
    const radius = index % 2 === 0 ? 25 : 5;
    const angle = (index / 8) * TAU - Math.PI / 2;
    c.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  c.closePath();
  c.fill();
});

/** A cumulus puff with a bluish underside. */
export const puffTexture = () => canvasTexture(256, 256, (c, w) => {
  const rand = mulberry32(11);
  for (const pass of [0, 1]) {
    for (let index = 0; index < 16; index += 1) {
      const x = w * (0.2 + 0.6 * rand());
      const y = w * (0.52 + (rand() - 0.5) * 0.2) + (pass === 0 ? w * 0.035 : -w * 0.02);
      const radius = w * (0.09 + 0.15 * rand());
      const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, pass === 0 ? "rgba(178,192,232,0.6)" : "rgba(255,255,255,0.85)");
      gradient.addColorStop(1, pass === 0 ? "rgba(178,192,232,0)" : "rgba(255,255,255,0)");
      c.fillStyle = gradient;
      c.beginPath();
      c.arc(x, y, radius, 0, TAU);
      c.fill();
    }
  }
});

/** A big cloud deck, fading to nothing at the edges. */
export const cloudDeckTexture = (seed: number) => canvasTexture(256, 256, (c, w) => {
  const image = c.createImageData(w, w);
  for (let y = 0; y < w; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const n = fbm(x / 38 + seed * 17, y / 38 + seed * 5, seed, 4);
      const dx = x / w - 0.5;
      const dy = y / w - 0.5;
      const edge = Math.max(0, 1 - Math.hypot(dx, dy) * 2);
      const density = Math.max(0, Math.min(1, (n - 0.32) * 3.2)) * Math.min(1, edge * 2.6);
      const shade = 236 + Math.round((n - 0.5) * 36);
      const index = (y * w + x) * 4;
      image.data[index] = shade;
      image.data[index + 1] = shade + 3;
      image.data[index + 2] = 255;
      image.data[index + 3] = Math.round(density * 230);
    }
  }
  c.putImageData(image, 0, 0);
});

/** Luminance detail for the grass; the terrain's vertex colours give the hue. Tiles without seams. */
export const grassTexture = () => canvasTexture(256, 256, (c, w) => {
  c.fillStyle = "#e6e6e6";
  c.fillRect(0, 0, w, w);
  const rand = mulberry32(5);
  const wrapped = (x: number, y: number, margin: number, draw: (px: number, py: number) => void) => {
    for (const ox of [-w, 0, w]) {
      for (const oy of [-w, 0, w]) {
        const px = x + ox;
        const py = y + oy;
        if (px > -margin && px < w + margin && py > -margin && py < w + margin) draw(px, py);
      }
    }
  };
  for (let index = 0; index < 90; index += 1) {
    const x = rand() * w;
    const y = rand() * w;
    const radius = 14 + rand() * 36;
    const dark = rand() < 0.55;
    wrapped(x, y, radius, (px, py) => {
      const gradient = c.createRadialGradient(px, py, 0, px, py, radius);
      gradient.addColorStop(0, dark ? "rgba(120,120,120,0.16)" : "rgba(255,255,255,0.22)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gradient;
      c.fillRect(px - radius, py - radius, radius * 2, radius * 2);
    });
  }
  for (let index = 0; index < 3200; index += 1) {
    const x = rand() * w;
    const y = rand() * w;
    const length = 3 + rand() * 7;
    const angle = -Math.PI / 2 + (rand() - 0.5) * 1.1;
    const value = 140 + Math.floor(rand() * 115);
    c.strokeStyle = `rgba(${value},${value},${value},0.5)`;
    c.lineWidth = 1 + rand() * 0.9;
    wrapped(x, y, 10, (px, py) => {
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + Math.cos(angle) * length, py + Math.sin(angle) * length);
      c.stroke();
    });
  }
}, { repeat: true });

/** The sand path: a soft-edged strip with pebbles; u runs across, v along. */
export const pathTexture = () => canvasTexture(128, 256, (c, w, h) => {
  const rand = mulberry32(9);
  for (let x = 0; x < w; x += 1) {
    const u = x / (w - 1);
    const edge = Math.min(1, Math.min(u, 1 - u) / 0.28);
    const alpha = edge * edge * (3 - 2 * edge);
    c.fillStyle = `rgba(244,240,232,${alpha.toFixed(3)})`;
    c.fillRect(x, 0, 1, h);
  }
  for (let index = 0; index < 220; index += 1) {
    const x = w * (0.18 + rand() * 0.64);
    const y = rand() * h;
    const radius = 0.8 + rand() * 2.2;
    const value = 150 + Math.floor(rand() * 80);
    c.fillStyle = `rgba(${value},${value - 8},${value - 18},0.5)`;
    c.beginPath();
    c.ellipse(x, y, radius * 1.3, radius, rand() * 3, 0, TAU);
    c.fill();
  }
}, { repeat: true });

/** A shaft of light: bright at the top, fading down and to the sides. */
export const beamTexture = () => canvasTexture(64, 256, (c, w, h) => {
  const vertical = c.createLinearGradient(0, 0, 0, h);
  vertical.addColorStop(0, "rgba(255,246,214,0.85)");
  vertical.addColorStop(0.55, "rgba(255,246,214,0.28)");
  vertical.addColorStop(1, "rgba(255,246,214,0)");
  c.fillStyle = vertical;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = "destination-in";
  const side = c.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, "rgba(0,0,0,0)");
  side.addColorStop(0.5, "rgba(0,0,0,1)");
  side.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = side;
  c.fillRect(0, 0, w, h);
});

/** Falling water: vertical streaks, tiles along v. */
export const waterfallTexture = () => canvasTexture(64, 256, (c, w, h) => {
  const rand = mulberry32(21);
  c.fillStyle = "rgba(120,205,255,0.55)";
  c.fillRect(0, 0, w, h);
  for (let index = 0; index < 70; index += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const length = 30 + rand() * 90;
    c.strokeStyle = `rgba(255,255,255,${(0.25 + rand() * 0.5).toFixed(2)})`;
    c.lineWidth = 1 + rand() * 2.2;
    for (const oy of [-h, 0, h]) {
      c.beginPath();
      c.moveTo(x, y + oy);
      c.lineTo(x + (rand() - 0.5) * 2, y + oy + length);
      c.stroke();
    }
  }
  c.globalCompositeOperation = "destination-in";
  const side = c.createLinearGradient(0, 0, w, 0);
  side.addColorStop(0, "rgba(0,0,0,0)");
  side.addColorStop(0.12, "rgba(0,0,0,1)");
  side.addColorStop(0.88, "rgba(0,0,0,1)");
  side.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = side;
  c.fillRect(0, 0, w, h);
}, { repeat: true });

/** Chevrons on a platform: up or down. */
export const arrowTexture = (up: boolean) => canvasTexture(128, 128, (c, w) => {
  c.translate(w / 2, w / 2);
  if (!up) c.scale(1, -1);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, w / 2);
  glow.addColorStop(0, "rgba(255,255,255,0.35)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = glow;
  c.fillRect(-w / 2, -w / 2, w, w);
  c.strokeStyle = "#ffffff";
  c.lineWidth = 11;
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const offset of [-14, 18]) {
    c.beginPath();
    c.moveTo(-30, offset + 14);
    c.lineTo(0, offset - 14);
    c.lineTo(30, offset + 14);
    c.stroke();
  }
});

export const heartTexture = () => canvasTexture(64, 64, (c) => {
  c.fillStyle = "#ff6fa5";
  c.beginPath();
  c.moveTo(32, 54);
  c.bezierCurveTo(6, 36, 8, 12, 24, 12);
  c.bezierCurveTo(29, 12, 32, 16, 32, 20);
  c.bezierCurveTo(32, 16, 35, 12, 40, 12);
  c.bezierCurveTo(56, 12, 58, 36, 32, 54);
  c.fill();
});

export const zTexture = () => canvasTexture(64, 64, (c) => {
  c.fillStyle = "#ffffff";
  c.font = "bold 44px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("z", 32, 34);
});

/** The light inside the gate. */
export const doorTexture = () => canvasTexture(64, 64, (c) => {
  const gradient = c.createLinearGradient(0, 64, 0, 0);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(1, "rgba(255,236,190,0.7)");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 64, 64);
});

/** Rays around the sun. */
export const raysTexture = () => canvasTexture(256, 256, (c) => {
  c.translate(128, 128);
  for (let index = 0; index < 18; index += 1) {
    c.rotate(TAU / 18);
    const gradient = c.createLinearGradient(0, 0, 0, -128);
    gradient.addColorStop(0, "rgba(255,240,200,0.55)");
    gradient.addColorStop(1, "rgba(255,240,200,0)");
    c.fillStyle = gradient;
    c.beginPath();
    c.moveTo(-4, 0);
    c.lineTo(4, 0);
    c.lineTo(index % 2 ? 10 : 16, -128);
    c.lineTo(index % 2 ? -10 : -16, -128);
    c.closePath();
    c.fill();
  }
});

/** A rune circle for the platforms: thin ring, ticks and an inner ring (tinted by the material colour). */
export const runeTexture = () => canvasTexture(256, 256, (c, w) => {
  c.translate(w / 2, w / 2);
  c.strokeStyle = "#ffffff";
  c.lineCap = "round";
  c.lineWidth = 5;
  c.beginPath();
  c.arc(0, 0, w * 0.45, 0, TAU);
  c.stroke();
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, w * 0.34, 0, TAU);
  c.stroke();
  c.lineWidth = 6;
  for (let index = 0; index < 24; index += 1) {
    const angle = (index / 24) * TAU;
    const inner = w * (index % 2 ? 0.37 : 0.36);
    const outer = w * (index % 2 ? 0.415 : 0.425);
    c.beginPath();
    c.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    c.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    c.stroke();
  }
  c.lineWidth = 4;
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * TAU;
    c.beginPath();
    c.moveTo(Math.cos(angle) * w * 0.12, Math.sin(angle) * w * 0.12);
    c.lineTo(Math.cos(angle + 0.5) * w * 0.28, Math.sin(angle + 0.5) * w * 0.28);
    c.stroke();
  }
});

/** Dark soft blob for the shadow of small things when real shadows are off. */
export const blobTexture = () => canvasTexture(64, 64, (c) => {
  const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(20,30,10,0.55)");
  gradient.addColorStop(0.6, "rgba(20,30,10,0.25)");
  gradient.addColorStop(1, "rgba(20,30,10,0)");
  c.fillStyle = gradient;
  c.fillRect(0, 0, 64, 64);
});
