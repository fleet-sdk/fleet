---
description: "`ErgoGraphQLProvider`, the provider interface, and networking helpers."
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

Box filters accepted by every provider. `ErgoGraphQLProvider` also accepts `ergoTrees` and `addresses` arrays (`GraphQLBoxWhere`).

| Field | Description |
| --- | --- |
| `boxId` | Box ID |
| `ergoTree` | ErgoTree hex |
| `address` | Base58 address or `ErgoAddress` |
| `templateHash` | Hash of the contract template, matching every box of one contract |
| `tokenId` | Boxes holding this token |

### Query Types

| Type | Definition |
| --- | --- |
| `BoxSource` | `"blockchain" \| "mempool" \| "blockchain+mempool"` |
| `BoxQuery<W>` | `{ where: W (at least one field); from?: BoxSource }` |
| `GraphQLBoxWhere` | `BoxWhere & { ergoTrees?: HexString[]; addresses?: (Base58String \| ErgoAddress)[] }` |
| `GraphQLBoxQuery` | `BoxQuery<GraphQLBoxWhere>` |
| `UnconfirmedTransactionWhere` | `{ transactionId?; address?; ergoTree? }` |
| `ConfirmedTransactionWhere` | `{ transactionId?; headerId?; address?; ergoTree?; minHeight?; onlyRelevantOutputs? }` |
| `GraphQLUnconfirmedTransactionWhere` | `UnconfirmedTransactionWhere` plus `addresses` and `ergoTrees` arrays |
| `GraphQLConfirmedTransactionWhere` | `ConfirmedTransactionWhere` plus `addresses` and `ergoTrees` arrays |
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
