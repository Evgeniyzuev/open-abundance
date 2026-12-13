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
    const x = position.getX(i) * (1 - 0.23 * Math.max(0, -y) ** 1.5);
    position.setX(i, x);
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
    c.fillStyle = "#ffcfac";
    c.fillRect(0, 0, 512, 512);
    c.lineCap = "round";
    const wow = p.mood === "wow",
      focus = p.mood === "focus",
      laugh = p.mood === "laugh";
    for (const side of [-1, 1]) {
      c.save();
      c.translate(256 + side * 96, 290);
      c.scale(side, 1);
      const blush = c.createRadialGradient(25, 57, 1, 25, 57, 64);
      blush.addColorStop(0, "#ff6e79a8");
      blush.addColorStop(1, "#ff938000");
      oval(25, 57, 68, 43, blush);
      const shut = Math.max(p.blink, side === 1 ? p.wink : 0, laugh ? 1 : 0);
      const y = wow ? -88 : focus ? -54 : -71 - (side === -1 ? 12 * p.wink : 0);
      arc(-43, y + (focus ? 14 : 0), 4, y - 27, 55, y + 4, 10, "#563032");
      const h = (wow ? 53 : focus ? 29 : 41) * (1 - shut);
      if (h < 6) arc(-44, 2, 0, -29, 52, 1, 9, ink);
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
        const iris = c.createLinearGradient(0, -35, 0, 38);
        iris.addColorStop(0, "#10192c");
        iris.addColorStop(0.63, stage ? "#8658cf" : "#368775");
        iris.addColorStop(1, stage ? "#ffbbf4" : "#d4ed88");
        oval(x, 0, 37, 44, ink);
        oval(x, 0, 34, 41, iris);
        oval(x, -5, 22, 29, "#18172b");
        oval(x - side * 14, -19, 10, 10, "white");
        oval(x + side * 13, 14, 4, 4, "#fff9e2");
        c.restore();
        c.beginPath();
        c.moveTo(-53, 7);
        c.bezierCurveTo(-40, -h * 1.35, 27, -h * 1.45, 54, -8);
        c.lineTo(65, -18);
        c.strokeStyle = ink;
        c.lineWidth = 8;
        c.stroke();
        arc(39, -h * 0.64, 52, -h * 0.7, 56, -h, 5, ink);
      }
      c.restore();
    }
    arc(249, 356, 256, 360, 263, 356, 4, "#c77862");
    oval(254, 345, 6, 3, "#ffe5cf");
    const amount = lip;
    const wide = (focus ? 29 : 47) * (1 - 0.52 * (wow ? 1 : round * amount));
    const height = amount * 31;
    const smile = wow || focus ? 0 : laugh ? 18 : 12;
    c.save();
    c.translate(256, 409);
    c.beginPath();
    c.moveTo(-wide, -smile);
    c.quadraticCurveTo(0, smile - height, wide, -smile);
    c.quadraticCurveTo(0, smile + height * 1.9, -wide, -smile);
    c.fillStyle = "#611f38";
    c.fill();
    c.strokeStyle = "#bb5154";
    c.lineWidth = 5;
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
