---
description: "Package reusable transaction logic as a `TransactionBuilder` plugin."
---

# Writing Plugins

When several transactions share the same logic, like interacting with a protocol, adding a platform fee, or swapping tokens for ERG, you can package it as a **plugin**. A plugin adds inputs, outputs, and fees to a transaction through a small, controlled interface. Fleet's [Babel Fees](/guide/babel-fees) and [AgeUSD](/guide/ageusd) packages are plugins.

**Assumed knowledge:** [Building Transactions](/transaction-building) and [Spending from Contracts](/guide/contract-interaction).

## Using a Plugin

Pass a plugin to `extend()`. It runs at the start of `build()`, before input selection, so anything it adds is selected, balanced, and validated like the rest of the transaction:

```ts
import { BabelSwapPlugin } from "@fleet-sdk/babel-fees-plugin";
import { TransactionBuilder } from "@fleet-sdk/core";

const [babelBox, ...walletBoxes] = inputs;

new TransactionBuilder(height)
  .from(walletBoxes)
  .extend(BabelSwapPlugin(babelBox, { tokenId: "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04", amount: "2" }))
  .payMinFee()
  .sendChangeTo(changeAddress)
  .build();
```

You can call `extend()` several times. Plugins run in the order they were added, once each.

## Writing a Plugin

A plugin is a function that receives a `FleetPluginContext`. By convention, you write a factory that takes the plugin's options and returns that function. Here is a plugin that adds a platform fee as a percentage of a payment:

```ts
import { type FleetPlugin, OutputBuilder, SAFE_MIN_BOX_VALUE } from "@fleet-sdk/core";

const PLATFORM_ADDRESS = "9fhJkRaSoPfzE9rA3e4ptK51xvyNsLKonYN1xje5LWaLukx7iX2";

export function PlatformFeePlugin(paymentNanoErgs: bigint, basisPoints = 50n): FleetPlugin {
  const fee = (paymentNanoErgs * basisPoints) / 10_000n;
  const amount = fee > SAFE_MIN_BOX_VALUE ? fee : SAFE_MIN_BOX_VALUE;

  return ({ addOutputs }) => {
    addOutputs(new OutputBuilder(amount, PLATFORM_ADDRESS));
  };
}
```

Validate options and compute amounts in the factory, outside the returned function, so that mistakes throw when the plugin is created rather than in the middle of `build()`.

## What a Plugin Can Do

The context exposes five operations:

| Operation | Effect |
| --- | --- |
| `addInputs(boxes)` | Adds inputs **and forces their inclusion**. Returns the new input count. |
| `addDataInputs(boxes, { index? })` | Adds data inputs. Returns the new count. |
| `addOutputs(outputs, { index? })` | Adds outputs, optionally at a position. Returns the new count. |
| `burnTokens(tokens)` | Burns tokens, only if the builder allows it with `allowTokenBurningFromPlugins()` or `allowTokenBurning()`. Throws `NotAllowedTokenBurning` otherwise. |
| `setFee(amount)` | Replaces the transaction fee. |

A plugin can't remove what the caller added or change the change address, so users of your plugin keep control of their transaction. Because added inputs are always included, a plugin that spends a contract box doesn't have to worry about selection skipping it.

Contracts often need the index of an output in a context extension. Don't derive it from the returned count: the index becomes wrong if another plugin, or the caller, inserts an output before yours. Pass a callback instead, and `build()` resolves it once the order of the outputs is final:

```ts
import { ErgoUnsignedInput } from "@fleet-sdk/core";
import { SInt } from "@fleet-sdk/serializer";

function SwapPlugin(contractBox: (typeof inputs)[number], payment: OutputBuilder): FleetPlugin {
  return ({ addInputs, addOutputs }) => {
    addOutputs(payment);
    addInputs(
      new ErgoUnsignedInput(contractBox).setContextExtension({
        0: (ctx) => SInt(ctx.outputIndex(payment)) // [!code highlight]
      })
    );
  };
}
```

See [Pointing at an Output](/guide/contract-interaction#pointing-at-an-output).

## Reaching the Builder's Internals

For cases plugins don't cover, `eject()` gives direct access to the builder's input, data input, and output collections, its settings, and its selector. Code using `eject()` can do anything, including breaking invariants plugins can't, so treat it as a last resort:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .eject(({ outputs, settings }) => {
    if (outputs.length > 10) settings.isolateErgOnChange();
  })
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

## Next Steps

- [Babel Fees](/guide/babel-fees) and [AgeUSD](/guide/ageusd): two complete plugins.
- [Compiling Contracts](/guide/compiling-contracts): create the contracts your plugins interact with.
- [`FleetPluginContext` reference](/api/core/transaction-builder#fleetplugin).
