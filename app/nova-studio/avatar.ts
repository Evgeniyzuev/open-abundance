import * as T from "three";
import type { performancePose } from "@/lib/world/performance";
import { silhouette, tress } from "./tailoring.ts";
import { createFace } from "./face.ts";

export function avatar(scene: T.Scene) {
  const sphere = new T.SphereGeometry(1, 24, 16);
  const mat = (color: string, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness: 0.56, metalness });
  const skin = mat("#ffcebb"),
    hair = mat("#44202a"),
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
  const fabric = mat("#96264c");
  const strands = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.65,
    side: T.DoubleSide,
  });
  const glints = strands.clone();
  function dress(
    parent: T.Object3D,
    material: T.Material,
    rows: Parameters<typeof silhouette>[0],
    folds = 0,
  ) {
    const piece = new T.Mesh(silhouette(rows, folds), material);
    parent.add(piece);
    return piece;
  }
  const hips = point(scene, 0, 2.42, 0),
    body = point(hips, 0, 0.03, 0);
  oval(hips, dark, 0, 0.02, 0, 0.426, 0.29, 0.31);
  const skirt = dress(
    hips,
    fabric,
    [
      [-0.56, 0.64, 0.625],
      [-0.49, 0.63, 0.59],
      [-0.04, 0.49, 0.375],
      [0.19, 0.41, 0.3],
      [0.32, 0.34, 0.256],
    ],
    0.054,
  );
  band(hips, dark, 0.31, 0.351, 0.38, 0.102, 0.79);
  band(hips, gold, 0.34, 0.356, 0.36, 0.016, 0.8);
  oval(hips, gold, 0, 0.31, 0.295, 0.06, 0.044, 0.02);
  // A shaped bodice, wide folded neckline and sleeves in the same knit.
  dress(body, skin, [
    [0.92, 0.36, 0.24],
    [1.22, 0.5, 0.28],
    [1.375, 0.466, 0.226],
    [1.45, 0.29, 0.177],
    [1.51, 0.153, 0.143],
    [1.8, 0.145, 0.145],
  ]);
  dress(body, jacket, [
    [0.19, 0.35, 0.258],
    [0.38, 0.313, 0.239],
    [0.61, 0.337, 0.26],
    [0.84, 0.408, 0.317],
    [1.04, 0.47, 0.35],
    [1.19, 0.481, 0.305],
    [1.23, 0.47, 0.296],
  ]);
  dress(body, trim, [
    [1.07, 0.5, 0.356],
    [1.15, 0.528, 0.343],
    [1.255, 0.53, 0.304],
    [1.27, 0.49, 0.27],
  ]);
  const chain = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        [
          [-0.177, 1.51, 0.016],
          [-0.147, 1.435, 0.166],
          [0, 1.321, 0.26],
          [0.147, 1.435, 0.166],
          [0.177, 1.51, 0.016],
        ].map((v) => new T.Vector3(...v)),
      ),
      32,
      0.009,
      6,
    ),
    gold,
  );
  body.add(chain);
  const gem = new T.Mesh(new T.OctahedronGeometry(0.053), gold);
  gem.position.set(0, 1.304, 0.293);
  gem.scale.y = 1.35;
  body.add(gem);
  const head = point(body, 0, 1.72, 0);
  head.scale.set(0.635, 0.685, 0.65);
  const face = createFace();
  face.mesh.scale.set(0.74, 0.82, 0.71);
  face.mesh.position.set(0, 0.61, 0.09);
  head.add(face.mesh);
  oval(head, hair, 0, 0.715, -0.213, 0.845, 0.932, 0.795);
  oval(head, hair, 0, -0.42, -0.57, 0.846, 1.75, 0.41);
  const sides = [-1, 1].map((s) => {
    const lock = point(head, 0, 0, 0);
    function strand(
      parent: T.Object3D,
      material: T.Material,
      points: Parameters<typeof tress>[0],
      w: number,
      d: number,
    ) {
      parent.add(
        new T.Mesh(
          tress(
            points.map(([x, y, z]) => [s * x, y, z]),
            w,
            d,
          ),
          material,
        ),
      );
    }
    for (let k = 0; k < 4; k++) {
      const off = k * 0.084;
      strand(
        lock,
        k === 2 ? strands : hair,
        [
          [0.02, 1.54, -0.2],
          [0.52, 1.33, -0.36 + off],
          [0.71 + off, 0.64, -0.37 + off],
          [0.76 + off, -0.27, -0.49 + off],
          [0.66 + off, -1.23, -0.52 + off],
          [0.88 + off, -1.81 + off, -0.54 + off],
          [0.52 + off, -2.36 + off, -0.58],
        ],
        0.253,
        0.33,
      );
    }
    strand(
      head,
      strands,
      [
        [0, 1.45, 0.31],
        [0.18, 1.448, 0.423],
        [0.51, 1.21, 0.49],
        [0.717, 0.84, 0.398],
        [0.774, 0.28, 0.26],
        [0.95, -0.61, 0.08],
      ],
      0.236,
      0.21,
    );
    strand(
      head,
      glints,
      [
        [0.018, 1.48, 0.35],
        [0.27, 1.42, 0.605],
        [0.53, 1.18, 0.68],
        [0.73, 0.79, 0.555],
        [0.855, 0.17, 0.412],
      ],
      0.033,
      0.025,
    );
    strand(
      head,
      strands,
      [
        [0.03, 1.48, 0.4],
        [0.23, 1.28, 0.621],
        [0.54, 1.04, 0.657],
        [0.67, 0.67, 0.514],
        [0.6, 0.27, 0.39],
      ],
      0.102,
      0.074,
    );
    strand(
      head,
      glints,
      [
        [0.02, 1.46, 0.45],
        [0.135, 1.13, 0.685],
        [0.4, 0.91, 0.74],
        [0.51, 0.73, 0.68],
      ],
      0.018,
      0.012,
    );
    strand(
      lock,
      strands,
      [
        [0.674, 0.84, 0.32],
        [0.763, 0.359, 0.282],
        [0.77, -0.32, 0.39],
        [0.622, -0.94, 0.571],
        [0.713, -1.394, 0.672],
        [0.45, -1.87, 0.66],
      ],
      0.136,
      0.122,
    );
    strand(
      lock,
      glints,
      [
        [0.79, 0.61, 0.33],
        [0.788, 0.16, 0.398],
        [0.74, -0.31, 0.53],
        [0.597, -0.93, 0.696],
        [0.71, -1.41, 0.76],
      ],
      0.024,
      0.016,
    );
    const bun = oval(head, hair, s * 0.66, 1.36, -0.17, 0.304, 0.31, 0.306);
    oval(head, skin, s * 0.69, 0.439, 0.17, 0.117, 0.17, 0.13);
    const hoop = new T.Mesh(new T.TorusGeometry(0.102, 0.016, 8, 24), gold);
    hoop.position.set(s * 0.713, 0.201, 0.493);
    hoop.scale.y = 1.39;
    head.add(hoop);
    oval(head, gold, s * 0.713, 0.344, 0.492, 0.039, 0.039, 0.033);
    oval(head, white, s * 0.713, 0.057, 0.49, 0.048, 0.066, 0.049);
    const arm = point(body, s * 0.496, 1.277, 0);
    oval(arm, skin, 0, -0.025, 0, 0.143, 0.166, 0.149);
    dress(arm, jacket, [
      [-0.801, 0.123, 0.123],
      [-0.64, 0.134, 0.135],
      [-0.18, 0.164, 0.16],
      [-0.066, 0.163, 0.16],
    ]);
    band(arm, trim, -0.121, 0.17, 0.173, 0.147, 1);
    const fore = point(arm, 0, -0.771, 0);
    oval(fore, jacket, 0, 0, 0, 0.125, 0.133, 0.125);
    dress(fore, jacket, [
      [-0.699, 0.097, 0.097],
      [-0.518, 0.109, 0.106],
      [-0.219, 0.136, 0.136],
      [0, 0.124, 0.125],
    ]);
    band(fore, trim, -0.655, 0.113, 0.1, 0.132, 1);
    const hand = point(fore, 0, -0.705, 0);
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
    dress(leg, dark, [
      [-0.5, 0.119, 0.122],
      [-0.3, 0.14, 0.149],
      [0.21, 0.203, 0.208],
      [0.5, 0.201, 0.207],
    ]);
    dress(shin, dark, [
      [-0.5, 0.084, 0.085],
      [-0.27, 0.093, 0.091],
      [0.19, 0.139, 0.147],
      [0.5, 0.12, 0.124],
    ]);
    oval(shin, dark, 0, 0.493, 0, 0.121, 0.121, 0.123);
    dress(shin, white, [
      [-0.5, 0.127, 0.134],
      [-0.27, 0.112, 0.123],
      [0.07, 0.146, 0.155],
      [0.13, 0.15, 0.154],
    ]);
    band(shin, trim, 0.092, 0.154, 0.152, 0.076, 1);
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
      lock.rotation.z = -p.tilt * 0.6;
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
        Math.max(0, 1.155 ** 2 - hip.distanceToSquared(shoe.position) * 0.25),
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
      jacket.color.set(stage ? "#893de2" : "#c32552");
      trim.color.set(stage ? "#e386ff" : "#e74b70");
      fabric.color.set(stage ? "#342150" : "#791f47");
      strands.color.set(stage ? "#703182" : "#c17b44");
      glints.color.set(stage ? "#e587ee" : "#ffcb83");
      hair.color.set(stage ? "#331a55" : "#93502d");
      lastStage = stage;
    }
    hips.position.set(pose.hip, 2.42 - pose.bounce, 0);
    body.rotation.set(0, pose.twist, -pose.tilt * 0.34);
    skirt.rotation.y = -pose.twist * 0.47;
    head.rotation.set(
      pose.nod,
      pose.glance * 0.23 - pose.twist * 0.68,
      pose.tilt * 1.35,
    );
    for (const update of sides) update(pose, stage);
    face.paint(pose, open, round, stage);
  };
}

// Keep outstretched hands in frame on narrow phones. Focus interpolates to a shoulder portrait.
export function frameAvatar(
  camera: T.OrthographicCamera,
  aspect: number,
  focus: number,
) {
  const size = Math.max(5.89 - 3.93 * focus, (4.82 - 3.05 * focus) / aspect);
  const y = 2.62 + 1.84 * focus;
  camera.position.set(0, y + 1.3 - focus, 10);
  camera.lookAt(0, y, 0);
  camera.top = size / 2;
  camera.bottom = -size / 2;
  camera.right = (size * aspect) / 2;
  camera.left = -camera.right;
  camera.updateProjectionMatrix();
}
