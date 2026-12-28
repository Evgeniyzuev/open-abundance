/**
 * 3D models for Nova whose licence forbids handing out the file, such as Riya from Fab (Standard License: built into
 * the app only, end users must not be able to extract it). Such a model never goes into this public repo or public/:
 * the file is AES-256-GCM encrypted (12-byte IV, then the ciphertext with its tag) in the private Supabase Storage
 * bucket below, next to its base64 key. /api/nova/model hands the key and a two-minute link to the encrypted file only
 * to signed-in people; lib/nova3d.ts decrypts in memory and falls back to the usual Nova otherwise. A new build of a
 * model gets a new file name (riya-v3.bin): devices keep the encrypted file by that name and download it again only then.
 */
export const NOVA_PRIVATE_BUCKET = "nova-models";

type PrivateModel = {
  file: string;
  key: string;
  /** «operators»: only the growth operators (GROWTH_OPERATOR_USER_IDS, i.e. Evgen) may load it. */
  only?: "operators";
};

const MODELS = {
  riya: { file: "riya/riya-v2.bin", key: "riya/riya-v2.key" },
  // People Evgen made with Photohuman from photos (Dec 28 2026), converted to VRM. Photohuman writes into every such
  // file: show or pass on this model only if the person in the photo agrees. So only the operators load them.
  person1: { file: "people/person1-v1.bin", key: "people/person1-v1.key", only: "operators" },
  person2: { file: "people/person2-v1.bin", key: "people/person2-v1.key", only: "operators" },
} as const satisfies Record<string, PrivateModel>;

export const NOVA_PRIVATE_MODELS: Record<keyof typeof MODELS, PrivateModel> = MODELS;

export type NovaPrivateModel = keyof typeof MODELS;

/** 3D Nova for everyone signed in (Evgen, Dec 27 2026: «Добавь в приложение?»); ?novaModel=default opts a device out. */
export const NOVA_DEFAULT_PRIVATE_MODEL: NovaPrivateModel = "riya";

export function isNovaPrivateModel(name: unknown): name is NovaPrivateModel {
  return typeof name === "string" && Object.prototype.hasOwnProperty.call(NOVA_PRIVATE_MODELS, name);
}

/**
 * Who may load them: everyone signed in. NOVA_PRIVATE_MODEL_USER_IDS narrows that if it is ever needed: comma-separated
 * user ids, or «off» for nobody (everyone then sees the usual Nova). «*» or empty means everyone. A model marked
 * «operators» goes only to GROWTH_OPERATOR_USER_IDS, whatever that list says.
 */
export function canUseNovaPrivateModel(userId: string, env: Record<string, string | undefined>, name?: NovaPrivateModel): boolean {
  const list = (value: string | undefined) => (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  if (name && NOVA_PRIVATE_MODELS[name].only === "operators") return list(env.GROWTH_OPERATOR_USER_IDS).includes(userId);
  const allowed = list(env.NOVA_PRIVATE_MODEL_USER_IDS);
  return allowed.length === 0 || allowed.includes("*") || allowed.includes(userId);
}
