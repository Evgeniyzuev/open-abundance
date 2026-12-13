import * as T from "three";
import type { performancePose } from "@/lib/world/performance";

export function createFace() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const geometry = new T.SphereGeometry(1, 64, 44);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const x = position.getX(i) * (1 - 0.37 * Math.max(0, -y) ** 1.8);
    position.setX(i, x);
    if (position.getZ(i) > 0) {
      const nose =
        0.082 * Math.exp(-((x / 0.096) ** 2 + ((y + 0.32) / 0.115) ** 2)) +
        0.044 * Math.exp(-((x / 0.088) ** 2 + ((y + 0.18) / 0.21) ** 2));
      position.setZ(i, position.getZ(i) + nose);
    }
    uv.setXY(i, position.getZ(i) > 0 ? 0.5 + x * 0.5 : 0, 0.5 + y * 0.5);
  }
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ map, roughness: 0.92 }),
  );
  const oval = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: string | CanvasGradient,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    c.fill();
  };
  const arc = (
    x: number,
    y: number,
    cx: number,
    cy: number,
    ex: number,
    ey: number,
    width: number,
    color: string,
  ) => {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(cx, cy, ex, ey);
    c.stroke();
  };
  const ink = "#321b29";
  function paint(
    p: ReturnType<typeof performancePose>,
    lip: number,
    round: number,
    stage: boolean,
  ) {
    const skin = c.createRadialGradient(256, 279, 80, 256, 269, 270);
    skin.addColorStop(0, "#ffe0ce");
    skin.addColorStop(0.68, "#ffcfba");
    skin.addColorStop(1, "#e89587");
    c.fillStyle = skin;
    c.fillRect(0, 0, 512, 512);
    c.lineCap = "round";
    const wow = p.mood === "wow",
      focus = p.mood === "focus",
      laugh = p.mood === "laugh";
    for (const side of [-1, 1]) {
      c.save();
      c.translate(256 + side * 95, 270);
      c.scale(side, 1);
      c.rotate(-0.083);
      const blush = c.createRadialGradient(28, 62, 1, 28, 62, 64);
      blush.addColorStop(0, "#fc687c89");
      blush.addColorStop(1, "#ff938000");
      oval(28, 62, 71, 51, blush);
      const shut = Math.max(p.blink, side === 1 ? p.wink : 0, laugh ? 1 : 0);
      const y = wow ? -77 : focus ? -45 : -58 - (side === -1 ? 12 * p.wink : 0);
      c.beginPath();
      c.moveTo(-44, y + (focus ? 14 : 0));
      c.quadraticCurveTo(22, y - 29, 66, y + 3);
      c.quadraticCurveTo(28, y - 16, -43, y + 8 + (focus ? 14 : 0));
      c.fillStyle = stage ? "#482037" : "#774136";
      c.fill();
      const shadow = c.createRadialGradient(8, -13, 4, 8, -13, 68);
      shadow.addColorStop(0, "#b64f58a6");
      shadow.addColorStop(1, "#d5616300");
      oval(8, -14, 70, 44, shadow);
      const h = (wow ? 36 : focus ? 17 : 26) * (1 - shut);
      if (h < 6) arc(-48, 2, 0, -22, 52, 1, 7, ink);
      else {
        c.save();
        c.beginPath();
        c.moveTo(-53, 7);
        c.bezierCurveTo(-40, -h * 1.35, 27, -h * 1.45, 54, -8);
        c.bezierCurveTo(46, h * 1.12, -26, h * 1.27, -53, 7);
        c.fillStyle = "#fffaf4";
        c.fill();
        c.clip();
        const x = -2 + side * p.glance * 12;
        const iris = c.createLinearGradient(0, -24, 0, 24);
        iris.addColorStop(0, "#10192c");
        iris.addColorStop(0.63, stage ? "#8658cf" : "#368775");
        iris.addColorStop(1, stage ? "#ffbbf4" : "#d4ed88");
        oval(x, 0, 27, 29, ink);
        oval(x, 0, 24, 27, iris);
        oval(x, -5, 14, 18, "#18172b");
        oval(x - side * 10, -12, 6, 6, "white");
        oval(x + side * 9, 12, 3, 3, "#fff9e2");
        c.restore();
        c.beginPath();
        c.moveTo(-53, 7);
        c.bezierCurveTo(-40, -h * 1.35, 27, -h * 1.45, 54, -8);
        c.lineTo(69, -21);
        c.strokeStyle = ink;
        c.lineWidth = 6;
        c.stroke();
        for (let i = 0; i < 4; i++)
          arc(
            29 + i * 7,
            -h * (0.95 - i * 0.18),
            39 + i * 7,
            -h * (1.12 - i * 0.18),
            40 + i * 8,
            -h * (1.38 - i * 0.18),
            2.6,
            ink,
          );
        arc(-40, -h * 0.59, -2, -h * 1.86, 45, -h * 0.72, 1.8, "#a959498a");
        arc(-26, h * 0.71, 24, h * 1.24, 52, -4, 1.8, "#8e4a449e");
      }
      c.restore();
    }
    oval(256, 349, 12, 4, "#d5897760");
    for (const s of [-1, 1]) oval(256 + s * 11, 348, 3.8, 1.8, "#a6524ca8");
    oval(254, 333, 6, 3, "#ffe5cf");
    const amount = lip;
    const wide = (focus ? 41 : 54) * (1 - 0.52 * (wow ? 1 : round * amount));
    const height = amount * 31;
    const smile = wow || focus ? 0 : laugh ? 18 : 12;
    c.save();
    c.translate(256, 398);
    const lipstick = c.createLinearGradient(0, -14, 0, height + 18);
    lipstick.addColorStop(0, "#c64e61");
    lipstick.addColorStop(0.63, "#ee6574");
    lipstick.addColorStop(1, "#f8938d");
    c.beginPath();
    c.moveTo(-wide, -smile);
    c.bezierCurveTo(
      -wide * 0.55,
      -smile - 2 - height * 0.5,
      -wide * 0.34,
      -21 - height * 0.42,
      0,
      -12 - height * 0.48,
    );
    c.bezierCurveTo(
      wide * 0.34,
      -21 - height * 0.42,
      wide * 0.55,
      -smile - 2 - height * 0.5,
      wide,
      -smile,
    );
    c.bezierCurveTo(
      wide * 0.55,
      height + 23,
      -wide * 0.55,
      height + 23,
      -wide,
      -smile,
    );
    c.fillStyle = lipstick;
    c.fill();
    oval(-5, height * 0.85 + 7, wide * 0.24, 1.85, "#ffcabfd9");
    c.beginPath();
    c.moveTo(-wide, -smile);
    c.quadraticCurveTo(0, smile - height, wide, -smile);
    c.quadraticCurveTo(0, smile + height * 1.9, -wide, -smile);
    c.fillStyle = "#611f38";
    c.fill();
    c.strokeStyle = "#992e49";
    c.lineWidth = 2.8;
    c.stroke();
    c.clip();
    if (amount > 0.15) {
      oval(0, height * 0.91, wide * 0.8, height * 0.54, "#ff8490");
      if (!wow) oval(0, -height * 0.65, wide, 0.32 * height, "#fff7e6");
    }
    c.restore();
    map.needsUpdate = true;
  }
  return { mesh, paint };
}
