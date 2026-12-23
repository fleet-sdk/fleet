---
description: "Spend contract boxes, using data inputs and context extensions."
---

# Spending from Contracts

Spending a box locked by a contract is different from spending a wallet box: the contract decides whether the transaction is valid, so your transaction must have exactly the shape it expects. This page covers the tools for that: forcing inputs, reading data inputs, and passing values through context extensions.

**Assumed knowledge:** [Contracts and ErgoScript](/ergo/contracts), [Controlling Input Selection](/guide/input-selection), and [Storing Data in Registers](/guide/registers).

## Reading the Contract's Requirements

Before writing any off-chain code, read the contract and list what it checks. Take a simple fundraising contract:

```scala
{
  val goalReached = OUTPUTS(0).value >= SELF.R4[Long].get && OUTPUTS(0).propositionBytes == SELF.R5[Coll[Byte]].get
  val refund      = HEIGHT > SELF.R6[Int].get && backerPk
  sigmaProp(goalReached) || refund
}
```

To collect the funds, a transaction must spend the contract box and put an output **at index 0** that pays at least the goal (from `R4`) to the beneficiary's script (from `R5`). Output order, register types, and values all matter.

## Spending the Contract Box

Contract boxes come from a [blockchain provider](/guide/blockchain-providers) rather than the wallet. Add the box with `ensureInclusion` so selection can't skip it, then add wallet boxes to cover the fee:

```ts
import { ErgoAddress, OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
import { SByte, SColl, SLong, decodeAs } from "@fleet-sdk/serializer";

const [fundraiser, ...walletBoxes] = inputs;
const goal = decodeAs(fundraiser.additionalRegisters.R4, SLong)?.data;
const beneficiary = decodeAs(fundraiser.additionalRegisters.R5, SColl(SByte))?.data;
if (goal === undefined || !beneficiary) throw new Error("Not a fundraiser box");

const transaction = new TransactionBuilder(height)
  .from(fundraiser, { ensureInclusion: true })
  .and.from(walletBoxes)
  .to(new OutputBuilder(goal, ErgoAddress.fromErgoTree(beneficiary))) // OUTPUTS(0)
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

The beneficiary output is the first output added, so it lands at index 0; the fee and change are appended after it. If a contract needs an output somewhere else, pass `{ index }` to `to()`.

## Reading Data Without Spending It

Many contracts need information from a box they don't own, like an oracle's price. Such boxes are **data inputs**: the contract reads them through `CONTEXT.dataInputs`, and they stay unspent. Add them with `withDataFrom()`:

```ts
const [oracleBox, ...rest] = inputs;

new TransactionBuilder(height)
  .from(rest)
  .withDataFrom(oracleBox) // [!code focus]
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

Data inputs are never selected or spent, and their value doesn't count toward the transaction's balance. Their order matters if the contract uses `CONTEXT.dataInputs(0)`; pass `{ index }` as the second argument to control it.

## Passing Values to the Contract

Some values are known only when the box is spent: the index of an output to check, or a secret preimage. Contracts read them with `getVar[T](id)` from the spending input's **context extension**. To set one, wrap the box in an `ErgoUnsignedInput`:

```ts
import { ErgoUnsignedInput } from "@fleet-sdk/core";
import { SInt } from "@fleet-sdk/serializer";

const [swapBox, ...walletInputs] = inputs;

// The contract reads the index of the output that pays the seller: getVar[Int](0)
const swapInput = new ErgoUnsignedInput(swapBox).setContextExtension({ 0: SInt(0) }); // [!code highlight]

new TransactionBuilder(height)
  .from(swapInput, { ensureInclusion: true })
  .and.from(walletInputs)
  .to(new OutputBuilder(5_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

Keys are context variable IDs (`0`–`255`), and values are Sigma constants, the same kind you put in [registers](/guide/registers). Calling `setContextExtension()` again merges new variables with existing ones.

Context extensions are part of the serialized transaction, so they're covered by the transaction ID and by the bytes the signer signs. Set them before calling `build()`: the built transaction keeps its own copy of each input, so changing an input afterwards has no effect on it.

### Pointing at an Output

A hardcoded output index becomes wrong if an output is later inserted before the one it points at. Instead of a constant, pass a callback that asks for the index of the output:

```ts
import { ErgoUnsignedInput } from "@fleet-sdk/core";
import { SInt } from "@fleet-sdk/serializer";

const [swapBox, ...walletInputs] = inputs;

const payment = new OutputBuilder(5_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j");
const swapInput = new ErgoUnsignedInput(swapBox).setContextExtension({
  0: (ctx) => SInt(ctx.outputIndex(payment)) // [!code highlight]
});

const transaction = new TransactionBuilder(height)
  .from(swapInput, { ensureInclusion: true })
  .and.from(walletInputs)
  .to(payment)
  .to(new OutputBuilder(1_000_000n, changeAddress), { index: 0 }) // moves the payment to index 1
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();

transaction.inputs[0].extension; // { 0: "0402" }, which is SInt(1)
```

`build()` calls the callbacks when the order of the outputs is final, including the fee and change. `outputIndex()` takes the same `OutputBuilder` instance you added to the transaction, not a clone, and throws `NotFoundError` if it isn't there.

Callbacks stay on your input, so building again resolves them again. Until then they have no value: reading `extension` or serializing `swapInput` itself throws `UnresolvedContextExtension`. Read the inputs of the built transaction instead.

## Caveats

- **Fleet doesn't run the contract.** `build()` checks balances and Fleet's own rules, but a transaction that violates the contract builds fine and is rejected by the network. Run it against the contract with [`@fleet-sdk/mock-chain`](/guide/testing-contracts) first.
- **Selected wallet boxes come after included ones.** If a contract inspects `INPUTS(1)`, add that box with `ensureInclusion` too, in the right order.
- **The box may already be spent.** Fetch contract boxes immediately before building, and expect submission to fail when another user spends the box first.

## Next Steps

- [Chaining Transactions](/guide/chaining-transactions): build a transaction that spends another's outputs.
- [Testing Contracts](/guide/testing-contracts): check that a transaction satisfies a contract before sending it.
- [`ErgoUnsignedInput` reference](/api/core/models#ergounsignedinput).
