import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";

// Build only on a licensed rig with an isolated skirt. Never hide a merged body.
export function studioShorts(vrm: VRM) {
  const hips = vrm.humanoid.getRawBoneNode("hips");
  const left = vrm.humanoid.getRawBoneNode("leftUpperLeg");
  const right = vrm.humanoid.getRawBoneNode("rightUpperLeg");
  const knee = vrm.humanoid.getRawBoneNode("leftLowerLeg");
  if (!(hips instanceof THREE.Bone) || !(left instanceof THREE.Bone) || !(right instanceof THREE.Bone) || !knee) return null;
  vrm.scene.updateMatrixWorld(true);
  const position = (bone: THREE.Object3D) => bone.getWorldPosition(new THREE.Vector3());
  const l = position(left), r = position(right), length = l.distanceTo(position(knee));
  const center = l.clone().lerp(r, 0.5);
  if (!(length > 0.2 && length < 0.75)) return null;
  const skirts: THREE.Mesh[] = [];
  vrm.scene.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible || Array.isArray(obj.material)) return;
    if (!/skirt|jupe|スカート|юбк/i.test(obj.name + " " + obj.material.name)) return;
    const box = new THREE.Box3().setFromObject(obj, true);
    if (box.max.y < center.y + length * 0.1 || box.max.y > center.y + length * 0.65 ||
        box.min.y > center.y - length * 0.18 || box.min.y < center.y - length * 1.05 ||
        box.min.x > center.x - length * 0.26 || box.max.x < center.x + length * 0.26) return;
    skirts.push(obj);
  });
  if (!skirts.length) return null;
  const bounds = new THREE.Box3();
  for (const mesh of skirts) bounds.expandByObject(mesh, true);
  const width = (bounds.max.x - bounds.min.x) / 2;
  const depth = (bounds.max.z - bounds.min.z) / 2;
  if (width < length * 0.34 || width > length * 0.72 || depth < length * 0.18 || depth > length * 0.55) return null;

  // Separate legs, a shared waist and a flat centre seam above the crotch.
  const xyz: number[] = [], indices: number[] = [], joints: number[] = [], weights: number[] = [], colors: number[] = [];
  const waist = bounds.max.y, midZ = (bounds.min.z + bounds.max.z) / 2;
  const hem = Math.min(bounds.min.y - 0.008, center.y - 0.46 * length);
  const navy = new THREE.Color(0x24243c), trim = new THREE.Color(0xed5269);
  const segments = 48;
  for (const thigh of [l, r]) {
    const sign = Math.sign(thigh.x - center.x);
    const start = xyz.length / 3;
    for (let row = 0; row <= 24; row++) {
      const t = row / 24;
      const y = THREE.MathUtils.lerp(waist, hem, t);
      const h = (center.y - y) / length;
      const split = THREE.MathUtils.smoothstep(h, -0.07, 0.17);
      const radius = width * (0.85 + 0.17 * THREE.MathUtils.smoothstep(t, 0, 0.38));
      for (let i = 0; i < segments; i++) {
        const angle = 2 * Math.PI * i / segments;
        const x = Math.cos(angle), z = Math.sin(angle);
        const outer = (1 + x) / 2;
        const tube = 0.52 - 0.08 * t;
        const across = THREE.MathUtils.lerp(radius * outer, Math.abs(thigh.x - center.x) + width * tube * x, split);
        const front = (i === segments / 2 ? 0 : Math.sign(z)) * Math.sqrt(1 - outer * outer);
        const dz = THREE.MathUtils.lerp(front, z * (0.92 - 0.19 * t), split);
        xyz.push(center.x + sign * across, y, midZ + depth * dz * (0.88 + 0.15 * Math.sin(Math.PI * t)));
        const leg = THREE.MathUtils.smoothstep(h, -0.14, 0.19);
        joints.push(0, thigh === l ? 1 : 2, 0, 0);
        weights.push(1 - leg, leg, 0, 0);
        const color = (i === 0 || i === 1 || row === 23) ? trim : navy;
        colors.push(color.r, color.g, color.b);
        if (!row) continue;
        const a = start + (row - 1) * segments + i;
        const b = start + (row - 1) * segments + (i + 1) % segments;
        if (sign > 0) indices.push(a,b,a+segments,b,b+segments,a+segments);
        else indices.push(a,a+segments,b,b,a+segments,b+segments);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(joints, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
  geo.computeVertexNormals();
  const shorts = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.88, side: THREE.DoubleSide,
  }));
  shorts.name = "Nova studio shorts";
  shorts.frustumCulled = false;
  geo.applyMatrix4(vrm.scene.matrixWorld.clone().invert());
  vrm.scene.add(shorts);
  shorts.bind(new THREE.Skeleton([hips, left, right]));
  shorts.visible = false;
  return (active: boolean) => {
    shorts.visible = active;
    for (const skirt of skirts) skirt.visible = !active;
  };
}
