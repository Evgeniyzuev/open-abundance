import { skyLight } from "../../lib/world/skyLight";
import { disposeScene } from "../../lib/world/resources";
import { resolutionGovernor, startWorldLoop, worldQuality } from "../../lib/world/runtime";
import { personalMap } from "./personal";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { miniature } from "./land";

import { dusk } from "./dusk";
import { daylightFor, trailHour } from "../../lib/trailDaylight";
import {
  districts,
  settlement,
  growthFactor,
  stages,
  stageAt,
} from "./settlement";
import { MAX_LEVEL, sea, slots, HOME_SIZE, band, worldRadius } from "./sea";
import { wildlife } from "./wildlife";
import { boat } from "./boat";
import { setLang, t } from "./lang.js";

const themeList = () => [
  [
    "home",
    t("Дом", "Home"),
    t("Собирай грибы и цветы касанием. Загляни в сундук или погладь монстрика.", "Tap mushrooms and flowers to collect them. Look into the chest or pet the little monster."),
  ],
  [
    "studio",
    t("Продать первую чашку", "Sell your first cup"),
    t("Сними чашку у окна и выбери кадр для объявления.", "Take a photo of a cup by the window and pick a shot for the listing."),
  ],
  [
    "garden",
    t("Вырастить сад", "Grow a garden"),
    t("Выбери одно растение для солнечного подоконника.", "Pick one plant for a sunny windowsill."),
  ],
  ["forest", t("Ночь у костра", "A night by the campfire"), t("Пригласи друзей в поход на выходные.", "Invite friends on a weekend hike.")],
  ["beach", t("Отдых у океана", "A holiday by the ocean"), t("Найди две даты для поездки и сравни цены.", "Find two dates for the trip and compare prices.")],
  ["japan", t("Увидеть сакуру", "See the cherry blossoms"), t("Выбери город и узнай сроки цветения.", "Pick a city and find out when they bloom.")],
  ["harbor", t("Выйти под парусом", "Go sailing"), t("Найди вводное занятие в яхт-клубе.", "Find an intro lesson at a sailing club.")],
  ["hills", t("Покорить вершину", "Climb a peak"), t("Наметь первый пеший маршрут.", "Plan your first hiking route.")],
  ["stars", t("Увидеть Сатурн", "See Saturn"), t("Проверь расписание местной обсерватории.", "Check the schedule of a local observatory.")],
  ["cafe", t("Открыть кофейню", "Open a coffee shop"), t("Посчитай себестоимость одной чашки.", "Work out what one cup costs to make.")],
  ["forest", t("Жить среди сосен", "Live among the pines"), t("Подбери три места для своего дома.", "Pick three places for your home.")],
  ["lake", t("Собрать близких", "Bring your loved ones together"), t("Определи дату общего ужина.", "Set a date for a family dinner.")],
  ["beach", t("Научиться плавать", "Learn to swim"), t("Узнай, где проходят занятия для начинающих.", "Find out where beginner lessons are held.")],
  ["hills", t("Встретить рассвет в горах", "Watch a sunrise in the mountains"), t("Выбери смотровую площадку.", "Pick a viewpoint.")],
  ["beach", t("Путешествие вдоль берега", "A trip along the coast"), t("Отметь три остановки на карте.", "Mark three stops on the map.")],
  ["stars", t("Снять Млечный Путь", "Photograph the Milky Way"), t("Найди место без городской засветки.", "Find a place away from city lights.")],
];
function buildPlaces(max) {
  const themes = themeList();
  return [
    themes[0],
    ...Array.from(
      {
        length: Array.from({ length: max + 1 }, (_, n) => slots(n)).reduce(
          (a, b) => a + b,
          0,
        ),
      },
      (_, i) =>
        themes[1 + ((i * 7 + Math.floor(i / 6) * 2) % (themes.length - 1))],
    ),
  ];
}
const vec = (...a) => new T.Vector3(...a);
/** @param {HTMLElement} root @param {number} [initialLevel] @param {(() => void) | null} [onExit] @param {{points: import("../../lib/islandPoints").IslandPoint[],locale?:string,open:(point:import("../../lib/islandPoints").IslandPoint)=>void} | null} [profile] */
export function mountIslands(
  root,
  initialLevel = 1,
  onExit = null,
  profile = null,
) {
  setLang(profile?.locale ?? "ru");
  const max = profile
    ? Math.max(MAX_LEVEL, initialLevel, ...profile.points.map((p) => p.level))
    : MAX_LEVEL;
  const places = buildPlaces(max);
  const exit = onExit
    ? `<button class="glass" data-exit aria-label="${t("Вернуться на Путь", "Back to Path")}">‹ ${t("Путь", "Path")}</button>`
    : `<b class="glass">${t("Острова", "Islands")}</b>`;
  const { tier, pixelRatio, reduced } = worldQuality();
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: tier !== "low", alpha: true });
  } catch {
    root.innerHTML = `<header>${exit}</header><section class="dock glass">${t("Для карты нужен WebGL 2. Открой страницу в Safari или Chrome с аппаратным ускорением.", "The map needs WebGL 2. Open the page in Safari or Chrome with hardware acceleration.")}</section>`;
    if (onExit) root.querySelector("[data-exit]").onclick = onExit;
    return;
  }
  root.innerHTML = `<div class="markers"></div>
 <header>${exit}<button class="glass" data-night aria-label="${t("Ночной режим", "Night mode")}" aria-pressed="false">☾</button><button class="glass" data-home aria-label="${t("Вернуться к Ядру", "Back to the Core")}"><span class="sun"></span><span id="rank"></span></button></header>
 <aside><button class="glass" data-reset aria-label="${t("Центрировать камеру и вернуть панели", "Center the camera and bring back the panels")}" title="${t("Центрировать камеру и вернуть панели", "Center the camera and bring back the panels")}">⛶</button><div class="zoom glass"><button aria-label="${t("Приблизить", "Zoom in")}" data-in>+</button><button aria-label="${t("Отдалить", "Zoom out")}" data-out>−</button></div></aside>
 <section class="dock glass"><div class="info" aria-live="polite"></div><div class="range"><b>${t("Уровень", "Level")}</b><input type="range" min="1" max="${MAX_LEVEL}" value="1" aria-label="${t("Демонстрационный уровень Ядра", "Demo Core level")}"><b id="num"></b></div><div class="event"></div><button class="next"></button></section>`;
  const $ = (s) => root.querySelector(s),
    canvas = renderer.domElement;
  if (onExit) $("[data-exit]").onclick = onExit;
  root.prepend(canvas);
  renderer.setPixelRatio(Math.min(pixelRatio, 1.8));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 0.1, 180);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.enablePan = false;
  controls.minPolarAngle = 0.1;
  controls.maxPolarAngle = 1.38;
  controls.minDistance = 4.5;
  const sky = skyLight(scene, "sea");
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
  const ocean = sea(scene),
    life = wildlife(scene, tier === "low", reduced);
  const ship = boat(scene, soft, reduced);
  const shore = new T.PlaneGeometry(2, 2);
  const shapes = new Map();
  const waterfall = new T.BoxGeometry(1, 1, 1);
  const stream = new T.MeshBasicMaterial({ color: 0x68e4ff });
  const foam = new T.MeshBasicMaterial({ color: 0xe7fbff });
  const pool = new T.SphereGeometry(1, 10, 6);
  const darkness = { value: 0 };
  const boundary = { value: 0 };
  const homeY = 0.46;
  const core = new T.Mesh(
    new T.IcosahedronGeometry(0.47, 3),
    new T.MeshBasicMaterial({ color: 0xffe476 }),
  );
  core.position.set(0, 1.33, 0);
  scene.add(core);
  const halo = mist(core, 0, 0, 0, 2.65, 2.65, 0xffae24, 0.67);
  halo.material.blending = T.AdditiveBlending;
  const lamp = new T.PointLight(0xffbc36, 0.86, 3.5);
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
  ring.position.y = 0.01;
  for (const [w, o] of [
    [0.035, 0.18],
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
  const coordinates = [{ level: 0, slot: 0 }];
  for (let level = 3; level <= max; level++)
    for (let slot = 0; slot < slots(level); slot++)
      coordinates.push({ level, slot });
  const islands = places.map(([kind, name, desc], i) => {
    const { level, slot } = coordinates[i];
    const {
      angle,
      r,
      size,
      sx = 1,
      sz = 1,
    } = i ? band(level, slot) : { angle: 0, r: 0, size: HOME_SIZE };
    const high = kind === "stars" || kind === "japan";
    const elevation = i
      ? size * (high ? 0.72 : kind === "beach" ? 0.115 : 0.255)
      : homeY;
    const group = new T.Group();
    group.position.set(Math.sin(angle) * r, elevation, Math.cos(angle) * r);
    scene.add(group);
    const surf = new T.Mesh(shore, ocean.coast);
    surf.rotation.x = -Math.PI / 2;
    surf.scale.setScalar(size * 1.41);
    surf.position.y = -elevation + size * 0.005;
    group.add(surf);
    const falls = new T.Group();
    if (high || kind === "home") {
      const h = elevation / size;
      falls.scale.setScalar(size);
      group.add(falls);
      for (let j = 0; j < 5; j++) {
        const flow = new T.Mesh(waterfall, j % 3 ? stream : foam);
        flow.position.set(0.32 + j * 0.041, -h / 2, 1.04 - j * 0.017);
        flow.scale.set(0.045, h + 0.045, 0.106);
        falls.add(flow);
      }
      for (let j = 0; j < 12; j++) {
        const drop = new T.Mesh(pool, foam);
        drop.scale.setScalar(0.025 + 0.019 * (j % 3));
        drop.position.set(
          0.32 + (j % 5) * 0.045,
          -h * 0.5,
          1.08 - (j % 5) * 0.017,
        );
        falls.add(drop);
      }
    }
    if (!shapes.has(kind))
      shapes.set(kind, {
        near: miniature(kind, i + 42),
        far: miniature(kind, i + 42, true),
      });
    const shape = shapes.get(kind);
    const body = new T.Mesh(
      shape.near,
      new T.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 1,
      }),
    );
    if (!i) {
      body.material.onBeforeCompile = (shader) => {
        shader.uniforms.reach = boundary;
        shader.uniforms.darkness = darkness;
        shader.vertexShader =
          "varying vec2 ground;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nground=(modelMatrix*vec4(position,1.)).xz;",
          );
        shader.fragmentShader =
          "uniform float darkness,reach; varying vec2 ground;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `float d=length(ground);
        float mist=smoothstep(reach-.18,reach+.85,d);
        outgoingLight=mix(outgoingLight,vec3(.11,.18,.31)+outgoingLight*.12,mist);
        outgoingLight+=(1.-darkness)*vec3(.95,.48,.06)*(1.-smoothstep(.025,.105,abs(d-reach)));
        #include <opaque_fragment>`,
          );
      };
    }
    body.scale.setScalar(size);
    group.add(body);
    const shade = new T.Mesh(
      shape.far,
      new T.MeshBasicMaterial({
        color: 0x42618a,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      }),
    );
    shade.scale.copy(body.scale);
    group.add(shade);
    const clouds = [-1, 0, 1].map((j) =>
      mist(
        group,
        j * size * 0.63,
        size * (0.18 + j * 0.24),
        size * 0.25,
        size * 3.35,
        size * 2.35,
        0xe3efff,
        0.7,
      ),
    );
    const pin = document.createElement("button");
    pin.className = "pin";
    pin.innerHTML = "<span><i>✦</i></span>";
    if (!profile) $(".markers").append(pin);
    const snow = kind === "stars",
      coast = kind === "beach" || kind === "harbor";
    const species = snow ? 2 : coast ? 1 : 0;
    group.scale.set(sx, 1, sz);
    const entry = {
      slot,
      species,
      reward:
        kind === "japan"
          ? 3
          : kind === "cafe" || kind === "studio"
            ? 2
            : coast || snow
              ? 1
              : 0,
      friend: [t("Листик", "Leafy"), t("Капля", "Droplet"), t("Снежок", "Snowball")][species],
      biome: snow
        ? t("Высокогорье", "Highlands")
        : kind === "harbor"
          ? t("Гавань", "Harbor")
          : coast
            ? t("Тропики", "Tropics")
            : kind === "japan"
              ? t("Сакура", "Sakura")
              : kind === "hills"
                ? t("Холмы", "Hills")
                : kind === "lake"
                  ? t("Озеро", "Lake")
                  : t("Лес", "Forest"),

      level,
      name,
      desc,
      group,
      body,
      shape,
      shade,
      clouds,
      pin,
      r,
      size,
      surf,
      falls,
      elevation,
    };
    pin.onclick = () => choose(entry);
    return entry;
  });
  const develop = settlement(scene, islands);
  const shutters = dusk(scene, core, orbit, halo, lamp, ring);
  let night = false;
  // The look follows the clock of the phone (`?time=HH` to look at another hour); the moon button flips day and night by hand.
  let tone = daylightFor(
    trailHour(
      new Date(),
      (() => {
        try {
          return new URLSearchParams(window.location.search).get("time") ?? window.localStorage.getItem("oa.trail.time");
        } catch {
          return null;
        }
      })(),
    ),
  );
  let fogColor = 0xcce7ff;
  function applyLook(next, announce) {
    night = next;
    root.classList.toggle("dark", night);
    $("[data-night]").setAttribute("aria-pressed", String(night));
    $("[data-night]").textContent = night ? "☀" : "☾";
    sky.setNight(night);
    if (!night) sky.setTone(tone);
    // The CSS sky behind the sea takes the colours of the hour.
    root.style.background = night
      ? ""
      : `radial-gradient(ellipse at 75% 23%, ${tone.sunColor}, transparent 37%), linear-gradient(${tone.top}, ${tone.mid} 44%, ${tone.horizon} 76%, ${tone.below})`;
    fogColor = night ? 0x263957 : parseInt(tone.fog.slice(1), 16);
    if (announce) refresh();
  }
  $("[data-night]").onclick = () => {
    // By hand: a plain day, or the night.
    tone = daylightFor(night ? 12 : 23);
    applyLook(!night, true);
  };
  const finds = new Set();
  let level = profile
      ? initialLevel
      : T.MathUtils.clamp(Math.floor(initialLevel) || 1, 1, MAX_LEVEL),
    radius = worldRadius(Math.max(0.55, level)),
    selected = null,
    flight = null,
    width,
    height,
    dockTop,
    fit;
  const allRadius = Math.max(
    1,
    level,
    ...(profile?.points.map((p) => p.level) ?? []),
  );
  const personal = profile
    ? personalMap(
        root,
        profile,
        islands,
        level,
        (island, position) => {
          if (!island) {
            controls.minDistance = 4.5;
            move(vec(0, 0, 0), fit * worldRadius(allRadius) * 1.14, true);
          } else if (!island.level && position) {
            selected = island;
            controls.minDistance = 4.5;
            move(position, fit * 3);
            refresh();
          } else choose(island);
        },
        reset,
      )
    : null;
  function move(target, distance, reset = false) {
    const dir = reset
      ? vec(0, 0.7, 0.714)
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
  function fitViewport() {
    const view = window.visualViewport;
    if (!view) return;
    root.style.width = view.width + "px";
    root.style.height = view.height + "px";
    root.style.top = view.offsetTop + "px";
    root.style.left = view.offsetLeft + "px";
  }
  fitViewport();
  window.visualViewport?.addEventListener("resize", fitViewport);
  window.visualViewport?.addEventListener("scroll", fitViewport);
  function resize() {
    width = root.clientWidth;
    dockTop = $(".dock").offsetTop;
    height = root.clientHeight;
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
    controls.maxDistance = fit * worldRadius(max) * 1.6;
  }
  function overview() {
    controls.minDistance = 4.5;
    move(vec(0, 0, 0), fit * worldRadius(Math.max(1, level)) * 1.14, true);
  }
  function choose(item) {
    selected = item;
    // The boat sails to a reachable island and waits at its shore; to home or a foggy island it does not go.
    if (item.level > 0 && item.level <= level) ship.sail(item.group.position, item.size);
    else ship.sail(null);
    if (!item.level) {
      controls.minDistance = 4.5;
      move(
        vec(0, 1 + level * 0.17, 0),
        fit * (2.8 + level * 0.29 + Math.max(0, level - 20) * 0.17),
      );
      refresh();
      return;
    }
    controls.minDistance = item.size * 2.12;
    move(
      item.group.position,
      fit *
        item.size *
        Math.max(item.group.scale.x, item.group.scale.z) *
        (item.level > level ? 2.45 : 1.45),
    );
    refresh();
  }
  function refresh() {
    if (personal) {
      $("#rank").textContent = "Core " + level;
      personal.render(selected);
      resize();
      return;
    }
    const count = islands.filter((x) => x.level > 0 && x.level <= level).length;
    $("#rank").textContent = t("Радиус ", "Radius ") + level;

    $("#num").textContent = level + " / " + MAX_LEVEL;
    $("input").value = level;
    const locked = selected && selected.level > level;
    const upcoming = level < MAX_LEVEL ? level + 1 : null;
    const title = selected
      ? locked
        ? t("Остров в тумане", "Island in the fog")
        : selected.name
      : level < 3
        ? t("Домашний остров · ", "Home island · ") + level + t(" из 3", " of 3")
        : t("Открыто · ", "Open · ") + count + t(" из ", " of ") + (islands.length - 1);
    const district = districts[level - 21];
    const stage = stages[stageAt(level)];
    const progress = district ? t(...district) : t(stage[1], stage[2]);
    const event = $(".event");
    event.hidden = !!locked;
    const place = selected ?? islands[0];
    const gift = [t("Сад", "Garden"), t("Скамейка с фонарём", "Bench with a lantern"), t("Лавка", "Shop"), t("Пагода", "Pagoda")][place.reward];
    event.textContent = selected
      ? [
          place.biome,
          place.friend + (place.met ? " ✓" : ""),
          finds.has(place) ? gift + " ✓" : t("Найди сундук", "Find the chest"),
        ].join(" · ")
      : t("Нажми «Радиус», чтобы рассмотреть дом", "Tap «Radius» to look at your home");
    const hint =
      night && (!selected || !selected.level)
        ? t("Лепестки закрыты. Ядро продолжает работать, пока город отдыхает.", "The petals are closed. The Core keeps working while the town rests.")
        : selected
          ? locked
            ? t("Свет Ядра достигнет острова на уровне ", "The Core's light reaches this island at level ") + selected.level + "."
            : selected.desc
          : level < 3
            ? t("Расширяй свет, чтобы открыть берег и увидеть соседние острова.", "Spread the light to open the shore and see the neighbouring islands.")
            : t("Выбери остров, открой сундук и коснись местного жителя.", "Pick an island, open the chest and tap a local.");
    $(".info").scrollTop = 0;
    $(".info").innerHTML =
      `<small>${t("Демо", "Demo")} · ${progress}</small><h2>` +
      title +
      "</h2><p>" +
      hint +
      "</p>";
    if (selected) {
      const close = document.createElement("button");
      close.className = "dismiss";
      close.textContent = "×";
      close.setAttribute("aria-label", t("Закрыть", "Close"));
      close.onclick = reset;
      $(".info").append(close);
    }
    $(".next").textContent = locked
      ? t("Рассеять туман · уровень ", "Clear the fog · level ") + selected.level
      : selected
        ? t("К обзору островов", "Back to all islands")
        : upcoming
          ? t("Расширить свет · уровень ", "Spread the light · level ") + upcoming
          : t("Начать заново", "Start over");
    for (const item of islands) {
      const hidden = item.level > level;
      item.pin.className =
        "pin" + (hidden ? " lock" : "") + (selected === item ? " chosen" : "");
      item.pin.setAttribute(
        "aria-label",
        hidden ? t("Остров на уровне ", "Island at level ") + item.level : item.name,
      );
    }
    resize();
  }
  function reset() {
    personal?.clear();
    selected = null;
    ship.sail(null);
    down = null;
    fitViewport();
    for (const panel of root.querySelectorAll(
      "header,aside,.dock,.info,.range,.next,.zoom",
    )) {
      panel.hidden = false;
      panel.scrollTop = 0;
      panel.style.removeProperty("display");
      panel.style.removeProperty("visibility");
    }
    root.scrollTop = root.scrollLeft = 0;
    refresh();
    overview();
  }
  function change(n) {
    level = n;
    refresh();
    if (selected === islands[0]) choose(selected);
    else if (!selected) move(vec(0, 0, 0), fit * worldRadius(level) * 1.14);
  }
  if (!personal) $("input").oninput = (e) => change(+e.target.value);
  if (!personal)
    $(".next").onclick = () => {
      if (selected && selected.level > level) {
        change(selected.level);
        choose(selected);
      } else if (selected) reset();
      else if (level === MAX_LEVEL) {
        change(1);
        overview();
      } else change(level + 1);
    };
  $("[data-home]").onclick = () => {
    personal?.clear();
    choose(islands[0]);
  };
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
  canvas.onpointercancel = () => {
    down = null;
  };
  canvas.onpointermove = (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)
      down = null;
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
    const focus = selected ?? islands[0];
    const interaction =
      focus.level <= level && life.interact(ray, focus, height);
    if (interaction) {
      const island = focus;
      if (interaction === "mushroom" || interaction === "flower") {
        if (!reduced) {
          const sparkle = document.createElement("span");
          sparkle.className = "pickup";
          sparkle.textContent = "✦";
          sparkle.style.left = e.clientX - rect.left + "px";
          sparkle.style.top = e.clientY - rect.top + "px";
          sparkle.onanimationend = () => sparkle.remove();
          root.append(sparkle);
        }
        return;
      }
      if (interaction === "friend") {
        island.met = true;
        refresh();
        $(".info p").textContent =
          island.friend +
          t(" теперь твой друг! ", " is your friend now! ") +
          (island.level === 3
            ? finds.has(island)
              ? t("Берег соединился с домом.", "The shore is now linked to your home.")
              : t("Открой сундук, чтобы соединить берега.", "Open the chest to link the shores.")
            : "");
      }
      if (interaction === "chest") {
        if (!finds.has(island)) {
          finds.add(island);
          island.pin.querySelector("i").textContent = "✓";
          refresh();
          $(".info p").textContent =
            t("Найден кристалл! ", "Crystal found! ") +
            [
              t("Здесь вырос сад.", "A garden grew here."),
              t("У берега появилась скамейка с фонарём.", "A bench with a lantern appeared by the shore."),
              t("Здесь открылась лавка.", "A shop opened here."),
              t("Среди сакур появилась пагода.", "A pagoda appeared among the cherry trees."),
            ][island.reward] +
            (island.level === 3 && !island.met
              ? t(" Коснись жителя, чтобы соединить берега.", " Tap the local to link the shores.")
              : "");
        }
      }
      return;
    }
    const hit = ray.intersectObjects(
      islands.filter((x) => x.group.visible).map((x) => x.body),
      false,
    )[0];
    if (hit) {
      personal?.clear();
      choose(islands.find((x) => x.body === hit.object));
    } else if (selected) reset();
  };
  refresh();
  camera.position.set(0, 0.7, 0.714).multiplyScalar(fit * radius * 1.14);
  const watch = new ResizeObserver(() => {
    loop.sync();
    if (!root.clientWidth || !root.clientHeight) return;
    resize();
    if (!selected) overview();
  });
  watch.observe(root);
  function animate(dt, elapsed) {
    const ease = reduced
      ? 1
      : 1 -
        Math.exp(
          -dt *
            (flight &&
            flight.eye.distanceTo(camera.position) >
              controls.getDistance() * 0.7
              ? 8
              : 4),
        );
    if (flight) {
      controls.target.lerp(flight.target, ease);
      camera.position.lerp(flight.eye, ease);
      if (camera.position.distanceTo(flight.eye) < 0.01) flight = null;
    }
    controls.update();
    const dist = controls.getDistance();
    camera.near = dist * 0.025;
    camera.far = dist * 16;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    scene.fog ||= new T.Fog(0xcce7ff, 1, 10);
    scene.fog.color.set(fogColor);
    scene.fog.near = dist * 1.16;
    scene.fog.far = dist * 2.25;
    // Let the wave spread before the camera has finished backing away.
    radius +=
      (worldRadius(Math.max(0.55, level)) - radius) *
      (reduced ? 1 : 1 - Math.exp(-dt * 8));
    boundary.value = radius;
    darkness.value = night ? 1 : 0;
    ring.scale.setScalar(radius);
    ring.position.y = radius * 0.002;
    const t = reduced ? 0 : elapsed;
    const focus = selected ?? islands[0];
    const extent = Math.max(dist * 6, controls.target.length() + dist * 3);
    ocean.update(t, radius, extent, night ? 1 : 0);
    ship.update(dt, t, radius, night ? 1 : 0, dist);
    life.update(
      focus,
      t,
      focus.r <= radius && dist < focus.size * 14,
      finds.has(focus),
      level,
    );
    const twilight = shutters(night, dt, t, reduced, dist);
    const visualLevel = T.MathUtils.clamp(level, 1, MAX_LEVEL);
    const top = develop(visualLevel, finds, twilight, dist, t);
    const orb = 0.72 * growthFactor(visualLevel);
    core.scale.setScalar(orb);
    core.position.y = top + 0.28 + 0.54 * orb + 0.065 * Math.sin(t * 2);

    halo.scale.setScalar(Math.max(2.65, (dist * 0.032) / orb));
    const reserved = [];
    for (const item of islands) {
      const { group, body, shade, pin, clouds, r } = item;
      const relative = group.position.distanceTo(controls.target) / dist;
      group.visible =
        relative < 1.6 &&
        r <
          Math.max(radius, controls.target.length()) +
            worldRadius(2) +
            item.size &&
        item.size / dist > 0.003 &&
        (r === 0 || item.size < dist * 0.53);
      if (!group.visible) {
        pin.style.display = "none";
        continue;
      }
      const reveal = T.MathUtils.smoothstep(
        (radius - r) / item.size,
        -0.45,
        0.45,
      );
      item.surf.visible = reveal > 0.5;
      item.falls.visible = reveal > 0.5 && item.size / dist > 0.026;
      if (item.falls.visible)
        item.falls.children.slice(5).forEach((drop, j) => {
          const h = item.elevation / item.size;
          drop.position.y = -h * ((t * 1.55 + j * 0.37) % 1) ** 2;
        });
      body.geometry =
        item.size / dist < 0.025 ? item.shape.far : item.shape.near;
      body.visible = reveal > 0.5;
      shade.visible = !body.visible;
      clouds.forEach((s) => {
        s.visible = reveal < 1;
        s.material.opacity = 0.72 * (1 - reveal);
      });
      if (personal) continue;
      const anchor = group.position.clone();
      anchor.y += item.size * 1.14;
      anchor.project(camera);
      const x = ((anchor.x + 1) * width) / 2,
        y = ((1 - anchor.y) * height) / 2 - (item.level <= level ? 14 : 0);
      const hide =
        !item.level ||
        (item.level <= level &&
          level > 5 &&
          item.level < level - 2 &&
          dist > worldRadius(level) * 3) ||
        item.size / dist < 0.006 ||
        (item.level <= level && selected !== null) ||
        (item.level <= level && item.size / dist < 0.018) ||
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
    personal?.draw(camera, width, height, dockTop);
    renderer.render(scene, camera);
  }
  const sample = resolutionGovernor(renderer.getPixelRatio(), (ratio) => renderer.setPixelRatio(ratio));
  applyLook(tone.night > 0.5, false);
  const loop = startWorldLoop(root, animate, { minInterval: 30, maxDelta: 0.1, sample });
  return () => {
    loop.dispose();
    watch.disconnect();
    window.visualViewport?.removeEventListener("resize", fitViewport);
    window.visualViewport?.removeEventListener("scroll", fitViewport);
    controls.dispose();
    const spare = [life.texture, soft];
    for (const shape of shapes.values()) spare.push(shape.near, shape.far);
    disposeScene(scene, spare);
    renderer.dispose();
    root.replaceChildren();
  };
}
