"""AIST++ (Google, CC BY 4.0) SMPL motions -> beat-aligned, seamlessly looping clips for 3D Nova (lib/nova3d.ts).

Each clip is a whole number of beats of its original music and starts on a beat. The beat phase comes from the
movement itself: moments of least joint speed (hits, holds) cluster on the beat; for popping, locking and house they
land on the music grid from t=0, so those keep phase 0. Among beat-grid starts near the wanted one, the start whose
loop seam (pose and velocity at start vs start + loop) matches best is used; the beat after the loop then crossfades
into the first beat. `fps` is stored so that `frames` is exactly `beats` beats at the nominal `bpm`.

Data: AIST++ motions (https://google.github.io/aistplusplus_dataset/), unzipped from the v1.0 release's motions.zip
(https://github.com/google/aistplusplus_dataset/releases/download/v1.0/motions.zip, 412 sequences). AIST music is NOT
usable (other rights), only the motion annotations (CC BY 4.0, credit shown in the studio).

    python3 scripts/aist/convert.py <motions dir> public/motions [popping,locking,house,waacking,jazz]
"""
import base64, json, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import argrelextrema
from scipy.spatial.transform import Rotation as R, Slerp

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import metrics, safe_pkl  # noqa: E402

BONES = ["hips", "leftUpperLeg", "rightUpperLeg", "spine", "leftLowerLeg", "rightLowerLeg", "chest", "leftFoot", "rightFoot",
         "upperChest", "leftToes", "rightToes", "neck", "leftShoulder", "rightShoulder", "head", "leftUpperArm", "rightUpperArm",
         "leftLowerArm", "rightLowerArm", "leftHand", "rightHand"]
# name: (sequence, wanted start s, beats, music bpm, title, beat phase s or None to estimate). AIST music tempo by track
# number: Pop/Lock/Waack/Jazz 80 + 10*i bpm, House 110 + 5*i bpm. The waacking window has no spins and few wide
# steps (scripts/aist/metrics.py); street jazz stands wide, so it is not used.
JOBS = {
    "popping": ("gPO_sFM_cAll_d11_mPO1_ch09", 4, 32, 90, "Поппинг", 0.0),
    "locking": ("gLO_sFM_cAll_d13_mLO2_ch03", 4, 32, 100, "Локинг", 0.0),
    "house": ("gHO_sFM_cAll_d19_mHO5_ch06", 3, 48, 135, "Хаус", 0.0),
    "waacking": ("gWA_sFM_cAll_d25_mWA0_ch01", 21.6, 32, 80, "Вакинг", None),
}
# name: (music bpm, title, [(sequence, start s, beats, mirrored)]). Nearly all ballet jazz here kicks above the waist,
# spins or lunges, which a pencil skirt cannot do, and its calmest long stretch hides the face in the hands. Jazz is
# the one calm 8 beats with arms overhead and legs together (start on the estimated beat grid, 0.192 s + 37 beats),
# then the same on the other side, as ballet repeats a combination.
PHRASES = {
    "jazz": (130, "Джаз", [("gJB_sFM_cAll_d08_mJB5_ch13", 0.192 + 37 * 60 / 130, 8, False),
                           ("gJB_sFM_cAll_d08_mJB5_ch13", 0.192 + 37 * 60 / 130, 8, True)]),
}


def beat_phase(X, bpm, fps=60):
    """Beat phase (s) that best fits the moments of least body speed, and how sharp the fit is (1 = none)."""
    s = np.linalg.norm(np.diff(X - X[:, :1], axis=0), axis=2).sum(1) + np.linalg.norm(np.diff(X[:, 0], axis=0), axis=1) * 3
    mins = argrelextrema(gaussian_filter1d(s, 2), np.less, order=5)[0] / fps
    T = 60 / bpm; ph = np.linspace(0, T, 240, endpoint=False)
    sc = np.array([np.exp(-((((mins - q) + T / 2) % T - T / 2) ** 2) / (2 * 0.04 ** 2)).sum() for q in ph])
    return float(ph[sc.argmax()]), float(sc.max() / sc.mean())


def seam(p, a, b):
    """Mean joint angle (degrees) between 60-fps frames a and b, plus the same 0.1 s later (velocity match)."""
    d = lambda i, k: np.degrees((R.from_rotvec(p[i]).inv() * R.from_rotvec(p[k])).magnitude()).mean()
    return d(a, b) + d(a + 6, b + 6)


