import { encounter } from "@/lib/world/wildlife";
import * as THREE from "three";
import { SLIME_SPECIES, creatureId } from "@/lib/trailJournal";
import { biomeFor, trailTraits, isFreeAt, mulberry32, type Spot } from "@/lib/trailScene";
import * as textures from "./trailTextures";
import { hitArea, type Bursts } from "./trailProps";
import type { Held } from "./trailItems";
import { disposeScene, matrixAt, merge, nearTiers, part, place, type Kit } from "./trailWorld";

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/** Turns an angle towards a wanted one by the shortest way. */
export function turnTo(current: number, wanted: number, amount: number): number {
  let delta = (wanted - current) % TAU;
  if (delta > Math.PI) delta -= TAU;
  if (delta < -Math.PI) delta += TAU;
  return current + delta * clamp01(amount);
}

/** A flat soft shadow for things that do not cast a real one. */
export function blobShadow(texture: THREE.Texture, radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  return mesh;
}

// ---------------------------------------------------------------------------------------------------------------------
// The hero

export type Look = "man" | "woman" | "other";
export type HeroPose = { walk: number; jump: number; crouch: number; wave: number; lift: number };
/** What the hero holds and wears (built by components/trail/trailItems.ts). */
export type HeroLoadout = {
  hand: Held | null;
  hat: { object: THREE.Object3D; coversHair: boolean } | null;
  top: { color: string; details: THREE.Object3D | null } | null;
};
export type HeroRig = { group: THREE.Group; hit: THREE.Mesh; animate: (dt: number, time: number, pose: HeroPose) => void; equip: (next: HeroLoadout) => void };

/** How far the arm with something in the hand is raised to the front. */
const CARRY_RAISE = 0.5;

