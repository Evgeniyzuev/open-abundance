"use client";

import Sheet from "@/components/ui/Sheet";
import QrScanButton from "@/components/QrScanner";
import { parseScanned } from "@/lib/qrPayload";
import { Check, Copy } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { AppLocale, MessageKey } from "@/lib/i18n";
import type { Tables } from "@/lib/database.types";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import { parseTonUsdtUnits, tonUsdtUnitsToDecimal } from "@/lib/tonUsdtAmount";
import { formatRateMoney } from "@/lib/moneyFormat";
import { startVisiblePolling } from "@/lib/visiblePolling";
import TonConnectPay from "@/components/TonConnectPay";

type WalletRow = Tables<"wallet_accounts">;
type TFunction = (key: MessageKey, values?: Record<string, string | number>) => string;
type DepositInvoice = { id: string; invoice_code: string; comment: string; deposit_owner_address: string; deposit_jetton_wallet_address: string; master_address: string; expected_amount_units: string | null; network: string; asset_code: string; status: string; transferLink: string; amount_window_started_at?: string | null };
type DepositEvent = { transaction_hash: string; amount_units: string; status: string; settled_usd_amount: string | null; usdt_usd_rate: string | null; rejection_reason: string | null };
type WithdrawalQuote = { network: string; assetCode: "USDT"; masterAddress: string; serviceFeePercent: string; networkFeeReserveTon: string; minAmountUsdt: string; maxAmountUsdt: string; usdtUsdRate: string; tonUsdRate: string; networkFeeReserveAmount?: string };
type Withdrawal = { id: string; status: string; network: string; destination_address: string; amount_usdt: string | null; amount_units: string | null; payout_wallet_amount: string | null; service_fee_percent: string | null; service_fee_amount: string | null; network_fee_reserve_amount: string | null; total_reserved_amount: string | null; message_hash: string | null; error_message: string | null };

type DepositPayload = {
  invoice?: DepositInvoice | null;
  event?: DepositEvent | null;
  boundSenders?: Array<{ address: string; createdAt: string }>;
  depositAddress?: string | null;
  boundTransferLink?: string | null;
  bindingResult?: string | null;
  error?: string;
};

const AMOUNT_WINDOW_MS = 10 * 60_000;
const IN_PROGRESS_STATUSES = ["waiting", "detected", "finalizing", "confirmed_pending_credit", "awaiting_rate"];
const CREDITED_STATUSES = ["credited", "credited_late", "credited_amount_mismatch"];
const BIND_NOTE_RESULTS = ["busy", "taken", "unknown", "error", "invalid"];

/**
 * How the person pays. "pay" is the one screen everybody starts on (Dec 26 2026): QR with address, exact amount and
 * comment, TON Connect, copyable details for exchanges and Telegram Wallet. "other" is the exact amount for senders
 * that cannot add a comment; the older per-source views stay reachable from it.
 */
export type UsdtDepositView = "pay" | "tonWallet" | "telegramWallet" | "exchange" | "other";

