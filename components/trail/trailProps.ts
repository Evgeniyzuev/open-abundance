import { questFriend } from "./trailFriends";
import * as THREE from "three";
import { fbm, trailColor, type Spot, type TrailStep } from "@/lib/trailScene";
import * as textures from "./trailTextures";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------------------------
// What a tap can hit

export type PickInfo =
  | { kind: "grove" }
  | { kind: "brook" }
  | { kind: "stone"; step: number }
  | { kind: "pad"; tier: number }
  | { kind: "gate" }
  | { kind: "beacon" }
  | { kind: "chest"; tier: number }
  | { kind: "slime"; id: number }
  | { kind: "item"; id: string }
  | { kind: "nova" }
  | { kind: "hero" };

export function pickOf(object: THREE.Object3D | null): PickInfo | null {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    const pick = current.userData?.pick as PickInfo | undefined;
    if (pick) return pick;
  }
  return null;
}

/** An invisible, generous target for a finger: raycasts hit it, the renderer skips it. */
export function hitArea(geometry: THREE.BufferGeometry, pick: PickInfo): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ visible: false }));
  mesh.userData.pick = pick;
  return mesh;
}

/** A tall soft column of light standing on the ground (bright at the bottom) that always turns its face to the camera. */
function lightColumn(kit: Kit, parent: THREE.Object3D, texture: THREE.Texture, color: THREE.ColorRepresentation, width: number, height: number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, height);
  geometry.translate(0, height / 2, 0);
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  parent.add(mesh);
  const world = new THREE.Vector3();
  kit.updaters.push((_dt, _time, frame) => {
    mesh.getWorldPosition(world);
    mesh.rotation.y = Math.atan2(frame.camera.position.x - world.x, frame.camera.position.z - world.z);
  });
  return mesh;
}

// ---------------------------------------------------------------------------------------------------------------------
// Sparks and the tap marker

export type Bursts = { emit: (at: THREE.Vector3, color: THREE.ColorRepresentation, count?: number, power?: number) => void };

