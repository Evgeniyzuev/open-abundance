import { studioShorts } from "./novaStudioShorts";
import { heartPop, HEART_BPM } from "./heartPop";
import { footSupport, prepareDance } from "./novaDance";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GroundedSkybox } from "three/examples/jsm/objects/GroundedSkybox.js";
import { VRMLoaderPlugin, VRMLookAtBoneApplier, VRMUtils, type VRM, type VRMHumanBoneName } from "@pixiv/three-vrm";
import type { PortraitEmotion } from "./novaCharacters";
import { NOVA_DEFAULT_PRIVATE_MODEL, NOVA_PRIVATE_MODELS, isNovaPrivateModel, type NovaPrivateModel } from "./novaPrivateModels";
import { fetchWithSupabaseAuth } from "./supabaseAuthFetch";
import { trackClientEvent } from "./clientAnalytics";
import { markNova3dLoading } from "./nova3dDevice";
import { drift, idleLife } from "./novaIdle";

export { canRunNova3D } from "./nova3dDevice";

/**
 * 3D Nova (docs/CHARACTERS_AND_AVATARS.md, «3D-Нова»). One renderer and one loaded model for the whole page:
 * the hero on the empty chat and the strip above the dialog borrow the same canvas, so switching views never reloads
 * the 5 MB model or opens a second WebGL context. Everything here is procedural: breathing, blinking, gaze,
 * mouth shapes while the local voice plays, and emotions mapped onto the model's VRM expressions.
 */

export const NOVA_MODEL_URL = "/models/nova.vrm";
/**
 * Dev harness hooks (scripts/nova-shots.mjs): globalThis.__novaModel swaps in a candidate model from /models/,
 * globalThis.__novaShots exposes frame-by-frame rendering as globalThis.__novaScene.shots. Off for everyone else.
 */
type DevHooks = { __novaModel?: string; __novaShots?: boolean; __novaScene?: Nova3DScene };
const dev = () => globalThis as DevHooks;
function modelUrl(): string {
  const url = dev().__novaModel;
  return typeof url === "string" && /^\/models\/[\w.-]+\.vrm$/.test(url) ? url : NOVA_MODEL_URL;
}

const NOVA_MODEL_KEY = "oa.nova.model";
/**
 * Signed-in people get the licensed model (lib/novaPrivateModels.ts, Riya) as 3D Nova. ?novaModel=default keeps the
 * usual Nova on this device, ?novaModel=riya brings Riya back. Guests, or any failure, get the usual Nova.
 */
function privateChoice(): NovaPrivateModel | null {
  try {
    const flag = new URLSearchParams(window.location.search).get("novaModel");
    if (flag !== null) window.localStorage.setItem(NOVA_MODEL_KEY, isNovaPrivateModel(flag) ? flag : "default");
    const saved = window.localStorage.getItem(NOVA_MODEL_KEY);
    if (saved === "default") return null;
    return isNovaPrivateModel(saved) ? saved : NOVA_DEFAULT_PRIVATE_MODEL;
  } catch {
    return NOVA_DEFAULT_PRIVATE_MODEL;
  }
}

/**
 * The encrypted file stays on the device (Cache Storage, still encrypted), so it downloads once per build, not on every
 * visit. Not an "open-abundance-…" cache: the service worker clears those on each app update.
 */
const MODEL_CACHE = "oa-nova-models";
const cacheUrl = (file: string) => new URL(`/nova-model-cache/${file}`, window.location.origin).href;

async function keptFile(name: NovaPrivateModel): Promise<ArrayBuffer | null> {
  try {
    const hit = await (await caches.open(MODEL_CACHE)).match(cacheUrl(NOVA_PRIVATE_MODELS[name].file));
    return hit ? await hit.arrayBuffer() : null;
  } catch {
    return null;
  }
}

async function keepFile(name: NovaPrivateModel, sealed: ArrayBuffer) {
  try {
    const cache = await caches.open(MODEL_CACHE);
    const current = new Set(Object.values(NOVA_PRIVATE_MODELS).map((model) => cacheUrl(model.file)));
    for (const old of await cache.keys()) if (!current.has(old.url)) await cache.delete(old);
    await cache.put(cacheUrl(NOVA_PRIVATE_MODELS[name].file), new Response(sealed, { headers: { "content-type": "application/octet-stream" } }));
  } catch { /* no Cache Storage here, or no room: it downloads again next time */ }
}

/** Key and a short link from the server, the encrypted file (12-byte IV + AES-GCM ciphertext) from the device or the link, decrypted in memory. */
async function loadPrivate(loader: GLTFLoader, name: NovaPrivateModel): Promise<{ gltf: GLTF; cached: boolean }> {
  const grant = await fetchWithSupabaseAuth(`/api/nova/model?name=${name}`, { cache: "no-store" }, { authRequired: true });
  if (!grant.ok) throw new Error(`grant ${grant.status}`);
  const { url, key } = (await grant.json()) as { url: string; key: string };
  const secret = await crypto.subtle.importKey("raw", Uint8Array.from(atob(key), (c) => c.charCodeAt(0)), "AES-GCM", false, ["decrypt"]);
  const open = (sealed: ArrayBuffer) => crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(sealed, 0, 12) }, secret, new Uint8Array(sealed, 12));
  const kept = await keptFile(name);
  // A kept file that no longer opens (damaged, or a new key for the same name) is simply downloaded again.
  let plain = kept ? await open(kept).catch(() => null) : null;
  const cached = Boolean(plain);
  if (!plain) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`file ${response.status}`);
    const sealed = await response.arrayBuffer();
    plain = await open(sealed);
    void keepFile(name, sealed);
  }
  return { gltf: await loader.parseAsync(plain, ""), cached };
}

/** What the page shows, for analytics: the model, whether its file came from the device, why Riya was not shown. */
const loadInfo = { model: "nova", cached: false, fallback: "" };
const reasonOf = (error: unknown) => {
  const text = error instanceof Error ? error.message : String(error);
  return (/session is missing/i.test(text) ? "signed_out" : text.replace(/^nova3d:\s*/, "")).slice(0, 60);
};
function report(event: string, properties: Record<string, string | number | boolean | null>) {
  if (dev().__novaShots) return;
  void trackClientEvent(event, { ...properties, place: window.location.pathname.startsWith("/nova-studio") ? "studio" : "chat" });
}

export type Nova3DCamera = "face" | "bust" | "full" | null;
export type Nova3DShots = {
  /** Stop the live loop; frames are then drawn only by frame(). */
  pause(): void;
  /** Fixed canvas size in CSS pixels at pixel ratio 1, or null to follow the host again. */
  resize(size: { width: number; height: number } | null): void;
  camera(preset: Nova3DCamera): void;
  /** Opaque backdrop colour for captures (JPEG has no transparency), or null for the page's own background. */
  background(color: number | null): void;
  /** Pose and step physics at time t without drawing (sub-steps between captured frames). */
  step(t: number, dt: number): void;
  /** Pose and draw the scene at time t (seconds) and return the frame as a data URL. */
  frame(t: number, dt: number, type?: string, quality?: number): string;
  /** The studio's demo tempo for a routine: a recorded dance's own, else 120. */
  tempo(routine: string): number;
  model: string;
};
export type Nova3DSize = "hero" | "strip" | "call" | "studio";
/**
 * Places behind Nova in the studio: Poly Haven panoramas (polyhaven.com, CC0), cut to 2048 px and softened like a
 * portrait lens (public/env/). height: how high the panorama's camera stood, so the floor of the picture lies level
 * under Nova's feet; behind: the part of the picture (0..1 from its left edge) that stands behind her; ahead: how many
 * metres in front of the panorama's camera she stands: far enough that her floor is seen at a normal angle, near
 * enough that she stands in the room rather than in a wall, a piece of furniture painted on the floor or the sea.
 */
export const NOVA_ROOMS = {
  office: { height: 1.15, behind: 0.36, ahead: 2 },
  loft: { height: 1.6, behind: 0.6, ahead: 2 },
  neon: { height: 1.5, behind: 0.47, ahead: 2 },
  sunset: { height: 1.65, behind: 0.6, ahead: 0.3 },
} as const;
export type Nova3DRoom = keyof typeof NOVA_ROOMS;
/** Studio drive (Nova Studio page): beat clock, mouth shape from the music, routine and a short reaction. */
export type Nova3DPerformance = {
  beat: number;
  /** Tempo of the music: a recorded dance far from its own tempo moves in half or double time instead. */
  bpm?: number;
  dancing: boolean;
  routine: "hearts" | "portrait" | "groove" | "wave" | "robot" | MocapName;
  open: number;
  round: number;
  mood?: "smile" | "wink" | "wow" | "focus" | "laugh";
};
export type Nova3DGesture = "wave" | "wink" | null;

