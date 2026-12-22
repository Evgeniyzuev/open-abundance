"use client";

import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

/** Shrinks a photo to at most `maxSide` px as JPEG (PNG kept for pictures with transparency is not needed here). */
export async function shrinkImage(file: File, maxSide = 1600): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("not_image");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 2.5 * 1024 * 1024 && file.type === "image/jpeg") return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.88));
}

/** Asks `presignUrl` (POST {contentType, size, ...extra}) for a signed URL, PUTs the blob there and returns the key. */
export async function uploadWithPresign(presignUrl: string, blob: Blob, extra: Record<string, unknown> = {}): Promise<string> {
  const contentType = blob.type || "image/jpeg";
  const response = await fetchWithSupabaseAuth(presignUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...extra, contentType, size: blob.size })
  }, { authRequired: true });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.uploadUrl || !data.key) throw new Error(data.error ?? `upload_${response.status}`);
  const put = await fetch(data.uploadUrl, { method: "PUT", headers: data.headers ?? { "Content-Type": contentType }, body: blob });
  if (!put.ok) throw new Error(`upload_put_${put.status}`);
  return data.key as string;
}

export async function apiJson(url: string, init: RequestInit = {}) {
  const response = await fetchWithSupabaseAuth(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}
