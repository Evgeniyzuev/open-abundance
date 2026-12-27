import { Quaternion, Vector3 } from "three";

type Motion = { bones: string[]; q: Int16Array; t: Int16Array; frames: number; fps: number };

/** Condition once at decode time, in rotation space. Never clamp a wrapped Euler heading. */
export function prepareDance<T extends Motion>(clip: T, source: string): T {
  const { bones, frames, q, t } = clip;
  const stride = bones.length * 4;
  const read = (index: number, out: Quaternion) => out.set(q[index], q[index+1], q[index+2], q[index+3]).normalize();
  function write(index: number, pose: Quaternion, target = q) {
    target[index] = Math.round(pose.x * 32767);
    target[index+1] = Math.round(pose.y * 32767);
    target[index+2] = Math.round(pose.z * 32767);
    target[index+3] = Math.round(pose.w * 32767);
  }
  const a = new Quaternion(), b = new Quaternion(), mid = new Quaternion();
  // The tracking flips repeatedly during the last popping sequence. Bridge damaged
  // frames between reliable poses, preserving timing, root travel and the loop seam.
  if (source.includes("gPO_sFM_cAll_d11_mPO1_ch09") && frames === 640) {
    for (const [start, end] of [[462, 476], [484, 495], [498, 511], [516, 541]]) {
      for (let i = start + 1; i < end; i++) {
        const u = (i - start) / (end - start);
        const w = u * u * (3 - 2 * u);
        for (let j = 0; j < stride; j += 4) {
          read(start * stride + j, a);
          read(end * stride + j, b);
          write(i * stride + j, mid.slerpQuaternions(a, b, w));
        }
        for (let j = 0; j < 3; j++) t[i*3+j] = Math.round(t[start*3+j]*(1-w) + t[end*3+j]*w);
      }
    }
  }
  // Soften only implausibly fast joint changes. Symmetric passes keep accents on the beat.
  const next = new Int16Array(q.length);
  for (let pass = 0; pass < 5; pass++) {
    next.set(q);
    let changed = false;
    for (let j = 0; j < bones.length; j++) {
      const limit = Math.cos((bones[j] === "hips" ? 11 : 22) / (2 * clip.fps));
      for (let i = 0; i < frames; i++) {
        const k = i * stride + 4*j;
        read(k, mid);
        read(((i + frames - 1) % frames) * stride + 4*j, a);
        read(((i + 1) % frames) * stride + 4*j, b);
        if (Math.min(Math.abs(mid.dot(a)), Math.abs(mid.dot(b))) >= limit) continue;
        mid.slerp(a.slerp(b, 0.5), 0.5);
        write(k, mid, next);
        changed = true;
      }
    }
    if (!changed) break;
    q.set(next);
  }
  return clip;
}

/** Bounded horizontal root correction. Keep a planted toe/heel steady and let a travelling step go. */
export function footSupport() {
  const previous = new Vector3(), offset = new Vector3();
  let last = -1;
  return {
    reset() { last = -1; offset.set(0, 0, 0); },
    update(index: number, point: Vector3, dt: number) {
      const dx = previous.x - point.x, dz = previous.z - point.z;
      const speed = Math.hypot(dx, dz) / Math.max(dt, 0.001);
      if (index === last && speed < 0.65) {
        const strength = Math.min(1, (0.65 - speed) / 0.35);
        offset.x += dx * strength;
        offset.z += dz * strength;
        offset.clampLength(0, 0.065);
      } else {
        offset.multiplyScalar(Math.exp(-dt * 12));
      }
      previous.copy(point);
      last = index;
      return offset;
    },
  };
}
