import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { createServiceSupabaseClient, getAuthenticatedUser } from "@/lib/serverSupabase";
import { NOVA_PRIVATE_BUCKET, NOVA_PRIVATE_MODELS, canUseNovaPrivateModel, isNovaPrivateModel } from "@/lib/novaPrivateModels";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * A licensed 3D model for Nova (lib/novaPrivateModels.ts): a two-minute link to the encrypted file and its key, for
 * everyone signed in (an env list there can narrow it); a model made from someone's photo only for the operators. The file itself never passes through here (Vercel caps
 * responses at 4.5 MB).
 */
export async function GET(request: NextRequest) {
  const { user, error } = await getAuthenticatedUser(request);
  if (!user) return json({ error }, 401);
  const name = request.nextUrl.searchParams.get("name");
  if (!isNovaPrivateModel(name)) return json({ error: "unknown_model" }, 404);
  if (!canUseNovaPrivateModel(user.id, process.env, name)) return json({ error: "not_available" }, 403);

  const model = NOVA_PRIVATE_MODELS[name];
  const bucket = createServiceSupabaseClient().storage.from(NOVA_PRIVATE_BUCKET);
  const [signed, key] = await Promise.all([bucket.createSignedUrl(model.file, 120), bucket.download(model.key)]);
  if (signed.error || !signed.data?.signedUrl || key.error || !key.data) return json({ error: "model_unavailable" }, 503);
  return json({ url: signed.data.signedUrl, key: (await key.data.text()).trim() });
}
