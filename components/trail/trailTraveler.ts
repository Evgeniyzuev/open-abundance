import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { blobShadow, type HeroLoadout, type HeroPose, type HeroRig } from "./trailActors";
import { hitArea } from "./trailProps";
import { disposeScene } from "./trailWorld";

/** The skinned «Путешественник» (public/models/traveler.glb, source in docs/assets/expedition/traveler): an optional look of the hero. */
export const TRAVELER_URL = "/models/traveler.glb";
const SCALE = 0.62;
/** The clip walks 0.95 m per cycle second at scale 1; the hero's speed (3.4) must match it so the feet do not slide. */
const WALK_RATE = 3.4 / (0.95 * SCALE);
const CARRY_RAISE = 0.5;

let cached: Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> | null = null;
export const loadTraveler = () => (cached ??= new GLTFLoader().loadAsync(TRAVELER_URL).then((gltf) => ({ scene: gltf.scene, animations: gltf.animations })));

export function buildTravelerHero(source: { scene: THREE.Group; animations: THREE.AnimationClip[] }, blob: THREE.Texture | null): HeroRig {
  const model = SkeletonCloneSafe(source.scene);
  model.scale.setScalar(SCALE);
  model.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
  });
  // The model's own knitted cap and jacket are painted into the mesh: a hat from the backpack hides the cap (its vertices are
  // folded into the head), a top from the backpack repaints the jacket.
  let body: THREE.SkinnedMesh | null = null;
  model.traverse((child) => { if ((child as THREE.SkinnedMesh).isSkinnedMesh) body = child as THREE.SkinnedMesh; });
  const parts = body ? findParts(body) : null;
  const group = new THREE.Group();
  group.add(model);
  const hit = hitArea(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 10), { kind: "hero" });
  hit.position.y = 0.65;
  group.add(hit);
  let blobMesh: THREE.Mesh | null = null;
  if (blob) {
    blobMesh = blobShadow(blob, 0.55);
    group.add(blobMesh);
  }
  const bone = (name: string) => model.getObjectByName(name) as THREE.Bone;
  const head = bone("Head");
  const handBone = bone("SleeveR");
  const carryArm = bone("ArmR");
  const waveArm = bone("ArmL");
  // Anchors that keep the world axes of the bind pose, so items sit as they do on the primitive hero (scaled back to its size).
  const anchorOn = (parent: THREE.Object3D, y: number) => {
    model.updateMatrixWorld(true);
    const anchor = new THREE.Group();
    const q = parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    anchor.quaternion.copy(q);
    anchor.position.y = y;
    anchor.scale.setScalar(1 / SCALE);
    parent.add(anchor);
    return anchor;
  };
  const handAnchor = anchorOn(handBone, 0.12);
  const hatAnchor = anchorOn(head, 0.58);
  hatAnchor.scale.setScalar(1.2 / SCALE);
  const handHolder = new THREE.Group();
  handAnchor.add(handHolder);
  let held: THREE.Object3D | null = null;
  let hat: THREE.Object3D | null = null;
  const drop = (o: THREE.Object3D | null) => { if (o) { o.parent?.remove(o); disposeScene(o); } };

  const restCarry = carryArm.quaternion.clone();
  const restWave = waveArm.quaternion.clone();
  // The Idle loop keeps the arms trembling; standing still they stay at rest and only the walk moves them.
  const calmBones = ["ArmL", "ArmR", "SleeveL", "SleeveR"].map((name) => ({ bone: bone(name), rest: bone(name).quaternion.clone() }));
  const spin = new THREE.Quaternion();
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  const mixer = new THREE.AnimationMixer(model);
  const idle = mixer.clipAction(source.animations.find((a) => a.name === "Idle")!).play();
  const walk = mixer.clipAction(source.animations.find((a) => a.name === "Walk")!).play();
  walk.timeScale = WALK_RATE * 0.47; // a calmer cadence (about 0.3 s a cycle): the full rate looked like fussing
  const carriedPose = carryArm.quaternion.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -CARRY_RAISE));
  let carrying = false;
  let carry = 0;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return {
    group,
    hit,
    equip(next: HeroLoadout) {
      drop(held);
      held = null;
      if (next.hand) {
        const { object, hold } = next.hand;
        handHolder.position.set(hold.x ?? 0, hold.y ?? 0, hold.z ?? 0);
        handHolder.rotation.set((hold.handTilt ?? hold.tilt) + CARRY_RAISE, 0, hold.roll ?? 0);
        object.rotation.y = hold.spin ?? 0;
        handHolder.add(object);
        held = object;
      }
      carrying = next.hand !== null;
      if (parts) { setCapHidden(parts, Boolean(next.hat), Boolean(next.hat?.coversHair)); setJacket(parts, next.top?.color ?? null); }
      drop(hat);
      hat = null;
      if (next.hat) {
        hatAnchor.add(next.hat.object);
        hat = next.hat.object;
      }
    },
    animate(dt: number, time: number, pose: HeroPose) {
      const w = Math.min(1, pose.walk);
      idle.setEffectiveWeight(1 - w);
      walk.setEffectiveWeight(w);
      // Bones the loops do not move go back to rest first, so the raised arm does not add up from frame to frame.
      carryArm.quaternion.copy(restCarry);
      waveArm.quaternion.copy(restWave);
      mixer.update(dt);
      for (const { bone: arm, rest } of calmBones) arm.quaternion.slerp(rest, 1 - w);
      carry += ((carrying ? 1 : 0) - carry) * Math.min(1, dt * 8);
      // What the two loops do not have: a raised arm with something in it, a jump, a crouch and a wave.
      // Something in the hand: the arm holds one raised pose and does not swing with the walk.
      carryArm.quaternion.slerp(carriedPose, carry);
      carryArm.quaternion.premultiply(spin.setFromAxisAngle(AXIS_X, -pose.jump * 2.4));
      waveArm.quaternion.premultiply(spin.setFromAxisAngle(AXIS_X, -pose.jump * 2.4));
      if (pose.wave > 0) waveArm.quaternion.premultiply(spin.setFromAxisAngle(AXIS_Z, pose.wave * (Math.PI * 0.78 + Math.sin(time * 6) * 0.1)));
      model.scale.set(SCALE, SCALE * (1 - pose.crouch * 0.12 + pose.jump * 0.05), SCALE);
      if (blobMesh) {
        blobMesh.position.y = 0.04 - pose.lift;
        blobMesh.scale.setScalar(Math.max(0.35, 1 - pose.lift * 0.25));
      }
    }
  };
}