/** A friendly little traveller: limbs on pivots so it can walk, crouch, jump and wave. Faces +z. */
export function buildHero(look: Look, blob: THREE.Texture | null): HeroRig {
  const skin = "#f2c9a0";
  const shirt = look === "woman" ? "#b05cd6" : look === "other" ? "#1fb5a3" : "#3f6fd8";
  const pants = look === "woman" ? "#33406a" : "#2c3550";
  const hairColor = look === "woman" ? "#4a2a2a" : "#33261f";
  const lambert = (color: string) => new THREE.MeshLambertMaterial({ color });
  const skinMaterial = lambert(skin);
  const shirtMaterial = lambert(shirt);
  const pantsMaterial = lambert(pants);
  const hairMaterial = lambert(hairColor);
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const add = (mesh: THREE.Object3D, parent: THREE.Object3D = body) => {
    mesh.traverse((child) => { if ((child as THREE.Mesh).isMesh) (child as THREE.Mesh).castShadow = true; });
    parent.add(mesh);
    return mesh;
  };

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 6, 14), shirtMaterial);
  torso.position.y = 0.64;
  torso.scale.set(1.05, 1, 0.86);
  add(torso);
  const head = new THREE.Group();
  head.position.y = 1.0;
  body.add(head);
  // What a hat on the head hides.
  const hairParts: THREE.Object3D[] = [];
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 18), skinMaterial);
  add(skull, head);
  const eyeMaterial = new THREE.MeshBasicMaterial({ color: "#1d1a2a" });
  const eyeGeometry = new THREE.SphereGeometry(0.03, 8, 6);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eye.position.set(side * 0.068, 0.025, 0.162);
    eye.scale.set(1, 1.25, 0.6);
    head.add(eye);
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), new THREE.MeshBasicMaterial({ color: "#ff9d9d", transparent: true, opacity: 0.55 }));
    cheek.position.set(side * 0.11, -0.03, 0.15);
    cheek.rotation.y = side * 0.55;
    head.add(cheek);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 6, 14, Math.PI), new THREE.MeshBasicMaterial({ color: "#8a4a3a" }));
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.045, 0.172);
  head.add(smile);

  if (look === "other") {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.205, 22, 14, 0, TAU, 0, Math.PI * 0.58), lambert("#f5b83d"));
    cap.position.y = 0.0;
    cap.rotation.x = -0.18;
    add(cap, head);
    hairParts.push(cap);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 26), lambert("#e39a1d"));
    rim.rotation.x = Math.PI / 2 - 0.18;
    rim.position.set(0, 0.075, -0.012);
    add(rim, head);
    hairParts.push(rim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), lambert("#fff2c8"));
    pom.position.set(0, 0.215, -0.03);
    add(pom, head);
    hairParts.push(pom);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 14, 0, TAU, 0, Math.PI * 0.56), hairMaterial);
    hair.rotation.x = -0.5;
    hair.position.y = 0.012;
    add(hair, head);
    hairParts.push(hair);
    if (look === "woman") {
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), hairMaterial);
      tail.position.set(0, -0.04, -0.2);
      tail.scale.set(0.9, 1.8, 0.9);
      add(tail, head);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12), lambert("#ff8ac2"));
      tie.position.set(0, 0.06, -0.18);
      add(tie, head);
    } else {
      const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), hairMaterial);
      fringe.position.set(0.05, 0.145, 0.1);
      fringe.scale.set(1.2, 0.7, 1);
      add(fringe, head);
      hairParts.push(fringe);
    }
  }

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.31, 0.14), lambert("#e08a2e"));
  pack.position.set(0, 0.65, -0.215);
  add(pack);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.15), lambert("#f1a548"));
  flap.position.set(0, 0.78, -0.215);
  add(flap);

  const limb = (x: number, y: number, radius: number, length: number, material: THREE.Material, endColor: THREE.Material, endRadius: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), material);
    mesh.position.y = -(length / 2 + radius * 0.6);
    const end = new THREE.Mesh(new THREE.SphereGeometry(endRadius, 10, 8), endColor);
    end.position.y = -(length + radius * 1.3);
    add(mesh, pivot);
    add(end, pivot);
    body.add(pivot);
    return pivot;
  };
  const armL = limb(-0.22, 0.8, 0.052, 0.18, shirtMaterial, skinMaterial, 0.058);
  const armR = limb(0.22, 0.8, 0.052, 0.18, shirtMaterial, skinMaterial, 0.058);
  const shoe = lambert(look === "woman" ? "#ffd3ea" : "#f3efe6");
  const legL = limb(-0.085, 0.4, 0.075, 0.15, pantsMaterial, shoe, 0.085);
  const legR = limb(0.085, 0.4, 0.075, 0.15, pantsMaterial, shoe, 0.085);
  for (const leg of [legL, legR]) (leg.children[1] as THREE.Mesh).scale.set(1, 0.7, 1.5);
  for (const leg of [legL, legR]) (leg.children[1] as THREE.Mesh).position.z = 0.03;

  // Where things are held and worn. The item in the hand lives on the arm, so it swings with it.
  const handAnchor = new THREE.Group();
  handAnchor.position.set(0, -0.2476, 0);
  armL.add(handAnchor);
  const hatAnchor = new THREE.Group();
  head.add(hatAnchor);
  const topAnchor = new THREE.Group();
  body.add(topAnchor);
  let heldObject: THREE.Object3D | null = null;
  let hatObject: THREE.Object3D | null = null;
  let detailsObject: THREE.Object3D | null = null;
  let carrying = false;
  let carry = 0;
  const drop = (object: THREE.Object3D | null) => {
    if (!object) return;
    object.parent?.remove(object);
    disposeScene(object);
  };

  const hit = hitArea(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 10), { kind: "hero" });
  hit.position.y = 0.65;
  group.add(hit);

  let blobMesh: THREE.Mesh | null = null;
  if (blob) {
    blobMesh = blobShadow(blob, 0.55);
    group.add(blobMesh);
  }

  let phase = 0;
  return {
    group,
    hit,
    equip(next) {
      drop(heldObject);
      heldObject = null;
      if (next.hand) {
        const { object, hold } = next.hand;
        handAnchor.position.set(hold.x ?? 0, -0.2476 + (hold.y ?? 0), hold.z ?? 0);
        handAnchor.rotation.set((hold.handTilt ?? hold.tilt) + CARRY_RAISE, 0, hold.roll ?? 0);
        object.rotation.y = hold.spin ?? 0;
        add(object, handAnchor);
        heldObject = object;
      }
      carrying = next.hand !== null;
      drop(hatObject);
      hatObject = null;
      if (next.hat) {
        add(next.hat.object, hatAnchor);
        hatObject = next.hat.object;
      }
      // The «other» hero's own knitted cap is a hat too: any hat from the backpack replaces it (else the two merge).
      for (const part of hairParts) part.visible = !(next.hat && (next.hat.coversHair || look === "other"));
      drop(detailsObject);
      detailsObject = null;
      shirtMaterial.color.set(next.top?.color ?? shirt);
      if (next.top?.details) {
        add(next.top.details, topAnchor);
        detailsObject = next.top.details;
      }
    },
    animate(dt, time, pose) {
      const w = pose.walk;
      phase += dt * 15 * w;
      carry += ((carrying ? 1 : 0) - carry) * Math.min(1, dt * 8);
      const swing = Math.sin(phase) * 0.78 * w;
      const idleSway = Math.sin(time * 1.7) * 0.04 * (1 - w);
      let legLx = swing;
      let legRx = -swing;
      let armLx = -swing * 0.95 + idleSway - CARRY_RAISE * carry;
      let armRx = swing * 0.95 - idleSway;
      let armRz = 0;
      const jump = pose.jump;
      const crouch = pose.crouch;
      legLx = lerp(legLx, 0.5, crouch);
      legRx = lerp(legRx, 0.5, crouch);
      armLx = lerp(armLx, 0.7, crouch);
      armRx = lerp(armRx, 0.7, crouch);
      legLx = lerp(legLx, -0.55, jump);
      legRx = lerp(legRx, 0.35, jump);
      armLx = lerp(armLx, -2.7, jump);
      armRx = lerp(armRx, -2.7, jump);
      if (pose.wave > 0) {
        armRx = lerp(armRx, 0, pose.wave);
        armRz = pose.wave * (Math.PI * 0.78 + Math.sin(time * 11) * 0.22);
      }
      legL.rotation.x = legLx;
      legR.rotation.x = legRx;
      armL.rotation.x = armLx;
      armR.rotation.x = armRx;
      armR.rotation.z = armRz;
      const bob = Math.abs(Math.sin(phase)) * 0.05 * w;
      const breathe = Math.sin(time * 2.1) * 0.012 * (1 - w);
      body.position.y = bob - crouch * 0.1;
      body.scale.set(1 + crouch * 0.06, 1 + breathe - crouch * 0.1 + jump * 0.07, 1 + crouch * 0.06);
      body.rotation.z = Math.sin(phase) * 0.05 * w;
      head.rotation.z = Math.sin(phase * 0.5) * 0.04 * w + Math.sin(time * 0.8) * 0.03 * (1 - w);
      if (blobMesh) {
        blobMesh.position.y = 0.04 - pose.lift;
        blobMesh.scale.setScalar(Math.max(0.35, 1 - pose.lift * 0.25));
      }
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Nova: the assistant floats beside the hero

export type Nova = { ready: boolean };

/** A round holographic badge with Nova's portrait and an AI mark, drawn on a canvas. */
function novaBadge(image: HTMLImageElement | null): THREE.CanvasTexture {
  return textures.canvasTexture(256, 256, (c, w) => {
    const r = w / 2;
    const halo = c.createRadialGradient(r, r, r * 0.55, r, r, r);
    halo.addColorStop(0, "rgba(140,160,255,0.55)");
    halo.addColorStop(1, "rgba(140,160,255,0)");
    c.fillStyle = halo;
    c.fillRect(0, 0, w, w);
    const body = c.createLinearGradient(0, 0, w, w);
    body.addColorStop(0, "#3a4cc9");
    body.addColorStop(1, "#8a5cff");
    c.fillStyle = body;
    c.beginPath();
    c.arc(r, r, r * 0.78, 0, TAU);
    c.fill();
    if (image) {
      c.save();
      c.beginPath();
      c.arc(r, r, r * 0.74, 0, TAU);
      c.clip();
      const size = r * 1.5;
      c.drawImage(image, 40, 24, 720, 720, r - size / 2, r - size / 2 + 6, size, size);
      c.restore();
    }
    const ring = c.createLinearGradient(0, 0, w, w);
    ring.addColorStop(0, "#9fe7ff");
    ring.addColorStop(0.5, "#ffffff");
    ring.addColorStop(1, "#ffd27a");
    c.strokeStyle = ring;
    c.lineWidth = 9;
    c.beginPath();
    c.arc(r, r, r * 0.78, 0, TAU);
    c.stroke();
    // «AI» mark: the assistant is always shown as an AI.
    c.fillStyle = "#1b1f4d";
    const pillW = 70;
    const pillH = 38;
    const px = r + r * 0.34;
    const py = r + r * 0.5;
    c.beginPath();
    if (typeof c.roundRect === "function") c.roundRect(px - pillW / 2, py - pillH / 2, pillW, pillH, 19);
    else c.rect(px - pillW / 2, py - pillH / 2, pillW, pillH);
    c.fill();
    c.strokeStyle = "#ffffff";
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = "#ffffff";
    c.font = "900 24px system-ui, -apple-system, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("AI", px, py + 1);
  });
}

export function buildNova(kit: Kit, pickables: THREE.Object3D[], imageUrl: string): Nova {
  const material = new THREE.SpriteMaterial({ map: novaBadge(null), transparent: true, depthWrite: false, fog: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(0.95);
  sprite.userData.pick = { kind: "nova" };
  sprite.position.set(0, -50, 0);
  kit.scene.add(sprite);
  pickables.push(sprite);
  const nova: Nova = { ready: false };
  const image = new Image();
  image.onload = () => {
    const previous = material.map;
    material.map = novaBadge(image);
    material.needsUpdate = true;
    previous?.dispose();
    nova.ready = true;
  };
  image.src = imageUrl;
  const wanted = new THREE.Vector3();
  const right = new THREE.Vector3();
  let placed = false;
  kit.updaters.push((dt, time, frame) => {
    right.set(1, 0, 0).applyQuaternion(frame.camera.quaternion);
    right.y = 0;
    right.normalize();
    wanted.copy(frame.hero).addScaledVector(right, 1.0);
    wanted.y += 1.55 + Math.sin(time * 2.3) * 0.07;
    if (!placed) {
      sprite.position.copy(wanted);
      placed = true;
    } else {
      sprite.position.lerp(wanted, 1 - Math.exp(-dt * 3.2));
    }
    material.rotation = Math.sin(time * 1.6) * 0.06;
  });
  return nova;
}

// ---------------------------------------------------------------------------------------------------------------------
// Slimes: cute ornaments that wander on their terrace


export function slimeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(0.34, 28, 18);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i += 1) {
    const y = positions.getY(i);
    positions.setY(i, y < 0 ? y * 0.12 : y * 0.9);
    if (y < 0) {
      positions.setX(i, positions.getX(i) * (1 + y * 0.35));
      positions.setZ(i, positions.getZ(i) * (1 + y * 0.35));
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

export type Slimes = {
  /** The model of every slime (for the fog of discovery). */
  roots: THREE.Object3D[];
  /** One slime of (or nearest to) this terrace carries the person's obstacle: gloomy with a label, or cleared with hearts. */
  carryObstacle: (tier: number, label: string, beaten: boolean, fresh: boolean, at?: Spot | null) => void;
  /** A monster of a real task stands by its stone with hearts over it: `left` is how many hearts are left to win (1..3). */
  spawnTask: (tier: number, at: Spot, taskId: string, left: number) => void;
  /** The tamed companion (a creature id of lib/trailJournal.ts) walks after the hero. */
  spawnCompanion: (tier: number, at: Spot, creature: string) => void;
  /** The hearts over the monster of a task change (small steps ticked). */
  setLeft: (taskId: string, left: number) => void;
  /** The task a monster stands for (null for ornaments). */
  taskOf: (id: number) => string | null;
  /** The kind of each slime (lib/trailJournal.ts), in the order of `roots`. */
  kinds: string[];
  /** The slime reacts to a tap: it wakes, hops and sends hearts up. */
  poke: (id: number) => void;
  /** Where a slime is now, for the hero to look at it. */
  position: (id: number) => THREE.Vector3 | null;
};

function obstacleLabel(text: string, beaten: boolean): THREE.CanvasTexture {
  return textures.canvasTexture(512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.roundRect(8, 14, w - 16, h - 28, 34);
    c.fillStyle = beaten ? "rgba(232,250,236,0.96)" : "rgba(236,238,250,0.96)";
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = beaten ? "#3fae6a" : "#8a93c4";
    if (!beaten) c.setLineDash([16, 10]);
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = beaten ? "#1f6b3f" : "#3a3f78";
    c.font = "900 38px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.fillText(text, w / 2, h / 2 + 2, w - 56);
  });
}

const biomeByKey = (key: string) => [0, 1, 2, 3].map((tier) => biomeFor(tier, false)).concat(biomeFor(0, true)).find((biome) => biome.key === key);

/** The hearts over a monster of a task: red ones are what is left to win. Cached by count. */
const heartBars = new Map<number, THREE.CanvasTexture>();
function heartBar(left: number): THREE.CanvasTexture {
  let texture = heartBars.get(left);
  if (!texture) {
    texture = textures.canvasTexture(192, 56, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "900 40px system-ui, -apple-system, 'Segoe UI', sans-serif";
      for (let i = 0; i < 3; i += 1) {
        c.fillStyle = i < left ? "#ff4d6d" : "rgba(255,255,255,0.55)";
        c.strokeStyle = "rgba(60,30,60,0.55)";
        c.lineWidth = 4;
        c.strokeText("♥", w / 2 + (i - 1) * 54, h / 2 + 2);
        c.fillText("♥", w / 2 + (i - 1) * 54, h / 2 + 2);
      }
    });
    heartBars.set(left, texture);
  }
  return texture;
}

export function buildSlimes(kit: Kit, pickables: THREE.Object3D[], bursts: Bursts, blob: THREE.Texture | null, owner = ""): Slimes {
  const { layout, quality } = kit;
  const bodyGeometry = slimeGeometry();
  const eyeGeometry = new THREE.SphereGeometry(0.07, 12, 10);
  const pupilGeometry = new THREE.SphereGeometry(0.038, 10, 8);
  const lidGeometry = new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI);
  const mouthGeometry = new THREE.TorusGeometry(0.045, 0.011, 6, 12, Math.PI);
  const cheekGeometry = new THREE.CircleGeometry(0.04, 10);
  const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const dark = new THREE.MeshBasicMaterial({ color: "#1d1a2a" });
  const blush = new THREE.MeshBasicMaterial({ color: "#ff8fb3", transparent: true, opacity: 0.6 });
  const shine = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5 });
  const heartTexture = textures.heartTexture();
  const zTexture = textures.zTexture();

  type Slime = {
    id: number; kind: string; tier: number; home: Spot; x: number; z: number; group: THREE.Group; body: THREE.Group; open: THREE.Group; closed: THREE.Group;
    sleeping: boolean; awake: number; state: "idle" | "hop"; from: Spot; to: Spot; hopT: number; wait: number; yaw: number; poke: number; zs: THREE.Sprite[]; rng: () => number; color: THREE.Color; material: THREE.MeshStandardMaterial;
    /** The tamed companion: walks after the hero instead of wandering. */
    follow?: boolean;
    /** A monster of a task: the hearts above it. */
    bar?: THREE.Sprite;
  };
  const slimes: Slime[] = [];
  const hearts: Array<{ sprite: THREE.Sprite; age: number; vx: number }> = [];
  for (let i = 0; i < 10; i += 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTexture, transparent: true, opacity: 0, depthWrite: false }));
    sprite.scale.setScalar(0.3);
    sprite.visible = false;
    kit.scene.add(sprite);
    hearts.push({ sprite, age: 9, vx: 0 });
  }
  let heartCursor = 0;
  const sendHearts = (x: number, y: number, z: number, count: number) => {
    for (let i = 0; i < count; i += 1) {
      const heart = hearts[heartCursor];
      heartCursor = (heartCursor + 1) % hearts.length;
      heart.age = -i * 0.12;
      heart.vx = (Math.random() - 0.5) * 0.5;
      heart.sprite.position.set(x + (Math.random() - 0.5) * 0.2, y, z);
      heart.sprite.visible = true;
    }
  };

  const wanderTarget = (slime: Slime): Spot | null => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const angle = slime.rng() * TAU;
      const distance = 0.5 + slime.rng() * 1.1;
      const x = slime.home.x + Math.cos(angle) * distance;
      const z = slime.home.z + Math.sin(angle) * distance;
      if (!isFreeAt(layout, slime.tier, x, z, 0.38, { edge: 0.8, pathGap: 0.35 })) continue;
      if (kit.blockers[slime.tier].some((circle) => Math.hypot(circle.x - x, circle.z - z) < circle.r + 0.4)) continue;
      return { x, z };
    }
    return null;
  };

  let nextId = 0;
  const taskIds = new Map<number, string>();
  // A tall mountain keeps its slimes near the person's step: every slime is a handful of meshes.
  const slimeTiers = new Set(nearTiers(kit, quality.tier === "low" ? 5 : quality.tier === "mid" ? 8 : 10, true));
  /** One slime: the models of the ornaments, of the monsters of the tasks and of the companion are all made here. `forced` gives a kind (companion). */
  const spawn = (tier: number, seed: string, spot: Spot, forced?: { species: string; place: string }): Slime => {
    const l = layout.tiers[tier];
    const biome = biomeFor(tier, l.tier.summit);
    const sleeping = biome.key === "crystal" && !forced;
    const id = nextId;
    nextId += 1;
    const rng = mulberry32(7000 + id * 13);
    const traits = trailTraits(owner, seed);
    const kindBiome = forced ? biomeByKey(forced.place) ?? biome : biome;
    const color = new THREE.Color(kindBiome.slime[Math.floor(traits.hue * kindBiome.slime.length)]);
    const species = forced ? Math.max(0, SLIME_SPECIES.indexOf(forced.species as (typeof SLIME_SPECIES)[number])) : traits.species;
    const feature = (["sprout", "horns", "ears"] as const)[species];
    const group = new THREE.Group();
    group.position.set(spot.x, l.tier.y, spot.z);
    group.scale.setScalar(traits.size);
    const body = new THREE.Group();
    group.add(body);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0, emissive: color, emissiveIntensity: biome.key === "summit" ? 0.5 : 0.16 });
    const shell = new THREE.Mesh(bodyGeometry, material);
    shell.castShadow = true;
    body.add(shell);
    const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), shine);
    highlight.position.set(-0.14, 0.5, 0.14);
    highlight.scale.set(1, 0.6, 0.6);
    body.add(highlight);
    const open = new THREE.Group();
    const closed = new THREE.Group();
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeometry, white);
      eye.position.set(side * 0.125, 0.28, 0.27);
      eye.scale.set(1, 1.1, 0.7);
      const pupil = new THREE.Mesh(pupilGeometry, dark);
      pupil.position.set(side * 0.125, 0.27, 0.315);
      pupil.scale.set(1, 1.1, 0.6);
      open.add(eye, pupil);
      const lid = new THREE.Mesh(lidGeometry, dark);
      lid.position.set(side * 0.125, 0.27, 0.3);
      lid.rotation.z = Math.PI;
      closed.add(lid);
      const cheek = new THREE.Mesh(cheekGeometry, blush);
      cheek.position.set(side * 0.2, 0.18, 0.26);
      cheek.rotation.y = side * 0.7;
      body.add(cheek);
    }
    const mouth = new THREE.Mesh(mouthGeometry, dark);
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 0.2, 0.322);
    open.add(mouth);
    body.add(open, closed);
    closed.visible = sleeping;
    open.visible = !sleeping;
    const featureMaterial = new THREE.MeshStandardMaterial({ color: feature === "sprout" ? "#5bcf6a" : feature === "horns" ? "#ede1ff" : color.clone().multiplyScalar(0.85), roughness: 0.5 });
    if (feature === "sprout") {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.14, 5), featureMaterial);
      stem.position.set(0, 0.62, 0);
      const leafA = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), featureMaterial);
      leafA.scale.set(1.5, 0.4, 0.8);
      leafA.position.set(0.07, 0.7, 0);
      leafA.rotation.z = 0.5;
      const leafB = leafA.clone();
      leafB.position.x = -0.07;
      leafB.rotation.z = -0.5;
      body.add(stem, leafA, leafB);
    } else if (feature === "horns" || feature === "ears") {
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(feature === "horns" ? new THREE.ConeGeometry(0.055, 0.18, 8) : new THREE.ConeGeometry(0.09, 0.2, 10), featureMaterial);
        horn.position.set(side * (feature === "horns" ? 0.17 : 0.2), 0.55, 0.0);
        horn.rotation.z = -side * (feature === "horns" ? 0.4 : 0.55);
        horn.castShadow = true;
        body.add(horn);
      }
    }
    const zs: THREE.Sprite[] = [];
    if (sleeping) {
      for (let i = 0; i < 2; i += 1) {
        const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTexture, color: "#e6dcff", transparent: true, opacity: 0, depthWrite: false }));
        z.scale.setScalar(0.34 - i * 0.08);
        group.add(z);
        zs.push(z);
      }
    }
    if (blob && quality.shadowMap === 0) group.add(blobShadow(blob, 0.5));
    const hit = hitArea(new THREE.CylinderGeometry(0.6, 0.6, 0.7, 10), { kind: "slime", id });
    hit.position.y = 0.3;
    group.add(hit);
    pickables.push(hit);
    kit.scene.add(group);
    slimes.push({
      id, kind: creatureId(species, kindBiome.key), tier, home: spot, x: spot.x, z: spot.z, group, body, open, closed, sleeping, awake: 0, state: "idle", from: spot, to: spot, hopT: 0,
      wait: 0.5 + rng() * 3, yaw: rng() * TAU, poke: 0, zs, rng, color, material
    });
    return slimes[slimes.length - 1];

  };
  layout.tiers.forEach((l, tier) => {
    if (!slimeTiers.has(tier)) return;
    const biome = biomeFor(tier, l.tier.summit);
    const perTier = biome.key === "meadow" ? 3 : biome.key === "summit" ? 1 : 2;
    const total = quality.tier === "low" ? 1 : Math.max(1, Math.round(perTier * (quality.tier === "mid" ? 0.8 : 1)));
    for (let n = 0; n < total; n += 1) {
      const spot = place(kit, tier, 0.45, { zone: n % 2 ? "any" : "sides", edge: 1.0 });
      if (!spot) continue;
      spawn(tier, `${layout.count}/${tier}/${n}`, spot);
    }
  });

  const heroXZ = new THREE.Vector3();
  kit.updaters.push((dt, time, frame) => {
    heroXZ.copy(frame.hero);
    for (const slime of slimes) {
      const l = layout.tiers[slime.tier];
      let bob = 0;
      if (slime.follow) {
        // The companion keeps a step behind the hero and hops after him.
        const fx = heroXZ.x - slime.x;
        const fz = heroXZ.z - slime.z;
        const away = Math.hypot(fx, fz);
        slime.sleeping = false;
        slime.awake = 0;
        slime.state = "idle";
        if (away > 1.5) {
          const move = Math.min(away - 1.3, dt * (2.0 + away * 0.9));
          slime.x += (fx / away) * move;
          slime.z += (fz / away) * move;
          slime.yaw = Math.atan2(fx, fz);
          bob = Math.abs(Math.sin(time * 9)) * 0.16;
        }
      }
      if (slime.awake > 0) {
        slime.awake -= dt;
        if (slime.awake <= 0 && slime.state === "idle") slime.sleeping = true;
      }
      const asleep = slime.sleeping && slime.awake <= 0;
      slime.open.visible = !asleep;
      slime.closed.visible = asleep;
      let hopHeight = 0;
      let squash = 0;
      if (slime.state === "hop") {
        slime.hopT += dt / (slime.poke > 0 ? 0.42 : 0.62);
        const t = Math.min(1, slime.hopT);
        slime.x = lerp(slime.from.x, slime.to.x, t);
        slime.z = lerp(slime.from.z, slime.to.z, t);
        hopHeight = Math.sin(Math.PI * t) * (slime.poke > 0 ? 0.5 : 0.4);
        squash = t < 0.18 ? -(1 - t / 0.18) * 0.28 : t > 0.82 ? -((t - 0.82) / 0.18) * 0.26 : 0.2 * Math.sin(Math.PI * clamp01((t - 0.18) / 0.64));
        if (t >= 1) {
          slime.state = "idle";
          slime.poke = Math.max(0, slime.poke - 1);
          slime.wait = 1.4 + slime.rng() * 3.6;
          squash = -0.2;
        }
      } else if (!asleep) {
        slime.wait -= dt;
        if (slime.wait <= 0) {
          const target = wanderTarget(slime);
          if (target) {
            slime.from = { x: slime.x, z: slime.z };
            slime.to = target;
            slime.hopT = 0;
            slime.state = "hop";
            slime.yaw = Math.atan2(target.x - slime.x, target.z - slime.z);
          } else slime.wait = 2;
        }
      }
      const dx = heroXZ.x - slime.x;
      const dz = heroXZ.z - slime.z;
      const near = Math.hypot(dx, dz) < 3.4 && Math.abs(heroXZ.y - l.tier.y) < 1.2;
      if (slime.state === "idle" && near && !asleep && !slime.follow) slime.yaw = turnTo(slime.yaw, Math.atan2(dx, dz), dt * 4);
      slime.group.rotation.y = turnTo(slime.group.rotation.y, slime.yaw, dt * 9);
      slime.group.position.set(slime.x, (slime.follow ? heroXZ.y : l.tier.y) + hopHeight + bob, slime.z);
      const breathe = Math.sin(time * (asleep ? 1.3 : 2.4) + slime.id) * (asleep ? 0.045 : 0.025);
      const s = squash + breathe;
      slime.body.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6);
      slime.zs.forEach((z, i) => {
        const k = (time * 0.3 + i * 0.5 + slime.id * 0.17) % 1;
        z.position.set(0.28 + k * 0.4, 0.55 + k * 0.9, 0);
        z.material.opacity = asleep ? Math.sin(Math.PI * k) * 0.9 : 0;
      });
    }
    for (const heart of hearts) {
      if (!heart.sprite.visible) continue;
      heart.age += dt;
      if (heart.age < 0) { heart.sprite.material.opacity = 0; continue; }
      heart.sprite.position.y += dt * 0.85;
      heart.sprite.position.x += heart.vx * dt;
      heart.sprite.material.opacity = Math.sin(Math.PI * clamp01(heart.age / 1.3)) * 0.95;
      heart.sprite.scale.setScalar(0.22 + heart.age * 0.12);
      if (heart.age > 1.3) heart.sprite.visible = false;
    }
  });

  return {
    /** The model of every slime (for the fog of discovery). */
    roots: slimes.map((slime) => slime.group as THREE.Object3D),
    kinds: slimes.map((slime) => slime.kind),
    taskOf: (id) => taskIds.get(id) ?? null,
    setLeft(taskId, left) {
      for (const [id, task] of taskIds) {
        if (task !== taskId) continue;
        const slime = slimes.find((item) => item.id === id);
        if (slime?.bar) { slime.bar.material.map = heartBar(Math.max(0, Math.min(3, left))); slime.bar.material.needsUpdate = true; }
      }
    },
    spawnTask(tier, at, taskId, left) {
      const slime = spawn(tier, `task/${taskId}`, at);
      taskIds.set(slime.id, taskId);
      slime.sleeping = false;
      const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartBar(left), transparent: true, depthWrite: false, fog: false }));
      bar.scale.set(1.5, 0.45, 1);
      bar.position.set(0, 1.05, 0);
      slime.group.add(bar);
      slime.bar = bar;
    },
    spawnCompanion(tier, at, creature) {
      const [species, place] = creature.split("-");
      const slime = spawn(tier, `pal/${creature}`, at, { species, place });
      slime.follow = true;
      slime.sleeping = false;
      slime.group.scale.setScalar(0.72);
      sendHearts(at.x, layout.tiers[tier].tier.y + 0.9, at.z, 3);
    },
    carryObstacle(tier, label, beaten, fresh, at) {
      const slime = [...slimes].sort((a, b) => Math.abs(a.tier - tier) - Math.abs(b.tier - tier) || a.id - b.id)[0];
      if (!slime) return;
      // Next to the hero's start, so the monster is in the first picture (not somewhere on the far side of the terrace).
      if (at) {
        slime.tier = tier;
        slime.home = { ...at };
        slime.x = at.x;
        slime.z = at.z;
        slime.from = { ...at };
        slime.to = { ...at };
        slime.group.position.set(at.x, layout.tiers[tier].tier.y, at.z);
      }
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: obstacleLabel(label, beaten), transparent: true, depthWrite: false, fog: false }));
      sprite.scale.set(4.6, 1.15, 1);
      sprite.position.set(0, 1.6, 0);
      slime.group.add(sprite);
      if (!beaten) {
        // Gloomy until a real task is done: a grey-blue body.
        slime.material.color.lerp(new THREE.Color("#7c86a8"), 0.6);
        slime.material.emissive.set("#4a5170");
        slime.material.emissiveIntensity = 0.12;
        slime.sleeping = true;
      } else if (fresh) {
        slime.awake = 6;
        sendHearts(slime.group.position.x, slime.group.position.y + 0.9, slime.group.position.z, 6);
      }
    },
    poke(id) {
      const slime = slimes.find((item) => item.id === id);
      if (!slime) return;
      slime.sleeping = true;
      slime.awake = 4.5;
      slime.poke = 2;
      const angle = slime.rng() * TAU;
      slime.from = { x: slime.x, z: slime.z };
      slime.to = wanderTarget(slime) ?? { x: slime.x + Math.cos(angle) * 0.01, z: slime.z + Math.sin(angle) * 0.01 };
      slime.hopT = 0;
      slime.state = "hop";
      sendHearts(slime.x, layout.tiers[slime.tier].tier.y + 0.85, slime.z, 4);
      bursts.emit(new THREE.Vector3(slime.x, layout.tiers[slime.tier].tier.y + 0.3, slime.z), slime.color, 14, 0.6);
    },
    position(id) {
      const slime = slimes.find((item) => item.id === id);
      return slime ? new THREE.Vector3(slime.x, layout.tiers[slime.tier].tier.y, slime.z) : null;
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Birds

const BIRD_COLORS = ["#ffffff", "#ffd9e4", "#cfe4ff", "#ffe9a8", "#e9f6ff"];

export function birdBodyGeometry(): THREE.BufferGeometry {
  return merge([
    part(new THREE.SphereGeometry(0.09, 10, 8), "#ffffff", matrixAt(0, 0, 0, 0.85, 0.8, 1.45), 0),
    part(new THREE.SphereGeometry(0.06, 8, 6), "#ffffff", matrixAt(0, 0.045, 0.13), 0),
    part(new THREE.ConeGeometry(0.024, 0.085, 5), "#ff9a3d", matrixAt(0, 0.04, 0.21, 1, 1, 1, 0, Math.PI / 2), 0),
    part(new THREE.SphereGeometry(0.014, 5, 4), "#1d1a2a", matrixAt(0.04, 0.065, 0.165), 0),
    part(new THREE.SphereGeometry(0.014, 5, 4), "#1d1a2a", matrixAt(-0.04, 0.065, 0.165), 0),
    part(new THREE.BoxGeometry(0.07, 0.012, 0.16), "#e9edf7", matrixAt(0, 0.0, -0.17, 1, 1, 1, 0, -0.18), 0)
  ]);
}

export function birdWingGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array([
    0, 0, 0.09, 0, 0, -0.09, 0.2, 0.01, -0.06,
    0, 0, 0.09, 0.2, 0.01, -0.06, 0.2, 0.01, 0.06,
    0.2, 0.01, -0.06, 0.2, 0.01, 0.06, 0.4, 0.0, -0.11
  ]);
  const colors = new Float32Array([1, 1, 1, 1, 1, 1, 0.95, 0.95, 1, 1, 1, 1, 0.95, 0.95, 1, 0.95, 0.95, 1, 0.95, 0.95, 1, 0.95, 0.95, 1, 0.72, 0.76, 0.9]);
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

type BirdRig = { group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; body: THREE.Mesh };

export function makeBird(bodyGeometry: THREE.BufferGeometry, wingGeometry: THREE.BufferGeometry, color: string, scale: number): BirdRig {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color, vertexColors: true, side: THREE.DoubleSide });
  const body = new THREE.Mesh(bodyGeometry, material);
  const wingL = new THREE.Mesh(wingGeometry, material);
  const wingR = new THREE.Mesh(wingGeometry, material);
  wingL.rotation.y = Math.PI;
  wingL.position.x = -0.04;
  wingR.position.x = 0.04;
  body.castShadow = true;
  group.add(body, wingL, wingR);
  group.scale.setScalar(scale);
  return { group, wingL, wingR, body };
}

