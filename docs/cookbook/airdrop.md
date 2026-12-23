---
description: "Send tokens to many recipients in as few transactions as possible."
---

# Pay Many Recipients

**Task:** reward a list of community members with 50 tokens each, in as few transactions as possible.

**Uses:** [Building Transactions](/transaction-building), [Sending and Minting Tokens](/guide/tokens), [Chaining Transactions](/guide/chaining-transactions).

## Solution

```ts
import { chunk } from "@fleet-sdk/common";
import { OutputBuilder, SAFE_MIN_BOX_VALUE, TransactionBuilder, type ErgoUnsignedTransaction } from "@fleet-sdk/core";

const REWARD_TOKEN = "003bd19d0187117f130b62e1bcab0939929ff5c7709f843c5c4dd158949285d0";
const REWARD_AMOUNT = 50n;
const RECIPIENTS_PER_TRANSACTION = 50;

function rewardOutputs(recipients: string[]): OutputBuilder[] {
  return recipients.map((recipient) =>
    new OutputBuilder(SAFE_MIN_BOX_VALUE, recipient).addTokens({ tokenId: REWARD_TOKEN, amount: REWARD_AMOUNT })
  );
}

export async function airdrop(recipients: string[]): Promise<string[]> {
  const [firstBatch, ...otherBatches] = chunk(recipients, RECIPIENTS_PER_TRANSACTION);
  const changeAddress = await ergo.get_change_address();

  // The first transaction spends the wallet's boxes; each later one spends the previous change.
  let first = new TransactionBuilder(await ergo.get_current_height())
    .from(await ergo.get_utxos())
    .to(rewardOutputs(firstBatch))
    .sendChangeTo(changeAddress)
    .payMinFee()
    .build();

  const transactions: ErgoUnsignedTransaction[] = [first];
  for (const batch of otherBatches) {
    first = first.chain((child) => child.to(rewardOutputs(batch))).toArray()[1];
    transactions.push(first);
  }

  const transactionIds: string[] = [];
  for (const transaction of transactions) {
    const signed = await ergo.sign_tx(transaction.toEIP12Object());
    transactionIds.push(await ergo.submit_tx(signed));
  }
  return transactionIds;
}
```

## How It Works

1. **Every output needs ERG.** Each recipient's box holds `SAFE_MIN_BOX_VALUE` (0.001 ERG) along with the tokens, so 50 recipients cost about 0.05 ERG plus the fee. Budget for this before promising an airdrop.
2. **Batches keep transactions a reasonable size.** Transactions and blocks have size limits, so very large airdrops must be split. `chunk()` splits the list; 50 outputs per transaction stays well within limits.
3. **Each batch spends the previous batch's change.** `chain()` creates a builder whose inputs are the previous transaction's change boxes, so the batches can be built up front and submitted one after another without waiting for confirmations.
4. **Each transaction is signed separately.** The user approves one wallet prompt per batch.

If the wallet holds the tokens across many boxes, the first transaction gathers them all, and the change carries the remainder forward.

## Next Steps

- [Mint a Token](/cookbook/mint-token): create the token you're distributing.
- [Fees and Box Values](/best-practices/fees): calculate exact minimum box values instead of using a flat amount.