function SkeletonCloneSafe(root: THREE.Group): THREE.Group {
  // The loaded scene is shared between openings: a skinned model must be cloned with its own skeleton.
  return cloneSkinned(root) as THREE.Group;
}
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

type Parts = { mesh: THREE.SkinnedMesh; cap: number[]; jacket: number[]; shade: number[]; home: Float32Array; paint: Float32Array; centre: THREE.Vector3 };

/** The cap (orange, high on the Head bone) and the jacket (teal, on the Coat, Arm and Sleeve bones) are found by their painted colours. */
function findParts(mesh: THREE.SkinnedMesh): Parts | null {
  const geometry = mesh.geometry.clone();
  mesh.geometry = geometry;
  const { position, color, skinIndex } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  if (!position || !color || !skinIndex) return null;
  const names = mesh.skeleton.bones.map((bone) => bone.name);
  const cap: number[] = [];
  const jacket: number[] = [];
  const shade: number[] = [];
  const centre = new THREE.Vector3();
  let heads = 0;
  for (let i = 0; i < position.count; i += 1) {
    const bone = names[skinIndex.getX(i)];
    const [r, g, b] = [color.getX(i), color.getY(i), color.getZ(i)];
    if (bone === "Head") {
      const y = position.getY(i);
      // The knitted cap: its orange, the yellow knit trim and the dark-blue lamp band on the forehead (a hat from the backpack
      // must not show any of them, or the two hats merge into one).
      const orange = y > 1.55 && r >= 0.8 && g > 0.15 && g < 0.7 && b <= 0.15;
      const trim = y > 1.6 && r > 0.95 && g > 0.85 && b > 0.4 && b < 0.6;
      const band = y > 1.6 && r < 0.05 && g < 0.05 && b > 0.07 && b < 0.15;
      if (orange || trim || band) cap.push(i);
      else { centre.add(new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i))); heads += 1; }
    } else if (/^(Coat|ArmL|ArmR|SleeveL|SleeveR)$/.test(bone) && r < 0.05 && g > 0.1 && g < 0.3 && b > g && b - g < 0.06) { jacket.push(i); shade.push(g > 0.2 ? 1 : 0.55); }
  }
  if (heads) centre.divideScalar(heads);
  // Attributes may be stored as normalised integers: always go through get/set, never the raw array.
  const read = (attribute: THREE.BufferAttribute) => { const out = new Float32Array(attribute.count * 3); for (let i = 0; i < attribute.count; i += 1) { out[i * 3] = attribute.getX(i); out[i * 3 + 1] = attribute.getY(i); out[i * 3 + 2] = attribute.getZ(i); } return out; };
  return { mesh, cap, jacket, shade, home: read(position), paint: read(color), centre };
}

const HAIR = new THREE.Color(0.045, 0.02, 0.03);

/** Under a hat the knitted cap turns into hair of the same shape, so there is no bald head and nothing floats. A hat that covers the hair
 * (cap, beanie, straw hat, wizard hat) also presses the dome down to the skull, so the dome does not poke out above or through it. */
function setCapHidden(parts: Parts, hidden: boolean, flat = false) {
  const color = parts.mesh.geometry.attributes.color;
  const position = parts.mesh.geometry.attributes.position;
  let base = Infinity;
  for (const i of parts.cap) base = Math.min(base, parts.home[i * 3 + 1]);
  for (const i of parts.cap) {
    if (hidden) color.setXYZ(i, HAIR.r, HAIR.g, HAIR.b);
    else color.setXYZ(i, parts.paint[i * 3], parts.paint[i * 3 + 1], parts.paint[i * 3 + 2]);
    const y = parts.home[i * 3 + 1];
    position.setY(i, hidden && flat ? base + (y - base) * 0.45 : y);
  }
  color.needsUpdate = true;
  position.needsUpdate = true;
}

function setJacket(parts: Parts, hex: string | null) {
  const color = parts.mesh.geometry.attributes.color;
  const paint = hex ? new THREE.Color(hex) : null;
  parts.jacket.forEach((i, n) => {
    if (paint) color.setXYZ(i, paint.r * parts.shade[n], paint.g * parts.shade[n], paint.b * parts.shade[n]);
    else color.setXYZ(i, parts.paint[i * 3], parts.paint[i * 3 + 1], parts.paint[i * 3 + 2]);
  });
  color.needsUpdate = true;
}