def convert(path, guess, beats, bpm, out, title, phase=None, span=2, blend=1.0):
    d = safe_pkl.load(path)
    p = d["smpl_poses"].reshape(-1, 24, 3)[:, :22]; t = d["smpl_trans"] / d["smpl_scaling"]
    X, _ = metrics.joints(p, t)
    T = 60 / bpm; dur = beats * T
    est, conf = beat_phase(X, bpm)
    ph = est if phase is None else phase
    k0 = round((guess - ph) / T)
    starts = [ph + k * T for k in range(k0 - span, k0 + span + 1)]
    starts = [s for s in starts if s >= 0 and (s + dur + blend * T) * 60 + 2 < len(p)]
    sm, start = min((seam(p, int(round(s * 60)), int(round((s + dur) * 60))), s) for s in starts)
    N = int(round(dur * 30)); fps = N / dur; B = int(round(blend * T * fps))
    times = start + np.arange(N + B) / fps
    tt = np.arange(len(p)) / 60
    rots = [Slerp(tt, R.from_rotvec(p[:, j]))(times) for j in range(22)]
    tr = np.stack([np.interp(times, tt, t[:, c]) for c in range(3)], 1)
    # Face the camera: remove the circular mean of the root's yaw over the loop.
    fwd = rots[0].apply([0, 0, 1]); ang = np.arctan2(fwd[:, 0], fwd[:, 2])
    yaw = np.arctan2(np.sin(ang).mean(), np.cos(ang).mean())
    fix = R.from_euler("y", -yaw); rots[0] = fix * rots[0]; tr = fix.apply(tr - tr[0])
    # Seamless loop: no net travel per loop, and what follows the last frame crossfades into the first beat.
    tr = tr - np.outer(np.arange(N + B) / N, tr[N] - tr[0])
    q = np.stack([r.as_quat() for r in rots], 1)
    for i in range(B):
        w = 0.5 - 0.5 * np.cos(np.pi * (i + 0.5) / B)
        for j in range(22):
            q[i, j] = Slerp([0, 1], R.from_quat([q[N + i, j], q[i, j]]))([w]).as_quat()[0]
        tr[i] = tr[N + i] * (1 - w) + tr[i] * w
    q, tr = q[:N], tr[:N]
    # Keep her near the centre: remove a slow (wrapped) moving average of horizontal drift, damp the rest.
    k = 90; pad = np.concatenate([tr[-k:], tr, tr[:k]]); avg = np.array([pad[i:i + 2 * k + 1].mean(0) for i in range(N)])
    tr[:, 0] = (tr[:, 0] - avg[:, 0]) * 0.6; tr[:, 2] = (tr[:, 2] - avg[:, 2]) * 0.6
    tr[:, 1] = (tr[:, 1] - np.median(tr[:, 1])) * 0.85
    for j in range(22):
        for i in range(1, N):
            if np.dot(q[i, j], q[i - 1, j]) < 0:
                q[i, j] *= -1
    name = os.path.basename(path)[:-4]
    clip = {"title": title, "source": f"AIST++ {name} (Google, CC BY 4.0)", "fps": round(fps, 6), "frames": N, "bpm": bpm,
            "beats": beats, "bones": BONES,
            "q": base64.b64encode(np.round(q * 32767).astype("<i2").tobytes()).decode(),
            "t": base64.b64encode(np.round(np.clip(tr, -3, 3) * 10000).astype("<i2").tobytes()).decode()}
    with open(out, "w") as f:
        json.dump(clip, f, separators=(",", ":"))
    print(f"{out}: {name} start {start:.3f}s (beat phase {ph:.3f}s, estimated {est:.3f}s, fit {conf:.2f}) {beats} beats "
          f"= {dur:.2f}s, {N} frames @ {fps:.3f} fps, seam {sm:.1f}°, yaw {np.degrees(yaw):.0f}°")


def mirror(p, t):
    """Left-right mirror of SMPL poses (n, 22, 3) and root translation: swap sides, flip y/z rotation and x travel."""
    p, t = p.copy(), t.copy()
    for a, b in [(1, 2), (4, 5), (7, 8), (10, 11), (13, 14), (16, 17), (18, 19), (20, 21)]:
        p[:, [a, b]] = p[:, [b, a]]
    p[:, :, 1:] *= -1; t[:, 0] *= -1
    return p, t


