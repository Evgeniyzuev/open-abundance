"use client";

import { ArrowLeft, Bot, Building2, ChevronRight, CircleHelp, Coins, Send, Wallet } from "lucide-react";
import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import type { MessageKey } from "@/lib/i18n";
import type { WalletFees } from "@/lib/useWalletFees";

type TFunction = (key: MessageKey, values?: Record<string, string | number>) => string;

/** Where the person pays from; each source has its own short path. */
export type CryptoTopUpSource = "cryptoBot" | "telegramWallet" | "tonWallet" | "exchange" | "other";

const PRESETS = [5, 10, 25, 50];
const MAX_USD = 100_000;

/** The amount the person typed, as a string with at most 2 decimals, or null. */
export function parseTopUpAmount(value: string): string | null {
  const text = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const numeric = Number(text);
  return numeric >= 0.01 && numeric <= MAX_USD ? text : null;
}

const SOURCES: Array<{ key: CryptoTopUpSource; icon: typeof Wallet }> = [
  { key: "cryptoBot", icon: Bot },
  { key: "telegramWallet", icon: Send },
  { key: "tonWallet", icon: Wallet },
  { key: "exchange", icon: Building2 },
  { key: "other", icon: Coins }
];

const FAQ: Array<{ q: MessageKey; a: MessageKey }> = [
  { q: "wallet.crypto.faq.which.q", a: "wallet.crypto.faq.which.a" },
  { q: "wallet.crypto.faq.cryptoBot.q", a: "wallet.crypto.faq.cryptoBot.a" },
  { q: "wallet.crypto.faq.telegramWallet.q", a: "wallet.crypto.faq.telegramWallet.a" },
  { q: "wallet.crypto.faq.tonWallet.q", a: "wallet.crypto.faq.tonWallet.a" },
  { q: "wallet.crypto.faq.exchange.q", a: "wallet.crypto.faq.exchange.a" },
  { q: "wallet.crypto.faq.other.q", a: "wallet.crypto.faq.other.a" },
  { q: "wallet.crypto.faq.network.q", a: "wallet.crypto.faq.network.a" },
  { q: "wallet.crypto.faq.time.q", a: "wallet.crypto.faq.time.a" },
  { q: "wallet.crypto.faq.fees.q", a: "wallet.crypto.faq.fees.a" },
  { q: "wallet.crypto.faq.linking.q", a: "wallet.crypto.faq.linking.a" },
  { q: "wallet.crypto.faq.mistake.q", a: "wallet.crypto.faq.mistake.a" }
];

/**
 * The first screen of a crypto top-up: how much, then where the person pays from. Each source leads to its own short
 * screen. The (?) button opens a step-by-step guide and answers to common questions.
 */
export default function CryptoTopUpSheet({ cryptoPayEnabled, fees, initialAmount, t, onClose, onSelect, onToncoin }: {
  cryptoPayEnabled: boolean;
  /** Prefilled amount, e.g. exactly what a started transfer is short of. */
  initialAmount?: string | null;
  fees: WalletFees | null;
  t: TFunction;
  onClose: () => void;
  onSelect: (source: CryptoTopUpSource, amount: string) => void;
  /** Paying in Toncoin instead of USDT. */
  onToncoin: () => void;
}) {
  const [amount, setAmount] = useState(initialAmount && parseTopUpAmount(initialAmount) ? initialAmount : "10");
  const [help, setHelp] = useState(false);
  const valid = parseTopUpAmount(amount);

  function feeLine(source: CryptoTopUpSource): string | null {
    if (!fees) return null;
    if (source === "cryptoBot") return t("fees.deposit.cryptoPay", { percent: fees.deposit.cryptoPayPercent });
    return fees.deposit.usdtTonPercent > 0 ? t("wallet.crypto.feeChain", { percent: fees.deposit.usdtTonPercent }) : null;
  }

  return (
    <Sheet bare className="small" ariaLabel={t("wallet.deposit.title")} onClose={onClose}>
      <div className="modal-header">
        {help
          ? <button className="text-button topup-back" type="button" onClick={() => setHelp(false)}><ArrowLeft size={16} />{t("wallet.crypto.back")}</button>
          : <button className="text-button" type="button" onClick={onClose}>{t("app.common.cancel")}</button>}
        <h2>{help ? t("wallet.crypto.helpTitle") : t("wallet.deposit.title")}</h2>
        {help ? <span /> : <button className="topup-help-button" type="button" aria-label={t("wallet.crypto.helpTitle")} onClick={() => setHelp(true)}><CircleHelp size={22} /></button>}
      </div>

      {help ? <div className="topup-faq">
        {FAQ.map((item, index) => <details key={item.q} open={index === 0}>
          <summary>{t(item.q)}</summary>
          {t(item.a).split("\n").map((line, lineIndex) => <p key={lineIndex}>{line}</p>)}
        </details>)}
      </div> : <div className="topup-start">
        <div className="topup-amount">
          <label className="finance-field">
            <span>{t("wallet.crypto.amount")}</span>
            <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </label>
          <div className="cryptopay-presets" role="group" aria-label={t("wallet.crypto.amount")}>
            {PRESETS.map((value) => <button className={Number(amount) === value ? "chip is-active" : "chip"} key={value} type="button" onClick={() => setAmount(String(value))}>${value}</button>)}
          </div>
          {amount.trim() && !valid ? <p className="topup-error">{t("wallet.usdt.deposit.amountWantedInvalid")}</p> : null}
        </div>

        <h3 className="topup-source-title">{t("wallet.crypto.sourceTitle")}</h3>
        <div className="wallet-crypto-method-list topup-source-list">
          {SOURCES.filter(({ key }) => key !== "cryptoBot" || cryptoPayEnabled).map(({ key, icon: Icon }) => {
            const fee = feeLine(key);
            return <button className="wallet-crypto-method-card topup-source-card" key={key} type="button" disabled={!valid} onClick={() => valid && onSelect(key, valid)}>
              <i aria-hidden="true"><Icon size={20} /></i>
              <div>
                <strong>{t(`wallet.crypto.source.${key}` as MessageKey)}</strong>
                <span>{t(`wallet.crypto.source.${key}.hint` as MessageKey)}</span>
                {fee ? <em className="wallet-fee-line">{fee}</em> : null}
              </div>
              <ChevronRight size={18} aria-hidden="true" />
            </button>;
          })}
        </div>
        <p className="transfer-muted topup-network-note">{t("wallet.crypto.networkNote")}</p>
        <button className="text-button topup-toncoin" type="button" onClick={onToncoin}>{t("wallet.crypto.toncoin")}</button>
      </div>}
    </Sheet>
  );
}
