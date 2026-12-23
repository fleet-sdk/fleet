---
description: "Install Fleet, then build a first unsigned transaction from live mainnet data."
---

# Getting Started

This page takes you from an empty project to a real, unsigned Ergo transaction built from live mainnet data. It takes about five minutes.

**Assumed knowledge:** basic TypeScript and `async`/`await`. You don't need to know Ergo yet; terms like *box* and *change* link to [Ergo Essentials](/ergo/) when they first appear.

## Requirements

- Node.js 22 or later, Bun, or any modern browser. The packages declare `"node": ">=22"`.
- A package manager: npm, pnpm, yarn, or bun.
- An Ergo address you control, if you want to sign and send the transaction at the end. A browser wallet such as [Nautilus](https://github.com/nautls/nautilus-wallet) gives you one.

## Installing Fleet

Fleet is split into [several packages](/guide/introduction#how-the-packages-fit-together). For a first transaction you need two: `@fleet-sdk/core` to build it and `@fleet-sdk/blockchain-providers` to read the boxes it spends.

::: code-group

```bash [npm]
npm install @fleet-sdk/core @fleet-sdk/blockchain-providers
```

```bash [pnpm]
pnpm add @fleet-sdk/core @fleet-sdk/blockchain-providers
```

```bash [yarn]
yarn add @fleet-sdk/core @fleet-sdk/blockchain-providers
```

```bash [bun]
bun add @fleet-sdk/core @fleet-sdk/blockchain-providers
```

:::

## Building Your First Transaction

Suppose you want to send 1 ERG to a friend. On Ergo, that means spending one or more [boxes](/ergo/boxes) you own and creating new ones: one for your friend, one for the miner's fee, and one returning the leftover funds (the *change*) to you.

Create a file named `send.ts`. Replace `SENDER` with your own address:

```ts [send.ts]
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const SENDER = "9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By";
const RECIPIENT = "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");

// 1. Read the current height and the sender's unspent boxes
const [tip] = await provider.getHeaders({ take: 1 });
const inputs = await provider.getBoxes({ where: { address: SENDER } });

// 2. Describe the transaction
const transaction = new TransactionBuilder(tip.height)
  .from(inputs)
  .to(new OutputBuilder(1_000_000_000n, RECIPIENT)) // 1 ERG = 1,000,000,000 nanoERG
  .sendChangeTo(SENDER)
  .payMinFee()
  .build();

// 3. Inspect the result
console.log(transaction.toEIP12Object());
```

Run it:

::: code-group

```bash [Node.js 22.18+]
node send.ts
```

```bash [Bun]
bun send.ts
```

```bash [Older Node.js]
npx tsx send.ts
```

:::

You'll see a plain object with three parts. Here it is shortened:

```json
{
  "inputs": [{ "boxId": "0c468742…", "value": "727147791663", "extension": {} }],
  "dataInputs": [],
  "outputs": [
    { "value": "1000000000", "ergoTree": "0008cd02f4e6…" },
    { "value": "1100000", "ergoTree": "1005040004000e36…" },
    { "value": "726146691663", "ergoTree": "0008cd03fe06…", "assets": [{ "tokenId": "ac95f000…", "amount": "1" }, …] }
  ]
}
```

The outputs are, in order, the payment to `RECIPIENT`, the miner fee of 0.0011 ERG, and the change returned to `SENDER`, including any tokens the spent box held. You didn't calculate any of those amounts. Fleet selected enough inputs, added the fee box, and put everything that was left into a change box.

All amounts are `bigint` values in **nanoERG**, the smallest unit of ERG; [Amounts and Decimals](/ergo/amounts) explains why. The underscores in `1_000_000_000n` are numeric separators that make large numbers readable.

## What You Just Built

The result of `build()` is an **unsigned** transaction: a complete description of what should happen, without the cryptographic proofs that authorize spending the inputs. To send it to the network, the owner of the inputs must sign it. In a dApp, that is the user's wallet:

<!-- no-typecheck -->
```ts
const signed = await ergo.sign_tx(transaction.toEIP12Object());
const transactionId = await ergo.submit_tx(signed);
```

[Wallet Interaction](/wallet-interaction) explains where `ergo` comes from and how to ask the user for access.

## How to Read the Examples

Most examples in this guide focus on one idea, so they don't repeat the code that fetches data. Unless an example shows otherwise, assume these values already exist:

| Name | Type | Usually comes from |
| --- | --- | --- |
| `height` | `number` | `ergo.get_current_height()` or `provider.getHeaders({ take: 1 })` |
| `inputs` | `Box<string>[]` | `ergo.get_utxos()` or `provider.getBoxes(...)` |
| `changeAddress` | `string` | `ergo.get_change_address()` or your own address |

Imports are shown the first time a name appears on a page and omitted after that. Every TypeScript example in these docs is type-checked against the current Fleet source in CI.

## Next Steps

- [Ergo Essentials](/ergo/): understand the boxes, tokens, and fees you just worked with.
- [Building Transactions](/transaction-building): every step of the builder in detail.
- [Wallet Interaction](/wallet-interaction): sign and submit through a browser wallet.
