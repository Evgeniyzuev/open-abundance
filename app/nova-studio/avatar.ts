import * as T from "three";
import { performancePose } from "@/lib/world/performance";
import { createFace } from "./face";

export function avatar(scene: T.Scene) {
  const sphere = new T.SphereGeometry(1, 24, 16);
  const mat = (color: string, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness: 0.56, metalness });
  const skin = mat("#ffcfac"),
    hair = mat("#44202a"),
    shine = mat("#773c34"),
    gold = mat("#ffbf4a", 0.48);
  const jacket = mat("#776aff"),
    trim = mat("#eadfff"),
    dark = mat("#232140"),
    white = mat("#fff9f4");
  const point = (parent: T.Object3D, x: number, y: number, z: number) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  function oval(
    parent: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const o = new T.Mesh(sphere, m);
    o.scale.set(w, h, d);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function band(
    parent: T.Object3D,
    m: T.Material,
    y: number,
    top: number,
    bottom: number,
    h: number,
    d = 0.78,
  ) {
    const o = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 32), m);
    o.position.y = y;
    o.scale.z = d;
    parent.add(o);
    return o;
  }
  const hips = point(scene, 0, 1.65, 0),
    body = point(hips, 0, 0.03, 0);
  oval(hips, dark, 0, 0.04, 0, 0.39, 0.27, 0.29);
  band(body, dark, 0.23, 0.315, 0.38, 0.35);
  band(body, trim, 0.17, 0.37, 0.38, 0.075);
  band(body, jacket, 0.72, 0.455, 0.36, 0.78);
  oval(body, jacket, 0, 1.06, 0, 0.52, 0.17, 0.315);
  band(body, trim, 0.36, 0.38, 0.36, 0.12);
  band(body, skin, 1.29, 0.17, 0.17, 0.29, 1);
  band(body, trim, 1.19, 0.25, 0.3, 0.13, 1);
  oval(body, gold, 0, 0.92, 0.35, 0.085, 0.085, 0.04);
  const head = point(body, 0, 1.43, 0);
  const face = createFace();
  face.mesh.scale.set(0.74, 0.82, 0.71);
  face.mesh.position.set(0, 0.61, 0.09);
  head.add(face.mesh);
  oval(head, hair, 0, 0.67, -0.17, 0.84, 0.91, 0.77);
  oval(head, hair, 0, 0.07, -0.38, 0.83, 0.94, 0.46);
  const sides = [-1, 1].map((s) => {
    const lock = point(head, s * 0.62, 0.89, 0);
    oval(lock, hair, s * 0.11, -0.57, 0.025, 0.225, 0.94, 0.39).rotation.z =
      s * 0.07;
    oval(lock, shine, s * 0.18, -0.54, 0.32, 0.045, 0.67, 0.057).rotation.z =
      s * 0.08;
    // Curved swept fringe, with a bright ribbon following the part.
    for (let i = 0; i < 3; i++) {
      const bang = oval(
        head,
        i === 1 ? shine : hair,
        s * (0.365 + 0.06 * i),
        1.205 - 0.028 * i,
        0.426 - 0.009 * i,
        0.48,
        0.19,
        0.235,
      );
      bang.rotation.z = -s * (0.55 + 0.095 * i);
    }
    const bun = oval(head, hair, s * 0.63, 1.36, -0.17, 0.36, 0.36, 0.36);
    oval(head, skin, s * 0.7, 0.44, 0.17, 0.115, 0.155, 0.13);
    const hoop = new T.Mesh(new T.TorusGeometry(0.098, 0.021, 8, 24), gold);
    hoop.position.set(s * 0.711, 0.254, 0.366);
    head.add(hoop);
    const clip = oval(head, gold, s * 0.68, 1.03, 0.568, 0.105, 0.038, 0.045);
    clip.rotation.z = s * 0.64;
    const arm = point(body, s * 0.45, 1.03, 0);
    oval(arm, jacket, 0, -0.22, 0, 0.167, 0.405, 0.165);
    const fore = point(arm, 0, -0.56, 0);
    oval(fore, jacket, 0, -0.2, 0, 0.145, 0.35, 0.15);
    band(fore, trim, -0.46, 0.136, 0.116, 0.14, 1);
    const hand = point(fore, 0, -0.53, 0);
    oval(hand, skin, 0, -0.08, 0, 0.1, 0.132, 0.075);
    oval(hand, skin, -s * 0.079, -0.065, 0.047, 0.048, 0.077, 0.043);
    for (let f = 0; f < 4; f++)
      oval(
        hand,
        skin,
        (f - 1.5) * 0.043,
        -0.19,
        0,
        0.025,
        0.087 - 0.012 * Math.abs(f - 1.5),
        0.038,
      );
    const leg = point(scene, 0, 0, 0),
      shin = point(scene, 0, 0, 0),
      shoe = point(scene, s * 0.325, 0.14, 0);
    oval(shoe, white, 0, 0.016, 0.105, 0.176, 0.145, 0.298);
    oval(shoe, trim, 0, -0.066, 0.105, 0.182, 0.071, 0.314);
    oval(shoe, jacket, 0, 0.096, 0.135, 0.142, 0.054, 0.096);
    band(leg, dark, 0, 0.18, 0.13, 1, 1);
    band(shin, dark, 0, 0.13, 0.099, 1, 1);
    oval(shin, dark, 0, 0.49, 0, 0.13, 0.14, 0.13);
    band(shin, white, -0.36, 0.123, 0.114, 0.29, 1);
    band(shin, jacket, -0.27, 0.125, 0.125, 0.055, 1);
    const hip = new T.Vector3(),
      knee = new T.Vector3(),
      axis = new T.Vector3(0, 1, 0),
      dir = new T.Vector3();
    function segment(g: T.Group, a: T.Vector3, b: T.Vector3) {
      g.position.lerpVectors(a, b, 0.5);
      dir.subVectors(a, b);
      g.scale.y = dir.length();
      g.quaternion.setFromUnitVectors(axis, dir.normalize());
    }
    return (p: ReturnType<typeof performancePose>, stage: boolean) => {
      bun.visible = stage;
      lock.rotation.z = p.tilt * 0.4;
      hoop.rotation.z = p.tilt;
      const pose = s < 0 ? p.left : p.right;
      arm.rotation.set(pose.swing, 0, pose.shoulder, "ZXY");
      fore.rotation.set(pose.elbow, 0, -s * 0.19);
      hand.rotation.z = pose.wrist;
      hip.set(hips.position.x + s * 0.208, hips.position.y, 0);
      shoe.position.y = 0.14 + pose.lift;
      shoe.position.x = s * (0.325 + pose.lift * 0.8);
      knee.lerpVectors(hip, shoe.position, 0.5);
      knee.z = Math.sqrt(
        Math.max(0, 0.78 ** 2 - hip.distanceToSquared(shoe.position) * 0.25),
      );
      segment(leg, hip, knee);
      segment(shin, knee, shoe.position);
    };
  });
  let lastStage: boolean | undefined;
  return (
    pose: ReturnType<typeof performancePose>,
    open: number,
    round: number,
    stage: boolean,
  ) => {
    if (stage !== lastStage) {
      jacket.color.set(stage ? "#ed468c" : "#776aff");
      hair.color.set(stage ? "#331a55" : "#44202a");
      shine.color.set(stage ? "#9050b6" : "#773c34");
      lastStage = stage;
    }
    hips.position.set(pose.hip, 1.65 - pose.bounce, 0);
    body.rotation.set(0, pose.twist, -pose.tilt * 0.52);
    head.rotation.set(
      pose.nod,
      pose.glance * 0.23 - pose.twist * 0.68,
      pose.tilt * 1.35,
    );
    for (const update of sides) update(pose, stage);
    face.paint(pose, open, round, stage);
  };
}
