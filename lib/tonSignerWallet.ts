import { WalletContractV4, WalletContractV5R1 } from "@ton/ton";
import type { Address } from "@ton/ton";

/**
 * The operating (hot) wallet that signs TON and USDT payouts.
 *
 * One seed phrase controls a different address for each wallet version. Tonkeeper and Telegram's wallet create W5
 * (v5r1) wallets today, while the server used to derive only v4, so a new hot wallet made in an app did not match
 * TON_WITHDRAWAL_SOURCE_ADDRESS («source address does not match the configured signer»). The version is now taken
 * from the configured address; without one, TON_WITHDRAWAL_WALLET_VERSION (v4 | v5r1) decides, v4 by default.
 */
export type SignerWalletVersion = "v4" | "v5r1";
export type SignerWallet = WalletContractV4 | WalletContractV5R1;

export function signerWalletFor(publicKey: Buffer, version: SignerWalletVersion, network: "mainnet" | "testnet"): SignerWallet {
  if (version === "v4") return WalletContractV4.create({ workchain: 0, publicKey });
  return WalletContractV5R1.create({
    publicKey,
    walletId: { networkGlobalId: network === "testnet" ? -3 : -239, context: { walletVersion: "v5r1", workchain: 0, subwalletNumber: 0 } }
  });
}

export function configuredSignerVersion(): SignerWalletVersion {
  const value = (process.env.TON_WITHDRAWAL_WALLET_VERSION ?? "").trim().replace(/^["']|["']$/g, "").toLowerCase();
  return value === "v5r1" || value === "v5" || value === "w5" ? "v5r1" : "v4";
}

/**
 * The signer wallet whose address equals the configured source (raw form), or, without a configured source, the one of
 * the configured version. Null when the seed controls no wallet at the configured address.
 */
export function resolveSignerWallet(publicKey: Buffer, network: "mainnet" | "testnet", configuredSourceRaw: string | null): SignerWallet | null {
  if (!configuredSourceRaw) return signerWalletFor(publicKey, configuredSignerVersion(), network);
  for (const version of ["v4", "v5r1"] as const) {
    const wallet = signerWalletFor(publicKey, version, network);
    if (wallet.address.toRawString() === configuredSourceRaw) return wallet;
  }
  return null;
}

/** Addresses this seed controls, for a mismatch message that tells the operator what to put in the env. */
export function signerAddressHints(publicKey: Buffer, network: "mainnet" | "testnet"): string {
  return (["v4", "v5r1"] as const)
    .map((version) => `${version}: ${(signerWalletFor(publicKey, version, network).address as Address).toString({ bounceable: false, testOnly: network === "testnet" })}`)
    .join(", ");
}
