import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from "@pixiv/three-vrm";
import type { PortraitEmotion } from "./novaCharacters";

/**
 * Trial 3D Nova (docs/CHARACTERS_AND_AVATARS.md, «3D-Нова»). One renderer and one loaded model for the whole page:
 * the hero on the empty chat and the strip above the dialog borrow the same canvas, so switching views never reloads
 * the 5 MB model or opens a second WebGL context. Everything here is procedural: breathing, blinking, gaze,
 * mouth shapes while text streams, and emotions mapped onto the model's VRM expressions.
 */

export const NOVA_MODEL_URL = "/models/nova.vrm";
export type Nova3DSize = "hero" | "strip";
export type Nova3DGesture = "wave" | "wink" | null;

type ExpressionName = "happy" | "sad" | "surprised" | "relaxed" | "angry";
const MOOD: Record<PortraitEmotion, Partial<Record<ExpressionName, number>>> = {
  calm: { relaxed: 0.12 },
  smile: { happy: 0.55 },
  laugh: { happy: 1 },
  wow: { surprised: 0.75 },
  sad: { sad: 0.65 },
  think: { relaxed: 0.25 },
};
const VOWELS = ["aa", "ih", "ou", "ee", "oh"] as const;
const EXPRESSIONS: ExpressionName[] = ["happy", "sad", "surprised", "relaxed", "angry"];

type State = { emotion: PortraitEmotion; talking: boolean; gesture: Nova3DGesture; gestureAt: number };

export type Nova3DScene = {
  attach(host: HTMLElement, size: Nova3DSize): () => void;
  set(state: { emotion: PortraitEmotion; talking: boolean }): void;
  gesture(kind: Exclude<Nova3DGesture, null>): void;
};

let scenePromise: Promise<Nova3DScene> | null = null;

/** Rough device gate: weak phones keep the drawn portrait. */
export function canRunNova3D(): boolean {
  if (typeof window === "undefined") return false;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof memory === "number" && memory < 3) return false;
  if ((navigator.hardwareConcurrency || 4) < 3) return false;
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

export function loadNova3D(): Promise<Nova3DScene> {
  scenePromise ??= createScene().catch((error) => {
    scenePromise = null;
    throw error;
  });
  return scenePromise;
}

