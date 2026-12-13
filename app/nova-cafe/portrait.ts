import { Application, MeshPlane, Texture } from "pixi.js";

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
  const left = x < 340;
  const dx = x - (left ? 300 : 378);
  const dy = y - (left ? 241 : 228) + dx * (left ? .05 : .22);
  const iris = smooth((21 - Math.abs(dx)) / 12) * smooth((11 - Math.abs(dy)) / 7);
  const lid = smooth((30 - Math.abs(dx)) / 12) * smooth((24 - Math.abs(dy)) / 13);
  return { x, y, head, shoulders, iris, close: lid * (5 - dy) };
}

async function picture(name: string) {
  const image = new Image();
  image.src = '/characters/alina/' + name + '.webp';
  await image.decode();
  return image;
}

export async function createPortrait(host: HTMLElement) {
  const images = await Promise.all([picture("calm"), picture("blink")]);
  const app = new Application();
  await app.init({ width: 640, height: 960, preference: "webgl", autoStart: false, eventMode: "none" });
  const [face, blink] = images.map(image => {
    const mesh = new MeshPlane({ texture: Texture.from(image), verticesX: 161, verticesY: 241 });
    app.stage.addChild(mesh);
    return mesh;
  });
  const base = face.geometry.getBuffer("aPosition");
  const lids = blink.geometry.getBuffer("aPosition");
  const points: (ReturnType<typeof weights> & { i: number })[] = [];
  for (let i = 0; i < base.data.length; i += 2) {
    const point = weights(base.data[i], base.data[i + 1]);
    if (point.head || point.shoulders) points.push({ ...point, i });
  }

  let time = 0, nextBlink = 1.6, repeat = false, nextLook = 2.4;
  let tx = 0, ty = 0, gx = 0, gy = 0, hx = 0, hy = 0, tap = -1;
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
    blink.alpha = smooth((closure - .35) / .48);
    for (const p of points) {
      const x = p.x + p.head * (hx * 4 - (p.y - 310) * tilt);
      const y = p.y + p.head * (hy * 3 + nod * 4 + (p.x - 340) * tilt - breath)
        - p.shoulders * breath * 2.6;
      base.data[p.i] = x + p.iris * gx * 4;
      base.data[p.i + 1] = y + p.iris * gy * 2 + p.close * closure * .65;
      if (blink.alpha) {
        lids.data[p.i] = x;
        lids.data[p.i + 1] = y;
      }
    }
    base.update();
    if (blink.alpha) lids.update();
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
