---
description: "Build, sign, and submit a payment from a back-end hot wallet."
---

# Sign on a Server

**Task:** a back-end service pays out rewards automatically from a hot wallet. It loads the wallet's mnemonic from the environment, builds the payment, signs it, and submits it, with no browser involved.

**Uses:** [Keys and Signing](/guide/keys-and-signing), [Reading the Blockchain](/guide/blockchain-providers).

## Solution

```ts [payout.ts]
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import { ErgoHDKey, Prover } from "@fleet-sdk/wallet";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");

async function loadHotWallet(): Promise<ErgoHDKey> {
  const mnemonic = process.env.HOT_WALLET_MNEMONIC;
  if (!mnemonic) throw new Error("HOT_WALLET_MNEMONIC is not set");

  const parent = await ErgoHDKey.fromMnemonic(mnemonic);
  return parent.deriveChild(0); // the wallet's first address: m/44'/429'/0'/0/0
}

export async function payout(recipient: string, nanoErgs: bigint): Promise<string> {
  const key = await loadHotWallet();
  const address = key.address;

  const [tip] = await provider.getHeaders({ take: 1 });
  const boxes = await provider.getBoxes({ where: { address } });

  const unsigned = new TransactionBuilder(tip.height)
    .from(boxes)
    .to(new OutputBuilder(nanoErgs, recipient))
    .sendChangeTo(address)
    .payMinFee()
    .build();

  const signed = new Prover().signTransaction(unsigned, [key]);

  const result = await provider.submitTransaction(signed);
  if (!result.success) throw new Error(`Payout rejected: ${result.message}`);

  return result.transactionId;
}
```

## How It Works

1. **The key matches the wallet's first address.** `fromMnemonic()` derives the parent path `m/44'/429'/0'/0`; `deriveChild(0)` gives the first address a wallet app shows for the same mnemonic.
2. **Boxes come from the provider,** including unconfirmed change from previous payouts, so payouts can run back to back without waiting for blocks.
3. **`Prover` signs locally.** The mnemonic never leaves the process.
4. **Submission reports failure as a value.** `submitTransaction()` resolves with `success: false` and the node's message instead of throwing.

## Caveats

- **Keep the hot wallet small.** Fund it with only what the next payouts need; a leaked environment variable exposes everything in it. See [Security](/best-practices/security).
- **Payouts that run at the same time can conflict.** Two concurrent calls may select the same boxes, and the second transaction will be rejected as a double spend. Run payouts one at a time, through a queue.
- **Validate `recipient` and `nanoErgs`** before calling `payout()`, especially if they come from user input.

## Next Steps

- [Pay Fees with Tokens](/cookbook/babel-fee-payment): another recipe for wallets.
- [Handling Errors](/best-practices/error-handling): decide which failures to retry.