def phrases(src, segments, bpm, out, title, blend=1.0):
    """A loop made of whole-beat phrases (basic moves, optionally mirrored), each facing the camera; every join, the
    loop's too, eases the difference to the previous phrase's last pose out over `blend` beats."""
    T = 60 / bpm; beats = sum(seg[2] for seg in segments); dur = beats * T
    N = int(round(dur * 30)); fps = N / dur; times = np.arange(N) / fps
    q = np.zeros((N, 22, 4)); tr = np.zeros((N, 3)); bounds = []; at = 0.0
    for seq, start, n_beats, flip in segments:
        d = safe_pkl.load(os.path.join(src, seq + ".pkl"))
        p = d["smpl_poses"].reshape(-1, 24, 3)[:, :22]; t = d["smpl_trans"] / d["smpl_scaling"]
        if flip:
            p, t = mirror(p, t)
        tt = np.arange(len(p)) / 60; seg = n_beats * T
        k0, k1 = int(np.ceil(at * fps - 1e-6)), int(np.ceil((at + seg) * fps - 1e-6))
        local = np.clip(start + times[k0:k1] - at, 0, tt[-1])
        rots = [Slerp(tt, R.from_rotvec(p[:, j]))(local) for j in range(22)]
        x = np.stack([np.interp(local, tt, t[:, c]) for c in range(3)], 1)
        end = np.array([np.interp(min(start + seg, tt[-1]), tt, t[:, c]) for c in range(3)])
        fwd = rots[0].apply([0, 0, 1]); ang = np.arctan2(fwd[:, 0], fwd[:, 2])
        fix = R.from_euler("y", -np.arctan2(np.sin(ang).mean(), np.cos(ang).mean())); rots[0] = fix * rots[0]
        x = fix.apply(x - x[0]) - np.outer((local - start) / seg, fix.apply(end - t[int(round(start * 60))]))
        q[k0:k1] = np.stack([r.as_quat() for r in rots], 1); tr[k0:k1] = x
        bounds.append((k0, k1)); at += seg
    B = int(round(blend * T * fps)); I = R.identity()
    for s, (k0, k1) in enumerate(bounds):
        e = bounds[s - 1][1] - 1
        qe, te = q[e].copy(), tr[e].copy()
        off = [R.from_quat(qe[j]) * R.from_quat(q[k0, j]).inv() for j in range(22)]
        dt = te - tr[k0]
        for i in range(B):
            w = 0.5 - 0.5 * np.cos(np.pi * (i + 1) / (B + 1))
            for j in range(22):
                q[k0 + i, j] = (Slerp([0, 1], R.concatenate([off[j], I]))([w])[0] * R.from_quat(q[k0 + i, j])).as_quat()
            tr[k0 + i] += dt * (1 - w)
    k = 90; pad = np.concatenate([tr[-k:], tr, tr[:k]]); avg = np.array([pad[i:i + 2 * k + 1].mean(0) for i in range(N)])
    tr[:, 0] = (tr[:, 0] - avg[:, 0]) * 0.6; tr[:, 2] = (tr[:, 2] - avg[:, 2]) * 0.6
    tr[:, 1] = (tr[:, 1] - np.median(tr[:, 1])) * 0.85
    for j in range(22):
        for i in range(1, N):
            if np.dot(q[i, j], q[i - 1, j]) < 0:
                q[i, j] *= -1
    names = " + ".join(seg[0] + (" mirrored" if seg[3] else "") for seg in segments)
    clip = {"title": title, "source": f"AIST++ {names} (Google, CC BY 4.0)", "fps": round(fps, 6), "frames": N, "bpm": bpm,
            "beats": beats, "bones": BONES,
            "q": base64.b64encode(np.round(q * 32767).astype("<i2").tobytes()).decode(),
            "t": base64.b64encode(np.round(np.clip(tr, -3, 3) * 10000).astype("<i2").tobytes()).decode()}
    with open(out, "w") as f:
        json.dump(clip, f, separators=(",", ":"))
    print(f"{out}: {names}, {beats} beats = {dur:.2f}s, {N} frames @ {fps:.3f} fps")


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    for key in (sys.argv[3].split(",") if len(sys.argv) > 3 else [*JOBS, *PHRASES]):
        out = os.path.join(dst, key + ".json")
        if key in PHRASES:
            bpm, title, segments = PHRASES[key]
            phrases(src, segments, bpm, out, title, blend=0.75)
        else:
            seq, guess, beats, bpm, title, ph = JOBS[key]
            convert(os.path.join(src, seq + ".pkl"), guess, beats, bpm, out, title, phase=ph)