type ExpressionName = "happy" | "sad" | "surprised" | "relaxed" | "angry";
const MOOD: Record<PortraitEmotion, Partial<Record<ExpressionName, number>>> = {
  calm: { relaxed: 0.12 },
  smile: { happy: 0.33 },
  laugh: { happy: 1 },
  wow: { surprised: 0.75 },
  sad: { sad: 0.65 },
  think: { relaxed: 0.25 },
};
const VOWELS = ["aa", "ih", "ou", "ee", "oh"] as const;
const EXPRESSIONS: ExpressionName[] = ["happy", "sad", "surprised", "relaxed", "angry"];

type State = { emotion: PortraitEmotion; talking: boolean; mouth?: () => number; listening?: boolean; gesture: Nova3DGesture; gestureAt: number };

export type Nova3DScene = {
  attach(host: HTMLElement, size: Nova3DSize): () => void;
  set(state: { emotion: PortraitEmotion; talking: boolean; mouth?: () => number; listening?: boolean }): void;
  gesture(kind: Exclude<Nova3DGesture, null>): void;
  perform(drive: Nova3DPerformance | null): void;
  /** The place behind Nova (studio only), or null for none; resolves once it is shown (or failed to load). */
  room(name: Nova3DRoom | null): Promise<void>;
  /** Called if the browser takes the WebGL context away (low GPU memory): the page should show the portrait instead. */
  onLost(listener: () => void): () => void;
  shots?: Nova3DShots;
};

let scenePromise: Promise<Nova3DScene> | null = null;

/** Tunables for the grown-up Alina look; read from window.__novaLook in dev harnesses only. */
const LOOK = { head: 0.92, neck: 0, earrings: true };

/**
 * The sample model is a teenager; Alina is a grown woman. A smaller head on a longer neck changes the proportions
 * (the eyes are narrowed in the model file itself); gold hoop earrings come from the portrait. Only uniform scale
 * and translation here: non-uniform scale on the head chain shears the eyes and the irises vanish behind the whites.
 */
function matureLook(vrm: VRM) {
  const look = { ...LOOK, ...((globalThis as { __novaLook?: Partial<typeof LOOK> }).__novaLook ?? {}) };
  const raw = (name: VRMHumanBoneName) => vrm.humanoid.getRawBoneNode(name);
  // Style this VRM in bind space. Keep the eye sockets,
  // animated mouth and all morph-target deltas in their original coordinates.
  const seen = new Set<THREE.BufferAttribute>();
  vrm.scene.traverse((obj: THREE.Object3D) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const materials: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    const part = materials.find(m => /^(Face_00_SKIN|FaceBrow_00_FACE|Hair_00_HAIR)/.test(m.name))?.name;
    if (!part) return;
    const pos = obj.geometry.getAttribute("position");
    if (seen.has(pos)) return;
    seen.add(pos);
    // Tint the existing face vertices so the colour follows every expression.
    const tint = part.startsWith("Face_")
      ? new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(1), 3) : null;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      if (part.startsWith("Hair_")) {
        // Shape the ends in loose waves without pulling at the fringe or scalp.
        const length = 1.43 - y;
        const weight = THREE.MathUtils.smoothstep(length, 0, .13);
        const wave = Math.sin(length * 39 + x * 10 + pos.getZ(i) * 7);
        pos.setX(i, x + weight * (.116 * x + .016 * wave));
        continue;
      }
      if (part.startsWith("FaceBrow")) {
        const arch = Math.exp(-Math.pow((Math.abs(x) - .047) / .017, 2));
        pos.setY(i, 1.476 + (y - 1.48) * 1.55 + .005 * arch);
        continue;
      }
      if (tint && pos.getZ(i) > .035) {
        const blush = Math.exp(-(((Math.abs(x) - .049) / .025) ** 2 + ((y - 1.419) / .015) ** 2));
        const rose = Math.exp(-((x / .018) ** 2 + ((y - 1.384) / .0048) ** 2));
        tint.setXYZ(i, 1 - .12 * rose, 1 - .22 * blush - .59 * rose, 1 - .10 * blush - .33 * rose);
      }
      if (y > 1.409 || y < 1.35 || pos.getZ(i) < 0.015) continue;
      const chin = 1 - THREE.MathUtils.smoothstep(y, 1.353, 1.38);
      const jaw = 1 - THREE.MathUtils.smoothstep(y, 1.37, 1.409);
      pos.setXY(i, x * (1 + 0.09 * jaw), y + 0.004 * chin);
    }
    if (tint) {
      obj.geometry.setAttribute("color", tint);
      for (const mat of materials) {
        mat.vertexColors = true;
        if ("ignoreVertexColor" in mat) mat.ignoreVertexColor = false;
        mat.needsUpdate = true;
      }
    }
    pos.needsUpdate = true;
  });
  const headBone = raw("head");
  if (headBone) {
    headBone.scale.setScalar(look.head);
    headBone.position.y += look.neck;
  }
  const head = raw("head");
  if (!look.earrings || !head) return;
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.85, roughness: 0.3 });
  // The café portrait's green clover and fine chain follow the torso during gestures.
  const chest = raw("upperChest") ?? raw("chest");
  if (chest) {
    vrm.scene.updateMatrixWorld(true);
    const jewel = new THREE.Group();
    const points = [
      [0, 1.235, .098], [.037, 1.267, .078], [.055, 1.302, .033], [.042, 1.33, -.012],
    ];
    const path = new THREE.CatmullRomCurve3([...points.slice(1).reverse().map(([x,y,z]) => [-x,y,z]), ...points]
      .map(([x,y,z]) => new THREE.Vector3(x,y,z)));
    jewel.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, .0008, 6), gold));
    const jade = new THREE.MeshStandardMaterial({ color: 0x11684f, roughness: .27 });
    const bail = new THREE.Mesh(new THREE.TorusGeometry(.003, .001, 6, 12), gold);
    bail.position.set(0, 1.235, .103);
    bail.rotation.x = .8;
    jewel.add(bail);
    const leaf = new THREE.SphereGeometry(.006, 12, 8);
    for (let i = 0; i < 4; i++) {
      const gem = new THREE.Mesh(leaf, jade);
      gem.position.set(.006 * Math.cos(i * Math.PI / 2), 1.224 + .006 * Math.sin(i * Math.PI / 2), .109);
      gem.scale.z = .54;
      jewel.add(gem);
      const rim = new THREE.Mesh(leaf, gold);
      rim.position.copy(gem.position);
      rim.position.z -= .001;
      rim.scale.set(1.14, 1.14, .45);
      jewel.add(rim);
    }
    vrm.scene.add(jewel);
    chest.attach(jewel);
  }
  const ring = new THREE.TorusGeometry(0.014, 0.0022, 8, 24);
  // Placed in world space at the earlobes, then re-parented to the head so they follow it.
  vrm.scene.updateMatrixWorld(true);
  const anchor = head.getWorldPosition(new THREE.Vector3());
  for (const side of [-1, 1]) {
    const hoop = new THREE.Mesh(ring, gold);
    hoop.position.set(anchor.x + side * 0.066, anchor.y + 0.035, anchor.z - 0.005);
    hoop.rotation.y = side * 0.94;
    vrm.scene.add(hoop);
    head.attach(hoop);
  }
}

