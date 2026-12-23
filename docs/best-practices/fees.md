---
description: "Choose a miner fee, and calculate minimum box values, including for change boxes."
---

# Fees and Box Values

Every transaction pays a miner fee, and every box must hold a minimum amount of ERG. Too little of either and the transaction is rejected; too much and users overpay. This page explains how to choose both.

**Assumed knowledge:** [Transactions and Fees](/ergo/transactions).

## Choosing a Miner Fee

`payMinFee()` pays `RECOMMENDED_MIN_FEE_VALUE`, 0.0011 ERG. That's enough for ordinary payments, token transfers, and minting.

Pay more with `payFee()` when a transaction is large or expensive to validate:

- many inputs or outputs, such as an [airdrop](/cookbook/airdrop) or [consolidation](/cookbook/consolidate-utxos),
- complex contracts, or many data inputs,
- or when it must be included quickly while the mempool is busy.

There is no gas estimation on Ergo: the fee is a fixed amount you choose. When a node rejects a transaction for its fee, the error message says so.

## Paying the Exact Minimum Box Value

Every output must hold at least 360 nanoERG per byte of its serialized size. `SAFE_MIN_BOX_VALUE` (0.001 ERG) is a convenient flat amount that covers small boxes, but it's about 25 times more than a one-token box needs, and it's not enough for very large boxes. `build()` throws `InsufficientBoxValue` if an output, including the fee, holds less than the minimum.

To pay exactly the minimum, pass `estimateMinBoxValue()` as the output's value. The value is calculated when the transaction is built, from the output's final size:

```ts
import { OutputBuilder, TransactionBuilder, estimateMinBoxValue } from "@fleet-sdk/core";

const transaction = new TransactionBuilder(height)
  .from(inputs)
  .to(
    new OutputBuilder(estimateMinBoxValue(), "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j").addTokens({
      tokenId: "003bd19d0187117f130b62e1bcab0939929ff5c7709f843c5c4dd158949285d0",
      amount: 1n
    })
  )
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();

transaction.outputs[0].value; // 39960n for this box
```

Reading `value` before the output has a creation height throws, because the size depends on it.

The trade-off: a box at exactly the minimum leaves no margin. Contracts that require "at least N" ERG, or recipients who later add tokens to the box, may need more.

## Change Boxes Cost ERG Too

Every change box needs its own minimum value, whether it holds tokens or only ERG. The builder accounts for this automatically, adding inputs if the remaining ERG can't cover the change boxes. That's why a token transfer may select more inputs than the payment alone requires, and why a wallet with plenty of tokens but almost no ERG can fail with `InsufficientInputs`.

It also applies to plain payments. If paying would leave less than about 0.00003 ERG as change, the builder adds another input, or throws `InsufficientInputs` if there isn't one. Inputs that match the outputs and fee exactly need no change box.

The minimum is calculated at 360 nanoERG per byte. If miners vote to change the network parameter, or you want a margin, set another rate. It applies to every output, so pass the same rate to `estimateMinBoxValue()`:

```ts
new TransactionBuilder(height).configure((settings) => settings.setValuePerByte(500n));
```

## Planning for Storage Rent

Boxes untouched for four years can be charged [storage rent](/ergo/transactions#storage-rent). If a box's ERG can't cover the rent, a miner can claim it, tokens included. For long-lived boxes, such as contract state, vaults, or NFTs meant to be held for years, put enough ERG in the box or design a way to refresh it.

## Next Steps

- [Handling Errors](/best-practices/error-handling): react to insufficient funds and rejected transactions.
- [`estimateMinBoxValue()` reference](/api/core/output-builder#estimateminboxvalue).
