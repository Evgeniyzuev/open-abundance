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

  // Fitted, not boxy. Cross-sections every 5 mm from the waist down, cut from the meshes' triangles at rest: the old
  // skirt (it hugs waist and seat) and the bare thighs. Positions are read through the skin: the model files are
  // quantized, so the stored values are not metres.
  const waist = bounds.max.y, fine = 0.005, lowest = center.y - 0.8 * length;
  const heights = Array.from({ length: Math.ceil((waist - lowest) / fine) + 1 }, (_, i) => waist - i * fine);
  // Only meshes that reach the hips are read vertex by vertex (head, arms, hair, shoes are skipped): their stored
  // bounds, carried to rest through the first bone, with room to spare.
  const reachesHips = (mesh: THREE.Mesh) => {
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const local = geometry.boundingBox!.clone();
    const toRest = mesh.matrixWorld.clone();
    if (mesh instanceof THREE.SkinnedMesh && mesh.skeleton.bones[0])
      toRest.multiply(mesh.bindMatrixInverse).multiply(mesh.skeleton.bones[0].matrixWorld)
        .multiply(mesh.skeleton.boneInverses[0]).multiply(mesh.bindMatrix);
    const world = local.applyMatrix4(toRest);
    return world.max.y > lowest - 0.2 && world.min.y < waist + 0.2;
  };
  const rest = new Map<THREE.Mesh, Float32Array>();
  const restOf = (mesh: THREE.Mesh) => {
    let at = rest.get(mesh);
    if (at) return at;
    const count = mesh.geometry.attributes.position.count, v = new THREE.Vector3();
    at = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      at[i * 3] = v.x; at[i * 3 + 1] = v.y; at[i * 3 + 2] = v.z;
    }
    rest.set(mesh, at);
    return at;
  };
  const slice = (mesh: THREE.Mesh, visit: (row: number, x: number, z: number) => void) => {
    const geometry = mesh.geometry, count = geometry.attributes.position.count, index = geometry.index;
    const at = restOf(mesh);
    const corners = index ? index.count : count;
    const corner = (k: number) => (index ? index.getX(k) : k);
    for (let k = 0; k + 2 < corners; k += 3) for (let e = 0; e < 3; e++) {
      const a = corner(k + e), b = corner(k + (e + 1) % 3), ya = at[a * 3 + 1], yb = at[b * 3 + 1];
      if (ya === yb || Math.max(ya, yb) < lowest || Math.min(ya, yb) > waist) continue;
      const first = Math.max(0, Math.ceil((waist - Math.max(ya, yb)) / fine));
      const last = Math.min(heights.length - 1, Math.floor((waist - Math.min(ya, yb)) / fine));
      for (let row = first; row <= last; row++) {
        const f = (heights[row] - ya) / (yb - ya);
        visit(row, at[a * 3] + (at[b * 3] - at[a * 3]) * f, at[a * 3 + 2] + (at[b * 3 + 2] - at[a * 3 + 2]) * f);
      }
    }
  };
  // Sideways reach from the middle and front/back limits per height: the old skirt, and each bare thigh.
  type Box = { x0: number; x1: number; z0: number; z1: number };
  const box = (): Box => ({ x0: Infinity, x1: 0, z0: Infinity, z1: -Infinity });
  const grow = (b: Box, x: number, z: number) => {
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
  };
  const skirtAt = heights.map(box);
  for (const mesh of skirts) slice(mesh, (row, x, z) => grow(skirtAt[row], Math.abs(x - center.x), z));
  const shirt = vrm.scene.getObjectByName("Close_collar_short_sleeves_shirt");
  const thighAt = [heights.map(box), heights.map(box)];
  const leftSign = Math.sign(l.x - center.x);
  const legMeshes: THREE.SkinnedMesh[] = [];
  vrm.scene.traverse(obj => {
    if (obj instanceof THREE.SkinnedMesh && obj.visible && obj !== shirt && !skirts.includes(obj as THREE.Mesh) &&
        !Array.isArray(obj.material) && !(obj.material.alphaTest > 0) && !obj.material.transparent && reachesHips(obj))
      legMeshes.push(obj);
  });
  for (const obj of legMeshes) {
    slice(obj, (row, x, z) => {
      const dx = x - center.x;
      if (Math.abs(dx) < 0.005 || Math.abs(dx) > width * 1.15 || z < bounds.min.z || z > bounds.max.z) return;
      grow(thighAt[Math.sign(dx) === leftSign ? 0 : 1][row], Math.abs(dx), z);
    });
  }
  // The crotch is where both thighs first show a whole ring of skin (Riya's upper thighs are cut away under the
  // skirt). The seat narrows into the two thighs just above it, the legs open just below it, and end 7 cm lower.
  const whole = (b: Box) => b.x1 > 0 && b.x0 < b.x1 * 0.5;
  const crotchRow = heights.findIndex((_, row) => whole(thighAt[0][row]) && whole(thighAt[1][row]));
  if (crotchRow < 0 || !skirtAt.some((b) => b.x1 > 0)) return null;
  const crotch = heights[crotchRow], band = 0.06;
  const hem = Math.max(lowest + fine, crotch - 0.07);
  // A short moving average over the 5 mm rows keeps the outline even; rows with nothing borrow the nearest.
  const around = (list: Box[], y: number, span: number, ok: (b: Box) => boolean) => {
    const row = THREE.MathUtils.clamp(Math.round((waist - y) / fine), 0, list.length - 1);
    let picked: Box[] = [];
    for (let d = -span; d <= span; d++) if (list[row + d] && ok(list[row + d])) picked.push(list[row + d]);
    for (let d = 1; !picked.length && d < list.length; d++) picked = [list[row - d], list[row + d]].filter((b) => b && ok(b));
    const mean = (key: keyof Box) => picked.reduce((sum, b) => sum + b[key], 0) / picked.length;
    return { x0: mean("x0"), x1: mean("x1"), z0: mean("z0"), z1: mean("z1") };
  };
  const xyz: number[] = [], indices: number[] = [], joints: number[] = [], weights: number[] = [], colors: number[] = [];
  const navy = new THREE.Color(0x24243c), trim = new THREE.Color(0xed5269);
  const segments = 48, rows = 24, ease = 0.006, cuffEase = 0.008;
  // Slightly fuller than an ellipse, so the corners of hips and thighs stay inside.
  const bend = (c: number, n: number) => Math.sign(c) * Math.abs(c) ** (2 / n);
  // The skin of the upper legs with its bone weights: where the shorts lie on the thigh they borrow those weights, so
  // they move the way the leg under them does and the skin cannot slip through in a wide step.
  const bones: THREE.Bone[] = [hips, left, right];
  const slot = (bone: THREE.Bone) => {
    const at = bones.indexOf(bone);
    return at >= 0 ? at : bones.push(bone) - 1;
  };
  const points: number[] = [], bound: number[] = [];  // x, y, z and four [bone slot, weight] per skin point
  for (const obj of legMeshes) {
    const { skinIndex, skinWeight } = obj.geometry.attributes;
    if (!skinIndex || !skinWeight) continue;
    const at = restOf(obj);
    for (let i = 0; i < at.length / 3; i++) {
      const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2], dx = x - center.x;
      if (y < hem - 0.03 || y > crotch + band || Math.abs(dx) < 0.005 || Math.abs(dx) > width * 1.15 ||
          z < bounds.min.z || z > bounds.max.z) continue;
      points.push(x, y, z);
      for (let j = 0; j < 4; j++) {
        const w = skinWeight.getComponent(i, j), bone = obj.skeleton.bones[skinIndex.getComponent(i, j)];
        bound.push(w > 0 && bone ? slot(bone) : 0, w > 0 && bone ? w : 0);
      }
    }
  }
  const mix = new Float64Array(bones.length), near = [0, 0, 0, 0], nearD = [0, 0, 0, 0];
  for (const [k, thigh] of [l, r].entries()) {
    const sign = Math.sign(thigh.x - center.x);
    // A little more room near the crotch, where skin and shorts follow the hip and thigh bones differently.
    const legAt = (y: number) => {
      const b = around(thighAt[k], Math.min(y, crotch), 2, whole);
      const room = cuffEase + 0.006 * THREE.MathUtils.smoothstep(y, hem, crotch);
      return { cx: (b.x0 + b.x1) / 2, rx: (b.x1 - b.x0) / 2 + room, cz: (b.z0 + b.z1) / 2, rz: (b.z1 - b.z0) / 2 + room };
    };
    const seam = legAt(crotch).cx;
    const start = xyz.length / 3;
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const y = THREE.MathUtils.lerp(waist, hem, t);
      // Seat: the skirt's outline at this height, never wider than the thigh where the thigh shows; the two halves
      // meet on a flat centre seam.
      const skirtBox = around(skirtAt, y, 5, (b) => b.x1 > 0);
      const bare = thighAt[k][THREE.MathUtils.clamp(Math.round((waist - y) / fine), 0, heights.length - 1)];
      const out = Math.min(skirtBox.x1, bare.x1 > 0 ? bare.x1 : Infinity) + ease;
      const front = skirtBox.z1 + ease, back = skirtBox.z0 - ease, mid = (front + back) / 2, half = (front - back) / 2;
      // Both thighs together (each cuff, joined by a flat front, centre seam and flat back), then each cuff alone.
      const cuff = legAt(y);
      const toSeat = y > crotch ? THREE.MathUtils.smoothstep(crotch + band - y, 0, band) : 1;
      const open = THREE.MathUtils.smoothstep(crotch - y, 0, 0.02);
      // Below the crotch each leg follows its own thigh almost at once, before the shape has fully opened.
      const apart = THREE.MathUtils.smoothstep(crotch - y, 0, 0.008);
      for (let i = 0; i < segments; i++) {
        const angle = 2 * Math.PI * i / segments;
        const x = Math.cos(angle), z = Math.sin(angle);
        const seatX = x >= 0 ? out * bend(x, 2.2) : 0, seatZ = mid + half * bend(z, 2.2);
        const cuffX = cuff.cx + cuff.rx * bend(x, 2.3), cuffZ = cuff.cz + cuff.rz * bend(z, 2.3);
        let bothX = cuffX, bothZ = cuffZ;
        if (x < 0) {
          const run = (angle - Math.PI / 2) / Math.PI * (2 * cuff.cx + 2 * cuff.rz);
          if (run < cuff.cx) { bothX = cuff.cx - run; bothZ = cuff.cz + cuff.rz; }
          else if (run < cuff.cx + 2 * cuff.rz) { bothX = 0; bothZ = cuff.cz + cuff.rz - (run - cuff.cx); }
          else { bothX = run - cuff.cx - 2 * cuff.rz; bothZ = cuff.cz - cuff.rz; }
        }
        const lerp = THREE.MathUtils.lerp;
        const across = y > crotch ? lerp(seatX, bothX, toSeat) : lerp(bothX, cuffX, open);
        const along = y > crotch ? lerp(seatZ, bothZ, toSeat) : lerp(bothZ, cuffZ, open);
        xyz.push(center.x + sign * across, y, along);
        // Both sides of the centre seam must deform identically during wide steps.
        const leg = THREE.MathUtils.smoothstep(t, 0.12, 0.60);
        const mine = 0.5 + 0.5 * Math.max(apart, THREE.MathUtils.smoothstep(across, 0, seam));
        mix.fill(0);
        mix[0] = 1 - leg;
        mix[thigh === l ? 1 : 2] = leg * mine;
        mix[thigh === l ? 2 : 1] = leg * (1 - mine);
        // Near the skin, its weights (the four nearest skin points, by distance). The joined centre seam above the
        // crotch keeps the shared weights.
        const px = center.x + sign * across;
        let found = 0;
        if (y < crotch + band + 0.035) for (let n = 0; n < points.length / 3; n++) {
          const ex = points[n * 3] - px, ey = points[n * 3 + 1] - y, ez = points[n * 3 + 2] - along;
          const d = ex * ex + ey * ey + ez * ez;
          if (found === 4 && d >= nearD[3]) continue;
          let j = Math.min(found, 3);
          while (j > 0 && nearD[j - 1] > d) { nearD[j] = nearD[j - 1]; near[j] = near[j - 1]; j--; }
          nearD[j] = d; near[j] = n; found = Math.min(4, found + 1);
        }
        const close = found ? 1 - THREE.MathUtils.smoothstep(Math.sqrt(nearD[0]), 0.015, 0.035) : 0;
        const borrow = x < 0 ? Math.min(close, apart) : close;
        if (borrow > 0) {
          for (let j = 0; j < mix.length; j++) mix[j] *= 1 - borrow;
          let total = 0;
          for (let j = 0; j < found; j++) total += 1 / (Math.sqrt(nearD[j]) + 0.002);
          for (let j = 0; j < found; j++) {
            const share = borrow / (Math.sqrt(nearD[j]) + 0.002) / total;
            for (let b = 0; b < 4; b++) mix[bound[near[j] * 8 + b * 2]] += share * bound[near[j] * 8 + b * 2 + 1];
          }
        }
        const top = Array.from(mix.keys()).sort((a, b) => mix[b] - mix[a]).slice(0, 4);
        const sum = top.reduce((total, j) => total + mix[j], 0) || 1;
        for (const j of top) { joints.push(j); weights.push(mix[j] / sum); }
        for (let j = top.length; j < 4; j++) { joints.push(0); weights.push(0); }
        const color = (i === 0 || i === 1 || row === rows - 1) ? trim : navy;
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
  shorts.bind(new THREE.Skeleton(bones));
  shorts.visible = false;
  // Riya's shirt tail follows the thighs under the old skirt. Tuck it into
  // the waistband in studio only, preserving the original mesh for portraits.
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
