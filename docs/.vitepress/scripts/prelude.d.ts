// Ambient declarations shared by documentation examples during `pnpm docs:check`.
//
// These are NOT part of Fleet SDK. They stand in for values that examples get
// from a wallet or a blockchain provider, so short snippets can focus on one idea.
//
// The `ergo` and `ergoConnector` objects are injected by EIP-12 compatible browser
// wallets (such as Nautilus). Only the members used in the docs are declared here.

import type { Box, EIP12UnsignedTransaction, SignedTransaction } from "@fleet-sdk/common";

type UTxOFilter = {
  nanoErgs?: string;
  tokens?: { tokenId: string; amount?: string }[];
};

interface ErgoContextApi {
  get_utxos(filter?: UTxOFilter): Promise<Box<string>[]>;
  get_balance(tokenId: "all"): Promise<{ tokenId: string; balance: string }[]>;
  get_balance(tokenId?: string): Promise<string>;
  get_change_address(): Promise<string>;
  get_used_addresses(): Promise<string[]>;
  get_unused_addresses(): Promise<string[]>;
  get_current_height(): Promise<number>;
  sign_tx(transaction: EIP12UnsignedTransaction): Promise<SignedTransaction>;
  submit_tx(transaction: SignedTransaction): Promise<string>;
}

interface ErgoWalletConnector {
  connect(): Promise<boolean>;
  isConnected(): Promise<boolean>;
  disconnect(): Promise<boolean>;
}

declare global {
  /** Node.js environment variables, for back-end examples (stands in for `@types/node`). */
  const process: { env: Record<string, string | undefined> };

  /** Current blockchain height, usually from `ergo.get_current_height()`. */
  const height: number;
  /** Spendable boxes, usually from `ergo.get_utxos()` or a blockchain provider. */
  const inputs: Box<string>[];
  /** The user's change address, usually from `ergo.get_change_address()`. */
  const changeAddress: string;

  /** EIP-12 context API, available after a successful `connect()`. */
  const ergo: ErgoContextApi;
  /** EIP-12 connection API, injected by browser wallets. */
  const ergoConnector: Record<string, ErgoWalletConnector | undefined> & {
    nautilus?: ErgoWalletConnector;
  };
}
