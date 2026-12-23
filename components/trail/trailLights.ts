import * as THREE from "three";
import * as textures from "./trailTextures";
import { isFreeAt } from "@/lib/trailScene";
import { hitArea } from "./trailProps";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

/**
 * Lights of the person's own road on the home terrace: one lamp for every day with a finished task (a missed day puts nothing out),
 * and, by the gate, the beacon of the main wish. Purely a picture of what is real; nothing here pays or opens anything.
 */
export function buildWayLights(kit: Kit, tier: number, options: { lamps: number; today: boolean; anchor: { x: number; z: number } }): void {
  const { scene, layout } = kit;
  const l = layout.tiers[tier];
  if (!l) return;
  const y = l.tier.y;
  const glow = textures.glowTexture();
  const spots: Array<{ x: number; y: number; z: number }> = [];
  const posts: THREE.BufferGeometry[] = [];
  // Lamps stand in an arc just in front of the hero's start. Today's lamp is in the middle: lit once a task is done today, otherwise a
  // dim one waits there (gently, nothing is taken away for a missed day); the older days fan out to the sides.
  const lit = Math.max(0, Math.min(14, Math.floor(options.lamps)));
  const taken = (x: number, z: number, r: number) => kit.avoid[tier].some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r);
  const spotNear = (radius0: number, angle0: number, r: number): { x: number; z: number } | null => {
    for (let ring = 0; ring < 5; ring += 1) {
      for (let k = 0; k < 9; k += 1) {
        const angle = angle0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.22;
        const x = options.anchor.x + Math.cos(angle) * (radius0 + ring * 0.55);
        const z = options.anchor.z + Math.sin(angle) * (radius0 + ring * 0.55);
        if (isFreeAt(layout, tier, x, z, r, { edge: 0.8, pathGap: 0.3 }) && !taken(x, z, r + 0.15)) return { x, z };
      }
    }
    return null;
  };
  const slots = options.today ? lit : lit + 1;
  for (let i = 0; i < slots; i += 1) {
    const angle = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.34;
    const spot = spotNear(1.9, angle, 0.28);
    if (!spot) continue;
    const waiting = !options.today && i === 0;
    kit.avoid[tier].push({ ...spot, r: 0.28 });
    kit.blockers[tier].push({ ...spot, r: 0.28 });
    posts.push(part(new THREE.CylinderGeometry(0.03, 0.04, 1.0, 5), "#6a5a4a", matrixAt(spot.x, y + 0.5, spot.z)));
    posts.push(part(new THREE.SphereGeometry(0.11, 8, 6), waiting ? "#9aa3b8" : "#ffe3a0", matrixAt(spot.x, y + 1.08, spot.z)));
    if (!waiting) spots.push({ x: spot.x, y: y + 1.08, z: spot.z });
  }
  if (posts.length) {
    const mesh = new THREE.Mesh(merge(posts), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("#ffb25c"), emissiveIntensity: 0.3 }));
    mesh.castShadow = false;
    scene.add(mesh);
  }
  if (spots.length) {
    const positions = new Float32Array(spots.length * 3);
    spots.forEach((spot, i) => { positions[i * 3] = spot.x; positions[i * 3 + 1] = spot.y; positions[i * 3 + 2] = spot.z; });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ map: glow, color: "#ffc86a", size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);
    if (!kit.quality.reduced) kit.updaters.push((_dt, time) => { material.size = 1.6 + Math.sin(time * 2.2) * 0.1; });
  }
}

/**
 * The beacon of the main wish: it stands by the gate on the summit as the goal of the whole road. A pillar of light rises from it
 * (seen from every terrace) and gets brighter with every step the Core takes towards the next level; a tap opens the wish.
 * Purely a picture: it pays and opens nothing by itself.
 */
export function buildBeacon(kit: Kit, pickables: THREE.Object3D[], options: { title: string; progress: number; tier: number }): void {
  const { scene, layout } = kit;
  const l = layout.tiers[options.tier];
  if (!l) return;
  const y = l.tier.y;
  const progress = Math.max(0, Math.min(1, options.progress));
  const gate = layout.gate;
  const taken = (x: number, z: number, r: number) => kit.avoid[options.tier].some((c) => Math.hypot(c.x - x, c.z - z) < c.r + r);
  // By the gate, on the side: the first free place around the standing spot in front of it.
  let spot: { x: number; z: number } | null = null;
  for (let ring = 0; ring < 4 && !spot; ring += 1) {
    for (let k = 0; k < 7 && !spot; k += 1) {
      const angle = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5 + (ring ? 0 : 0.1);
      const x = layout.gateStand.x + Math.sin(angle) * (3.0 + ring * 0.6) + 0.4;
      const z = layout.gateStand.z - Math.cos(angle) * 0.4 + ring * 0.2;
      if (isFreeAt(layout, options.tier, x, z, 0.45, { edge: 0.8, pathGap: 0.3 }) && !taken(x, z, 0.6)) spot = { x, z };
    }
  }
  spot ??= { x: gate.x + 3.2, z: gate.z + 1.6 };
  kit.avoid[options.tier].push({ ...spot, r: 0.5 });
  kit.blockers[options.tier].push({ ...spot, r: 0.5 });
  const group = new THREE.Group();
  group.position.set(spot.x, y, spot.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.6, 6), new THREE.MeshLambertMaterial({ color: "#6a5a4a" }));
  pole.position.y = 1.3;
  pole.castShadow = true;
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.starTexture(), color: "#ffe9a8", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  const baseScale = 0.9 + progress * 0.9;
  star.scale.setScalar(baseScale);
  star.position.y = 2.75;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: wishTexture(options.title), transparent: true, depthWrite: false, fog: false }));
  sign.scale.set(3.4, 0.85, 1);
  sign.position.y = 3.75;
  // The pillar of light: soft, tall, additive; its strength is the progress to the next level (never fully dark).
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.5, 20, 12, 1, true),
    new THREE.MeshBasicMaterial({ map: pillarTexture(), color: "#ffe29a", transparent: true, opacity: 0.18 + progress * 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  pillar.position.y = 10;
  const hit = hitArea(new THREE.CylinderGeometry(1.1, 1.1, 5.4, 8), { kind: "beacon" });
  hit.position.y = 2.7;
  group.add(pole, star, sign, pillar, hit);
  scene.add(group);
  pickables.push(hit);
  if (!kit.quality.reduced) kit.updaters.push((_dt, time) => {
    star.scale.setScalar(baseScale + Math.sin(time * 1.8) * 0.1);
    star.material.rotation = time * 0.25;
    (pillar.material as THREE.MeshBasicMaterial).opacity = 0.18 + progress * 0.42 + Math.sin(time * 1.3) * 0.04;
  });
}

/** A vertical fade: bright at the foot, gone at the top. */
function pillarTexture(): THREE.CanvasTexture {
  return textures.canvasTexture(16, 128, (c, w, h) => {
    const gradient = c.createLinearGradient(0, h, 0, 0);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.45)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
  });
}

function wishTexture(title: string): THREE.CanvasTexture {
  const text = title.length > 34 ? `${title.slice(0, 33)}…` : title;
  return textures.canvasTexture(512, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath();
    c.roundRect(8, 14, w - 16, h - 28, 34);
    c.fillStyle = "rgba(255,248,226,0.96)";
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = "#f0b52f";
    c.stroke();
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#2c2f66";
    c.font = "900 40px system-ui, -apple-system, 'Segoe UI', sans-serif";
    c.fillText(`★ ${text}`, w / 2, h / 2 + 2, w - 56);
  });
}
