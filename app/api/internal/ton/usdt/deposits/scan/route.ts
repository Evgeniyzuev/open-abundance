import { NextRequest, NextResponse } from "next/server";
import type * as TonLib from "@ton/ton";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { authorizeClaudeOrOperator } from "@/lib/claudeActionsAuth";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";
import type { Json } from "@/lib/database.types";
import type { TonUsdtConfig } from "@/lib/tonUsdt";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type TonCenterPayload = { ok?: boolean; result?: TonCenterTransaction[]; previous_transaction?: { lt?: string; hash?: string }; error?: string; description?: string };
type TonCenterMessage = { source?: string | null; destination?: string | null; msg_data?: { body?: string; text?: string } | null; bounced?: boolean };
type TonCenterTransaction = {
  utime?: number;
  transaction_id?: { hash?: string; lt?: string };
  description?: Record<string, unknown> | null;
  in_msg?: TonCenterMessage | null;
  out_msgs?: TonCenterMessage[];
};
type ParsedEvent = { event: Record<string, unknown>; rejectionReason: "bounced" | "aborted" | null };

// Vercel Active CPU (Hobby: 4 hours a month). Loading @ton/ton costs ~100 ms of CPU on every cold start, and the full
// config load derives the reserve Jetton wallet over RPC. Most scheduled scans find nothing new, so the TON libraries
// are loaded only after the quick check below has seen a new transaction.
let ton: typeof TonLib;

function jsonResponse(body: unknown, init?: ResponseInit) { return NextResponse.json(body, { ...init, headers: { ...NO_STORE_HEADERS, ...init?.headers } }); }
export async function GET(request: NextRequest) { return scan(request); }
export async function POST(request: NextRequest) { return scan(request); }

