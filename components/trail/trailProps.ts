import * as THREE from "three";
import { trailColor, type Spot, type TrailStep, type TrailStepState } from "@/lib/trailScene";
import * as textures from "./trailTextures";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------------------------
// What a tap can hit

export type PickInfo =
  | { kind: "stone"; step: number }
  | { kind: "pad"; tier: number; pad: "up" | "down" }
  | { kind: "gate" }
  | { kind: "chest"; tier: number }
  | { kind: "slime"; id: number }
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
// Stones: one glowing stone per quest step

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
};

export function buildStones(kit: Kit, steps: TrailStep[], litAtStart: boolean[], pickables: THREE.Object3D[]): StoneActors {
  const { scene, layout } = kit;
  const count = steps.length;
  const glow = textures.glowTexture();
  const starTexture = textures.starTexture();
  const beam = textures.beamTexture();
  const slabGeometry = merge([
    part(new THREE.CylinderGeometry(0.66, 0.74, 0.24, 36), "#d3d8e8", matrixAt(0, 0.07, 0), 0.14, 201),
    part(new THREE.CylinderGeometry(0.8, 0.82, 0.07, 36), "#b4bcd3", matrixAt(0, -0.005, 0), 0.14, 202)
  ]);
  const slabMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const inlayGeometry = merge([
    part(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 32), "#ffffff", matrixAt(0, 0.2, 0)),
    part(new THREE.TorusGeometry(0.57, 0.034, 8, 44), "#ffffff", matrixAt(0, 0.205, 0, 1, 1, 1, 0, Math.PI / 2))
  ]);
  const haloGeometry = new THREE.CircleGeometry(1.25, 36);
  const numberGeometry = new THREE.PlaneGeometry(0.62, 0.62);
  const hitGeometry = new THREE.CylinderGeometry(1.0, 1.0, 0.5, 12);

  type Stone = { step: number; state: TrailStepState; inlay: THREE.MeshLambertMaterial; halo: THREE.MeshBasicMaterial; number: THREE.MeshBasicMaterial; star: THREE.Sprite | null; lit: number; target: number };
  const stones: Stone[] = [];
  let current: { arrow: THREE.Mesh; column: THREE.Mesh; ring: THREE.Mesh; y: number } | null = null;

  layout.tiers.forEach((l) => {
    l.steps.forEach((step, j) => {
      const info = steps[step];
      const spot = l.stones[j];
      if (!info || !spot) return;
      const y = l.tier.y;
      const color = new THREE.Color(trailColor(step, count));
      const ahead = info.state === "ahead";
      const group = new THREE.Group();
      group.position.set(spot.x, y, spot.z);
      group.rotation.y = (step * 1.7) % TAU;

      const slab = new THREE.Mesh(slabGeometry, slabMaterial);
      slab.castShadow = true;
      slab.receiveShadow = true;
      const inlayMaterial = new THREE.MeshLambertMaterial({
        color: ahead ? color.clone().lerp(new THREE.Color("#ffffff"), 0.55) : color,
        emissive: color,
        emissiveIntensity: ahead ? 0.12 : 0.5,
        transparent: ahead,
        opacity: ahead ? 0.8 : 1
      });
      const inlay = new THREE.Mesh(inlayGeometry, inlayMaterial);
      group.add(slab, inlay);

      const numberMaterial = new THREE.MeshBasicMaterial({ map: numberTexture(step + 1), transparent: true, opacity: ahead ? 0.55 : 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const number = new THREE.Mesh(numberGeometry, numberMaterial);
      number.rotation.x = -Math.PI / 2;
      number.rotation.z = -group.rotation.y;
      number.position.y = 0.228;
      group.add(number);

      const haloMaterial = new THREE.MeshBasicMaterial({ map: glow, color, transparent: true, opacity: ahead ? 0.1 : 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
      const halo = new THREE.Mesh(haloGeometry, haloMaterial);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.035;
      group.add(halo);

      let star: THREE.Sprite | null = null;
      if (info.state === "done") {
        star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture, color: "#fffbe8", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        star.position.y = 0.62;
        star.scale.setScalar(0.4);
        group.add(star);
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
        current = { arrow, column, ring, y };
      }
      const startLit = info.state === "done" ? Boolean(litAtStart[step]) : true;
      stones.push({ step, state: info.state, inlay: inlayMaterial, halo: haloMaterial, number: numberMaterial, star, lit: startLit ? 1 : 0.25, target: startLit ? 1 : 0.25 });
    });
  });

  const currentSpot = (() => {
    const index = steps.findIndex((step) => step.state === "current");
    return index >= 0 ? layout.stepSpot[index] : null;
  })();
  kit.updaters.push((dt, time) => {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    for (const stone of stones) {
      stone.lit += (stone.target - stone.lit) * Math.min(1, dt * 3.5);
      if (stone.state === "current") {
        stone.inlay.emissiveIntensity = 0.5 + pulse * 0.5;
        stone.halo.opacity = 0.4 + pulse * 0.4;
      } else if (stone.state === "done") {
        stone.inlay.emissiveIntensity = 0.08 + 0.55 * stone.lit;
        stone.halo.opacity = 0.06 + 0.5 * stone.lit;
      }
      if (stone.star) {
        stone.star.material.opacity = 0.95 * stone.lit;
        stone.star.material.rotation = time * 0.6 + stone.step;
        stone.star.scale.setScalar((0.34 + Math.sin(time * 3 + stone.step) * 0.05) * (0.4 + 0.6 * stone.lit));
      }
    }
    if (current && currentSpot) {
      current.arrow.position.y = current.y + 1.75 + Math.sin(time * 3.2) * 0.14;
      current.arrow.rotation.y = time * 1.4;
      (current.column.material as THREE.MeshBasicMaterial).opacity = 0.26 + pulse * 0.16;
      const k = (time * 0.8) % 1;
      current.ring.scale.setScalar(0.8 + k * 0.9);
      (current.ring.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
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
    }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Platforms: asleep until the terrace is done, then they lift you

export type PadActor = { tier: number; kind: "up" | "down"; spot: Spot; active: boolean; charge: number };

export function buildPads(kit: Kit, done: boolean[], pickables: THREE.Object3D[]): PadActor[] {
  const rune = textures.runeTexture();
  const arrowUp = textures.arrowTexture(true);
  const arrowDown = textures.arrowTexture(false);
  const beam = textures.beamTexture();
  const glow = textures.glowTexture();
  const zTexture = textures.zTexture();
  const baseGeometry = new THREE.CylinderGeometry(0.98, 1.06, 0.22, 40);
  const baseMaterial = new THREE.MeshLambertMaterial({ color: "#d5d8ea" });
  const plateGeometry = new THREE.CircleGeometry(0.9, 48);
  const plateMaterial = new THREE.MeshLambertMaterial({ color: "#2f3478" });
  const plateUp = new THREE.MeshLambertMaterial({ color: "#6d5a18" });
  const plateDown = new THREE.MeshLambertMaterial({ color: "#14608f" });
  const ringGeometry = new THREE.RingGeometry(0.9, 1.03, 56);
  const hitGeometry = new THREE.CylinderGeometry(1.15, 1.15, 0.5, 14);
  const pads: PadActor[] = [];
  type Live = { actor: PadActor; spin: THREE.Object3D; runes: THREE.MeshBasicMaterial; ring: THREE.Mesh; ringMaterial: THREE.MeshBasicMaterial; halo: THREE.SpriteMaterial; column: THREE.Mesh | null; arrows: THREE.Sprite[]; zs: THREE.Sprite[] };
  const live: Live[] = [];

  const make = (tier: number, kind: "up" | "down", spot: Spot, y: number, active: boolean) => {
    const actor: PadActor = { tier, kind, spot, active, charge: 0 };
    pads.push(actor);
    const color = new THREE.Color(kind === "down" ? "#79c8ff" : active ? "#ffd66b" : "#a9b6ff");
    const group = new THREE.Group();
    group.position.set(spot.x, y, spot.z);
    const base = new THREE.Mesh(baseGeometry, baseMaterial);
    base.position.y = 0.05;
    base.castShadow = true;
    base.receiveShadow = true;
    const plate = new THREE.Mesh(plateGeometry, kind === "down" ? plateDown : active ? plateUp : plateMaterial);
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
        const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: kind === "up" ? arrowUp : arrowDown, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        arrow.scale.setScalar(0.62);
        group.add(arrow);
        arrows.push(arrow);
      }
    }
    const zs: THREE.Sprite[] = [];
    if (!active && kind === "up") {
      for (let i = 0; i < 2; i += 1) {
        const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTexture, color: "#c8d2f5", transparent: true, opacity: 0, depthWrite: false }));
        z.scale.setScalar(0.4 - i * 0.1);
        group.add(z);
        zs.push(z);
      }
    }
    const hit = hitArea(hitGeometry, { kind: "pad", tier, pad: kind });
    hit.position.y = 0.2;
    group.add(hit);
    pickables.push(hit);
    kit.scene.add(group);
    live.push({ actor, spin, runes: runeMaterial, ring, ringMaterial, halo: haloMaterial, column, arrows, zs });
  };

  kit.layout.tiers.forEach((l, index) => {
    if (l.padUp) make(index, "up", l.padUp, l.tier.y, Boolean(done[index]));
    if (l.padDown) make(index, "down", l.padDown, l.tier.y, true);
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
        arrow.position.y = actor.kind === "up" ? 0.3 + k * 2.6 : 2.9 - k * 2.6;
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
// The gate on the summit

export function buildGate(kit: Kit, progress: number, pickables: THREE.Object3D[]) {
  const { gate } = kit.layout;
  const glow = textures.glowTexture();
  const group = new THREE.Group();
  group.position.set(gate.x, gate.y, gate.z);

  const marble = new THREE.MeshLambertMaterial({ vertexColors: true });
  const dais = merge([
    part(new THREE.CylinderGeometry(2.0, 2.1, 0.12, 40), "#ece6d8", matrixAt(0, 0.06, 0, 1, 1, 0.8), 0.1, 301),
    part(new THREE.CylinderGeometry(1.65, 1.75, 0.12, 40), "#f3eee2", matrixAt(0, 0.18, 0, 1, 1, 0.8), 0.1, 302),
    part(new THREE.CylinderGeometry(1.3, 1.4, 0.12, 40), "#faf6ec", matrixAt(0, 0.3, 0, 1, 1, 0.8), 0.1, 303)
  ]);
  const daisMesh = new THREE.Mesh(dais, marble);
  daisMesh.castShadow = true;
  daisMesh.receiveShadow = true;
  group.add(daisMesh);

  const goldIntensity = 0.45 + progress * 0.45;
  const gold = new THREE.MeshLambertMaterial({ color: "#ffd25a", emissive: new THREE.Color("#ffae1a"), emissiveIntensity: goldIntensity });
  const stone = new THREE.MeshLambertMaterial({ color: "#f4eee0" });
  const top = 0.36;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 2.3, 16), stone);
    pillar.position.set(side * 0.98, top + 1.15, 0);
    pillar.castShadow = true;
    const capital = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), gold);
    capital.position.set(side * 0.98, top + 2.36, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.6), gold);
    foot.position.set(side * 0.98, top + 0.07, 0);
    group.add(pillar, capital, foot);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.17, 14, 44, Math.PI), gold);
  arch.position.y = top + 2.43;
  arch.castShadow = true;
  group.add(arch);

  const doorMaterial = new THREE.MeshBasicMaterial({ map: textures.doorTexture(), color: "#ffe9b0", transparent: true, opacity: 0.3 + progress * 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.43), doorMaterial);
  door.position.set(0, top + 1.215, 0);
  const doorTop = new THREE.Mesh(new THREE.CircleGeometry(0.9, 36, 0, Math.PI), doorMaterial);
  doorTop.position.set(0, top + 2.43, 0);
  group.add(door, doorTop);

  const sunMaterial = new THREE.SpriteMaterial({ map: glow, color: "#fff0c0", transparent: true, opacity: 0.3 + progress * 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
  const sun = new THREE.Sprite(sunMaterial);
  sun.scale.setScalar(6.5);
  sun.position.set(0, top + 2.2, -0.5);
  const raysMaterial = new THREE.SpriteMaterial({ map: textures.raysTexture(), transparent: true, opacity: 0.2 + progress * 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  const rays = new THREE.Sprite(raysMaterial);
  rays.scale.setScalar(10);
  rays.position.set(0, top + 2.2, -0.7);
  group.add(sun, rays);

  const crestMaterial = new THREE.SpriteMaterial({ map: textures.starTexture(), color: "#ffe9a0", transparent: true, opacity: 0.6 + progress * 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  const crest = new THREE.Sprite(crestMaterial);
  crest.position.set(0, top + 3.75, 0);
  crest.scale.setScalar(1);
  group.add(crest);

  // Sparks rising in the doorway.
  const sparkCount = kit.quality.tier === "low" ? 14 : 28;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkSeed = Array.from({ length: sparkCount }, (_, i) => ({ x: (Math.sin(i * 12.9898) * 43758.5453) % 1, speed: 0.25 + ((i * 0.37) % 0.5), phase: (i * 0.618) % 1 }));
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute("position", new THREE.BufferAttribute(sparkPositions, 3));
  const sparks = new THREE.Points(sparkGeometry, new THREE.PointsMaterial({ map: glow, color: "#fff3c4", size: 0.14, transparent: true, opacity: 0.4 + progress * 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false;
  group.add(sparks);

  const hit = hitArea(new THREE.BoxGeometry(3.2, 3.4, 2.2), { kind: "gate" });
  hit.position.set(0, 1.9, 0);
  group.add(hit);
  pickables.push(hit);
  group.lookAt(new THREE.Vector3(gate.x, gate.y, gate.z + 10));
  kit.scene.add(group);

  kit.updaters.push((_dt, time) => {
    raysMaterial.rotation = time * 0.05;
    crest.position.y = top + 3.75 + Math.sin(time * 1.6) * 0.08;
    crestMaterial.rotation = time * 0.3;
    for (let i = 0; i < sparkCount; i += 1) {
      const seed = sparkSeed[i];
      const k = (time * seed.speed * 0.3 + seed.phase) % 1;
      sparkPositions[i * 3] = Math.abs(seed.x) * 1.5 * (i % 2 ? 1 : -1) * (0.6 + 0.4 * Math.sin(time + i));
      sparkPositions[i * 3 + 1] = top + k * 2.8;
      sparkPositions[i * 3 + 2] = 0.1;
    }
    sparkGeometry.attributes.position.needsUpdate = true;
  });
  return group;
}

// ---------------------------------------------------------------------------------------------------------------------
// Chests: ornaments, except the one chest of the day

function chestBase(): THREE.BufferGeometry {
  return merge([
    part(new THREE.BoxGeometry(0.92, 0.46, 0.6), "#b4733f", matrixAt(0, 0.23, 0), 0.22, 401),
    part(new THREE.BoxGeometry(0.98, 0.07, 0.66), "#6e4528", matrixAt(0, 0.035, 0), 0.1, 402),
    part(new THREE.BoxGeometry(0.1, 0.46, 0.64), "#e8b44a", matrixAt(-0.34, 0.23, 0), 0.1, 403),
    part(new THREE.BoxGeometry(0.1, 0.46, 0.64), "#e8b44a", matrixAt(0.34, 0.23, 0), 0.1, 404),
    part(new THREE.BoxGeometry(0.15, 0.17, 0.05), "#f1c85a", matrixAt(0, 0.37, 0.31), 0.1, 405),
    part(new THREE.BoxGeometry(0.035, 0.07, 0.055), "#4a3320", matrixAt(0, 0.365, 0.315), 0, 406)
  ]);
}

function chestLid(): THREE.BufferGeometry {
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

export type ChestActor = { tier: number; real: boolean; spot: Spot; stand: Spot; open: (seconds?: number) => void };

export function buildChests(kit: Kit, realTier: number | null, pickables: THREE.Object3D[], bursts: Bursts): ChestActor[] {
  const glow = textures.glowTexture();
  const beam = textures.beamTexture();
  const baseGeometry = chestBase();
  const lidGeometry = chestLid();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const hitGeometry = new THREE.BoxGeometry(1.4, 0.8, 1.1);
  type Live = { group: THREE.Group; lid: THREE.Group; inner: THREE.Sprite; amount: number; openFor: number; real: boolean; column: THREE.Mesh | null; halo: THREE.Sprite | null };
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
    const liveItem: Live = { group, lid, inner, amount: 0, openFor: 0, real, column, halo };
    live.push(liveItem);
    const stand = { x: spot.x - l.dir * 1.2, z: spot.z - 0.25 };
    actors.push({
      tier: index,
      real,
      spot,
      stand,
      open(seconds = 3.2) {
        if (liveItem.openFor > 0.5) return;
        liveItem.openFor = seconds;
        bursts.emit(new THREE.Vector3(spot.x, l.tier.y + 0.5, spot.z), real ? "#ffd25a" : "#ffe9a0", 34, 1.2);
      }
    });
  });
  kit.updaters.push((dt, time) => {
    for (const item of live) {
      if (item.openFor > 0) item.openFor -= dt;
      const target = item.openFor > 0 ? 1 : 0;
      item.amount += (target - item.amount) * Math.min(1, dt * 8);
      item.lid.rotation.x = -item.amount * 1.85;
      item.inner.material.opacity = item.amount * 0.95;
      if (item.halo) {
        item.halo.material.opacity = 0.45 + Math.sin(time * 2.4) * 0.18;
        item.group.position.y += 0;
      }
      if (item.column) (item.column.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(time * 2) * 0.06 + item.amount * 0.3;
    }
  });
  return actors;
}
