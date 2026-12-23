---
description: "Merge many small boxes into one."
---

# Consolidate Small Boxes

**Task:** a wallet that receives many small payments ends up with hundreds of boxes, which makes every later transaction larger and slower to sign. Merge them into a single box.

**Uses:** [Controlling Input Selection](/guide/input-selection), [Building Transactions](/transaction-building).

## Solution

```ts
import { utxoFilter } from "@fleet-sdk/common";
import { TransactionBuilder } from "@fleet-sdk/core";

const MAX_INPUTS = 50;

export async function consolidate(): Promise<string | undefined> {
  const address = await ergo.get_change_address();

  // Up to 50 boxes, holding no more than 20 distinct token types between them.
  const boxes = utxoFilter(await ergo.get_utxos(), {
    max: { count: MAX_INPUTS, aggregatedDistinctTokens: 20 }
  });
  if (boxes.length < 2) return; // nothing to merge

  const transaction = new TransactionBuilder(await ergo.get_current_height())
    .from(boxes)
    .sendChangeTo(address)
    .payMinFee()
    .configureSelector((selector) => selector.ensureInclusion("all"))
    .build();

  const signed = await ergo.sign_tx(transaction.toEIP12Object());
  return ergo.submit_tx(signed);
}
```

## How It Works

1. **There are no outputs besides change.** All the value of the inputs, minus the fee, goes into change boxes at the user's own address.
2. **`ensureInclusion("all")` spends every box you pass,** instead of only as many as needed, which would be none.
3. **`utxoFilter()` limits the batch.** `max.count` caps the number of inputs. `max.aggregatedDistinctTokens` keeps only boxes whose tokens fit within 20 distinct token IDs in total, so the change stays a single box. Run the function again to merge the next batch.

The change holds up to 100 distinct tokens per box by default. Wallets with more token types end up with several change boxes; see [Adjusting How Change Is Created](/transaction-building#adjusting-how-change-is-created).

## Next Steps

- [Sign on a Server](/cookbook/server-side-signing): run maintenance like this from a back end.
- [Fees and Box Values](/best-practices/fees): what larger transactions cost.
