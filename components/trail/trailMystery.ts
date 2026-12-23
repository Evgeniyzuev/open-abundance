import * as THREE from "three";

/**
 * Fog of discovery for the growth trail. The mountain stays crisp and pretty from far away, but what lives on it (monsters,
 * finds, chests) shows only as a dark silhouette until the hero comes near; then it is revealed with a small sparkle. The
 * scene never pays anything: this only changes how things look.
 */

/** The hero must be this close (in scene units) to see what a thing really is. */
const REVEAL_DISTANCE = 9.5;
/** And this far for it to turn into a silhouette again (a little more, so it does not flicker at the edge). */
const HIDE_DISTANCE = 11.5;

type Entry = {
  object: THREE.Object3D;
  tag: string | undefined;
  meshes: Array<{ mesh: THREE.Mesh; original: THREE.Material | THREE.Material[] }>;
  sprites: Array<{ sprite: THREE.Sprite; visible: boolean }>;
  revealed: boolean;
};

export type Mystery = {
  /** Puts a thing under the fog of discovery: it starts as a silhouette. */
  add: (object: THREE.Object3D, tag?: string) => void;
  /** Call every frame with the hero's position; `onReveal` gets the place of a thing that has just been revealed. */
  update: (hero: THREE.Vector3, time: number, onReveal: (at: THREE.Vector3, tag?: string) => void) => void;
};

export function createMystery(): Mystery {
  const entries: Entry[] = [];
  // One flat, cool dark colour for every silhouette; it takes the fog like everything else, so far ones fade into the haze.
  const ghost = new THREE.MeshBasicMaterial({ color: "#2b3558", transparent: true, opacity: 0.86 });
  const place = new THREE.Vector3();

  const collect = (object: THREE.Object3D): Pick<Entry, "meshes" | "sprites"> => {
    const meshes: Entry["meshes"] = [];
    const sprites: Entry["sprites"] = [];
    object.traverse((child) => {
      if ((child as THREE.Sprite).isSprite) {
        sprites.push({ sprite: child as THREE.Sprite, visible: child.visible });
        return;
      }
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      // Invisible hit areas and glowing, see-through parts (light rings, beams) are not silhouettes.
      if (materials.some((material) => !material.visible || material.transparent || material.blending !== THREE.NormalBlending)) return;
      meshes.push({ mesh, original: mesh.material });
    });
    return { meshes, sprites };
  };

  const show = (entry: Entry, revealed: boolean) => {
    entry.revealed = revealed;
    for (const item of entry.meshes) item.mesh.material = revealed ? item.original : ghost;
    for (const item of entry.sprites) item.sprite.visible = revealed ? item.visible : false;
  };

  return {
    add(object, tag) {
      const entry: Entry = { object, tag, ...collect(object), revealed: false };
      show(entry, false);
      entries.push(entry);
    },
    update(hero, time, onReveal) {
      ghost.opacity = 0.82 + Math.sin(time * 1.6) * 0.05;
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        const entry = entries[index];
        // A thing taken away from the scene (a find that flew into the backpack) leaves the list.
        if (!entry.object.parent) { entries.splice(index, 1); continue; }
        if (!entry.object.visible) continue;
        entry.object.getWorldPosition(place);
        const distance = place.distanceTo(hero);
        if (!entry.revealed && distance < REVEAL_DISTANCE) {
          show(entry, true);
          onReveal(place, entry.tag);
        } else if (entry.revealed && distance > HIDE_DISTANCE) {
          show(entry, false);
        }
      }
    }
  };
}