export function TonUsdtDepositModal({ locale, t, onClose, onRefresh, source = "pay", initialAmount = "10" }: { locale: AppLocale; t: TFunction; onClose: () => void; onRefresh: () => Promise<void>; source?: UsdtDepositView; initialAmount?: string }) {
  const [data, setData] = useState<DepositPayload | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const autoCreated = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  const [mode, setMode] = useState<"auto" | "bound" | "bind">("auto");
  // The amount the person wants to send: the exact amount for wallets without a comment is this amount plus a short tag.
  const [amount, setAmount] = useState(initialAmount);
  const [view, setView] = useState<UsdtDepositView>(source);
  const [claimOpen, setClaimOpen] = useState(false);
  // Exchanges and wallets without TON Connect always pay against the invoice (comment or exact amount).
  const invoiceOnly = view !== "tonWallet";
  const amountUnits = personAmountUnits(amount);

  const invoice = data?.invoice ?? null;
  const bound = data?.boundSenders ?? [];
  const inProgress = Boolean(invoice && IN_PROGRESS_STATUSES.includes(invoice.status));
  const creditedNow = Boolean(invoice && CREDITED_STATUSES.includes(invoice.status));
  // Credited, but the binding check has not finished yet.
  const bindingPending = creditedNow && bound.length === 0 && !data?.bindingResult;

  const load = useCallback(async () => {
    const payload = await loadJson<DepositPayload>(`/api/wallet/deposits/usdt?active=true&ts=${Date.now()}`);
    setData(payload);
    return payload;
  }, []);

  const createInvoice = useCallback(async (refreshAmount = false, amountUsdt?: string) => {
    setCreating(true); setError(null);
    try {
      const payload = await loadJson<{ invoice?: DepositInvoice; error?: string }>("/api/wallet/deposits/usdt", { method: "POST", body: JSON.stringify({ refreshAmount, amountUsdt: amountUsdt?.trim().replace(",", ".") || undefined }) });
      if (!payload.invoice) throw new Error(payload.error ?? t("wallet.usdt.deposit.error.create"));
      await load();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : t("wallet.usdt.deposit.error.create"));
    } finally {
      setCreating(false);
    }
  }, [load, t]);

  useEffect(() => {
    let mounted = true;
    load().then((payload) => {
      if (!mounted || autoCreated.current) return;
      const stale = !payload.invoice || ["cancelled", "expired"].includes(payload.invoice.status);
      // A person without a bound address, or paying from an exchange or by the exact amount, gets an invoice straight away.
      if (((payload.boundSenders ?? []).length === 0 || source !== "tonWallet") && stale) {
        autoCreated.current = true;
        void createInvoice(false, initialAmount);
        return;
      }
      // The exact amount must be for the amount chosen on the first screen and still within its 10 minutes.
      const open = payload.invoice;
      if ((source === "other" || source === "pay") && open?.status === "waiting") {
        const started = open.amount_window_started_at ? Date.parse(open.amount_window_started_at) : 0;
        const fresh = started + AMOUNT_WINDOW_MS > Date.now() + 60_000;
        const wanted = personAmountUnits(initialAmount);
        if (!fresh || !open.expected_amount_units || !wanted || baseUnits(open.expected_amount_units) !== wanted) {
          autoCreated.current = true;
          void createInvoice(true, initialAmount);
        }
      }
    }).catch((loadError) => { if (mounted) setError(loadError instanceof Error ? loadError.message : t("wallet.usdt.deposit.error.load")); });
    return () => { mounted = false; };
    // Runs once when the sheet opens; source and initialAmount are fixed for its life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, createInvoice, t]);

  useEffect(() => {
    if (!inProgress && !bindingPending) return;
    return startVisiblePolling(() => {
      void load().then((payload) => {
        if (payload.invoice && CREDITED_STATUSES.includes(payload.invoice.status)) void onRefresh();
      }).catch(() => undefined);
    }, 10_000);
  }, [inProgress, bindingPending, load, onRefresh]);

  useEffect(() => {
    if (!inProgress) return;
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(tick);
  }, [inProgress]);

  const windowEndsAt = invoice?.amount_window_started_at ? Date.parse(invoice.amount_window_started_at) + AMOUNT_WINDOW_MS : 0;
  const windowOpen = windowEndsAt > now;
  // The exact amount on screen belongs to the amount typed now (the tag is below one cent).
  const exactMatchesTyped = Boolean(invoice?.expected_amount_units && amountUnits && baseUnits(invoice.expected_amount_units) === amountUnits);

  async function copy(value: string, key: string) {
    try { await navigator.clipboard.writeText(value); setCopied(key); window.setTimeout(() => setCopied((current) => current === key ? null : current), 1600); } catch { setError(t("wallet.usdt.deposit.error.copy")); }
  }

  // With a linked address the person chooses: top up from it, or link another address (which
  // issues a binding invoice with the comment and the exact amount again).
  const showBoundView = !invoiceOnly && bound.length > 0 && (mode === "bound" || !inProgress);
  const justBound = Boolean(invoice && creditedNow && data?.bindingResult === "bound");
  // Only results that have a message are shown; older events may carry a result that no longer does.
  const bindNote = data?.bindingResult && BIND_NOTE_RESULTS.includes(data.bindingResult)
    ? t(`wallet.usdt.deposit.bindNote.${data.bindingResult}` as MessageKey)
    : null;

  return <Sheet bare className="small" ariaLabel={t("wallet.usdt.deposit.title")} onClose={onClose}>
      <div className="modal-header"><button className="text-button" type="button" onClick={onClose}>{t("app.common.cancel")}</button><h2>{view === "pay" ? t("wallet.crypto.pay.title", { amount }) : t(`wallet.crypto.view.${view}` as MessageKey)}</h2><span /></div>
      {!data && !error ? <p className="transfer-muted">{t("app.common.loading")}</p> : null}
      {error ? <p className="topup-error">{error}</p> : null}

      {data && showBoundView ? <div className="ton-deposit-body usdt-bound-view">
        {justBound ? <p className="usdt-bound-banner" role="status">{t("wallet.usdt.deposit.justBound")}</p> : null}
        {!justBound ? <h3>{t("wallet.usdt.deposit.bound.title")}</h3> : null}
        <p className="transfer-summary">{t("wallet.usdt.deposit.bound.body")}</p>
        <div className="usdt-bound-list" aria-label={t("wallet.usdt.deposit.bound.addresses")}>
          {bound.map((item) => <code key={item.address}>{shortAddress(item.address)}</code>)}
        </div>
        <TonConnectPay asset="USDT" defaultAmount={amount} locale={locale} t={t} />
        {data.boundTransferLink ? <div className="ton-deposit-qr"><QRCodeSVG value={data.boundTransferLink} size={160} includeMargin /></div> : null}
        {data.depositAddress ? <CopyField label={t("wallet.usdt.deposit.address")} value={data.depositAddress} copied={copied === "address"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(data.depositAddress as string, "address")} /> : null}
        <p className="transfer-muted">{t("wallet.usdt.deposit.bound.exchangeNote")}</p>
        <button className="secondary-button" type="button" disabled={creating} onClick={() => { setMode("bind"); void createInvoice(inProgress ? false : true); }}>{creating ? t("app.common.loading") : t("wallet.usdt.deposit.bound.another")}</button>
      </div> : null}

      {data && !showBoundView && invoice ? <div className="ton-deposit-body">
        {creditedNow ? <div className={`ton-deposit-check-result status-${invoice.status}`}>
          <strong>{data.event?.settled_usd_amount ? t("wallet.usdt.deposit.creditedAmount", { amount: formatUsd(data.event.settled_usd_amount, locale) }) : t("wallet.usdt.deposit.credited")}</strong>
          {data.event ? <p>{tonUsdtUnitsToDecimal(data.event.amount_units)} USDT · {data.event.transaction_hash.slice(0, 8)}…</p> : null}
          {bindingPending ? <p>{t("wallet.usdt.deposit.bindChecking")}</p> : null}
          {bindNote ? <p>{bindNote}</p> : null}
        </div> : null}
        {inProgress && view === "pay" && !claimOpen ? <>
          {invoice.status === "waiting" && invoice.expected_amount_units && exactMatchesTyped ? <>
            <div className="ton-deposit-qr"><QRCodeSVG value={invoice.transferLink} size={188} includeMargin /></div>
            <p className="transfer-muted topup-qr-caption">{t("wallet.crypto.pay.qrCaption")}</p>
            <TonConnectPay asset="USDT" invoiceId={invoice.id} fixedAmount={amount.trim()} locale={locale} t={t} />
            <a className="text-button topup-switch" href={invoice.transferLink}>{t("wallet.crypto.pay.openLink")}</a>
            <h3 className="topup-pay-subtitle">{t("wallet.crypto.pay.manualTitle")}</h3>
            <CopyField label={t("wallet.crypto.exchange.address")} value={invoice.deposit_owner_address} copied={copied === "address"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(invoice.deposit_owner_address, "address")} />
            <CopyField label={t("wallet.crypto.pay.commentRequired")} value={invoice.comment} emphasized copied={copied === "comment"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(invoice.comment, "comment")} />
            <p className="transfer-muted">{t("wallet.crypto.pay.manualNote", { amount })}</p>
          </> : <>
            <p className="transfer-muted">{t("wallet.usdt.deposit.amountExpired")}</p>
            <button className="challenge-primary-action" type="button" disabled={creating || !amountUnits} onClick={() => void createInvoice(true, amount)}>{creating ? t("app.common.loading") : t("wallet.usdt.deposit.amountRefreshFor", { amount: amountUnits ? amount.trim() : "…" })}</button>
          </>}
          <div className="topup-pay-links">
            <button className="text-button topup-switch" type="button" onClick={() => setView("other")}>{t("wallet.crypto.switch.noComment")}</button>
            <button className="text-button topup-switch" type="button" onClick={() => setClaimOpen(true)}>{t("wallet.crypto.claim.open")}</button>
          </div>
        </> : null}
        {claimOpen ? <DepositClaimForm t={t} initialAmount={amount} onBack={() => setClaimOpen(false)} /> : null}
        {inProgress && view === "tonWallet" ? <>
          {invoice.status === "waiting" ? <>
            <label className="finance-field">
              <span>{t("wallet.usdt.deposit.amountWanted")}</span>
              <input inputMode="decimal" value={amount} onChange={(input) => setAmount(input.target.value)} />
            </label>
            {amount.trim() && !amountUnits ? <p className="topup-error">{t("wallet.usdt.deposit.amountWantedInvalid")}</p> : null}
            <TonConnectPay asset="USDT" invoiceId={invoice.id} fixedAmount={amountUnits ? amount.trim() : ""} locale={locale} t={t} />
          </> : null}
          <button className="text-button topup-switch" type="button" onClick={() => setView("exchange")}>{t("wallet.crypto.switch.manual")}</button>
        </> : null}
        {inProgress && (view === "exchange" || view === "telegramWallet") ? <>
          <ol className="topup-steps">
            <li>{t(`wallet.crypto.${view}.step1` as MessageKey)}</li>
            <li>{t(`wallet.crypto.${view}.step2` as MessageKey)}</li>
            <li>{t(`wallet.crypto.${view}.step3` as MessageKey)}</li>
          </ol>
          <CopyField label={t("wallet.crypto.exchange.address")} value={invoice.deposit_owner_address} copied={copied === "address"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(invoice.deposit_owner_address, "address")} />
          <CopyField label={t("wallet.crypto.exchange.comment")} value={invoice.comment} emphasized copied={copied === "comment"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(invoice.comment, "comment")} />
          <p className="transfer-muted">{t("wallet.crypto.exchange.amountNote", { amount })}</p>
          <button className="text-button topup-switch" type="button" onClick={() => setView("other")}>{t("wallet.crypto.switch.noComment")}</button>
        </> : null}
        {inProgress && view === "other" ? <>
          {source === "pay" ? <button className="text-button topup-switch" type="button" onClick={() => setView("pay")}>{t("wallet.crypto.pay.back")}</button> : null}
          {invoice.status === "waiting" ? <label className="finance-field">
            <span>{t("wallet.usdt.deposit.amountWanted")}</span>
            <input inputMode="decimal" value={amount} onChange={(input) => setAmount(input.target.value)} />
          </label> : null}
          {amount.trim() && !amountUnits ? <p className="topup-error">{t("wallet.usdt.deposit.amountWantedInvalid")}</p> : null}
          {windowOpen && invoice.expected_amount_units && exactMatchesTyped ? <>
            <p className="transfer-summary">{t("wallet.crypto.other.lead")}</p>
            <CopyField label={t("wallet.usdt.deposit.amountField")} value={tonUsdtUnitsToDecimal(invoice.expected_amount_units)} emphasized copied={copied === "amount"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(tonUsdtUnitsToDecimal(invoice.expected_amount_units as string), "amount")} />
            <CopyField label={t("wallet.crypto.exchange.address")} value={invoice.deposit_owner_address} copied={copied === "address"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(invoice.deposit_owner_address, "address")} />
            <div className="ton-deposit-qr"><QRCodeSVG value={invoice.transferLink} size={168} includeMargin /></div>
            <p className="transfer-muted">{t("wallet.usdt.deposit.amountUntil", { time: new Date(windowEndsAt).toLocaleTimeString(locale === "ru" ? "ru-RU" : "en-US", { hour: "2-digit", minute: "2-digit" }) })}</p>
            <CopyField label={t("wallet.crypto.other.commentOptional")} value={invoice.comment} copied={copied === "comment"} copyLabel={t("wallet.usdt.deposit.copy")} onCopy={() => void copy(invoice.comment, "comment")} />
          </> : <>
            <p className="transfer-muted">{t(windowOpen && invoice.expected_amount_units ? "wallet.usdt.deposit.amountChanged" : "wallet.usdt.deposit.amountExpired")}</p>
            <button className="challenge-primary-action" type="button" disabled={creating || !amountUnits} onClick={() => void createInvoice(true, amount)}>{creating ? t("app.common.loading") : t("wallet.usdt.deposit.amountRefreshFor", { amount: amountUnits ? amount.trim() : "…" })}</button>
          </>}
        </> : null}
        {inProgress ? <>
          <div className="ton-deposit-status"><span>{t("wallet.usdt.deposit.status")}</span><strong>{usdtDepositStatus(invoice.status, t)}</strong></div>
          <p className="transfer-muted">{t("wallet.usdt.deposit.averageCreditTime")}</p>
        </> : null}
        {bound.length > 0 && !invoiceOnly ? <button className="secondary-button" type="button" onClick={() => setMode("bound")}>{t("wallet.usdt.deposit.backToBound")}</button> : null}
        {!inProgress && !bindingPending ? <button className="challenge-primary-action" type="button" disabled={creating} onClick={() => void createInvoice()}>{creating ? t("app.common.loading") : t("wallet.usdt.deposit.new")}</button> : null}
      </div> : null}

      {data && !showBoundView && !invoice && creating ? <p className="transfer-muted">{t("app.common.loading")}</p> : null}
  </Sheet>;
}

/**
 * «Отправил, но не пришло»: the amount and, if known, the sending address go to the operators, who match it with an
 * unattributed transfer and credit it by hand. Nothing is credited automatically: an amount alone would let anyone
 * claim a stranger's transfer.
 */
function DepositClaimForm({ t, initialAmount, onBack }: { t: TFunction; initialAmount: string; onBack: () => void }) {
  const [amount, setAmount] = useState(initialAmount);
  const [sender, setSender] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  async function submit() {
    if (saving) return;
    if (!personAmountUnits(amount)) { setResult({ kind: "error", text: t("wallet.usdt.deposit.amountWantedInvalid") }); return; }
    setSaving(true); setResult(null);
    try {
      const payload = await loadJson<{ matches?: number }>("/api/wallet/deposits/usdt/claim", { method: "POST", body: JSON.stringify({ amountUsdt: amount.trim().replace(",", "."), senderAddress: sender.trim() || undefined, note: note.trim() || undefined }) });
      setResult({ kind: "ok", text: t(payload.matches ? "wallet.crypto.claim.sentFound" : "wallet.crypto.claim.sent") });
    } catch (claimError) {
      setResult({ kind: "error", text: claimError instanceof Error ? claimError.message : t("wallet.crypto.claim.error") });
    } finally { setSaving(false); }
  }
  return <div className="topup-claim">
    <h3>{t("wallet.crypto.claim.title")}</h3>
    <p className="transfer-muted">{t("wallet.crypto.claim.lead")}</p>
    <label className="finance-field"><span>{t("wallet.crypto.claim.amount")}</span><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
    <label className="finance-field"><span>{t("wallet.crypto.claim.sender")}</span><input value={sender} onChange={(event) => setSender(event.target.value)} placeholder="UQ…" autoComplete="off" /></label>
    <label className="finance-field"><span>{t("wallet.crypto.claim.note")}</span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("wallet.crypto.claim.notePlaceholder")} maxLength={300} /></label>
    {result ? <p className={result.kind === "ok" ? "topup-success" : "topup-error"} role="status">{result.text}</p> : null}
    <div className="topup-modal-actions">
      <button className="text-button" type="button" onClick={onBack}>{t("wallet.crypto.back")}</button>
      {result?.kind === "ok" ? null : <button className="challenge-primary-action" type="button" disabled={saving} onClick={() => void submit()}>{saving ? t("app.common.loading") : t("wallet.crypto.claim.submit")}</button>}
    </div>
  </div>;
}

