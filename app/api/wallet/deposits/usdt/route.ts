import { NextRequest, NextResponse } from "next/server";
import { NO_STORE_HEADERS } from "@/lib/httpCache";
import { buildTonUsdtTransferLink, friendlyWalletAddress, loadTonUsdtConfig, normalizeTonUsdtAddress, parseTonUsdtUnits } from "@/lib/tonUsdt";
import { isStaleDepositAddress } from "@/lib/tonDeposits";
import { boostDepositScan } from "@/lib/depositScanBoost";
import { getAuthenticatedUser } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const VISIBLE_STATUSES = ["waiting", "detected", "finalizing", "confirmed_pending_credit", "awaiting_rate", "credited", "credited_late", "credited_amount_mismatch", "unmatched", "cancelled", "expired"];

type CreateDepositBody = { replaceActive?: unknown; refreshAmount?: unknown; amountUsdt?: unknown };

/** The binding payment is always exactly 1 USDT: small enough to be a test, enough to prove control. */
const BINDING_AMOUNT_USDT = "1";
/** The amount the person wants to send, in whole cents, so the tag (0.000001-0.000999) never overlaps it. */
const MAX_TOPUP_USDT = 100_000;
function personAmountUnits(value: unknown, decimals: number): string | null {
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim().replace(",", ".") : "";
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const numeric = Number(text);
  if (!(numeric >= 0.01) || numeric > MAX_TOPUP_USDT) return null;
  return parseTonUsdtUnits(text, decimals);
}
function jsonResponse(body: unknown, init?: ResponseInit) {
  return NextResponse.json(body, { ...init, headers: { ...NO_STORE_HEADERS, ...init?.headers } });
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user, error } = await getAuthenticatedUser(request);
    if (error || !user) return jsonResponse({ error }, { status: 401 });
    await boostDepositScan(supabase, "USDT");
    const config = await loadTonUsdtConfig(supabase as any);
    if (!config?.ready) return jsonResponse({ error: "TON USDT deposit is not configured yet.", reason: config?.reason ?? "disabled" }, { status: 503 });
    const body = (await request.json().catch(() => ({}))) as CreateDepositBody;
    const expectedAmountUnits = parseTonUsdtUnits(BINDING_AMOUNT_USDT, config.decimals);
    const hasPersonAmount = body.amountUsdt !== undefined && body.amountUsdt !== null && body.amountUsdt !== "";
    const personUnits = hasPersonAmount ? personAmountUnits(body.amountUsdt, config.decimals) : null;
    if (hasPersonAmount && !personUnits) return jsonResponse({ error: "Enter an amount from 0.01 to 100000 USDT with at most 2 decimals.", code: "amount" }, { status: 400 });
    const invoiceCode = `oa_usdt_${crypto.randomUUID()}`;
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();
    const db = supabase as any;
    const issue = (replace: boolean) => db.rpc("create_or_reuse_ton_usdt_deposit_invoice", {
      p_user_id: user.id,
      p_network: config.network,
      p_master_address: config.masterAddress,
      p_invoice_code: invoiceCode,
      p_deposit_owner_address: config.depositOwnerAddress,
      p_deposit_jetton_wallet_address: config.depositJettonWalletAddress,
      p_expected_amount_units: expectedAmountUnits,
      p_expires_at: expiresAt,
      p_replace_active: replace
    });
    let { data: rows, error: createError } = await issue(body.replaceActive === true);
    // A waiting invoice issued for a replaced reserve wallet is exchanged for one with the current address.
    if (!createError && rows?.[0]?.reused && rows[0].status === "waiting" && isStaleDepositAddress(rows[0].deposit_owner_address, config.depositOwnerAddress)) {
      ({ data: rows, error: createError } = await issue(true));
    }
    let invoice = rows?.[0];
    if (createError || !invoice) return jsonResponse({ error: createError?.message ?? "Failed to create TON USDT invoice." }, { status: 500 });

    // A new invoice, or an explicit request, opens a fresh 10-minute window with a unique amount
    // (the amount the person typed, 1 USDT by default, plus a tag) for wallets that cannot add a comment.
    if (invoice.status === "waiting" && (!invoice.reused || body.refreshAmount === true)) {
      const { data: issued, error: issueError } = await db.rpc("issue_ton_usdt_amount_window", { p_user_id: user.id, p_base_units: personUnits ?? expectedAmountUnits });
      if (issueError) return jsonResponse({ error: issueError.message }, { status: 500 });
      const window = issued?.[0];
      if (window) invoice = { ...invoice, expected_amount_units: window.expected_amount_units, amount_window_started_at: window.amount_window_started_at };
    }
    return jsonResponse({ invoice: presentInvoice(invoice, config.decimals), reused: invoice.reused }, { status: invoice.reused ? 200 : 201 });
  } catch (routeError) {
    return jsonResponse({ error: routeError instanceof Error ? routeError.message : "Failed to create TON USDT invoice." }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { supabase, user, error } = await getAuthenticatedUser(request);
    if (error || !user) return jsonResponse({ error }, { status: 401 });
    const activeOnly = request.nextUrl.searchParams.get("active") === "true";
    if (activeOnly) await boostDepositScan(supabase, "USDT");
    const limit = clampLimit(request.nextUrl.searchParams.get("limit"));
    const db = supabase as any;
    let query = db.from("ton_usdt_deposit_invoices").select("id,user_id,network,asset_code,master_address,invoice_code,deposit_owner_address,deposit_jetton_wallet_address,expected_amount_units,status,expires_at,amount_window_started_at,created_at,updated_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(activeOnly ? 1 : limit);
    if (activeOnly) query = query.in("status", VISIBLE_STATUSES);
    const { data: invoices, error: invoicesError } = await query;
    if (invoicesError) return jsonResponse({ error: invoicesError.message }, { status: 500 });
    if (!activeOnly) return jsonResponse({ invoices: invoices ?? [] });
    let invoice = invoices?.[0] ?? null;
    if (invoice?.status === "waiting") {
      const current = await loadTonUsdtConfig(supabase as any).catch(() => null);
      if (current?.ready && isStaleDepositAddress(invoice.deposit_owner_address, current.depositOwnerAddress)) invoice = null;
    }
    const { data: event, error: eventError } = invoice
      ? await db.from("ton_usdt_chain_events").select("transaction_hash,amount_units,status,rejection_reason,settled_usd_amount,settled_at,usdt_usd_rate,rate_provider,finalized_at,sender_binding_result").eq("invoice_code", invoice.invoice_code).order("settled_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(1).maybeSingle()
      : { data: null, error: null };
    if (eventError) return jsonResponse({ error: eventError.message }, { status: 500 });

    const { data: bound, error: boundError } = await db.from("ton_usdt_bound_senders").select("sender_owner_address,network,created_at").eq("user_id", user.id).order("created_at", { ascending: true });
    if (boundError) return jsonResponse({ error: boundError.message }, { status: 500 });
    const boundSenders = (bound ?? []).map((row: Record<string, any>) => ({
      address: friendlyWalletAddress(row.sender_owner_address, row.network) ?? row.sender_owner_address,
      createdAt: row.created_at
    }));

    // The address people send to, and a link without comment or amount for bound senders.
    let depositAddress: string | null = invoice ? friendlyWalletAddress(invoice.deposit_owner_address, invoice.network) : null;
    let boundTransferLink: string | null = null;
    if (boundSenders.length > 0) {
      const config = await loadTonUsdtConfig(supabase as any).catch(() => null);
      if (config?.ready) {
        const owner = friendlyWalletAddress(config.depositOwnerAddress, config.network);
        const master = normalizeTonUsdtAddress(config.masterAddress, config.network)?.friendly ?? null;
        depositAddress = owner ?? depositAddress;
        if (owner && master) boundTransferLink = buildTonUsdtTransferLink(owner, master);
      }
    }
    return jsonResponse({
      invoice: invoice ? presentInvoice(invoice, 6) : null,
      event: event ? presentEvent(event) : null,
      boundSenders,
      depositAddress,
      boundTransferLink,
      bindingResult: event?.sender_binding_result ?? null
    });
  } catch (routeError) {
    return jsonResponse({ error: routeError instanceof Error ? routeError.message : "Failed to load TON USDT deposits." }, { status: 500 });
  }
}

function presentInvoice(invoice: Record<string, any>, decimals: number) {
  const expected = numericString(invoice.expected_amount_units);
  const owner = friendlyWalletAddress(invoice.deposit_owner_address, invoice.network) ?? invoice.deposit_owner_address;
  const master = normalizeTonUsdtAddress(invoice.master_address, invoice.network)?.friendly ?? invoice.master_address;
  return { ...invoice, deposit_owner_address: owner, master_address: master, expected_amount_units: expected, comment: invoice.invoice_code, transferLink: buildTonUsdtTransferLink(owner, master, expected, invoice.invoice_code), decimals };
}
function presentEvent(event: Record<string, any>) {
  return { ...event, amount_units: numericString(event.amount_units), settled_usd_amount: numericString(event.settled_usd_amount), usdt_usd_rate: numericString(event.usdt_usd_rate) };
}
function numericString(value: unknown): string | null {
  const normalized = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  return /^\d+(?:\.\d+)?$/.test(normalized) ? normalized : null;
}
function clampLimit(value: string | null): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(1, Math.min(50, Math.floor(parsed))) : 20;
}