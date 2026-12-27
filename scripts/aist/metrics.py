"""Skirt-friendliness of AIST++ dance windows, to pick clips for 3D Nova.

Approximate SMPL-neutral forward kinematics (joint offsets rounded from the mean shape) is enough to measure how far
the knees part, how high a thigh lifts, how far the trunk bends, whether the head drops (floor work) and how much the
dancer turns. A tight skirt balloons between parted knees, and the studio limits turns to about half a profile, so
windows with wide steps, high kicks or spins look worst.

    python3 scripts/aist/metrics.py "aist/motions/g[JW][ABS]_sFM*.pkl" 20
"""
import glob, os, sys
import numpy as np
from scipy.spatial.transform import Rotation as R

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import safe_pkl  # noqa: E402

J = np.array([[-0.0018, -0.2233, 0.0282], [0.0695, -0.3143, 0.0234], [-0.0677, -0.3147, 0.0214], [-0.0025, -0.1040, 0.0017],
              [0.1040, -0.6758, 0.0371], [-0.1056, -0.6758, 0.0327], [0.0059, 0.0283, 0.0293], [0.0884, -1.0719, -0.0062],
              [-0.0910, -1.0727, -0.0089], [0.0045, 0.0870, 0.0298], [0.1188, -1.1200, 0.1159], [-0.1180, -1.1222, 0.1206],
              [-0.0089, 0.2896, -0.0178], [0.0781, 0.1974, -0.0035], [-0.0817, 0.1959, -0.0084], [0.0137, 0.3877, 0.0379],
              [0.1716, 0.2224, -0.0181], [-0.1714, 0.2195, -0.0216], [0.4314, 0.2104, -0.0412], [-0.4316, 0.2107, -0.0367],
              [0.6801, 0.2207, -0.0378], [-0.6832, 0.2226, -0.0366]])
P = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19]


def joints(poses, trans):
    """World joint positions (n, 22, 3) and the root rotations from SMPL axis-angle poses (n, 22, 3)."""
    n = len(poses); G = [None] * 22; X = np.zeros((n, 22, 3))
    for j in range(22):
        r = R.from_rotvec(poses[:, j])
        if P[j] < 0:
            G[j] = r; X[:, j] = trans
        else:
            G[j] = G[P[j]] * r; X[:, j] = X[:, P[j]] + G[P[j]].apply(J[j] - J[P[j]])
    return X, G[0]


def fk(path, step=2):
    d = safe_pkl.load(path)
    p = d["smpl_poses"].reshape(-1, 24, 3)[::step, :22]; t = (d["smpl_trans"] / d["smpl_scaling"])[::step]
    X, root = joints(p, t)
    return X, root, d


def angle(v, ref):
    v = v / np.linalg.norm(v, axis=-1, keepdims=True)
    return np.degrees(np.arccos(np.clip(v @ ref, -1, 1)))


def metrics(X, root, a, b, fps=30):
    x = X[a:b]
    knee = np.linalg.norm(x[:, 4] - x[:, 5], axis=1)
    down = np.array([0, -1, 0])
    thigh = np.maximum(angle(x[:, 4] - x[:, 1], down), angle(x[:, 5] - x[:, 2], down))
    trunk = angle(x[:, 12] - x[:, 0], np.array([0, 1, 0]))
    head = x[:, 15, 1] - np.median(X[:, 15, 1])
    fwd = root[a:b].apply([0, 0, 1]); yaw = np.degrees(np.unwrap(np.arctan2(fwd[:, 0], fwd[:, 2])))
    return dict(knee=(knee > 0.38).mean(), knee_mean=knee.mean(), lift=(thigh > 50).mean(), bend=(trunk > 35).mean(),
                low=(head < -0.25).mean(), turn_range=yaw.max() - yaw.min(),
                arms=np.linalg.norm(np.diff(x[:, 20:22], axis=0), axis=2).mean() * fps)


def penalty(m):
    return 2 * m["knee"] + 2 * m["lift"] + 1.5 * m["bend"] + 2 * m["low"] + max(0, m["turn_range"] - 120) / 60


if __name__ == "__main__":
    dur = float(sys.argv[2]) if len(sys.argv) > 2 else 20
    for f in sorted(glob.glob(sys.argv[1])):
        X, root, _ = fk(f); n = len(X); W = int(dur * 30)
        best = min(((penalty(m), a, m) for a in range(0, max(1, n - W + 1), 15)
                    for m in [metrics(X, root, a, min(n, a + W))]), key=lambda r: r[0])
        s, a, m = best
        print(f"{os.path.basename(f)[:-4]:34s} {n / 30:5.1f}s best@{a / 30:5.1f}s penalty {s:4.2f} | knees apart {m['knee']:.2f} "
              f"(mean {m['knee_mean']:.2f} m) thigh lift {m['lift']:.2f} bend {m['bend']:.2f} low {m['low']:.2f} "
              f"turn {m['turn_range']:4.0f}° arms {m['arms']:.2f} m/s")