function CopyField({ label, value, copied, copyLabel, emphasized, onCopy }: { label: string; value: string; copied: boolean; copyLabel: string; emphasized?: boolean; onCopy: () => void }) {
  return <div className={emphasized ? "usdt-copy-field emphasized" : "usdt-copy-field"}>
    <span>{label}</span>
    <div><code>{value}</code><button type="button" aria-label={`${copyLabel}: ${label}`} onClick={onCopy}>{copied ? <Check size={18} /> : <Copy size={18} />}</button></div>
  </div>;
}

/** The typed amount in USDT units (6 decimals), whole cents only, or null. */
function personAmountUnits(value: string): string | null {
  const text = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(text) || Number(text) < 0.01 || Number(text) > 100_000) return null;
  return parseTonUsdtUnits(text);
}

/** The exact amount without its tag: the tag is 1-999 units, below one cent (10000 units). */
function baseUnits(units: string): string {
  const value = BigInt(units);
  return (value - (value % BigInt(10000))).toString();
}

function shortAddress(address: string): string {
  return address.length > 16 ? `${address.slice(0, 6)}…${address.slice(-6)}` : address;
}

export function TonUsdtWithdrawalModal({ locale, t, wallet, onClose, onSuccess }: { locale: AppLocale; t: TFunction; wallet: WalletRow; onClose: () => void; onSuccess: (wallet: WalletRow) => Promise<void> }) {
  const [quote, setQuote] = useState<WithdrawalQuote | null>(null);
  const [withdrawal, setWithdrawal] = useState<Withdrawal | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState("");
  const [linkedAddresses, setLinkedAddresses] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void loadJson<{ enabled?: boolean; quote?: WithdrawalQuote; error?: string; reason?: string; diagnostics?: { mnemonicWordCount?: number } }>("/api/wallet/withdrawals/usdt")
      .then((payload) => {
        if (!mounted) return;
        if (payload.quote) setQuote(payload.quote);
        if (payload.enabled) setEnabled(true);
        else setError(payload.error ?? usdtWithdrawalAvailabilityError(payload.reason, payload.diagnostics, t));
      })
      .catch((loadError) => {
        if (mounted) setError(loadError instanceof Error ? loadError.message : t("wallet.usdt.withdraw.error.quote"));
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [t]);

  // The linked deposit address is the default destination, so money goes back where it came from.
  // The person can type any other address.
  useEffect(() => {
    let mounted = true;
    void loadJson<DepositPayload>("/api/wallet/deposits/usdt?active=true").then((payload) => {
      if (!mounted) return;
      const addresses = (payload.boundSenders ?? []).map((item) => item.address);
      setLinkedAddresses(addresses);
      if (addresses[0]) setDestination((current) => current || addresses[0]);
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);

  const parsedAmount = Number(amount.replace(",", "."));
  const payout = quote && Number.isFinite(parsedAmount) ? parsedAmount * Number(quote.usdtUsdRate) : 0;
  const service = quote ? payout * Number(quote.serviceFeePercent) / 100 : 0;
  const network = Number(quote?.networkFeeReserveAmount ?? 0);
  const total = payout + service + network;
  const amountValid = Boolean(quote && Number.isFinite(parsedAmount) && parsedAmount >= Number(quote.minAmountUsdt) && parsedAmount <= Number(quote.maxAmountUsdt));
  const balanceValid = total <= wallet.balance;

  // The button stays tappable so a tap always answers: either the reason it cannot go yet, or the server's answer.
  async function createWithdrawal() {
    if (saving) return;
    if (!enabled || !quote) { setError(error ?? t("wallet.usdt.withdraw.unavailable.setup")); return; }
    if (!amount.trim()) { setError(t("wallet.usdt.withdraw.error.enterAmount", { min: quote.minAmountUsdt })); return; }
    if (!amountValid) { setError(t("wallet.usdt.withdraw.error.amountRange", { min: quote.minAmountUsdt, max: quote.maxAmountUsdt })); return; }
    if (!destination.trim()) { setError(t("wallet.usdt.withdraw.error.address")); return; }
    if (!balanceValid) { setError(t("wallet.usdt.withdraw.error.insufficient")); return; }
    setSaving(true); setError(null);
    try {
      const token = await getAccessToken();
      const response = await fetch(`/api/wallet/withdrawals/usdt?ts=${Date.now()}`, { method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ amountUsdt: amount.replace(",", "."), destinationAddress: destination.trim(), idempotencyKey: crypto.randomUUID() }) });
      const payload = (await response.json().catch(() => ({}))) as { withdrawal?: Withdrawal; wallet?: WalletRow; error?: string; code?: string; reason?: string; diagnostics?: { mnemonicWordCount?: number } };
      if (payload.withdrawal) { setWithdrawal(payload.withdrawal); if (payload.wallet) await onSuccess(payload.wallet); return; }
      throw new Error(usdtWithdrawalCreateError(response.status, payload, t));
    } catch (createError) { setError(createError instanceof Error && createError.message ? createError.message : t("wallet.usdt.withdraw.error.create")); } finally { setSaving(false); }
  }

  return <Sheet bare className="small" ariaLabel={t("wallet.usdt.withdraw.title")} onClose={onClose}>
    <div className="modal-header"><button className="text-button" type="button" onClick={onClose}>{t("app.common.cancel")}</button><h2>{t("wallet.usdt.withdraw.title")}</h2><span /></div>
    {loading ? <p className="transfer-muted">{t("app.common.loading")}</p> : null}
    {!loading && !withdrawal && quote ? <div className="ton-withdraw-body">
      <div className="topup-balance-info"><div className="topup-balance-card"><span>{t("wallet.availableBalance")}</span><strong className="wallet-color">{formatUsd(String(wallet.balance), locale)}</strong></div><div className="topup-balance-card"><span>{t("wallet.usdt.withdraw.rate")}</span><strong>{formatUsd(quote.usdtUsdRate, locale)} / USDT</strong></div></div>
      {!enabled ? <p className="topup-error">{error ?? t("wallet.usdt.withdraw.unavailable.setup")}</p> : <>
        <label className="finance-field"><span>{t("wallet.usdt.withdraw.amount")}</span><input inputMode="decimal" value={amount} onChange={(input) => { setAmount(input.target.value); setError(null); }} placeholder={t("wallet.usdt.withdraw.amountPlaceholder", { min: quote.minAmountUsdt })} /></label>
        <label className="finance-field"><span>{t("wallet.usdt.withdraw.address")}</span><div className="input-with-scan"><input value={destination} onChange={(input) => { setDestination(input.target.value); setError(null); }} placeholder={t("wallet.usdt.withdraw.addressPlaceholder")} autoComplete="off" /><QrScanButton onScan={(text) => { const scanned = parseScanned(text); if (scanned.kind === "ton") { setDestination(scanned.address); setError(null); } else setError(t("scan.wrongAddress")); }} /></div></label>
        {linkedAddresses.length > 0 ? <div className="usdt-bound-list" aria-label={t("wallet.usdt.deposit.bound.addresses")}>
          {linkedAddresses.map((address) => <button className={destination === address ? "usdt-linked-chip active" : "usdt-linked-chip"} key={address} type="button" onClick={() => { setDestination(address); setError(null); }}>{shortAddress(address)}</button>)}
        </div> : null}
        <div className="ton-withdraw-fees"><div><span>{t("wallet.usdt.withdraw.payout")}</span><strong>{formatUsd(String(payout), locale)}</strong></div><div><span>{t("wallet.usdt.withdraw.serviceFee", { percent: quote.serviceFeePercent })}</span><strong>{formatUsd(String(service), locale)}</strong></div><div><span>{t("wallet.usdt.withdraw.networkFee")}</span><strong>{formatUsd(String(network), locale)}</strong></div><div className="ton-withdraw-total"><span>{t("wallet.usdt.withdraw.total")}</span><strong>{formatUsd(String(total), locale)}</strong></div></div>
        {error ? <p className="topup-error" role="alert">{error}</p> : !amountValid && amount ? <p className="topup-error">{t("wallet.usdt.withdraw.error.amountRange", { min: quote.minAmountUsdt, max: quote.maxAmountUsdt })}</p> : amountValid && !balanceValid ? <p className="topup-error">{t("wallet.usdt.withdraw.error.insufficient")}</p> : null}
        <div className="topup-modal-actions"><button className="text-button" type="button" onClick={onClose}>{t("app.common.cancel")}</button><button className="challenge-primary-action" type="button" disabled={saving} aria-disabled={!amountValid || !destination.trim() || !balanceValid} onClick={() => void createWithdrawal()}>{saving ? t("app.common.loading") : t("wallet.usdt.withdraw.confirm")}</button></div>
      </>}
    </div> : null}
    {!loading && !quote && !withdrawal && error ? <p className="topup-error">{error}</p> : null}
    {withdrawal ? <div className="ton-withdraw-body"><div className="ton-deposit-status"><span>{t("wallet.usdt.withdraw.status")}</span><strong>{usdtWithdrawalStatus(withdrawal.status, t)}</strong></div><ValueRow label={t("wallet.usdt.withdraw.amount")} value={`${withdrawal.amount_usdt ?? "—"} USDT`} /><ValueRow label={t("wallet.usdt.withdraw.address")} value={withdrawal.destination_address} />{withdrawal.message_hash ? <p className="transfer-muted">{withdrawal.message_hash}</p> : null}{withdrawal.error_message ? <p className="topup-error">{withdrawal.error_message}</p> : null}<button className="challenge-primary-action" type="button" onClick={onClose}>{t("app.common.done")}</button></div> : null}
  </Sheet>;
}

/** A person-readable reason for a refused withdrawal; server texts are English and technical. */
function usdtWithdrawalCreateError(status: number, payload: { error?: string; code?: string; reason?: string; diagnostics?: { mnemonicWordCount?: number } }, t: TFunction): string {
  if (payload.code === "first_withdrawal_min") return t("wallet.withdraw.error.firstMin");
  if (payload.reason) return usdtWithdrawalAvailabilityError(payload.reason, payload.diagnostics, t);
  if (status === 401) return t("wallet.usdt.withdraw.error.session");
  if (status === 502 || status === 503) return t("wallet.usdt.withdraw.error.network", { detail: payload.error ?? String(status) });
  return payload.error ? t("wallet.usdt.withdraw.error.server", { detail: payload.error }) : t("wallet.usdt.withdraw.error.create");
}

function usdtWithdrawalAvailabilityError(reason: string | undefined, diagnostics: { mnemonicWordCount?: number } | undefined, t: TFunction): string {
  if (reason === "disabled") return t("wallet.usdt.withdraw.unavailable.railDisabled");
  if (reason === "owner_missing") return t("wallet.usdt.withdraw.unavailable.ownerMissing");
  if (reason === "master_invalid") return t("wallet.usdt.withdraw.unavailable.masterInvalid");
  if (reason === "jetton_wallet_missing") return t("wallet.usdt.withdraw.unavailable.jettonWalletMissing");
  if (reason === "withdrawal_disabled") return t("wallet.usdt.withdraw.unavailable.disabled");
  if (reason === "mnemonic_missing") return t("wallet.usdt.withdraw.unavailable.mnemonicMissing");
  if (reason === "mnemonic_invalid") return t("wallet.usdt.withdraw.unavailable.mnemonicInvalid", { count: diagnostics?.mnemonicWordCount ?? 0 });
  return t("wallet.usdt.withdraw.unavailable.setup");
}function ValueRow({ label, value, onCopy, copied, t }: { label: string; value: string; onCopy?: () => void; copied?: boolean; t?: TFunction }) { return <div className="ton-deposit-field"><span>{label}</span><code>{value}</code>{onCopy && t ? <button className="text-button" type="button" onClick={onCopy}>{copied ? t("wallet.usdt.deposit.copied") : t("wallet.usdt.deposit.copy")}</button> : null}</div>; }
async function loadJson<T>(path: string, options?: { method?: string; body?: string }): Promise<T & { error?: string; events?: DepositEvent[] }> { const token = await getAccessToken(); const response = await fetch(`${path}${path.includes("?") ? "&" : "?"}ts=${Date.now()}`, { method: options?.method ?? "GET", cache: "no-store", headers: { Authorization: `Bearer ${token}`, ...(options?.body ? { "Content-Type": "application/json" } : {}) }, body: options?.body }); const payload = (await response.json().catch(() => ({}))) as T & { error?: string }; if (!response.ok || payload.error) throw new Error(payload.error ?? "Request failed."); return payload; }
async function getAccessToken(): Promise<string> { const supabase = getBrowserSupabaseClient(); const { data: { session }, error } = await supabase.auth.getSession(); if (error) throw error; if (!session?.access_token) throw new Error("Supabase session is missing."); return session.access_token; }
function formatUsd(value: string, locale: AppLocale): string { return formatRateMoney(Number(value), locale); }
// A payment with the comment may be any amount, so a different amount is not worth a separate status for the person.
function usdtDepositStatus(status: string, t: TFunction): string { const key = `wallet.usdt.deposit.status.${status === "credited_amount_mismatch" ? "credited" : status}` as MessageKey; return t(key); }
function usdtWithdrawalStatus(status: string, t: TFunction): string { const key = `wallet.usdt.withdraw.status.${status}` as MessageKey; return t(key); }
