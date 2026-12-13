import * as T from "three";

type Resource = { dispose(): void };

/** Release a complete owner (scene or standalone preview). A shared tree,
 * sprite map or instanced material can occur hundreds of times in one world. */
export function disposeScene(root: T.Object3D, detached: Resource[] = []) {
  const resources = new Set<Resource>(detached);
  function collect(material: T.Material) {
    if (resources.has(material)) return;
    resources.add(material);
    for (const value of Object.values(material)) {
      if (value instanceof T.Texture) resources.add(value);
    }
    if (material instanceof T.ShaderMaterial) {
      for (const uniform of Object.values(material.uniforms)) {
        if (uniform.value instanceof T.Texture) resources.add(uniform.value);
      }
    }
  }

  root.traverse(object => {
    const mesh = object as T.Mesh;
    if (mesh.geometry) resources.add(mesh.geometry);
    if (Array.isArray(mesh.material)) mesh.material.forEach(collect);
    else if (mesh.material) collect(mesh.material);
    if (object instanceof T.InstancedMesh) resources.add(object);
    if (object instanceof T.DirectionalLight) resources.add(object.shadow);
  });
  for (const resource of resources) resource.dispose();
}
