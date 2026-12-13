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
  const hatAnchor = anchorOn(head, 0.68);
  hatAnchor.scale.setScalar(1.2 / SCALE);
  const handHolder = new THREE.Group();
  handAnchor.add(handHolder);
  let held: THREE.Object3D | null = null;
  let hat: THREE.Object3D | null = null;
  const drop = (o: THREE.Object3D | null) => { if (o) { o.parent?.remove(o); disposeScene(o); } };

  const restCarry = carryArm.quaternion.clone();
  const restWave = waveArm.quaternion.clone();
  const spin = new THREE.Quaternion();
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const AXIS_Z = new THREE.Vector3(0, 0, 1);
  const mixer = new THREE.AnimationMixer(model);
  const idle = mixer.clipAction(source.animations.find((a) => a.name === "Idle")!).play();
  const walk = mixer.clipAction(source.animations.find((a) => a.name === "Walk")!).play();
  walk.timeScale = WALK_RATE;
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
      carry += ((carrying ? 1 : 0) - carry) * Math.min(1, dt * 8);
      // What the two loops do not have: a raised arm with something in it, a jump, a crouch and a wave.
      carryArm.quaternion.premultiply(spin.setFromAxisAngle(AXIS_X, -CARRY_RAISE * carry - pose.jump * 2.4));
      waveArm.quaternion.premultiply(spin.setFromAxisAngle(AXIS_X, -pose.jump * 2.4));
      if (pose.wave > 0) waveArm.quaternion.premultiply(spin.setFromAxisAngle(AXIS_Z, pose.wave * (Math.PI * 0.78 + Math.sin(time * 11) * 0.22)));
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