type Pose = Partial<Record<VRMHumanBoneName | "drop", [number, number, number]>>;
const ZERO: [number, number, number] = [0, 0, 0];
const backOut = (x: number) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
// Robot stance: knees soft, elbows at a right angle forward, hands flat.
const STANCE: Pose = {
  leftUpperArm: [0, 0, -1.2], rightUpperArm: [0, 0, 1.2],
  leftLowerArm: [0, -1.57, 0], rightLowerArm: [0, 1.57, 0],
  leftUpperLeg: [-0.12, 0, 0.06], rightUpperLeg: [-0.12, 0, -0.06],
  leftLowerLeg: [0.24, 0, 0], rightLowerLeg: [0.24, 0, 0],
  leftFoot: [-0.12, 0, -0.06], rightFoot: [-0.12, 0, 0.06], drop: [0, 0.02, 0],
};
const pose = (extra: Pose): Pose => ({ ...STANCE, ...extra });
const ROBOT_POSES: Pose[] = [
  pose({}),
  pose({ head: [0, -0.45, 0] }),                                                   // head clicks right
  pose({ head: [0, 0.45, 0] }),                                                    // and left
  pose({ head: [0, 0, 0], chest: [-0.12, 0, 0] }),                                 // chest pop
  pose({ rightUpperArm: [0, 0, 0], rightLowerArm: [0, 0, -1.57], head: [0, -0.3, 0] }), // right arm L-shape up
  pose({ leftUpperArm: [0, 0, 0], leftLowerArm: [0, 0, 1.57], rightUpperArm: [0, 0, 0], rightLowerArm: [0, 0, -1.57], head: [0, 0.3, 0] }),
  pose({ leftUpperArm: [0, -1.5, 0], rightUpperArm: [0, 1.5, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0] }), // arms forward
  pose({ leftUpperArm: [0, -1.5, 0], rightUpperArm: [0, 1.5, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0], leftHand: [0, 0, -0.9], rightHand: [0, 0, 0.9] }), // wrists drop
  pose({ spine: [0, 0.5, 0], head: [0, -0.5, 0] }),                                // torso turns, head stays
  pose({ spine: [0, -0.5, 0], head: [0, 0.5, 0] }),
  pose({ leftUpperLeg: [-0.45, 0, 0.06], leftLowerLeg: [0.9, 0, 0], leftFoot: [-0.45, 0, 0], drop: [0.03, 0.06, 0], head: [0, 0, 0.15] }), // knee pop
  pose({ rightUpperLeg: [-0.45, 0, -0.06], rightLowerLeg: [0.9, 0, 0], rightFoot: [-0.45, 0, 0], drop: [-0.03, 0.06, 0], head: [0, 0, -0.15] }),
  pose({ leftUpperArm: [0, 0, 0], rightUpperArm: [0, 0, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0] }), // arm wave (see robot())
  pose({ leftUpperArm: [0, 0, 0], rightUpperArm: [0, 0, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0] }),
  pose({ leftUpperArm: [0, 0, 0], rightUpperArm: [0, 0, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0] }),
  pose({ leftUpperArm: [0, 0, 0], rightUpperArm: [0, 0, 0], leftLowerArm: [0, 0, 0], rightLowerArm: [0, 0, 0] }),
];
const ROBOT_BONES: VRMHumanBoneName[] = ["spine", "chest", "head", "neck", "leftUpperArm", "rightUpperArm", "leftLowerArm", "rightLowerArm",
  "leftHand", "rightHand", "leftUpperLeg", "rightUpperLeg", "leftLowerLeg", "rightLowerLeg", "leftFoot", "rightFoot"];

/**
 * Less flat, more volumetric toon shading: a wider light-to-shadow gradient, warm fresnel rim on skin
 * and hair, and slightly stronger hair highlights. Works on any MToon model, so it survives a model swap.
 */
function softenShading(vrm: VRM) {
  vrm.scene.traverse((obj: THREE.Object3D) => {
    if (!(obj instanceof THREE.Mesh)) return;
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      const m = mat as THREE.Material & Partial<{
        isMToonMaterial: boolean; shadingToonyFactor: number; shadingShiftFactor: number; giEqualizationFactor: number;
        parametricRimColorFactor: THREE.Color; parametricRimFresnelPowerFactor: number; parametricRimLiftFactor: number;
        rimLightingMixFactor: number;
      }>;
      if (!m.isMToonMaterial) continue;
      const skin = /SKIN|FACE/.test(m.name), hair = /HAIR/.test(m.name), eye = /EYE/.test(m.name);
      if (eye) continue;
      m.shadingToonyFactor = hair ? 0.6 : skin ? 0.5 : 0.55;
      m.shadingShiftFactor = (m.shadingShiftFactor ?? 0) - 0.05;
      m.giEqualizationFactor = 0.75;
      m.parametricRimColorFactor?.set(hair ? 0x5a3a2c : skin ? 0x6b3d2e : 0x3a3430);
      m.parametricRimFresnelPowerFactor = hair ? 3.2 : 4;
      m.parametricRimLiftFactor = 0.02;
      m.rimLightingMixFactor = 0.8;
      m.needsUpdate = true;
    }
  });
}

function contactShadow(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, "rgba(60,35,30,0.42)");
  r.addColorStop(0.5, "rgba(60,35,30,0.18)");
  r.addColorStop(1, "rgba(60,35,30,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Recorded dances (AIST++ by Google, CC BY 4.0): real dancers' motion capture, converted offline by
 * scripts/aist/convert.py to VRM normalized-bone quaternions at about 30 fps. Each clip is a whole number of beats
 * of its original music, starts on a beat and loops seamlessly. Both SMPL and VRM 1.0 use a T-pose rest with
 * world-aligned joint frames, y up, facing +Z, so rotations apply directly. bpm is the original music's tempo.
 */
export const MOCAP_CLIPS = {
  popping: { url: "/motions/popping.json", bpm: 90 },
  locking: { url: "/motions/locking.json", bpm: 100 },
  house: { url: "/motions/house.json", bpm: 135 },
  jazz: { url: "/motions/jazz.json", bpm: 130 },
  waacking: { url: "/motions/waacking.json", bpm: 80 },
} as const;
export type MocapName = keyof typeof MOCAP_CLIPS;
export const MOCAP_CREDIT = "AIST++ (Google), CC BY 4.0";
type MocapClip = { fps: number; frames: number; bpm: number; bones: VRMHumanBoneName[]; q: Int16Array; t: Int16Array };
const clipCache = new Map<MocapName, Promise<MocapClip>>();
const decode = (b64: string) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
};
export function loadMocap(name: MocapName): Promise<MocapClip> {
  let clip = clipCache.get(name);
  if (!clip) {
    clip = fetch(MOCAP_CLIPS[name].url).then((r) => {
      if (!r.ok) throw new Error("mocap " + r.status);
      return r.json();
    }).then((raw: { source?: string; fps: number; frames: number; bpm: number; bones: VRMHumanBoneName[]; q: string; t: string }) =>
      prepareDance({ ...raw, q: decode(raw.q), t: decode(raw.t) }, raw.source ?? ""));
    clip.catch(() => clipCache.delete(name));
    clipCache.set(name, clip);
  }
  return clip;
}
const isMocap = (r: string): r is MocapName => r in MOCAP_CLIPS;
/** The demo track's tempo for a routine: a recorded dance plays at its dancer's own speed, our routines at 120. */
export const mocapTempo = (routine: string) => routine === "hearts" ? HEART_BPM : (isMocap(routine) ? MOCAP_CLIPS[routine].bpm : 120);

export function loadNova3D(): Promise<Nova3DScene> {
  if (!scenePromise) {
    const started = performance.now();
    markNova3dLoading(true);
    scenePromise = createScene().then((scene) => {
      report("nova3d_ready", { ...loadInfo, fallback: loadInfo.fallback || null, seconds: Math.round((performance.now() - started) / 100) / 10 });
      return scene;
    }, (error: unknown) => {
      scenePromise = null;
      markNova3dLoading(false);
      report("nova3d_failed", { model: loadInfo.model, reason: reasonOf(error) });
      throw error;
    });
  }
  return scenePromise;
}

