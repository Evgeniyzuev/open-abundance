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
    if (box.max.y < center.y - length * 0.03 || box.max.y > center.y + length * 0.65 ||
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
  const hem = center.y - 0.68 * length;
  const navy = new THREE.Color(0x24243c), trim = new THREE.Color(0xed5269);
  const segments = 48;
  for (const thigh of [l, r]) {
    const sign = Math.sign(thigh.x - center.x);
    const start = xyz.length / 3;
    for (let row = 0; row <= 24; row++) {
      const t = row / 24;
      const y = THREE.MathUtils.lerp(waist, hem, t);
      // Riya's upper thighs are cut away under the pencil skirt. Keep the two
      // half ellipses joined through the seat, then round each cuff separately.
      const split = THREE.MathUtils.smoothstep(t, 0.60, 0.83);
      const hip = THREE.MathUtils.smoothstep(t, 0, 0.66);
      const radius = width * (0.70 + 0.32 * hip);
      const shift = midZ + depth * (0.23 - 0.29 * hip + 0.10 * split);
      for (let i = 0; i < segments; i++) {
        const angle = 2 * Math.PI * i / segments;
        const x = Math.cos(angle), z = Math.sin(angle);
        const outer = Math.max(0, x);
        const across = THREE.MathUtils.lerp(radius * outer, width * (0.55 + 0.47 * x), split);
        const dz = THREE.MathUtils.lerp(z * (0.82 + 0.13 * hip), z * 0.78, split);
        xyz.push(center.x + sign * across, y, shift + depth * dz);
        // Both sides of the centre seam must deform identically during wide steps.
        const leg = THREE.MathUtils.smoothstep(t, 0.12, 0.60);
        const own = 0.5 + 0.5 * Math.max(split, THREE.MathUtils.smoothstep(outer, 0, 0.45));
        joints.push(0, thigh === l ? 1 : 2, thigh === l ? 2 : 1, 0);
        weights.push(1 - leg, leg * own, leg * (1 - own), 0);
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
  // Riya's shirt tail follows the thighs under the old skirt. Tuck it into
  // the waistband in studio only, preserving the original mesh for portraits.
  const shirt = vrm.scene.getObjectByName("Close_collar_short_sleeves_shirt");
  let tuck: ((active: boolean) => void) | undefined;
  if (shirt instanceof THREE.SkinnedMesh) {
    const original = shirt.geometry;
    const hipIndex = shirt.skeleton.bones.indexOf(hips);
    if (hipIndex >= 0) {
      const fitted = original.clone();
      const { position: pos, skinIndex, skinWeight } = fitted.attributes;
      // The stored positions are not heights: the model files are quantized (each mesh fits [-1, 1]) and the bind
      // matrices carry the real size. Read where each vertex really is at rest, and write a tucked one back as seen
      // through the hips bone alone. Comparing raw positions with the waist put the whole shirt below it, so it was
      // glued to the hips in its T-pose shape, a third narrower, with the sleeves sticking out like wings.
      const throughHips = new THREE.Matrix4().multiplyMatrices(shirt.matrixWorld, shirt.bindMatrixInverse)
        .multiply(new THREE.Matrix4().multiplyMatrices(hips.matrixWorld, shirt.skeleton.boneInverses[hipIndex]))
        .multiply(shirt.bindMatrix).invert();
      const point = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        shirt.getVertexPosition(i, point).applyMatrix4(shirt.matrixWorld);
        if (point.y >= waist) continue;
        const inset = THREE.MathUtils.smoothstep(waist - point.y, 0, length * 0.08);
        point.x += (center.x - point.x) * inset * 0.35;
        point.z += (center.z - point.z) * inset * 0.35;
        point.applyMatrix4(throughHips);
        pos.setXYZ(i, point.x, point.y, point.z);
        skinIndex.setXYZW(i, hipIndex, 0, 0, 0);
        skinWeight.setXYZW(i, 1, 0, 0, 0);
      }
      tuck = active => { shirt.geometry = active ? fitted : original; };
    }
  }
  return (active: boolean) => {
    tuck?.(active);
    shorts.visible = active;
    for (const skirt of skirts) skirt.visible = !active;
  };
}
