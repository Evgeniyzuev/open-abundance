import * as T from "three";
import type { Spot, TrailStep } from "@/lib/trailScene";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

// Each friend is a single coloured mesh. The trophy is part of the completed pose.
export function questFriend(kit: Kit, species: NonNullable<TrailStep["friend"]>, won: boolean, spot: Spot, y: number) {
  const bee = species === "bee";
  const parts: T.BufferGeometry[] = [];
  const ball = new T.SphereGeometry(1, 10, 7);
  const ink = "#33233e";
  function oval(c: string, x: number, h: number, z: number, w: number, b: number, d: number, tilt = 0) {
    parts.push(part(ball, c, matrixAt(x, h, z, w, b, d, 0, 0, tilt)));
  }
  if (bee) {
    oval("#ffb322", 0, 0, 0, 0.42, 0.37, 0.36);
    oval(ink, 0, -0.16, 0, 0.396, 0.091, 0.34);
    oval("#ffd751", 0, -0.25, 0, 0.319, 0.153, 0.27);
    for (const s of [-1, 1]) {
      oval("#e0fdff", s * 0.39, 0.18, -0.14, 0.153, 0.34, 0.065, -s * 0.78);
      oval(ink, s * 0.158, 0.35, 0, 0.019, 0.15, 0.019, -s * 0.45);
      oval(ink, s * 0.22, 0.485, 0, 0.05, 0.05, 0.05);
    }
  } else {
    oval("#6146aa", 0, 0, 0, 0.43, 0.48, 0.33);
    oval("#f7d8b8", 0, -0.16, 0.16, 0.293, 0.245, 0.19);
    for (const s of [-1, 1]) {
      oval("#653e9c", s * 0.26, 0.33, 0, 0.11, 0.24, 0.1, -s * 0.63);
      oval("#ffe9ce", s * 0.155, 0.119, 0.231, 0.205, 0.2, 0.118);
      oval("#a585e9", s * 0.385, won ? 0.03 : -0.089, 0, 0.124, 0.281, 0.174, -s * (won ? 0.98 : -0.3));
      oval("#ffa83f", s * 0.132, -0.424, 0.15, 0.092, 0.064, 0.11);
    }
    oval("#ff9824", 0, 0.02, 0.36, 0.068, 0.074, 0.061);
  }
  for (const s of [-1, 1]) {
    oval(ink, s * 0.154, 0.124, 0.343, 0.076, 0.087, 0.049);
    oval("#ffffff", s * 0.154 - 0.017, 0.154, 0.383, 0.024, 0.026, 0.02);
    oval("#ff8885", s * 0.226, 0.012, 0.312, 0.06, 0.031, 0.028);
    if (bee) oval(ink, s * 0.031, -0.01, 0.359, 0.043, 0.013, 0.014, s * (won ? 0.56 : -0.4));
  }
  if (won && bee) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      oval("#ff638f", 0.31 + Math.sin(a) * 0.12, 0.34 + Math.cos(a) * 0.12, 0.245, 0.064, 0.106, 0.047, -a);
    }
    oval("#ffdf32", 0.31, 0.34, 0.312, 0.075, 0.075, 0.041);
  } else if (won) {
    parts.push(part(new T.CylinderGeometry(0.019, 0.019, 0.92, 5), "#633723", matrixAt(-0.56, 0.27, 0.17)));
    parts.push(part(new T.BoxGeometry(0.38, 0.23, 0.045), "#ff663f", matrixAt(-0.755, 0.6, 0.17)));
  }
  const mesh = new T.Mesh(merge(parts), new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  const h = y + (bee ? 1.12 : 0.64);
  mesh.position.set(spot.x + 0.63, h, spot.z - 0.33);
  kit.scene.add(mesh);
  if (!kit.quality.reduced)
    kit.updaters.push((_, time, frame) => {
      const t = time + spot.x;
      mesh.position.y = h + (bee ? 0.124 * Math.sin(4 * t) : 0.064 * Math.abs(Math.sin(t * 2)));
      mesh.rotation.z = bee ? 0.13 * Math.sin(t * 3) : 0.16 * Math.sin(t * 1.6);
      mesh.rotation.y = Math.atan2(frame.camera.position.x - mesh.position.x, frame.camera.position.z - mesh.position.z);
    });
  return mesh;
}
