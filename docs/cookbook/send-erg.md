---
description: "Send ERG from a web page through the user's browser wallet."
---

# Send ERG from a Wallet

**Task:** a web page has a form with a recipient address and an amount. When the user submits it, ask their browser wallet to send the payment.

**Uses:** [Building Transactions](/transaction-building), [Wallet Interaction](/wallet-interaction), [Working with Addresses](/guide/addresses), [Handling Errors](/best-practices/error-handling).

## Solution

```ts
import { ErgoAddress, InsufficientInputs, Network, OutputBuilder, TransactionBuilder, validateAddress } from "@fleet-sdk/core";

function isMainnetAddress(text: string): boolean {
  return validateAddress(text) && ErgoAddress.getNetworkType(text) === Network.Mainnet;
}

/** Sends `nanoErgs` (1 ERG = 1_000_000_000n) to `recipient` and returns the transaction ID. */
export async function sendErg(recipient: string, nanoErgs: bigint): Promise<string> {
  if (!isMainnetAddress(recipient)) throw new Error("Enter a valid mainnet address.");
  if (nanoErgs <= 0n) throw new Error("Enter an amount greater than zero.");

  const wallet = ergoConnector.nautilus;
  if (!wallet || !(await wallet.connect())) throw new Error("Connect a wallet to continue.");

  let unsignedTransaction;
  try {
    unsignedTransaction = new TransactionBuilder(await ergo.get_current_height())
      .from(await ergo.get_utxos())
      .to(new OutputBuilder(nanoErgs, recipient))
      .sendChangeTo(await ergo.get_change_address())
      .payMinFee()
      .build()
      .toEIP12Object();
  } catch (error) {
    if (error instanceof InsufficientInputs) {
      throw new Error("Your wallet doesn't have enough ERG to cover this payment and the fee.");
    }
    throw error;
  }

  const signedTransaction = await ergo.sign_tx(unsignedTransaction); // rejects if the user declines
  return ergo.submit_tx(signedTransaction);
}
```

## How It Works

1. **Validate before building.** The address check catches typos and testnet addresses, and the amount check rejects zero and negative values. Neither error should reach the wallet.
2. **The amount is in nanoERG.** Like every amount in Fleet, it's a `bigint` count of the smallest unit. If your form collects ERG as text, convert it when you read the form; see [Converting at the Edges](/ergo/amounts#converting-at-the-edges).
3. **Build with everything the wallet has.** The builder selects only the boxes it needs and returns the rest as change.
4. **Explain shortfalls.** `InsufficientInputs` means the wallet's boxes can't cover the payment and the fee. Its `unreached` property holds the missing amounts if you want to show them; see [Turning a Shortfall into a Message](/best-practices/error-handling#turning-a-shortfall-into-a-message).
5. **Sign, then submit.** `sign_tx()` and `submit_tx()` reject if the user declines or the node refuses; let the caller show that message.

## Next Steps

- [Pay Many Recipients](/cookbook/airdrop): one transaction, many outputs.
- [Handling Errors](/best-practices/error-handling): every error the builder can throw.
