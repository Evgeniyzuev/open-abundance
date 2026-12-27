import { NextRequest, NextResponse } from "next/server";
import { authorizeClaudeOrOperator } from "@/lib/claudeActionsAuth";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { NOVA_PRIVATE_BUCKET, NOVA_PRIVATE_MODELS, isNovaPrivateModel } from "@/lib/novaPrivateModels";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * Storing a licensed Nova model (lib/novaPrivateModels.ts), for Claude with CLAUDE_ACTIONS_TOKEN or a growth operator.
 * POST ?name=riya: makes the bucket (private) on first use and returns one-time signed upload links for the encrypted
 * file and its key; the bytes then go straight to Supabase Storage, never through Vercel. GET ?name=riya: a one-minute
 * link to the stored encrypted file, to check the upload. Neither ever hands out the key.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const name = request.nextUrl.searchParams.get("name");
  if (!isNovaPrivateModel(name)) return json({ error: "unknown_model" }, 404);

  const storage = createServiceSupabaseClient().storage;
  const { data: bucket } = await storage.getBucket(NOVA_PRIVATE_BUCKET);
  if (bucket?.public) return json({ error: "bucket_is_public" }, 409);
  if (!bucket) {
    const { error } = await storage.createBucket(NOVA_PRIVATE_BUCKET, { public: false, fileSizeLimit: "50MB" });
    if (error && !/exist/i.test(error.message)) return json({ error: error.message }, 500);
  }
  const model = NOVA_PRIVATE_MODELS[name];
  const files = storage.from(NOVA_PRIVATE_BUCKET);
  const [file, key] = await Promise.all([
    files.createSignedUploadUrl(model.file, { upsert: true }),
    files.createSignedUploadUrl(model.key, { upsert: true })
  ]);
  if (file.error || key.error) return json({ error: (file.error ?? key.error)?.message }, 500);
  return json({ file: file.data.signedUrl, key: key.data.signedUrl, apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" });
}

export async function GET(request: NextRequest) {
  const auth = await authorizeClaudeOrOperator(request);
  if (!auth.ok) return json({ error: auth.error }, auth.status);
  const name = request.nextUrl.searchParams.get("name");
  if (!isNovaPrivateModel(name)) return json({ error: "unknown_model" }, 404);
  const files = createServiceSupabaseClient().storage.from(NOVA_PRIVATE_BUCKET);
  const { data, error } = await files.createSignedUrl(NOVA_PRIVATE_MODELS[name].file, 60);
  if (error || !data?.signedUrl) return json({ error: error?.message ?? "missing" }, 404);
  return json({ file: data.signedUrl });
}