async function scan(request: NextRequest) {
  const scannerSecret = process.env.TON_SCANNER_SECRET?.trim();
  // ?rescan=1 (operators) reads the reserve Jetton wallet from its first transaction again; events are unique by
  // transaction, so nothing is credited twice.
  const rescan = request.nextUrl.searchParams.get("rescan") === "1";
  const operator = rescan ? await authorizeClaudeOrOperator(request) : null;
  if (!operator?.ok) {
    if (!scannerSecret) return jsonResponse({ error: "TON scanner is not configured." }, { status: 503 });
    if (request.headers.get("x-ton-scanner-secret")?.trim() !== scannerSecret) return jsonResponse({ error: "Unauthorized TON USDT scanner request." }, { status: 401 });
  }
  const supabase = createServiceSupabaseClient() as any;
  if (!rescan && await nothingNewSinceCursor(supabase).catch(() => false)) {
    return jsonResponse({ assetCode: "USDT", scanned: 0, inserted: 0, skipped: true, reason: "no_new_transactions", quick: true });
  }
  let leaseId: string | null = null;
  try {
    const [tonUsdt, tonLib] = await Promise.all([import("@/lib/tonUsdt"), import("@ton/ton")]);
    ton = tonLib;
    const config = await tonUsdt.loadTonUsdtConfig(supabase);
    if (!config?.ready) return jsonResponse({ error: "TON USDT deposit is not configured yet.", reason: config?.reason ?? "disabled" }, { status: 503 });
    const { data: claimedLease, error: leaseError } = await supabase.rpc("claim_ton_chain_scan", { p_network: config.network, p_deposit_address: config.depositJettonWalletAddress });
    if (leaseError) throw new Error(leaseError.message);
    leaseId = claimedLease;
    if (!leaseId) return jsonResponse({ network: config.network, assetCode: "USDT", skipped: true, reason: "scan_already_running" });
    const { data: storedCursor, error: cursorError } = await supabase.from("ton_usdt_chain_cursors").select("last_logical_time,last_transaction_hash").eq("network", config.network).eq("master_address", config.masterAddress).eq("deposit_jetton_wallet_address", config.depositJettonWalletAddress).maybeSingle();
    if (cursorError) throw new Error(cursorError.message);
    // A Jetton wallet without a cursor is a new reserve wallet: it is read from its first transaction, so the
    // first payment to a new wallet is not lost.
    const cursor = !storedCursor || rescan ? { last_logical_time: "0" } : storedCursor;
    const page = await loadTransactions(config.endpoint, config.depositJettonWalletAddress, cursor.last_logical_time === "0" ? null : cursor.last_logical_time);
    const transactions = page.transactions.filter((tx) => {
      const lt = tx.transaction_id?.lt?.trim();
      return Boolean(lt && /^\d+$/.test(lt) && BigInt(lt) > BigInt(cursor.last_logical_time));
    }).sort(compareTransactionsAscending);
    if (!transactions.length) return jsonResponse({ network: config.network, assetCode: "USDT", scanned: 0, inserted: 0, skipped: true, reason: "no_new_transactions" });
    const client = new ton.TonClient({ endpoint: config.rpcEndpoint, apiKey: config.apiKey, timeout: 15_000 });
    let inserted = 0;
    let ignored = 0;
    for (const transaction of transactions) {
      const parsed = parseIncomingNotification(transaction, config);
      if (!parsed) { ignored += 1; continue; }
      const sourceVerified = await verifyJettonWalletSource(client, parsed.event.source_jetton_wallet_address as string, parsed.event.sender_owner_address as string | null, config.masterAddress);
      if (!sourceVerified) { ignored += 1; continue; }
      const { data: stored, error: insertError } = await supabase.from("ton_usdt_chain_events").insert({
        ...parsed.event,
        rejection_reason: parsed.rejectionReason,
        status: parsed.rejectionReason ? "failed" : "awaiting_rate"
      }).select("id").single();
      if (insertError?.code === "23505") {
        const { data: existing, error: existingError } = await supabase.from("ton_usdt_chain_events").select("id,status").eq("network", config.network).eq("master_address", config.masterAddress).eq("transaction_hash", parsed.event.transaction_hash).eq("logical_time", parsed.event.logical_time).eq("message_index", parsed.event.message_index).single();
        if (existingError || !existing) throw new Error(existingError?.message ?? "Failed to reload an existing TON USDT chain event.");
        if (["awaiting_rate", "finalized"].includes(existing.status)) {
          const { error: retryError } = await supabase.rpc("enqueue_ton_usdt_deposit_settlement_retry", { p_chain_event_id: existing.id });
          if (retryError) throw new Error(retryError.message);
        }
        ignored += 1;
        continue;
      }
      if (insertError || !stored) throw new Error(insertError?.message ?? "Failed to store TON USDT chain event.");
      inserted += 1;
      if (!parsed.rejectionReason) {
        const { error: retryError } = await supabase.rpc("enqueue_ton_usdt_deposit_settlement_retry", { p_chain_event_id: stored.id });
        if (retryError) throw new Error(retryError.message);
      }
    }
    if (page.latestLogicalTime) await saveCursor(supabase, config, page.latestLogicalTime, page.latestTransactionHash);
    // Settle new deposits now instead of on the next pipeline tick; the pipeline still picks them up if this fails.
    if (inserted > 0) await supabase.rpc("dispatch_ton_usdt_deposit_settlement").then(() => undefined, () => undefined);
    return jsonResponse({ network: config.network, assetCode: "USDT", scanned: transactions.length, inserted, ignored, cursor: page.latestLogicalTime });
  } catch (routeError) {
    return jsonResponse({ error: routeError instanceof Error ? routeError.message : "Failed to scan TON USDT deposits." }, { status: 500 });
  } finally {
    if (leaseId) await supabase.rpc("release_ton_chain_scan", { p_run_id: leaseId });
  }
}

