import * as T from "three";

// Horizontal sections in local joint coordinates. Width and depth are radii.
type Section = [number, number, number];
export function silhouette(rows: Section[], folds = 0) {
  const shape = new T.CatmullRomCurve3(
    rows.map(([y, w, d]) => new T.Vector3(w, y, d)),
  );
  const count = folds ? 96 : 40;
  const steps = rows.length * 3;
  const geo = new T.CylinderGeometry(1, 1, 1, count, steps, true);
  const a = geo.attributes.position;
  for (let j = 0; j <= steps; j++) {
    const t = j / steps;
    const ring = shape.getPoint(1 - t);
    for (let i = 0; i <= count; i++) {
      const angle = (i * 2 * Math.PI) / count;
      const ripple = 1 + folds * Math.sin(16 * angle) * t * t;
      a.setXYZ(
        j * (count + 1) + i,
        Math.sin(angle) * ring.x * ripple,
        ring.y,
        Math.cos(angle) * ring.z * ripple,
      );
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Sweep a tapered lock along a spline, with painted highlights following the strands.
export function tress(
  points: [number, number, number][],
  width: number,
  depth: number,
) {
  const curve = new T.CatmullRomCurve3(
    points.map(([x, y, z]) => new T.Vector3(x, y, z)),
  );
  const count = 20,
    steps = 40;
  const geo = new T.CylinderGeometry(1, 1, 1, count, steps, true);
  const a = geo.attributes.position;
  const colors = [];
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      p = curve.getPoint(t),
      tangent = curve.getTangent(t);
    const normal = new T.Vector2(-tangent.y, tangent.x).normalize();
    const r = Math.max(0.006, Math.sin(Math.PI * Math.pow(t, 0.7)) ** 0.59);
    for (let i = 0; i <= count; i++) {
      const angle = (i * 2 * Math.PI) / count;
      const w = width * r * Math.sin(angle);
      a.setXYZ(
        j * (count + 1) + i,
        p.x + normal.x * w,
        p.y + normal.y * w,
        p.z + depth * r * Math.cos(angle),
      );
      const shine =
        0.75 +
        0.21 * Math.cos(angle * 3) +
        0.09 * Math.cos(angle * 7) +
        0.33 * Math.exp(-((t - 0.21) ** 2) / 0.003);
      colors.push(shine, shine, shine);
    }
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
