import * as T from "three";

// A small sailboat that drifts slowly around the archipelago just outside its shore: a living detail of the sea.
// Purely a picture: nothing is paid or opened by it. One group of four meshes, no lights.
export function boat(scene, glow, reduced) {
  const group = new T.Group();
  const lambert = (color, side = T.FrontSide) =>
    new T.MeshLambertMaterial({ color, side });
  // Hull: the lower half of a flattened sphere, a darker stripe above it.
  const hull = new T.Mesh(
    new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    lambert(0xb5653a),
  );
  hull.scale.set(0.95, 0.34, 0.36);
  const rail = new T.Mesh(
    new T.TorusGeometry(1, 0.05, 6, 20),
    lambert(0xf3e3c3),
  );
  rail.rotation.x = Math.PI / 2;
  rail.scale.set(0.95, 0.36, 1);
  // A deck closes the open top of the hull (the hull is a half sphere, seen from above it would be hollow).
  const deck = new T.Mesh(new T.CircleGeometry(1, 18), lambert(0xe2c79a));
  deck.rotation.x = -Math.PI / 2;
  deck.scale.set(0.95, 0.36, 1);
  deck.position.y = 0.01;
  const mast = new T.Mesh(
    new T.CylinderGeometry(0.025, 0.03, 1.5, 6),
    lambert(0x6a5a4a),
  );
  mast.position.set(0.05, 0.72, 0);
  const sailShape = new T.BufferGeometry();
  sailShape.setAttribute(
    "position",
    new T.Float32BufferAttribute([0, 1.4, 0, 0, 0.18, 0, 0.82, 0.18, 0], 3),
  );
  sailShape.computeVertexNormals();
  const sail = new T.Mesh(sailShape, lambert(0xfff6e2, T.DoubleSide));
  sail.position.set(0.08, 0.04, 0);
  const jibShape = new T.BufferGeometry();
  jibShape.setAttribute(
    "position",
    new T.Float32BufferAttribute([0, 1.25, 0, 0, 0.2, 0, -0.55, 0.2, 0], 3),
  );
  jibShape.computeVertexNormals();
  const jib = new T.Mesh(jibShape, lambert(0xffd9a0, T.DoubleSide));
  jib.position.set(-0.04, 0.04, 0);
  const lamp = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color: 0xffc86a,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lamp.scale.setScalar(0.5);
  lamp.position.set(-0.8, 0.45, 0);
  const wake = new T.Mesh(
    new T.PlaneGeometry(2.6, 0.5),
    new T.MeshBasicMaterial({
      map: glow,
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-1.7, 0.02, 0);
  group.add(hull, deck, rail, mast, sail, jib, lamp, wake);
  scene.add(group);
  const materials = new Set();
  group.traverse((o) => {
    if (o.material) {
      // The haze of the far sea must not wash the boat out: it is the one thing meant to be seen there.
      o.material.fog = false;
      materials.add(o.material);
    }
  });
  // The boat is on its lap (`dock` is null) or sails to the shore of the island the person has chosen and waits there.
  let dock = null;
  const position = new T.Vector3();
  const goal = new T.Vector3();
  const velocity = new T.Vector3();
  let heading = 0;
  let placed = false;
  return {
    group,
    /** An island of the map was chosen: sail to its shore (position, size); null: back to the lap. */
    sail(center, size) {
      dock = center ? { x: center.x, z: center.z, size } : null;
    },
    /** radius: the edge of the archipelago; dist: how far the camera is. */
    update(dt, t, radius, night, dist) {
      // Slow lap, about two minutes; shown unless the camera is very far.
      const angle = 0.6 + t * 0.05;
      if (dock) {
        // The shore facing away from the middle of the archipelago, where the water is open.
        const length = Math.hypot(dock.x, dock.z) || 1;
        const out = dock.size * 1.12 + 1.2;
        goal.set(dock.x + (dock.x / length) * out, 0.16, dock.z + (dock.z / length) * out);
      } else {
        const r = radius * 1.03 + 1.4;
        goal.set(Math.cos(angle) * r, 0.16, Math.sin(angle) * r);
      }
      if (!placed) {
        position.copy(goal);
        placed = true;
      }
      const before = position.clone();
      const follow = reduced ? 1 : 1 - Math.exp(-dt * (dock ? 0.9 : 1.4));
      position.lerp(goal, follow);
      const size = Math.min(5, Math.max(0.9, dist * 0.026));
      // Floats with the upper third of the hull above the water.
      position.y = 0.1 + 0.16 * size + Math.sin(t * 1.3) * 0.015 * size;
      velocity.copy(position).sub(before);
      if (velocity.x * velocity.x + velocity.z * velocity.z > 1e-7) {
        // The bow (+x) points along the way; turn gently.
        const want = -Math.atan2(velocity.z, velocity.x);
        let diff = want - heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        heading += diff * (reduced ? 1 : 1 - Math.exp(-dt * 3));
      }
      group.position.copy(position);
      group.rotation.y = heading;
      group.rotation.z = reduced ? 0 : Math.sin(t * 0.9) * 0.035;
      group.visible = dist < Math.max(60, radius * 7);
      // Keep it readable from far away: it grows a little with the camera distance.
      group.scale.setScalar(size);
      lamp.material.opacity = night * (0.7 + 0.15 * Math.sin(t * 5));
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => o.geometry?.dispose());
      for (const m of materials) m.dispose();
    },
  };
}
