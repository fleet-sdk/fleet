---
description: "Control which boxes the builder spends, with forced inclusion and custom selection strategies."
---

# Controlling Input Selection

When you pass boxes to `from()`, the builder doesn't spend all of them. At build time it **selects** only the boxes needed to cover the outputs, the fee, and any burns. This page explains how that selection works and how to change it.

**Assumed knowledge:** [Building Transactions](/transaction-building).

## How Inputs Are Selected by Default

The default strategy, `AccumulativeSelectionStrategy`, walks through your boxes in the order you added them:

1. For each token the outputs need, it adds boxes holding that token until the amount is reached.
2. If the ERG in those boxes isn't enough, it adds more boxes until the ERG target is reached.
3. If the change can't cover the minimum value of its boxes, it repeats the selection with a higher target.

This keeps transactions small and leaves the rest of the user's boxes untouched. If the boxes can't cover the target, `build()` throws `InsufficientInputs`.

## Making Sure a Box Is Spent

Some boxes must be in the transaction whether or not their value is needed: a contract box you're interacting with, or an NFT that proves the user's identity. Pass `{ ensureInclusion: true }` to `from()`:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const [auctionBox] = inputs; // a box locked by a contract you want to spend

new TransactionBuilder(height)
  .from(auctionBox, { ensureInclusion: true }) // [!code focus]
  .and.from(inputs.slice(1)) // `and` is a no-op that makes chains read naturally
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

Included boxes always come first, in the order you added them. That matters because contracts often refer to inputs by position, as in `INPUTS(0)`.

For more control, use `configureSelector()`. It hands you the selector before selection runs, and its `ensureInclusion()` accepts box IDs, a predicate, or `"all"`:

```ts
const MEMBERSHIP_NFT = "7d672d1def471720ca5782fd6473e47e796d9ac0c138d9911346f118b2f6d9d9";

new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .configureSelector((selector) =>
    selector.ensureInclusion((box) => box.assets.some((token) => token.tokenId === MEMBERSHIP_NFT))
  )
  .build();
```

Use `ensureInclusion("all")` to spend every box you passed, which is how you [consolidate](/cookbook/consolidate-utxos) many small boxes into one.

## Preferring Certain Boxes

`orderBy()` sorts the candidate boxes before the strategy runs. To spend the largest boxes first, so fewer inputs are needed:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .configureSelector((selector) => selector.orderBy((box) => box.value, "desc")) // [!code focus]
  .build();
```

Sorting by `creationHeight` ascending spends the oldest boxes first, which keeps them from approaching [storage rent](/ergo/transactions#storage-rent).

## Avoiding Boxes Full of Unrelated Tokens

The default strategy may pick a box holding dozens of tokens only for its ERG. Those tokens are carried into the change, making the transaction bigger and harder to review in a wallet. `CherryPickSelectionStrategy` prefers boxes with fewer distinct tokens:

```ts
import { CherryPickSelectionStrategy } from "@fleet-sdk/core";

new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .configureSelector((selector) => selector.defineStrategy(new CherryPickSelectionStrategy()))
  .build();
```

## Writing Your Own Strategy

`defineStrategy()` also accepts a function. It receives the candidate boxes and the remaining target, and returns the boxes to add. This one spends only boxes created in the last 10,000 blocks:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .configureSelector((selector) =>
    selector.defineStrategy((candidates) => candidates.filter((box) => box.creationHeight > height - 10_000))
  )
  .build();
```

The builder still verifies the result: if your strategy returns too little, `build()` throws `InsufficientInputs`, and if it returns the same box twice, it throws `DuplicateInputSelectionError`. For a reusable strategy, implement a class with a `select(inputs, target)` method.

## Using the Selector on Its Own

`BoxSelector` works outside the builder too, for example to check whether a wallet can afford something before building:

```ts
import { ensureUTxOBigInt } from "@fleet-sdk/common";
import { BoxSelector } from "@fleet-sdk/core";

const selector = new BoxSelector(inputs.map(ensureUTxOBigInt));
const selected = selector.select({ nanoErgs: 5_000_000_000n });
```

The selector works with `bigint` amounts, so convert string amounts with `ensureUTxOBigInt()` first.

## Next Steps

- [Spending from Contracts](/guide/contract-interaction): put `ensureInclusion` to work with contract boxes.
- [Consolidate Small Boxes](/cookbook/consolidate-utxos): spend every box at once.
- [Box selection reference](/api/core/box-selection).