async function saveCursor(supabase: any, config: TonUsdtConfig, logicalTime: string, transactionHash: string | null) {
  const { error } = await supabase.from("ton_usdt_chain_cursors").upsert({ network: config.network, master_address: config.masterAddress, deposit_jetton_wallet_address: config.depositJettonWalletAddress, last_logical_time: logicalTime, last_transaction_hash: transactionHash, updated_at: new Date().toISOString() }, { onConflict: "network,master_address,deposit_jetton_wallet_address" });
  if (error) throw new Error(error.message);
}

async function loadTransactions(apiUrl: string, address: string, cursorLogicalTime: string | null) {
  const headers: HeadersInit = { Accept: "application/json" };
  const apiKey = process.env.TONCENTER_API_KEY?.trim();
  if (apiKey) headers["X-API-Key"] = apiKey;
  const transactions = new Map<string, TonCenterTransaction>();
  let nextLogicalTime: string | null = null;
  let nextHash: string | null = null;
  let latestLogicalTime: string | null = null;
  let latestTransactionHash: string | null = null;
  let reachedCursor = cursorLogicalTime === null;
  for (let pageIndex = 0; pageIndex < 20; pageIndex += 1) {
    const url = new URL(`${apiUrl.replace(/\/+$/, "")}/getTransactions`);
    url.searchParams.set("address", address); url.searchParams.set("limit", "100");
    if (cursorLogicalTime) url.searchParams.set("to_lt", cursorLogicalTime);
    if (nextLogicalTime && nextHash) { url.searchParams.set("lt", nextLogicalTime); url.searchParams.set("hash", nextHash); }
    const response = await fetch(url, { cache: "no-store", headers, signal: AbortSignal.timeout(10_000) });
    const payload = (await response.json().catch(() => ({}))) as TonCenterPayload;
    if (!response.ok || payload.ok === false) throw new Error(payload.error ?? payload.description ?? `TON Center request failed (${response.status}).`);
    const pageTransactions = Array.isArray(payload.result) ? payload.result : [];
    for (const transaction of pageTransactions) {
      const lt = transaction.transaction_id?.lt?.trim(); const hash = transaction.transaction_id?.hash?.trim();
      if (!lt || !hash || !/^\d+$/.test(lt)) continue;
      transactions.set(`${lt}:${hash}`, transaction);
      if (!latestLogicalTime || BigInt(lt) > BigInt(latestLogicalTime)) { latestLogicalTime = lt; latestTransactionHash = hash; }
      if (cursorLogicalTime && BigInt(lt) <= BigInt(cursorLogicalTime)) reachedCursor = true;
    }
    if (!pageTransactions.length || reachedCursor) break;
    nextLogicalTime = payload.previous_transaction?.lt?.trim() ?? null; nextHash = payload.previous_transaction?.hash?.trim() ?? null;
    if (!nextLogicalTime || !nextHash || !/^\d+$/.test(nextLogicalTime)) break;
    if (cursorLogicalTime && BigInt(nextLogicalTime) <= BigInt(cursorLogicalTime)) break;
  }
  if (cursorLogicalTime && !reachedCursor && transactions.size >= 2_000) throw new Error("TON USDT transaction pagination limit was reached before the saved cursor.");
  return { transactions: [...transactions.values()], latestLogicalTime, latestTransactionHash };
}