export function buildBursts(kit: Kit): Bursts {
  const MAX = 260;
  const positions = new Float32Array(MAX * 3).fill(9999);
  const colors = new Float32Array(MAX * 3);
  const base = new Float32Array(MAX * 3);
  const velocity = new Float32Array(MAX * 3);
  const age = new Float32Array(MAX).fill(99);
  const life = new Float32Array(MAX).fill(1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: textures.glowTexture(), size: 0.24, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  points.frustumCulled = false;
  kit.scene.add(points);
  let cursor = 0;
  const tint = new THREE.Color();
  kit.updaters.push((dt) => {
    for (let i = 0; i < MAX; i += 1) {
      if (age[i] > life[i]) {
        if (positions[i * 3 + 1] !== 9999) positions[i * 3 + 1] = 9999;
        continue;
      }
      age[i] += dt;
      velocity[i * 3 + 1] -= dt * 5;
      positions[i * 3] += velocity[i * 3] * dt;
      positions[i * 3 + 1] += velocity[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocity[i * 3 + 2] * dt;
      const fade = Math.max(0, 1 - age[i] / life[i]);
      const k = fade * fade;
      colors[i * 3] = base[i * 3] * k;
      colors[i * 3 + 1] = base[i * 3 + 1] * k;
      colors[i * 3 + 2] = base[i * 3 + 2] * k;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  });
  return {
    emit(at, color, count = 36, power = 1) {
      tint.set(color).lerp(new THREE.Color("#ffffff"), 0.35);
      for (let n = 0; n < count; n += 1) {
        const i = cursor;
        cursor = (cursor + 1) % MAX;
        const angle = Math.random() * TAU;
        const spread = (0.4 + Math.random() * 0.9) * power;
        positions.set([at.x, at.y + 0.12, at.z], i * 3);
        velocity.set([Math.cos(angle) * spread * 1.7, (1.2 + Math.random() * 1.8) * power, Math.sin(angle) * spread * 1.7], i * 3);
        base.set([tint.r, tint.g, tint.b], i * 3);
        colors.set([tint.r, tint.g, tint.b], i * 3);
        age[i] = 0;
        life[i] = 0.7 + Math.random() * 0.7;
      }
    }
  };
}

export type Marker = { show: (x: number, y: number, z: number, color?: THREE.ColorRepresentation) => void; hide: () => void };

/** A pulsing ring on the ground where the person tapped, while the hero walks there. */
export function buildMarker(kit: Kit): Marker {
  const material = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 40), material);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  const dotMaterial = new THREE.SpriteMaterial({ map: textures.glowTexture(), color: "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const dot = new THREE.Sprite(dotMaterial);
  dot.scale.setScalar(0.5);
  dot.visible = false;
  kit.scene.add(ring, dot);
  let age = 0;
  kit.updaters.push((dt, time) => {
    if (!ring.visible) return;
    age += dt;
    const appear = Math.min(1, age / 0.22);
    ring.scale.setScalar((1.7 - 0.7 * appear) * (1 + Math.sin(time * 7) * 0.08));
    material.opacity = 0.95 * appear;
    dotMaterial.opacity = 0.7 * appear;
  });
  return {
    show(x, y, z, color = "#ffffff") {
      ring.position.set(x, y + 0.05, z);
      dot.position.set(x, y + 0.08, z);
      material.color.set(color);
      dotMaterial.color.set(color);
      ring.visible = true;
      dot.visible = true;
      age = 0;
    },
    hide() {
      ring.visible = false;
      dot.visible = false;
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Stones: one glowing stone per quest. Path steps are numbered slabs, other tasks are crystals on a small pedestal.

function numberTexture(n: number): THREE.CanvasTexture {
  return textures.canvasTexture(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = "900 78px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.lineWidth = 12;
    c.strokeStyle = "rgba(18,22,60,0.6)";
    c.strokeText(String(n), w / 2, h / 2 + 5);
    c.fillStyle = "#ffffff";
    c.fillText(String(n), w / 2, h / 2 + 5);
  });
}

export type StoneActors = {
  /** Light a done stone up (the hero has just stepped on it). */
  light: (step: number) => void;
  isLit: (step: number) => boolean;
  /** The colour of a stone, for the sparks that rise from it. */
  colorOf: (step: number) => string;
  /** The task of an open stone has just been taken: its ring and gem show it. */
  markTaken: (step: number) => void;
};

const GEM_COLORS = { open: "#37c6e8", taken: "#5b8cff", current: "#ffb23d", done: "#ffd25a", ahead: "#9aa4c8" } as const;

export function buildStones(kit: Kit, steps: TrailStep[], litAtStart: boolean[], pickables: THREE.Object3D[]): StoneActors {
  const { scene, layout } = kit;
  const pathTotal = Math.max(12, ...steps.map((step) => step.pathNo ?? 0));
  const glow = textures.glowTexture();
  const starTexture = textures.starTexture();
  const beam = textures.beamTexture();
  const lock = lockTexture();
  const slabGeometry = merge([
    part(new THREE.CylinderGeometry(0.66, 0.74, 0.24, 36), "#d3d8e8", matrixAt(0, 0.07, 0), 0.14, 201),
    part(new THREE.CylinderGeometry(0.8, 0.82, 0.07, 36), "#b4bcd3", matrixAt(0, -0.005, 0), 0.14, 202)
  ]);
  const slabMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const inlayGeometry = merge([
    part(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 32), "#ffffff", matrixAt(0, 0.2, 0)),
    part(new THREE.TorusGeometry(0.57, 0.034, 8, 44), "#ffffff", matrixAt(0, 0.205, 0, 1, 1, 1, 0, Math.PI / 2))
  ]);
  const pedestalGeometry = merge([
    part(new THREE.CylinderGeometry(0.5, 0.58, 0.2, 6), "#d9dcea", matrixAt(0, 0.1, 0), 0.12, 211),
    part(new THREE.CylinderGeometry(0.62, 0.66, 0.06, 6), "#b4bcd3", matrixAt(0, 0.0, 0), 0.12, 212),
    part(new THREE.CylinderGeometry(0.2, 0.3, 0.18, 6), "#c7cde0", matrixAt(0, 0.28, 0), 0.12, 213)
  ]);
  const gemGeometry = new THREE.OctahedronGeometry(0.32, 0);
  gemGeometry.scale(0.8, 1.35, 0.8);
  const haloGeometry = new THREE.CircleGeometry(1.25, 36);
  const numberGeometry = new THREE.PlaneGeometry(0.62, 0.62);
  const hitGeometry = new THREE.CylinderGeometry(1.0, 1.0, 0.5, 12);
  const ringGeometry = new THREE.RingGeometry(0.8, 0.9, 44);

  type Stone = {
    step: number; state: TrailStep["state"]; gem: THREE.Mesh | null; inlay: THREE.MeshLambertMaterial; halo: THREE.MeshBasicMaterial;
    number: THREE.MeshBasicMaterial | null; star: THREE.Sprite | null; lit: number; target: number; color: string; open: boolean; y: number; path: boolean;
  };
  const stones: Stone[] = [];
  let currentMarker: { arrow: THREE.Mesh; column: THREE.Mesh; ring: THREE.Mesh; y: number; spot: { x: number; z: number } } | null = null;
  const rings: Array<{ step: number; material: THREE.MeshBasicMaterial; phase: number; taken: boolean }> = [];

  layout.tiers.forEach((l) => {
    l.steps.forEach((step, j) => {
      const info = steps[step];
      const spot = l.stones[j];
      if (!info || !spot) return;
      const y = l.tier.y;
      const path = info.kind === "path";
      const ahead = info.state === "ahead";
      const colorHex = path
        ? trailColor((info.pathNo ?? step + 1) - 1, pathTotal)
        : info.state === "done" ? GEM_COLORS.done : info.state === "current" ? GEM_COLORS.current : info.state === "ahead" ? GEM_COLORS.ahead : info.taken ? GEM_COLORS.taken : GEM_COLORS.open;
      const color = new THREE.Color(colorHex);
      const group = new THREE.Group();
      group.position.set(spot.x, y, spot.z);
      group.rotation.y = (step * 1.7) % TAU;

      let inlayMaterial: THREE.MeshLambertMaterial;
      let numberMaterial: THREE.MeshBasicMaterial | null = null;
      let gem: THREE.Mesh | null = null;
      if (path) {
        const slab = new THREE.Mesh(slabGeometry, slabMaterial);
        slab.castShadow = true;
        slab.receiveShadow = true;
        inlayMaterial = new THREE.MeshLambertMaterial({
          color: ahead ? color.clone().lerp(new THREE.Color("#ffffff"), 0.55) : color,
          emissive: color,
          emissiveIntensity: ahead ? 0.12 : 0.5,
          transparent: ahead,
          opacity: ahead ? 0.8 : 1
        });
        const inlay = new THREE.Mesh(inlayGeometry, inlayMaterial);
        group.add(slab, inlay);
        numberMaterial = new THREE.MeshBasicMaterial({ map: numberTexture(info.pathNo ?? step + 1), transparent: true, opacity: ahead ? 0.55 : 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const number = new THREE.Mesh(numberGeometry, numberMaterial);
        number.rotation.x = -Math.PI / 2;
        number.rotation.z = -group.rotation.y;
        number.position.y = 0.228;
        group.add(number);
      } else {
        const pedestal = new THREE.Mesh(pedestalGeometry, slabMaterial);
        pedestal.castShadow = true;
        pedestal.receiveShadow = true;
        inlayMaterial = new THREE.MeshLambertMaterial({
          color: ahead ? color.clone().lerp(new THREE.Color("#ffffff"), 0.3) : color,
          emissive: color,
          emissiveIntensity: ahead ? 0.1 : 0.55,
          flatShading: true,
          transparent: ahead,
          opacity: ahead ? 0.78 : 1
        });
        gem = new THREE.Mesh(gemGeometry, inlayMaterial);
        gem.position.y = 0.78;
        gem.castShadow = true;
        group.add(pedestal, gem);
      }

      const haloMaterial = new THREE.MeshBasicMaterial({ map: glow, color, transparent: true, opacity: ahead ? 0.1 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
      const halo = new THREE.Mesh(haloGeometry, haloMaterial);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.035;
      group.add(halo);

      let star: THREE.Sprite | null = null;
      if (info.state === "done") {
        star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture, color: "#fffbe8", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        star.position.y = path ? 0.62 : 1.35;
        star.scale.setScalar(0.4);
        group.add(star);
      }
      if (ahead) {
        const padlock = new THREE.Sprite(new THREE.SpriteMaterial({ map: lock, color: "#8a93c2", transparent: true, opacity: 0.85, depthWrite: false }));
        padlock.scale.setScalar(0.5);
        padlock.position.y = path ? 0.78 : 1.45;
        group.add(padlock);
      }

      if (info.friend && !ahead) {
        const friend = questFriend(kit, info.friend, info.state === "done", spot, y);
        const target = hitArea(new THREE.SphereGeometry(0.55, 8, 6), { kind: "stone", step });
        friend.add(target);
        pickables.push(target);
      }
      const hit = hitArea(hitGeometry, { kind: "stone", step });
      hit.position.y = 0.2;
      group.add(hit);
      pickables.push(hit);
      scene.add(group);

      if (info.state === "current") {
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4), new THREE.MeshLambertMaterial({ color: "#ffd24d", emissive: new THREE.Color("#ffae1a"), emissiveIntensity: 0.9 }));
        arrow.rotation.x = Math.PI;
        arrow.castShadow = true;
        scene.add(arrow);
        const column = lightColumn(kit, scene, beam, color, 1.3, 7);
        column.position.set(spot.x, y + 0.1, spot.z);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.9, 44), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(spot.x, y + 0.06, spot.z);
        scene.add(ring);
        arrow.position.set(spot.x, y + 1.8, spot.z);
        currentMarker = { arrow, column, ring, y, spot };
      } else if (info.state === "open") {
        // A task that can be started: a soft ring on the ground (white: free to take, coloured: already taken).
        const ringMaterial = new THREE.MeshBasicMaterial({ color: info.taken ? color : "#ffffff", transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(spot.x, y + 0.055, spot.z);
        scene.add(ring);
        rings.push({ step, material: ringMaterial, phase: step * 0.9, taken: info.taken });
      }
      const startLit = info.state === "done" ? Boolean(litAtStart[step]) : true;
      stones.push({ step, state: info.state, gem, inlay: inlayMaterial, halo: haloMaterial, number: numberMaterial, star, lit: startLit ? 1 : 0.25, target: startLit ? 1 : 0.25, color: colorHex, open: info.state === "open", y, path });
    });
  });

  kit.updaters.push((dt, time) => {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    for (const stone of stones) {
      stone.lit += (stone.target - stone.lit) * Math.min(1, dt * 3.5);
      if (stone.state === "current") {
        stone.inlay.emissiveIntensity = 0.5 + pulse * 0.5;
        stone.halo.opacity = 0.4 + pulse * 0.4;
      } else if (stone.state === "open") {
        stone.inlay.emissiveIntensity = 0.3 + pulse * 0.25;
        stone.halo.opacity = 0.26 + pulse * 0.2;
      } else if (stone.state === "done") {
        stone.inlay.emissiveIntensity = 0.08 + 0.55 * stone.lit;
        stone.halo.opacity = 0.06 + 0.5 * stone.lit;
      }
      if (stone.gem) {
        stone.gem.rotation.y = time * 0.9 + stone.step;
        stone.gem.position.y = 0.78 + Math.sin(time * 1.9 + stone.step) * 0.06;
      }
      if (stone.star) {
        stone.star.material.opacity = 0.95 * stone.lit;
        stone.star.material.rotation = time * 0.6 + stone.step;
        stone.star.scale.setScalar((0.34 + Math.sin(time * 3 + stone.step) * 0.05) * (0.4 + 0.6 * stone.lit));
      }
    }
    for (const ring of rings) ring.material.opacity = (ring.taken ? 0.45 : 0.3) + 0.2 * Math.sin(time * 2.4 + ring.phase);
    if (currentMarker) {
      currentMarker.arrow.position.y = currentMarker.y + 1.75 + Math.sin(time * 3.2) * 0.14;
      currentMarker.arrow.rotation.y = time * 1.4;
      (currentMarker.column.material as THREE.MeshBasicMaterial).opacity = 0.26 + pulse * 0.16;
      const k = (time * 0.8) % 1;
      currentMarker.ring.scale.setScalar(0.8 + k * 0.9);
      (currentMarker.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
    }
  });

  return {
    light(step) {
      const stone = stones.find((item) => item.step === step);
      if (stone && stone.state === "done") stone.target = 1;
    },
    isLit(step) {
      const stone = stones.find((item) => item.step === step);
      return !stone || stone.target >= 1;
    },
    colorOf(step) {
      return stones.find((item) => item.step === step)?.color ?? "#ffffff";
    },
    markTaken(step) {
      const stone = stones.find((item) => item.step === step);
      if (!stone || stone.state !== "open") return;
      if (!stone.path) {
        stone.color = GEM_COLORS.taken;
        stone.inlay.color.set(GEM_COLORS.taken);
        stone.inlay.emissive.set(GEM_COLORS.taken);
      }
      const ring = rings.find((item) => item.step === step);
      if (ring) {
        ring.taken = true;
        ring.material.color.set(stone.color);
      }
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Platforms: asleep until the Core has grown to the level above, then they lift you

export type PadActor = { tier: number; kind: "up"; spot: Spot; active: boolean; charge: number };

/** What the platform up of a terrace tells: the level it leads to and how far the Core has come toward that level. */
export type PadTag = {
  /** The platform works: the Core has grown to that level. */
  ready: boolean;
  /** 0..1: the arc that fills around a sleeping platform. */
  progress: number;
  /** «Ур. 2» */
  title: string;
  /** «$3.2 из $4» */
  sub: string;
};

function padTagTexture(tag: PadTag): THREE.CanvasTexture {
  return textures.canvasTexture(512, 176, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const margin = 10;
    c.beginPath();
    c.roundRect(margin, margin, w - margin * 2, h - margin * 2, 40);
    c.fillStyle = tag.ready ? "rgba(255,248,226,0.97)" : "rgba(238,241,255,0.95)";
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = tag.ready ? "#f0b52f" : "#8d99d8";
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#2c2f66";
    c.font = "900 66px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.fillText(tag.title, w / 2, h * 0.37, w - 80);
    c.fillStyle = tag.ready ? "#1f8a4c" : "#5a63a8";
    c.font = "800 46px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.fillText(tag.sub, w / 2, h * 0.72, w - 80);
  });
}

export function buildPads(kit: Kit, ready: boolean[], tags: PadTag[], pickables: THREE.Object3D[]): PadActor[] {
  const rune = textures.runeTexture();
  const arrowUp = textures.arrowTexture(true);
  const beam = textures.beamTexture();
  const glow = textures.glowTexture();
  const zTexture = textures.zTexture();
  const baseGeometry = new THREE.CylinderGeometry(0.98, 1.06, 0.22, 40);
  const baseMaterial = new THREE.MeshLambertMaterial({ color: "#d5d8ea" });
  const plateGeometry = new THREE.CircleGeometry(0.9, 48);
  const plateMaterial = new THREE.MeshLambertMaterial({ color: "#2f3478" });
  const plateUp = new THREE.MeshLambertMaterial({ color: "#6d5a18" });
  const ringGeometry = new THREE.RingGeometry(0.9, 1.03, 56);
  const hitGeometry = new THREE.CylinderGeometry(1.15, 1.15, 0.5, 14);
  const pads: PadActor[] = [];
  type Live = { actor: PadActor; spin: THREE.Object3D; runes: THREE.MeshBasicMaterial; ring: THREE.Mesh; ringMaterial: THREE.MeshBasicMaterial; halo: THREE.SpriteMaterial; column: THREE.Mesh | null; arrows: THREE.Sprite[]; zs: THREE.Sprite[] };
  const live: Live[] = [];

  const make = (tier: number, spot: Spot, y: number, active: boolean, tag: PadTag | null) => {
    const actor: PadActor = { tier, kind: "up", spot, active, charge: 0 };
    pads.push(actor);
    const color = new THREE.Color(active ? "#ffd66b" : "#a9b6ff");
    const group = new THREE.Group();
    group.position.set(spot.x, y, spot.z);
    const base = new THREE.Mesh(baseGeometry, baseMaterial);
    base.position.y = 0.05;
    base.castShadow = true;
    base.receiveShadow = true;
    const plate = new THREE.Mesh(plateGeometry, active ? plateUp : plateMaterial);
    plate.rotation.x = -Math.PI / 2;
    plate.position.y = 0.163;
    const spin = new THREE.Object3D();
    spin.position.y = 0.17;
    const runeMaterial = new THREE.MeshBasicMaterial({ map: rune, color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const runes = new THREE.Mesh(plateGeometry, runeMaterial);
    runes.rotation.x = -Math.PI / 2;
    spin.add(runes);
    const ringMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.175;
    const haloMaterial = new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    const halo = new THREE.Sprite(haloMaterial);
    halo.scale.setScalar(3.4);
    halo.position.y = 0.4;
    group.add(base, plate, spin, ring, halo);

    let column: THREE.Mesh | null = null;
    if (active) column = lightColumn(kit, group, beam, color, 1.8, 4.2);
    const arrows: THREE.Sprite[] = [];
    if (active) {
      for (let i = 0; i < 3; i += 1) {
        const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: arrowUp, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        arrow.scale.setScalar(0.62);
        group.add(arrow);
        arrows.push(arrow);
      }
    }
    const zs: THREE.Sprite[] = [];
    if (!active) {
      for (let i = 0; i < 2; i += 1) {
        const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTexture, color: "#c8d2f5", transparent: true, opacity: 0, depthWrite: false }));
        z.scale.setScalar(0.4 - i * 0.1);
        group.add(z);
        zs.push(z);
      }
    }
    if (tag) {
      // A sleeping platform shows how much of the way the Core has come: an arc around it, filling clockwise from the back.
      if (!active) {
        const track = new THREE.Mesh(new THREE.RingGeometry(1.24, 1.34, 64), new THREE.MeshBasicMaterial({ color: "#8d99d8", transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
        track.rotation.x = -Math.PI / 2;
        track.position.y = 0.18;
        group.add(track);
        const length = Math.min(TAU, Math.max(0, tag.progress) * TAU);
        if (length > 0.05) {
          const arc = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.38, Math.max(8, Math.ceil(64 * tag.progress)), 1, Math.PI / 2 - length, length), new THREE.MeshBasicMaterial({ color: "#ffd66b", transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
          arc.rotation.x = -Math.PI / 2;
          arc.position.y = 0.19;
          group.add(arc);
        }
      }
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: padTagTexture(tag), transparent: true, depthWrite: false }));
      label.scale.set(2.15, 0.74, 1);
      label.position.y = active ? 3.35 : 2.35;
      label.renderOrder = 6;
      group.add(label);
    }
    const hit = hitArea(hitGeometry, { kind: "pad", tier });
    hit.position.y = 0.2;
    group.add(hit);
    pickables.push(hit);
    kit.scene.add(group);
    live.push({ actor, spin, runes: runeMaterial, ring, ringMaterial, halo: haloMaterial, column, arrows, zs });
  };

  kit.layout.tiers.forEach((l, index) => {
    if (l.padUp) make(index, l.padUp, l.tier.y, Boolean(ready[index]), tags[index] ?? null);
  });

  kit.updaters.push((dt, time) => {
    for (const item of live) {
      const { actor } = item;
      const sleeping = !actor.active;
      item.spin.rotation.y += dt * (sleeping ? 0.08 : 0.45 + actor.charge * 7);
      item.runes.opacity = sleeping ? 0.7 : 0.75 + Math.sin(time * 2.2) * 0.15 + actor.charge * 0.25;
      item.ringMaterial.opacity = sleeping ? 0.4 : 0.45 + actor.charge * 0.55 + Math.sin(time * 3) * 0.06;
      item.ring.scale.setScalar(1 + actor.charge * 0.12);
      item.halo.opacity = sleeping ? 0.12 + Math.sin(time * 1.4) * 0.04 : 0.32 + actor.charge * 0.45 + Math.sin(time * 2.4) * 0.06;
      if (item.column) (item.column.material as THREE.MeshBasicMaterial).opacity = 0.1 + actor.charge * 0.6 + Math.sin(time * 2) * 0.03;
      item.arrows.forEach((arrow, i) => {
        const k = (time * (0.55 + actor.charge * 1.2) + i / 3) % 1;
        arrow.position.y = 0.3 + k * 2.6;
        arrow.material.opacity = Math.sin(Math.PI * k) * (0.55 + actor.charge * 0.4);
      });
      item.zs.forEach((z, i) => {
        const k = (time * 0.35 + i * 0.5) % 1;
        z.position.set(0.25 + k * 0.5, 0.5 + k * 1.1, 0);
        z.material.opacity = Math.sin(Math.PI * k) * 0.85;
      });
    }
  });
  return pads;
}

// ---------------------------------------------------------------------------------------------------------------------
// The gate on the summit: a stone passage cut into the rock, with a sign for the level behind it

export type GateOptions = {
  /** The Core has reached the level behind the gate. */
  open: boolean;
  /** 0..1: how far the Core is from the previous level to the one behind the gate. */
  progress: number;
  /** The sign: «Уровень 4» and a line under it. */
  title: string;
  sub: string;
  /** What the sign says once a locked gate has been unlocked (the farewell): `sub` when left out. */
  subOpen?: string;
};

/** The gate group and its unlocking: the lock pops, the gold ring fills, the doorway lights up. */
export type GateController = { group: THREE.Group; unlock: () => void };
/** How long the gate takes to open when it is unlocked. */
export const GATE_UNLOCK_SECONDS = 1.7;
const lerpNumber = (a: number, b: number, t: number) => a + (b - a) * t;
const unit = (value: number) => Math.max(0, Math.min(1, value));

const GATE_R = 1.12; // half width of the opening
const GATE_SPRING = 2.45; // where the arch starts
const GATE_W = 4.2;
const GATE_H = 4.7;
const GATE_DEPTH = 1.5;

/** The marble block of the gate with an arched passage through it (z from -depth/2 to +depth/2). */
function gateFrame(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const chamfer = 0.45;
  shape.moveTo(-GATE_W / 2, 0);
  shape.lineTo(GATE_W / 2, 0);
  shape.lineTo(GATE_W / 2, GATE_H - chamfer);
  shape.lineTo(GATE_W / 2 - chamfer, GATE_H);
  shape.lineTo(-GATE_W / 2 + chamfer, GATE_H);
  shape.lineTo(-GATE_W / 2, GATE_H - chamfer);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-GATE_R, 0);
  hole.lineTo(-GATE_R, GATE_SPRING);
  hole.absarc(0, GATE_SPRING, GATE_R, Math.PI, 0, true);
  hole.lineTo(GATE_R, 0);
  hole.closePath();
  shape.holes.push(hole);
  const block = new THREE.ExtrudeGeometry(shape, { depth: GATE_DEPTH, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2, curveSegments: 28 });
  block.translate(0, 0, -GATE_DEPTH / 2);
  return block;
}

/** A craggy rock: a lumpy sphere, darker at its foot and lighter at its top. */
function rockLump(sx: number, sy: number, sz: number, seed: number, low: string, high: string): THREE.BufferGeometry {
  const sphere = new THREE.IcosahedronGeometry(1, 2);
  const position = sphere.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const bump = 0.74 + 0.5 * fbm(x * 1.6 + seed, y * 1.6 + seed * 0.7, z * 1.6 - seed, 3);
    position.setXYZ(i, x * bump * sx, y * bump * sy, z * bump * sz);
  }
  const flat = sphere.toNonIndexed();
  flat.computeVertexNormals();
  const pos = flat.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const moss = new THREE.Color("#79b567");
  const tint = new THREE.Color();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const v0 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const k = Math.max(0, Math.min(1, (y / sy + 1) / 2 + (Math.sin(seed + i) * 0.08)));
    tint.copy(a).lerp(b, k);
    // Faces that look up carry a little moss.
    v0.fromBufferAttribute(pos, i);
    e1.fromBufferAttribute(pos, i + 1).sub(v0);
    e2.fromBufferAttribute(pos, i + 2).sub(v0);
    const up = e1.cross(e2).normalize().y;
    if (up > 0.45) tint.lerp(moss, Math.min(0.6, (up - 0.45) * 1.3 + Math.sin(seed * 3 + i) * 0.05));
    for (let j = 0; j < 3; j += 1) colors.set([tint.r, tint.g, tint.b], (i + j) * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}

function gateSignTexture(options: GateOptions): THREE.CanvasTexture {
  return textures.canvasTexture(768, 236, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const radius = 34;
    const pad = 14;
    c.beginPath();
    c.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
    const body = c.createLinearGradient(0, 0, 0, h);
    body.addColorStop(0, "#fffaf0");
    body.addColorStop(1, "#ebe2cd");
    c.fillStyle = body;
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = options.open ? "#f0b52f" : "#d6a53a";
    c.stroke();
    c.beginPath();
    c.roundRect(pad + 14, pad + 14, w - (pad + 14) * 2, h - (pad + 14) * 2, radius - 14);
    c.lineWidth = 2;
    c.strokeStyle = "rgba(160,120,40,0.45)";
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#2c2f66";
    c.font = "900 96px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.fillText(options.title, w / 2, h * 0.4, w - 110);
    c.fillStyle = options.open ? "#1f8a4c" : "#7a6420";
    c.font = "800 50px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.fillText(options.sub, w / 2, h * 0.76, w - 110);
  });
}

function lockTexture(): THREE.CanvasTexture {
  return textures.canvasTexture(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.lineWidth = 11;
    c.strokeStyle = "#e6e9ff";
    c.lineCap = "round";
    c.beginPath();
    c.arc(64, 54, 22, Math.PI, 0);
    c.lineTo(86, 62);
    c.moveTo(42, 54);
    c.lineTo(42, 62);
    c.stroke();
    c.fillStyle = "#e6e9ff";
    c.beginPath();
    c.roundRect(32, 60, 64, 48, 10);
    c.fill();
    c.fillStyle = "#4b57c9";
    c.beginPath();
    c.arc(64, 82, 7, 0, Math.PI * 2);
    c.fill();
    c.fillRect(61, 84, 6, 14);
  });
}

export function buildGate(kit: Kit, options: GateOptions, pickables: THREE.Object3D[]): GateController {
  const { gate } = kit.layout;
  const { open, progress } = options;
  const glow = textures.glowTexture();
  const group = new THREE.Group();
  group.position.set(gate.x, gate.y, gate.z);

  // The mountain the gate is cut into, and the steps up to it (the lumps carry their own colours).
  const lump = (geometry: THREE.BufferGeometry, matrix: THREE.Matrix4) => geometry.applyMatrix4(matrix);
  const rock = merge([
    lump(rockLump(3.3, 3.0, 2.3, 3, "#564f47", "#a09481"), matrixAt(0, 2.1, -3.45)),
    lump(rockLump(1.9, 2.1, 1.7, 7, "#5b534a", "#a69a86"), matrixAt(-3.55, 1.0, -1.1)),
    lump(rockLump(2.0, 1.9, 1.7, 9, "#5b534a", "#a69a86"), matrixAt(3.6, 0.9, -1.0)),
    lump(rockLump(2.6, 1.5, 1.5, 13, "#635a50", "#ada18d"), matrixAt(0.1, 4.75, -1.15)),
    lump(rockLump(1.3, 1.1, 1.1, 17, "#625950", "#aa9e8a"), matrixAt(-2.3, 4.2, -0.9)),
    lump(rockLump(1.2, 1.0, 1.0, 19, "#625950", "#aa9e8a"), matrixAt(2.4, 4.1, -0.9))
  ]);
  const rockMesh = new THREE.Mesh(rock, new THREE.MeshLambertMaterial({ vertexColors: true }));
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  const marble = new THREE.MeshLambertMaterial({ vertexColors: true });
  const stairs = merge([
    part(new THREE.BoxGeometry(3.7, 0.1, 0.6), "#e7e1d3", matrixAt(0, 0.05, 2.15), 0.08, 511),
    part(new THREE.BoxGeometry(3.4, 0.2, 0.6), "#ece6d8", matrixAt(0, 0.1, 1.6), 0.08, 512),
    part(new THREE.BoxGeometry(3.1, 0.3, 0.6), "#f2ecde", matrixAt(0, 0.15, 1.05), 0.08, 513),
    part(new THREE.BoxGeometry(2.3, 0.3, GATE_DEPTH), "#f2ecde", matrixAt(0, 0.15, 0), 0.06, 514)
  ]);
  const stairsMesh = new THREE.Mesh(stairs, marble);
  stairsMesh.castShadow = true;
  stairsMesh.receiveShadow = true;
  group.add(stairsMesh);

  const frame = new THREE.Mesh(part(gateFrame(), "#e3dac7", undefined, 0.1, 520), marble);
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  // Gold trim along the opening, and the ring that fills with the Core.
  const goldIntensity = open ? 0.8 : 0.32 + progress * 0.3;
  const gold = new THREE.MeshLambertMaterial({ color: "#ffd25a", emissive: new THREE.Color("#ffae1a"), emissiveIntensity: goldIntensity });
  const trimR = GATE_R + 0.16;
  const trimPoints: THREE.Vector3[] = [];
  const frontZ = GATE_DEPTH / 2 + 0.1;
  for (let i = 0; i <= 8; i += 1) trimPoints.push(new THREE.Vector3(-trimR, 0.3 + (GATE_SPRING - 0.3) * (i / 8), frontZ));
  for (let i = 1; i < 28; i += 1) {
    const angle = Math.PI - (Math.PI * i) / 28;
    trimPoints.push(new THREE.Vector3(trimR * Math.cos(angle), GATE_SPRING + trimR * Math.sin(angle), frontZ));
  }
  for (let i = 0; i <= 8; i += 1) trimPoints.push(new THREE.Vector3(trimR, GATE_SPRING - (GATE_SPRING - 0.3) * (i / 8), frontZ));
  const trimCurve = new THREE.CatmullRomCurve3(trimPoints);
  const trimGeometry = new THREE.TubeGeometry(trimCurve, 140, 0.06, 6, false);
  const trimDim = new THREE.Mesh(trimGeometry, new THREE.MeshLambertMaterial({ color: "#b9a773", emissive: new THREE.Color("#6b5a22"), emissiveIntensity: 0.25 }));
  const trimFill = new THREE.Mesh(trimGeometry.clone(), gold);
  const fillCount = Math.floor(((trimFill.geometry.index?.count ?? 0) * (open ? 1 : Math.max(0.02, progress))) / 3) * 3;
  trimFill.geometry.setDrawRange(0, fillCount);
  trimFill.position.z = 0.012;
  group.add(trimDim, trimFill);
  // The keystone above the arch.
  const keystoneMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("#ffae1a"), emissiveIntensity: goldIntensity * 0.8 });
  const keystone = new THREE.Mesh(part(new THREE.BoxGeometry(0.5, 0.42, 0.2), "#ffd25a", matrixAt(0, GATE_SPRING + GATE_R + 0.22, frontZ - 0.05), 0.05, 530), keystoneMaterial);
  group.add(keystone);

  // The doorway: a veil of light at the back of the passage.
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-GATE_R + 0.02, 0.3);
  doorShape.lineTo(-GATE_R + 0.02, GATE_SPRING);
  doorShape.absarc(0, GATE_SPRING, GATE_R - 0.02, Math.PI, 0, true);
  doorShape.lineTo(GATE_R - 0.02, 0.3);
  doorShape.closePath();
  const portalMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: open ? 1 : 0 },
      uEdge: { value: new THREE.Color(open ? "#ffb347" : "#2b3a9c") },
      uCore: { value: new THREE.Color(open ? "#fff3cf" : "#8ea2ff") }
    },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform float uTime; uniform float uOpen; uniform vec3 uEdge; uniform vec3 uCore;
      varying vec2 vP;
      void main(){
        vec2 q = vec2(vP.x / 1.15, (vP.y - 1.8) / 2.1);
        float d = length(q);
        float swirl = sin(vP.y * 2.7 - uTime * (1.0 + uOpen) + sin(vP.x * 3.1 + uTime * 0.7) * 0.9) * 0.5 + 0.5;
        float swirl2 = sin(vP.y * 5.6 + uTime * 1.7 - vP.x * 2.2) * 0.5 + 0.5;
        float core = smoothstep(1.15, 0.0, d);
        vec3 col = mix(uEdge, uCore, core);
        col += (swirl * 0.16 + swirl2 * 0.09) * (0.45 + 0.55 * uOpen);
        gl_FragColor = vec4(col, mix(0.86, 0.97, uOpen));
        #include <colorspace_fragment>
      }`
  });
  const door = new THREE.Mesh(new THREE.ShapeGeometry(doorShape, 24), portalMaterial);
  door.position.z = -GATE_DEPTH / 2 + 0.1;
  group.add(door);

  // Light spilling out of the doorway (strong when open), and sparks rising in it.
  const spill = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: open ? "#fff0c0" : "#a9b7ff", transparent: true, opacity: open ? 0.4 : 0.07, blending: THREE.AdditiveBlending, depthWrite: false }));
  spill.scale.set(5.2, 6.2, 1);
  spill.position.set(0, 2.0, GATE_DEPTH / 2 + 0.5);
  const raysMaterial = new THREE.SpriteMaterial({ map: textures.raysTexture(), transparent: true, opacity: open ? 0.35 : 0.04, blending: THREE.AdditiveBlending, depthWrite: false });
  const rays = new THREE.Sprite(raysMaterial);
  rays.scale.setScalar(open ? 11 : 8);
  rays.position.set(0, 2.1, GATE_DEPTH / 2 + 0.3);
  group.add(spill, rays);

  const sparkCount = kit.quality.tier === "low" ? 12 : 26;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkSeed = Array.from({ length: sparkCount }, (_, i) => ({ x: (Math.sin(i * 12.9898) * 43758.5453) % 1, speed: 0.25 + ((i * 0.37) % 0.5), phase: (i * 0.618) % 1 }));
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute("position", new THREE.BufferAttribute(sparkPositions, 3));
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ map: glow, color: open ? "#fff3c4" : "#c8d2ff", size: 0.13, transparent: true, opacity: open ? 0.9 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false;
  group.add(sparks);

  // A padlock hangs in a closed doorway.
  let lock: THREE.Sprite | null = null;
  if (!open) {
    lock = new THREE.Sprite(new THREE.SpriteMaterial({ map: lockTexture(), transparent: true, opacity: 0.92, depthWrite: false }));
    lock.scale.setScalar(0.7);
    lock.position.set(0, 1.55, GATE_DEPTH / 2 - 0.2);
    group.add(lock);
  }

  // The sign with the next level.
  const signMaterial = new THREE.MeshBasicMaterial({ map: gateSignTexture(options), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.95), signMaterial);
  sign.position.set(0, GATE_SPRING + GATE_R + 0.95, GATE_DEPTH / 2 + 0.12);
  group.add(sign);

  // Braziers on both sides of the stairs.
  const flames: { sprite: THREE.Sprite; phase: number }[] = [];
  const bowl = merge([
    part(new THREE.CylinderGeometry(0.2, 0.14, 0.5, 10), "#c8bfae", matrixAt(0, 0.25, 0), 0.08, 540),
    part(new THREE.CylinderGeometry(0.36, 0.2, 0.2, 12), "#9d927f", matrixAt(0, 0.58, 0), 0.08, 541)
  ]);
  for (const side of [-1, 1]) {
    const brazier = new THREE.Mesh(bowl, marble);
    brazier.position.set(side * 2.55, 0, 1.55);
    brazier.castShadow = true;
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: open ? "#ffd27a" : "#9fb0ff", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.scale.set(0.8, 1.1, 1);
    flame.position.set(side * 2.55, 0.95, 1.55);
    group.add(brazier, flame);
    flames.push({ sprite: flame, phase: side });
  }

  const hit = hitArea(new THREE.BoxGeometry(4.4, 5, 3.4), { kind: "gate" });
  hit.position.set(0, 2.4, 0.8);
  group.add(hit);
  pickables.push(hit);
  group.lookAt(new THREE.Vector3(gate.x, gate.y, gate.z + 10));
  kit.scene.add(group);

  // Unlocking: everything that differs between a closed and an open gate moves from one to the other.
  const trimIndex = trimFill.geometry.index?.count ?? 0;
  const closedGold = 0.32 + progress * 0.3;
  const closedFill = Math.max(0.02, progress);
  const colors = {
    edge: [new THREE.Color("#2b3a9c"), new THREE.Color("#ffb347")], core: [new THREE.Color("#8ea2ff"), new THREE.Color("#fff3cf")],
    spill: [new THREE.Color("#a9b7ff"), new THREE.Color("#fff0c0")], spark: [new THREE.Color("#c8d2ff"), new THREE.Color("#fff3c4")],
    flame: [new THREE.Color("#9fb0ff"), new THREE.Color("#ffd27a")]
  };
  let openK = open ? 1 : 0;
  let unlockT = -1;
  let signSwapped = open;
  const apply = (k: number) => {
    gold.emissiveIntensity = lerpNumber(closedGold, 0.8, k);
    keystoneMaterial.emissiveIntensity = gold.emissiveIntensity * 0.8;
    trimFill.geometry.setDrawRange(0, Math.floor((trimIndex * lerpNumber(closedFill, 1, k)) / 3) * 3);
    portalMaterial.uniforms.uOpen.value = k;
    (portalMaterial.uniforms.uEdge.value as THREE.Color).copy(colors.edge[0]).lerp(colors.edge[1], k);
    (portalMaterial.uniforms.uCore.value as THREE.Color).copy(colors.core[0]).lerp(colors.core[1], k);
    spill.material.color.copy(colors.spill[0]).lerp(colors.spill[1], k);
    spill.material.opacity = lerpNumber(0.07, 0.4, k);
    raysMaterial.opacity = lerpNumber(0.04, 0.35, k);
    rays.scale.setScalar(lerpNumber(8, 11, k));
    sparks.material.color.copy(colors.spark[0]).lerp(colors.spark[1], k);
    sparks.material.opacity = lerpNumber(0.5, 0.9, k);
  };
  const unlock = () => {
    if (openK < 1 && unlockT < 0) unlockT = 0;
  };

  kit.updaters.push((dt, time) => {
    portalMaterial.uniforms.uTime.value = time;
    raysMaterial.rotation = time * 0.04;
    if (unlockT >= 0) {
      unlockT += dt;
      const raw = unit(unlockT / GATE_UNLOCK_SECONDS);
      openK = raw * raw * (3 - 2 * raw);
      apply(openK);
      // A flare while it opens: the light bursts out of the doorway and settles.
      const flare = Math.sin(Math.PI * raw);
      spill.material.opacity += flare * 0.45;
      spill.scale.set(5.2 * (1 + flare * 0.4), 6.2 * (1 + flare * 0.4), 1);
      if (!signSwapped && raw > 0.4) {
        signSwapped = true;
        signMaterial.map?.dispose();
        signMaterial.map = gateSignTexture({ ...options, open: true, sub: options.subOpen ?? options.sub });
        signMaterial.needsUpdate = true;
      }
      if (raw >= 1) {
        unlockT = -1;
        openK = 1;
        spill.scale.set(5.2, 6.2, 1);
      }
    }
    if (lock) {
      // The padlock rattles, then pops up and fades.
      const raw = openK >= 1 ? 1 : unlockT >= 0 ? unit(unlockT / GATE_UNLOCK_SECONDS) : 0;
      const pop = unit((raw - 0.28) / 0.72);
      lock.position.y = 1.55 + Math.sin(time * 1.8) * 0.06 + pop * 0.9;
      lock.material.rotation = raw < 0.28 ? Math.sin(unlockT * 60) * 0.32 * (raw / 0.28) : pop * 0.6;
      lock.scale.setScalar(0.7 * (1 + pop * 0.9));
      lock.material.opacity = 0.92 * (1 - pop);
      lock.visible = pop < 1;
    }
    for (const flame of flames) {
      const flicker = 0.9 + Math.sin(time * 9 + flame.phase) * 0.08 + Math.sin(time * 5.3 + flame.phase * 2) * 0.06;
      flame.sprite.scale.set(0.8 * flicker, 1.1 * flicker, 1);
      flame.sprite.material.opacity = 0.75 + Math.sin(time * 7 + flame.phase) * 0.15;
      flame.sprite.material.color.copy(colors.flame[0]).lerp(colors.flame[1], openK);
    }
    for (let i = 0; i < sparkCount; i += 1) {
      const seed = sparkSeed[i];
      const k = (time * seed.speed * 0.3 + seed.phase) % 1;
      sparkPositions[i * 3] = Math.abs(seed.x) * 1.8 * (i % 2 ? 1 : -1) * (0.6 + 0.4 * Math.sin(time + i)) * (1 - k * 0.3);
      sparkPositions[i * 3 + 1] = 0.5 + k * 3.1;
      sparkPositions[i * 3 + 2] = GATE_DEPTH / 2 - 0.3;
    }
    sparkGeometry.attributes.position.needsUpdate = true;
  });
  return { group, unlock };
}

// ---------------------------------------------------------------------------------------------------------------------
// Chests: ornaments, except the one chest of the day

export function chestBase(): THREE.BufferGeometry {
  return merge([
    part(new THREE.BoxGeometry(0.92, 0.46, 0.6), "#b4733f", matrixAt(0, 0.23, 0), 0.22, 401),
    part(new THREE.BoxGeometry(0.98, 0.07, 0.66), "#6e4528", matrixAt(0, 0.035, 0), 0.1, 402),
    part(new THREE.BoxGeometry(0.1, 0.46, 0.64), "#e8b44a", matrixAt(-0.34, 0.23, 0), 0.1, 403),
    part(new THREE.BoxGeometry(0.1, 0.46, 0.64), "#e8b44a", matrixAt(0.34, 0.23, 0), 0.1, 404),
    part(new THREE.BoxGeometry(0.15, 0.17, 0.05), "#f1c85a", matrixAt(0, 0.37, 0.31), 0.1, 405),
    part(new THREE.BoxGeometry(0.035, 0.07, 0.055), "#4a3320", matrixAt(0, 0.365, 0.315), 0, 406)
  ]);
}

export function chestLid(): THREE.BufferGeometry {
  const dome = new THREE.CylinderGeometry(0.3, 0.3, 0.92, 18, 1, false, -Math.PI / 2, Math.PI);
  dome.rotateZ(Math.PI / 2);
  dome.rotateX(-Math.PI / 2);
  const strap = (x: number) => {
    const band = new THREE.CylinderGeometry(0.315, 0.315, 0.1, 18, 1, false, -Math.PI / 2, Math.PI);
    band.rotateZ(Math.PI / 2);
    band.rotateX(-Math.PI / 2);
    band.translate(x, 0, 0);
    return band;
  };
  return merge([
    part(dome, "#a8693a", matrixAt(0, 0, 0.3), 0.22, 410),
    part(strap(-0.34), "#e8b44a", matrixAt(0, 0, 0.3), 0.1, 411),
    part(strap(0.34), "#e8b44a", matrixAt(0, 0, 0.3), 0.1, 412)
  ]);
}

export type ChestActor = { tier: number; real: boolean; /** The model of the chest (for the fog of discovery). */ root: THREE.Object3D; spot: Spot; stand: Spot; open: (seconds?: number) => void; /** A faint glimmer: something lies inside. */ hint: (on: boolean) => void };

export function buildChests(kit: Kit, realTier: number | null, pickables: THREE.Object3D[], bursts: Bursts): ChestActor[] {
  const glow = textures.glowTexture();
  const beam = textures.beamTexture();
  const baseGeometry = chestBase();
  const lidGeometry = chestLid();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const hitGeometry = new THREE.BoxGeometry(1.4, 0.8, 1.1);
  type Live = { group: THREE.Group; lid: THREE.Group; inner: THREE.Sprite; amount: number; openFor: number; real: boolean; column: THREE.Mesh | null; halo: THREE.Sprite | null; hint: boolean };
  const live: Live[] = [];
  const actors: ChestActor[] = [];
  kit.layout.tiers.forEach((l, index) => {
    if (l.tier.summit) return;
    const real = realTier === index;
    const spot = l.chest;
    const group = new THREE.Group();
    group.position.set(spot.x, l.tier.y, spot.z);
    group.rotation.y = -l.dir * 0.45;
    group.scale.setScalar(real ? 1.25 : 1);
    const base = new THREE.Mesh(baseGeometry, material);
    base.castShadow = true;
    base.receiveShadow = true;
    const lid = new THREE.Group();
    lid.position.set(0, 0.46, -0.3);
    const lidMesh = new THREE.Mesh(lidGeometry, material);
    lidMesh.castShadow = true;
    lid.add(lidMesh);
    const inner = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ffe9a0", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    inner.scale.setScalar(1.7);
    inner.position.set(0, 0.55, 0);
    group.add(base, lid, inner);
    let column: THREE.Mesh | null = null;
    let halo: THREE.Sprite | null = null;
    if (real) {
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ffd25a", transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(3.2);
      halo.position.y = 0.5;
      group.add(halo);
      column = lightColumn(kit, group, beam, "#ffd25a", 1.2, 4.5);
    }
    const hit = hitArea(hitGeometry, { kind: "chest", tier: index });
    hit.position.y = 0.4;
    group.add(hit);
    pickables.push(hit);
    kit.scene.add(group);
    const liveItem: Live = { group, lid, inner, amount: 0, openFor: 0, real, column, halo, hint: false };
    live.push(liveItem);
    const stand = { x: spot.x - l.dir * 1.2, z: spot.z - 0.25 };
    actors.push({
      tier: index,
      real,
      root: group,
      spot,
      stand,
      open(seconds = 3.2) {
        if (liveItem.openFor > 0.5) return;
        liveItem.openFor = seconds;
        bursts.emit(new THREE.Vector3(spot.x, l.tier.y + 0.5, spot.z), real ? "#ffd25a" : "#ffe9a0", 34, 1.2);
      },
      hint(on) {
        liveItem.hint = on;
      }
    });
  });
  kit.updaters.push((dt, time) => {
    for (const item of live) {
      if (item.openFor > 0) item.openFor -= dt;
      const target = item.openFor > 0 ? 1 : 0;
      item.amount += (target - item.amount) * Math.min(1, dt * 8);
      item.lid.rotation.x = -item.amount * 1.85;
      item.inner.material.opacity = Math.max(item.amount * 0.95, item.hint ? 0.22 + Math.sin(time * 3.2) * 0.1 : 0);
      if (item.halo) {
        item.halo.material.opacity = 0.45 + Math.sin(time * 2.4) * 0.18;
        item.group.position.y += 0;
      }
      if (item.column) (item.column.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(time * 2) * 0.06 + item.amount * 0.3;
    }
  });
  return actors;
}
