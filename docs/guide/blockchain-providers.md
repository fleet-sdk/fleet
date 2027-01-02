---
description: "Query boxes, transactions, and headers, and submit signed transactions, with `ErgoGraphQLProvider` or `ErgoNodeProvider`."
typecheck: cumulative
---

# Reading the Blockchain

Outside a browser wallet, your code needs another way to find boxes, read transactions, check the current height, and submit signed transactions. `@fleet-sdk/blockchain-providers` does this through [ergo-graphql](https://github.com/nautls/ergo-graphql), an indexer with a GraphQL API, or directly through an [Ergo node](https://github.com/ergoplatform/ergo).

**Assumed knowledge:** [Building Transactions](/transaction-building) and `async` iteration.

::: code-group

```bash [npm]
npm install @fleet-sdk/blockchain-providers
```

```bash [pnpm]
pnpm add @fleet-sdk/blockchain-providers
```

```bash [yarn]
yarn add @fleet-sdk/blockchain-providers
```

```bash [bun]
bun add @fleet-sdk/blockchain-providers
```

:::

## Connecting to a Server

Create an `ErgoGraphQLProvider` with the server's URL:

```ts
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");
```

The examples use a public community server. For production, run your own [ergo-graphql](https://github.com/nautls/ergo-graphql) instance or use one you trust: the provider decides which boxes and transactions your application sees.

To add retries, pass options instead of a URL:

```ts
const resilientProvider = new ErgoGraphQLProvider({
  url: "https://gql.ergoplatform.com/",
  retry: { attempts: 3, delay: 500 }
});
```

Failed requests with retryable HTTP statuses (such as 429 or 503) are retried with exponentially growing delays. If you have more than one server, list the others in `retry.fallbacks` and retries rotate through them.

## Connecting to a Node

`ErgoNodeProvider` reads from the REST API of a node, with no other server in between. It has the same query methods and results, so the examples below work with both providers:

```ts
import { ErgoNodeProvider } from "@fleet-sdk/blockchain-providers";

const nodeProvider = new ErgoNodeProvider("http://127.0.0.1:9053");
```

The node must be version 6.0.1 or later and maintain the extra index, which is off by default. Turn it on in the node's configuration file:

```ini
ergo.node.extraIndex = true
```

The node then indexes the whole chain, and results are incomplete until it's done. Check `/blockchain/indexedHeight` on the node: `indexedHeight` must be equal to `fullHeight`.

Keep the default `ergo.node.stateType = "utxo"`. A node in `digest` mode doesn't receive the mempool of the network, so it can't tell which boxes unconfirmed transactions are spending, and it accepts transactions without checking their inputs and proofs.

Set `network` if the node isn't on mainnet. Retries work as above, with `fallbacks` listing the URLs of other nodes:

```ts
import { Network } from "@fleet-sdk/core";

const testnetProvider = new ErgoNodeProvider({
  url: "http://127.0.0.1:9052",
  network: Network.Testnet,
  retry: { attempts: 3, delay: 500, fallbacks: ["https://node.example.com"] }
});
```

## Finding Unspent Boxes

`getBoxes()` returns unspent boxes matching a `where` clause, sorted by creation height:

```ts
const boxes = await provider.getBoxes({
  where: { address: "9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By" }
});
```

You can filter by `address`, `ergoTree`, `boxId`, `tokenId`, or `templateHash` (all boxes of one contract type), and at least one is required. Both providers also accept `addresses` and `ergoTrees` arrays, and combine several filters with AND:

```ts
const SIGUSD = "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04";

const sigUsdBoxes = await provider.getBoxes({
  where: { address: "9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By", tokenId: SIGUSD }
});
```

Each box has a `confirmed` flag. By default the provider includes boxes that are still in the mempool and leaves out confirmed boxes that a mempool transaction is already spending, so you see the state your next transaction will be built on. Set `from: "blockchain"` to read only confirmed state, or `from: "mempool"` for only unconfirmed boxes.

Boxes come back with `bigint` amounts and can be passed straight to `TransactionBuilder.from()`.

Template hashes depend on the provider: ergo-graphql uses SHA-256, and the node uses Blake2b-256.

```ts
import { ErgoTree } from "@fleet-sdk/core";
import { blake2b256, hex, sha256 } from "@fleet-sdk/crypto";

const { template } = new ErgoTree(boxes[0].ergoTree);

const graphQLTemplateHash = hex.encode(sha256(template));
const nodeTemplateHash = hex.encode(blake2b256(template));
```

### Streaming Large Results

`getBoxes()` loads every page before returning. For addresses with thousands of boxes, process them page by page with `streamBoxes()`:

```ts
for await (const page of provider.streamBoxes({ where: { tokenId: SIGUSD } })) {
  console.log(`Received ${page.length} boxes`);
}
```

## Reading the Current Height

`getHeaders()` returns the most recent block headers, newest first:

```ts
const [tip] = await provider.getHeaders({ take: 1 });
const currentHeight = tip.height;
```

## Reading Transactions

`getConfirmedTransactions()` and `getUnconfirmedTransactions()` return transactions involving an address, an ErgoTree, or a specific transaction ID. Confirmed transactions can also be filtered by `headerId` and `minHeight`:

```ts
const history = await provider.getConfirmedTransactions({
  where: { address: "9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By", minHeight: 1_890_000 }
});

const pending = await provider.getUnconfirmedTransactions({
  where: { address: "9iPgSVU3yrRnTxtJC6hYA7bS5mMqZtjeJHrT3fNdLV7JZVpY5By" }
});
```

Both have streaming counterparts, `streamConfirmedTransactions()` and `streamUnconfirmedTransactions()`.

## Submitting a Signed Transaction

`submitTransaction()` sends a signed transaction to the network. `checkTransaction()` runs the same validation without broadcasting:

```ts
import type { SignedTransaction } from "@fleet-sdk/common";

declare const signed: SignedTransaction; // from Prover.signTransaction() or a wallet

const check = await provider.checkTransaction(signed);
if (!check.success) throw new Error(`Rejected: ${check.message}`);

const result = await provider.submitTransaction(signed);
if (result.success) console.log(`Submitted ${result.transactionId}`);
```

Both resolve with a result object instead of throwing when the node rejects the transaction, so check `success`.

## Using Your Own Number Type

Amounts are `bigint` by default. To get another type, for example strings for JSON APIs or a decimal library, set a mapper. It receives each amount as a string:

```ts
const stringProvider = provider.setBigIntMapper((value) => value);
const stringBoxes = await stringProvider.getBoxes({ where: { tokenId: SIGUSD } }); // amounts are strings
```

## Next Steps

- [Testing Contracts](/guide/testing-contracts): test transaction logic without any server.
- [Sign on a Server](/cookbook/server-side-signing): fetch, build, sign, and submit.
- [`@fleet-sdk/blockchain-providers` reference](/api/blockchain-providers).
