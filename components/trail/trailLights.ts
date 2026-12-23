import * as THREE from "three";
import * as textures from "./trailTextures";
import { isFreeAt } from "@/lib/trailScene";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

/**
 * Lights of the person's own road on the home terrace: one lamp for every day with a finished task (a missed day puts nothing out)
 * and a beacon with the main wish. Purely a picture of what is real; nothing here pays or opens anything.
 */
export function buildWayLights(kit: Kit, tier: number, options: { lamps: number; today: boolean; wish?: string; anchor: { x: number; z: number } }): void {
  const { scene, layout } = kit;
  const l = layout.tiers[tier];
  if (!l) return;
  const y = l.tier.y;
  const glow = textures.glowTexture();
  const spots: Array<{ x: number; y: number; z: number; newest: boolean }> = [];
  const posts: THREE.BufferGeometry[] = [];
  const count = Math.max(0, Math.min(14, Math.floor(options.lamps)));
  // Lamps stand in an arc just in front of the hero's start (the camera looks from there), the beacon to the side.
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
  for (let i = 0; i < count; i += 1) {
    // Today's lamp in the middle, older ones fan out to the sides.
    const angle = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.34;
    const spot = spotNear(1.9, angle, 0.28);
    if (!spot) continue;
    kit.avoid[tier].push({ ...spot, r: 0.28 });
    kit.blockers[tier].push({ ...spot, r: 0.28 });
    posts.push(part(new THREE.CylinderGeometry(0.025, 0.035, 0.8, 5), "#6a5a4a", matrixAt(spot.x, y + 0.4, spot.z)));
    posts.push(part(new THREE.SphereGeometry(0.09, 8, 6), "#ffe3a0", matrixAt(spot.x, y + 0.86, spot.z)));
    spots.push({ x: spot.x, y: y + 0.86, z: spot.z, newest: i === 0 && options.today });
  }
  if (posts.length) {
    const mesh = new THREE.Mesh(merge(posts), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("#ffb25c"), emissiveIntensity: 0.35 }));
    mesh.castShadow = false;
    scene.add(mesh);
    const positions = new Float32Array(spots.length * 3);
    spots.forEach((spot, i) => { positions[i * 3] = spot.x; positions[i * 3 + 1] = spot.y; positions[i * 3 + 2] = spot.z; });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ map: glow, color: "#ffc86a", size: 1.25, sizeAttenuation: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);
    if (!kit.quality.reduced) kit.updaters.push((_dt, time) => { material.size = 1.25 + Math.sin(time * 2.2) * 0.08; });
  }
  if (options.wish) {
    const spot = spotNear(2.9, Math.PI * 0.9, 0.4);
    if (!spot) return;
    kit.avoid[tier].push({ ...spot, r: 0.4 });
    kit.blockers[tier].push({ ...spot, r: 0.4 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 3.4, 6), new THREE.MeshLambertMaterial({ color: "#6a5a4a" }));
    pole.position.set(spot.x, y + 1.7, spot.z);
    pole.castShadow = true;
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.starTexture(), color: "#ffe9a8", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    star.scale.setScalar(1.15);
    star.position.set(spot.x, y + 3.55, spot.z);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: wishTexture(options.wish), transparent: true, depthWrite: false, fog: false }));
    sign.scale.set(3.4, 0.85, 1);
    sign.position.set(spot.x, y + 2.75, spot.z);
    scene.add(pole, star, sign);
    if (!kit.quality.reduced) kit.updaters.push((_dt, time) => { star.scale.setScalar(1.15 + Math.sin(time * 1.8) * 0.12); star.material.rotation = time * 0.25; });
  }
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
