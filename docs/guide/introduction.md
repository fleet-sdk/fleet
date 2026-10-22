# What is Fleet SDK?

Fleet SDK (Fluent Ergo Toolset) is a set of TypeScript packages for writing **off-chain code** for the [Ergo](https://ergoplatform.org/) blockchain: the part of an application that reads blockchain state, builds transactions, asks someone to sign them, and sends them to the network.

If you have built a dApp on an account-based chain, the first surprise on Ergo is that there are no accounts to call methods on. Every transaction spends existing *boxes* and creates new ones, and your application is responsible for choosing those boxes, making the amounts add up, returning change, and paying the miner. Fleet takes care of that bookkeeping so your code can describe the outcome you want:

```ts
import { OutputBuilder, TransactionBuilder } from "@fleet-sdk/core";

const unsignedTransaction = new TransactionBuilder(height)
  .from(inputs) // boxes the sender can spend
  .to(new OutputBuilder(1_000_000_000n, "9gNvAv97W71Wm33GoXgSQBFJxinFubKvE6wh2dEhFTSgYEe783j"))
  .sendChangeTo(changeAddress)
  .payMinFee()
  .build();
```

That transaction pays 1 ERG to the recipient. Fleet picked enough of the `inputs` to cover the payment and the fee, created a change box for the leftover ERG and tokens, and checked that nothing would be burned by accident.

## Who Fleet Is For

Fleet is for JavaScript and TypeScript developers who are:

- building **dApp front ends** that talk to browser wallets such as Nautilus,
- writing **back-end services** that create, sign, or monitor transactions,
- **testing ErgoScript contracts** without deploying them,
- or building **wallets and tools** that need keys, signatures, and binary encoding.

You don't need to know ErgoScript to use the transaction builder, but you do need a working picture of boxes, tokens, and transactions. If those terms are new, read [Ergo Essentials](/ergo/) first. It takes about 15 minutes.

## What Fleet Is Not

- **Not a wallet.** Fleet can derive keys and sign, but it doesn't store secrets, show confirmation screens, or manage user accounts. In a browser dApp, the user's wallet signs.
- **Not a node or an indexer.** Fleet reads blockchain data through a [provider](/guide/blockchain-providers) such as an ergo-graphql server, or through the connected wallet.
- **Not a contract language.** Contracts are written in [ErgoScript](/ergo/contracts). Fleet can compile ErgoScript and test it, but the contract logic lives on-chain.

## How the Packages Fit Together

Fleet is a monorepo of small packages. Most applications start with `@fleet-sdk/core` and add others as they need them.

| Package | Use it to |
| --- | --- |
| [`@fleet-sdk/core`](/api/core/transaction-builder) | Build transactions and outputs, work with addresses, ErgoTrees, and boxes |
| [`@fleet-sdk/wallet`](/api/wallet) | Generate mnemonics, derive keys, and sign transactions or messages without a browser wallet |
| [`@fleet-sdk/serializer`](/api/serializer) | Encode and decode register values and other Sigma data |
| [`@fleet-sdk/blockchain-providers`](/api/blockchain-providers) | Query boxes, transactions, and headers, and submit signed transactions |
| [`@fleet-sdk/compiler`](/api/compiler) | Compile ErgoScript to an ErgoTree |
| [`@fleet-sdk/mock-chain`](/api/mock-chain) | Run transactions against contracts in unit tests |
| [`@fleet-sdk/crypto`](/api/crypto) | Hash and encode bytes (Blake2b, SHA-256, hex, base58, base64) |
| [`@fleet-sdk/common`](/api/common) | Shared types and utilities used by every other package |
| [`@fleet-sdk/babel-fees-plugin`](/api/babel-fees-plugin) | Let users pay network fees with tokens instead of ERG |
| [`@fleet-sdk/ageusd-plugin`](/api/ageusd-plugin) | Mint and redeem SigmaUSD stablecoins and reserve coins |

The dependencies flow in one direction. `common` and `crypto` sit at the bottom, `serializer` builds on them, `core` builds on all three, and everything else builds on `core`:

```text
common ─┬─ crypto ─┬─ serializer ─┬─ core ─┬─ wallet ──── mock-chain
        │          │              │        ├─ compiler
        │          │              │        ├─ blockchain-providers
        │          │              │        └─ plugins (babel-fees, ageusd)
```

Because every package shares the types in `@fleet-sdk/common`, a box returned by a provider, a wallet, or the mock chain can be passed straight to the transaction builder.

## Where Your Code Runs

The core packages are pure TypeScript with no native dependencies and are tested in Node.js, Bun, browser (`happy-dom`), and edge runtimes. They ship as both ES modules and CommonJS, and they are tree-shakeable.

`@fleet-sdk/compiler` and `@fleet-sdk/mock-chain` depend on [Sigma.js](https://github.com/ergoplatform/sigmastate-interpreter) (`sigmastate-js`), the reference interpreter compiled to JavaScript. They are much larger, so keep them in build tools and tests rather than in browser bundles.

## Next Steps

- [Getting Started](/getting-started): install Fleet and build your first transaction.
- [Ergo Essentials](/ergo/): the blockchain concepts the rest of this guide relies on.
- [API Reference](/api/): every export, package by package.
