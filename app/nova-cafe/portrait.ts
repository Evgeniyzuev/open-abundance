import { Application, Graphics, MeshPlane, Sprite, Texture } from "pixi.js";
import { eyeLayer } from "./eyes";

const clamp = (n: number) => Math.min(1, Math.max(0, n));
function smooth(n: number) {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
}

// Coordinates in the original 640 × 960 illustration. Pin the window, table and cup.
function weights(x: number, y: number) {
  const head = smooth((1.22 - Math.hypot((x - 336) / 176, (y - 224) / 182)) / .47);
  const shoulders = smooth((1 - Math.hypot((x - 360) / 253, (y - 420) / 194)) * 2)
    * smooth((Math.hypot(x - 250, y - 500) - 78) / 75);
  const brow = smooth((17 - Math.abs(y - (x < 340 ? 213 : 201))) / 10)
    * smooth((38 - Math.abs(x - (x < 340 ? 292 : 380))) / 15);
  const hair = smooth((Math.abs(x - 335) - 94) / 55)
    * smooth((1 - Math.hypot((x - 330) / 225, (y - 314) / 140)) * 3);
  const lip = smooth((42 - Math.hypot(x - 347, (y - 303) * 1.6)) / 18);
  return { x, y, head, shoulders, brow, hair, lip };
}

// Feather the existing smile at its edges, keeping the nose and jaw from the original pose.
function smileLayer(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 54;
  const c = canvas.getContext("2d")!;
  c.drawImage(image, -299, -279);
  c.globalCompositeOperation = "destination-in";
  c.scale(1, .56);
  const mask = c.createRadialGradient(48, 48, 34, 48, 48, 48);
  mask.addColorStop(0, "black");
  mask.addColorStop(1, "transparent");
  c.fillStyle = mask;
  c.fillRect(0, 0, 96, 98);
  const sprite = new Sprite(Texture.from(canvas));
  sprite.pivot.set(48, 24);
  return sprite;
}

function locks(hair: Graphics, swing: number) {
  hair.clear();
  for (let i = 0; i < 3; i++) {
    const d = swing * (1 + i * .24);
    hair.moveTo(238 + i, 151)
      .bezierCurveTo(227, 222, 129 + d, 251 + i * 7, 177 + d, 303)
      .bezierCurveTo(199 + d, 343, 153 + d, 384 + i * 3, 133 + d, 352)
      .stroke({ width: i ? .8 : 2, color: i ? 0x79432b : 0x382019, alpha: .8 });
    hair.moveTo(433, 159)
      .bezierCurveTo(477, 242, 514 + d, 249 + i * 8, 491 + d, 302)
      .quadraticCurveTo(482 + d, 332, 531 + d, 361 + i * 4)
      .stroke({ width: i ? .7 : 1.5, color: 0x331913, alpha: .75 });
  }
}

async function picture(name: string) {
  const image = new Image();
  image.src = '/characters/alina/' + name + '.webp';
  await image.decode();
  return image;
}