const flapWings = (bird: BirdRig, angle: number) => {
  bird.wingR.rotation.z = angle;
  bird.wingL.rotation.z = angle;
};

/** Birds circling the mountain, and a few on the grass that fly off when the hero comes near and come back later. */
export function buildBirds(kit: Kit) {
  const { layout, quality } = kit;
  const bodyGeometry = birdBodyGeometry();
  const wingGeometry = birdWingGeometry();
  const rng = mulberry32(5150);
  const centerZ = layout.tiers.reduce((sum, l) => sum + l.tier.cz, 0) / layout.tiers.length;
  const topY = layout.tiers[layout.tiers.length - 1].tier.y;

  type Flier = { bird: BirdRig; radius: number; angle: number; speed: number; height: number; phase: number; flap: number };
  const fliers: Flier[] = [];
  for (let i = 0; i < quality.birds; i += 1) {
    const bird = makeBird(bodyGeometry, wingGeometry, BIRD_COLORS[i % BIRD_COLORS.length], 1.15);
    kit.scene.add(bird.group);
    const cluster = i % 3;
    fliers.push({
      bird,
      radius: 17 + cluster * 9 + rng() * 6,
      angle: cluster * 2.1 + rng() * 0.9,
      speed: (3.2 + rng() * 1.2) * (cluster === 1 ? -1 : 1),
      height: topY * (0.3 + cluster * 0.22) + 1 + rng() * 5,
      phase: rng() * TAU,
      flap: 8 + rng() * 3
    });
  }

  type Perched = { bird: BirdRig; tier: number; spot: Spot; state: "perched" | "out" | "gone" | "in"; t: number; duration: number; away: THREE.Vector3; arrive: THREE.Vector3; yaw: number; wait: number; peck: number };
  const perched: Perched[] = [];
  if (quality.tier !== "low") {
    const perTier = quality.tier === "high" ? 2 : 1;
    for (const tier of nearTiers(kit, quality.tier === "high" ? 4 : 3)) {
      for (let n = 0; n < perTier; n += 1) {
        const spot = place(kit, tier, 0.3, { zone: "any", edge: 1.2 });
        if (!spot) continue;
        const bird = makeBird(bodyGeometry, wingGeometry, BIRD_COLORS[(tier * 2 + n + 1) % BIRD_COLORS.length], 1.3);
        flapWings(bird, -1.25);
        bird.group.position.set(spot.x, layout.tiers[tier].tier.y + 0.12, spot.z);
        kit.scene.add(bird.group);
        perched.push({ bird, tier, spot, state: "perched", t: 0, duration: 1, away: new THREE.Vector3(), arrive: new THREE.Vector3(), yaw: rng() * TAU, wait: 0, peck: rng() * TAU });
      }
    }
  }

  const tmp = new THREE.Vector3();
  kit.updaters.push((dt, time, frame) => {
    const calm = quality.reduced ? 0.4 : 1;
    for (const flier of fliers) {
      flier.angle += (flier.speed / flier.radius) * dt * calm;
      const a = flier.angle;
      const sign = Math.sign(flier.speed) || 1;
      const x = Math.cos(a) * flier.radius;
      const z = centerZ + Math.sin(a) * flier.radius;
      const y = flier.height + Math.sin(time * 0.6 + flier.phase) * 1.1;
      flier.bird.group.position.set(x, y, z);
      flier.bird.group.rotation.set(0, Math.atan2(-Math.sin(a) * sign, Math.cos(a) * sign), -0.22 * sign);
      const glide = Math.sin(time * 0.35 + flier.phase) > 0.55;
      flapWings(flier.bird, glide && !quality.reduced ? 0.12 : Math.sin(time * flier.flap + flier.phase) * 0.8 * calm + 0.1);
    }
    for (const item of perched) {
      const l = layout.tiers[item.tier];
      const ground = l.tier.y + 0.12;
      const group = item.bird.group;
      if (item.state === "perched") {
        item.peck += dt;
        const dip = Math.max(0, Math.sin(item.peck * 2.6)) ** 6;
        item.bird.body.rotation.x = dip * 0.5;
        flapWings(item.bird, -1.25 + Math.sin(item.peck * 1.3) * 0.03);
        group.position.set(item.spot.x, ground, item.spot.z);
        group.rotation.y = item.yaw;
        const near = Math.hypot(frame.hero.x - item.spot.x, frame.hero.z - item.spot.z) < 2.6 && Math.abs(frame.hero.y - l.tier.y) < 1.4;
        if (near && item.wait <= 0) {
          item.state = "out";
          item.t = 0;
          item.duration = 2.3;
          const away = tmp.set(item.spot.x - frame.hero.x, 0, item.spot.z - frame.hero.z);
          if (away.lengthSq() < 0.01) away.set(0, 0, -1);
          away.normalize();
          item.away.set(item.spot.x + away.x * 11 + (Math.random() - 0.5) * 6, ground + 6 + Math.random() * 3, item.spot.z + away.z * 11);
        }
        item.wait -= dt;
      } else if (item.state === "out") {
        item.t += dt / item.duration;
        const k = Math.min(1, item.t);
        const eased = 1 - (1 - k) * (1 - k);
        group.position.set(lerp(item.spot.x, item.away.x, eased), lerp(ground, item.away.y, Math.pow(k, 0.7)) + Math.sin(Math.PI * k) * 0.8, lerp(item.spot.z, item.away.z, eased));
        group.rotation.set(-0.35 * (1 - k), Math.atan2(item.away.x - item.spot.x, item.away.z - item.spot.z), 0);
        flapWings(item.bird, Math.sin(time * 26) * 0.9 + 0.1);
        if (k >= 1) { item.state = "gone"; item.t = 0; item.duration = 6 + Math.random() * 5; group.visible = false; }
      } else if (item.state === "gone") {
        item.t += dt;
        if (item.t >= item.duration) {
          item.state = "in";
          item.t = 0;
          item.duration = 2.6;
          const angle = Math.random() * TAU;
          item.arrive.set(item.spot.x + Math.cos(angle) * 10, ground + 6, item.spot.z + Math.sin(angle) * 10 - 3);
          group.visible = true;
        }
      } else {
        item.t += dt / item.duration;
        const k = Math.min(1, item.t);
        const eased = 1 - Math.pow(1 - k, 2.2);
        group.position.set(lerp(item.arrive.x, item.spot.x, eased), lerp(item.arrive.y, ground, eased) + Math.sin(Math.PI * k) * 0.5, lerp(item.arrive.z, item.spot.z, eased));
        group.rotation.set(0.25 * k, Math.atan2(item.spot.x - item.arrive.x, item.spot.z - item.arrive.z), 0);
        flapWings(item.bird, Math.sin(time * (26 - k * 14)) * (0.9 - k * 0.5) + 0.1);
        if (k >= 1) { item.state = "perched"; item.wait = 3; item.bird.body.rotation.x = 0; }
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Butterflies and air

export function butterflyTexture(): THREE.CanvasTexture {
  return textures.canvasTexture(128, 128, (c, w) => {
    c.translate(w / 2, w / 2);
    c.lineWidth = 3;
    c.strokeStyle = "rgba(60,40,70,0.85)";
    c.fillStyle = "#ffffff";
    const wing = (sx: number) => {
      c.save();
      c.scale(sx, 1);
      c.beginPath();
      c.ellipse(26, -16, 30, 24, -0.5, 0, TAU);
      c.fill();
      c.stroke();
      c.beginPath();
      c.ellipse(20, 20, 20, 17, 0.5, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.0)";
      c.restore();
      c.save();
      c.scale(sx, 1);
      c.fillStyle = "rgba(60,40,70,0.55)";
      c.beginPath();
      c.arc(30, -16, 6, 0, TAU);
      c.fill();
      c.restore();
      c.fillStyle = "#ffffff";
    };
    wing(1);
    wing(-1);
    c.fillStyle = "#3a2a44";
    c.beginPath();
    c.ellipse(0, 2, 4.5, 26, 0, 0, TAU);
    c.fill();
  });
}

export function buildButterflies(kit: Kit) {
  const { layout, quality } = kit;
  const texture = butterflyTexture();
  const palette = ["#ffb0d6", "#ffe066", "#9fd8ff", "#ffa66b", "#c9a8ff", "#ffffff"];
  const rng = mulberry32(8800);
  const flyTiers = nearTiers(kit, 4);
  type Fly = { react: ReturnType<typeof encounter>; sprite: THREE.Sprite; tier: number; home: Spot; a: number; b: number; c: number; phase: number; radius: number; height: number; flap: number };
  const flies: Fly[] = [];
  for (let i = 0; i < quality.butterflies; i += 1) {
    const tier = flyTiers[i % Math.max(1, flyTiers.length)] ?? 0;
    const spot = place(kit, tier, 0.2, { zone: "any", edge: 1.0, gap: 0.3 });
    if (!spot) continue;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color: palette[i % palette.length], transparent: true, depthWrite: false }));
    sprite.scale.set(0.34, 0.34, 1);
    kit.scene.add(sprite);
    flies.push({ react: encounter(1.7, 2.4), sprite, tier, home: spot, a: 0.35 + rng() * 0.4, b: 0.6 + rng() * 0.5, c: 0.3 + rng() * 0.4, phase: rng() * TAU, radius: 0.9 + rng() * 1.1, height: 0.55 + rng() * 0.6, flap: 12 + rng() * 5 });
  }
  kit.updaters.push((dt, time, frame) => {
    for (const fly of flies) {
      const t = (quality.reduced ? 0 : time) + fly.phase;
      const y = layout.tiers[fly.tier].tier.y;
      const x = fly.home.x + Math.sin(t * fly.a) * fly.radius;
      const z = fly.home.z + Math.cos(t * fly.c) * fly.radius;
      const distance = frame.heroTier === fly.tier ? Math.hypot(x - frame.hero.x, z - frame.hero.z) : Infinity;
      const age = quality.reduced ? 2.4 : fly.react(dt, distance);
      const lift = Math.sin(Math.PI * Math.sqrt(age / 2.4));
      fly.sprite.position.set(x, y + fly.height + Math.sin(t * fly.b) * 0.28 + lift * 1.25, z);
      fly.sprite.scale.x = quality.reduced ? 0.34 : 0.34 * (0.3 + 0.7 * Math.abs(Math.cos(time * fly.flap + fly.phase)));
    }
  });
}

/** Specks of light drifting around the hero: dust in the sun by day, fireflies in the shade. */
export function buildAmbient(kit: Kit) {
  const { quality } = kit;
  const count = quality.tier === "low" ? 36 : quality.tier === "mid" ? 70 : 110;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = Array.from({ length: count }, (_, i) => ({ x: ((i * 0.618) % 1) * 2 - 1, y: ((i * 0.331) % 1), z: ((i * 0.771) % 1) * 2 - 1, speed: 0.12 + ((i * 0.37) % 0.3), phase: (i * 1.37) % TAU }));
  const warm = new THREE.Color("#ffe9a0");
  const cool = new THREE.Color("#bfeaff");
  seeds.forEach((_, i) => colors.set((i % 4 === 0 ? cool : warm).toArray(), i * 3));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: textures.glowTexture(), size: 0.16, vertexColors: true, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  points.frustumCulled = false;
  kit.scene.add(points);
  kit.updaters.push((_dt, time, frame) => {
    const calm = quality.reduced ? 0.3 : 1;
    seeds.forEach((seed, i) => {
      const rise = (time * seed.speed * calm + seed.y) % 1;
      positions[i * 3] = frame.hero.x + seed.x * 9 + Math.sin(time * 0.5 + seed.phase) * 0.6;
      positions[i * 3 + 1] = frame.hero.y + 0.2 + rise * 4.6;
      positions[i * 3 + 2] = frame.hero.z + seed.z * 9 + Math.cos(time * 0.4 + seed.phase) * 0.6;
    });
    geometry.attributes.position.needsUpdate = true;
  });
}
