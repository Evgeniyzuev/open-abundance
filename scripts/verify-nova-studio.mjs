import assert from "node:assert/strict";
import * as T from "three";
import { avatar, frameAvatar } from "../app/nova-studio/avatar.ts";
import { performancePose } from "../lib/world/performance.ts";
import { disposeScene } from "../lib/world/resources.ts";

// No GPU needed. Exercise real joint transforms and geometry, skipping canvas painting.
const brush = new Proxy({}, { get: () => () => brush });
globalThis.document = { createElement: () => ({ getContext: () => brush }) };
const scene = new T.Scene();
const animate = avatar(scene);
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
const point = new T.Vector3(),
  transform = new T.Matrix4();
for (const mode of ["groove", "wave"]) {
  let extent = 0;
  for (let frame = 0; frame < 192; frame++) {
    animate(performancePose(frame / 12, mode), 0.5, 0.5, true);
    scene.updateMatrixWorld();
    // Cover both limiting factors of the orthographic fit.
    for (const aspect of [0.6, 1.8]) {
      frameAvatar(camera, aspect, 0);
      camera.updateMatrixWorld();
      scene.traverseVisible((node) => {
        if (!node.isMesh) return;
        const vertices = node.geometry.attributes.position;
        transform
          .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
          .multiply(node.matrixWorld);
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(transform);
          extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
        }
      });
    }
  }
  assert.ok(
    extent > 0.85 && extent < 0.98,
    mode + " exceeds safe frame: " + extent,
  );
  console.log(mode, "maximum projected extent", extent);
}
disposeScene(scene);
