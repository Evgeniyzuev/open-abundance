import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { miniature } from "./land";

const places = [
  [
    "home",
    0,
    0,
    "Дом",
    "Здесь растёт Ядро. Передвинь ползунок, чтобы рассеять туман.",
  ],
  [
    "studio",
    2,
    133,
    "Продать первую чашку",
    "Сними чашку у окна и выбери кадр для объявления.",
  ],
  [
    "garden",
    4,
    36,
    "Вырастить сад",
    "Выбери одно растение для солнечного подоконника.",
  ],
  ["forest", 6, 229, "Ночь у костра", "Пригласи друзей в поход на выходные."],
  [
    "beach",
    8,
    307,
    "Отдых у океана",
    "Найди две даты для поездки и сравни цены.",
  ],
  ["japan", 9, 187, "Увидеть сакуру", "Выбери город и узнай сроки цветения."],
  ["light", 10, 84, "Выйти под парусом", "Найди вводное занятие в яхт-клубе."],
  ["peaks", 11, 12, "Покорить вершину", "Наметь первый пеший маршрут."],
  [
    "stars",
    12,
    263,
    "Увидеть Сатурн",
    "Проверь расписание местной обсерватории.",
  ],
  ["cafe", 14, 155, "Открыть кофейню", "Посчитай себестоимость одной чашки."],
  ["forest", 15, 337, "Жить среди сосен", "Подбери три места для своего дома."],
  ["garden", 16, 213, "Собрать близких", "Определи дату общего ужина."],
  [
    "beach",
    17,
    56,
    "Научиться плавать",
    "Узнай, где проходят занятия для начинающих.",
  ],
  ["peaks", 18, 291, "Встретить рассвет в горах", "Выбери смотровую площадку."],
  [
    "light",
    19,
    111,
    "Путешествие вдоль берега",
    "Отметь три остановки на карте.",
  ],
  [
    "stars",
    20,
    182,
    "Снять Млечный Путь",
    "Найди место без городской засветки.",
  ],
];
const reach = (n) => 3.6 + n * 0.68;
const vec = (...a) => new T.Vector3(...a);
export function mountIslands(root) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    root.innerHTML =
      '<section class="dock glass">Для карты нужен WebGL 2. Открой страницу в Safari или Chrome с аппаратным ускорением.</section>';
    return;
  }
  root.innerHTML = `<div class="markers"></div>
 <header><b class="glass">Мой мир</b><button class="glass" data-home aria-label="Вернуться к Ядру"><span class="sun"></span><span id="rank"></span></button></header>
 <aside><button class="glass" data-reset aria-label="Вся карта" title="Вся карта">⛶</button><div class="zoom glass"><button aria-label="Приблизить" data-in>+</button><button aria-label="Отдалить" data-out>−</button></div></aside>
 <section class="dock glass"><div class="info" aria-live="polite"></div><div class="range"><b>Ядро</b><input type="range" min="1" max="20" value="6" aria-label="Демонстрационный уровень Ядра"><b id="num"></b></div><button class="next"></button></section>`;
  const $ = (s) => root.querySelector(s),
    canvas = renderer.domElement;
  root.prepend(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 0.1, 180);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.enablePan = false;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = 1.38;
  controls.minDistance = 4.5;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  scene.add(new T.HemisphereLight(0xfff9ee, 0xb7adcf, 1.96));
  const light = new T.DirectionalLight(0xffe6bc, 2.1);
  light.position.set(-6, 10, 5);
  scene.add(light);
  function glowTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d"),
      grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "#fff");
    grad.addColorStop(0.38, "#ffffffaa");
    grad.addColorStop(1, "#ffffff00");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }
  const soft = glowTexture();
  function mist(parent, x, y, z, w, h, color, opacity) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: soft,
        color,
        opacity,
        transparent: true,
        depthWrite: false,
      }),
    );
    s.position.set(x, y, z);
    s.scale.set(w, h, 1);
    parent.add(s);
    return s;
  }
  for (let i = 0; i < 78; i++) {
    const a = i * 2.4,
      r = 6 + (i % 17);
    mist(
      scene,
      Math.cos(a) * r,
      -4 - (i % 5),
      Math.sin(a) * r,
      9 + (i % 8),
      4 + (i % 4),
      0xffffff,
      0.44,
    );
  }
  const core = new T.Mesh(
    new T.IcosahedronGeometry(0.47, 3),
    new T.MeshBasicMaterial({ color: 0xffe476 }),
  );
  core.position.set(0.66, 1.33, 0.5);
  scene.add(core);
  const halo = mist(core, 0, 0, 0, 3.8, 3.8, 0xffb120, 0.92);
  halo.material.blending = T.AdditiveBlending;
  const lamp = new T.PointLight(0xffbc36, 1.65, 4);
  core.add(lamp);
  const orbit = new T.Mesh(
    new T.TorusGeometry(0.72, 0.023, 6, 64),
    new T.MeshBasicMaterial({ color: 0xfff4a8 }),
  );
  orbit.rotation.x = 1.24;
  core.add(orbit);
  const ring = new T.Group();
  scene.add(ring);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -0.23;
  for (const [w, o] of [
    [0.035, 0.13],
    [0.012, 0.45],
    [0.003, 1],
  ]) {
    ring.add(
      new T.Mesh(
        new T.RingGeometry(1 - w, 1 + w, 180),
        new T.MeshBasicMaterial({
          color: o === 1 ? 0xfff6b6 : 0xffbd30,
          transparent: true,
          opacity: o,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      ),
    );
  }
  const islands = places.map(([kind, level, deg, name, desc], i) => {
    const angle = (deg * Math.PI) / 180,
      r = level ? reach(level) - 0.29 : 0,
      size = i ? 1.12 + (i % 3) * 0.13 : 2.2;
    const group = new T.Group();
    group.position.set(Math.sin(angle) * r, 0, Math.cos(angle) * r);
    scene.add(group);
    const body = new T.Mesh(
      miniature(kind, i + 42),
      new T.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 1,
      }),
    );
    body.scale.setScalar(size);
    group.add(body);
    const shade = new T.Mesh(
      body.geometry,
      new T.MeshBasicMaterial({
        color: 0x7388a8,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );
    shade.scale.copy(body.scale);
    group.add(shade);
    const clouds = [-1, 0, 1].map((j) =>
      mist(group, j * 0.95, 0.18 + j * 0.28, 0.2, 4.7, 3, 0xe3efff, 0.7),
    );
    const pin = document.createElement("button");
    pin.className = "pin";
    pin.innerHTML = "<span><i>✦</i></span>";
    $(".markers").append(pin);
    const entry = { level, name, desc, group, body, shade, clouds, pin, r };
    pin.onclick = () => choose(entry);
    return entry;
  });
  // A plank bridge connects the home island to the first workshop.
  const bridge = new T.Group();
  scene.add(bridge);
  bridge.rotation.y = (133 * Math.PI) / 180;
  const plank = new T.BoxGeometry(0.61, 0.07, 0.17),
    wood = new T.MeshLambertMaterial({ color: 0xc78145 });
  for (let i = 0; i < 8; i++) {
    const m = new T.Mesh(plank, wood);
    m.position.set(
      0,
      0.01 - 0.13 * Math.sin((i * Math.PI) / 7),
      2.17 + i * 0.19,
    );
    bridge.add(m);
  }
  let level = 6,
    radius = reach(level),
    selected = null,
    flight = null,
    frame,
    width,
    height,
    fit;
  function move(target, distance, reset = false) {
    const dir = reset
      ? vec(0, 0.76, 0.65)
      : camera.position.clone().sub(controls.target).normalize();
    flight = {
      target: target.clone(),
      eye: target
        .clone()
        .addScaledVector(
          dir,
          T.MathUtils.clamp(
            distance,
            controls.minDistance,
            controls.maxDistance,
          ),
        ),
    };
  }
  function resize() {
    width = root.clientWidth;
    height = root.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    const fraction = Math.min(0.38, $(".dock").offsetHeight / height);
    camera.setViewOffset(
      width,
      height,
      0,
      height * (fraction * 0.4 - 0.035),
      width,
      height,
    );
    camera.updateProjectionMatrix();
    fit = 1 / Math.min(camera.aspect * 0.35, 0.245);
    controls.maxDistance = fit * 23;
  }
  function overview() {
    move(vec(0, 0, 0), fit * (reach(level) + 2), true);
  }
  function choose(item) {
    selected = item;
    move(
      item.group.position,
      item.level > level ? fit * 5 : fit * (item.level ? 2.05 : 3.05),
    );
    refresh();
  }
  function refresh() {
    const count = islands.filter((x) => x.level > 0 && x.level <= level).length;
    $("#rank").textContent = "Уровень " + level;
    $("#num").textContent = level + " / 20";
    $("input").value = level;
    const locked = selected && selected.level > level;
    const upcoming = islands.find((x) => x.level > level);
    const title = selected
      ? locked
        ? "Остров в тумане"
        : selected.name
      : "Открыто островов · " + count + " из " + (islands.length - 1);
    const hint = selected
      ? locked
        ? "Свет Ядра достигнет острова на уровне " + selected.level + "."
        : selected.desc
      : "Веди пальцем, чтобы повернуть и наклонить карту. Своди пальцы для обзора.";
    $(".info").innerHTML =
      "<small>АРХИПЕЛАГ　/　ДЕМО</small><h2>" +
      title +
      "</h2><p>" +
      hint +
      "</p>";
    if (selected) {
      const close = document.createElement("button");
      close.className = "dismiss";
      close.textContent = "×";
      close.setAttribute("aria-label", "Закрыть");
      close.onclick = reset;
      $(".info").append(close);
    }
    $(".next").textContent = locked
      ? "Рассеять туман · уровень " + selected.level
      : selected
        ? "К обзору островов"
        : upcoming
          ? "Расширить свет · уровень " + upcoming.level
          : "Начать заново";
    for (const item of islands) {
      const hidden = item.level > level;
      item.pin.className =
        "pin" + (hidden ? " lock" : "") + (selected === item ? " chosen" : "");
      item.pin.setAttribute(
        "aria-label",
        hidden ? "Остров на уровне " + item.level : item.name,
      );
    }
    resize();
  }
  function reset() {
    selected = null;
    refresh();
    overview();
  }
  function change(n) {
    level = n;
    refresh();
    if (!selected && controls.getDistance() < fit * (reach(level) + 1))
      move(vec(0, 0, 0), fit * (reach(level) + 2));
  }
  $("input").oninput = (e) => change(+e.target.value);
  $(".next").onclick = () => {
    if (selected && selected.level > level) {
      change(selected.level);
      choose(selected);
    } else if (selected) reset();
    else if (level === 20) {
      change(1);
      overview();
    } else change(islands.find((x) => x.level > level)?.level ?? 1);
  };
  $("[data-home]").onclick = () => choose(islands[0]);
  $("[data-reset]").onclick = reset;
  for (const [selector, mult] of [
    ["[data-in]", 0.75],
    ["[data-out]", 1.33],
  ])
    $(selector).onclick = () =>
      move(controls.target, controls.getDistance() * mult);
  controls.addEventListener("start", () => {
    flight = null;
  });
  const ray = new T.Raycaster();
  let down = null;
  canvas.onpointerdown = (e) => {
    down = e.isPrimary ? [e.clientX, e.clientY] : null;
  };
  canvas.onpointerup = (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)
      return;
    down = null;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / width) * 2 - 1,
        1 - ((e.clientY - rect.top) / height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(
      islands.map((x) => x.body),
      false,
    )[0];
    if (hit) choose(islands.find((x) => x.body === hit.object));
    else if (selected) reset();
  };
  refresh();
  camera.position.set(0, 0.76, 0.65).multiplyScalar(fit * (radius + 2));
  const watch = new ResizeObserver(() => {
    resize();
    if (!selected) overview();
  });
  watch.observe(root);
  let last = 0;
  function animate(time) {
    frame = requestAnimationFrame(animate);
    if (time - last < 30) return;
    const dt = Math.min(0.1, (time - last) / 1000);
    last = time;
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 5);
    if (flight) {
      controls.target.lerp(flight.target, ease);
      camera.position.lerp(flight.eye, ease);
      if (camera.position.distanceTo(flight.eye) < 0.01) flight = null;
    }
    controls.update();
    camera.updateMatrixWorld();
    radius += (reach(level) - radius) * ease;
    ring.scale.setScalar(radius);
    const t = reduced ? 0 : time / 1000;
    core.position.y = 1.33 + 0.085 * Math.sin(t * 2);
    orbit.rotation.y = t * 0.66;
    bridge.visible = radius >= islands[1].r;
    const reserved = [];
    for (const item of islands) {
      const { group, body, shade, pin, clouds, r } = item;
      const reveal = T.MathUtils.smoothstep(radius - r, -0.32, 0.24);
      body.visible = reveal > 0.5;
      shade.visible = !body.visible;
      clouds.forEach((s) => {
        s.visible = reveal < 1;
        s.material.opacity = 0.72 * (1 - reveal);
      });
      const anchor = group.position.clone();
      anchor.y = 1.95;
      anchor.project(camera);
      const x = ((anchor.x + 1) * width) / 2,
        y = ((1 - anchor.y) * height) / 2 - (item.level <= level ? 14 : 0);
      const hide =
        !item.level ||
        (selected === item && item.level <= level) ||
        anchor.z > 1 ||
        anchor.z < -1 ||
        x < 12 ||
        x > width - 12 ||
        y < 55 ||
        y > height - 36 ||
        reserved.some((p) => Math.hypot(p.x - x, p.y - y) < 40);
      pin.style.display = hide ? "none" : "grid";
      if (!hide) {
        reserved.push({ x, y });
        pin.style.transform =
          "translate3d(" +
          Math.round(x - 21) +
          "px," +
          Math.round(y - 21) +
          "px,0)";
      }
    }
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(animate);
  return () => {
    cancelAnimationFrame(frame);
    watch.disconnect();
    controls.dispose();
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    soft.dispose();
    renderer.dispose();
    root.replaceChildren();
  };
}