async function createScene(): Promise<Nova3DScene> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = "nova3d-canvas";
  canvas.setAttribute("aria-hidden", "true");

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.1);
  key.position.set(0.6, 1.6, 1.4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc9dcff, 0.7);
  rim.position.set(-1, 1.4, -1);
  scene.add(rim);

  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(NOVA_MODEL_URL);
  const vrm = gltf.userData.vrm as VRM | undefined;
  if (!vrm) throw new Error("nova3d: not a VRM");
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((object) => { object.frustumCulled = false; });
  scene.add(vrm.scene);

  const bone = (name: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(name);
  const head = bone("head");
  vrm.update(0);
  const headPos = new THREE.Vector3();
  head?.getWorldPosition(headPos);
  const headY = headPos.y || 1.35;

  // Gaze target: the camera, nudged toward the pointer so she looks at the person.
  const gaze = new THREE.Object3D();
  scene.add(gaze);
  if (vrm.lookAt) vrm.lookAt.target = gaze;
  const pointer = { x: 0, y: 0 };
  const onPointer = (event: PointerEvent) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("pointerdown", onPointer, { passive: true });
  const look = { x: 0, y: 0 };

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const state: State = { emotion: "calm", talking: false, gesture: null, gestureAt: 0 };
  const weights = new Map<string, number>();
  let host: HTMLElement | null = null;
  let size: Nova3DSize = "hero";
  let frame = 0;
  let visible = true;
  let last = performance.now();
  let nextBlink = 1.5;
  let blinkStart = -1;
  let vowel: string = "aa";
  let vowelTarget = 0;
  let nextVowel = 0;
  let clock = 0;

  const resizeObserver = new ResizeObserver(() => fit());
  const visibilityObserver = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    schedule();
  });
  document.addEventListener("visibilitychange", () => schedule());

  function fit() {
    if (!host) return;
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, size === "strip" ? 2 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Hero: waist-up portrait. Strip: a wide, low band, so the camera frames only the face.
    if (size === "hero") {
      camera.fov = 24;
      camera.position.set(0, headY, 1.5);
      camera.lookAt(0, headY - 0.06, 0);
    } else {
      camera.fov = 13;
      camera.position.set(0, headY + 0.07, 1.15);
      camera.lookAt(0, headY + 0.06, 0);
    }
    camera.updateProjectionMatrix();
    renderOnce();
  }

  function ease(name: string, target: number, rate: number, dt: number) {
    const now = weights.get(name) ?? 0;
    const next = now + (target - now) * Math.min(1, rate * dt);
    weights.set(name, next);
    vrm!.expressionManager?.setValue(name, next);
  }

  function pose(t: number, dt: number) {
    const still = reduced.matches;
    const breath = still ? 0 : Math.sin(t * 1.7);
    const mood = MOOD[state.emotion];
    const since = (performance.now() - state.gestureAt) / 1000;
    const gesture = state.gesture && since < (state.gesture === "wave" ? 1.9 : 0.9) ? state.gesture : null;
    if (!gesture) state.gesture = null;

    // Expressions.
    for (const name of EXPRESSIONS) ease(name, (mood[name] ?? 0) + (gesture && name === "happy" ? 0.5 : 0), 6, dt);
    if (!still && t >= nextBlink) { blinkStart = t; nextBlink = t + 2.4 + Math.random() * 3.6; }
    const blinkPhase = blinkStart < 0 ? 1 : (t - blinkStart) / 0.16;
    const blink = state.emotion === "laugh" ? 0.85 : blinkPhase < 1 ? Math.sin(blinkPhase * Math.PI) : 0;
    vrm!.expressionManager?.setValue("blink", Math.min(1, blink));
    vrm!.expressionManager?.setValue("blinkLeft", gesture === "wink" ? Math.sin(Math.min(1, since / 0.9) * Math.PI) : 0);
    if (state.talking && !still) {
      if (t >= nextVowel) {
        vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)];
        vowelTarget = Math.random() < 0.18 ? 0 : 0.35 + Math.random() * 0.5;
        nextVowel = t + 0.08 + Math.random() * 0.09;
      }
    } else vowelTarget = 0;
    for (const v of VOWELS) ease(v, v === vowel ? vowelTarget : 0, 18, dt);

    // Body: arms down from the T-pose, breathing, a slow sway; head follows emotion.
    const set = (name: VRMHumanBoneName, x: number, y: number, z: number) => bone(name)?.rotation.set(x, y, z);
    const sway = still ? 0 : Math.sin(t * 0.55);
    set("spine", 0.02 * breath, 0.03 * sway, 0.012 * sway);
    set("chest", 0.025 * breath, 0, 0);
    set("upperChest", 0.015 * breath, 0, 0);
    const laugh = state.emotion === "laugh" && !still ? Math.abs(Math.sin(t * 9)) * 0.04 : 0;
    const tilt = state.emotion === "think" ? 0.14 : state.emotion === "sad" ? 0.05 : state.emotion === "smile" ? -0.05 : 0;
    const nod = state.emotion === "sad" ? 0.16 : state.emotion === "wow" ? -0.08 : 0;
    // The head turns a little toward the finger or cursor, the eyes do the rest.
    look.x += (pointer.x - look.x) * Math.min(1, 4 * dt);
    look.y += (pointer.y - look.y) * Math.min(1, 4 * dt);
    set("neck", 0.02 * breath + nod * 0.4 + look.y * 0.06, 0.04 * sway + look.x * 0.12, tilt * 0.4);
    set("head", nod * 0.6 - laugh + look.y * 0.1 + (still ? 0 : 0.015 * Math.sin(t * 1.1)), 0.05 * sway + look.x * 0.2, tilt * 0.6 + (still ? 0 : 0.012 * Math.sin(t * 0.8)));
    set("leftUpperArm", 0.05, 0, -1.22 + 0.02 * breath);
    set("leftLowerArm", 0, -0.22, 0);
    set("leftHand", 0, 0, -0.08);
    if (gesture === "wave") {
      const lift = Math.min(1, since / 0.3) * Math.min(1, (1.9 - since) / 0.3);
      set("rightUpperArm", 0.05, 0.7 * lift, (1.22 - 0.02 * breath) * (1 - lift) + 0.55 * lift);
      set("rightLowerArm", 0, 0.2 * (1 - lift), -lift * (2.1 + 0.3 * Math.sin(since * 12)));
      set("rightHand", 0, 0, 0);
    } else {
      set("rightUpperArm", 0.05, 0, 1.22 - 0.02 * breath);
      set("rightLowerArm", 0, 0.22, 0);
      set("rightHand", 0, 0, 0.08);
    }

    // Gaze: at the person, drifting toward the pointer; when thinking she glances up and aside.
    const think = state.emotion === "think";
    gaze.position.set(
      camera.position.x + (think ? 0.35 : pointer.x * 0.25),
      camera.position.y + (think ? 0.3 : -pointer.y * 0.18),
      camera.position.z,
    );
  }

  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    pose(clock, dt);
    vrm!.update(dt);
    renderer.render(scene, camera);
    schedule();
  }

  function schedule() {
    const running = host && visible && document.visibilityState === "visible" && (!reduced.matches || state.gesture);
    if (running && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    if (!running && frame) { cancelAnimationFrame(frame); frame = 0; }
  }

  function renderOnce() {
    if (!host) return;
    pose(clock, 1);
    vrm!.update(1 / 30);
    renderer.render(scene, camera);
  }

  return {
    attach(next, nextSize) {
      if (host) { resizeObserver.unobserve(host); visibilityObserver.unobserve(host); }
      host = next;
      size = nextSize;
      next.appendChild(canvas);
      resizeObserver.observe(next);
      visibilityObserver.observe(next);
      fit();
      schedule();
      return () => {
        if (host !== next) return;
        resizeObserver.unobserve(next);
        visibilityObserver.unobserve(next);
        if (canvas.parentNode === next) next.removeChild(canvas);
        host = null;
        schedule();
      };
    },
    set(next) {
      state.emotion = next.emotion;
      state.talking = next.talking;
      if (reduced.matches) renderOnce();
    },
    gesture(kind) {
      state.gesture = kind;
      state.gestureAt = performance.now();
      schedule();
    },
  };
}
