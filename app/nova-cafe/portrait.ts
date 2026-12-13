import { Application, Graphics, MeshPlane, Sprite, Texture } from "pixi.js";
import { cafePresence } from "./presence";
import { headPose, headWeight } from "./rig";
import { eyeLayer } from "./eyes";

const clamp = (n: number) => Math.min(1, Math.max(0, n));
function smooth(n: number) {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
}

// Coordinates in the original 640 × 960 illustration. Pin the window, table and cup.
function weights(x: number, y: number) {
  const head = headWeight(x, y);
  const shoulders = smooth((1 - Math.hypot((x - 430) / 89, (y - 461) / 78)) * 2);
  const brow = smooth((17 - Math.abs(y - (x < 340 ? 213 : 201))) / 10)
    * smooth((38 - Math.abs(x - (x < 340 ? 292 : 380))) / 15);
  const steam = smooth((1 - Math.hypot((x - 246) / 39, (y - 395) / 49)) * 1.8);
  return { x, y, head, shoulders, brow, steam };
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
  const [calm, happy, blink] = await Promise.all([picture("calm"), picture("smile"), picture("blink")]);
  const app = new Application();
  await app.init({ width: 640, height: 960, preference: "webgl", autoStart: false, eventMode: "none" });
  const face = new MeshPlane({ texture: Texture.from(calm), verticesX: 81, verticesY: 121 });
  const eyesLayer = eyeLayer(blink);
  const mouth = smileLayer(happy);
  const hair = new Graphics();
  app.stage.addChild(face, eyesLayer.sprite, mouth, hair);
  const base = face.geometry.getBuffer("aPosition");
  const points: (ReturnType<typeof weights> & { i: number })[] = [];
  for (let i = 0; i < base.data.length; i += 2) {
    const point = weights(base.data[i], base.data[i + 1]);
    if (point.head || point.shoulders || point.steam) points.push({ ...point, i });
  }

  const presence = cafePresence();
  let time = 0, nextBlink = 1.6, repeat = false;
  let gx = 0, gy = 0, hx = 0, hy = 0, smile = 0, lag = 0;
  let lean = 0, chin = 0;
  function follow(event: PointerEvent) {
    if (!app.ticker.started || !event.isPrimary) return;
    const rect = host.getBoundingClientRect();
    const scale = Math.max(rect.width / 640, rect.height / 960);
    const x = (event.clientX - rect.left - rect.width / 2) / scale + 320;
    const y = (event.clientY - rect.top - (rect.height - 960 * scale) * .2) / scale;
    presence.notice(x, y, event.type === "pointerdown");
  }

  function pose(dt: number) {
    time += dt;
    const target = presence.step(dt);
    const age = time - nextBlink;
    const closure = smooth(age / .085) * smooth((.235 - age) / .12);
    if (age > .235) {
      repeat = !repeat && Math.random() < .14;
      nextBlink = time + (repeat ? .14 : 2.2 + Math.random() * 4);
    }
    // Eyes lead, then the head follows. A touch adds one small nod.
    const eyes = 1 - Math.exp(-dt * 22), neck = 1 - Math.exp(-dt * 4);
    gx += (target.x - gx) * eyes;
    gy += (target.y - gy) * eyes;
    hx += (gx - hx) * neck;
    hy += (gy - hy) * neck;
    const posture = 1 - Math.exp(-dt * 2.7);
    lean += (target.lean - lean) * posture;
    chin += (target.chin - chin) * posture;
    const breath = Math.sin(time * 1.42 + .23 * Math.sin(time * .65));
    const tilt = lean + hx * .024 + .009 * Math.sin(time * .91);
    smile += (target.smile - smile) * (1 - Math.exp(-dt * 14));
    lag += (hx - lag) * (1 - Math.exp(-dt * 5));
    const swing = 8 * (lag - hx) + 1.3 * Math.sin(time * 1.6);
    const lift = chin + hy * 3 + target.nod * 4 - breath;
    const head = headPose(hx, lift, tilt);
    eyesLayer.sprite.position.set(head.x(340, 310), head.y(340, 310));
    eyesLayer.sprite.rotation = head.angle;
    eyesLayer.draw(gx, gy, closure);
    mouth.alpha = smooth((smile - .3) / .37);
    mouth.position.set(head.x(347, 303), head.y(347, 303));
    mouth.rotation = head.angle;
    locks(hair, swing * .45);
    hair.position.set(hx + lean * 40, lift * .2);
    const drift = Math.sin(time * 1.8) * 4;
    const rise = Math.cos(time * 1.25) * 3;
    for (const p of points) {
      base.data[p.i] = p.x + p.head * (head.x(p.x, p.y) - p.x) + p.steam * drift;
      base.data[p.i + 1] = p.y + p.head * (head.y(p.x, p.y) - p.y)
        + p.steam * rise - p.shoulders * breath * 1.4 - p.brow * target.brows * 1.4;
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