function parseIncomingNotification(transaction: TonCenterTransaction, config: TonUsdtConfig): ParsedEvent | null {
  const transactionHash = transaction.transaction_id?.hash?.trim();
  const logicalTime = transaction.transaction_id?.lt?.trim();
  const message = transaction.in_msg;
  const receiver = normalizeRawAddress(message?.destination);
  const expectedReceiver = normalizeRawAddress(config.depositJettonWalletAddress);
  const source = normalizeRawAddress(message?.source);
  if (!transactionHash || !logicalTime || !/^\d+$/.test(logicalTime) || !message || !receiver || receiver !== expectedReceiver || !source) return null;
  // A transfer reaches the deposit jetton wallet as `internal_transfer` from the sender's jetton
  // wallet. The wallet then reports it to the owner with a `transfer_notification` in its OUTGOING
  // messages, so that notification is what carries amount, sender and comment. A transfer the wallet
  // rejected or bounced produces no notification, so requiring one also proves it was accepted.
  const expectedOwner = normalizeRawAddress(config.depositOwnerAddress);
  let parsedBody: ReturnType<typeof parseNotificationBody> = null;
  for (const outgoing of transaction.out_msgs ?? []) {
    if (!expectedOwner || normalizeRawAddress(outgoing.destination) !== expectedOwner) continue;
    parsedBody = parseNotificationBody(outgoing.msg_data?.body);
    if (parsedBody) break;
  }
  if (!parsedBody) return null;
  const description = transaction.description;
  const computePhase = description?.compute_phase as Record<string, unknown> | undefined;
  const exitCode = typeof computePhase?.exit_code === "number" ? computePhase.exit_code : null;
  const aborted = description?.aborted === true || (exitCode !== null && exitCode !== 0);
  const rejectionReason = message.bounced === true ? "bounced" : aborted ? "aborted" : null;
  return {
    event: {
      network: config.network,
      asset_code: "USDT",
      master_address: config.masterAddress,
      transaction_hash: transactionHash,
      logical_time: logicalTime,
      message_index: 0,
      source_jetton_wallet_address: source,
      receiver_jetton_wallet_address: receiver,
      sender_owner_address: parsedBody.sender,
      amount_units: parsedBody.amountUnits,
      comment: parsedBody.comment,
      invoice_code: invoiceCodeFromComment(parsedBody.comment),
      finalized_at: new Date((transaction.utime ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
      raw_transaction: transaction as unknown as Json
    },
    rejectionReason
  };
}

function parseNotificationBody(body: string | undefined): { amountUnits: string; sender: string | null; comment: string | null } | null {
  if (!body) return null;
  try {
    const roots = ton.Cell.fromBoc(Buffer.from(body, "base64"));
    if (!roots[0]) return null;
    const slice = roots[0].beginParse();
    if (slice.loadUint(32) !== 0x7362d09c) return null;
    slice.loadUintBig(64);
    const amountUnits = slice.loadCoins().toString();
    const senderAddress = slice.loadAddress();
    const payload = slice.loadBit() ? slice.loadRef().beginParse() : slice;
    let comment: string | null = null;
    if (payload.remainingBits >= 32 && payload.loadUint(32) === 0 && payload.remainingBits % 8 === 0 && payload.remainingBits > 0) {
      comment = payload.loadBuffer(payload.remainingBits / 8).toString("utf8").replace(/\u0000+$/, "").trim() || null;
    }
    return { amountUnits, sender: senderAddress ? normalizeRawAddress(senderAddress.toRawString()) : null, comment };
  } catch {
    return null;
  }
}

async function verifyJettonWalletSource(client: TonLib.TonClient, sourceAddress: string, senderOwnerAddress: string | null, masterAddress: string): Promise<boolean> {
  if (!senderOwnerAddress) return false;
  try {
    const result = await client.runMethod(ton.Address.parse(sourceAddress), "get_wallet_data");
    result.stack.readBigNumber();
    const owner = result.stack.readAddress();
    const master = result.stack.readAddress();
    return owner.toRawString() === senderOwnerAddress && master.toRawString() === normalizeRawAddress(masterAddress);
  } catch {
    return false;
  }
}

function invoiceCodeFromComment(comment: string | null): string | null {
  if (!comment) return null;
  const normalized = comment.trim();
  return /^oa_usdt_[a-f0-9-]{20,80}$/i.test(normalized) ? normalized : null;
}
function normalizeRawAddress(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try { return ton.Address.parse(value.trim()).toRawString(); } catch { return null; }
}
/**
 * True only when it is certain that the reserve Jetton wallet has no transaction after the saved cursor: the configured
 * wallet (database row first, then TON_USDT_JETTON_WALLET_ADDRESS, as in loadTonUsdtConfig) has exactly one cursor and
 * its newest transaction on TON Center is not newer. No configured wallet, another wallet, an API error or a newer
 * transaction → false, and the full scan runs (it also re-checks the wallet against the master contract).
 */
async function nothingNewSinceCursor(supabase: any): Promise<boolean> {
  if (process.env.TON_USDT_ENABLED?.trim().replace(/^["']|["']$/g, "").toLowerCase() !== "true") return false;
  const network = process.env.TON_USDT_NETWORK?.trim().replace(/^["']|["']$/g, "") === "testnet" ? "testnet" : "mainnet";
  const { data: row, error: rowError } = await supabase.from("ton_usdt_config").select("deposit_jetton_wallet_address,toncenter_api_url").eq("network", network).eq("asset_code", "USDT").eq("enabled", true).limit(1).maybeSingle();
  if (rowError) return false;
  const env = (name: string) => process.env[name]?.trim().replace(/^["']|["']$/g, "") || undefined;
  const wallet = rawTonAddress(row?.deposit_jetton_wallet_address || env("TON_USDT_JETTON_WALLET_ADDRESS"));
  if (!wallet) return false;
  const { data: cursors, error: cursorError } = await supabase.from("ton_usdt_chain_cursors").select("last_logical_time").eq("network", network).eq("deposit_jetton_wallet_address", wallet).limit(2);
  if (cursorError || !Array.isArray(cursors) || cursors.length !== 1) return false;
  const cursorLt = String(cursors[0].last_logical_time ?? "");
  if (!/^\d+$/.test(cursorLt) || cursorLt === "0") return false;
  const apiUrl = (row?.toncenter_api_url || env("TON_USDT_TONCENTER_URL") || env("TONCENTER_API_URL") || (network === "mainnet" ? "https://toncenter.com/api/v2" : "https://testnet.toncenter.com/api/v2"))
    .replace(/\/+$/, "").replace(/\/jsonRPC$/i, "");
  const url = new URL(`${apiUrl}/getTransactions`);
  url.searchParams.set("address", wallet); url.searchParams.set("limit", "1");
  const headers: HeadersInit = { Accept: "application/json" };
  const apiKey = process.env.TONCENTER_API_KEY?.trim();
  if (apiKey) headers["X-API-Key"] = apiKey;
  const response = await fetch(url, { cache: "no-store", headers, signal: AbortSignal.timeout(10_000) });
  const payload = (await response.json().catch(() => ({}))) as TonCenterPayload;
  if (!response.ok || payload.ok === false || !Array.isArray(payload.result)) return false;
  const newest = payload.result[0]?.transaction_id?.lt?.trim();
  if (!newest) return false;
  return /^\d+$/.test(newest) && BigInt(newest) <= BigInt(cursorLt);
}

/** Raw form `workchain:hex` of a raw or friendly TON address, without loading @ton/ton (same as Address.toRawString). */
function rawTonAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const raw = /^(-?\d+):([0-9a-fA-F]{64})$/.exec(trimmed);
  if (raw) return `${Number(raw[1])}:${raw[2].toLowerCase()}`;
  if (!/^[A-Za-z0-9_\-+/]{48}$/.test(trimmed)) return null;
  const bytes = Buffer.from(trimmed.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (bytes.length !== 36) return null;
  return `${bytes.readInt8(1)}:${bytes.subarray(2, 34).toString("hex")}`;
}
function compareTransactionsAscending(left: TonCenterTransaction, right: TonCenterTransaction): number {
  const a = left.transaction_id?.lt; const b = right.transaction_id?.lt;
  if (!a || !b) return 0; const result = BigInt(a) - BigInt(b); return result < BigInt(0) ? -1 : result > BigInt(0) ? 1 : 0;
}