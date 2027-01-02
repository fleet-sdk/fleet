---
description: "`ErgoGraphQLProvider`, `ErgoNodeProvider`, the provider interface, and networking helpers."
---

# @fleet-sdk/blockchain-providers

Read blockchain data and submit transactions. Guide: [Reading the Blockchain](/guide/blockchain-providers)

```bash
npm install @fleet-sdk/blockchain-providers
```

## ErgoGraphQLProvider

### ErgoGraphQLProvider

An [`IBlockchainProvider`](#iblockchainprovider) backed by an [ergo-graphql](https://github.com/nautls/ergo-graphql) server. `I` is the type used for amounts, `bigint` by default.

```ts
class ErgoGraphQLProvider<I = bigint> implements IBlockchainProvider<I> {
  constructor(url: string);
  constructor(options: ErgoGraphQLRequestOptions);
}
```

- **options.url**: the server URL.
- **options.retry**: `{ attempts, delay, fallbacks? }`. Retries requests that fail with HTTP 408, 409, 425, 429, 500, 502, 503, or 504, doubling the delay each time and rotating through `fallbacks`.
- **options.parser**: a `JSON`-compatible parser, for example one that preserves big numbers.
- **options.httpOptions**: extra `fetch` options, such as headers.

**Example**

```ts
import { ErgoGraphQLProvider } from "@fleet-sdk/blockchain-providers";

const provider = new ErgoGraphQLProvider("https://gql.ergoplatform.com/");
const [tip] = await provider.getHeaders({ take: 1 });
```

#### getBoxes()

Returns all unspent boxes matching a query, sorted by creation height.

```ts
getBoxes(query: GraphQLBoxQuery): Promise<ChainProviderBox<I>[]>
```

- **query.where**: at least one of `boxId`, `ergoTree`, `ergoTrees`, `address`, `addresses`, `templateHash`, or `tokenId`. Several filters combine with AND.
- **query.from**: `"blockchain"`, `"mempool"`, or `"blockchain+mempool"` (default). With mempool included, confirmed boxes being spent by mempool transactions are left out.
- **Throws** `BlockchainProviderError` for GraphQL errors, and an `Error` for an empty `where`.

#### streamBoxes()

Same as `getBoxes()`, yielding one page at a time.

```ts
streamBoxes(query: GraphQLBoxQuery & { skip?: number; take?: number }): AsyncGenerator<ChainProviderBox<I>[]>
```

- **take**: page size. Default 50.

#### getUnconfirmedTransactions()

```ts
getUnconfirmedTransactions(query: TransactionQuery<GraphQLUnconfirmedTransactionWhere>): Promise<ChainProviderUnconfirmedTransaction<I>[]>
```

- **query.where**: at least one of `transactionId`, `address`, `addresses`, `ergoTree`, or `ergoTrees`.

#### streamUnconfirmedTransactions()

```ts
streamUnconfirmedTransactions(
  query: TransactionQuery<GraphQLUnconfirmedTransactionWhere> & { skip?: number; take?: number }
): AsyncGenerator<ChainProviderUnconfirmedTransaction<I>[]>
```

#### getConfirmedTransactions()

```ts
getConfirmedTransactions(query: TransactionQuery<GraphQLConfirmedTransactionWhere>): Promise<ChainProviderConfirmedTransaction<I>[]>
```

- **query.where**: at least one of `transactionId`, `headerId`, `address`, `addresses`, `ergoTree`, or `ergoTrees`; optionally `minHeight` and `onlyRelevantOutputs`.

#### streamConfirmedTransactions()

```ts
streamConfirmedTransactions(
  query: TransactionQuery<GraphQLConfirmedTransactionWhere> & { skip?: number; take?: number }
): AsyncGenerator<ChainProviderConfirmedTransaction<I>[]>
```

#### getHeaders()

Returns the latest block headers, newest first.

```ts
getHeaders(query: { take: number }): Promise<BlockHeader[]>
```

#### checkTransaction()

Validates a signed transaction without broadcasting it.

```ts
checkTransaction(signedTransaction: SignedTransaction): Promise<TransactionEvaluationResult>
```

- **Returns** `{ success: true, transactionId }` or `{ success: false, message }`. Doesn't throw for rejected transactions.

#### submitTransaction()

Broadcasts a signed transaction.

```ts
submitTransaction(signedTransaction: SignedTransaction): Promise<TransactionEvaluationResult>
```

- **Returns** `{ success: true, transactionId }` or `{ success: false, message }`.

#### reduceTransaction()

Not supported by ergo-graphql.

```ts
reduceTransaction(): Promise<TransactionReductionResult>
```

- **Throws** `NotSupportedError`.

#### setUrl()

Changes the server URL for subsequent requests.

```ts
setUrl(url: string): ErgoGraphQLProvider<I>
```

#### setBigIntMapper()

Sets how amount strings are converted. Returns the provider retyped for the new amount type.

```ts
setBigIntMapper<M>(mapper: (value: string) => M): ErgoGraphQLProvider<M>
```

#### createOperation()

Creates a typed GraphQL operation that uses the provider's URL and options. Use it for queries the provider doesn't wrap.

```ts
createOperation<R, V extends GraphQLVariables = GraphQLVariables>(
  query: string,
  options?: Partial<ErgoGraphQLRequestOptions>
): GraphQLOperation<GraphQLSuccessResponse<R>, V>
```

### isRequestParam()

Whether a value is an `ErgoGraphQLRequestOptions` object (has a `url`).

```ts
function isRequestParam(obj: unknown): obj is ErgoGraphQLRequestOptions
```

## ErgoNodeProvider

### ErgoNodeProvider

An [`IBlockchainProvider`](#iblockchainprovider) backed by the REST API of an [Ergo node](https://github.com/ergoplatform/ergo), version 6.0.1 or later, with the extra index enabled (`ergo.node.extraIndex = true`). A node with `ergo.node.stateType = "digest"` isn't suitable: it doesn't receive the mempool of the network, and it accepts transactions without checking their inputs and proofs. `I` is the type used for amounts, `bigint` by default.

```ts
class ErgoNodeProvider<I = bigint> implements IBlockchainProvider<I> {
  constructor(url: string);
  constructor(options: ErgoNodeOptions);
}
```

- **options.url**: the base URL of the node's API.
- **options.network**: the network of the node. Default `Network.Mainnet`.
- **options.retry**: `{ attempts, delay, fallbacks? }`. Same as in `ErgoGraphQLProvider`, with the base URLs of other nodes as `fallbacks`.
- **options.parser**: a `JSON`-compatible parser. The default one keeps all digits of amounts, which the node writes as JSON numbers.
- **options.httpOptions**: extra `fetch` options, such as headers.
- Methods that read **throw** `BlockchainProviderError` with the message of the node. With `retry`, an answer with status 500 or 503 is tried again, and the last failure is thrown as an `Error` with the HTTP status text.

**Example**

```ts
import { ErgoNodeProvider } from "@fleet-sdk/blockchain-providers";

const provider = new ErgoNodeProvider("http://127.0.0.1:9053");
const [tip] = await provider.getHeaders({ take: 1 });
```

#### getBoxes()

Returns all unspent boxes matching a query, sorted by creation height.

```ts
getBoxes(query: ErgoNodeBoxQuery): Promise<ChainProviderBox<I>[]>
```

- **query.where**: at least one of `boxId`, `ergoTree`, `ergoTrees`, `address`, `addresses`, `templateHash`, or `tokenId`. A box matches if it belongs to any of the given contracts and addresses, and passes all other filters. The node looks up the box ID, the contracts, the template hash, or the token ID, whichever comes first in this order, and the provider applies the other filters to what it receives.
- **query.where.templateHash**: the Blake2b-256 hash of the template.
- **query.from**: `"blockchain"`, `"mempool"`, or `"blockchain+mempool"` (default). With mempool included, confirmed boxes being spent by mempool transactions are left out.
- **Throws** an `Error` for an empty `where`, or for a filter that is an empty string.

#### streamBoxes()

Same as `getBoxes()`, yielding one page at a time: one contract after the other, each with its unconfirmed boxes, then the confirmed ones from the newest to the oldest.

```ts
streamBoxes(query: ErgoNodeBoxQuery & { take?: number }): AsyncGenerator<ChainProviderBox<I>[]>
```

- **take**: number of confirmed boxes per page. Default 1000, at most 16383.

#### getUnconfirmedTransactions()

```ts
getUnconfirmedTransactions(query: TransactionQuery<ErgoNodeUnconfirmedTransactionWhere>): Promise<ChainProviderUnconfirmedTransaction<I>[]>
```

- **query.where**: at least one of `transactionId`, `address`, `addresses`, `ergoTree`, or `ergoTrees`.
- `timestamp` in the result is the time of the request, since the node doesn't tell when a transaction arrived.
- A transaction is left out if it spends the output of another one that has left the mempool without being confirmed.
- The node finds the transactions of a contract by their outputs and by the confirmed boxes they spend. One that only spends an unconfirmed box of the contract is missing.

#### streamUnconfirmedTransactions()

Same as `getUnconfirmedTransactions()`, yielding one page at a time. The node sends all transactions of a contract at once.

```ts
streamUnconfirmedTransactions(
  query: TransactionQuery<ErgoNodeUnconfirmedTransactionWhere> & { take?: number }
): AsyncGenerator<ChainProviderUnconfirmedTransaction<I>[]>
```

- **take**: number of transactions per page. Default 50.

#### getConfirmedTransactions()

```ts
getConfirmedTransactions(query: TransactionQuery<ErgoNodeConfirmedTransactionWhere>): Promise<ChainProviderConfirmedTransaction<I>[]>
```

- **query.where**: at least one of `transactionId`, `headerId`, `address`, `addresses`, `ergoTree`, or `ergoTrees`; optionally `minHeight` and `onlyRelevantOutputs`.

#### streamConfirmedTransactions()

Same as `getConfirmedTransactions()`, yielding one page at a time: one contract after the other, each with its newest transactions first.

```ts
streamConfirmedTransactions(
  query: TransactionQuery<ErgoNodeConfirmedTransactionWhere> & { take?: number }
): AsyncGenerator<ChainProviderConfirmedTransaction<I>[]>
```

- **take**: number of transactions per page. Default 50, at most 16384.

#### getHeaders()

Returns the latest block headers, newest first. Works without the extra index.

```ts
getHeaders(query: HeaderQuery): Promise<BlockHeader[]>
```

#### checkTransaction()

Validates a signed transaction without broadcasting it. Works without the extra index.

```ts
checkTransaction(signedTransaction: SignedTransaction): Promise<TransactionEvaluationResult>
```

- **Returns** `{ success: true, transactionId }` or `{ success: false, message }`. Doesn't throw.

#### submitTransaction()

Sends a signed transaction to the node, which broadcasts it. Works without the extra index.

```ts
submitTransaction(signedTransaction: SignedTransaction): Promise<TransactionEvaluationResult>
```

- **Returns** `{ success: true, transactionId }` once the transaction is in the mempool of the node, or `{ success: false, message }`. Doesn't throw.

#### reduceTransaction()

Not supported by the node.

```ts
reduceTransaction(): Promise<TransactionReductionResult>
```

- **Throws** `NotSupportedError`.

#### setUrl()

Changes the base URL for subsequent requests.

```ts
setUrl(url: string): ErgoNodeProvider<I>
```

#### setBigIntMapper()

Sets how amount strings are converted. Returns the provider retyped for the new amount type.

```ts
setBigIntMapper<M>(mapper: (value: string) => M): ErgoNodeProvider<M>
```

## Provider Interface

### IBlockchainProvider

The interface a blockchain provider implements. `I` is the amount type.

```ts
interface IBlockchainProvider<I> {
  getBoxes(query: BoxQuery<BoxWhere>): Promise<ChainProviderBox<I>[]>;
  streamBoxes(query: BoxQuery<BoxWhere>): AsyncGenerator<ChainProviderBox<I>[]>;
  getUnconfirmedTransactions(query: TransactionQuery<UnconfirmedTransactionWhere>): Promise<ChainProviderUnconfirmedTransaction<I>[]>;
  streamUnconfirmedTransactions(query: TransactionQuery<UnconfirmedTransactionWhere>): AsyncGenerator<ChainProviderUnconfirmedTransaction<I>[]>;
  getConfirmedTransactions(query: TransactionQuery<ConfirmedTransactionWhere>): Promise<ChainProviderConfirmedTransaction<I>[]>;
  streamConfirmedTransactions(query: TransactionQuery<ConfirmedTransactionWhere>): AsyncGenerator<ChainProviderConfirmedTransaction<I>[]>;
  getHeaders(query: HeaderQuery): Promise<BlockHeader[]>;
  checkTransaction(transaction: SignedTransaction): Promise<TransactionEvaluationResult>;
  submitTransaction(transaction: SignedTransaction): Promise<TransactionEvaluationResult>;
  reduceTransaction(transaction: UnsignedTransaction): Promise<TransactionReductionResult>;
}
```

## Networking Utilities

### request()

Fetches a URL and parses the response, with optional retries and fallbacks.

```ts
function request<T>(path: string, opt?: Partial<FetchOptions>): Promise<T>
```

### exponentialRetry()

Runs an async operation, retrying on failure with a delay that doubles each attempt. Rethrows the last error.

```ts
function exponentialRetry<T>(operation: (remainingAttempts: number) => Promise<T>, options: RetryOptions): Promise<T>
```

### createGqlOperation()

Creates a function that posts a GraphQL query and returns the response.

```ts
function createGqlOperation<R, V extends GraphQLVariables = GraphQLVariables>(
  query: string,
  options?: GraphQLRequestOptions
): GraphQLOperation<GraphQLResponse<R>, V> | GraphQLRequiredUrlOperation<GraphQLResponse<R>, V>
```

- If `options.url` is omitted, the returned function requires a URL as its second argument.
- With `throwOnNonNetworkErrors: true`, GraphQL errors without data throw `BlockchainProviderError`, and the return type narrows to `GraphQLSuccessResponse`.

### gql()

A template tag that returns the query string unchanged, for editor syntax highlighting.

```ts
function gql(query: TemplateStringsArray): string
```

### getOpName()

Extracts the operation name from a GraphQL query.

```ts
function getOpName(query: string): string | undefined
```

## Types

### BoxWhere

Box filters accepted by every provider. `ErgoGraphQLProvider` and `ErgoNodeProvider` also accept `ergoTrees` and `addresses` arrays (`GraphQLBoxWhere` and `ErgoNodeBoxWhere`).

| Field | Description |
| --- | --- |
| `boxId` | Box ID |
| `ergoTree` | ErgoTree hex |
| `address` | Base58 address or `ErgoAddress` |
| `templateHash` | Hash of the contract template, matching every box of one contract: SHA-256 for `ErgoGraphQLProvider`, Blake2b-256 for `ErgoNodeProvider` |
| `tokenId` | Boxes holding this token |

### Query Types

| Type | Definition |
| --- | --- |
| `BoxSource` | `"blockchain" \| "mempool" \| "blockchain+mempool"` |
| `BoxQuery<W>` | `{ where: W (at least one field); from?: BoxSource }` |
| `GraphQLBoxWhere` | `BoxWhere & { ergoTrees?: HexString[]; addresses?: (Base58String \| ErgoAddress)[] }` |
| `GraphQLBoxQuery` | `BoxQuery<GraphQLBoxWhere>` |
| `ErgoNodeBoxWhere` | `BoxWhere & { ergoTrees?: HexString[]; addresses?: (Base58String \| ErgoAddress)[] }` |
| `ErgoNodeBoxQuery` | `BoxQuery<ErgoNodeBoxWhere>` |
| `UnconfirmedTransactionWhere` | `{ transactionId?; address?; ergoTree? }` |
| `ConfirmedTransactionWhere` | `{ transactionId?; headerId?; address?; ergoTree?; minHeight?; onlyRelevantOutputs? }` |
| `GraphQLUnconfirmedTransactionWhere` | `UnconfirmedTransactionWhere` plus `addresses` and `ergoTrees` arrays |
| `GraphQLConfirmedTransactionWhere` | `ConfirmedTransactionWhere` plus `addresses` and `ergoTrees` arrays |
| `ErgoNodeUnconfirmedTransactionWhere` | `UnconfirmedTransactionWhere` plus `addresses` and `ergoTrees` arrays |
| `ErgoNodeConfirmedTransactionWhere` | `ConfirmedTransactionWhere` plus `addresses` and `ergoTrees` arrays |
| `TransactionQuery<W>` | `{ where: W }`, requiring at least one field other than `minHeight` and `onlyRelevantOutputs` |
| `HeaderQuery` | `{ take: number }` |

### Result Types

| Type | Definition |
| --- | --- |
| `ChainProviderBox<T>` | A `Box` with amounts of type `T` and `confirmed: boolean` |
| `ChainProviderUnconfirmedTransaction<T>` | `{ transactionId; inputs (boxes with spendingProof); dataInputs; outputs; confirmed; timestamp }` |
| `ChainProviderConfirmedTransaction<T>` | `ChainProviderUnconfirmedTransaction<T> & { height; index; headerId }` |
| `TransactionEvaluationSuccess` | `{ success: true; transactionId: TransactionId }` |
| `TransactionEvaluationError` | `{ success: false; message: string }` |
| `TransactionEvaluationResult` | `TransactionEvaluationError \| TransactionEvaluationSuccess` |
| `TransactionReductionSuccess` | `{ success: true; reducedTransaction: HexString }` |
| `TransactionReductionResult` | `TransactionEvaluationError \| TransactionReductionSuccess` |

### Request and GraphQL Types

| Type | Definition |
| --- | --- |
| `ErgoNodeOptions` | `{ url: string; retry?: RetryOptions & { fallbacks?: string[] }; network?: Network; parser?: ParserLike; httpOptions?: Omit<RequestInit, "body" \| "method"> }` |
| `ErgoGraphQLRequestOptions` | `GraphQLRequestOptions` without `throwOnNonNetworkErrors` |
| `GraphQLRequestOptions` | `{ url?; parser?: ParserLike; retry?: FallbackRetryOptions; throwOnNonNetworkErrors?: boolean; httpOptions?: Omit<RequestInit, "body" \| "method"> }` |
| `GraphQLVariables` | `Record<string, unknown> \| null` |
| `GraphQLError` | `{ message: string }` |
| `GraphQLSuccessResponse<T>` | `{ data: T; errors: null }` |
| `GraphQLErrorResponse` | `{ data: null; errors: GraphQLError[] }` |
| `GraphQLResponse<T>` | `GraphQLSuccessResponse<T> \| GraphQLErrorResponse` |
| `GraphQLOperation<R, V>` | `(variables?: V, url?: string) => Promise<R>` |
| `GraphQLRequiredUrlOperation<R, V>` | `(variables: V \| undefined, url: string) => Promise<R>` |
| `ParserLike` | `{ parse<T>(text: string): T; stringify<T>(value: T): string }` |
| `FetchOptions` | `{ parser?; base?; query?; retry?: FallbackRetryOptions; httpOptions?: RequestInit }` |
| `RetryOptions` | `{ attempts: number; delay: number }` (delay in milliseconds) |
| `FallbackRetryOptions` | `RetryOptions & { fallbacks?: URLLike[] }` |
| `Route` | `{ base: string; path: string; query?: Record<string, unknown> }` |
| `URLLike` | `string \| Route` |
