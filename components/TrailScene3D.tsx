"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { coreSceneQuality } from "@/lib/coreScene";
import { trackProductEvent } from "@/lib/productAnalytics";
import {
  PEAK_Z,
  TRAIL_SEEN_KEY,
  trailColor,
  trailHeight,
  trailHeroIndex,
  trailHeroStart,
  trailHops,
  trailLayout,
  trailUi,
  type TrailStep
} from "@/lib/trailScene";

type Look = "man" | "woman" | "other";
type Selection = { kind: "stone"; index: number } | { kind: "gate" } | null;

function canvasTexture(size: number, draw: (context: CanvasRenderingContext2D) => void): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const glowTexture = () => canvasTexture(64, (context) => {
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.6)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
});

/** The four-point sparkle drawn on done stones. */
const starTexture = () => canvasTexture(64, (context) => {
  context.translate(32, 32);
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 30);
  glow.addColorStop(0, "rgba(255,255,255,0.9)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = glow;
  context.fillRect(-32, -32, 64, 64);
  context.fillStyle = "#ffffff";
  context.beginPath();
  for (let index = 0; index < 8; index += 1) {
    const radius = index % 2 === 0 ? 24 : 5;
    const angle = (index / 8) * Math.PI * 2 - Math.PI / 2;
    context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  context.closePath();
  context.fill();
});

const cloudTexture = () => canvasTexture(128, (context) => {
  for (let index = 0; index < 9; index += 1) {
    const x = 24 + Math.random() * 80;
    const y = 50 + Math.random() * 30;
    const radius = 18 + Math.random() * 22;
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
});

const raysTexture = () => canvasTexture(256, (context) => {
  context.translate(128, 128);
  for (let index = 0; index < 18; index += 1) {
    context.rotate((Math.PI * 2) / 18);
    const gradient = context.createLinearGradient(0, 0, 0, -128);
    gradient.addColorStop(0, "rgba(255,240,200,0.55)");
    gradient.addColorStop(1, "rgba(255,240,200,0)");
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(-4, 0);
    context.lineTo(4, 0);
    context.lineTo(index % 2 ? 10 : 16, -128);
    context.lineTo(index % 2 ? -10 : -16, -128);
    context.closePath();
    context.fill();
  }
});

/** The gate's door: white light fading up and to the sides. */
const doorTexture = () => canvasTexture(64, (context) => {
  const gradient = context.createLinearGradient(0, 64, 0, 0);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(1, "rgba(255,236,190,0.75)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
});

/** A small soft «tick» whose pitch rises with the step, made by Web Audio. */
function playHop(audio: { context: AudioContext | null }, step: number) {
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    audio.context ??= new Context();
    const context = audio.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 420 * Math.pow(2, Math.min(step, 14) / 12);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.4);
  } catch { /* no audio */ }
}

/** A simple friendly hero: body, head, hair and a backpack, turned to face the next stone. */
function buildHero(look: Look): THREE.Group {
  const hero = new THREE.Group();
  const shirt = look === "woman" ? "#b05cd6" : look === "other" ? "#22a99a" : "#3f6fd8";
  const lambert = (color: string) => new THREE.MeshLambertMaterial({ color });
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 4, 10), lambert("#2c3550"));
  legs.position.y = 0.24;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.24, 4, 12), lambert(shirt));
  body.position.y = 0.58;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), lambert("#f2c9a0"));
  head.position.y = 0.95;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert("#2b2633"));
  hair.position.y = 0.97;
  hair.rotation.x = -0.25;
  hero.add(legs, body, head, hair);
  if (look === "woman") {
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), lambert("#2b2633"));
    tail.position.set(0, 0.88, -0.17);
    tail.scale.set(1, 1.6, 1);
    hero.add(tail);
  }
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.13), lambert("#8a94a6"));
  pack.position.set(0, 0.6, -0.2);
  hero.add(pack);
  return hero;
}

/**
 * «Тропа роста»: the quest path as glowing stones up a floating hill to a gate (docs/IMMERSIVE_SCENES_PLAN.md).
 * Tap a passed or the current stone and the hero hops there; the current stone opens the task. The scene never pays:
 * stones light up only from real completed quests.
 */
