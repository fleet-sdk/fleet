# @fleet-sdk/common

Shared types, constants, and utilities used by every Fleet package. Most applications get these through `@fleet-sdk/core`; import from `@fleet-sdk/common` for the utilities core doesn't re-export.

```bash
npm install @fleet-sdk/common
```

## Constants

### RECOMMENDED_MIN_FEE_VALUE

`1_100_000n` (0.0011 ERG). The fee paid by [`payMinFee()`](/api/core/transaction-builder#payminfee).

### FEE_CONTRACT

The ErgoTree hex of the standard miner fee contract. Fee outputs are locked by it.

### Bigint Literals

Pre-built `bigint` constants, which avoid repeated `BigInt()` calls in hot code.

| Export | Value |
| --- | --- |
| `_0n` | `0n` |
| `_1n` | `1n` |
| `_2n` | `2n` |
| `_7n` | `7n` |
| `_10n` | `10n` |
| `_63n` | `63n` |
| `_127n` | `127n` |
| `_128n` | `128n` |

## Enums

### Network

```ts
enum Network {
  Mainnet = 0x00,
  Testnet = 0x10
}
```

### AddressType

```ts
enum AddressType {
  P2PK = 1, // pay to public key
  P2SH = 2, // pay to script hash
  P2S = 3, // pay to script
  ADH = 4 // address-encoded hash, used by ErgoMessage
}
```

### ergoTreeHeaderFlags

```ts
const ergoTreeHeaderFlags = { sizeInclusion: 0x08, constantSegregation: 0x10 } as const;
```

## Errors

### FleetError

Base class for errors thrown by common, crypto, and other packages. Sets `name` to the subclass name.

```ts
class FleetError extends Error {
  constructor(message?: string, options?: ErrorOptions);
}
```

### NotSupportedError

An operation isn't supported, for example `ErgoGraphQLProvider.reduceTransaction()`. Extends `FleetError`.

### BlockchainProviderError

A blockchain provider returned an error, such as a GraphQL error response. Extends `FleetError`; `cause` holds the original errors.

## Collection

### Collection

Abstract base class for Fleet's collections (`InputsCollection`, `OutputsCollection`, `TokensCollection`). Stores items of `InternalType`, accepting `ExternalType` on `add()`.

```ts
abstract class Collection<InternalType, ExternalType> implements Iterable<InternalType> {
  readonly length: number;
  readonly isEmpty: boolean;
  at(index: number): InternalType; // throws RangeError out of bounds
  add(items: OneOrMore<ExternalType>, options?: CollectionAddOptions): number;
  abstract remove(item: unknown): number;
  toArray(): InternalType[];
  reduce<U>(callback: (accumulator: U, current: InternalType, index: number, array: InternalType[]) => U, initial: U): U;
}
```

- `add()` returns the new length. With `options.index`, items are inserted at that position.

| Type | Definition |
| --- | --- |
| `CollectionAddOptions` | `{ index?: number }` |

## Utility Functions

### Arrays

#### first()

Returns the first element. Throws if the array is empty; returns `undefined` for `undefined`.

```ts
function first<T>(array: ArrayLike<T>): T
```

#### last()

Returns the last element. Throws if the array is empty.

```ts
function last<T>(array: ArrayLike<T>): T
```

#### at()

Returns the element at an index; negative indices count from the end.

```ts
function at<T>(array: ArrayLike<T>, index: number): T
```

#### chunk()

Splits an array into arrays of at most `size` elements.

```ts
function chunk<T>(array: T[], size: number): T[][]
```

- **Throws** `RangeError` if `size` isn't a positive integer.

#### orderBy()

Returns a sorted copy.

```ts
function orderBy<T>(array: T[], iteratee: SortingSelector<T>, order?: SortingDirection): T[]
```

#### uniq()

Removes duplicates by equality.

```ts
function uniq<T>(array: T[]): T[]
```

#### uniqBy()

Removes duplicates by a key, keeping the first (default) or last occurrence.

```ts
function uniqBy<T>(array: T[], selector: (item: T) => T[keyof T], selection?: "keep-first" | "keep-last"): T[]
```

#### hasDuplicates()

```ts
function hasDuplicates<T>(array: T[]): boolean
```

#### hasDuplicatesBy()

```ts
function hasDuplicatesBy<T>(array: T[], selector: (item: T) => T[keyof T]): boolean
```

#### areEqual()

Compares two array-likes element by element.

```ts
function areEqual<T>(array1: ArrayLike<T>, array2: ArrayLike<T>): boolean
```

#### areEqualBy()

```ts
function areEqualBy<T>(array1: ArrayLike<T>, array2: ArrayLike<T>, selector: (item: T) => T[keyof T]): boolean
```

#### startsWith()

```ts
function startsWith<T>(array: ArrayLike<T>, target: ArrayLike<T>, offset?: number): boolean
```

#### endsWith()

```ts
function endsWith<T>(array: ArrayLike<T>, target: ArrayLike<T>): boolean
```

#### depthOf()

Returns the nesting depth of an array (`[1, [2]]` is 2).

```ts
function depthOf(array: unknown): number
```

### Numbers and Amounts

#### ensureBigInt()

Converts a `string`, `number`, `bigint`, or `boolean` to `bigint`.

```ts
function ensureBigInt(number: string | number | bigint | boolean): bigint
```

#### decimalize()

Formats a base-unit amount as a decimal string, for display. See [Amounts and Decimals](/ergo/amounts#converting-at-the-edges).

```ts
function decimalize(value: Amount, options?: number | { decimals: number; thousandMark?: string; decimalMark?: string }): string
```

**Example**

```ts
import { decimalize } from "@fleet-sdk/common";

decimalize(2_500_000_000n, 9); // "2.5"
decimalize("123456", { decimals: 2, thousandMark: "," }); // "1,234.56"
```

#### undecimalize()

Parses a decimal string, such as user input, into base units. See [Amounts and Decimals](/ergo/amounts#converting-at-the-edges).

```ts
function undecimalize(input: string, options?: number | { decimals?: number; decimalMark?: string }): bigint
```

- `options`: the number of decimals, or an object with `decimals` (if omitted, every decimal place is kept, so `undecimalize("1.23")` is `123n`) and `decimalMark` (default: `.`).
- **Returns** the amount in base units. Decimal places beyond `decimals` are not truncated, so `undecimalize("1.239", 2)` is `1239n`; limit the input to `decimals` places first. An empty or blank string returns `0n`.
- **Throws** if the input has more than one decimal mark. Other non-digit characters are stripped, not rejected, so validate user input first.

**Example**

```ts
import { undecimalize } from "@fleet-sdk/common";

undecimalize("2.5", 9); // 2500000000n
undecimalize("2,5", { decimals: 9, decimalMark: "," }); // 2500000000n
```

#### percent()

Calculates a percentage of a `bigint`. `precision` is the number of decimal places in `percentage` (default `2n`, so `percent(200n, 5n)` is 5% → `10n`).

```ts
function percent(value: bigint, percentage: bigint, precision?: bigint): bigint
```

#### sumBy()

Sums a `bigint` property, optionally for items matching a condition.

```ts
function sumBy<T>(collection: readonly T[], iteratee: (value: T) => bigint, condition?: (value: T) => boolean): bigint
```

#### min()

```ts
function min<T extends bigint | number>(...numbers: T[]): T
```

#### max()

```ts
function max<T extends bigint | number>(...numbers: T[]): T
```

### UTxOs

#### utxoSum()

Sums the ERG and tokens in boxes, or the amount of one token.

```ts
function utxoSum(boxes: readonly BoxAmounts[]): BoxSummary
function utxoSum(boxes: readonly BoxAmounts[], tokenId: TokenId): bigint
```

**Example**

```ts
import { utxoSum } from "@fleet-sdk/common";

const balance = utxoSum(inputs); // { nanoErgs, tokens: [{ tokenId, amount }] }
const sigUsd = utxoSum(inputs, "03faf2cb329f2e90d6d23b58d91bbb6c046aa143261cc21f52fbe2824bfcbf04");
```

#### utxoDiff()

Subtracts one summary (or set of boxes) from another. Tokens present only in the subtrahend appear with negative amounts unless `ignoreSubtrahendLeftoverTokens` is `true`.

```ts
function utxoDiff(
  minuend: BoxSummary | Box<Amount>[],
  subtrahend: BoxSummary | Box<Amount>[],
  ignoreSubtrahendLeftoverTokens?: boolean
): BoxSummary
```

#### utxoFilter()

Filters boxes with a predicate and limits.

```ts
function utxoFilter<T extends Amount>(utxos: Box<T>[], filterParams: UTxOFilterParams<T>): Box<T>[]
```

- **filterParams.by**: keep boxes matching the predicate.
- **filterParams.max.count**: keep at most this many boxes.
- **filterParams.max.aggregatedDistinctTokens**: keep only boxes whose tokens fit within this many distinct token IDs in total. Boxes without tokens are always kept.

#### ensureUTxOBigInt()

Returns a copy of a box or candidate with `bigint` value and token amounts.

```ts
function ensureUTxOBigInt(box: Box<Amount>): Box<bigint>
function ensureUTxOBigInt(candidate: BoxCandidate<Amount>): BoxCandidate<bigint>
```

Call it with an arrow function when mapping (`boxes.map((box) => ensureUTxOBigInt(box))`); passing it directly to `map()` selects the wrong overload in TypeScript.

#### areRegistersDenselyPacked()

Whether registers have no gaps from `R4` upward.

```ts
function areRegistersDenselyPacked(registers: NonMandatoryRegisters): boolean
```

### Assertions and Type Guards

#### assert()

Throws if `condition` is false. `error` can be a message, an `Error`, or a function returning a message.

```ts
function assert(condition: boolean, error: ErrorMessage): asserts condition
```

#### assertTypeOf()

Throws if `typeof obj` isn't `expected`.

```ts
function assertTypeOf<T>(obj: T, expected: "string" | "number" | "bigint" | "boolean" | "symbol" | "undefined" | "object" | "function"): asserts obj
```

#### assertInstanceOf()

```ts
function assertInstanceOf<T>(obj: T, expected: Function): asserts obj
```

#### isEmpty()

`true` for `null`, `undefined`, empty arrays, and objects without keys.

```ts
function isEmpty<T>(target: T | null | undefined): target is undefined | null
```

#### some()

The opposite of `isEmpty()`.

```ts
function some<T>(target: T | null | undefined): target is T
```

#### isDefined()

`true` unless the value is `undefined`, `null`, or `NaN`.

```ts
function isDefined<T>(v: T | undefined): v is T
```

#### isUndefined()

`true` for `undefined`, `null`, or `NaN`.

```ts
function isUndefined(v: unknown): v is undefined
```

#### isTruthy()

```ts
function isTruthy<T>(value?: T): value is NonNullable<T>
```

#### isFalsy()

```ts
function isFalsy<T>(value?: T): value is undefined
```

#### hasKey()

Whether an object has an own property.

```ts
function hasKey(o: unknown, key: PropertyKey): boolean
```

### Objects and Bytes

#### clearUndefined()

Returns a copy of an object without `undefined` values.

```ts
function clearUndefined(value: Record<string, unknown>): Record<string, unknown>
```

#### ensureDefaults()

Merges options with defaults. `undefined` values in `partial` fall back to the default unless `keepUndefinedKeys` is set.

```ts
function ensureDefaults<T extends object, R extends object>(partial: T | undefined, defaults: R, options?: EnsureDefaultsOptions): R & T
```

#### concatBytes()

```ts
function concatBytes(...arrays: Uint8Array[]): Uint8Array
```

#### isHex()

Whether a string is non-empty, even-length, raw hex. Strings with a `0x` prefix or surrounding whitespace return `false`.

```ts
function isHex(value?: string): boolean
```

#### byteSizeOf()

The number of bytes a hex string encodes.

```ts
function byteSizeOf(hex: string): number
```

## Types

### Primitive Types

| Type | Definition |
| --- | --- |
| `Amount` | `string \| bigint` |
| `HexString` | `string` |
| `Base58String` | `string` |
| `ErgoTreeHex` | `string` |
| `OneOrMore<T>` | `T \| T[]` |
| `SortingSelector<T>` | `(item: T) => string \| number \| bigint` |
| `SortingDirection` | `"asc" \| "desc"` |
| `FilterPredicate<T>` | `(item: T) => boolean` |
| `PlainObjectType` | `"minimal" \| "EIP-12"` |
| `EnumConst<T>` | `T[keyof T]` |
| `ErgoTreeHeaderFlag` | `0x08 \| 0x10` |
| `ErrorMessage` | `string \| Error \| (() => string)` |
| `EnsureDefaultsOptions` | `{ keepUndefinedKeys: boolean }` |

### Box Types

| Type | Definition |
| --- | --- |
| `Box<T extends Amount = Amount, R = NonMandatoryRegisters>` | `{ boxId; transactionId; index; ergoTree; creationHeight; value: T; assets: TokenAmount<T>[]; additionalRegisters: R }` |
| `BoxCandidate<T extends Amount, R = NonMandatoryRegisters>` | A box before it's created: like `Box` but without `transactionId` and `index`, and with an optional `boxId`. |
| `BoxId` | `string` |
| `NonMandatoryRegisters<T = HexString>` | `{ R4?: T; R5?: T; R6?: T; R7?: T; R8?: T; R9?: T }` |
| `BoxSummary` | `{ nanoErgs: bigint; tokens: TokenAmount<bigint>[] }` |
| `BoxAmounts` | `{ value: Amount; assets: TokenAmount<Amount>[] }` |
| `UTxOFilterParams<T extends Amount>` | `{ by?: (utxo: Box<T>) => boolean; max?: { count?: number; aggregatedDistinctTokens?: number } }` |

### Token Types

| Type | Definition |
| --- | --- |
| `TokenId` | `string` |
| `TokenAmount<T>` | `{ tokenId: TokenId; amount: T }` |
| `NewToken<T>` | `{ amount: T; tokenId?: TokenId; name?: string; decimals?: number; description?: string }` |
| `TokenTargetAmount<T>` | `{ tokenId: TokenId; amount?: T }` |

### Input and Transaction Types

| Type | Definition |
| --- | --- |
| `TransactionId` | `string` |
| `ContextExtension<T = HexString>` | `{ [key: number]: T \| undefined }` |
| `ProverResult` | `{ proofBytes: HexString; extension: ContextExtension }` |
| `UnsignedInput` | `{ boxId: BoxId; extension: ContextExtension }` |
| `SignedInput` | `{ boxId: BoxId; spendingProof: ProverResult \| null }` |
| `DataInput` | `{ boxId: BoxId }` |
| `EIP12UnsignedInput` | `UnsignedInput` plus the full box with string amounts |
| `EIP12UnsignedDataInput` | A data input with the full box and string amounts |
| `UnsignedTransaction` | `{ id?; inputs: UnsignedInput[]; dataInputs: DataInput[]; outputs: BoxCandidate<Amount>[] }` |
| `EIP12UnsignedTransaction` | `{ id?; inputs: EIP12UnsignedInput[]; dataInputs: EIP12UnsignedDataInput[]; outputs: BoxCandidate<string>[] }` |
| `SignedTransaction` | `{ id; inputs: SignedInput[]; dataInputs: DataInput[]; outputs: Box<Amount>[] }` |

### Block Types

| Type | Definition |
| --- | --- |
| `BlockHeaderId` | `string` |
| `BlockHeader` | Header fields: `id`, `timestamp`, `version`, `height`, `parentId`, `nBits`, `difficulty`, roots, `powSolutions`, `votes`, and optional ids and size |
| `PoWSolution` | `{ pk; w; n; d }` |
| `BlockTransactions` | `{ headerId; transactions: SignedTransaction[] }` |
| `Block` | `{ header; blockTransactions; adProofs; extension; size }` |
