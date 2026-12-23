---
description: "Build a transaction step by step: height, inputs, outputs, change, fee, and converting it for signing."
---

# Building Transactions

This page walks through building a transaction with `TransactionBuilder` and `OutputBuilder`, one step at a time, using a concrete task: paying a merchant 2.5 ERG from a user's wallet.

**Assumed knowledge:** [Getting Started](/getting-started), and the ideas of boxes, change, and fees from [Transactions and Fees](/ergo/transactions).

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";
```

## Choosing a Creation Height

Every box records the height at which it was created, so the builder needs a height before it can create any outputs:

```ts
const builder = new TransactionBuilder(height);
```

Use the current blockchain height, from the wallet (`ergo.get_current_height()`) or a provider (`provider.getHeaders({ take: 1 })`). A height far in the past makes your outputs look old for [storage rent](/ergo/transactions#storage-rent), and a height in the future makes the transaction invalid until the chain catches up.

You can change it later with `atHeight(height)`. Every output that doesn't set its own height gets this one when the transaction is built.

## Adding the Boxes to Spend

Inputs are the source of the funds. Pass the boxes the user can spend to `from()`, either one box or an array:

```ts
const builder = new TransactionBuilder(height).from(inputs);
```

You don't have to work out which boxes are needed. Give the builder everything the wallet returned, and at build time it **selects** only enough inputs to cover the outputs and the fee. [Controlling Input Selection](/guide/input-selection) explains how to change that behavior.

Boxes can come from a wallet (`ergo.get_utxos()`), a [blockchain provider](/guide/blockchain-providers), or your own storage. Amounts can be strings or `bigint`, as long as the box matches the `Box` shape:

```ts
type Box = {
  boxId: string;
  transactionId: string;
  index: number;
  ergoTree: string;
  creationHeight: number;
  value: string | bigint;
  assets: { tokenId: string; amount: string | bigint }[];
  additionalRegisters: { R4?: string; R5?: string; R6?: string; R7?: string; R8?: string; R9?: string };
};
```

Calling `from()` again adds more boxes. Adding the same box twice throws a `DuplicateInputError`.

## Sending ERG to Another Address

Outputs are the new boxes the transaction creates. Describe each one with an `OutputBuilder`, giving the amount in nanoERG and the recipient, then pass it to `to()`:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j")); // [!code focus]
```

The recipient can be a base58 address, an ErgoTree hex string, an `ErgoAddress`, or an `ErgoTree`. Amounts can be a `bigint` or a numeric string, but never a JavaScript `number`: integer amounts in nanoERG quickly exceed what a `number` can represent exactly. See [Amounts and Decimals](/ergo/amounts).

To pay several recipients, pass an array:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to([
    new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"),
    new OutputBuilder(100_000_000n, "9fhJkRaSoPfzE9rA3e4ptK51xvyNsLKonYN1xje5LWaLukx7iX2")
  ]);
```

Outputs appear in the transaction in the order you add them. That order matters when a contract expects a specific box at a specific position; pass `{ index }` as the second argument of `to()` to insert an output somewhere other than the end.

## Returning the Change

The inputs the builder selects almost always hold more than the outputs need. The leftover ERG and every leftover token must go somewhere, and `sendChangeTo()` says where:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress); // [!code focus]
```

At build time Fleet adds one or more change boxes to the end of the outputs. Change boxes are marked so you can find them later through `transaction.change`.

If you leave out `sendChangeTo()`, the inputs must exactly match the outputs and fee. Otherwise `build()` throws: a `MalformedTransaction` error for leftover ERG, which can't be burned, or a `NotAllowedTokenBurning` error for leftover tokens, which would be destroyed.

## Paying the Miner

Every transaction needs a fee output for the miner. `payMinFee()` adds Fleet's recommended minimum of 0.0011 ERG:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee(); // [!code focus]
```

To pay a different amount, use `payFee()` with a value in nanoERG:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payFee(2_000_000n); // 0.002 ERG
```

The fee output is placed after your outputs and before the change. [Fees and Box Values](/best-practices/fees) discusses when to pay more.

## Building the Transaction

`build()` runs everything you described, in this order:

1. Runs any [plugins](/guide/plugins) added with `extend()`.
2. Checks token minting rules: at most one token minted, and only in one output.
3. Gives every output without a creation height the builder's height, and adds the fee output.
4. Selects inputs that cover the outputs, the fee, and any tokens you asked to burn.
5. Calculates change, adding inputs if the change box itself needs more ERG.
6. Validates every input's box ID and refuses to burn ERG, or tokens you didn't explicitly ask to burn.

It returns an `ErgoUnsignedTransaction`:

```ts
const transaction = new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();

transaction.id; // known before signing
transaction.inputs; // the selected inputs only
transaction.outputs; // merchant, fee, then change
transaction.change; // only the change boxes
```

If the inputs can't cover the outputs and fee, `build()` throws an `InsufficientInputs` error whose `unreached` property says how much ERG and which tokens are missing. [Handling Errors](/best-practices/error-handling) shows how to turn that into a helpful message.

## Getting the Transaction Signed

An unsigned transaction must be converted to a plain object before a signer can use it. Which shape depends on who signs:

| Signer | Call | Why |
| --- | --- | --- |
| Browser wallet (EIP-12) | `transaction.toEIP12Object()` | Includes the full contents of every input, which wallets need to show the user what is being spent |
| Fleet's `Prover` | Pass the `ErgoUnsignedTransaction` itself | See [Keys and Signing](/guide/keys-and-signing) |
| Other tools | `transaction.toPlainObject()` | The minimal format, with input IDs and extensions only |

```ts
const unsigned = new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build()
  .toEIP12Object();

const signed = await ergo.sign_tx(unsigned);
const transactionId = await ergo.submit_tx(signed);
```

## Adjusting How Change Is Created

`configure()` gives access to the builder's settings. Two of them shape the change:

```ts
new TransactionBuilder(height)
  .from(inputs)
  .to(new OutputBuilder(2_500_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .configure((settings) => {
    settings.setMaxTokensPerChangeBox(50); // split token change across boxes of at most 50 tokens
    settings.isolateErgOnChange(); // keep surplus ERG in its own change box
  })
  .build();
```

By default, change tokens are split across boxes of at most 100 distinct tokens each, and surplus ERG is added to the first change box. Isolating ERG helps hardware wallets such as Ledger, which limit how many tokens a single transaction can show.

`setValuePerByte()` changes the rate used for the minimum value of change boxes; see [Change Boxes Cost ERG Too](/best-practices/fees#change-boxes-cost-erg-too). The other settings control token burning and are covered in [Burning Tokens](/token-burning).

## Next Steps

- [Sending and Minting Tokens](/guide/tokens): put tokens in outputs and create new ones.
- [Wallet Interaction](/wallet-interaction): get `inputs`, `height`, and `changeAddress` from a browser wallet.
- [`TransactionBuilder` reference](/api/core/transaction-builder): every method and setting.
