/**
 * 3D models for Nova whose licence forbids handing out the file, such as Riya from Fab (Standard License: built into
 * the app only, end users must not be able to extract it). Such a model never goes into this public repo or public/:
 * the file is AES-256-GCM encrypted (12-byte IV, then the ciphertext with its tag) in the private Supabase Storage
 * bucket below, next to its base64 key. /api/nova/model hands the key and a two-minute link to the encrypted file only
 * to signed-in people on the allowlist; lib/nova3d.ts decrypts in memory and falls back to the usual Nova otherwise.
 */
export const NOVA_PRIVATE_BUCKET = "nova-models";

export const NOVA_PRIVATE_MODELS = {
  riya: { file: "riya/riya-v2.bin", key: "riya/riya-v2.key" }
} as const;

export type NovaPrivateModel = keyof typeof NOVA_PRIVATE_MODELS;

export function isNovaPrivateModel(name: unknown): name is NovaPrivateModel {
  return typeof name === "string" && Object.prototype.hasOwnProperty.call(NOVA_PRIVATE_MODELS, name);
}

/**
 * Who may load them during the test: comma-separated user ids in NOVA_PRIVATE_MODEL_USER_IDS; when it is empty, the
 * growth operators (GROWTH_OPERATOR_USER_IDS), i.e. Evgen. «*» opens them to everyone signed in.
 */
export function canUseNovaPrivateModel(userId: string, env: Record<string, string | undefined>): boolean {
  const list = (value: string | undefined) => (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const allowed = list(env.NOVA_PRIVATE_MODEL_USER_IDS);
  if (allowed.includes("*")) return true;
  return (allowed.length ? allowed : list(env.GROWTH_OPERATOR_USER_IDS)).includes(userId);
}