async function createScene(): Promise<Nova3DScene> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = "nova3d-canvas";
  canvas.setAttribute("aria-hidden", "true");
  // Low on GPU memory, the browser may take the context back and the canvas goes blank: the page then shows the
  // portrait (onLost), and a later 3D view starts over with a fresh renderer.
  const lost = new Set<() => void>();
  canvas.addEventListener("webglcontextlost", () => {
    scenePromise = null;
    report("nova3d_lost", { model: loadInfo.model });
    lost.forEach((listener) => listener());
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  // Three-point light: warm key high on the right, cool fill on the left, a bright back rim that
  // separates hair and shoulders from the background. Ambient stays low so the shading reads as volume.
  scene.add(new THREE.HemisphereLight(0xfff4ea, 0x8a7268, 0.75));
  const key = new THREE.DirectionalLight(0xffe9d6, 2.3);
  key.position.set(0.9, 1.9, 1.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xd6e2ff, 0.55);
  fill.position.set(-1.4, 1.2, 1.1);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffd7c2, 1.5);
  rim.position.set(-0.6, 1.8, -1.6);
  scene.add(rim);
  // Soft contact shadow under the feet for the full-body studio view.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshBasicMaterial({
    map: contactShadow(), transparent: true, depthWrite: false,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.002;
  floor.visible = false;
  scene.add(floor);
  // The studio's place (room()): a ground-projected panorama, so its floor lies level under Nova's feet.
  let place: { name: Nova3DRoom; sky: THREE.Mesh } | null = null, wanted: Nova3DRoom | null = null;
  async function room(name: Nova3DRoom | null) {
    wanted = name;
    if ((place?.name ?? null) === name) return;
    let sky: THREE.Mesh | null = null;
    if (name) {
      const map = await new THREE.TextureLoader().loadAsync(`/env/${name}.jpg`).catch(() => null);
      if (!map || wanted !== name) { map?.dispose(); return; }
      map.colorSpace = THREE.SRGBColorSpace;
      const { height, behind, ahead } = NOVA_ROOMS[name];
      sky = new GroundedSkybox(map, height, 12, 64);
      // The picture is already tone-mapped; filmic tone mapping for the realistic models would grey it out.
      (sky.material as THREE.MeshBasicMaterial).toneMapped = false;
      sky.position.set(0, height, ahead);
      sky.rotation.y = 2 * Math.PI * (behind - 0.25);
      sky.renderOrder = -1;
      sky.visible = size === "studio";
      scene.add(sky);
    }
    if (place) {
      scene.remove(place.sky);
      const material = place.sky.material as THREE.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
      place.sky.geometry.dispose();
    }
    place = name && sky ? { name, sky } : null;
    renderOnce();
  }

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const url = modelUrl();
  const choice = url === NOVA_MODEL_URL ? privateChoice() : null;
  loadInfo.fallback = "";
  const sealed = choice ? await loadPrivate(loader, choice).catch((error: unknown) => {
    loadInfo.fallback = reasonOf(error);
    return null;
  }) : null;
  const licensed = sealed?.gltf ?? null;
  loadInfo.model = licensed && choice ? choice : "nova";
  loadInfo.cached = sealed?.cached ?? false;
  const gltf = licensed ?? await loader.loadAsync(url);
  const vrm = gltf.userData.vrm as VRM | undefined;
  if (!vrm) throw new Error("nova3d: not a VRM");
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);
  // Realistic (PBR) models need image-based light and filmic tone mapping; the toon look keeps neither.
  // Checked before matureLook, whose gold jewellery is PBR on the toon model.
  let pbr = false;
  vrm.scene.traverse((obj: THREE.Object3D) => {
    if (obj instanceof THREE.Mesh) for (const m of Array.isArray(obj.material) ? obj.material : [obj.material])
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) pbr = true;
  });
  // The grown-up Alina tweaks are fitted to the pixiv sample; a candidate model is shown as it is.
  if (!licensed && url === NOVA_MODEL_URL) matureLook(vrm);
  softenShading(vrm);
  if (pbr) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environmentIntensity = 0.55;
    // Realistic eyes turn as far as asked (up to 25°), so they stay on the person while the head moves; a toon
    // model keeps its own, gentler mapping.
    const eyes = vrm.lookAt?.applier;
    if (eyes instanceof VRMLookAtBoneApplier)
      for (const map of [eyes.rangeMapHorizontalInner, eyes.rangeMapHorizontalOuter, eyes.rangeMapVerticalDown, eyes.rangeMapVerticalUp]) {
        map.inputMaxValue = 25;
        map.outputScale = 25;
      }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    // Hair cards: the cut-out pass keeps the solid strands sorted by depth; a twin blended pass adds
    // the fine, half-transparent strand tips that the cut-out drops, so hair reads soft, not jagged.
    const twins: [THREE.Object3D, THREE.Mesh][] = [];
    vrm.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.parent || Array.isArray(obj.material)) return;
      const m = obj.material as THREE.MeshStandardMaterial;
      if (!(m.alphaTest > 0)) return;
      m.alphaToCoverage = true;
      if (!m.map) return;
      const soft = m.clone();
      soft.alphaTest = 0.02;
      soft.alphaToCoverage = false;
      soft.transparent = true;
      soft.depthWrite = false;
      const twin = obj instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(obj.geometry, soft) : new THREE.Mesh(obj.geometry, soft);
      if (obj instanceof THREE.SkinnedMesh && twin instanceof THREE.SkinnedMesh) {
        twin.bind(obj.skeleton, obj.bindMatrix);
        twin.bindMode = obj.bindMode;
      }
      // Same array, so blinks and expressions on lashes move the twin too.
      twin.morphTargetInfluences = obj.morphTargetInfluences;
      twin.morphTargetDictionary = obj.morphTargetDictionary;
      twin.position.copy(obj.position);
      twin.quaternion.copy(obj.quaternion);
      twin.scale.copy(obj.scale);
      twins.push([obj.parent, twin]);
    });
    for (const [parent, twin] of twins) parent.add(twin);
  }
  vrm.scene.traverse((object: THREE.Object3D) => { object.frustumCulled = false; });
  scene.add(vrm.scene);

  const bone = (name: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(name);
  const head = bone("head");
  vrm.update(0);
  const headPos = new THREE.Vector3();
  head?.getWorldPosition(headPos);
  const headY = headPos.y || 1.35;

  // Retarget fixes measured once on the rest pose (normalized bones are world-aligned at rest).
  vrm.scene.updateMatrixWorld(true);
  const restAt = (name: VRMHumanBoneName) => vrm.humanoid.getRawBoneNode(name)?.getWorldPosition(new THREE.Vector3()) ?? null;
  const down = new THREE.Vector3(0, -1, 0);
  const none = new THREE.Quaternion();
  // Poses assume straight legs; some models stand with the legs a little apart (Riya: thighs splay about 6°), and every
  // dance step then opens them wider still. Each leg bone gets L = C(parent)⁻¹ · pose · C(own), with C turning the
  // model's rest direction straight down; the foot keeps its modelled angle (a heel stays a heel).
  const restFix: { name: VRMHumanBoneName; parent: THREE.Quaternion; own: THREE.Quaternion }[] = [];
  for (const side of ["left", "right"] as const) {
    const hip = restAt(`${side}UpperLeg`), knee = restAt(`${side}LowerLeg`), ankle = restAt(`${side}Foot`);
    if (!hip || !knee || !ankle) continue;
    const thigh = new THREE.Quaternion().setFromUnitVectors(knee.clone().sub(hip).normalize(), down);
    const shin = new THREE.Quaternion().setFromUnitVectors(ankle.clone().sub(knee).normalize(), down);
    if (thigh.angleTo(none) < 0.01 && shin.angleTo(none) < 0.01) continue;
    restFix.push({ name: `${side}UpperLeg`, parent: none, own: thigh });
    restFix.push({ name: `${side}LowerLeg`, parent: thigh.clone().invert(), own: shin });
    restFix.push({ name: `${side}Foot`, parent: shin.clone().invert(), own: none });
  }
  // Arms the same way: poses are written for arms straight out to the sides (T-pose), and a model that stands with
  // its arms down (Photohuman exports) would otherwise push them through the body. The hand follows the forearm.
  // A model within about 5° of the T-pose (all current ones) is left as it is.
  for (const side of ["left", "right"] as const) {
    const shoulder = restAt(`${side}UpperArm`), elbow = restAt(`${side}LowerArm`), wrist = restAt(`${side}Hand`);
    if (!shoulder || !elbow || !wrist) continue;
    const out = new THREE.Vector3(Math.sign(elbow.x - shoulder.x) || (side === "left" ? 1 : -1), 0, 0);
    const upper = new THREE.Quaternion().setFromUnitVectors(elbow.clone().sub(shoulder).normalize(), out);
    const lower = new THREE.Quaternion().setFromUnitVectors(wrist.clone().sub(elbow).normalize(), out);
    if (upper.angleTo(none) < 0.09 && lower.angleTo(none) < 0.09) continue;
    restFix.push({ name: `${side}UpperArm`, parent: none, own: upper });
    restFix.push({ name: `${side}LowerArm`, parent: upper.clone().invert(), own: lower });
    restFix.push({ name: `${side}Hand`, parent: lower.clone().invert(), own: lower });
  }
  const LEGS: VRMHumanBoneName[] = ["leftUpperLeg", "rightUpperLeg", "leftLowerLeg", "rightLowerLeg", "leftFoot", "rightFoot"];
  // Recorded hip travel is sized for the sample model's legs (0.767 m from hip joint to ankle).
  const legHip = restAt("leftUpperLeg"), legAnkle = restAt("leftFoot");
  const travel = legHip && legAnkle ? THREE.MathUtils.clamp((legHip.y - legAnkle.y) / 0.767, 0.6, 1.6) : 1;
  // Feet on the floor while dancing: the lowest ankle or toe stays at its rest height.
  const support = footSupport();
  const soles = (["leftFoot", "rightFoot", "leftToes", "rightToes"] as VRMHumanBoneName[])
    .map((name) => ({ node: bone(name), y: 0, point: new THREE.Vector3() })).filter((f) => f.node);
  for (const f of soles) f.y = f.node!.getWorldPosition(new THREE.Vector3()).y;
  // A pencil skirt (Riya) is skinned to both thighs, so knees far apart stretch it into a bell. While she dances, a
  // thigh swung out past about 12° is eased back toward the body (the rest of the swing at a third), and the foot keeps
  // its angle to the floor.
  // A Riya file opened by the shots harness gets the same studio outfit, so it can be checked frame by frame.
  const outfit = (licensed || /riya/i.test(url)) && location.pathname.startsWith("/nova-studio") &&
    new URLSearchParams(location.search).get("outfit") !== "skirt" ? studioShorts(vrm) : null;
  // Riya's pencil skirt: knees kept nearer together in wide dance steps.
  const skirt = (Boolean(licensed) && choice === "riya") || /riya/i.test(url);
  const outward = (["left", "right"] as const).map((side) => {
    const leg = restAt(`${side}UpperLeg`), root = restAt("hips");
    return leg && root ? Math.sign(leg.x - root.x) || 1 : side === "left" ? 1 : -1;
  });
  const qHips = new THREE.Quaternion(), qShin = new THREE.Quaternion(), qTurn = new THREE.Quaternion();
  const qWorld = new THREE.Quaternion(), qFix = new THREE.Quaternion();
  const kneeAt = new THREE.Vector3(), hipAt = new THREE.Vector3(), thighDir = new THREE.Vector3(), eased = new THREE.Vector3();
  function closeKnees() {
    const pelvis = bone("hips");
    if (!pelvis) return;
    vrm!.humanoid.normalizedHumanBonesRoot.updateMatrixWorld(true);
    pelvis.getWorldQuaternion(qHips);
    (["left", "right"] as const).forEach((side, i) => {
      const thigh = bone(`${side}UpperLeg`), shin = bone(`${side}LowerLeg`), foot = bone(`${side}Foot`);
      if (!thigh || !shin) return;
      thigh.getWorldPosition(hipAt);
      shin.getWorldPosition(kneeAt);
      thighDir.subVectors(kneeAt, hipAt).normalize().applyQuaternion(qFix.copy(qHips).invert());
      const out = thighDir.x * outward[i];
      if (out <= 0.2) return;
      eased.copy(thighDir).setX(outward[i] * (0.2 + (out - 0.2) * 0.35)).normalize();
      qTurn.setFromUnitVectors(thighDir, eased);
      shin.getWorldQuaternion(qShin);
      thigh.quaternion.premultiply(qTurn);
      if (!foot) return;
      // Foot world rotation unchanged: F' = S⁻¹ · W⁻¹ · S · F, with W the same turn in world space.
      qWorld.copy(qHips).multiply(qTurn).multiply(qFix.copy(qHips).invert()).invert();
      foot.quaternion.premultiply(qFix.copy(qShin).invert().multiply(qWorld).multiply(qShin));
    });
  }
  // Hands: save the resting curl so a studio gesture can release it again. Start with a
  // relaxed hand (more toward the little finger), minus whatever bend the model already has.
  for (const side of ["left", "right"] as const) {
    (["Index", "Middle", "Ring", "Little"] as const).forEach((finger, i) => {
      const names = (["Proximal", "Intermediate", "Distal"] as const).map((j) => `${side}${finger}${j}` as VRMHumanBoneName);
      const pts = [restAt(`${side}Hand`), ...names.map(restAt)];
      if (pts.some((p) => !p)) return;
      const p = pts as THREE.Vector3[];
      names.forEach((name, j) => {
        const into = p[j + 1].clone().sub(p[j]).normalize();
        const out = j < 2 ? p[j + 2].clone().sub(p[j + 1]).normalize() : into;
        const has = j < 2 ? into.angleTo(out) : 0;
        const want = [0.26, 0.4, 0.22][j] * [0.75, 0.95, 1.1, 1.25][i];
        const axis = out.clone().cross(down).normalize();
        if (want > has && axis.lengthSq() > 0.5) bone(name)?.quaternion.setFromAxisAngle(axis, want - has);
      });
    });
  }

  // Gaze target: the camera, nudged toward the pointer so she looks at the person.
  const gaze = new THREE.Object3D();
  scene.add(gaze);
  if (vrm.lookAt) vrm.lookAt.target = gaze;
  const pointer = { x: 0, y: 0 };
  let pointerUntil = 0;
  const onPointer = (event: PointerEvent) => {
    pointerUntil = performance.now() + 1350;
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
  // Blinks, gaze, breath, head posture, micro-expressions and weight shifts (lib/novaIdle.ts).
  const life = idleLife();
  let vowel: string = "aa";
  let vowelTarget = 0;
  let nextVowel = 0;
  let clock = 0;
  let drive: Nova3DPerformance | null = null;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  // VRM 0.x models are turned around on load, so their bones' +Z points backward.
  const forward = vrm.meta?.metaVersion === "0" ? -1 : 1;
  let focus = 1;
  let paused = false;
  let fixed: { width: number; height: number } | null = null;
  // Some avatars have no finger bones. Keep their wrist and shoulder cues.
  const fingers = (["left", "right"] as const).flatMap(side => {
    const sign = side === "left" ? 1 : -1;
    const joints = [
      ["ThumbMetacarpal", 0.45, -0.26, -0.34],
      ["ThumbProximal", 0.22, 0.52, -0.28],
      ["ThumbDistal", 0, 0.27, -0.13],
      ["IndexProximal", 0, -0.26, -0.38],
      ["IndexIntermediate", 0, 0, -0.58],
      ["IndexDistal", 0, 0, -0.24],
      ...["Middle", "Ring", "Little"].flatMap(f => [
        [f + "Proximal", 0, 0, -1.15], [f + "Intermediate", 0, 0, -1.45], [f + "Distal", 0, 0, -0.7],
      ] as const),
    ] as const;
    return joints.flatMap(([joint, x, y, z]) => {
      const node = bone((side + joint) as VRMHumanBoneName);
      if (!node) return [];
      const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, sign * y, sign * z));
      return [{ side, node, rest: node.quaternion.clone(), target }];
    });
  });
  let releasing = false;
  let preset: Nova3DCamera = null;

  const resizeObserver = new ResizeObserver(() => fit());
  const visibilityObserver = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    schedule();
  });
  document.addEventListener("visibilitychange", () => schedule());

  function fit() {
    if (!host) return;
    const width = fixed?.width ?? Math.max(1, host.clientWidth);
    const height = fixed?.height ?? Math.max(1, host.clientHeight);
    renderer.setPixelRatio(fixed ? 1 : Math.min(window.devicePixelRatio || 1, size === "strip" ? 2 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    placeCamera();
    renderOnce();
  }

  function placeCamera() {
    // Hero: waist-up portrait. Strip: a wide, low band, so the camera frames only the face.
    floor.visible = size === "studio" || preset === "full";
    // The chat keeps its own page behind Nova; the room belongs to the studio.
    if (place) place.sky.visible = size === "studio";
    if (preset) {
      // Harness views: face close-up, head and shoulders, whole body.
      const view = { face: { y: headY + 0.01, dist: 0.85, look: headY - 0.02, fov: 22 },
        bust: { y: headY - 0.05, dist: 1.7, look: headY - 0.14, fov: 24 },
        full: { y: 0.9, dist: 4.6, look: 0.84, fov: 26 } }[preset];
      camera.fov = view.fov;
      camera.position.set(0, view.y, view.dist);
      camera.lookAt(0, view.look, 0);
    } else if (size === "studio") {
      // Full body while dancing, close-up for lip sync; focus eases between them.
      const far = { y: 0.86, dist: 4.4, look: 0.82 };
      const near = { y: headY + 0.02, dist: 1.9, look: headY - 0.05 };
      const f = focus;
      camera.fov = 26;
      camera.position.set(0, far.y + (near.y - far.y) * f, far.dist + (near.dist - far.dist) * f);
      camera.lookAt(0, far.look + (near.look - far.look) * f, 0);
    } else if (size === "call") {
      camera.fov = 24;
      const dist = Math.max(1.46, .74 / camera.aspect);
      camera.position.set(0, headY + .04, dist);
      camera.lookAt(0, headY - .075, 0);
    } else if (size === "hero") {
      camera.fov = 24;
      camera.position.set(0, headY, 1.5);
      camera.lookAt(0, headY - 0.06, 0);
    } else {
      camera.fov = 13;
      camera.position.set(0, headY + 0.07, 1.15);
      camera.lookAt(0, headY + 0.06, 0);
    }
    camera.updateProjectionMatrix();
  }

  function ease(name: string, target: number, rate: number, dt: number) {
    const now = weights.get(name) ?? 0;
    const next = now + (target - now) * Math.min(1, rate * dt);
    weights.set(name, next);
    vrm!.expressionManager?.setValue(name, next);
  }

  function pose(t: number, dt: number) {
    const still = reduced.matches;
    // Every routine starts from the rest stance, so nothing carries over from the previous one.
    for (const name of LEGS) bone(name)?.quaternion.identity();
    if (hips) { hips.position.copy(hipsRest); hips.quaternion.identity(); }
    // Breath runs 0..1; less a resting third, the chest swings about where it sits relaxed.
    const calm = still ? 0 : 1;
    const br = still ? 0 : life.breath.update(dt, state.emotion === "laugh" ? 1.5 : 1) - 0.3;
    const mood = MOOD[state.emotion];
    const since = (performance.now() - state.gestureAt) / 1000;
    const gesture = state.gesture && since < (state.gesture === "wave" ? 1.9 : 0.9) ? state.gesture : null;
    if (!gesture) state.gesture = null;

    // Expressions.
    for (const name of EXPRESSIONS) ease(name, (mood[name] ?? 0) + (gesture && name === "happy" ? 0.5 : 0), 6, dt);
    // Lids shut fast and open slowly, at uneven intervals, now and then twice or halfway.
    const lids = life.blink.update(dt, !still);
    const blink = state.emotion === "laugh" ? Math.max(0.85, lids[0]) : lids[0];
    vrm!.expressionManager?.setValue("blink", Math.min(1, blink));
    vrm!.expressionManager?.setValue("blinkLeft", gesture === "wink" ? Math.sin(Math.min(1, since / 0.9) * Math.PI) : 0);
    if (state.talking && !still) {
      if (t >= nextVowel) {
        vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)];
        vowelTarget = Math.random() < 0.18 ? 0 : 0.35 + Math.random() * 0.5;
        nextVowel = t + 0.08 + Math.random() * 0.09;
      }
    } else vowelTarget = 0;
    if (drive) {
      // Studio: the mouth follows the music (open = jaw, round = lips forward).
      ease("aa", drive.open * (1 - drive.round), 30, dt);
      ease("ou", drive.open * drive.round, 30, dt);
      for (const v of ["ih", "ee", "oh"]) ease(v, 0, 30, dt);
      const m = drive.mood;
      ease("happy", m === "smile" || m === "laugh" || m === "wink" ? (m === "laugh" ? 1 : 0.6) : drive.dancing ? (drive.routine === "robot" ? 0.1 : 0.45 + 0.1 * Math.sin(drive.beat * Math.PI / 4)) : 0, 8, dt);
      ease("surprised", m === "wow" ? 0.8 : 0, 8, dt);
      ease("angry", m === "focus" ? 0.35 : 0, 8, dt);
      vrm!.expressionManager?.setValue("blinkLeft", m === "wink" ? 1 : !m && drive.dancing && drive.routine === "hearts" && !still ? heartPop(drive.beat).wink : 0);
    } else {
      const open = still ? 0 : state.mouth?.() ?? 0;
      for (const v of VOWELS) ease(v, open > 0 ? (v === "aa" ? open * .8 : 0) : v === vowel ? vowelTarget : 0, 18, dt);
    }
    // Passing micro-expressions while she just stands and listens: brows lift, a warm look, lips part.
    life.micro.update(dt, calm * (drive?.dancing || drive?.mood || state.talking || gesture ? 0 : 1));
    for (const [name, value] of Object.entries(life.micro.face))
      vrm!.expressionManager?.setValue(name, (weights.get(name) ?? 0) + value);

    // Body: arms down from the T-pose. Breath lifts the chest and collarbones; every few seconds the weight goes to
    // the other leg and the trunk turns a little with it, while the face stays on the person.
    const set = (name: VRMHumanBoneName, x: number, y: number, z: number) => bone(name)?.rotation.set(x, y, z);
    const body = life.weight;
    body.update(dt, calm);
    const twist = body.get("twist"), bow = body.get("bow");
    set("spine", bow * 0.3, twist / 3, 0);
    set("chest", bow * 0.4 - 0.008 * br, twist / 3, 0);
    set("upperChest", bow * 0.3 - 0.012 * br, twist / 3, 0);
    const laugh = state.emotion === "laugh" && !still ? Math.abs(Math.sin(t * 9)) * 0.04 : 0;
    const tilt = state.emotion === "think" ? 0.14 : state.emotion === "sad" ? 0.05 : state.emotion === "smile" ? -0.05 : 0;
    const attentive = !still && state.listening && !drive;
    const beat = attentive ? .065 * Math.pow(Math.max(0, Math.sin(t * 2.7)), 5)
      : state.talking && !still ? .024 * Math.sin(4.2*t) : 0;
    const nod = beat + (state.emotion === "sad" ? 0.16 : state.emotion === "wow" ? -0.08 : 0);
    // The head turns a little toward the finger or cursor, the eyes do the rest.
    if (performance.now() > pointerUntil || still) { pointer.x = 0; pointer.y = 0; }
    look.x += (pointer.x - look.x) * Math.min(1, 4 * dt);
    look.y += (pointer.y - look.y) * Math.min(1, 4 * dt);
    // The head settles anew every few seconds and drifts a little between; on a look away it follows the eyes a
    // fifth of the way; it turns back against the trunk's twist.
    const settle = life.posture.update(dt, !still), micro = life.micro.head, away = life.gaze.away ? life.gaze.off : [0, 0];
    const headNod = nod + calm * (settle[0] + 0.013 * drift(t, 0.27, 1)) + micro[0] + 0.15 * away[1] - bow;
    const headTurn = calm * (settle[1] + 0.018 * drift(t, 0.21, 2)) + micro[1] + 0.22 * away[0] - 0.75 * twist;
    const headRoll = tilt + calm * (settle[2] + 0.012 * drift(t, 0.17, 3)) + micro[2];
    set("neck", 0.011 * br + headNod * 0.42 + look.y * 0.06, headTurn * 0.4 + look.x * 0.12, headRoll * 0.42);
    set("head", 0.009 * br + headNod * 0.58 - laugh + look.y * 0.1, headTurn * 0.53 + look.x * 0.2, headRoll * 0.58);
    // Collarbones rise a little with each breath; the arms hang on and settle anew with each shift of weight.
    const rise = 0.017 * br;
    set("leftShoulder", 0, 0, rise + body.get("liftL") + 0.004 * calm * drift(t, 0.12, 51));
    set("rightShoulder", 0, 0, -rise - body.get("liftR") - 0.004 * calm * drift(t, 0.1, 52));
    set("leftUpperArm", 0.05 - body.get("fwdL") + 0.004 * calm * drift(t, 0.1, 53), 0, -1.22 + body.get("outL") - 0.8 * rise);
    set("leftLowerArm", 0, -0.22 - body.get("bendL"), 0);
    set("leftHand", 0, 0, -0.08);
    if (gesture === "wave") {
      const lift = Math.min(1, since / 0.3) * Math.min(1, (1.9 - since) / 0.3);
      set("rightUpperArm", 0.05, 0.7 * lift, (1.22 + 0.8 * rise) * (1 - lift) + 0.55 * lift);
      set("rightLowerArm", 0, 0.2 * (1 - lift), -lift * (2.1 + 0.3 * Math.sin(since * 12)));
      set("rightHand", 0, 0, 0);
    } else {
      set("rightUpperArm", 0.05 - body.get("fwdR") + 0.004 * calm * drift(t, 0.09, 54), 0, 1.22 - body.get("outR") + 0.8 * rise);
      set("rightLowerArm", 0, 0.22 + body.get("bendR"), 0);
      set("rightHand", 0, 0, 0.08);
    }

    const dancing = Boolean(drive?.dancing && !still);
    const heart = dancing && drive?.routine === "hearts" ? heartPop(drive.beat) : null;
    if (heart || releasing) {
      for (const f of fingers) f.node.quaternion.slerpQuaternions(f.rest, f.target, heart?.[f.side] ?? 0);
      releasing = !!heart;
    }
    if (dancing) dance(drive!, dt);
    else idleLegs(t, body.get("shift") / 0.011, calm);
    for (const f of restFix) bone(f.name)?.quaternion.premultiply(f.parent).multiply(f.own);
    if (dancing && skirt && !(size === "studio" && outfit)) closeKnees();
    // Starting, stopping or switching a dance eases over from the pose last shown instead of jumping.
    if (!dancing) motion = "idle";
    if (motion !== shownMotion) { support.reset(); shownMotion = motion; blend = 0; }
    if (blend < 1) blend = Math.min(1, blend + dt / 0.4);
    const w = blend * blend * (3 - 2 * blend);
    BODY.forEach((name, i) => {
      const node = bone(name);
      if (!node) return;
      if (w < 1) node.quaternion.slerpQuaternions(shown[i], node.quaternion, w);
      shown[i].copy(node.quaternion);
    });
    if (hips) {
      if (w < 1) hips.position.lerpVectors(shownHips, hips.position, w);
      if (dancing && soles.length) {
        // Ground the blended pose too, including the first 400 ms after a switch.
        vrm!.humanoid.normalizedHumanBonesRoot.updateMatrixWorld(true);
        let lift = Infinity, contact = 0;
        soles.forEach((f, index) => {
          const height = f.node!.getWorldPosition(f.point).y - f.y;
          if (height < lift) { lift = height; contact = index; }
        });
        if (Number.isFinite(lift)) {
          hips.position.y -= lift;
          if (blend === 1 && isMocap(motion)) hips.position.add(support.update(contact, soles[contact].point, dt));
        }
      }
      shownHips.copy(hips.position);
    }

    // Gaze: at the person, drifting toward the pointer; when thinking she glances up and aside.
    const think = state.emotion === "think";
    // Eyes hop between the person's eyes and mouth and now and then look away (lib/novaIdle.ts): offsets to her
    // left (+X, she faces +Z) and down, at the person's distance.
    const distance = Math.hypot(camera.position.z, camera.position.y - headY);
    life.gaze.dist = distance;
    const eyes = life.gaze.update(dt, !still && !think, state.talking);
    gaze.position.set(
      camera.position.x + (think ? 0.35 : look.x * 0.25 + distance * Math.tan(eyes[0])),
      camera.position.y + (think ? 0.3 : -look.y * 0.18 - distance * Math.tan(eyes[1])),
      camera.position.z,
    );
    if (dancing && head) {
      // A dancer looks where the head goes; eyes locked on the camera from a bowed or turned head read as a stare.
      vrm!.humanoid.normalizedHumanBonesRoot.updateMatrixWorld(true);
      head.getWorldPosition(tmp);
      head.getWorldDirection(tmp2);
      gaze.position.lerp(tmp.addScaledVector(tmp2, 1.5 * forward), 0.7);
    }
  }

  const hips = bone("hips");
  const hipsRest = hips ? hips.position.clone() : new THREE.Vector3();
  const BODY: VRMHumanBoneName[] = ["hips", "spine", "chest", "upperChest", "neck", "head", ...LEGS, "leftToes", "rightToes",
    "leftShoulder", "rightShoulder", "leftUpperArm", "rightUpperArm", "leftLowerArm", "rightLowerArm", "leftHand", "rightHand"];
  const shown = BODY.map(() => new THREE.Quaternion()), shownHips = hipsRest.clone();
  let motion = "idle", shownMotion = "idle", blend = 1;
  /** Standing is never perfectly still: w (-1..1) is how far the weight is on one leg; the hips wander a little too. */
  function idleLegs(t: number, w: number, calm: number) {
    if (hips) {
      hips.position.set(hipsRest.x + 0.014 * w + 0.0022 * calm * drift(t, 0.08, 61), hipsRest.y - 0.003 * Math.abs(w), hipsRest.z + 0.002 * calm * drift(t, 0.07, 62));
      hips.rotation.set(0.0035 * calm * drift(t, 0.11, 41), 0.03 * w + 0.006 * calm * drift(t, 0.07, 42), 0.025 * w + 0.004 * calm * drift(t, 0.09, 43));
    }
    // Legs counter the hip roll so the feet stay put; the unloaded knee softens.
    const set = (name: VRMHumanBoneName, x: number, y: number, z: number) => bone(name)?.rotation.set(x, y, z);
    set("leftUpperLeg", -0.04 * Math.max(0, -w), 0, -0.025 * w - 0.012 * w);
    set("rightUpperLeg", -0.04 * Math.max(0, w), 0, -0.025 * w - 0.012 * w);
    set("leftLowerLeg", 0.08 * Math.max(0, -w), 0, 0);
    set("rightLowerLeg", 0.08 * Math.max(0, w), 0, 0);
    set("leftFoot", -0.04 * Math.max(0, -w), 0, 0.025 * w);
    set("rightFoot", -0.04 * Math.max(0, w), 0, 0.025 * w);
    // The spine leans back over the hips so the head stays level.
    const spine = bone("spine");
    if (spine) spine.rotation.z -= 0.03 * w;
  }

  /** Two routines from the old studio: «Кач» (groove: knees, hips, alternating shoulders) and «Волна» (arms up). */
  const clips = new Map<MocapName, MocapClip>();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

  /**
   * Plays a recorded dance in time with the studio beat: one studio beat = one beat of the original music. Music far
   * from the dance's own tempo gets half or double time, so the dancer never moves at more than 1.4x or under 0.7x.
   */
  function mocap(name: MocapName, beat: number, bpm?: number): boolean {
    const clip = clips.get(name);
    if (!clip) {
      void loadMocap(name).then((c) => { clips.set(name, c); schedule(); }).catch(() => undefined);
      return false;
    }
    let ratio = (bpm ?? clip.bpm) / clip.bpm;
    for (; ratio > 1.42; ratio /= 2) beat /= 2;
    for (; ratio < 0.7; ratio *= 2) beat *= 2;
    const f = ((beat * 60 / clip.bpm) * clip.fps) % clip.frames;
    const i = Math.floor(f), k = (i + 1) % clip.frames, w = f - i;
    const n = clip.bones.length;
    for (let j = 0; j < n; j++) {
      const node = bone(clip.bones[j]);
      if (!node) continue;
      const a = (i * n + j) * 4, b = (k * n + j) * 4;
      qa.set(clip.q[a] / 32767, clip.q[a + 1] / 32767, clip.q[a + 2] / 32767, clip.q[a + 3] / 32767).normalize();
      qb.set(clip.q[b] / 32767, clip.q[b + 1] / 32767, clip.q[b + 2] / 32767, clip.q[b + 3] / 32767).normalize();
      node.quaternion.slerpQuaternions(qa, qb, w);
    }
    if (hips) {
      const a = i * 3, b = k * 3, lerp = (o: number) => travel * (clip.t[a + o] + (clip.t[b + o] - clip.t[a + o]) * w) / 10000;
      // Travelling steps stay on stage: wide excursions across the floor are eased in, small sways pass unchanged.
      const stage = (v: number) => 0.4 * Math.tanh(v / 0.4);
      hips.position.set(hipsRest.x + stage(lerp(0)), hipsRest.y + lerp(1), hipsRest.z + stage(lerp(2)));
    }
    return true;
  }

  function dance(d: Nova3DPerformance, dt: number) {
    motion = d.routine;
    if (d.routine === "robot") { robot(d.beat); return; }
    if (isMocap(d.routine)) { if (mocap(d.routine, d.beat, d.bpm)) return; motion = "loading"; }
    const set = (name: VRMHumanBoneName, x: number, y: number, z: number) => bone(name)?.rotation.set(x, y, z);
    if (d.routine === "hearts") {
      const h = heartPop(d.beat);
      const roll = -0.067 * h.sway;
      const shift = 0.052 * h.sway;
      const bend = 0.16 + 0.09 * h.dip;
      if (hips) {
        hips.position.set(hipsRest.x + shift, hipsRest.y, hipsRest.z);
        hips.rotation.set(0, 0.085 * h.turn, roll);
      }
      set("spine", 0.02, -0.055 * h.turn, -roll * 0.7);
      set("chest", 0.01, -0.09 * h.turn, -roll);
      set("head", 0.035 * h.dip, 0.05 * h.turn, 0.11 * (h.right - h.left) - 0.06 * h.turn);
      for (const side of ["left", "right"] as const) {
        const sign = side === "left" ? 1 : -1;
        const k = bend - sign * 0.042 * h.sway;
        const lean = sign * 0.065 - shift / 0.84;
        set(`${side}UpperLeg`, -k, -0.085 * h.turn, lean - roll);
        set(`${side}LowerLeg`, 2 * k, 0, 0);
        set(`${side}Foot`, -k, 0, -lean);
        const lift = h[side];
        set(`${side}UpperArm`, -0.12 - 0.72 * lift, 0, sign * (-1.35 + 0.1 * lift + 0.045 * h.turn));
        set(`${side}LowerArm`, 0, -sign * (0.32 + 1.72 * lift + 0.08 * h.dip), -sign * 0.05 * lift);
        set(`${side}Hand`, 0.6 * lift, -sign * 0.26 * lift, sign * (0.12 * h.sway - 0.16 * lift));
      }
      return;
    }
    const a = d.beat * Math.PI;
    const sway = Math.sin(a / 2);
    const bounce = (1 - Math.cos(2 * a)) / 2;
    // Knee bounce keeps the feet planted: thigh forward, knee back, foot level.
    const k = 0.18 + 0.22 * bounce;
    set("leftUpperLeg", -k, 0, 0.02); set("rightUpperLeg", -k, 0, -0.02);
    set("leftLowerLeg", 2 * k, 0, 0); set("rightLowerLeg", 2 * k, 0, 0);
    set("leftFoot", -k, 0, 0); set("rightFoot", -k, 0, 0);
    if (hips) {
      hips.position.set(hipsRest.x + 0.035 * sway, hipsRest.y - 0.42 * (1 - Math.cos(k)) * 2.2, hipsRest.z);
      hips.rotation.set(0, 0.12 * sway, -0.05 * sway);
    }
    set("spine", 0.04 * bounce, -0.08 * sway, 0.06 * sway);
    set("chest", 0, -0.04 * sway, 0.03 * sway);
    set("head", -0.06 * bounce + 0.04, 0.1 * sway, -0.06 * sway);
    if (d.routine === "wave") {
      // Both arms overhead, swaying like a crowd at a concert.
      const l = 1.9 + 0.35 * Math.sin(a + 0.4), r = 1.9 + 0.35 * Math.sin(a - 0.4);
      set("leftUpperArm", 0, 0, l); set("rightUpperArm", 0, 0, -r);
      set("leftLowerArm", 0, 0, 0.25 * Math.sin(a)); set("rightLowerArm", 0, 0, -0.25 * Math.sin(a));
    } else {
      // Alternating shoulders, bent elbows on the beat.
      const lead = (1 + sway) / 2;
      set("leftUpperArm", 0, 0.35, -1.25 + 0.4 * lead * bounce);
      set("rightUpperArm", 0, -0.35, 1.25 - 0.4 * (1 - lead) * bounce);
      set("leftLowerArm", 0, -1.4 - 0.4 * bounce, 0); set("rightLowerArm", 0, 1.4 + 0.4 * bounce, 0);
    }
    void dt;
  }

  /**
   * «Робот»: our own popping routine on a 16-count loop. Each count snaps into a pose in the first fifth of the
   * beat and freezes (a «hit» with a tiny shake), counts 12-15 are a fluid arm wave for contrast.
   */
  function robot(beat: number) {
    const count = Math.floor(beat) % 16;
    const p = beat - Math.floor(beat);
    const from = ROBOT_POSES[(count + 15) % 16], to = ROBOT_POSES[count];
    const snap = p < 0.2 ? backOut(p / 0.2) : 1;
    const hit = p < 0.35 ? Math.sin(p * 90) * (0.35 - p) * 0.05 : 0;
    for (const name of ROBOT_BONES) {
      const a = from[name] ?? ZERO, b = to[name] ?? ZERO;
      bone(name)?.rotation.set(a[0] + (b[0] - a[0]) * snap, a[1] + (b[1] - a[1]) * snap, a[2] + (b[2] - a[2]) * snap);
    }
    const chest = bone("chest");
    if (chest) chest.rotation.x += hit;
    if (count >= 12) {
      // Arm wave: the ripple travels shoulder → elbow → wrist → other wrist → elbow → shoulder.
      const phase = ((count - 12) + p) / 4 * Math.PI * 2;
      const ripple = (lag: number) => 0.45 * Math.sin(phase * 2 - lag);
      bone("leftUpperArm")?.rotation.set(0, 0, 0.0 + ripple(0) * 0.5);
      bone("leftLowerArm")?.rotation.set(0, 0, ripple(0.9));
      bone("leftHand")?.rotation.set(0, 0, ripple(1.8));
      bone("rightHand")?.rotation.set(0, 0, ripple(2.7));
      bone("rightLowerArm")?.rotation.set(0, 0, ripple(3.6));
      bone("rightUpperArm")?.rotation.set(0, 0, ripple(4.5) * 0.5);
    }
    if (hips) {
      const drop = to.drop?.[1] ?? 0, before = from.drop?.[1] ?? 0;
      hips.position.set(hipsRest.x + (to.drop?.[0] ?? 0) * snap, hipsRest.y - (before + (drop - before) * snap), hipsRest.z);
      hips.rotation.set(0, 0, 0);
    }
  }

  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    if (size === "studio" && !preset) {
      const target = !drive || drive.routine === "portrait" || !drive.dancing ? 1 : 0;
      if (Math.abs(target - focus) > 0.001) { focus += (target - focus) * Math.min(1, dt * 3); placeCamera(); }
    }
    pose(clock, dt);
    vrm!.update(dt);
    renderer.render(scene, camera);
    drawn();
    schedule();
  }

  // The first frame uploads every texture to the GPU, the likeliest moment for a weak phone to give up. A few seconds
  // after it the load counts as finished (lib/nova3dDevice.ts).
  let settled = false;
  function drawn() {
    if (settled) return;
    settled = true;
    window.setTimeout(() => markNova3dLoading(false), 3000);
  }

  function schedule() {
    const running = !paused && host && visible && document.visibilityState === "visible" && (!reduced.matches || state.gesture || drive?.mood);
    if (running && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    if (!running && frame) { cancelAnimationFrame(frame); frame = 0; }
  }

  function renderOnce() {
    if (!host) return;
    pose(clock, 1);
    vrm!.update(1 / 30);
    renderer.render(scene, camera);
    drawn();
  }

  const shots: Nova3DShots = {
    model: url,
    pause() { paused = true; schedule(); },
    resize(next) { fixed = next; fit(); },
    camera(next) { preset = next; placeCamera(); },
    background(color) { renderer.setClearColor(color ?? 0x000000, color === null ? 0 : 1); },
    step(t, dt) {
      clock = t;
      pose(t, dt);
      vrm!.update(dt);
    },
    frame(t, dt, type = "image/png", quality) {
      clock = t;
      pose(t, dt);
      vrm!.update(dt);
      renderer.render(scene, camera);
      return canvas.toDataURL(type, quality);
    },
    tempo: mocapTempo,
  };
  const api: Nova3DScene = {
    attach(next, nextSize) {
      if (host) { resizeObserver.unobserve(host); visibilityObserver.unobserve(host); }
      host = next;
      size = nextSize;
      outfit?.(size === "studio");
      state.gesture = null;
      visible = true;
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
      state.mouth = next.mouth;
      state.listening = next.listening;
      if (reduced.matches) renderOnce();
    },
    perform(next) {
      drive = next;
      schedule();
    },
    gesture(kind) {
      state.gesture = kind;
      state.gestureAt = performance.now();
      schedule();
    },
    room,
    onLost(listener) {
      lost.add(listener);
      return () => { lost.delete(listener); };
    },
  };
  if (dev().__novaShots) {
    api.shots = shots;
    dev().__novaScene = api;
  }
  return api;
}
