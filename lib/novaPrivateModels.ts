/**
 * 3D models for Nova whose licence forbids handing out the file, such as Riya from Fab (Standard License: built into
 * the app only, end users must not be able to extract it). Such a model never goes into this public repo or public/:
 * the file is AES-256-GCM encrypted (12-byte IV, then the ciphertext with its tag) in the private Supabase Storage
 * bucket below, next to its base64 key. /api/nova/model hands the key and a two-minute link to the encrypted file only
 * to signed-in people; lib/nova3d.ts decrypts in memory and falls back to the usual Nova otherwise. A new build of a
 * model gets a new file name (riya-v3.bin): devices keep the encrypted file by that name and download it again only then.
 */
export const NOVA_PRIVATE_BUCKET = "nova-models";

export const NOVA_PRIVATE_MODELS = {
  riya: { file: "riya/riya-v2.bin", key: "riya/riya-v2.key" }
} as const;

export type NovaPrivateModel = keyof typeof NOVA_PRIVATE_MODELS;

/** 3D Nova for everyone signed in (Evgen, Dec 27 2026: «Добавь в приложение?»); ?novaModel=default opts a device out. */
export const NOVA_DEFAULT_PRIVATE_MODEL: NovaPrivateModel = "riya";

export function isNovaPrivateModel(name: unknown): name is NovaPrivateModel {
  return typeof name === "string" && Object.prototype.hasOwnProperty.call(NOVA_PRIVATE_MODELS, name);
}

/**
 * Who may load them: everyone signed in. NOVA_PRIVATE_MODEL_USER_IDS narrows that if it is ever needed: comma-separated
 * user ids, or «off» for nobody (everyone then sees the usual Nova). «*» or empty means everyone.
 */
export function canUseNovaPrivateModel(userId: string, env: Record<string, string | undefined>): boolean {
  const allowed = (env.NOVA_PRIVATE_MODEL_USER_IDS ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  return allowed.length === 0 || allowed.includes("*") || allowed.includes(userId);
}