export default function TrailScene3D({ steps, level, look, userId, locale, onOpenChallenge, onClose }: {
  steps: TrailStep[];
  level: number;
  look: Look;
  userId: string | null;
  locale: string;
  onOpenChallenge: (id: string) => void;
  onClose: () => void;
}) {
  const mount = useRef<HTMLDivElement | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const goRef = useRef<(index: number) => void>(() => undefined);
  const ui = (key: Parameters<typeof trailUi>[0], values?: Record<string, string | number>) => trailUi(key, locale, values);
  const count = steps.length;
  const heroIndex = trailHeroIndex(steps);
  const doneCount = steps.filter((step) => step.state === "done").length;
  const currentIndex = steps.findIndex((step) => step.state === "current");

  useEffect(() => {
    const host = mount.current;
    if (!host || !count) return;
    trackProductEvent("trail_scene_opened", { done: doneCount, total: count });
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const quality = coreSceneQuality({
      cores: navigator.hardwareConcurrency ?? 4,
      memory: (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4,
      saveData: Boolean((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData),
      reduced,
      width: window.innerWidth
    });
    const scale = quality.tier === "low" ? 0.5 : quality.tier === "mid" ? 0.75 : 1;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setNoGl(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(new THREE.Color("#dcd8ff"), 22, 60);
    const camera = new THREE.PerspectiveCamera(56, host.clientWidth / host.clientHeight, 0.1, 200);
    scene.add(new THREE.HemisphereLight(new THREE.Color("#d9e8ff"), new THREE.Color("#7a6a9a"), 1.1));
    const sun = new THREE.DirectionalLight(new THREE.Color("#fff1d6"), 2.6);
    sun.position.set(-6, 12, 4);
    scene.add(sun);

    const textures = { glow: glowTexture(), star: starTexture(), cloud: cloudTexture(), rays: raysTexture(), door: doorTexture() };

    // The hill: one terrain sheet whose height comes from the same function as the stones, coloured by height and slope.
    const terrain = new THREE.PlaneGeometry(64, 64, Math.round(110 * scale), Math.round(110 * scale));
    terrain.rotateX(-Math.PI / 2);
    terrain.translate(0, 0, PEAK_Z + 4);
    const position = terrain.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(position.count * 3);
    const grass = new THREE.Color("#7cbf63");
    const deep = new THREE.Color("#3e7f47");
    const rock = new THREE.Color("#a7a29a");
    const tint = new THREE.Color();
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const z = position.getZ(index);
      const y = trailHeight(x, z);
      position.setY(index, y);
      const slope = Math.min(1, Math.hypot(trailHeight(x + 0.3, z) - y, trailHeight(x, z + 0.3) - y) / 0.3 / 1.6);
      tint.copy(grass).lerp(deep, Math.min(1, Math.max(0, (y - 2) / 8)) * 0.6 + Math.sin(x * 2.1 + z * 1.7) * 0.15 + Math.sin(x * 0.9 - z * 0.4) * 0.12);
      tint.lerp(rock, Math.max(0, slope - 0.45) * 1.6);
      if (y < -1) tint.lerp(rock, 0.5);
      colors.set([tint.r, tint.g, tint.b], index * 3);
    }
    terrain.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    terrain.computeVertexNormals();
    scene.add(new THREE.Mesh(terrain, new THREE.MeshLambertMaterial({ vertexColors: true })));

    // Stones.
    const layout = trailLayout(count);
    const stoneMeshes: THREE.Mesh[] = [];
    const stoneHalos: THREE.Mesh[] = [];
    const sparkles: THREE.Sprite[] = [];
    const stoneGeometry = new THREE.CylinderGeometry(0.58, 0.64, 0.2, 40);
    const haloGeometry = new THREE.CircleGeometry(1.1, 40);
    layout.forEach((point, index) => {
      const step = steps[index];
      const color = new THREE.Color(trailColor(index, count));
      const ahead = step.state === "ahead";
      const material = new THREE.MeshLambertMaterial({
        color: ahead ? color.clone().lerp(new THREE.Color("#ffffff"), 0.5) : color,
        emissive: color,
        emissiveIntensity: ahead ? 0.18 : step.state === "current" ? 0.75 : 0.5,
        transparent: ahead,
        opacity: ahead ? 0.62 : 1
      });
      const stone = new THREE.Mesh(stoneGeometry, material);
      stone.position.set(point.x, point.y, point.z);
      stone.userData.index = index;
      scene.add(stone);
      stoneMeshes.push(stone);
      const halo = new THREE.Mesh(haloGeometry, new THREE.MeshBasicMaterial({ map: textures.glow, color, transparent: true, opacity: ahead ? 0.18 : 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(point.x, point.y - 0.08, point.z);
      scene.add(halo);
      stoneHalos.push(halo);
      if (!ahead) {
        const sparkle = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.star, color: new THREE.Color("#fffbe8"), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        sparkle.scale.setScalar(0.42);
        sparkle.position.set(point.x, point.y + 0.2, point.z);
        scene.add(sparkle);
        sparkles.push(sparkle);
      }
    });

    // The gate on the peak, brighter as the path fills.
    const progress = count ? doneCount / count : 0;
    const gate = new THREE.Group();
    const peakY = trailHeight(0, PEAK_Z - 0.3);
    gate.position.set(0, peakY, PEAK_Z - 0.3);
    const gold = new THREE.MeshLambertMaterial({ color: new THREE.Color("#ffc94d"), emissive: new THREE.Color("#ffb020"), emissiveIntensity: 0.6 + progress * 0.4 });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 1.7, 16), gold);
      pillar.position.set(side * 0.82, 0.85, 0);
      gate.add(pillar);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.17, 14, 40, Math.PI), gold);
    arch.position.y = 1.7;
    gate.add(arch);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 1.7), new THREE.MeshBasicMaterial({ map: textures.door, transparent: true, opacity: 0.35 + progress * 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    door.position.set(0, 0.85, 0);
    gate.add(door);
    const doorTop = new THREE.Mesh(new THREE.CircleGeometry(0.73, 32, 0, Math.PI), door.material);
    doorTop.position.set(0, 1.7, 0);
    gate.add(doorTop);
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.glow, color: new THREE.Color("#fff0c0"), transparent: true, opacity: 0.55 + progress * 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    sunGlow.scale.setScalar(7);
    sunGlow.position.set(0, 1.4, -0.4);
    gate.add(sunGlow);
    const rays = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.rays, transparent: true, opacity: 0.35 + progress * 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    rays.scale.setScalar(11);
    rays.position.set(0, 1.4, -0.6);
    gate.add(rays);
    gate.lookAt(new THREE.Vector3(layout[count - 1].x, peakY, layout[count - 1].z));
    scene.add(gate);

    // Trees, kept away from the stones and the gate.
    const treeCount = Math.round(170 * scale);
    const treeGeometry = new THREE.ConeGeometry(0.32, 1, 7);
    treeGeometry.translate(0, 0.5, 0);
    const trees = new THREE.InstancedMesh(treeGeometry, new THREE.MeshLambertMaterial({ color: 0xffffff }), treeCount);
    const matrix = new THREE.Matrix4();
    const treeColor = new THREE.Color();
    let placed = 0;
    for (let attempt = 0; attempt < treeCount * 6 && placed < treeCount; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2 + Math.random() * 19;
      const x = Math.cos(angle) * radius;
      const z = PEAK_Z + Math.sin(angle) * radius;
      if (layout.some((point) => Math.hypot(point.x - x, point.z - z) < 1.4)) continue;
      if (Math.hypot(x, z - PEAK_Z) < 2.2) continue;
      const y = trailHeight(x, z);
      if (y < 0) continue;
      const size = 0.7 + Math.random() * 0.9;
      matrix.compose(new THREE.Vector3(x, y - 0.05, z), new THREE.Quaternion(), new THREE.Vector3(size, size * (1.1 + Math.random() * 0.6), size));
      trees.setMatrixAt(placed, matrix);
      trees.setColorAt(placed, treeColor.setHSL(0.3 + Math.random() * 0.06, 0.5, 0.26 + Math.random() * 0.12));
      placed += 1;
    }
    trees.count = placed;
    scene.add(trees);

    // Flowers and small rocks for texture on the grass.
    const flowerCount = Math.round(420 * scale);
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.15 }), flowerCount);
    const petals = ["#ff8fc8", "#ffd84d", "#ffffff", "#c59bff", "#ff9f6b"];
    let bloomed = 0;
    for (let attempt = 0; attempt < flowerCount * 4 && bloomed < flowerCount; attempt += 1) {
      const x = (Math.random() - 0.5) * 34;
      const z = PEAK_Z + (Math.random() - 0.5) * 40;
      const y = trailHeight(x, z);
      if (y < 0.1 || layout.some((point) => Math.hypot(point.x - x, point.z - z) < 0.75)) continue;
      matrix.compose(new THREE.Vector3(x, y + 0.04, z), new THREE.Quaternion(), new THREE.Vector3(1, 0.6, 1));
      flowers.setMatrixAt(bloomed, matrix);
      flowers.setColorAt(bloomed, treeColor.set(petals[bloomed % petals.length]));
      bloomed += 1;
    }
    flowers.count = bloomed;
    scene.add(flowers);
    const rockCount = Math.round(40 * scale);
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 0), new THREE.MeshLambertMaterial({ color: new THREE.Color("#a9a39b") }), rockCount);
    let rolled = 0;
    for (let attempt = 0; attempt < rockCount * 6 && rolled < rockCount; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 3 + Math.random() * 17;
      const x = Math.cos(angle) * radius;
      const z = PEAK_Z + Math.sin(angle) * radius;
      const y = trailHeight(x, z);
      if (y < 0 || layout.some((point) => Math.hypot(point.x - x, point.z - z) < 1.2)) continue;
      const size = 0.5 + Math.random() * 1.3;
      matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random(), Math.random() * 3, 0)), new THREE.Vector3(size, size * 0.7, size));
      rocks.setMatrixAt(rolled, matrix);
      rolled += 1;
    }
    rocks.count = rolled;
    scene.add(rocks);

    // Clouds around and below the hill.
    const clouds: THREE.Sprite[] = [];
    const cloudCount = Math.round(46 * scale);
    for (let index = 0; index < cloudCount; index += 1) {
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.cloud, color: new THREE.Color(index % 3 ? "#ffffff" : "#efe4ff"), transparent: true, opacity: 0.92, depthWrite: false, fog: true }));
      const angle = Math.random() * Math.PI * 2;
      const radius = 16 + Math.random() * 18;
      cloud.position.set(Math.cos(angle) * radius, -2.5 + Math.random() * 4, PEAK_Z + Math.sin(angle) * radius);
      cloud.scale.setScalar(9 + Math.random() * 9);
      cloud.userData.drift = (Math.random() - 0.5) * 0.25;
      scene.add(cloud);
      clouds.push(cloud);
    }

    // Floating motes over the path.
    const moteCount = Math.round(160 * scale);
    const motePositions = new Float32Array(moteCount * 3);
    for (let index = 0; index < moteCount; index += 1) {
      const point = layout[Math.floor(Math.random() * count)];
      motePositions.set([point.x + (Math.random() - 0.5) * 3, point.y + Math.random() * 2.5, point.z + (Math.random() - 0.5) * 3], index * 3);
    }
    const moteGeometry = new THREE.BufferGeometry();
    moteGeometry.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    const motes = new THREE.Points(moteGeometry, new THREE.PointsMaterial({ map: textures.glow, color: new THREE.Color("#fff3c4"), size: 0.12, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    motes.frustumCulled = false;
    scene.add(motes);

    // Burst on landing.
    const burstMax = 60;
    const burstPositions = new Float32Array(burstMax * 3).fill(9999);
    const burstVelocity = new Float32Array(burstMax * 3);
    const burstAge = new Float32Array(burstMax).fill(99);
    const burstGeometry = new THREE.BufferGeometry();
    burstGeometry.setAttribute("position", new THREE.BufferAttribute(burstPositions, 3));
    const burst = new THREE.Points(burstGeometry, new THREE.PointsMaterial({ map: textures.glow, color: new THREE.Color("#ffffff"), size: 0.16, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    burst.frustumCulled = false;
    scene.add(burst);
    const popBurst = (at: THREE.Vector3, color: THREE.Color) => {
      (burst.material as THREE.PointsMaterial).color.copy(color).lerp(new THREE.Color("#ffffff"), 0.4);
      for (let index = 0; index < burstMax; index += 1) {
        const direction = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize();
        burstPositions.set([at.x, at.y + 0.15, at.z], index * 3);
        burstVelocity.set([direction.x * 2.2, direction.y * 2.6, direction.z * 2.2], index * 3);
        burstAge[index] = 0;
      }
    };

    // The hero.
    const hero = buildHero(look);
    const seenKey = `${TRAIL_SEEN_KEY}:${userId ?? "guest"}`;
    let seen: number | null = null;
    try {
      const raw = window.localStorage.getItem(seenKey);
      seen = raw === null ? null : Number(raw);
    } catch { /* storage off */ }
    let standing = trailHeroStart(seen, heroIndex);
    const stoneTop = (index: number) => new THREE.Vector3(layout[index].x, layout[index].y + 0.1, layout[index].z);
    hero.position.copy(stoneTop(standing));
    const faceTo = (index: number) => {
      const target = stoneTop(Math.min(count - 1, index));
      if (index >= count) target.set(0, hero.position.y, PEAK_Z);
      target.y = hero.position.y;
      if (target.distanceTo(hero.position) > 0.01) hero.lookAt(target);
    };
    faceTo(standing + 1);
    scene.add(hero);

    // Camera: behind and above the hero, looking up the trail.
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 20;
    controls.maxPolarAngle = 1.42;
    const gateTop = new THREE.Vector3(0, peakY + 1.2, PEAK_Z);
    const lookAhead = (index: number) => stoneTop(index).lerp(gateTop, 0.3).add(new THREE.Vector3(0, -0.4, 0));
    controls.target.copy(lookAhead(standing));
    camera.position.copy(hero.position).add(new THREE.Vector3(1.4, 5.8, 8.2));
    controls.update();

    const audio: { context: AudioContext | null } = { context: null };
    const queue: number[] = [];
    let hop: { from: THREE.Vector3; to: THREE.Vector3; index: number; t: number } | null = null;
    const hopDuration = reduced ? 0.25 : 0.5;
    const saveSeen = () => { try { window.localStorage.setItem(seenKey, String(standing)); } catch { /* storage off */ } };
    const go = (index: number) => {
      const target = Math.max(0, Math.min(heroIndex, index));
      const last = queue.length ? queue[queue.length - 1] : hop ? hop.index : standing;
      queue.push(...trailHops(last, target));
    };
    goRef.current = go;

    // On open: hop over the steps done since the last visit.
    if (standing < heroIndex) window.setTimeout(() => go(heroIndex), 700);
    else saveSeen();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let down: { x: number; y: number; t: number } | null = null;
    const onDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY, t: performance.now() }; };
    const onUp = (event: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      const quick = performance.now() - down.t < 400;
      down = null;
      if (moved > 8 || !quick) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hitGate = raycaster.intersectObject(gate, true).length > 0;
      const hitStone = raycaster.intersectObjects(stoneMeshes)[0];
      if (hitStone) {
        const index = Number(hitStone.object.userData.index);
        const state = steps[index].state;
        trackProductEvent("trail_stone_tapped", { state });
        if (state !== "ahead") go(index);
        setSelection({ kind: "stone", index });
      } else if (hitGate) {
        setSelection({ kind: "gate" });
      } else {
        setSelection(null);
      }
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    const onResize = () => {
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let frame = 0;
    let last = performance.now();
    let time = 0;
    let running = true;
    const previousTarget = controls.target.clone();
    const tick = () => {
      if (!running) return;
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt * (reduced ? 0.4 : 1);

      if (!hop && queue.length) {
        const index = queue.shift() as number;
        hop = { from: hero.position.clone(), to: stoneTop(index), index, t: 0 };
        faceTo(index);
      }
      if (hop) {
        hop.t = Math.min(1, hop.t + dt / hopDuration);
        const k = hop.t;
        hero.position.lerpVectors(hop.from, hop.to, k);
        hero.position.y += Math.sin(Math.PI * k) * 0.9;
        hero.scale.set(1, 1 + Math.sin(Math.PI * k) * 0.12, 1);
        if (hop.t >= 1) {
          standing = hop.index;
          hero.scale.set(1, 1, 1);
          const color = new THREE.Color(trailColor(standing, count));
          popBurst(hop.to, color);
          playHop(audio, standing);
          try { navigator.vibrate?.(8); } catch { /* none */ }
          hop = null;
          if (!queue.length) { faceTo(standing + 1); saveSeen(); }
        }
      } else {
        hero.position.y = stoneTop(standing).y + Math.abs(Math.sin(time * 2)) * 0.03;
      }

      // The camera keeps its angle and follows the hero.
      const wanted = lookAhead(hop ? hop.index : standing);
      controls.target.lerp(wanted, Math.min(1, dt * 2.5));
      camera.position.add(controls.target.clone().sub(previousTarget));
      previousTarget.copy(controls.target);

      sparkles.forEach((sparkle, index) => {
        sparkle.material.rotation = time * 0.6 + index;
        sparkle.scale.setScalar(0.38 + Math.sin(time * 3 + index) * 0.05);
      });
      if (currentIndex >= 0) {
        const pulse = 0.5 + Math.sin(time * 3) * 0.5;
        (stoneMeshes[currentIndex].material as THREE.MeshLambertMaterial).emissiveIntensity = 0.55 + pulse * 0.45;
        (stoneHalos[currentIndex].material as THREE.MeshBasicMaterial).opacity = 0.45 + pulse * 0.45;
      }
      rays.material.rotation = time * 0.05;
      clouds.forEach((cloud) => { cloud.position.x += cloud.userData.drift * dt; });
      const motesArray = moteGeometry.attributes.position.array as Float32Array;
      for (let index = 0; index < moteCount; index += 1) {
        motesArray[index * 3 + 1] += dt * 0.25;
        if (motesArray[index * 3 + 1] > layout[0].y + 12) motesArray[index * 3 + 1] -= 12;
      }
      moteGeometry.attributes.position.needsUpdate = true;
      for (let index = 0; index < burstMax; index += 1) {
        if (burstAge[index] > 1.2) { burstPositions[index * 3 + 1] = 9999; continue; }
        burstAge[index] += dt;
        burstVelocity[index * 3 + 1] -= dt * 4;
        burstPositions[index * 3] += burstVelocity[index * 3] * dt;
        burstPositions[index * 3 + 1] += burstVelocity[index * 3 + 1] * dt;
        burstPositions[index * 3 + 2] += burstVelocity[index * 3 + 2] * dt;
      }
      burstGeometry.attributes.position.needsUpdate = true;
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    const onVisibility = () => {
      if (document.hidden) { running = false; cancelAnimationFrame(frame); }
      else if (!running) { running = true; last = performance.now(); tick(); }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      goRef.current = () => undefined;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      controls.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(material) ? material : material ? [material] : []).forEach((item) => item.dispose());
      });
      Object.values(textures).forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      void audio.context?.close().catch(() => undefined);
    };
    // The scene is built once per opening; steps come from the Path screen and do not change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [onClose]);

  const step = selection?.kind === "stone" ? steps[selection.index] : null;
  const openTask = (id: string) => {
    trackProductEvent("trail_open_task", {});
    onClose();
    onOpenChallenge(id);
  };

  return (
    <div className="trail-scene" role="dialog" aria-modal="true" aria-label={ui("title")}>
      <div ref={mount} className="trail-scene-canvas" />
      <div className="trail-scene-top">
        <div>
          <small>{ui("title")}</small>
          <strong>{currentIndex >= 0 ? ui("stepOf", { n: currentIndex + 1, m: count }) : ui("allDone")}</strong>
        </div>
        <button type="button" className="trail-scene-close" aria-label={ui("close")} onClick={onClose}><X size={22} /></button>
      </div>
      {noGl ? (
        <div className="trail-scene-nogl">
          <p>{ui("noGl")}</p>
          {currentIndex >= 0 ? <button type="button" onClick={() => openTask(steps[currentIndex].id)}>{ui("open")}</button> : null}
        </div>
      ) : null}
      <div className="trail-scene-bottom">
        {step && selection?.kind === "stone" ? (
          <div className={`trail-scene-card trail-scene-card--${step.state}`}>
            <small>{ui(step.state, { n: selection.index + 1 })}</small>
            <strong>{step.title}</strong>
            {step.state === "ahead" ? <span>{ui("aheadNote", { n: selection.index })}</span> : null}
            <div className="trail-scene-chips">
              {step.reward ? <em>{ui("reward", { amount: `$${step.reward}` })}</em> : null}
              {step.wallet ? <em className="wallet">{ui("walletReward", { amount: `$${step.wallet}` })}</em> : null}
            </div>
            {step.state === "current" ? <button type="button" onClick={() => openTask(step.id)}>{ui("open")}</button> : null}
          </div>
        ) : selection?.kind === "gate" ? (
          <div className="trail-scene-card">
            <small>{ui("gate", { n: level + 1 })}</small>
            <span>{currentIndex >= 0 ? ui("gateNote", { done: doneCount, total: count }) : ui("gateDone")}</span>
            {currentIndex >= 0 ? <button type="button" onClick={() => { goRef.current(currentIndex); setSelection({ kind: "stone", index: currentIndex }); }}>{ui("toCurrent")}</button> : null}
          </div>
        ) : <p className="trail-scene-hint">{ui("hint")}</p>}
      </div>
    </div>
  );
}