export async function createPortrait(host: HTMLElement) {
  const [calm, happy] = await Promise.all([picture("calm"), picture("smile")]);
  const app = new Application();
  await app.init({ width: 640, height: 960, preference: "webgl", autoStart: false, eventMode: "none" });
  const face = new MeshPlane({ texture: Texture.from(calm), verticesX: 81, verticesY: 121 });
  const eyesLayer = eyeLayer();
  const mouth = smileLayer(happy);
  const hair = new Graphics();
  app.stage.addChild(face, eyesLayer.sprite, mouth, hair);
  const base = face.geometry.getBuffer("aPosition");
  const points: (ReturnType<typeof weights> & { i: number })[] = [];
  for (let i = 0; i < base.data.length; i += 2) {
    const point = weights(base.data[i], base.data[i + 1]);
    if (point.head || point.shoulders || point.hair) points.push({ ...point, i });
  }

  let time = 0, nextBlink = 1.6, repeat = false, nextLook = 2.4;
  let tx = 0, ty = 0, gx = 0, gy = 0, hx = 0, hy = 0, tap = -5, smile = 0, lag = 0;
  function follow(event: PointerEvent) {
    if (!app.ticker.started || !event.isPrimary) return;
    const rect = host.getBoundingClientRect();
    const scale = Math.max(rect.width / 640, rect.height / 960);
    const x = (event.clientX - rect.left - rect.width / 2) / scale + 320;
    const y = (event.clientY - rect.top - (rect.height - 960 * scale) * .2) / scale;
    tx = Math.tanh((x - 340) / 110);
    ty = Math.tanh((y - 235) / 145);
    nextLook = time + 1.45;
    if (event.type === "pointerdown") tap = time;
  }

  function pose(dt: number) {
    time += dt;
    if (time >= nextLook) {
      const away = !tx && !ty;
      tx = away ? (Math.random() < .5 ? -.82 : .64) : 0;
      ty = away ? Math.random() * .85 - .2 : 0;
      nextLook = time + (away ? .65 + Math.random() : 1.8 + Math.random() * 3);
    }
    const age = time - nextBlink;
    const closure = smooth(age / .085) * smooth((.235 - age) / .12);
    if (age > .235) {
      repeat = !repeat && Math.random() < .14;
      nextBlink = time + (repeat ? .14 : 2.2 + Math.random() * 4);
    }
    // Eyes lead, then the head follows. A touch adds one small nod.
    const eyes = 1 - Math.exp(-dt * 22), neck = 1 - Math.exp(-dt * 4);
    gx += (tx - gx) * eyes;
    gy += (ty - gy) * eyes;
    hx += (gx - hx) * neck;
    hy += (gy - hy) * neck;
    const nod = Math.sin(Math.PI * clamp((time - tap) / .52)) ** 2;
    const breath = Math.sin(time * 1.42 + .23 * Math.sin(time * .65));
    const tilt = hx * .024 + .009 * Math.sin(time * .91);
    const sinceTap = time - tap;
    const warmth = smooth(sinceTap / .35) * smooth((2.8 - sinceTap) / .95);
    smile += (warmth - smile) * (1 - Math.exp(-dt * 14));
    const surprise = Math.sin(Math.PI * clamp(sinceTap / .72));
    lag += (hx - lag) * (1 - Math.exp(-dt * 5));
    const swing = 8 * (lag - hx) + 1.3 * Math.sin(time * 1.6);
    const lift = hy * 3 + nod * 4 - breath;
    eyesLayer.sprite.position.set(340 + hx * 4, 310 + lift);
    eyesLayer.sprite.rotation = tilt;
    eyesLayer.draw(gx, gy, closure, smile);
    mouth.alpha = smooth((smile - .15) / .65);
    mouth.position.set(347 + hx * 4 + 7 * tilt, 303 + lift + 7 * tilt);
    mouth.rotation = tilt;
    mouth.scale.set(.84 + .16 * smile, .7 + .3 * smile);
    locks(hair, swing);
    for (const p of points) {
      const x = p.x + p.head * (hx * 4 - (p.y - 310) * tilt);
      const y = p.y + p.head * (lift + (p.x - 340) * tilt)
        - p.shoulders * breath * 2.6;
      base.data[p.i] = x + p.hair * swing + p.lip * (p.x - 347) * .17 * smile;
      base.data[p.i + 1] = y - p.brow * (surprise * (p.x < 340 ? 3 : 4) + smile - closure)
        - p.lip * Math.abs(p.x - 347) * .12 * smile;
    }
    base.update();
  }
  pose(0);
  app.ticker.maxFPS = 40;
  app.ticker.add(ticker => pose(ticker.deltaMS / 1000));
  app.render();
  host.appendChild(app.canvas);
  host.addEventListener("pointermove", follow);
  host.addEventListener("pointerdown", follow);
  return {
    play(active: boolean) {
      if (active) app.start();
      else app.stop();
    },
    dispose() {
      host.removeEventListener("pointermove", follow);
      host.removeEventListener("pointerdown", follow);
      app.destroy(true, { children: true, texture: true, textureSource: true });
    }
  };
}
